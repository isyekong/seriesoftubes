'use strict';
// End-to-end tests for Phase 2 + Phase 3:
// Cloudflare SQLite Durable Object Multiplayer Relay (FedRelayDO), account-linked 5-network cap,
// native tubes-fed.1 protocol compatibility (hello/welcome/challenge/proof/auth/put/state/sub/
// fetch/servers/rank/rankwhy/facets/nets/ping), and /admin multiplayer governance.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');

/* ---------- Mock Cloudflare D1, R2, and SQLite Durable Object ---------- */

function createMockD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(ROOT, 'migrations/0001_cloud_saves.sql'), 'utf8'));
  db.exec(fs.readFileSync(path.join(ROOT, 'migrations/0002_security_and_admin.sql'), 'utf8'));
  return {
    _raw: db,
    prepare(sql) {
      let args = [];
      const stmt = db.prepare(sql);
      return {
        bind(...v) { args = v; return this; },
        async first() { const r = stmt.get(...args); return r === undefined ? null : r; },
        async all() { return { results: stmt.all(...args) }; },
        async run() { const info = stmt.run(...args); return { success: true, meta: { changes: Number(info.changes || 0) } }; },
      };
    },
  };
}

function createMockR2() {
  const map = new Map();
  return {
    _map: map,
    async put(key, val) { map.set(key, Buffer.from(val)); },
    async get(key) { const b = map.get(key); return b ? { body: new Uint8Array(b) } : null; },
    async delete(key) { map.delete(key); },
  };
}

class MockSocket {
  constructor() {
    this.peer = null;
    this.closed = false;
    this.attachment = null;
    this.sent = [];
    this.listeners = { message: [], close: [] };
    this._onServerMessage = null;
    this._onServerClose = null;
  }
  serializeAttachment(v) { this.attachment = JSON.parse(JSON.stringify(v)); }
  deserializeAttachment() { return this.attachment ? JSON.parse(JSON.stringify(this.attachment)) : null; }
  addEventListener(ev, fn) { if (this.listeners[ev]) this.listeners[ev].push(fn); }
  send(data) {
    if (this.closed) throw new Error('socket_closed');
    if (this.peer) {
      if (this.peer._onServerMessage) {
        this.peer._onServerMessage(data);
      } else {
        this.peer.sent.push(data);
        for (const fn of this.peer.listeners.message) fn({ data });
      }
    }
  }
  close(code = 1000, reason = '') {
    if (this.closed) return;
    this.closed = true;
    for (const fn of this.listeners.close) fn({ code, reason });
    if (this.peer && !this.peer.closed) {
      this.peer.closed = true;
      if (this.peer._onServerClose) this.peer._onServerClose();
      for (const fn of this.peer.listeners.close) fn({ code, reason });
    }
  }
}

class MockWebSocketPair {
  constructor() {
    const a = new MockSocket();
    const b = new MockSocket();
    a.peer = b;
    b.peer = a;
    this[0] = a;
    this[1] = b;
  }
}

function createMockFedDoNamespace(FedRelayDO, envRef) {
  const instances = new Map();
  return {
    idFromName(name) { return `do:${name}`; },
    get(id) {
      let inst = instances.get(id);
      if (!inst) {
        const sqlDb = new DatabaseSync(':memory:');
        const liveSockets = new Set();
        const ctx = {
          storage: {
            sql: {
              exec(query, ...params) {
                const stmt = sqlDb.prepare(query);
                const trimmed = query.trim().toUpperCase();
                if (trimmed.startsWith('SELECT')) {
                  const rows = stmt.all(...params);
                  return { toArray: () => rows, rowsWritten: 0 };
                }
                const info = stmt.run(...params);
                return { toArray: () => [], rowsWritten: Number(info.changes || 0) };
              },
            },
          },
          acceptWebSocket(serverWs) {
            liveSockets.add(serverWs);
            serverWs._onServerMessage = (data) => {
              inst._pending = (inst._pending || Promise.resolve()).then(() => inst.webSocketMessage(serverWs, data));
            };
            serverWs._onServerClose = () => {
              liveSockets.delete(serverWs);
              inst.webSocketClose(serverWs);
            };
            const origClose = serverWs.close.bind(serverWs);
            serverWs.close = (code, reason) => {
              liveSockets.delete(serverWs);
              origClose(code, reason);
            };
          },
          getWebSockets() {
            return [...liveSockets].filter((ws) => !ws.closed);
          },
        };
        inst = new FedRelayDO(ctx, envRef);
        inst._sqlDb = sqlDb;
        instances.set(id, inst);
      }
      return {
        fetch: (req) => inst.fetch(req),
        _inst: inst,
      };
    },
    _instances: instances,
  };
}

