// Phase 1: Auth + Cloud Saves — Cloudflare Worker (D1 + R2) unit/security tests
// and end-to-end jsdom frontend integration tests across two simulated devices.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { DatabaseSync } = require('node:sqlite');
const { load } = require('./harness');
const { until } = require('./net');

const MIGRATION_SQL = fs.readFileSync(path.join(__dirname, '..', 'migrations', '0001_cloud_saves.sql'), 'utf8');
let workerModPromise = null;
const getWorker = () => (workerModPromise ||= import('../worker/index.js'));

// Minimal Cloudflare D1 adapter backed by real in-memory SQLite (node:sqlite)
function createMockD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(MIGRATION_SQL);
  return {
    _db: db,
    prepare(sql) {
      const stmt = db.prepare(sql);
      const wrap = (params) => ({
        bind(...more) { return wrap(more); },
        async first() {
          const row = stmt.get(...params);
          return row === undefined ? null : { ...row };
        },
        async all() {
          const rows = stmt.all(...params).map((r) => ({ ...r }));
          return { results: rows };
        },
        async run() {
          const info = stmt.run(...params);
          return { success: true, meta: { changes: Number(info.changes || 0), last_row_id: Number(info.lastInsertRowid || 0) } };
        },
      });
      return wrap([]);
    },
  };
}

// Minimal Cloudflare R2 bucket adapter backed by an in-memory Map
function createMockR2() {
  const store = new Map();
  return {
    _store: store,
    async put(key, value, opts = {}) {
      let bytes;
      if (value instanceof Uint8Array) bytes = new Uint8Array(value);
      else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value.slice(0));
      else if (typeof value === 'string') bytes = new TextEncoder().encode(value);
      else bytes = new Uint8Array(await new Response(value).arrayBuffer());
      store.set(key, { bytes, opts });
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        body: new Uint8Array(entry.bytes),
        async arrayBuffer() { return entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength); },
      };
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function createEnv() {
  return { DB: createMockD1(), SAVES_BUCKET: createMockR2() };
}

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function gzipJson(obj) {
  return new Uint8Array(zlib.gzipSync(Buffer.from(JSON.stringify(obj), 'utf8')));
}

// Per-device cookie jar + fetch bridge directly into worker/index.js handleRequest()
function createDeviceFetch(env, origin = 'https://tests.invalid') {
  const cookies = new Map();
  return {
    cookies,
    fetch: async (input, init = {}) => {
      const { handleRequest } = await getWorker();
      const url = typeof input === 'string' && input.startsWith('/') ? origin + input : String(input);
      const headers = new Headers(init.headers || {});
      if (!headers.has('origin') && init.method && init.method.toUpperCase() !== 'GET') {
        headers.set('origin', origin);
      }
      if (cookies.size) {
        headers.set('cookie', [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; '));
      }
      let body = init.body;
      if (body && ArrayBuffer.isView(body)) {
        body = new Uint8Array(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength));
      }
      const req = new Request(url, { method: init.method || 'GET', headers, body });
      const res = await handleRequest(req, env);
      const sc = res.headers.get('set-cookie');
      if (sc) {
        const [pair] = sc.split(';');
        const eq = pair.indexOf('=');
        if (eq > 0) {
          const k = pair.slice(0, eq).trim();
          const v = pair.slice(eq + 1).trim();
          if (!v || /Max-Age=0/i.test(sc)) cookies.delete(k);
          else cookies.set(k, v);
        }
      }
      return res;
    },
  };
}

function loadCloudPage(env, extra = {}) {
  const bridge = createDeviceFetch(env);
  const page = load({ gzip: true, crypto: true, ...extra });
  page.dom.window.__TUBES_CLOUD_TEST__ = true;
  page.dom.window.fetch = bridge.fetch;
  return { ...page, bridge };
}

test('worker gracefully degrades when D1/R2 bindings are absent and enforces same-origin CSRF', async () => {
  const { handleRequest } = await getWorker();

  const h = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/api/health'), {});
  assert.equal(h.status, 200);
  assert.deepEqual(await h.json(), { ok: true, configured: false });

  const me = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/api/auth/me'), {});
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { configured: false, user: null });

  const reg = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://seriesoftubes.yuanli.moe' },
    body: JSON.stringify({ username: 'alice', password: 'password123' }),
  }), {});
  assert.equal(reg.status, 503);
  assert.equal((await reg.json()).error, 'cloud_not_configured');

  // Cross-origin POST rejected even before touching DB
  const env = createEnv();
  const csrf = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify({ username: 'alice', password: 'password123' }),
  }), env);
  assert.equal(csrf.status, 403);
  assert.equal((await csrf.json()).error, 'forbidden_origin');
});

