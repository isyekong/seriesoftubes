// Phase 1 + 1.1: Auth, Email, PoW, 8MB/64MB Quotas, Rate Limits, Cloud Saves & Admin Console tests
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { DatabaseSync } = require('node:sqlite');
const { load } = require('./harness');
const { until } = require('./net');

const MIGRATION_1 = fs.readFileSync(path.join(__dirname, '..', 'migrations', '0001_cloud_saves.sql'), 'utf8');
const MIGRATION_2 = fs.readFileSync(path.join(__dirname, '..', 'migrations', '0002_security_and_admin.sql'), 'utf8');
let workerModPromise = null;
const getWorker = () => (workerModPromise ||= import('../worker/index.js'));

function createMockD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(MIGRATION_1);
  db.exec(MIGRATION_2);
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

test('cloud save listings return only supported lobby hints, including before and after migration 0003', async () => {
  const env = createEnv(), dev = createDeviceFetch(env);
  assert.equal((await registerUser(dev, { username: 'lobby', email: 'lobby@example.com' })).status, 201);
  const put = (id, rev, fields) => dev.fetch('/api/saves/' + id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'City', day: rev + 1, expectedRev: rev, ...fields }) },
    body: gzipJson({ day: rev + 1 }),
  });
  const read = async id => (await (await dev.fetch('/api/saves')).json()).slots.find(e => e.slotId === id);
  const hints = { multi: true, ranked: true, home: 'fra', charter: 'global', play: 'paused', popCount: 4, networkId: 'a'.repeat(43) };
  assert.equal((await put('old', 0, hints)).status, 200);
  assert.equal((await read('old')).multi, undefined);
  env.DB._db.exec(fs.readFileSync(path.join(__dirname, '..', 'migrations', '0003_cloud_entry.sql'), 'utf8'));
  assert.equal((await put('old', 1, hints)).status, 200);
  const old = await read('old');
  for (const [k, v] of Object.entries(hints)) assert.equal(old[k], v);
  assert.equal((await put('new', 0, {
    multi: false, challenges: ['economics', 7], home: 'unknown city', address: 'ignored', networkId: 'invalid',
  })).status, 200);
  const restricted = await read('new');
  assert.equal(restricted.multi, false);
  assert.deepEqual(restricted.challenges, ['economics']);
  for (const k of ['home', 'address', 'networkId']) assert.equal(restricted[k], undefined);
  assert.equal((await put('old', 2, {})).status, 200);
  assert.equal((await read('old')).multi, undefined, 'an older client clears stale hints with the next revision');
});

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

function createEnv(extra = {}) {
  return { DB: createMockD1(), SAVES_BUCKET: createMockR2(), POW_BITS: '8', ...extra };
}

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function gzipJson(obj) {
  return new Uint8Array(zlib.gzipSync(Buffer.from(JSON.stringify(obj), 'utf8')));
}

function fakeGzipOfSize(size) {
  const buf = new Uint8Array(size);
  buf[0] = 0x1f;
  buf[1] = 0x8b;
  buf[2] = 0x08;
  // Make each chunk distinct via trailing tag if caller mutates it
  return buf;
}

function solvePowSync(salt, bits) {
  for (let n = 0; n < 500000; n++) {
    const nonce = n.toString(36);
    const d = crypto.createHash('sha256').update(`${salt}:${nonce}`).digest();
    let ok = true;
    let rem = bits;
    for (let i = 0; i < d.length && rem > 0; i++) {
      if (rem >= 8) {
        if (d[i] !== 0) { ok = false; break; }
        rem -= 8;
      } else {
        if ((d[i] & ((0xff << (8 - rem)) & 0xff)) !== 0) { ok = false; break; }
        rem = 0;
      }
    }
    if (ok) return nonce;
  }
  throw new Error('Could not solve PoW');
}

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

async function registerUser(dev, { username, email, password = 'password123', displayName }) {
  const chRes = await dev.fetch('/api/auth/challenge');
  assert.equal(chRes.status, 200);
  const ch = await chRes.json();
  const nonce = solvePowSync(ch.salt, ch.bits);
  return dev.fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, displayName: displayName || username, password, pow: { id: ch.id, nonce } }),
  });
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
  assert.deepEqual(await h.json(), { ok: true, configured: false, multiplayer: false });

  const me = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/api/auth/me'), {});
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { configured: false, user: null });

  const reg = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://seriesoftubes.yuanli.moe' },
    body: JSON.stringify({ username: 'alice', email: 'alice@example.com', password: 'password123' }),
  }), {});
  assert.equal(reg.status, 503);
  assert.equal((await reg.json()).error, 'cloud_not_configured');

  const env = createEnv();
  const csrf = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify({ username: 'alice', password: 'password123' }),
  }), env);
  assert.equal(csrf.status, 403);
  assert.equal((await csrf.json()).error, 'forbidden_origin');
});

