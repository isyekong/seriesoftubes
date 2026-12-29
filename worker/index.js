// Series of Tubes — Cloudflare Worker backend for Phase 1 (Auth + Cloud Saves)
// Uses WebCrypto (PBKDF2-SHA256 100k iterations, SHA-256 session hashes), Cloudflare D1 (DB),
// Cloudflare R2 (SAVES_BUCKET), and Static Assets (ASSETS) for the game site.

const SESSION_COOKIE = 'sot_session';
const SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 days
const PBKDF2_ITERS = 100000;               // Cloudflare Workers WebCrypto upper bound
const MAX_SLOTS_PER_USER = 32;
const MAX_SNAPSHOTS_PER_SLOT = 5;
const MAX_SAVE_BYTES = 24 * 1024 * 1024;   // 24 MB compressed ceiling
const RATE_WINDOW_MS = 15 * 60 * 1000;     // 15 minutes
const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,23}$/;
const SLOT_ID_RE = /^[a-z0-9]{1,24}$/;
const SHA256_RE = /^[0-9a-f]{64}$/;

const TE = new TextEncoder();
const TD = new TextDecoder();

function toHex(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i++) s += u8[i].toString(16).padStart(2, '0');
  return s;
}

function toB64Url(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  }
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(str) {
  if (typeof str !== 'string' || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const raw = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function randomToken(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return toB64Url(buf);
}

async function sha256Hex(data) {
  const bytes = typeof data === 'string' ? TE.encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return toHex(new Uint8Array(digest));
}

function timingSafeEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', TE.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERS }, key, 256);
  return `pbkdf2_sha256$${PBKDF2_ITERS}$${toB64Url(salt)}$${toB64Url(new Uint8Array(bits))}`;
}

async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iters = Number(parts[1]);
  if (!Number.isInteger(iters) || iters < 10000 || iters > PBKDF2_ITERS) return false;
  const salt = fromB64Url(parts[2]);
  const expected = fromB64Url(parts[3]);
  if (!salt || !expected) return false;
  const key = await crypto.subtle.importKey('raw', TE.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iters }, key, expected.length * 8);
  return timingSafeEqual(new Uint8Array(bits), expected);
}

function parseCookies(req) {
  const h = req.headers.get('cookie') || '';
  const out = {};
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function sessionCookieHeader(token, isHttps, maxAge = SESSION_TTL_SEC) {
  const attrs = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function jsonResp(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function checkSameOrigin(req, url) {
  const origin = req.headers.get('origin');
  if (origin && origin !== url.origin) return false;
  const sfs = req.headers.get('sec-fetch-site');
  if (sfs && sfs !== 'same-origin' && sfs !== 'none') return false;
  return true;
}

function clientIp(req) {
  return (req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim().slice(0, 64);
}

async function checkRateLimit(db, key, maxCount, now) {
  const row = await db.prepare('SELECT count, reset_at FROM rate_limits WHERE k = ?').bind(key).first();
  if (!row || row.reset_at <= now) {
    await db.prepare('INSERT INTO rate_limits (k, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET count = 1, reset_at = excluded.reset_at')
      .bind(key, now + RATE_WINDOW_MS).run();
    return { ok: true, retryAfter: 0 };
  }
  if (row.count >= maxCount) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((row.reset_at - now) / 1000)) };
  }
  await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE k = ?').bind(key).run();
  return { ok: true, retryAfter: 0 };
}

function normalizeUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    createdAt: row.created_at,
  };
}

function normalizeSlot(row) {
  return {
    slotId: row.slot_id,
    name: row.name || '',
    asn: Number(row.asn) || 0,
    mode: row.mode || 'normal',
    preset: row.preset || null,
    scn: row.scn || null,
    tier: row.tier || null,
    day: Number(row.day) || 0,
    cash: Number(row.cash) || 0,
    gameVersion: row.game_version || '',
    branchVersion: row.branch_version || '',
    rev: Number(row.rev) || 1,
    sha256: row.sha256,
    sizeBytes: Number(row.size_bytes) || 0,
    updatedAt: Number(row.updated_at) || 0,
    snapCount: row.snap_count !== undefined ? Number(row.snap_count) : undefined,
  };
}

function normalizeSnapshot(row) {
  return {
    rev: Number(row.rev),
    name: row.name || '',
    day: Number(row.day) || 0,
    cash: Number(row.cash) || 0,
    gameVersion: row.game_version || '',
    branchVersion: row.branch_version || '',
    sha256: row.sha256,
    sizeBytes: Number(row.size_bytes) || 0,
    createdAt: Number(row.created_at) || 0,
  };
}