test('worker auth: register, login, PBKDF2 verify, rate limit, password change revokes other sessions, logout', async () => {
  const env = createEnv();
  const dev1 = createDeviceFetch(env);
  const dev2 = createDeviceFetch(env);

  // Validation errors
  let r = await dev1.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'ab', password: 'password123' }),
  });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'invalid_username');

  r = await dev1.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice_cn', password: 'short' }),
  });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'invalid_password');

  // Register succeeds with Secure HttpOnly SameSite=Lax cookie
  r = await dev1.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Alice_CN', displayName: 'Alice ISP', password: 'password123' }),
  });
  assert.equal(r.status, 201);
  const sc = r.headers.get('set-cookie') || '';
  assert.match(sc, /HttpOnly/);
  assert.match(sc, /SameSite=Lax/);
  assert.match(sc, /Secure/);
  const regData = await r.json();
  assert.equal(regData.user.username, 'alice_cn');
  assert.equal(regData.user.displayName, 'Alice ISP');

  // Duplicate username rejected (case-insensitive)
  r = await dev2.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice_cn', password: 'password123' }),
  });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'username_taken');

  // Login on device 2
  r = await dev2.fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice_cn', password: 'wrongpassword' }),
  });
  assert.equal(r.status, 401);

  r = await dev2.fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice_cn', password: 'password123' }),
  });
  assert.equal(r.status, 200);
  assert.equal((await (await dev2.fetch('/api/auth/me')).json()).user.username, 'alice_cn');

  // Change password on device 1 revokes device 2's session immediately
  r = await dev1.fetch('/api/auth/password', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: 'password123', newPassword: 'newpassword456' }),
  });
  assert.equal(r.status, 200);
  assert.equal((await (await dev1.fetch('/api/auth/me')).json()).user.username, 'alice_cn');
  assert.equal((await (await dev2.fetch('/api/auth/me')).json()).user, null);

  // Logout revokes device 1
  r = await dev1.fetch('/api/auth/logout', { method: 'POST' });
  assert.equal(r.status, 200);
  assert.equal((await (await dev1.fetch('/api/auth/me')).json()).user, null);

  // Per-username login rate limit kicks in after 20 requests
  const dev3 = createDeviceFetch(env);
  let limited = false;
  for (let i = 0; i < 25; i++) {
    const res = await dev3.fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'bob_rate', password: 'wrongpassword' }),
    });
    if (res.status === 429) { limited = true; break; }
  }
  assert.equal(limited, true, 'rate limit should enforce 429 after repeated attempts');
});

