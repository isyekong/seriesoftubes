// The directory uses published operators, never accounts or raw connections. A person with
// multiple networks is represented by their most recently seen online operator (or last active).
const DAY = 86400;
const PERIOD = 28;
const SIZE = 20;
const PUBLIC = " FROM identities i WHERE i.active = 1 AND i.net_name <> '' AND NOT EXISTS (SELECT 1 FROM excluded e WHERE e.pub_key = i.pub_key)";
const byName = (a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key);
const recent = (a, b) => Number(b.online) - Number(a.online) || b.lastSeen - a.lastSeen || byName(a, b);

export function initWorld(relay) {
  relay.sqlRun('CREATE TABLE IF NOT EXISTS season_retired (season INTEGER, network TEXT, PRIMARY KEY(season, network))');
  relay.sqlRun('CREATE TABLE IF NOT EXISTS season_entries (season INTEGER, owner TEXT, network TEXT, enrolled INTEGER, team TEXT, PRIMARY KEY(season, owner), UNIQUE(season, network))');
  relay.sqlRun('CREATE TABLE IF NOT EXISTS season_days (day INTEGER, network TEXT, PRIMARY KEY(day, network))');
  relay.sqlRun('CREATE TABLE IF NOT EXISTS season_links (season INTEGER, network TEXT, peer TEXT, PRIMARY KEY(season, network, peer))');
}
function seasonOf(now) {
  const day = Math.floor(now / DAY);
  const start = day - ((day + 3) % PERIOD); // Monday 00:00 UTC
  return { day, start, end: (start + PERIOD) * DAY };
}
// HUD requests need only one presence flag per owner. Do not load names, ASNs
// or last-seen times for anonymous traffic. Reuse reads across concurrent polls,
// but still notice a closed WebSocket before its close event reaches the relay.
export function worldSummary(relay) {
  const now = relay.nowSec(), live = relay.onlineKeysSet();
  const cached = relay.worldSummary;
  if (cached && now < cached.until && cached.live.size === live.size &&
      [...live].every(key => cached.live.has(key))) return cached;
  const players = new Map();
  for (const row of relay.sqlAll('SELECT i.pub_key,i.user_id' + PUBLIC)) {
    if (!players.has(row.user_id) || live.has(row.pub_key)) {
      players.set(row.user_id, { online:live.has(row.pub_key) });
    }
  }
  const online = [...players.values()].filter(p => p.online).length;
  return relay.worldSummary = { until:now + 10, live, players:[...players], online, total:players.size };
}
export function worldPopulation(relay) {
  const live = relay.onlineKeysSet();
  const rows = relay.sqlAll('SELECT i.pub_key, i.user_id, i.net_name, i.asn, i.last_seen' + PUBLIC);
  const players = new Map(), networks = new Map();
  for (const r of rows) {
    const item = { ranked:!!relay.cfg.ranked, key:r.pub_key, name:r.net_name, asn:Number(r.asn), online:live.has(r.pub_key), lastSeen:Number(r.last_seen) };
    networks.set(item.key, item);
    const prev = players.get(r.user_id);
    if (!prev || recent(item, prev) < 0) players.set(r.user_id, item);
  }
  return { players, networks };
}
// These tuples are internal only. Public responses below include no account handles or IDs.
// Merge before filtering or paging, so opening a second server does not inflate the totals.
export function worldDirectory(realms, user, params) {
  const players = new Map();
  for (const realm of realms) {
    for (const [id,p] of realm.players) {
      const prev = players.get(id);
      if (!prev || p.online && !prev.online || p.key && recent(p,prev)<0) players.set(id,p);
    }
  }
  const online = [...players.values()].filter(p => p.online).length;
  const counts = {online, offline:players.size-online,total:players.size};
  if (!user || params.get('summary') === '1') return { ...counts, rows:[], guest:!user };
  const query = (params.get('q') || '').trim().slice(0, 48).toLowerCase();
  const filter = params.get('filter');
  const rows = [...players.values()].filter(p =>
    !(filter === 'online' && !p.online || filter === 'offline' && p.online)
    && (!query || p.name.toLowerCase().includes(query) || ('as' + p.asn).includes(query))).sort(recent);
  const pages = Math.max(1, Math.ceil(rows.length / SIZE));
  const page = Math.min(pages - 1, Math.max(0, Math.floor(Number(params.get('page'))) || 0));
  const mine = players.get(user);
  // Use seconds to select the correct network, but only publish minute precision.
  const result = rows.slice(page * SIZE, (page + 1) * SIZE).map(p => ({
    key:p.key, name:p.name, asn:p.asn, ranked:p.ranked, online:p.online,
    lastSeen:Math.floor(p.lastSeen / 60) * 60, mine:p === mine
  }));
  return { ...counts, rows:result, page, pages, found:rows.length };
}

