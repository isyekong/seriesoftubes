// Pure, synchronous part of the federated economy. The DO authenticates the actor,
// advances its UTC clock and commits a successful mutation as a single transaction.
// All times below are seconds on that clock, never simulation ticks.
const SLOT = 300, DAY = 86400, MONTH = 8640, QUARTER = 3 * MONTH;
const INVITATION = 7 * DAY, GRACE = 3 * SLOT, RELIEF = DAY;
const int = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const capacity = g => int(g, 1, 100000);
const city = c => typeof c === 'string' && /^[a-z0-9]{2,8}$/.test(c);
const find = (rows, id) => rows?.find(r => r.id === id);
const member = (a, key) => a?.members.find(m => m.key === key);
const active = (p, at) => p.from > 0 && p.from <= at && at < p.until;
const pending = (p, at) => !p.from && p.deadline > at;
const live = (p, at) => pending(p, at) || active(p, at);
const parties = p => p.parts ? p.parts.map(x => x.key) :
  [...new Set(p.legs.flatMap(l => l.backup ? [l.seller, l.backup] : [l.seller]))];
const free = (ctx, key, k) => Math.max(0, Math.floor(ctx.free(key, k) || 0));
const ratio = n => Math.min(1, Math.max(0, Number(n) || 0));
const common = (a, b) => a.some(x => b.includes(x));
const independent = (a, b) => !!(a?.length && b?.length && !common(a, b));

function pair(k) {
  if (typeof k !== 'string' || k.length > 17) return false;
  const [a, b, tail] = k.split('|');
  return city(a) && city(b) && a < b && tail === undefined;
}

// Canonical pairs have no direction. Orient the first two, then walk exactly
// one continuous, loop-free route. A branching star is not an end-to-end bid.
function contiguous(legs) {
  const first = legs[0].k.split('|'), second = legs[1].k.split('|');
  let tip = first.find(c => second.includes(c));
  const used = new Set(first);
  for (const {k} of legs.slice(1)) {
    const [a, b] = k.split('|');
    if (tip !== a && tip !== b) return false;
    tip = tip === a ? b : a;
    if (used.has(tip)) return false;
    used.add(tip);
  }
  return true;
}

function away(p, at) {
  return p.parts.reduce((g, x) => g + (x.key !== p.by && (!x.exit || at < x.exit) ? x.g : 0), 0);
}

// The same commitments feed the interactive availability checks and the
// settlement sweep. Capacity is reserved from signature until exit or expiry,
// including the commissioning period. Receiver ports also cover spot leases.
export function fxGroupUsage(s, at, route, port) {
  if (route) for (const p of s.jobs || []) if (active(p, at)) {
    for (const l of p.legs) {
      route(l.seller, l.k, p.g, p.until);
      if (l.backup) route(l.backup, l.k, p.g, p.until);
    }
  }
  if (port) {
    for (const a of s.alliances || []) if (a.c) {
      for (const m of a.members) if (m.g) port(m.key, a.c, m.g, Infinity);
    }
    for (const p of s.leases || []) if (active(p, at)) {
      for (const c of p.k.split('|')) port(p.buyer, c, p.g, p.until);
    }
  }
  for (const p of s.assets || []) if (active(p, at)) {
    for (const x of p.parts) {
      if (x.key === p.by || x.exit && x.exit <= at) continue;
      const until = x.exit || p.until;
      if (p.c) port?.(p.by, p.c, x.g, until);
      else {
        route?.(p.by, p.k, x.g, until);
        if (port) for (const c of p.k.split('|')) port(x.key, c, x.g, until);
      }
    }
  }
}

export function fxGroupHeld(s, key, k, slot) {
  let g = 0;
  fxGroupUsage(s, slot, (owner, pair, amount) => { if (key === owner && pair === k) g += amount; });
  return g;
}

export function fxGroupSites(s, key, c, slot) {
  let g = 0;
  fxGroupUsage(s, slot, null, (owner, city, amount) => { if (key === owner && city === c) g += amount; });
  return g;
}

export function fxGroupPortRate(ctx, key, c, slot = ctx.slot) {
  if (ctx.stock) return ctx.stock.rate(key, c, slot);
  const held = fxGroupSites(ctx.s, key, c, slot);
  return held ? ratio((ctx.site(key, c)?.g || 0) / held) : 1;
}