test('worker auth: PoW challenge single-use, required unique email, PBKDF2, password change rate limit & session revocation', async () => {
  const env = createEnv();
  const dev1 = createDeviceFetch(env);
  const dev2 = createDeviceFetch(env);

  // Missing PoW rejected
  let r = await dev1.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice_cn', email: 'alice@example.com', password: 'password123' }),
  });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'invalid_pow');

  // Wrong PoW nonce rejected and consumes challenge
  const chBad = await (await dev1.fetch('/api/auth/challenge')).json();
  r = await dev1.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice_cn', email: 'alice@example.com', password: 'password123', pow: { id: chBad.id, nonce: 'definitely-wrong-nonce-xyz' } }),
  });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'invalid_pow');

  // Missing / invalid email rejected
  r = await registerUser(dev1, { username: 'alice_cn', email: 'not-an-email', password: 'password123' });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'invalid_email');

  // Valid PoW + email registration succeeds
  const chOk = await (await dev1.fetch('/api/auth/challenge')).json();
  const okNonce = solvePowSync(chOk.salt, chOk.bits);
  r = await dev1.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Alice_CN', email: 'Alice@Example.com', displayName: 'Alice ISP', password: 'password123', pow: { id: chOk.id, nonce: okNonce } }),
  });
  assert.equal(r.status, 201);
  const sc = r.headers.get('set-cookie') || '';
  assert.match(sc, /HttpOnly/);
  assert.match(sc, /SameSite=Lax/);
  assert.match(sc, /Secure/);
  const regData = await r.json();
  assert.equal(regData.user.username, 'alice_cn');
  assert.equal(regData.user.email, 'alice@example.com');
  assert.equal(regData.quota.maxBytes, 64 * 1024 * 1024);
  assert.equal(regData.quota.maxSaveBytes, 8 * 1024 * 1024);

  const rename = displayName => dev1.fetch('/api/auth/profile', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  for (const invalid of ['    ', 'x'.repeat(25), 7]) {
    const rejected = await rename(invalid);
    assert.equal(rejected.status, 400);
    assert.equal((await rejected.json()).error, 'invalid_display_name');
  }
  const renamed = (await (await rename('  星海    ISP ')).json()).user;
  assert.equal(renamed.displayName, '星海 ISP');
  assert.equal(renamed.username, regData.user.username);
  assert.equal((await (await dev1.fetch('/api/auth/me')).json()).user.displayName, renamed.displayName);

  // Replaying same solved PoW challenge rejected
  r = await dev2.fetch('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'other_user', email: 'other@example.com', password: 'password123', pow: { id: chOk.id, nonce: okNonce } }),
  });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'invalid_pow');

  // Duplicate username & duplicate email rejected
  r = await registerUser(dev2, { username: 'alice_cn', email: 'other@example.com' });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'username_taken');

  r = await registerUser(dev2, { username: 'alice_two', email: 'ALICE@example.com' });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'email_taken');

  // Login on device 2 & password change on device 1 revokes device 2
  r = await dev2.fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice_cn', password: 'password123' }),
  });
  assert.equal(r.status, 200);
  r = await dev1.fetch('/api/auth/password', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: 'password123', newPassword: 'newpassword456' }),
  });
  assert.equal(r.status, 200);
  assert.equal((await (await dev1.fetch('/api/auth/me')).json()).user.username, 'alice_cn');
  assert.equal((await (await dev2.fetch('/api/auth/me')).json()).user, null);

  // Password change rate limit kicks in after 10 attempts
  let pwLimited = false;
  for (let i = 0; i < 12; i++) {
    const res = await dev1.fetch('/api/auth/password', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'wrongpassword', newPassword: 'anotherpassword' }),
    });
    if (res.status === 429) { pwLimited = true; break; }
  }
  assert.equal(pwLimited, true, 'password endpoint should enforce 429 rate limit');

  // Logout
  assert.equal((await dev1.fetch('/api/auth/logout', { method: 'POST' })).status, 200);
  assert.equal((await (await dev1.fetch('/api/auth/me')).json()).user, null);
});