// Ranked play has one starting line per account. No credit for assets, historical
// traffic, unsubscribed players, private offers, or the size of a self-reported rate.
// Only already-validated stat records received after enrollment enter this ledger.
export function recordSeason(relay, rec, now) {
  if (rec.body.mode !== 'normal' || rec.body.ai || Math.abs(rec.t - now) > 600) return;
  const { day, start } = seasonOf(now);
  const active = relay.sqlFirst('SELECT enrolled FROM season_entries WHERE season=? AND network=?', start, rec.key);
  if (!active || rec.t < active.enrolled) return;
  relay.sqlRun('INSERT OR IGNORE INTO season_days(day,network) VALUES(?,?)', day, rec.key);
  const peers = rec.body.traffic.filter(t => t.in > 0 || t.out > 0).map(t => t.key);
  if (!peers.length) return;
  relay.sqlRun('INSERT OR IGNORE INTO season_links(season,network,peer) SELECT season, ?, network FROM season_entries '+
    'WHERE season=? AND network<>? AND enrolled<=? AND network IN (SELECT value FROM json_each(?))',
    rec.key, start, rec.key, rec.t, JSON.stringify(peers));
}
// Remove membership immediately on withdrawal. Keep closed seasons independent of
// subsequent exclusions and unbindings. Released identities appear there anonymously.
export function retireOperator(relay, key, now) {
  relay.worldSummary = null;
  const { start } = seasonOf(now);
  relay.sqlRun('INSERT OR IGNORE INTO season_retired SELECT season,network FROM season_entries WHERE season=? AND network=?',start,key);
  relay.sqlRun('UPDATE season_entries SET team=NULL WHERE season=? AND (team=? OR network=?)',start,key,key);
}
export function restoreOperator(relay,key,now) {
  relay.worldSummary = null;
  const { start } = seasonOf(now);
  relay.sqlRun('DELETE FROM season_retired WHERE season=? AND network=?',start,key);
}
export function pruneWorld(relay, now) {
  const { start } = seasonOf(now);
  for (const table of ['season_entries','season_links','season_retired']) relay.sqlRun('DELETE FROM '+table+' WHERE season < ?', start - PERIOD);
  relay.sqlRun('DELETE FROM season_days WHERE day < ?', start - PERIOD);
}
export function enterWorld(relay, user, body, now) {
  const { start } = seasonOf(now);
  const key = body.key;
  if (!user || typeof key !== 'string' || body.season !== start || !['enter','team','leave'].includes(body.action)) return 'stale';
  if (!relay.onlineKeysSet().has(key) || !relay.sqlFirst('SELECT 1' + PUBLIC + ' AND i.user_id=? AND i.pub_key=?', user, key)) return 'connect';
  const me = relay.sqlFirst('SELECT network, team FROM season_entries WHERE season=? AND owner=?', start, user);
  if (me && me.network !== key) return 'taken';
  if (body.action === 'enter') {
    if (!me) relay.sqlRun('INSERT INTO season_entries(season,owner,network,enrolled) VALUES(?,?,?,?)', start, user, key, now);
    return null;
  }
  if (!me) return 'stale';
  if (body.action === 'leave') {
    // Leave a team without deleting progress. A founder may not abandon its members.
    if (me.team === key && relay.sqlFirst('SELECT 1 FROM season_entries WHERE season=? AND team=? AND network<>?', start, key, key)) return 'members';
    relay.sqlRun('UPDATE season_entries SET team=NULL WHERE season=? AND network=?', start, key);
    return null;
  }
  if (me.team || typeof body.team !== 'string') return 'stale';
  if (key !== body.team) {
    const team = relay.sqlFirst('SELECT 1 FROM season_entries s JOIN identities i ON i.pub_key=s.network WHERE s.season=? AND s.network=? AND s.team=s.network AND i.active=1 AND NOT EXISTS (SELECT 1 FROM excluded e WHERE e.pub_key=i.pub_key)', start, body.team);
    if (!team) return 'stale';
    const members = relay.sqlFirst('SELECT COUNT(*) AS n FROM season_entries WHERE season=? AND team=?', start, body.team);
    if (members.n >= 5) return 'full';
  }
  relay.sqlRun('UPDATE season_entries SET team=? WHERE season=? AND network=?', body.team, start, key);
  return null;
}
export function worldStandings(relay, user, now, previous = false) {
  const { start, end } = seasonOf(now);
  const season = previous ? start - PERIOD : start;
  const { networks } = worldPopulation(relay);
  const entries = relay.sqlAll('SELECT owner,network,team FROM season_entries s WHERE season=? AND NOT EXISTS (SELECT 1 FROM season_retired r WHERE r.season=s.season AND r.network=s.network)', season);
  if (previous) {
    // Do not retain a link to a withdrawn network in the public results.
    let tombstone = 0;
    for (const e of entries) if (!networks.has(e.network)) {
      networks.set(e.network, {key:'retired-'+(++tombstone),name:'—',asn:0,online:false});
    }
  }
  const valid = new Set(entries.map(e => e.network).filter(k => networks.has(k)));
  const days = new Map(relay.sqlAll('SELECT network,COUNT(*) AS n FROM season_days WHERE day>=? AND day<? GROUP BY network', season, season + PERIOD).map(r => [r.network, r.n]));
  const links = relay.sqlAll('SELECT a.network,a.peer FROM season_links a JOIN season_links b ON b.season=a.season AND a.peer=b.network AND b.peer=a.network WHERE a.season=?', season);
  const partners = new Map();
  for (const row of links) if (valid.has(row.peer)) partners.set(row.network, (partners.get(row.network) || 0) + 1);
  const teams = new Map(), rows = [];
  let mine = null;
  for (const e of entries) {
    if (e.owner === user) mine = networks.get(e.network)?.key;
    if (!valid.has(e.network)) continue;
    const { key, name, asn, online } = networks.get(e.network);
    const uptime = days.get(e.network) || 0, links = partners.get(e.network) || 0;
    const score = uptime * 5 + Math.min(10, links) * 20;
    const row = { key, name, asn, online:!previous&&online, days:uptime, partners:links, score, team:networks.get(e.team)?.key || null };
    rows.push(row);
    if (e.team && valid.has(e.team)) {
      const founder = networks.get(e.team);
      if (!teams.has(row.team)) teams.set(row.team, { key:founder.key, name:founder.name, asn:founder.asn, score:0, members:[] });
      const t = teams.get(row.team);
      t.members.push({key,name,asn}); t.score += score;
    }
  }
  const rank = (a, b) => b.score - a.score || byName(a,b);
  rows.sort(rank);
  let pos = 0;
  for (let i = 0; i < rows.length; i++) {
    if (!i || rows[i].score < rows[i-1].score) pos = i+1;
    rows[i].rank = pos;
  }
  const me = rows.find(r => r.key === mine);
  if(!previous&&!mine)mine=relay.sqlFirst('SELECT network FROM season_entries WHERE season=? AND owner=?',season,user)?.network||null;
  const alliances = [...teams.values()].sort(rank);
  return { season, end:previous ? start * DAY : end, previous, mine, me, total:rows.length,
    leaders:rows.slice(0, 25), teams:alliances.slice(0, 25), team:teams.get(me?.team) };
}