function cleanMeta(raw) {
  const m = raw && typeof raw === 'object' ? raw : {};
  const mode = ['normal', 'sandbox', 'scenario'].includes(m.mode) ? m.mode : 'normal';
  const tier = ['Tier 1', 'Tier 2', 'Tier 3'].includes(m.tier) ? m.tier : null;
  const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const int = (v, lo, hi, d = 0) => {
    const n = Math.floor(num(v, d));
    return n < lo ? lo : n > hi ? hi : n;
  };
  return {
    name: String(m.name == null ? '' : m.name).replace(/\s+/g, ' ').trim().slice(0, 24),
    asn: int(m.asn, 0, 4294967294, 0),
    mode,
    preset: typeof m.preset === 'string' ? m.preset.slice(0, 24) : null,
    scn: typeof m.scn === 'string' ? m.scn.slice(0, 60) : null,
    tier,
    day: int(m.day, 0, 1e7, 0),
    cash: num(m.cash, 0),
    gameVersion: String(m.gameVersion || '').slice(0, 32),
    branchVersion: String(m.branchVersion || '').slice(0, 32),
    expectedRev: m.expectedRev === undefined || m.expectedRev === null ? null : int(m.expectedRev, 0, 1e9, 0),
    force: m.force === true,
    contentSha256: typeof m.sha256 === 'string' && SHA256_RE.test(m.sha256) ? m.sha256 : null,
  };
}

async function readSession(req, db, now) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || token.length < 20 || token.length > 128) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db.prepare(
    'SELECT s.token_hash, s.expires_at, s.last_seen, u.id, u.username, u.display_name, u.created_at ' +
    'FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?'
  ).bind(tokenHash).first();
  if (!row) return null;
  if (row.expires_at <= now) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  // Rolling session extension once every 24h
  if (now - row.last_seen > 24 * 60 * 60 * 1000) {
    await db.prepare('UPDATE sessions SET last_seen = ?, expires_at = ? WHERE token_hash = ?')
      .bind(now, now + SESSION_TTL_SEC * 1000, tokenHash).run();
  }
  return { tokenHash, user: normalizeUser(row) };
}

async function createSession(db, userId, req, now) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const ua = (req.headers.get('user-agent') || '').slice(0, 160);
  await db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen, user_agent) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(tokenHash, userId, now, now + SESSION_TTL_SEC * 1000, now, ua).run();
  // Opportunistic expired session cleanup for this user
  await db.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?').bind(userId, now).run();
  return token;
}

async function readJsonBody(req, maxBytes = 65536) {
  const cl = Number(req.headers.get('content-length') || 0);
  if (cl > maxBytes) return { err: 'body_too_large' };
  const text = await req.text();
  if (text.length > maxBytes) return { err: 'body_too_large' };
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { err: 'invalid_json' };
    return { data };
  } catch {
    return { err: 'invalid_json' };
  }
}