test('worker saves: 8MB file limit, 64MB per-user quota (with snapshot reclaim), 409 conflict, 5-snapshot R2 pruning, PUT rate limit, isolation', async () => {
  const env = createEnv();
  const alice = createDeviceFetch(env);
  const bob = createDeviceFetch(env);

  assert.equal((await registerUser(alice, { username: 'alice', email: 'a@example.com' })).status, 201);
  assert.equal((await registerUser(bob, { username: 'bob_user', email: 'b@example.com' })).status, 201);

  // Single file > 8 MB rejected with 413 save_too_large
  const tooBig = fakeGzipOfSize(8 * 1024 * 1024 + 1);
  let r = await alice.fetch('/api/saves/big1', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'Huge', day: 1, cash: 1, expectedRev: 0 }) },
    body: tooBig,
  });
  assert.equal(r.status, 413);
  assert.equal((await r.json()).error, 'save_too_large');

  // Fill 64 MB total quota with eight 8 MB uploads across 8 slots -> 9th slot rejected with 413 quota_exceeded
  for (let i = 1; i <= 8; i++) {
    const chunk = fakeGzipOfSize(8 * 1024 * 1024);
    chunk[10] = i;
    r = await alice.fetch(`/api/saves/q${i}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: `Slot ${i}`, day: i, cash: i, expectedRev: 0 }) },
      body: chunk,
    });
    assert.equal(r.status, 200, `8MB slot q${i} should fit in 64MB quota`);
  }
  const extra = fakeGzipOfSize(1024);
  r = await alice.fetch('/api/saves/q9', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'Overflow', day: 9, cash: 9, expectedRev: 0 }) },
    body: extra,
  });
  assert.equal(r.status, 413);
  assert.equal((await r.json()).error, 'quota_exceeded');

  // Delete q1..q8 to free quota cleanly
  for (let i = 1; i <= 8; i++) {
    assert.equal((await alice.fetch(`/api/saves/q${i}`, { method: 'DELETE' })).status, 200);
  }
  assert.equal(env.SAVES_BUCKET._store.size, 0);

  // Optimistic locking + 5-snapshot retention + R2 pruning + user isolation
  let rev = 0;
  for (let i = 1; i <= 7; i++) {
    const gz = gzipJson({ v: 1, name: 'ChinaNet', day: i * 10, cash: i * 10000 });
    r = await alice.fetch('/api/saves/slot1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'ChinaNet', day: i * 10, cash: i * 10000, expectedRev: rev, branchVersion: 'cn.10' }) },
      body: gz,
    });
    assert.equal(r.status, 200);
    rev = (await r.json()).slot.rev;
  }
  const snapsRes = await (await alice.fetch('/api/saves/slot1/snapshots')).json();
  assert.deepEqual(snapsRes.snapshots.map((x) => x.rev), [7, 6, 5, 4, 3]);
  assert.equal(env.SAVES_BUCKET._store.size, 5);

  // Stale expectedRev -> 409
  r = await alice.fetch('/api/saves/slot1', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'ChinaNet', day: 99, cash: 99, expectedRev: 2 }) },
    body: gzipJson({ v: 1, name: 'ChinaNet', day: 99, cash: 99 }),
  });
  assert.equal(r.status, 409);

  // A stale autosave from another device must not recreate a deleted slot.
  assert.equal((await alice.fetch('/api/saves/slot1', { method: 'DELETE' })).status, 200);
  const saveAgain = (expectedRev, day = 73) => alice.fetch('/api/saves/slot1', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'ChinaNet', expectedRev }) },
    body: gzipJson({ v: 1, name: 'ChinaNet', day }),
  });
  const stale = await saveAgain(rev);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).error, 'slot_deleted');
  assert.equal(env.SAVES_BUCKET._store.size, 0);
  assert.equal((await saveAgain(0)).status, 200, 'explicitly re-enable sync');

  // Concurrent devices must not clean up the winner's object when only one UPDATE succeeds.
  const proposals = await Promise.all([saveAgain(1, 74), saveAgain(1, 75)]);
  assert.deepEqual(proposals.map(p => p.status).sort(), [200, 409]);
  const latest = await alice.fetch('/api/saves/slot1');
  assert.equal(latest.status, 200);
  assert.equal(JSON.parse(zlib.gunzipSync(Buffer.from(await latest.arrayBuffer()))).day, proposals[0].status === 200 ? 74 : 75);

  // Isolation: Bob sees 0 slots & cannot fetch Alice's slot
  assert.deepEqual((await (await bob.fetch('/api/saves')).json()).slots, []);
  assert.equal((await bob.fetch('/api/saves/slot1')).status, 404);

  // PUT rate limit on Bob after 60 requests
  let putLimited = false;
  for (let i = 0; i < 65; i++) {
    const gz = gzipJson({ v: 1, name: 'Spam', day: i, cash: i });
    const res = await bob.fetch('/api/saves/spam1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'Spam', day: i, cash: i, force: true }) },
      body: gz,
    });
    if (res.status === 429) { putLimited = true; break; }
  }
  assert.equal(putLimited, true, 'PUT saves should enforce 429 rate limit');
});

test('admin console & APIs: role guard, overview, user search, saves inspect, password reset, disable, delete, cleanup', async () => {
  const env = createEnv({ ADMIN_USERS: 'root_op' });
  const { handleRequest } = await getWorker();
  const admin = createDeviceFetch(env);
  const normal = createDeviceFetch(env);

  // /admin HTML & /admin/app.js headers
  const admHtml = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/admin'), env);
  assert.equal(admHtml.status, 200);
  assert.equal(admHtml.headers.get('x-frame-options'), 'DENY');
  assert.match(admHtml.headers.get('content-security-policy') || '', /script-src 'self'/);
  const admJs = await handleRequest(new Request('https://seriesoftubes.yuanli.moe/admin/app.js'), env);
  assert.equal(admJs.status, 200);

  // Register admin + normal user
  const rAdm = await registerUser(admin, { username: 'root_op', email: 'root@example.com' });
  assert.equal(rAdm.status, 201);
  const admUser = (await rAdm.json()).user;
  assert.equal(admUser.isAdmin, true);

  const rNorm = await registerUser(normal, { username: 'player1', email: 'player1@example.com', displayName: 'Player One' });
  assert.equal(rNorm.status, 201);
  const normUser = (await rNorm.json()).user;
  assert.equal(normUser.isAdmin, false);

  // Normal user cannot access any /api/admin/* route
  assert.equal((await normal.fetch('/api/admin/overview')).status, 403);
  assert.equal((await normal.fetch('/api/admin/users')).status, 403);
  assert.equal((await normal.fetch('/api/admin/cleanup', { method: 'POST' })).status, 403);

  // Normal user uploads a save
  assert.equal((await normal.fetch('/api/saves/s1', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'X-Sot-Meta': b64url({ name: 'TestNet', asn: 64512, day: 12, cash: 50000, expectedRev: 0 }) },
    body: gzipJson({ v: 1, name: 'TestNet', day: 12, cash: 50000 }),
  })).status, 200);

  // Admin overview & search
  const ov = await (await admin.fetch('/api/admin/overview')).json();
  assert.equal(ov.usersCount, 2);
  assert.equal(ov.adminCount, 1);
  assert.equal(ov.slotsCount, 1);
  assert.equal(ov.limits.maxSaveBytes, 8 * 1024 * 1024);
  assert.equal(ov.limits.maxUserBytes, 64 * 1024 * 1024);

  const search = await (await admin.fetch('/api/admin/users?q=player1@example.com')).json();
  assert.equal(search.total, 1);
  assert.equal(search.users[0].username, 'player1');

  // Inspect user's saves
  const uSaves = await (await admin.fetch(`/api/admin/users/${normUser.id}/saves`)).json();
  assert.equal(uSaves.slots.length, 1);
  assert.equal(uSaves.slots[0].slotId, 's1');

  // Admin cannot disable or delete self
  assert.equal((await admin.fetch(`/api/admin/users/${admUser.id}/update`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ disabled: true }),
  })).status, 400);
  assert.equal((await admin.fetch(`/api/admin/users/${admUser.id}`, { method: 'DELETE' })).status, 400);

  // Admin disables player1 -> active session immediately revoked & login returns 403
  assert.equal((await admin.fetch(`/api/admin/users/${normUser.id}/update`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ disabled: true }),
  })).status, 200);
  assert.equal((await (await normal.fetch('/api/auth/me')).json()).user, null);
  assert.equal((await normal.fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'player1', password: 'password123' }),
  })).status, 403);

  // Re-enable & admin password reset
  assert.equal((await admin.fetch(`/api/admin/users/${normUser.id}/update`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ disabled: false }),
  })).status, 200);
  assert.equal((await admin.fetch(`/api/admin/users/${normUser.id}/reset-password`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ newPassword: 'tempResetPassword99' }),
  })).status, 200);
  assert.equal((await normal.fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'player1', password: 'tempResetPassword99' }),
  })).status, 200);

  // Admin deletes user -> cleans D1 + R2
  assert.equal(env.SAVES_BUCKET._store.size, 1);
  assert.equal((await admin.fetch(`/api/admin/users/${normUser.id}`, { method: 'DELETE' })).status, 200);
  assert.equal(env.SAVES_BUCKET._store.size, 0);

  // Cleanup endpoint purges used PoW challenges
  const cleanRes = await (await admin.fetch('/api/admin/cleanup', { method: 'POST' })).json();
  assert.equal(cleanRes.ok, true);
  assert.ok(cleanRes.pow >= 2);
});

test('frontend e2e: real browser PoW register with email, quota bar, admin button gating, cross-device sync & 3-way conflict', async () => {
  const env = createEnv({ ADMIN_USERS: 'netops' });

  // --- Device A: click Title Screen Cloud Bar, register with email + real pure-JS PoW solver ---
  const devA = loadCloudPage(env);
  await devA.dom.window.eval('cloudBoot()');
  assert.equal(devA.ev('S'), null);
  devA.ev(`document.querySelector('#cloudTitleBar [data-act="cloudOpen"]').click()`);
  assert.equal(devA.ev('CLOUD.view'), 'main');
  devA.ev(`document.querySelector('#modalCard [data-act="cloudAuthTab"][data-args*="register"]').click()`);
  devA.ev("$('clUser').value='netops';$('clEmail').value='netops@example.com';$('clDisp').value='NetOps CN';$('clPass').value='secretpass1';$('clPass2').value='secretpass1'");
  await devA.dom.window.eval('ACT.cloudAuthSubmit({})');
  assert.equal(devA.ev('CLOUD.user && CLOUD.user.username'), 'netops');
  assert.equal(devA.ev('CLOUD.user && CLOUD.user.email'), 'netops@example.com');
  assert.equal(devA.ev('CLOUD.user && CLOUD.user.isAdmin'), true);
  assert.ok(devA.ev(`!!document.querySelector('#modalCard [data-act="cloudAdmin"]')`), 'admin console button shown for admin');
  assert.match(devA.ev("$('modalCard').textContent"), /64 MB/);
  assert.match(devA.ev("$('modalCard').textContent"), /8 MB/);

  // Start network & sync rev 1
  devA.ev('ACT.cloudClose({})');
  devA.ev("UI.nm='Dragon Backbone';ACT.start({});S.cash=1234567;for(let i=0;i<20;i++)dayTick();save(true)");
  const slotId = devA.ev('UI.slot');
  const up1 = await devA.dom.window.eval(`cloudUpload(${JSON.stringify(slotId)},{manual:true})`);
  assert.equal(up1.ok, true);
  assert.equal(up1.slot.rev, 1);
  assert.ok(devA.ev('CLOUD.quota && CLOUD.quota.usedBytes > 0'));

  // --- Device B: login, pull cloud-only save, advance & create conflict ---
  const devB = loadCloudPage(env);
  await devB.dom.window.eval('cloudBoot()');
  devB.ev(`document.querySelector('#cloudTitleBar [data-act="cloudOpen"]').click()`);
  devB.ev("$('clUser').value='netops';$('clPass').value='secretpass1'");
  await devB.dom.window.eval('ACT.cloudAuthSubmit({})');
  devB.ev('ACT.cloudClose({})');
  assert.ok(devB.ev(`!!document.querySelector('.slot.cloud-only[data-slot="${slotId}"]')`));
  devB.ev(`document.querySelector('.slot.cloud-only[data-slot="${slotId}"] [data-act="cloudPullOpen"]').click()`);
  await until(() => devB.ev('!!S && UI.started'));
  assert.equal(devB.ev('S.day'), devA.ev('S.day'));

  devB.ev('for(let i=0;i<15;i++)dayTick();S.cash=2222222;save(true)');
  assert.equal((await devB.dom.window.eval(`cloudUpload(${JSON.stringify(slotId)},{manual:true})`)).slot.rev, 2);

  devA.ev('for(let i=0;i<5;i++)dayTick();S.cash=3333333;save(true)');
  const upA = await devA.dom.window.eval(`cloudUpload(${JSON.stringify(slotId)},{manual:true})`);
  assert.equal(upA.conflict, true);
  await devA.dom.window.eval("ACT.cloudResolve({choice:'both'})");
  assert.equal(devA.ev('CLOUD.slots.length'), 2);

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