test('worker saves: gzip check, idempotency, optimistic lock 409, 5-snapshot retention + R2 pruning, user isolation, delete', async () => {
  const env = createEnv();
  const alice = createDeviceFetch(env);
  const bob = createDeviceFetch(env);

  await alice.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice', password: 'password123' }),
  });
  await bob.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'bob_user', password: 'password123' }),
  });

  // Non-gzip body rejected
  let r = await alice.fetch('/api/saves/slot1', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'Bad', day: 1, cash: 100, expectedRev: 0 }) },
    body: new TextEncoder().encode('not-a-gzip-payload-at-all-1234567890'),
  });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'expected_gzip');

  // Upload rev 1
  const gz1 = gzipJson({ v: 1, name: 'ChinaNet', day: 10, cash: 50000 });
  r = await alice.fetch('/api/saves/slot1', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'ChinaNet', asn: 4134, day: 10, cash: 50000, expectedRev: 0, branchVersion: 'cn.9' }) },
    body: gz1,
  });
  assert.equal(r.status, 200);
  const d1 = await r.json();
  assert.equal(d1.slot.rev, 1);
  assert.equal(d1.unchanged, false);

  // Idempotent repeat with same bytes & expectedRev=1
  r = await alice.fetch('/api/saves/slot1', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'ChinaNet', day: 10, cash: 50000, expectedRev: 1 }) },
    body: gz1,
  });
  assert.equal(r.status, 200);
  const d1Same = await r.json();
  assert.equal(d1Same.slot.rev, 1);
  assert.equal(d1Same.unchanged, true);

  // Stale expectedRev=0 returns 409 Conflict with server metadata
  const gz2 = gzipJson({ v: 1, name: 'ChinaNet', day: 25, cash: 90000 });
  r = await alice.fetch('/api/saves/slot1', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'ChinaNet', day: 25, cash: 90000, expectedRev: 0 }) },
    body: gz2,
  });
  assert.equal(r.status, 409);
  const conf = await r.json();
  assert.equal(conf.error, 'conflict');
  assert.equal(conf.cloud.rev, 1);
  assert.equal(conf.cloud.day, 10);

  // Upload revs 2..7 to test 5-snapshot retention and R2 pruning
  let rev = 1;
  for (let i = 2; i <= 7; i++) {
    const gz = gzipJson({ v: 1, name: 'ChinaNet', day: i * 10, cash: i * 10000 });
    r = await alice.fetch('/api/saves/slot1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'ChinaNet', day: i * 10, cash: i * 10000, expectedRev: rev, branchVersion: 'cn.9' }) },
      body: gz,
    });
    assert.equal(r.status, 200);
    const body = await r.json();
    rev = body.slot.rev;
    assert.equal(rev, i);
  }

  // Only 5 newest snapshots kept (revs 7, 6, 5, 4, 3); R2 has only 5 blobs
  const snapsRes = await (await alice.fetch('/api/saves/slot1/snapshots')).json();
  assert.deepEqual(snapsRes.snapshots.map((x) => x.rev), [7, 6, 5, 4, 3]);
  assert.equal(env.SAVES_BUCKET._store.size, 5, 'stale R2 objects for rev 1 and rev 2 should be pruned');

  // Rev 3 downloadable; pruned rev 1 returns 404
  const getRev3 = await alice.fetch('/api/saves/slot1?rev=3');
  assert.equal(getRev3.status, 200);
  const rev3Obj = JSON.parse(zlib.gunzipSync(Buffer.from(await getRev3.arrayBuffer())).toString('utf8'));
  assert.equal(rev3Obj.day, 30);
  assert.equal((await alice.fetch('/api/saves/slot1?rev=1')).status, 404);

  // Isolation: Bob sees 0 slots and gets 404 for Alice's slot1
  assert.deepEqual((await (await bob.fetch('/api/saves')).json()).slots, []);
  assert.equal((await bob.fetch('/api/saves/slot1')).status, 404);

  // Delete removes D1 slot, snapshots, and all R2 blobs
  r = await alice.fetch('/api/saves/slot1', { method: 'DELETE' });
  assert.equal(r.status, 200);
  assert.deepEqual((await (await alice.fetch('/api/saves')).json()).slots, []);
  assert.equal(env.SAVES_BUCKET._store.size, 0);
});