async function handleApi(req, env, url) {
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const isHttps = url.protocol === 'https:';
  const configured = Boolean(env && env.DB && env.SAVES_BUCKET);
  const now = Date.now();

  if (path === '/api/health' && method === 'GET') {
    return jsonResp({ ok: true, configured });
  }

  if (method !== 'GET' && method !== 'HEAD' && !checkSameOrigin(req, url)) {
    return jsonResp({ error: 'forbidden_origin' }, 403);
  }

  if (!configured) {
    if (path === '/api/auth/me' && method === 'GET') {
      return jsonResp({ configured: false, user: null });
    }
    return jsonResp({ error: 'cloud_not_configured' }, 503);
  }

  const db = env.DB;
  const bucket = env.SAVES_BUCKET;

  // ---------- Auth ----------
  if (path === '/api/auth/me' && method === 'GET') {
    const sess = await readSession(req, db, now);
    return jsonResp({ configured: true, user: sess ? sess.user : null });
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const rl = await checkRateLimit(db, 'reg:' + clientIp(req), 12, now);
    if (!rl.ok) return jsonResp({ error: 'rate_limited', retryAfter: rl.retryAfter }, 429);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const rawUser = String(body.data.username || '').trim();
    const username = rawUser.toLowerCase();
    const password = String(body.data.password || '');
    const displayName = String(body.data.displayName || rawUser).replace(/\s+/g, ' ').trim().slice(0, 24) || username;
    if (!USERNAME_RE.test(username)) return jsonResp({ error: 'invalid_username' }, 400);
    if (password.length < 8 || password.length > 128) return jsonResp({ error: 'invalid_password' }, 400);
    const exists = await db.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
    if (exists) return jsonResp({ error: 'username_taken' }, 409);
    const userId = 'u_' + randomToken(12);
    const pwHash = await hashPassword(password);
    try {
      await db.prepare('INSERT INTO users (id, username, display_name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(userId, username, displayName, pwHash, now, now).run();
    } catch {
      return jsonResp({ error: 'username_taken' }, 409);
    }
    const token = await createSession(db, userId, req, now);
    return jsonResp(
      { user: { id: userId, username, displayName, createdAt: now } },
      201,
      { 'Set-Cookie': sessionCookieHeader(token, isHttps) }
    );
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const ip = clientIp(req);
    const rlIp = await checkRateLimit(db, 'logip:' + ip, 30, now);
    if (!rlIp.ok) return jsonResp({ error: 'rate_limited', retryAfter: rlIp.retryAfter }, 429);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const username = String(body.data.username || '').trim().toLowerCase();
    const password = String(body.data.password || '');
    if (!USERNAME_RE.test(username) || !password || password.length > 128) {
      return jsonResp({ error: 'invalid_credentials' }, 401);
    }
    const rlUser = await checkRateLimit(db, 'logu:' + username, 20, now);
    if (!rlUser.ok) return jsonResp({ error: 'rate_limited', retryAfter: rlUser.retryAfter }, 429);
    const row = await db.prepare('SELECT id, username, display_name, password_hash, created_at FROM users WHERE username = ?')
      .bind(username).first();
    if (!row || !(await verifyPassword(password, row.password_hash))) {
      return jsonResp({ error: 'invalid_credentials' }, 401);
    }
    const token = await createSession(db, row.id, req, now);
    return jsonResp(
      { user: normalizeUser(row) },
      200,
      { 'Set-Cookie': sessionCookieHeader(token, isHttps) }
    );
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const sess = await readSession(req, db, now);
    if (sess) {
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(sess.tokenHash).run();
    }
    return jsonResp({ ok: true }, 200, { 'Set-Cookie': sessionCookieHeader('', isHttps, 0) });
  }

  if (path === '/api/auth/password' && method === 'POST') {
    const sess = await readSession(req, db, now);
    if (!sess) return jsonResp({ error: 'unauthorized' }, 401);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const cur = String(body.data.currentPassword || '');
    const nxt = String(body.data.newPassword || '');
    if (nxt.length < 8 || nxt.length > 128) return jsonResp({ error: 'invalid_password' }, 400);
    const row = await db.prepare('SELECT password_hash FROM users WHERE id = ?').bind(sess.user.id).first();
    if (!row || !(await verifyPassword(cur, row.password_hash))) {
      return jsonResp({ error: 'invalid_credentials' }, 401);
    }
    const pwHash = await hashPassword(nxt);
    await db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(pwHash, now, sess.user.id).run();
    // Revoke other sessions so stolen sessions stop working immediately
    await db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(sess.user.id, sess.tokenHash).run();
    return jsonResp({ ok: true });
  }

  // ---------- Cloud Saves (authenticated) ----------
  const sess = await readSession(req, db, now);
  if (!sess) return jsonResp({ error: 'unauthorized' }, 401);
  const uid = sess.user.id;

  // List all cloud slots for this user
  if (path === '/api/saves' && method === 'GET') {
    const { results } = await db.prepare(
      'SELECT c.*, (SELECT COUNT(*) FROM cloud_snapshots s WHERE s.user_id = c.user_id AND s.slot_id = c.slot_id) AS snap_count ' +
      'FROM cloud_slots c WHERE c.user_id = ? ORDER BY c.updated_at DESC'
    ).bind(uid).all();
    return jsonResp({ slots: (results || []).map(normalizeSlot) });
  }

  // Snapshots list: GET /api/saves/:slotId/snapshots
  const snapMatch = /^\/api\/saves\/([a-z0-9]{1,24})\/snapshots$/.exec(path);
  if (snapMatch && method === 'GET') {
    const slotId = snapMatch[1];
    const { results } = await db.prepare(
      'SELECT rev, name, day, cash, game_version, branch_version, sha256, size_bytes, created_at ' +
      'FROM cloud_snapshots WHERE user_id = ? AND slot_id = ? ORDER BY rev DESC LIMIT ?'
    ).bind(uid, slotId, MAX_SNAPSHOTS_PER_SLOT).all();
    return jsonResp({ slotId, snapshots: (results || []).map(normalizeSnapshot) });
  }

  // Single slot CRUD: GET / PUT / DELETE /api/saves/:slotId
  const slotMatch = /^\/api\/saves\/([a-z0-9]{1,24})$/.exec(path);
  if (slotMatch) {
    const slotId = slotMatch[1];
    if (!SLOT_ID_RE.test(slotId)) return jsonResp({ error: 'invalid_slot' }, 400);

    if (method === 'GET') {
      const revParam = url.searchParams.get('rev');
      let row;
      if (revParam !== null) {
        const rev = Number(revParam);
        if (!Number.isInteger(rev) || rev < 1) return jsonResp({ error: 'invalid_rev' }, 400);
        row = await db.prepare(
          'SELECT rev, sha256, size_bytes, r2_key, created_at AS updated_at FROM cloud_snapshots WHERE user_id = ? AND slot_id = ? AND rev = ?'
        ).bind(uid, slotId, rev).first();
      } else {
        row = await db.prepare(
          'SELECT rev, sha256, size_bytes, r2_key, updated_at FROM cloud_slots WHERE user_id = ? AND slot_id = ?'
        ).bind(uid, slotId).first();
      }
      if (!row) return jsonResp({ error: 'not_found' }, 404);
      const obj = await bucket.get(row.r2_key);
      if (!obj) return jsonResp({ error: 'blob_missing' }, 404);
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/gzip',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'X-Sot-Rev': String(row.rev),
          'X-Sot-Sha256': row.sha256,
          'X-Sot-Updated-At': String(row.updated_at),
        },
      });
    }

    if (method === 'PUT') {
      const metaHeader = req.headers.get('x-sot-meta');
      if (!metaHeader || metaHeader.length > 4096) return jsonResp({ error: 'missing_meta' }, 400);
      const metaBytes = fromB64Url(metaHeader);
      if (!metaBytes) return jsonResp({ error: 'invalid_meta' }, 400);
      let rawMeta;
      try { rawMeta = JSON.parse(TD.decode(metaBytes)); } catch { return jsonResp({ error: 'invalid_meta' }, 400); }
      const meta = cleanMeta(rawMeta);

      const cl = Number(req.headers.get('content-length') || 0);
      if (cl > MAX_SAVE_BYTES) return jsonResp({ error: 'save_too_large' }, 413);
      const payload = new Uint8Array(await req.arrayBuffer());
      if (payload.byteLength < 20) return jsonResp({ error: 'empty_save' }, 400);
      if (payload.byteLength > MAX_SAVE_BYTES) return jsonResp({ error: 'save_too_large' }, 413);
      // Verify gzip magic header (0x1f 0x8b) so only gzipped saves enter R2
      if (payload[0] !== 0x1f || payload[1] !== 0x8b) return jsonResp({ error: 'expected_gzip' }, 400);

      const sha = meta.contentSha256 || (await sha256Hex(payload));

      const existing = await db.prepare('SELECT * FROM cloud_slots WHERE user_id = ? AND slot_id = ?')
        .bind(uid, slotId).first();

      if (!existing) {
        const cntRow = await db.prepare('SELECT COUNT(*) AS c FROM cloud_slots WHERE user_id = ?').bind(uid).first();
        if (cntRow && Number(cntRow.c) >= MAX_SLOTS_PER_USER) {
          return jsonResp({ error: 'slot_limit_reached', max: MAX_SLOTS_PER_USER }, 400);
        }
      } else {
        // Identical content already stored on server: idempotent no-op
        if (!meta.force && existing.sha256 === sha && (meta.expectedRev === null || meta.expectedRev === Number(existing.rev))) {
          const snapRow = await db.prepare('SELECT COUNT(*) AS c FROM cloud_snapshots WHERE user_id = ? AND slot_id = ?')
            .bind(uid, slotId).first();
          return jsonResp({
            slot: normalizeSlot({ ...existing, snap_count: snapRow ? snapRow.c : 1 }),
            unchanged: true,
          });
        }
        // Optimistic lock check
        if (!meta.force && meta.expectedRev !== Number(existing.rev)) {
          return jsonResp({ error: 'conflict', cloud: normalizeSlot(existing) }, 409);
        }
      }

      const nextRev = existing ? Number(existing.rev) + 1 : 1;
      const r2Key = `saves/${uid}/${slotId}/rev-${nextRev}.json.gz`;

      await bucket.put(r2Key, payload, {
        httpMetadata: { contentType: 'application/gzip' },
        customMetadata: { userId: uid, slotId, rev: String(nextRev), sha256: sha },
      });

      if (!existing) {
        try {
          await db.prepare(
            'INSERT INTO cloud_slots (user_id, slot_id, name, asn, mode, preset, scn, tier, day, cash, game_version, branch_version, rev, sha256, size_bytes, r2_key, updated_at) ' +
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).bind(
            uid, slotId, meta.name, meta.asn, meta.mode, meta.preset, meta.scn, meta.tier,
            meta.day, meta.cash, meta.gameVersion, meta.branchVersion, nextRev, sha, payload.byteLength, r2Key, now
          ).run();
        } catch {
          await bucket.delete(r2Key);
          const race = await db.prepare('SELECT * FROM cloud_slots WHERE user_id = ? AND slot_id = ?').bind(uid, slotId).first();
          return jsonResp({ error: 'conflict', cloud: race ? normalizeSlot(race) : null }, 409);
        }
      } else {
        const res = await db.prepare(
          'UPDATE cloud_slots SET name = ?, asn = ?, mode = ?, preset = ?, scn = ?, tier = ?, day = ?, cash = ?, ' +
          'game_version = ?, branch_version = ?, rev = ?, sha256 = ?, size_bytes = ?, r2_key = ?, updated_at = ? ' +
          'WHERE user_id = ? AND slot_id = ? AND rev = ?'
        ).bind(
          meta.name, meta.asn, meta.mode, meta.preset, meta.scn, meta.tier, meta.day, meta.cash,
          meta.gameVersion, meta.branchVersion, nextRev, sha, payload.byteLength, r2Key, now,
          uid, slotId, Number(existing.rev)
        ).run();
        const changes = res && res.meta ? Number(res.meta.changes || 0) : 1;
        if (changes === 0) {
          await bucket.delete(r2Key);
          const race = await db.prepare('SELECT * FROM cloud_slots WHERE user_id = ? AND slot_id = ?').bind(uid, slotId).first();
          return jsonResp({ error: 'conflict', cloud: race ? normalizeSlot(race) : null }, 409);
        }
      }

      await db.prepare(
        'INSERT INTO cloud_snapshots (user_id, slot_id, rev, name, day, cash, game_version, branch_version, sha256, size_bytes, r2_key, created_at) ' +
        'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(
        uid, slotId, nextRev, meta.name, meta.day, meta.cash, meta.gameVersion, meta.branchVersion,
        sha, payload.byteLength, r2Key, now
      ).run();

      // Retain at most MAX_SNAPSHOTS_PER_SLOT (5) newest snapshots per slot
      const { results: stale } = await db.prepare(
        'SELECT id, r2_key FROM cloud_snapshots WHERE user_id = ? AND slot_id = ? ORDER BY rev DESC LIMIT -1 OFFSET ?'
      ).bind(uid, slotId, MAX_SNAPSHOTS_PER_SLOT).all();
      for (const s of stale || []) {
        await db.prepare('DELETE FROM cloud_snapshots WHERE id = ?').bind(s.id).run();
        if (s.r2_key && s.r2_key !== r2Key) {
          try { await bucket.delete(s.r2_key); } catch {}
        }
      }

      const snapRow = await db.prepare('SELECT COUNT(*) AS c FROM cloud_snapshots WHERE user_id = ? AND slot_id = ?')
        .bind(uid, slotId).first();
      const updated = await db.prepare('SELECT * FROM cloud_slots WHERE user_id = ? AND slot_id = ?').bind(uid, slotId).first();
      return jsonResp({
        slot: normalizeSlot({ ...updated, snap_count: snapRow ? snapRow.c : 1 }),
        unchanged: false,
      });
    }

    if (method === 'DELETE') {
      const { results: snaps } = await db.prepare('SELECT r2_key FROM cloud_snapshots WHERE user_id = ? AND slot_id = ?')
        .bind(uid, slotId).all();
      const cur = await db.prepare('SELECT r2_key FROM cloud_slots WHERE user_id = ? AND slot_id = ?')
        .bind(uid, slotId).first();
      const keys = new Set((snaps || []).map(x => x.r2_key).filter(Boolean));
      if (cur && cur.r2_key) keys.add(cur.r2_key);
      await db.prepare('DELETE FROM cloud_snapshots WHERE user_id = ? AND slot_id = ?').bind(uid, slotId).run();
      await db.prepare('DELETE FROM cloud_slots WHERE user_id = ? AND slot_id = ?').bind(uid, slotId).run();
      for (const k of keys) {
        try { await bucket.delete(k); } catch {}
      }
      return jsonResp({ ok: true });
    }
  }

  return jsonResp({ error: 'not_found' }, 404);
}

export async function handleRequest(request, env) {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) {
    try {
      return await handleApi(request, env, url);
    } catch (err) {
      console.error('[sot-worker] api error', err);
      return jsonResp({ error: 'internal_error' }, 500);
    }
  }
  if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
    return env.ASSETS.fetch(request);
  }
  return new Response('Not found', { status: 404 });
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  },
};