/* ---------- Load real game federation verifier functions ---------- */

function loadGameFedCtx() {
  const sandbox = {
    console,
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    Array,
    Object,
    Map,
    Set,
    Math,
    Number,
    String,
    Boolean,
    BigInt,
    JSON,
    Date,
    Promise,
    Error,
    RegExp,
    parseInt,
    decodeURIComponent,
    fedBadName: () => false,
    fedSafeDesc: (s) => String(s || ''),
  };
  vm.createContext(sandbox);
  for (const rel of [
    'src/game/60-features/81-fed-core.js',
    'src/game/60-features/82-fed-box.js',
    'src/game/60-features/82-fed-records.js',
    'src/game/60-features/83-fed-servers.js',
    'src/game/60-features/84-fed-rules.js',
    'src/game/60-features/85-fed-slices.js',
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
  }
  vm.runInContext('Object.assign(this, { fedBoxPub });', sandbox);
  return sandbox;
}

/* ---------- Test Helpers ---------- */

function solvePow(salt, bits) {
  for (let n = 0; n < 2000000; n++) {
    const nonce = n.toString(36);
    const h = crypto.createHash('sha256').update(`${salt}:${nonce}`).digest();
    let rem = bits;
    let ok = true;
    for (let i = 0; i < h.length && rem > 0; i++) {
      if (rem >= 8) { if (h[i] !== 0) { ok = false; break; } rem -= 8; }
      else { if ((h[i] & ((0xff << (8 - rem)) & 0xff)) !== 0) ok = false; rem = 0; }
    }
    if (ok) return nonce;
  }
  throw new Error('pow_failed');
}

async function registerAndLogin(handleRequest, env, origin, { username, email, displayName, password }) {
  const chRes = await handleRequest(new Request(`${origin}/api/auth/challenge`, { headers: { origin } }), env);
  assert.equal(chRes.status, 200);
  const ch = await chRes.json();
  const nonce = solvePow(ch.salt, ch.bits);
  const regRes = await handleRequest(
    new Request(`${origin}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin },
      body: JSON.stringify({ username, email, displayName, password, pow: { id: ch.id, nonce } }),
    }),
    env
  );
  assert.equal(regRes.status, 201, `register ${username} failed: ${regRes.status}`);
  const setCookie = regRes.headers.get('set-cookie');
  const cookie = setCookie.split(';')[0];
  const data = await regRes.json();
  return { cookie, user: data.user };
}

async function connectClientWs(handleRequest, env, origin, cookie) {
  const res = await handleRequest(
    new Request(`${origin}/fed`, {
      method: 'GET',
      headers: {
        upgrade: 'websocket',
        'sec-websocket-protocol': 'tubes-fed.1',
        origin,
        ...(cookie ? { cookie } : {}),
      },
    }),
    env
  );
  return res;
}

class TestClient {
  constructor(ws, doInst) {
    this.ws = ws;
    this.doInst = doInst;
    this.nid = 0;
    this.inbox = [];
    ws.addEventListener('message', (e) => {
      this.inbox.push(JSON.parse(e.data));
    });
  }
  async send(obj) {
    this.ws.send(JSON.stringify(obj));
    await (this.doInst._pending || Promise.resolve());
    await new Promise((r) => setTimeout(r, 0));
  }
  async ask(obj) {
    const id = ++this.nid;
    const before = this.inbox.length;
    await this.send({ ...obj, id });
    return this.inbox.slice(before).find((m) => m.id === id) || null;
  }
  async askMany(obj) {
    const id = ++this.nid;
    const before = this.inbox.length;
    await this.send({ ...obj, id });
    const frames = this.inbox.slice(before).filter((m) => m.id === id);
    const items = [];
    for (const f of frames) if (Array.isArray(f.items)) items.push(...f.items);
    const last = frames[frames.length - 1] || null;
    return { frames, items, last };
  }
}

/* ---------- Test Runner ---------- */

async function run() {
  const workerMod = await import(pathToFileURL(path.join(ROOT, 'worker/index.js')).href);
  const { handleRequest, FedRelayDO } = workerMod;
  const game = loadGameFedCtx();

  const ORIGIN = 'https://seriesoftubes.yuanli.moe';
  const WS_URL = 'wss://seriesoftubes.yuanli.moe/fed';
  let mockNowSec = 1770000000; // Well after FED_EPOCH (1735689600)

  const env = {
    DB: createMockD1(),
    SAVES_BUCKET: createMockR2(),
    POW_BITS: '8', // Fast in unit tests
    ADMIN_USERS: 'adminuser',
    FED_PUBLIC_URL: WS_URL,
    FED_SERVER_NAME: 'Series of Tubes CN Official',
    WebSocketPair: MockWebSocketPair,
    _nowSec: () => mockNowSec,
    _upgradeResponse: (client, headers) => ({ status: 101, webSocket: client, headers: new Headers(headers) }),
  };
  env.FED_RELAY = createMockFedDoNamespace(FedRelayDO, env);

  const passed = [];
  const test = async (name, fn) => {
    await fn();
    passed.push(name);
    console.log(`  ok - ${name}`);
  };

  let admin, alice, bob, eve;
  let mpInfo;
  let doInst;
  let aliceKey, bobKey, eveKey;
  let aliceCli, bobCli, eveCli;
  let aliceAnnId, bobAnnId;

  await test('1. Public /api/mp/info exposes valid signed registry entry & /fed blocks unauthenticated/cross-origin upgrades', async () => {
    const infoRes = await handleRequest(new Request(`${ORIGIN}/api/mp/info`), env);
    assert.equal(infoRes.status, 200);
    mpInfo = await infoRes.json();
    assert.equal(mpInfo.configured, true);
    assert.equal(mpInfo.requiresAuth, true);
    assert.equal(mpInfo.maxNetsPerUser, 5);
    assert.equal(mpInfo.url, WS_URL);

    // Verify with REAL game fedRegEntry()
    const regCheck = await game.fedRegEntry(mpInfo.entry, mockNowSec);
    assert.equal(regCheck.ok, true, `fedRegEntry failed: ${regCheck.error}`);
    assert.equal(regCheck.id, mpInfo.serverId);
    assert.equal(regCheck.nodes[0].url, WS_URL);

    // Unauthenticated WS upgrade -> 401
    const unauth = await connectClientWs(handleRequest, env, ORIGIN, '');
    assert.equal(unauth.status, 401);

    // Spoofed X-Sot-User-Id header without cookie -> still 401
    const spoof = await handleRequest(
      new Request(`${ORIGIN}/fed`, {
        headers: { upgrade: 'websocket', 'sec-websocket-protocol': 'tubes-fed.1', origin: ORIGIN, 'x-sot-user-id': 'u_fakeadmin1234' },
      }),
      env
    );
    assert.equal(spoof.status, 401);

    // Cross-origin -> 403
    const xOrigin = await handleRequest(
      new Request(`${ORIGIN}/fed`, {
        headers: { upgrade: 'websocket', 'sec-websocket-protocol': 'tubes-fed.1', origin: 'https://evil.example' },
      }),
      env
    );
    assert.equal(xOrigin.status, 403);

    // Missing subprotocol -> 400
    const badProto = await handleRequest(
      new Request(`${ORIGIN}/fed`, { headers: { upgrade: 'websocket', origin: ORIGIN } }),
      env
    );
    assert.equal(badProto.status, 400);

    doInst = env.FED_RELAY.get(env.FED_RELAY.idFromName('main'))._inst;
  });

  await test('2. Authenticated Alice, Bob & Eve complete handshake, cryptographic challenge/proof & bound auth', async () => {
    admin = await registerAndLogin(handleRequest, env, ORIGIN, { username: 'adminuser', email: 'admin@example.com', displayName: '管理员', password: 'Password123!' });
    alice = await registerAndLogin(handleRequest, env, ORIGIN, { username: 'alice', email: 'alice@example.com', displayName: '爱丽丝', password: 'Password123!' });
    bob = await registerAndLogin(handleRequest, env, ORIGIN, { username: 'bob', email: 'bob@example.com', displayName: '鲍勃', password: 'Password123!' });
    eve = await registerAndLogin(handleRequest, env, ORIGIN, { username: 'eve', email: 'eve@example.com', displayName: '伊芙', password: 'Password123!' });

    aliceKey = await game.fedNewKey();
    bobKey = await game.fedNewKey();
    eveKey = await game.fedNewKey();

    async function handshake(userCookie, keyPair) {
      const up = await connectClientWs(handleRequest, env, ORIGIN, userCookie);
      assert.equal(up.status, 101);
      assert.equal(up.headers.get('sec-websocket-protocol'), 'tubes-fed.1');
      const cli = new TestClient(up.webSocket, doInst);
      await cli.send({ m: 'hello', vers: [1], role: 'client', feats: ['ix2', 'cloud'] });
      const wel = cli.inbox.find((x) => x.m === 'welcome');
      assert.ok(wel, 'expected welcome frame');
      assert.equal(wel.server, mpInfo.serverId);
      assert.ok(wel.feats.includes('bind') && wel.feats.includes('state'));

      // Challenge / proof verified by real game fedProofErr
      const nonceBytes = new Uint8Array(32);
      crypto.getRandomValues(nonceBytes);
      const nonce = game.fedB64(nonceBytes);
      const prf = await cli.ask({ m: 'challenge', nonce });
      assert.equal(prf.m, 'proof');
      const pe = await game.fedProofErr(prf.proof, nonce, wel.server, wel.node, mockNowSec);
      assert.equal(pe, null, `fedProofErr failed: ${pe}`);

      // Bound auth signed by real game fedAuthMake
      const authMsg = await game.fedAuthMake(keyPair.priv, wel.node, wel.server, mockNowSec, wel.nonce, WS_URL);
      const ack = await cli.ask(authMsg);
      assert.equal(ack.m, 'ack', `auth failed: ${JSON.stringify(ack)}`);
      return { cli, wel };
    }

    aliceCli = (await handshake(alice.cookie, aliceKey)).cli;
    bobCli = (await handshake(bob.cookie, bobKey)).cli;
    eveCli = (await handshake(eve.cookie, eveKey)).cli;

    // Ping/pong
    const pong = await aliceCli.ask({ m: 'ping' });
    assert.equal(pong.m, 'pong');
    assert.equal(pong.now, mockNowSec);

    // Servers catalog gossip
    const cat = await aliceCli.ask({ m: 'servers' });
    assert.equal(cat.m, 'catalog');
    assert.equal(cat.entries.length, 1);
    assert.equal(cat.entries[0].path[0], mpInfo.serverId);
  });

  await test('3. Announce, stats, memory-only state (0 SQLite writes), and private sealed offer/accept privacy', async () => {
    const foundedDay = Math.floor(mockNowSec / 86400) - 45;
    async function makeAnn(keyPair, name, home) {
      const asn = await game.fedAsn(keyPair.pub);
      const box = await game.fedBoxPub(keyPair.priv);
      return game.fedSignRec(keyPair.priv, 'announce', {
        name, asn, box, home, day: 120, founded: foundedDay,
        pops: ['pek', 'sha', 'hkg'], ix: ['hkg'], cust: 42,
        mix: { content: 300, eyeball: 500, enterprise: 200 },
        traffic: { in: 12000, out: 15000 }, policy: 'open',
        rates: { transit: { perGbps: 500, commit: [], term: 30 } },
        auto: { peering: 'auto', transit: 'auto', pni: 'review', swap: 'review', consortium: 'review', port: 'review', wave: 'review', cofound: 'review', edge: 'review', onramp: 'review' },
      }, mockNowSec);
    }

    const annA = await makeAnn(aliceKey, 'AliceNet', 'CN');
    const annB = await makeAnn(bobKey, 'BobNet', 'HK');
    const annE = await makeAnn(eveKey, 'EveNet', 'US');

    // Subscribe all 3 before publishing so we verify real-time fanout + privacy
    await aliceCli.askMany({ m: 'sub', kinds: ['announce', 'offer', 'accept', 'decline', 'leave', 'hide'], since: '' });
    await bobCli.askMany({ m: 'sub', kinds: ['announce', 'offer', 'accept', 'decline', 'leave', 'hide'], since: '' });
    await eveCli.askMany({ m: 'sub', kinds: ['announce', 'offer', 'accept', 'decline', 'leave', 'hide'], since: '' });

    const rA = await aliceCli.ask({ m: 'put', rec: annA });
    assert.equal(rA.m, 'ack');
    assert.ok(rA.rcpt);
    aliceAnnId = rA.rid;
    // Verify receipt with REAL game fedRcptErr
    const rcErr = await game.fedRcptErr(rA.rcpt, annA, rA.rid, mpInfo.serverId, [mpInfo.entry.genesis.body.node.key], mockNowSec);
    assert.equal(rcErr, null, `fedRcptErr failed: ${rcErr}`);

    const rB = await bobCli.ask({ m: 'put', rec: annB });
    assert.equal(rB.m, 'ack');
    bobAnnId = rB.rid;
    const rE = await eveCli.ask({ m: 'put', rec: annE });
    assert.equal(rE.m, 'ack');

    // Bob received Alice's announce in real-time fanout
    assert.ok(bobCli.inbox.some((f) => f.m === 'recs' && f.items.some((it) => it.rec.key === aliceKey.pub && it.rec.kind === 'announce')));

    // Sealed private peering offer Alice -> Bob
    const bobBox = await game.fedBoxPub(bobKey.priv);
    const offerBodyClear = { to: bobKey.pub, deal: 'peering', basis: bobAnnId, terms: { at: ['hkg'], via: 'ix' } };
    const envStub = { v: 1, kind: 'offer', key: aliceKey.pub, t: mockNowSec, body: { to: bobKey.pub } };
    const enc = await game.fedSeal(aliceKey.priv, aliceKey.pub, bobKey.pub, bobBox, envStub, offerBodyClear);
    const offerRec = await game.fedSignRec(aliceKey.priv, 'offer', { to: bobKey.pub, enc }, mockNowSec);
    const putOffer = await aliceCli.ask({ m: 'put', rec: offerRec });
    assert.equal(putOffer.m, 'ack');

    // Bob MUST receive Alice's offer, Eve MUST NOT!
    assert.ok(bobCli.inbox.some((f) => f.m === 'recs' && f.items.some((it) => it.rec.kind === 'offer' && it.rec.body.to === bobKey.pub)));
    assert.ok(!eveCli.inbox.some((f) => f.m === 'recs' && f.items.some((it) => it.rec.kind === 'offer')));

    // Publish stats (stored in SQLite) and live state (memory-only, 0 SQLite writes)
    const statsA = await game.fedSignRec(aliceKey.priv, 'stats', {
      mode: 'normal', pops: { pek: 3, sha: 2, hkg: 1 }, traffic: [{ key: bobKey.pub, in: 5000, out: 4000 }], total: 25000, tier1: false, shareCountry: false,
    }, mockNowSec);
    const statsB = await game.fedSignRec(bobKey.priv, 'stats', {
      mode: 'normal', pops: { hkg: 4, tyo: 4 }, traffic: [{ key: aliceKey.pub, in: 4000, out: 5000 }], total: 40000, tier1: true, shareCountry: false,
    }, mockNowSec);
    const statsE = await game.fedSignRec(eveKey.priv, 'stats', {
      mode: 'normal', pops: { lax: 2 }, traffic: [], total: 8000, tier1: false, shareCountry: false,
    }, mockNowSec);
    assert.equal((await aliceCli.ask({ m: 'put', rec: statsA })).m, 'ack');
    assert.equal((await bobCli.ask({ m: 'put', rec: statsB })).m, 'ack');
    assert.equal((await eveCli.ask({ m: 'put', rec: statsE })).m, 'ack');

    // Live states (memory-only)
    const stateA = await game.fedSignRec(aliceKey.priv, 'state', {
      mode: 'normal', pops: { pek: 5, sha: 3, hkg: 2 }, traffic: [{ key: bobKey.pub, in: 9000, out: 7000 }], total: 35000, tier1: false, shareCountry: false,
    }, mockNowSec);
    const stateB = await game.fedSignRec(bobKey.priv, 'state', {
      mode: 'normal', pops: { hkg: 4, tyo: 5 }, traffic: [{ key: aliceKey.pub, in: 7000, out: 9000 }], total: 50000, tier1: true, shareCountry: false,
    }, mockNowSec);
    assert.equal((await aliceCli.ask({ m: 'state', rec: stateA })).m, 'ack');
    assert.equal((await bobCli.ask({ m: 'state', rec: stateB })).m, 'ack');

    // Verify 0 state rows in DO SQLite
    const stateRows = doInst._sqlDb.prepare("SELECT COUNT(*) AS c FROM records WHERE kind = 'state'").get();
    assert.equal(Number(stateRows.c), 0, 'state records must NEVER write to SQLite');
  });

  await test('4. Exact rank + rankwhy spot-check matches fedRankOne & fedNowOne 100% (plus facets & nets)', async () => {
    // Advance clock by 1 slot (+300s) so the stats submitted in the previous slot are now in current window
    mockNowSec += 300;
    const nodeKey = mpInfo.entry.genesis.body.node.key;
    const srvsForCheck = [{ id: mpInfo.serverId, source: 'registry', nodes: [{ key: nodeKey }] }];

    // Helper mimicking real client fedWhyRun + fedRankRow verification
    async function verifyBoard(cli, myKey, board, measure) {
      const req = { m: 'rank', board, measure, division: 'all', filters: {}, n: 50 };
      const ans = await cli.ask(req);
      assert.equal(ans.m, 'ranks');
      const checkedAns = game.fedRanksOk(ans);
      assert.ok(checkedAns, `fedRanksOk rejected ${board}/${measure}: ${JSON.stringify(ans)}`);
      assert.ok(ans.rows.length >= 2, `expected rows on ${board}/${measure}`);

      // Spot-check EVERY returned row via rankwhy
      for (const row of ans.rows) {
        const why = await cli.askMany({ m: 'rankwhy', board, measure, division: 'all', filters: {}, key: row.key, at: ans.at });
        assert.equal(why.last.slot, ans.slot);
        assert.equal(why.last.at, ans.at);
        const recs = [];
        const anns = new Map();
        const states = [];
        for (const it of why.items) {
          if (it.rec.kind === 'state') {
            const c = await game.fedCheck(it.rec, ans.at, { kinds: { state: 1 } });
            assert.equal(c.ok, true);
            states.push({ id: c.id, key: c.rec.key, t: c.rec.t, body: c.rec.body });
          } else {
            const c = await game.fedCheck(it.rec, mockNowSec);
            assert.equal(c.ok, true);
            if (c.rec.kind === 'announce') anns.set(c.rec.key, c.rec.body);
            if (c.rec.kind === 'stats') {
              assert.ok(it.rcpt && it.rcpt.length > 0);
              const re = await game.fedRcptErr(it.rcpt[0], c.rec, c.id, mpInfo.serverId, [nodeKey], mockNowSec);
              assert.equal(re, null);
              recs.push({ id: c.id, key: c.rec.key, slot: it.rcpt[0].t, t: c.rec.t, body: c.rec.body, cc: it.rcpt[0].body.cc || null });
            }
          }
        }
        const founded = {};
        for (const [k, b] of anns) founded[k] = b.founded;
        const q = { now: ans.at, board, measure, division: 'all', exclude: [], cities: null, filters: {}, founded };
        const calc = measure === 'now'
          ? game.fedNowOne(q, row.key, states, anns.get(row.key) || null, null)
          : game.fedRankOne(q, row.key, recs, anns.get(row.key) || null, states);
        assert.equal(calc.kept, true, `${board}/${measure} kept mismatch for ${row.key}`);
        assert.equal(calc.value, row.value, `${board}/${measure} value mismatch: server=${row.value} client=${calc.value}`);
      }
      // Verify me row
      if (myKey) {
        const mine = ans.rows.find((r) => r.key === myKey);
        if (mine) assert.deepEqual(ans.me, { rank: mine.rank, value: mine.value });
      }
    }

    await verifyBoard(aliceCli, aliceKey.pub, 'pops', 'total');
    await verifyBoard(aliceCli, aliceKey.pub, 'pops', 'now');
    await verifyBoard(aliceCli, aliceKey.pub, 'traffic', 'now');
    await verifyBoard(aliceCli, aliceKey.pub, 'total', 'total');

    // Facets & Nets
    const fac = await aliceCli.ask({ m: 'facets' });
    assert.equal(fac.m, 'facets');
    assert.ok(fac.homes.includes('CN') && fac.homes.includes('HK'));

    const ns = await aliceCli.ask({ m: 'nets', keys: [bobKey.pub] });
    assert.equal(ns.m, 'netstats');
    assert.equal(ns.nets.length, 1);
    assert.equal(ns.nets[0].tier1, true);
    assert.equal(ns.nets[0].pops, 8);
    assert.equal(ns.reports.length, 1);
    assert.equal(ns.reports[0].key, bobKey.pub);
    assert.equal(ns.reports[0].in, 4000);
    assert.equal(ns.reports[0].out, 5000);
  });

  await test('5. Account-linked 5-network cap, anti-hijacking, leave slot release & self-unbind', async () => {
    const aliceKeys = [aliceKey];
    async function authNewKey(userCookie, keyPair) {
      const up = await connectClientWs(handleRequest, env, ORIGIN, userCookie);
      const cli = new TestClient(up.webSocket, doInst);
      await cli.send({ m: 'hello', vers: [1], role: 'client', feats: ['ix2', 'cloud'] });
      const wel = cli.inbox.find((x) => x.m === 'welcome');
      const authMsg = await game.fedAuthMake(keyPair.priv, wel.node, wel.server, mockNowSec, wel.nonce, WS_URL);
      const res = await cli.ask(authMsg);
      return { cli, res };
    }

    // Bind networks #2..#5 for Alice
    const extraClients = [];
    for (let i = 2; i <= 5; i++) {
      const kp = await game.fedNewKey();
      aliceKeys.push(kp);
      const { cli, res } = await authNewKey(alice.cookie, kp);
      assert.equal(res.m, 'ack', `network #${i} should succeed`);
      extraClients.push(cli);
    }

    // Network #6 for Alice -> MUST fail with too_many
    const key6 = await game.fedNewKey();
    const res6 = await authNewKey(alice.cookie, key6);
    assert.equal(res6.res.m, 'err');
    assert.equal(res6.res.code, 'too_many');
    res6.cli.ws.close();

    // Cross-account hijack: Bob tries to auth with Alice's key #1 -> MUST fail with refused
    const hijack = await authNewKey(bob.cookie, aliceKey);
    assert.equal(hijack.res.m, 'err');
    assert.equal(hijack.res.code, 'refused');
    hijack.cli.ws.close();

    // Check GET /api/mp/my-networks for Alice
    const myRes = await handleRequest(new Request(`${ORIGIN}/api/mp/my-networks`, { headers: { cookie: alice.cookie, origin: ORIGIN } }), env);
    assert.equal(myRes.status, 200);
    const myData = await myRes.json();
    assert.equal(myData.activeCount, 5);
    assert.equal(myData.maxNetsPerUser, 5);

    // Bob cannot unbind Alice's network -> 404
    const badUnbind = await handleRequest(
      new Request(`${ORIGIN}/api/mp/unbind`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: bob.cookie, origin: ORIGIN },
        body: JSON.stringify({ pubKey: aliceKeys[4].pub }),
      }),
      env
    );
    assert.equal(badUnbind.status, 404);

    // Alice self-unbinds network #5 -> frees slot -> network #6 now succeeds!
    const okUnbind = await handleRequest(
      new Request(`${ORIGIN}/api/mp/unbind`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: alice.cookie, origin: ORIGIN },
        body: JSON.stringify({ pubKey: aliceKeys[4].pub }),
      }),
      env
    );
    assert.equal(okUnbind.status, 200);
    assert.equal(extraClients[3].ws.closed, true, 'unbind must kick live socket of released network');

    const res6Ok = await authNewKey(alice.cookie, key6);
    assert.equal(res6Ok.res.m, 'ack', 'network #6 should succeed after releasing #5');
    res6Ok.cli.ws.close();
    for (const c of extraClients) c.ws.close();
  });

  await test('6. Admin MP governance: player report, exclude/broadcast/kick, unexclude, user disable auto-kick & cleanup', async () => {
    // Alice submits a report about Eve
    const repRec = await game.fedSignRec(aliceKey.priv, 'report', { server: mpInfo.serverId, target: eveKey.pub, reason: 'cheating' }, mockNowSec);
    assert.equal((await aliceCli.ask({ m: 'put', rec: repRec })).m, 'ack');

    // Non-admin blocked from /api/admin/mp/overview
    const forb = await handleRequest(new Request(`${ORIGIN}/api/admin/mp/overview`, { headers: { cookie: alice.cookie, origin: ORIGIN } }), env);
    assert.equal(forb.status, 403);

    // Admin fetches MP overview -> sees networks + report
    const ovRes = await handleRequest(new Request(`${ORIGIN}/api/admin/mp/overview`, { headers: { cookie: admin.cookie, origin: ORIGIN } }), env);
    assert.equal(ovRes.status, 200);
    const ov = await ovRes.json();
    assert.equal(ov.configured, true);
    assert.ok(ov.onlineSockets >= 3);
    assert.equal(ov.reports.length, 1);
    assert.equal(ov.reports[0].targetKey, eveKey.pub);
    assert.equal(ov.reports[0].reason, 'cheating');

    // Admin excludes Eve -> Eve socket closed, Alice receives excluded broadcast, Eve removed from rankings
    const beforeAliceLen = aliceCli.inbox.length;
    const exRes = await handleRequest(
      new Request(`${ORIGIN}/api/admin/mp/exclude`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: admin.cookie, origin: ORIGIN },
        body: JSON.stringify({ pubKey: eveKey.pub, reason: 'cheating' }),
      }),
      env
    );
    assert.equal(exRes.status, 200);
    const exJson = await exRes.json();
    assert.equal(exJson.kicked, 1);
    assert.equal(eveCli.ws.closed, true, 'excluded network socket must be closed immediately');

    const exclPush = aliceCli.inbox.slice(beforeAliceLen).find((m) => m.m === 'excluded');
    assert.ok(exclPush && exclPush.keys.includes(eveKey.pub), 'online peers must receive excluded broadcast');

    const rkAfter = await aliceCli.ask({ m: 'rank', board: 'pops', measure: 'total', division: 'all', filters: {}, n: 50 });
    assert.ok(!rkAfter.rows.some((r) => r.key === eveKey.pub), 'excluded network must not appear in rankings');

    // Admin unexcludes Eve
    const unexRes = await handleRequest(
      new Request(`${ORIGIN}/api/admin/mp/unexclude`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: admin.cookie, origin: ORIGIN },
        body: JSON.stringify({ pubKey: eveKey.pub }),
      }),
      env
    );
    assert.equal(unexRes.status, 200);

    // Admin disables Bob -> Bob live WS immediately closed AND reconnect returns 401
    const disRes = await handleRequest(
      new Request(`${ORIGIN}/api/admin/users/${bob.user.id}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: admin.cookie, origin: ORIGIN },
        body: JSON.stringify({ disabled: true }),
      }),
      env
    );
    assert.equal(disRes.status, 200);
    assert.equal(bobCli.ws.closed, true, 'disabling user must immediately kick their live multiplayer socket');

    const bobRetry = await connectClientWs(handleRequest, env, ORIGIN, bob.cookie);
    assert.equal(bobRetry.status, 401, 'disabled user cannot reconnect to /fed');

    // Admin cleanup runs cleanly
    const clRes = await handleRequest(
      new Request(`${ORIGIN}/api/admin/mp/cleanup`, { method: 'POST', headers: { cookie: admin.cookie, origin: ORIGIN } }),
      env
    );
    assert.equal(clRes.status, 200);
    const cl = await clRes.json();
    assert.equal(cl.ok, true);

    aliceCli.ws.close();
  });

  console.log(`\nFedRelayDO tests: ${passed.length}/${passed.length} passed.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