test('frontend e2e: register, sync, cross-device pull, 3-way conflict resolution, and snapshot rollback', async () => {
  const env = createEnv();

  // --- Device A: register, play, upload ---
  const devA = loadCloudPage(env);
  await devA.dom.window.eval('cloudBoot()');
  assert.equal(devA.ev('CLOUD.configured'), true);
  assert.equal(devA.ev('CLOUD.user'), null);

  // Click the title-screen Sign in / Register button via real DOM click delegation (S === null!)
  assert.equal(devA.ev('S'), null);
  devA.ev(`document.querySelector('#cloudTitleBar [data-act="cloudOpen"]').click()`);
  assert.equal(devA.ev('CLOUD.view'), 'main', 'title screen cloudOpen button opens auth modal via DOM click');
  devA.ev(`document.querySelector('#modalCard [data-act="cloudAuthTab"][data-args*="register"]').click()`);
  devA.ev("$('clUser').value='netops';$('clDisp').value='NetOps CN';$('clPass').value='secretpass1';$('clPass2').value='secretpass1'");
  await devA.dom.window.eval('ACT.cloudAuthSubmit({})');
  assert.equal(devA.ev('CLOUD.user && CLOUD.user.username'), 'netops');

  // Start a network on Device A and advance 20 days
  devA.ev('ACT.cloudClose({})');
  devA.ev("$('nmIn').value='Dragon Backbone';ACT.start({});S.cash=1234567;for(let i=0;i<20;i++)dayTick();save(true)");
  const slotId = devA.ev('UI.slot');
  assert.ok(slotId);
  const up1 = await devA.dom.window.eval(`cloudUpload(${JSON.stringify(slotId)},{manual:true})`);
  assert.equal(up1.ok, true);
  assert.equal(up1.slot.rev, 1);
  assert.equal(devA.ev(`cloudSlotState(${JSON.stringify(slotId)})`), 'synced');

  // --- Device B: sign in on a clean browser via title-screen DOM click, see cloud-only save, download & play ---
  const devB = loadCloudPage(env);
  await devB.dom.window.eval('cloudBoot()');
  devB.ev(`document.querySelector('#cloudTitleBar [data-act="cloudOpen"]').click()`);
  assert.equal(devB.ev('CLOUD.view'), 'main');
  devB.ev("$('clUser').value='netops';$('clPass').value='secretpass1'");
  await devB.dom.window.eval('ACT.cloudAuthSubmit({})');
  assert.equal(devB.ev('CLOUD.slots.length'), 1);
  assert.equal(devB.ev('cloudHasSlots()'), true);
  assert.equal(devB.ev(`cloudSlotState(${JSON.stringify(slotId)})`), 'cloud_only');

  // Return to title screen on Device B and verify cloud-only slot row renders and opens on click
  devB.ev('ACT.cloudClose({})');
  assert.ok(devB.ev(`!!document.querySelector('.slot.cloud-only[data-slot="${slotId}"]')`), 'cloud-only row shown on title screen');
  devB.ev(`document.querySelector('.slot.cloud-only[data-slot="${slotId}"] [data-act="cloudPullOpen"]').click()`);
  await until(() => devB.ev('!!S && UI.started'));
  assert.equal(devB.ev('S.name'), 'Dragon Backbone');
  assert.equal(devB.ev('S.day'), devA.ev('S.day'));
  assert.equal(devB.ev('S.cash'), devA.ev('S.cash'));

  // --- Simulate conflict: Device B advances 15 days and pushes rev 2; Device A advances 5 days offline and tries to push ---
  devB.ev('for(let i=0;i<15;i++)dayTick();S.cash=2222222;save(true)');
  const upB = await devB.dom.window.eval(`cloudUpload(${JSON.stringify(slotId)},{manual:true})`);
  assert.equal(upB.ok, true);
  assert.equal(upB.slot.rev, 2);

  devA.ev('for(let i=0;i<5;i++)dayTick();S.cash=3333333;save(true)');
  const upA = await devA.dom.window.eval(`cloudUpload(${JSON.stringify(slotId)},{manual:true})`);
  assert.equal(upA.ok, false);
  assert.equal(upA.conflict, true);
  assert.equal(devA.ev('CLOUD.view'), 'conflict');
  assert.match(devA.ev("$('modalCard').textContent"), /Dragon Backbone/);

  // Resolve with "Keep both": cloud copy becomes a new local+cloud slot, local overwrites original slot -> rev 3
  await devA.dom.window.eval("ACT.cloudResolve({choice:'both'})");
  assert.equal(devA.ev('CLOUD.conflict'), null);
  assert.equal(devA.ev('slotIdx().length'), 2, 'keep both creates a second local slot');
  assert.equal(devA.ev('CLOUD.slots.length'), 2, 'keep both uploads the forked copy as a second cloud slot');

  // --- History snapshots: advance original slot 4 more times (revs 4..7) -> 5 snapshots retained, restore v3 in place ---
  for (let k = 0; k < 4; k++) {
    devA.ev(`for(let i=0;i<5;i++)dayTick();S.cash=${4000000 + k * 100000};save(true)`);
    const u = await devA.dom.window.eval(`cloudUpload(${JSON.stringify(slotId)},{manual:false})`);
    assert.equal(u.ok, true);
  }
  const snaps = await devA.dom.window.eval(`cloudLoadSnapshots(${JSON.stringify(slotId)})`);
  assert.equal(snaps.length, 5);
  assert.deepEqual(snaps.map((x) => x.rev), [7, 6, 5, 4, 3]);

  // First click arms confirmation, second click restores v3 in place
  const v3Day = snaps.find((x) => x.rev === 3).day;
  devA.ev(`ACT.cloudSnapRestore({id:${JSON.stringify(slotId)},rev:3,asNew:0})`);
  assert.equal(devA.ev('UI.confirm'), `snap:${slotId}:3`);
  devA.ev(`ACT.cloudSnapRestore({id:${JSON.stringify(slotId)},rev:3,asNew:0})`);
  await until(() => devA.ev(`S.day === ${v3Day}`));
  assert.equal(devA.ev('S.day'), v3Day);

  assert.deepEqual(devA.errors, []);
  assert.deepEqual(devB.errors, []);
});

test('frontend graceful degradation when backend is not configured (503/configured:false)', async () => {
  const page = loadCloudPage({});
  await page.dom.window.eval('cloudBoot()');
  assert.equal(page.ev('CLOUD.configured'), false);
  page.ev('ACT.cloudOpen({})');
  assert.match(page.ev("$('modalCard').textContent"), /Cloudflare D1/);
  assert.deepEqual(page.errors, []);
});