function owes(ctx, a, m, until) {
  const due = Math.floor((until - m.joined) / SLOT * a.dues / MONTH) - m.paid;
  if (due <= 0) return;
  ctx.pay(m.key, -due, 'dues');
  a.bank += due;
  m.paid += due;
  m.balance += due;
}

// Allocate a dollar total exactly. Give residual dollars to the largest
// remainders in stable order, independent of the order members disconnect in.
function split(total, weights) {
  const den = weights.reduce((a, b) => a + b, 0);
  if (!den) return weights.map(() => 0);
  const values = weights.map(w => Math.floor(total * w / den));
  const order = weights.map((w, i) => ({i, r: (total * w) % den})).sort((a, b) => b.r - a.r);
  const rest = total - values.reduce((a, b) => a + b, 0);
  for (let j = 0; j < rest; ++j) values[order[j].i]++;
  return values;
}

function cover(a, value) {
  if (!a?.bank || !value) return 0;
  const used = Math.min(value, a.bank);
  const shares = split(used, a.members.map(m => m.balance));
  a.members.forEach((m, i) => { m.balance -= shares[i]; });
  a.bank -= used;
  return used;
}

function release(ctx, a, m) {
  owes(ctx, a, m, ctx.slot);
  if (m.balance) ctx.pay(m.key, m.balance, 'dues_return');
  a.bank -= m.balance;
}

function newMember(key, role, joined) {
  return {key, role, joined, pref: 'normal', g: 0, paid: 0, balance: 0};
}

function eligible(ctx, key) {
  if (typeof key !== 'string' || !ctx.owner(key)) return 'permission';
  for (const a of ctx.s.alliances) for (const m of a.members) {
    if (m.key === key) return 'conflict';
    if (ctx.owner(m.key) === ctx.owner(key)) return 'same_account';
  }
  return '';
}

function alliance(ctx, cmd, a) {
  const {s, key, slot} = ctx;
  const {op, who} = cmd;
  if (op === 'found') {
    const name = typeof cmd.name === 'string' ? cmd.name.trim() : '';
    if (!name || name.length > 32 || /[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(name) ||
        !int(cmd.dues, 0, 10000)) return 'invalid';
    if (s.alliances.length >= 256 || s.alliances.some(g => g.name === name)) return 'conflict';
    const err = eligible(ctx, key);
    if (err) return err;
    s.alliances.push({id: ctx.id(), name, dues: cmd.dues, bank: 0, c: '',
      members: [newMember(key, 'owner', slot)], invites: []});
    return '';
  }
  if (!a) return 'stale';
  const m = member(a, key);
  if (op === 'join') {
    if (!a.invites.includes(key)) return 'permission';
    const err = eligible(ctx, key);
    if (err) return err;
    if (a.members.length >= 8) return 'conflict';
    a.members.push(newMember(key, 'member', slot));
    for (const g of s.alliances) g.invites = g.invites.filter(k => k !== key);
    return '';
  }
  if (!m) return 'permission';
  if (op === 'invite') {
    if (m.role === 'member') return 'permission';
    const err = eligible(ctx, who);
    if (err) return err;
    if (a.invites.length >= 8 || a.members.length >= 8 || a.invites.includes(who) ||
        s.alliances.filter(g => g.invites.includes(who)).length >= 8) return 'conflict';
    a.invites.push(who);
    return '';
  }
  if (op === 'role') {
    const target = member(a, who);
    if (m.role !== 'owner' || !target || m === target) return 'permission';
    if (!['owner', 'officer', 'member'].includes(cmd.role)) return 'invalid';
    if (cmd.role === 'owner') m.role = 'officer';
    target.role = cmd.role;
    return '';
  }
  if (op === 'ix') {
    const {g, c} = cmd;
    if (!int(g, 0, 100000) || (g && !city(c)) ||
        (cmd.pref !== undefined && !['normal', 'high', 'low'].includes(cmd.pref))) return 'invalid';
    if (g && a.c && c !== a.c) return 'conflict';
    if (g && g + fxGroupSites(s, key, c, slot) - m.g > (ctx.site(key, c)?.g || 0)) return 'stock';
    m.pref = cmd.pref ?? m.pref;
    m.g = g;
    if (g) a.c = c;
    else if (!a.members.some(v => v.g)) a.c = '';
    return '';
  }
  if (op === 'leave' || op === 'disband') {
    const close = op === 'disband';
    if (close !== (m.role === 'owner')) return 'permission';
    if (close && [...s.jobs, ...s.assets].some(p => p.group === a.id && active(p, slot))) return 'conflict';
    // Unconfirmed offers need a new proposer after a participant leaves. A live
    // signature is irrevocable and remains visible in the ex-member's wallet.
    const retain = p => p.group !== a.id || p.from || (!close && p.by !== key && !parties(p).includes(key));
    s.jobs = s.jobs.filter(retain);
    s.assets = s.assets.filter(retain);
    if (close) {
      for (const v of a.members) release(ctx, a, v);
      s.alliances = s.alliances.filter(g => g !== a);
    } else {
      release(ctx, a, m);
      a.members = a.members.filter(v => v !== m);
      if (!a.members.some(v => v.g)) a.c = '';
    }
    return '';
  }
  return 'invalid';
}

function available(ctx, a, participants) {
  if (!a || !participants.every(key => member(a, key))) return 'permission';
  return ctx.distinct(participants) ? '' : 'same_account';
}

function price(ctx, k, n) {
  const ref = ctx.ref(k);
  return int(n, Math.ceil(ref / 2), 2 * ref);
}

function room(rows, a, slot) {
  return rows.length < 384 && rows.filter(p => p.group === a.id && live(p, slot)).length < 4;
}

function jobCheck(ctx, a, p) {
  const err = available(ctx, a, parties(p));
  if (err) return err;
  let latency = 0;
  for (const l of p.legs) {
    if (!price(ctx, l.k, l.rate)) return 'price';
    const main = ctx.line(l.seller, l.k);
    if (!main || free(ctx, l.seller, l.k) < p.g) return 'stock';
    latency += main.ms;
    if (l.backup) {
      const spare = ctx.line(l.backup, l.k);
      if (!spare || free(ctx, l.backup, l.k) < p.g) return 'stock';
      if (!independent(main.domains, spare.domains)) return 'conflict';
    }
  }
  return latency > p.ms + 1e-6 ? 'latency' : '';
}

function tender(ctx, cmd, a) {
  const {s, key, slot} = ctx;
  if (!member(a, key)) return 'permission';
  if (!room(s.jobs, a, slot)) return 'conflict';
  const {g, ms, term} = cmd;
  if (!capacity(g) || !int(ms, 1, 2000) || !int(term, 1, QUARTER) ||
      !Array.isArray(cmd.legs) || !int(cmd.legs.length, 2, 4)) return 'invalid';
  const legs = [];
  for (const x of cmd.legs) {
    if (!pair(x?.k) || typeof x.seller !== 'string' ||
        (x.backup !== undefined && typeof x.backup !== 'string')) return 'invalid';
    if (x.backup === x.seller || legs.some(l => l.seller === x.seller)) return 'same_account';
    legs.push({k: x.k, seller: x.seller, backup: x.backup || '', rate: x.rate,
      delivered: 0, lat: 0, paid: 0, fine: 0, backupPaid: 0, npc: false, protected: false});
  }
  if (!contiguous(legs)) return 'invalid';
  const p = {group: a.id, by: key, g, term, ms, legs, revision: 1, created: slot,
    deadline: slot + INVITATION, from: 0, until: 0, signed: [], delivered: 0, lat: 0, paid: 0, protected: false};
  const error = jobCheck(ctx, a, p);
  if (error) return error;
  p.lat = legs.reduce((sum, l) => sum + (l.lat = ctx.line(l.seller, l.k).ms), 0);
  s.jobs.push({...p, id: ctx.id()});
  return '';
}

function negotiate(ctx, cmd, p) {
  const {s, key, slot} = ctx;
  if (!p || !pending(p, slot)) return 'stale';
  if (cmd.op === 'withdraw') {
    if (p.by !== key) return 'permission';
    s.jobs = s.jobs.filter(x => x !== p);
    return '';
  }
  if (cmd.revision !== p.revision) return 'stale';
  if (cmd.op === 'reprice') {
    if (!int(cmd.leg, 0, p.legs.length - 1)) return 'invalid';
    const l = p.legs[cmd.leg];
    if (l.seller !== key) return 'permission';
    if (!price(ctx, l.k, cmd.rate)) return 'price';
    l.rate = cmd.rate;
    p.revision++;
    p.signed = [];
    return '';
  }
  const approvers = parties(p);
  if (!approvers.includes(key)) return 'permission';
  if (p.signed.includes(key)) return 'stale';
  // A competing spot sale may have filled inventory since the first signature.
  // Do not reserve anything or accept the final signature until all checks pass.
  const err = jobCheck(ctx, find(s.alliances, p.group), p);
  if (err) return err;
  p.signed.push(key);
  if (p.signed.length === approvers.length) {
    p.from = slot;
    p.until = slot + p.term * SLOT;
    for (const l of p.legs) {
      const line = ctx.line(l.seller, l.k);
      l.normal = line.ms;
      l.primaryRisk = line.domains.slice();
      l.backupRisk = l.backup ? ctx.line(l.backup, l.k).domains.slice() : [];
    }
    deliver(ctx, p, slot, slot);
  }
  return '';
}

// A venture commissions one specific plant. A parallel healthy route must not
// stand in for a cut cable or a divested estate. The token is operator-scoped.
function plant(ctx, p) {
  return ctx.line(p.by, p.k)?.plants?.find(x => x.id === p.plant && x.kind === p.kind);
}

function assetCheck(ctx, a, p) {
  const err = available(ctx, a, parties(p));
  if (err) return err;
  if (ctx.s.assets.some(x => x !== p && x.by === p.by && active(x, ctx.slot) &&
      (p.c ? x.c === p.c : x.plant === p.plant))) return 'conflict';
  if (p.kind === 'estate' && (ctx.s.estates || []).some(x => x.by === p.by && x.plant === p.plant)) return 'conflict';
  if (p.kind === 'estate' && (ctx.s.estates || []).length >= 4096) return 'conflict';
  for (const x of p.parts) if (x.key !== p.by) {
    for (const c of p.c ? [p.c] : p.k.split('|')) {
      const site = ctx.site(x.key, c);
      if (!site || (!p.c && site.g < fxGroupSites(ctx.s, x.key, c, ctx.slot) + x.g)) return 'sites';
    }
  }
  if (p.c) {
    const g = ctx.site(p.by, p.c)?.g || 0;
    if (g < fxGroupSites(ctx.s, p.by, p.c, ctx.slot) + p.g) return 'stock';
  } else if (!(plant(ctx, p)?.g >= p.g) || free(ctx, p.by, p.k) < p.g) return 'stock';
  return '';
}

function venture(ctx, cmd, a) {
  const {s, key, slot} = ctx, {kind, g} = cmd;
  if (!member(a, key)) return 'permission';
  if (!room(s.assets, a, slot)) return 'conflict';
  if (!['estate', 'site', 'cable'].includes(kind) || !capacity(g) ||
      !Array.isArray(cmd.parts) || !int(cmd.parts.length, 2, 4) ||
      (kind === 'site' ? !city(cmd.c) : !pair(cmd.k) ||
        typeof cmd.plant !== 'string' || !/^[A-Za-z0-9_-]{1,48}$/.test(cmd.plant))) return 'invalid';
  if (!cmd.parts.every(x => typeof x?.key === 'string' && int(x.share, 1, 99)) ||
      !cmd.parts.some(x => x.key === key)) return 'invalid';
  const shares = cmd.parts.map(x => x.share);
  if (shares.reduce((a, b) => a + b, 0) !== 100) return 'invalid';
  const k = kind === 'site' ? '' : cmd.k, c = k ? '' : cmd.c;
  // A quarter's prepaid right, not client-supplied cash or an arbitrary resale.
  const price = g * (c ? 600 : ctx.ref(k) * (kind === 'estate' ? 2 : 3));
  const amount = split(price, shares), rights = split(g, shares);
  if (rights.includes(0)) return 'invalid';
  const parts = cmd.parts.map((x, i) =>
    ({key: x.key, share: x.share, amount: amount[i], g: rights[i], exit: 0, refund: 0}));
  const lead = kind === 'cable' ? 12 : kind === 'site' ? 6 : 1;
  const p = {group: a.id, kind, by: key, k, c, g, price, created: slot, deadline: slot + INVITATION,
    plant: k ? cmd.plant : '', lead, ready: 0, from: 0, until: 0, signed: [], parts};
  const err = assetCheck(ctx, a, p);
  if (err) return err;
  s.assets.push({...p, id: ctx.id()});
  return '';
}

function equity(ctx, cmd, p) {
  const {s, key, slot} = ctx;
  if (!p) return 'stale';
  const part = p.parts.find(v => v.key === key);
  if (!part) return 'permission';
  if (cmd.op === 'divest') {
    if (!active(p, slot) || part.exit) return 'stale';
    if (key === p.by && away(p, slot)) return 'conflict';
    part.exit = slot;
    part.refund = Math.floor(part.amount * 0.8 * Math.min(1, (p.until - slot) / (p.until - p.ready)));
    if (part.refund) ctx.pay(key, part.refund, 'divest');
    if (key === p.by) p.until = slot;
    return '';
  }
  if (!pending(p, slot) || p.signed.includes(key)) return 'stale';
  const err = assetCheck(ctx, find(s.alliances, p.group), p);
  if (err) return err;
  const final = p.signed.length + 1 === p.parts.length;
  if ((final ? p.parts : [part]).some(x => !(ctx.funds(x.key) >= x.amount))) return 'funds';
  p.signed.push(key);
  if (final) {
    if (p.kind === 'estate') (s.estates ||= []).push({by: p.by, plant: p.plant, id: p.id});
    for (const x of p.parts) ctx.pay(x.key, -x.amount, 'invest');
    p.from = slot;
    // Reserve now, open the customer handoff only after commissioning.
    p.ready = slot + p.lead * SLOT;
    p.until = p.ready + QUARTER * SLOT;
  }
  return '';
}

// Shared supply is apportioned by the DO across leases, joint assets and jobs.
// An offline participant still has a line. Only exhausted physical capacity
// starts the relief timer. Missing domains on a cut use the signed snapshot.
function measure(ctx, p, at) {
  const legs = p.legs.map(l => {
    const main = ctx.line(l.seller, l.k), spare = l.backup && ctx.line(l.backup, l.k);
    const primaryRisk = main?.domains?.length ? main.domains : l.primaryRisk;
    const backupRisk = spare?.domains?.length ? spare.domains : l.backupRisk;
    const actual = main ? Math.floor(p.g * ratio(ctx.capacity(l.seller, l.k, at))) : 0;
    const alternate = spare && independent(primaryRisk, backupRisk) ?
      Math.floor(p.g * ratio(ctx.capacity(l.backup, l.k, at))) : 0;
    // One live path and a hot standby. Adding the two would sell protected
    // bandwidth twice and mask partially damaged corridors.
    const failover = alternate > actual;
    const fault = actual || alternate ? 0 : l.fault || at;
    const npc = !!fault && at >= fault + GRACE && at < fault + GRACE + RELIEF;
    const delivered = npc ? p.g : Math.max(actual, alternate);
    const lat = npc ? Math.ceil(l.normal * 1.15) + 5 : (failover ? spare.ms : main?.ms ?? l.normal);
    return {fault, npc, delivered, lat, actual, alternate, failover,
      primaryRisk, backupRisk, protected: actual === p.g && alternate === p.g};
  });
  const lat = legs.reduce((n, x) => n + x.lat, 0);
  const delivered = Math.min(...legs.map(l => l.delivered));
  const protectedRoute = legs.every(l => l.protected && !legs.some(x => common(x.primaryRisk, l.backupRisk)));
  return {legs, lat, delivered, protected: protectedRoute};
}

// Keep fractional service accrual in the contract. A hundred reconnects and
// one catch-up must pay exactly the same whole dollars, even for 1 Gbps.
function units(l, field, milliDollars) {
  const value = (l[field] || 0) + milliDollars;
  l[field] = value % (1000 * MONTH);
  return Math.floor(value / (1000 * MONTH));
}

function deliver(ctx, p, at, end) {
  const result = measure(ctx, p, at);
  for (const x of result.legs) {
    if (!x.fault) continue;
    const start = x.fault + GRACE, stop = start + RELIEF;
    if (at < start) end = Math.min(end, start);
    else if (at < stop) end = Math.min(end, stop);
  }
  const count = (end - at) / SLOT;
  p.delivered = result.delivered;
  p.lat = result.lat;
  p.protected = result.protected;
  const quality = p.lat > p.ms ? Math.floor(1000 * p.ms / p.lat) : 1000;
  const excess = result.legs.map((x, i) => Math.max(0, Math.round((x.lat - p.legs[i].normal) * 1000)));
  // Attribution follows measured excess latency. If a group bid below its
  // own baseline, all segments share liability in proportion to delay.
  const blame = split(1000 - quality, excess.some(Boolean) ? excess : result.legs.map(x => Math.round(x.lat * 1000)));
  p.legs.forEach((l, i) => {
    const x = result.legs[i];
    l.fault = x.fault; l.npc = x.npc; l.lat = x.lat;
    l.protected = x.protected; l.delivered = x.delivered;
    if (!count) return;
    if (!x.npc && p.delivered) {
      const fee = units(l, x.failover ? 'alternateAcc' : 'mainAcc', l.rate * p.delivered * quality * count);
      if (fee) {
        ctx.pay(x.failover ? l.backup : l.seller, fee, x.failover ? 'backup' : 'segment');
        l[x.failover ? 'backupPaid' : 'paid'] += fee;
        p.paid += fee;
      }
    }
    // Only the operator of a short segment pays its shortfall. A functioning
    // backup earns the segment fee. NPC service is purchased, never credited.
    const liable = x.failover ? l.backup : l.seller;
    const damages = l.rate * ((p.g - x.delivered) * 250 + p.delivered * blame[i]) * count;
    let fine = units(l, x.failover ? 'alternateFine' : 'mainFine', damages);
    if (x.npc) {
      const cost = units(l, 'reliefAcc', ctx.ref(l.k) * p.g * 1200 * count);
      const insurance = Math.floor(((l.coverAcc || 0) + cost) / 4);
      l.coverAcc = ((l.coverAcc || 0) + cost) % 4;
      const covered = cover(find(ctx.s.alliances, p.group), insurance);
      l.covered = (l.covered || 0) + covered;
      fine += cost - covered;
    }
    if (fine) {
      ctx.pay(liable, -fine, x.npc ? 'npc' : 'fine');
      if (x.failover) l.backupFine = (l.backupFine || 0) + fine;
      else l.fine += fine;
    }
  });
  return end;
}

// The driver advances all signed contracts over [from,to), before removing
// expired leases. Split only at stock and timer changes, never 25,920 times per
// quarter. A later checkpoint can repeat the same interval without double pay.
export function fxSettleGroup(ctx, from, to) {
  const {s} = ctx;
  from = Math.max(from, s.groupSlot || 0);
  if (!(from < to)) return;
  const jobs = (s.jobs || []).filter(p => p.from && p.from < to && p.until > from);
  const cuts = new Set([from, to]);
  const cut = t => { if (t > from && t < to) cuts.add(t); };
  if (ctx.stock) {
    // No need to split the whole project book when an unrelated lease ends.
    for (const p of jobs) {
      cut(p.from); cut(p.until);
      for (const l of p.legs) for (const key of [l.seller, l.backup]) {
        if (key) for (const q of ctx.stock.schedule(key, l.k)) cut(q.until);
      }
    }
  } else if (jobs.length) {
    for (const x of [...(s.leases || []), ...(s.assets || []), ...jobs]) {
      cut(x.from); cut(x.until);
      for (const part of x.parts || []) cut(part.exit);
    }
  }
  // Dues accrue through the last completed UTC day. Keep daily boundaries
  // only when needed to compute an insurance limit during ongoing projects.
  const midnight = to - to % DAY;
  if (jobs.length && s.alliances?.some(a => a.dues)) {
    for (let t = from - from % DAY + DAY, end = Math.min(to, Math.max(...jobs.map(j => j.until))); t < end; t += DAY) cut(t);
  }
  const times = [...cuts].sort((a, b) => a - b);
  for (let i = 1; i < times.length; ++i) {
    const start = times[i - 1], stop = times[i];
    for (const p of jobs) if (active(p, start)) {
      let at = start;
      while (at < stop) at = deliver(ctx, p, at, stop);
    }
    if (stop % DAY === 0 || stop === to) {
      const through = Math.min(midnight, stop);
      for (const a of s.alliances || []) if (a.dues) for (const m of a.members) owes(ctx, a, m, through);
    }
  }
  s.groupSlot = to;
}

function drill(ctx, cmd) {
  const {s, key, slot} = ctx;
  const p = find(s.jobs, cmd.id);
  if (!p || !active(p, slot)) return 'stale';
  if (!member(find(s.alliances, p.group), key)) return 'permission';
  if (!int(cmd.leg, 0, p.legs.length - 1)) return 'invalid';
  if (s.challenges.length >= 256 || s.challenges.filter(x => x.group === p.group && active(x, slot)).length >= 4 ||
      s.challenges.some(x => x.job === p.id && x.leg === cmd.leg && active(x, slot))) return 'conflict';
  const {legs} = measure(ctx, p, slot);
  const target = legs[cmd.leg], part = p.legs[cmd.leg];
  const ceiling = Math.min(p.g, ...legs.filter((_, i) => i !== cmd.leg).map(l => l.delivered));
  const before = Math.min(ceiling, target.alternate);
  s.challenges.push({id: ctx.id(), group: p.group, job: p.id, leg: cmd.leg, k: part.k, g: p.g,
    from: slot, until: slot + INVITATION, before, after: before, helpers: [], ceiling, risk: target.primaryRisk,
    segments: legs.map((l, i) => ({key: p.legs[i].seller, k: p.legs[i].k,
      g: i === cmd.leg ? 0 : l.delivered, backup: i === cmd.leg ? l.alternate : 0}))});
  return '';
}

function assist(ctx, cmd) {
  const {s, key, slot} = ctx;
  const x = find(s.challenges, cmd.id);
  if (!x || !active(x, slot)) return 'stale';
  if (!member(find(s.alliances, x.group), key) || key === x.segments[x.leg].key) return 'permission';
  if (x.k !== cmd.k) return 'invalid';
  if (x.helpers.some(v => v.key === key)) return 'conflict';
  const line = ctx.line(key, x.k);
  const g = Math.min(x.ceiling - x.after, free(ctx, key, x.k));
  if (!line || !g) return 'stock';
  if (!independent(x.risk, line.domains)) return 'conflict';
  x.after += g;
  x.helpers.push({key, g});
  return '';
}

// Bounded recaps. Preserve all in-flight commitments, even for former members.
// Global cleanup only happens after the DO has completed interval settlement.
function prune(s, at) {
  for (const field of ['jobs', 'assets', 'challenges']) {
    const recent = new Map();
    const keep = [];
    for (const p of s[field].slice().reverse()) {
      if (!live(p, at)) {
        const n = recent.get(p.group) || 0;
        if (!p.from || p.until + 30 * DAY <= at || n >= 4) continue;
        recent.set(p.group, n + 1);
      }
      keep.push(p);
    }
    s[field] = keep.reverse();
  }
}

export function fxGroup(ctx, cmd) {
  const {s, slot, key} = ctx;
  if (!ctx.owner(key)) return 'permission';
  if (!cmd || typeof cmd.op !== 'string') return 'invalid';
  s.alliances ||= []; s.jobs ||= []; s.assets ||= []; s.challenges ||= [];
  prune(s, slot);
  const a = find(s.alliances, cmd.id);
  switch (cmd.op) {
    case 'tender': return tender(ctx, cmd, a);
    case 'confirm': case 'withdraw': case 'reprice': return negotiate(ctx, cmd, find(s.jobs, cmd.id));
    case 'venture': return venture(ctx, cmd, a);
    case 'invest': case 'divest': return equity(ctx, cmd, find(s.assets, cmd.id));
    case 'drill': return drill(ctx, cmd);
    case 'assist': return assist(ctx, cmd);
    default: return alliance(ctx, cmd, a);
  }
}

function memberView(ctx, a, m, inside) {
  const {key, role, g, paid} = m;
  if (!inside) return {key, role, g: 0, paid: 0, delivered: 0, lines: []};
  const lines = ctx.lines(key).map(l => ({k: l.k, g: l.g, free: free(ctx, key, l.k), ms: l.ms}))
    .filter(l => l.free).sort((x, y) => y.free - x.free).slice(0, 20);
  return {key, role, g, paid, pref: m.pref || 'normal', delivered: g ? Math.floor(g * fxGroupPortRate(ctx, key, a.c)) : 0, lines};
}

function jobView(ctx, p) {
  const {id, group, by, g, term, ms, revision, created, deadline, from, until, signed} = p;
  const r = active(p, ctx.slot) ? measure(ctx, p, ctx.slot) : p;
  return {id, group, by, g, term, ms, revision, created, deadline, from, until, signed: [...signed],
    delivered: r.delivered, lat: r.lat, paid: p.paid, protected: r.protected,
    legs: p.legs.map((l, i) => {
      const x = r.legs[i];
      return {k: l.k, seller: l.seller, rate: l.rate, backup: l.backup, delivered: x.delivered, lat: x.lat,
        protected: x.protected, npc: x.npc, paid: l.paid, fine: l.fine, covered: l.covered || 0,
        backupPaid: l.backupPaid, backupFine: l.backupFine || 0};
    })};
}

function assetView(ctx, p) {
  const ready = active(p, ctx.slot) && p.ready <= ctx.slot;
  const g = !ready ? 0 : p.c ? ctx.site(p.by, p.c)?.g || 0 : plant(ctx, p)?.g || 0;
  const sold = away(p, ctx.slot);
  const share = p.c ? fxGroupPortRate(ctx, p.by, p.c) : ratio(ctx.capacity(p.by, p.k, ctx.slot));
  const factor = Math.min(share, ratio(g / Math.max(1, sold)));
  const parts = p.parts.map(v => {
    let delivered = 0;
    if (ready && !v.exit && v.key === p.by) {
      // The operator retains local use of its residual capacity and can
      // consume it elsewhere. Do not present that use as a second entitlement.
      const room = p.c ? g - fxGroupSites(ctx.s, p.by, p.c, ctx.slot) : free(ctx, p.by, p.k);
      delivered = Math.max(0, Math.min(v.g, room, g - sold));
    } else if (ready && !v.exit) {
      let usable = factor;
      if (p.c && !ctx.site(v.key, p.c)) usable = 0;
      if (p.k) for (const c of p.k.split('|')) usable = Math.min(usable, fxGroupPortRate(ctx, v.key, c));
      delivered = Math.floor(v.g * usable + 1e-9);
    }
    return {...v, delivered};
  });
  const line = p.k && parts.some(x => x.key === ctx.key && x.delivered) && ctx.line(p.by, p.k);
  return {...p, signed: [...p.signed], parts, ms: line?.ms || 0, domains: [...(line?.domains || [])]};
}

export function fxGroupView(ctx) {
  const {s, key, slot} = ctx;
  const groups = new Set();
  const alliances = [];
  for (const a of s.alliances || []) {
    const inside = !!member(a, key);
    if (!inside && !a.invites.includes(key)) continue;
    if (inside) groups.add(a.id);
    alliances.push({id: a.id, name: a.name, c: a.c, dues: a.dues, bank: inside ? a.bank : 0,
      invites: inside ? [...a.invites] : [key], members: a.members.map(m => memberView(ctx, a, m, inside))});
  }
  const visible = p => (live(p, slot) || p.from && p.until + 30 * DAY > slot) &&
    (groups.has(p.group) || parties(p).includes(key) || p.by === key);
  const jobs = (s.jobs || []).filter(visible).map(p => jobView(ctx, p));
  const assets = (s.assets || []).filter(visible).map(p => assetView(ctx, p));
  const challenges = (s.challenges || []).filter(p => groups.has(p.group) && p.until + 30 * DAY > slot)
    .map(({id, group, job, leg, k, g, from, until, before, after, helpers, segments}) =>
      ({id, group, job, leg, k, g, from, until, before, after,
        helpers: helpers.map(h => ({...h})), segments: segments.map(x => ({...x}))}));
  const ownEstates = (s.estates || []).filter(x => x.by === key).map(x => x.plant);
  return {alliances, jobs, assets, challenges, ownEstates};
}
