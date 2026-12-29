// Series of Tubes — Cloudflare Worker backend (Auth, PoW, Quotas, Cloud Saves, Admin Console & DO Multiplayer Relay)
// Uses WebCrypto (PBKDF2-SHA256 100k iterations, SHA-256 PoW & session hashes), Cloudflare D1 (DB),
// Cloudflare R2 (SAVES_BUCKET), SQLite-backed Durable Object (FED_RELAY), and Static Assets (ASSETS).

import { ADMIN_HTML, ADMIN_JS } from './admin-page.js';
import { FedRelayDO, FED_SUBPROTOCOL, MAX_NETS_PER_USER } from './fed-relay-do.js';
import { worldDirectory } from './world.js';
export { FedRelayDO };

const SESSION_COOKIE = 'sot_session';
const SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 days
const PBKDF2_ITERS = 100000;               // Cloudflare Workers WebCrypto upper bound
const MAX_SLOTS_PER_USER = 32;
const MAX_SNAPSHOTS_PER_SLOT = 5;
const MAX_SAVE_BYTES = 8 * 1024 * 1024;        // 8 MB compressed per upload
const MAX_USER_TOTAL_BYTES = 64 * 1024 * 1024; // 64 MB total across all snapshots per user
const RATE_WINDOW_MS = 15 * 60 * 1000;         // 15 minutes
const DEFAULT_POW_BITS = 18;                   // ~262k SHA-256 hashes (~0.3–1s in browser)
const POW_TTL_MS = 5 * 60 * 1000;              // 5 minutes
const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,23}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLOT_ID_RE = /^[a-z0-9]{1,24}$/;
const USER_ID_RE = /^u_[A-Za-z0-9_-]{8,40}$/;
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

async function sha256Bytes(data) {
  const bytes = typeof data === 'string' ? TE.encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return new Uint8Array(digest);
}

async function sha256Hex(data) {
  return toHex(await sha256Bytes(data));
}

function hasLeadingZeroBits(u8, bits) {
  let rem = bits;
  for (let i = 0; i < u8.length && rem > 0; i++) {
    if (rem >= 8) {
      if (u8[i] !== 0) return false;
      rem -= 8;
    } else {
      const mask = (0xff << (8 - rem)) & 0xff;
      if ((u8[i] & mask) !== 0) return false;
      rem = 0;
    }
  }
  return rem === 0;
}

function powBitsFromEnv(env) {
  const n = Number(env && env.POW_BITS);
  if (Number.isInteger(n) && n >= 4 && n <= 24) return n;
  return DEFAULT_POW_BITS;
}

function adminAllowSet(env) {
  const raw = env && typeof env.ADMIN_USERS === 'string' ? env.ADMIN_USERS : '';
  return new Set(raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
}

function isAdminUser(row, env) {
  if (!row) return false;
  if (row.role === 'admin') return true;
  return adminAllowSet(env).has(String(row.username || '').toLowerCase());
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

async function cleanupExpired(db, now) {
  const s = await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
  const r = await db.prepare('DELETE FROM rate_limits WHERE reset_at <= ?').bind(now).run();
  const p = await db.prepare('DELETE FROM pow_challenges WHERE expires_at <= ? OR used = 1').bind(now).run();
  return {
    sessions: Number(s && s.meta ? s.meta.changes : 0),
    rateLimits: Number(r && r.meta ? r.meta.changes : 0),
    pow: Number(p && p.meta ? p.meta.changes : 0),
  };
}

function normalizeUser(row, env) {
  const isAdmin = isAdminUser(row, env);
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email || '',
    role: isAdmin ? 'admin' : 'user',
    isAdmin,
    disabled: Boolean(row.disabled),
    createdAt: row.created_at,
  };
}

// Display hints only. The game checks eligibility against the full save before joining.
function cloudEntry(m) {
  if (typeof m?.multi !== 'boolean') return null;
  const hints = { multi: m.multi };
  if (m.ranked === true) hints.ranked = true;
  if (typeof m.home === 'string' && /^[a-z0-9_-]{1,24}$/.test(m.home)) hints.home = m.home;
  if (['global', 'boutique', 'hyper', 'broker'].includes(m.charter)) hints.charter = m.charter;
  if (Number.isInteger(m.popCount) && m.popCount >= 0 && m.popCount <= 100000) hints.popCount = m.popCount;
  if (Array.isArray(m.challenges)) hints.challenges = m.challenges.filter(x => typeof x === 'string' && /^[a-z_]{1,24}$/.test(x)).slice(0, 20);
  if (['joined', 'paused'].includes(m.play)) hints.play = m.play;
  if (typeof m.networkId === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(m.networkId)) hints.networkId = m.networkId;
  return hints;
}

function normalizeSlot(row) {
  let hints;
  try { if (row.entry_json) hints = cloudEntry(JSON.parse(row.entry_json)); } catch { /* old save */ }
  return {
    ...hints,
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

async function getUserQuota(db, uid) {
  const row = await db.prepare('SELECT COALESCE(SUM(size_bytes), 0) AS total FROM cloud_snapshots WHERE user_id = ?')
    .bind(uid).first();
  return {
    usedBytes: Number(row && row.total ? row.total : 0),
    maxBytes: MAX_USER_TOTAL_BYTES,
    maxSaveBytes: MAX_SAVE_BYTES,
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

function cleanEmail(raw) {
  const s = String(raw == null ? '' : raw).trim().toLowerCase();
  if (s.length < 5 || s.length > 120 || !EMAIL_RE.test(s)) return null;
  return s;
}

async function readSession(req, db, env, now) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || token.length < 20 || token.length > 128) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db.prepare(
    'SELECT s.token_hash, s.expires_at, s.last_seen, u.id, u.username, u.display_name, u.email, u.role, u.disabled, u.created_at ' +
    'FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?'
  ).bind(tokenHash).first();
  if (!row) return null;
  if (row.expires_at <= now || row.disabled) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  // Rolling session extension once every 24h
  if (now - row.last_seen > 24 * 60 * 60 * 1000) {
    await db.prepare('UPDATE sessions SET last_seen = ?, expires_at = ? WHERE token_hash = ?')
      .bind(now, now + SESSION_TTL_SEC * 1000, tokenHash).run();
  }
  return { tokenHash, user: normalizeUser(row, env) };
}

async function createSession(db, userId, req, now) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const ua = (req.headers.get('user-agent') || '').slice(0, 160);
  await db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen, user_agent) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(tokenHash, userId, now, now + SESSION_TTL_SEC * 1000, now, ua).run();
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

async function deleteSlotForUser(db, bucket, uid, slotId) {
  const { results: snaps } = await db.prepare('SELECT r2_key FROM cloud_snapshots WHERE user_id = ? AND slot_id = ?')
    .bind(uid, slotId).all();
  const cur = await db.prepare('SELECT r2_key FROM cloud_slots WHERE user_id = ? AND slot_id = ?')
    .bind(uid, slotId).first();
  const keys = new Set((snaps || []).map((x) => x.r2_key).filter(Boolean));
  if (cur && cur.r2_key) keys.add(cur.r2_key);
  await db.prepare('DELETE FROM cloud_snapshots WHERE user_id = ? AND slot_id = ?').bind(uid, slotId).run();
  await db.prepare('DELETE FROM cloud_slots WHERE user_id = ? AND slot_id = ?').bind(uid, slotId).run();
  for (const k of keys) {
    try { await bucket.delete(k); } catch {}
  }
  return keys.size;
}

function getFedStub(env, ranked = false) {
  if (!env || !env.FED_RELAY || typeof env.FED_RELAY.idFromName !== 'function') return null;
  return env.FED_RELAY.get(env.FED_RELAY.idFromName(ranked ? 'ranked' : 'main'));
}

async function callFedInternal(env, path, { method = 'GET', body = null, origin = 'https://seriesoftubes.yuanli.moe', ranked = false } = {}) {
  const stub = getFedStub(env,ranked);
  if (!stub) return null;
  const req = new Request(`${origin}${path}`, {
    method,
    headers: { 'x-sot-realm':ranked?'ranked':'main', ...(body !== null ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const res = await stub.fetch(req);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function bothRelays(env,path,opts) {
  return Promise.all([false,true].map(ranked=>callFedInternal(env,path,{...opts,ranked})));
}

function offersFedProtocol(req) {
  const raw = req.headers.get('sec-websocket-protocol') || '';
  return raw.split(',').map((s) => s.trim()).includes(FED_SUBPROTOCOL);
}

async function handleAdminApi(req, db, bucket, env, url, sess, now) {
  if (!sess.user.isAdmin) return jsonResp({ error: 'forbidden' }, 403);
  const path = url.pathname;
  const method = req.method.toUpperCase();

  if (method !== 'GET') {
    const rl = await checkRateLimit(db, 'adm:' + sess.user.id, 60, now);
    if (!rl.ok) return jsonResp({ error: 'rate_limited', retryAfter: rl.retryAfter }, 429);
  }

  // Overview stats
  if (path === '/api/admin/overview' && method === 'GET') {
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const uRow = await db.prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins, " +
      'SUM(CASE WHEN disabled != 0 THEN 1 ELSE 0 END) AS disabled, ' +
      'SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS new24h FROM users'
    ).bind(dayAgo).first();
    const sRow = await db.prepare('SELECT COUNT(*) AS active FROM sessions WHERE expires_at > ?').bind(now).first();
    const slRow = await db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN updated_at >= ? THEN 1 ELSE 0 END) AS active24h FROM cloud_slots').bind(dayAgo).first();
    const snRow = await db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(size_bytes), 0) AS bytes FROM cloud_snapshots').first();
    const rlCnt = await db.prepare('SELECT COUNT(*) AS active FROM rate_limits WHERE reset_at > ?').bind(now).first();
    const { results: topRows } = await db.prepare(
      'SELECT u.id, u.username, u.email, ' +
      '(SELECT COUNT(*) FROM cloud_slots c WHERE c.user_id = u.id) AS slot_count, ' +
      '(SELECT COALESCE(SUM(s.size_bytes), 0) FROM cloud_snapshots s WHERE s.user_id = u.id) AS used_bytes ' +
      'FROM users u ORDER BY used_bytes DESC, u.created_at DESC LIMIT 10'
    ).all();
    const { results: rlRows } = await db.prepare(
      'SELECT k, count, reset_at FROM rate_limits WHERE reset_at > ? ORDER BY count DESC, reset_at DESC LIMIT 25'
    ).bind(now).all();
    return jsonResp({
      usersCount: Number(uRow && uRow.total || 0),
      adminCount: Number(uRow && uRow.admins || 0),
      disabledCount: Number(uRow && uRow.disabled || 0),
      newUsers24h: Number(uRow && uRow.new24h || 0),
      activeSessionsCount: Number(sRow && sRow.active || 0),
      slotsCount: Number(slRow && slRow.total || 0),
      activeSaves24h: Number(slRow && slRow.active24h || 0),
      snapshotsCount: Number(snRow && snRow.total || 0),
      totalBytes: Number(snRow && snRow.bytes || 0),
      activeRateLimits: Number(rlCnt && rlCnt.active || 0),
      limits: {
        maxSaveBytes: MAX_SAVE_BYTES,
        maxUserBytes: MAX_USER_TOTAL_BYTES,
        maxSlots: MAX_SLOTS_PER_USER,
        maxSnapshots: MAX_SNAPSHOTS_PER_SLOT,
        powBits: powBitsFromEnv(env),
      },
      topUsers: (topRows || []).filter((x) => Number(x.used_bytes || 0) > 0).map((x) => ({
        id: x.id,
        username: x.username,
        email: x.email || '',
        slotCount: Number(x.slot_count || 0),
        usedBytes: Number(x.used_bytes || 0),
      })),
      rateLimits: (rlRows || []).map((x) => ({ k: x.k, count: Number(x.count || 0), resetAt: Number(x.reset_at || 0) })),
    });
  }

  // Cleanup expired sessions, PoW challenges, rate limits
  if (path === '/api/admin/cleanup' && method === 'POST') {
    const res = await cleanupExpired(db, now);
    return jsonResp({ ok: true, ...res });
  }

  // List users with search & pagination
  if (path === '/api/admin/users' && method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 64);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50)));
    const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
    const where = q ? 'WHERE u.username LIKE ? OR LOWER(u.display_name) LIKE ? OR LOWER(COALESCE(u.email, \'\')) LIKE ?' : '';
    const like = `%${q}%`;
    const cntStmt = db.prepare(`SELECT COUNT(*) AS c FROM users u ${where}`);
    const cntRow = q ? await cntStmt.bind(like, like, like).first() : await cntStmt.first();
    const listSql =
      'SELECT u.id, u.username, u.display_name, u.email, u.role, u.disabled, u.created_at, u.updated_at, ' +
      '(SELECT COUNT(*) FROM cloud_slots c WHERE c.user_id = u.id) AS slot_count, ' +
      '(SELECT COUNT(*) FROM cloud_snapshots s WHERE s.user_id = u.id) AS snap_count, ' +
      '(SELECT COALESCE(SUM(s.size_bytes), 0) FROM cloud_snapshots s WHERE s.user_id = u.id) AS used_bytes, ' +
      '(SELECT MAX(se.last_seen) FROM sessions se WHERE se.user_id = u.id AND se.expires_at > ?) AS last_seen ' +
      `FROM users u ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`;
    const stmt = db.prepare(listSql);
    const { results } = q
      ? await stmt.bind(now, like, like, like, limit, offset).all()
      : await stmt.bind(now, limit, offset).all();
    return jsonResp({
      total: Number(cntRow && cntRow.c || 0),
      users: (results || []).map((row) => ({
        ...normalizeUser(row, env),
        updatedAt: Number(row.updated_at || 0),
        slotCount: Number(row.slot_count || 0),
        snapCount: Number(row.snap_count || 0),
        usedBytes: Number(row.used_bytes || 0),
        lastSeen: Number(row.last_seen || 0),
      })),
    });
  }

  // Inspect user's saves & snapshots: GET /api/admin/users/:id/saves
  const savesMatch = /^\/api\/admin\/users\/([A-Za-z0-9_-]{8,44})\/saves$/.exec(path);
  if (savesMatch && method === 'GET') {
    const targetId = savesMatch[1];
    if (!USER_ID_RE.test(targetId)) return jsonResp({ error: 'invalid_user' }, 400);
    const u = await db.prepare('SELECT id, username, display_name, email, role, disabled, created_at FROM users WHERE id = ?').bind(targetId).first();
    if (!u) return jsonResp({ error: 'not_found' }, 404);
    const { results: slots } = await db.prepare(
      'SELECT c.*, (SELECT COUNT(*) FROM cloud_snapshots s WHERE s.user_id = c.user_id AND s.slot_id = c.slot_id) AS snap_count ' +
      'FROM cloud_slots c WHERE c.user_id = ? ORDER BY c.updated_at DESC'
    ).bind(targetId).all();
    const { results: snaps } = await db.prepare(
      'SELECT slot_id, rev, name, day, cash, game_version, branch_version, sha256, size_bytes, created_at ' +
      'FROM cloud_snapshots WHERE user_id = ? ORDER BY rev DESC'
    ).bind(targetId).all();
    const bySlot = new Map();
    for (const sn of snaps || []) {
      if (!bySlot.has(sn.slot_id)) bySlot.set(sn.slot_id, []);
      bySlot.get(sn.slot_id).push(normalizeSnapshot(sn));
    }
    return jsonResp({
      user: normalizeUser(u, env),
      slots: (slots || []).map((s) => ({ ...normalizeSlot(s), snapshots: bySlot.get(s.slot_id) || [] })),
    });
  }

  // Delete specific slot of a user: DELETE /api/admin/users/:id/saves/:slotId
  const delSlotMatch = /^\/api\/admin\/users\/([A-Za-z0-9_-]{8,44})\/saves\/([a-z0-9]{1,24})$/.exec(path);
  if (delSlotMatch && method === 'DELETE') {
    const [, targetId, slotId] = delSlotMatch;
    if (!USER_ID_RE.test(targetId) || !SLOT_ID_RE.test(slotId)) return jsonResp({ error: 'invalid_request' }, 400);
    const removed = await deleteSlotForUser(db, bucket, targetId, slotId);
    return jsonResp({ ok: true, removedObjects: removed });
  }

  // Update user metadata/role/disabled: POST /api/admin/users/:id/update
  const updMatch = /^\/api\/admin\/users\/([A-Za-z0-9_-]{8,44})\/update$/.exec(path);
  if (updMatch && method === 'POST') {
    const targetId = updMatch[1];
    if (!USER_ID_RE.test(targetId)) return jsonResp({ error: 'invalid_user' }, 400);
    const target = await db.prepare('SELECT * FROM users WHERE id = ?').bind(targetId).first();
    if (!target) return jsonResp({ error: 'not_found' }, 404);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);

    let nextRole = target.role || 'user';
    let nextDisabled = target.disabled ? 1 : 0;
    let nextDisp = target.display_name;
    let nextEmail = target.email;

    if (body.data.role !== undefined) {
      if (body.data.role !== 'admin' && body.data.role !== 'user') return jsonResp({ error: 'invalid_role' }, 400);
      if (targetId === sess.user.id && body.data.role !== 'admin') return jsonResp({ error: 'cannot_demote_self' }, 400);
      if (target.role === 'admin' && body.data.role !== 'admin') {
        const admCnt = await db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND disabled = 0").first();
        if (Number(admCnt && admCnt.c || 0) <= 1) return jsonResp({ error: 'last_admin' }, 400);
      }
      nextRole = body.data.role;
    }

    if (body.data.disabled !== undefined) {
      const dis = body.data.disabled ? 1 : 0;
      if (targetId === sess.user.id && dis) return jsonResp({ error: 'cannot_disable_self' }, 400);
      if (target.role === 'admin' && dis) {
        const admCnt = await db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND disabled = 0").first();
        if (Number(admCnt && admCnt.c || 0) <= 1) return jsonResp({ error: 'last_admin' }, 400);
      }
      nextDisabled = dis;
    }

    if (body.data.displayName !== undefined) {
      const d = String(body.data.displayName || '').replace(/\s+/g, ' ').trim().slice(0, 24);
      if (!d) return jsonResp({ error: 'invalid_display_name' }, 400);
      nextDisp = d;
    }

    if (body.data.email !== undefined) {
      const rawE = String(body.data.email || '').trim();
      if (!rawE) {
        nextEmail = null;
      } else {
        const e = cleanEmail(rawE);
        if (!e) return jsonResp({ error: 'invalid_email' }, 400);
        const dup = await db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').bind(e, targetId).first();
        if (dup) return jsonResp({ error: 'email_taken' }, 409);
        nextEmail = e;
      }
    }

    await db.prepare('UPDATE users SET display_name = ?, email = ?, role = ?, disabled = ?, updated_at = ? WHERE id = ?')
      .bind(nextDisp, nextEmail, nextRole, nextDisabled, now, targetId).run();
    if (nextDisabled) {
      await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(targetId).run();
      await bothRelays(env, '/internal/admin/kick', {
        method: 'POST',
        body: { userId: targetId, exclude: true, reason: 'abuse', byAdmin: sess.user.username },
        origin: url.origin,
      }).catch(() => {});
    }
    const updated = await db.prepare('SELECT * FROM users WHERE id = ?').bind(targetId).first();
    return jsonResp({ ok: true, user: normalizeUser(updated, env) });
  }

  // Admin reset user password: POST /api/admin/users/:id/reset-password
  const pwMatch = /^\/api\/admin\/users\/([A-Za-z0-9_-]{8,44})\/reset-password$/.exec(path);
  if (pwMatch && method === 'POST') {
    const targetId = pwMatch[1];
    if (!USER_ID_RE.test(targetId)) return jsonResp({ error: 'invalid_user' }, 400);
    const target = await db.prepare('SELECT id FROM users WHERE id = ?').bind(targetId).first();
    if (!target) return jsonResp({ error: 'not_found' }, 404);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const nw = String(body.data.newPassword || '');
    if (nw.length < 8 || nw.length > 128) return jsonResp({ error: 'invalid_password' }, 400);
    const pwHash = await hashPassword(nw);
    await db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(pwHash, now, targetId).run();
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(targetId).run();
    await bothRelays(env, '/internal/admin/kick', {
      method: 'POST',
      body: { userId: targetId, exclude: false },
      origin: url.origin,
    }).catch(() => {});
    return jsonResp({ ok: true });
  }

  // Delete user completely (D1 + R2 + MP kick): DELETE /api/admin/users/:id
  const delUserMatch = /^\/api\/admin\/users\/([A-Za-z0-9_-]{8,44})$/.exec(path);
  if (delUserMatch && method === 'DELETE') {
    const targetId = delUserMatch[1];
    if (!USER_ID_RE.test(targetId)) return jsonResp({ error: 'invalid_user' }, 400);
    if (targetId === sess.user.id) return jsonResp({ error: 'cannot_delete_self' }, 400);
    const target = await db.prepare('SELECT id, role FROM users WHERE id = ?').bind(targetId).first();
    if (!target) return jsonResp({ error: 'not_found' }, 404);
    if (target.role === 'admin') {
      const admCnt = await db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND disabled = 0").first();
      if (Number(admCnt && admCnt.c || 0) <= 1) return jsonResp({ error: 'last_admin' }, 400);
    }
    const { results: snaps } = await db.prepare('SELECT r2_key FROM cloud_snapshots WHERE user_id = ?').bind(targetId).all();
    const { results: slots } = await db.prepare('SELECT r2_key FROM cloud_slots WHERE user_id = ?').bind(targetId).all();
    const keys = new Set([...(snaps || []), ...(slots || [])].map((x) => x.r2_key).filter(Boolean));
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(targetId).run();
    await db.prepare('DELETE FROM cloud_snapshots WHERE user_id = ?').bind(targetId).run();
    await db.prepare('DELETE FROM cloud_slots WHERE user_id = ?').bind(targetId).run();
    await db.prepare('DELETE FROM users WHERE id = ?').bind(targetId).run();
    for (const k of keys) {
      try { await bucket.delete(k); } catch {}
    }
    await bothRelays(env, '/internal/admin/kick', {
      method: 'POST',
      body: { userId: targetId, exclude: true, reason: 'abuse', byAdmin: sess.user.username },
      origin: url.origin,
    }).catch(() => {});
    return jsonResp({ ok: true, removedObjects: keys.size });
  }

  // ---------- Admin Multiplayer Governance (/api/admin/mp/*) ----------
  const ranked = url.searchParams.get('ranked') === '1';
  if (path === '/api/admin/mp/overview' && method === 'GET') {
    const r = await callFedInternal(env, '/internal/admin/overview', { ranked, origin: url.origin });
    if (!r) return jsonResp({ configured: false });
    return jsonResp({ configured: true, ...r.data }, r.status);
  }

  if (path === '/api/admin/mp/exclude' && method === 'POST') {
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const r = await callFedInternal(env, '/internal/admin/exclude', {
      method: 'POST',
      body: { pubKey: body.data.pubKey, reason: body.data.reason, byAdmin: sess.user.username },
      ranked, origin: url.origin,
    });
    if (!r) return jsonResp({ error: 'mp_not_configured' }, 503);
    return jsonResp(r.data, r.status);
  }

  if (path === '/api/admin/mp/unexclude' && method === 'POST') {
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const r = await callFedInternal(env, '/internal/admin/unexclude', {
      method: 'POST',
      body: { pubKey: body.data.pubKey },
      ranked, origin: url.origin,
    });
    if (!r) return jsonResp({ error: 'mp_not_configured' }, 503);
    return jsonResp(r.data, r.status);
  }

  if (path === '/api/admin/mp/kick' && method === 'POST') {
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const r = await callFedInternal(env, '/internal/admin/kick', {
      method: 'POST',
      body: {
        userId: body.data.userId || '',
        pubKey: body.data.pubKey || '',
        exclude: Boolean(body.data.exclude),
        reason: body.data.reason,
        byAdmin: sess.user.username,
      },
      ranked, origin: url.origin,
    });
    if (!r) return jsonResp({ error: 'mp_not_configured' }, 503);
    return jsonResp(r.data, r.status);
  }

  if (path === '/api/admin/mp/unbind' && method === 'POST') {
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const r = await callFedInternal(env, '/internal/admin/unbind', {
      method: 'POST',
      body: { pubKey: body.data.pubKey },
      ranked, origin: url.origin,
    });
    if (!r) return jsonResp({ error: 'mp_not_configured' }, 503);
    return jsonResp(r.data, r.status);
  }

  if (path === '/api/admin/mp/cleanup' && method === 'POST') {
    const r = await callFedInternal(env, '/internal/admin/cleanup', { method: 'POST', ranked, origin: url.origin });
    if (!r) return jsonResp({ error: 'mp_not_configured' }, 503);
    return jsonResp(r.data, r.status);
  }

  return jsonResp({ error: 'not_found' }, 404);
}

async function handleApi(req, env, url) {
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const isHttps = url.protocol === 'https:';
  const configured = Boolean(env && env.DB && env.SAVES_BUCKET);
  const now = Date.now();

  if (path === '/api/health' && method === 'GET') {
    return jsonResp({ ok: true, configured, multiplayer: Boolean(configured && getFedStub(env)) });
  }

  if (path === '/api/mp/info' && method === 'GET') {
    const [r, league] = await Promise.all([
      callFedInternal(env, '/internal/info', {origin:url.origin}),
      callFedInternal(env, '/internal/info', {origin:url.origin, ranked:true}).catch(()=>null)
    ]);
    if (!configured || !r || !r.ok) {
      return jsonResp({ configured: false });
    }
    return jsonResp({ configured: true, ...r.data, economy:{version:1,slotSeconds:300}, ranked:league?.ok?{configured:true,...league.data}:null });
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

  if (path === '/api/mp/world' && method === 'GET') {
    const params = new URLSearchParams();
    for (const k of ['q','page','filter','summary']) params.set(k, (url.searchParams.get(k) || '').slice(0, 48));
    const session = params.get('summary') === '1' ? null : await readSession(req, db, env, now);
    const data = await bothRelays(env, '/internal/world' + (session?'':'?summary=1'), {origin:url.origin});
    if (data.some(r=>!r?.ok || !Array.isArray(r.data.players))) return jsonResp({error:'mp_not_configured'},503);
    return jsonResp(worldDirectory(data.map(r=>r.data),session?.user.id,params));
  }

  // ---------- Auth ----------
  if (path === '/api/auth/me' && method === 'GET') {
    const sess = await readSession(req, db, env, now);
    const quota = sess ? await getUserQuota(db, sess.user.id) : null;
    return jsonResp({ configured: true, user: sess ? sess.user : null, quota });
  }

  if (path === '/api/auth/challenge' && method === 'GET') {
    const ip = clientIp(req);
    const rl = await checkRateLimit(db, 'pow:' + ip, 30, now);
    if (!rl.ok) return jsonResp({ error: 'rate_limited', retryAfter: rl.retryAfter }, 429);
    const id = randomToken(16);
    const salt = randomToken(16);
    const bits = powBitsFromEnv(env);
    const expiresAt = now + POW_TTL_MS;
    await db.prepare('INSERT INTO pow_challenges (id, salt, bits, ip, expires_at, used) VALUES (?, ?, ?, ?, ?, 0)')
      .bind(id, salt, bits, ip, expiresAt).run();
    await db.prepare('DELETE FROM pow_challenges WHERE expires_at <= ?').bind(now).run();
    return jsonResp({ id, salt, bits, expiresAt });
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const ip = clientIp(req);
    const rl = await checkRateLimit(db, 'reg:' + ip, 12, now);
    if (!rl.ok) return jsonResp({ error: 'rate_limited', retryAfter: rl.retryAfter }, 429);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);

    // Verify single-use Proof-of-Work challenge first
    const pow = body.data.pow && typeof body.data.pow === 'object' ? body.data.pow : null;
    const powId = pow && typeof pow.id === 'string' ? pow.id.slice(0, 64) : '';
    const powNonce = pow && (typeof pow.nonce === 'string' || typeof pow.nonce === 'number') ? String(pow.nonce).slice(0, 32) : '';
    if (!powId || !powNonce) return jsonResp({ error: 'invalid_pow' }, 400);
    const ch = await db.prepare('SELECT id, salt, bits, expires_at, used FROM pow_challenges WHERE id = ?').bind(powId).first();
    if (!ch || ch.used || ch.expires_at <= now) return jsonResp({ error: 'invalid_pow' }, 400);
    const claim = await db.prepare('UPDATE pow_challenges SET used = 1 WHERE id = ? AND used = 0 AND expires_at > ?').bind(powId, now).run();
    if (!claim || !claim.meta || Number(claim.meta.changes || 0) !== 1) return jsonResp({ error: 'invalid_pow' }, 400);
    const digest = await sha256Bytes(`${ch.salt}:${powNonce}`);
    if (!hasLeadingZeroBits(digest, Number(ch.bits))) return jsonResp({ error: 'invalid_pow' }, 400);

    const rawUser = String(body.data.username || '').trim();
    const username = rawUser.toLowerCase();
    const email = cleanEmail(body.data.email);
    const password = String(body.data.password || '');
    const displayName = String(body.data.displayName || rawUser).replace(/\s+/g, ' ').trim().slice(0, 24) || username;
    if (!USERNAME_RE.test(username)) return jsonResp({ error: 'invalid_username' }, 400);
    if (!email) return jsonResp({ error: 'invalid_email' }, 400);
    if (password.length < 8 || password.length > 128) return jsonResp({ error: 'invalid_password' }, 400);

    const exists = await db.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
    if (exists) return jsonResp({ error: 'username_taken' }, 409);
    const emailExists = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (emailExists) return jsonResp({ error: 'email_taken' }, 409);

    const userId = 'u_' + randomToken(12);
    const pwHash = await hashPassword(password);
    const role = adminAllowSet(env).has(username) ? 'admin' : 'user';
    try {
      await db.prepare('INSERT INTO users (id, username, display_name, email, role, disabled, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)')
        .bind(userId, username, displayName, email, role, pwHash, now, now).run();
    } catch {
      const dupE = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
      return jsonResp({ error: dupE ? 'email_taken' : 'username_taken' }, 409);
    }
    const token = await createSession(db, userId, req, now);
    const user = normalizeUser({ id: userId, username, display_name: displayName, email, role, disabled: 0, created_at: now }, env);
    const quota = { usedBytes: 0, maxBytes: MAX_USER_TOTAL_BYTES, maxSaveBytes: MAX_SAVE_BYTES };
    return jsonResp(
      { user, quota },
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
    const row = await db.prepare('SELECT id, username, display_name, email, role, disabled, password_hash, created_at FROM users WHERE username = ?')
      .bind(username).first();
    if (!row || !(await verifyPassword(password, row.password_hash))) {
      return jsonResp({ error: 'invalid_credentials' }, 401);
    }
    if (row.disabled) return jsonResp({ error: 'account_disabled' }, 403);
    const token = await createSession(db, row.id, req, now);
    const quota = await getUserQuota(db, row.id);
    return jsonResp(
      { user: normalizeUser(row, env), quota },
      200,
      { 'Set-Cookie': sessionCookieHeader(token, isHttps) }
    );
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const sess = await readSession(req, db, env, now);
    if (sess) {
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(sess.tokenHash).run();
    }
    return jsonResp({ ok: true }, 200, { 'Set-Cookie': sessionCookieHeader('', isHttps, 0) });
  }

  if (path === '/api/auth/password' && method === 'POST') {
    const sess = await readSession(req, db, env, now);
    if (!sess) return jsonResp({ error: 'unauthorized' }, 401);
    const rlPw = await checkRateLimit(db, 'pw:' + sess.user.id, 10, now);
    if (!rlPw.ok) return jsonResp({ error: 'rate_limited', retryAfter: rlPw.retryAfter }, 429);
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
    await db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(sess.user.id, sess.tokenHash).run();
    return jsonResp({ ok: true });
  }

  // ---------- Authenticated Routes (Admin & Cloud Saves) ----------
  const sess = await readSession(req, db, env, now);
  if (!sess) return jsonResp({ error: 'unauthorized' }, 401);
  const uid = sess.user.id;

  if (path.startsWith('/api/admin/')) {
    return handleAdminApi(req, db, bucket, env, url, sess, now);
  }

  // Only the display name is editable here. It does not change login or saved network names.
  if (path === '/api/auth/profile' && method === 'POST') {
    const rl = await checkRateLimit(db, 'profile:' + uid, 10, now);
    if (!rl.ok) return jsonResp({ error: 'rate_limited', retryAfter: rl.retryAfter }, 429);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const value = body.data?.displayName;
    const displayName = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
    if (!displayName || displayName.length > 24) return jsonResp({ error: 'invalid_display_name' }, 400);
    await db.prepare('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?')
      .bind(displayName, now, uid).run();
    return jsonResp({ user: { ...sess.user, displayName } });
  }

  const ranked = url.searchParams.get('ranked') === '1';
  if (path === '/api/mp/ranked-start' && method === 'POST') {
    const rl = await checkRateLimit(db, 'ranked:' + uid, 12, now);
    if (!rl.ok) return jsonResp({error:'rate_limited',retryAfter:rl.retryAfter},429);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({error:body.err},400);
    const r = await callFedInternal(env, '/internal/ranked-start?userId='+encodeURIComponent(uid),
      {method,body:body.data,ranked:true,origin:url.origin});
    return r ? jsonResp(r.data, r.status) : jsonResp({error:'mp_not_configured'},503);
  }
  if (path === '/api/mp/league' && (method === 'GET' || method === 'POST')) {
    let data = null;
    if (method === 'POST') {
      const rl = await checkRateLimit(db, 'league:' + uid, 12, now);
      if (!rl.ok) return jsonResp({error:'rate_limited',retryAfter:rl.retryAfter}, 429);
      const body = await readJsonBody(req);
      if (body.err) return jsonResp({error:body.err}, 400);
      data = body.data;
    }
    const params = new URLSearchParams({userId:uid,prev:url.searchParams.get('prev') === '1' ? '1' : '0'});
    const r = await callFedInternal(env, '/internal/league?' + params, {method,body:data,origin:url.origin,ranked});
    return r ? jsonResp(r.data, r.status) : jsonResp({error:'mp_not_configured'}, 503);
  }

  // User's own bound multiplayer networks (quota view & self-unbind)
  if (path === '/api/mp/my-networks' && method === 'GET') {
    const r = await callFedInternal(env, '/internal/user-networks?userId=' + encodeURIComponent(uid), { origin: url.origin, ranked });
    if (!r) return jsonResp({ configured: false, networks: [], activeCount: 0, maxNetsPerUser: MAX_NETS_PER_USER });
    return jsonResp({ configured: true, ...r.data }, r.status);
  }

  if (path === '/api/mp/unbind' && method === 'POST') {
    const rl = await checkRateLimit(db, 'mpub:' + uid, 20, now);
    if (!rl.ok) return jsonResp({ error: 'rate_limited', retryAfter: rl.retryAfter }, 429);
    const body = await readJsonBody(req);
    if (body.err) return jsonResp({ error: body.err }, 400);
    const r = await callFedInternal(env, '/internal/user-unbind', {
      method: 'POST',
      ranked,body: { userId: uid, pubKey: body.data.pubKey },
      origin: url.origin,
    });
    if (!r) return jsonResp({ error: 'mp_not_configured' }, 503);
    return jsonResp(r.data, r.status);
  }

  // List all cloud slots for this user
  if (path === '/api/saves' && method === 'GET') {
    const { results } = await db.prepare(
      'SELECT c.*, (SELECT COUNT(*) FROM cloud_snapshots s WHERE s.user_id = c.user_id AND s.slot_id = c.slot_id) AS snap_count ' +
      'FROM cloud_slots c WHERE c.user_id = ? ORDER BY c.updated_at DESC'
    ).bind(uid).all();
    const quota = await getUserQuota(db, uid);
    return jsonResp({ slots: (results || []).map(normalizeSlot), quota });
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
      const rlPut = await checkRateLimit(db, 'put:' + uid, 60, now);
      if (!rlPut.ok) return jsonResp({ error: 'rate_limited', retryAfter: rlPut.retryAfter }, 429);

      const metaHeader = req.headers.get('x-sot-meta');
      if (!metaHeader || metaHeader.length > 4096) return jsonResp({ error: 'missing_meta' }, 400);
      const metaBytes = fromB64Url(metaHeader);
      if (!metaBytes) return jsonResp({ error: 'invalid_meta' }, 400);
      let rawMeta;
      try { rawMeta = JSON.parse(TD.decode(metaBytes)); } catch { return jsonResp({ error: 'invalid_meta' }, 400); }
      const meta = cleanMeta(rawMeta);

      const cl = Number(req.headers.get('content-length') || 0);
      if (cl > MAX_SAVE_BYTES) return jsonResp({ error: 'save_too_large', maxSaveBytes: MAX_SAVE_BYTES }, 413);
      const payload = new Uint8Array(await req.arrayBuffer());
      if (payload.byteLength < 20) return jsonResp({ error: 'empty_save' }, 400);
      if (payload.byteLength > MAX_SAVE_BYTES) return jsonResp({ error: 'save_too_large', maxSaveBytes: MAX_SAVE_BYTES }, 413);
      if (payload[0] !== 0x1f || payload[1] !== 0x8b) return jsonResp({ error: 'expected_gzip' }, 400);

      const sha = meta.contentSha256 || (await sha256Hex(payload));

      const existing = await db.prepare('SELECT * FROM cloud_slots WHERE user_id = ? AND slot_id = ?')
        .bind(uid, slotId).first();

      if (!existing) {
        // A device that still has an earlier revision may not recreate a deleted cloud save.
        if (meta.expectedRev > 0) return jsonResp({ error: 'slot_deleted' }, 409);
        const cntRow = await db.prepare('SELECT COUNT(*) AS c FROM cloud_slots WHERE user_id = ?').bind(uid).first();
        if (cntRow && Number(cntRow.c) >= MAX_SLOTS_PER_USER) {
          return jsonResp({ error: 'slot_limit_reached', max: MAX_SLOTS_PER_USER }, 400);
        }
      } else {
        if (!meta.force && existing.sha256 === sha && (meta.expectedRev === null || meta.expectedRev === Number(existing.rev))) {
          const snapRow = await db.prepare('SELECT COUNT(*) AS c FROM cloud_snapshots WHERE user_id = ? AND slot_id = ?')
            .bind(uid, slotId).first();
          const quota = await getUserQuota(db, uid);
          return jsonResp({
            slot: normalizeSlot({ ...existing, snap_count: snapRow ? snapRow.c : 1 }),
            unchanged: true,
            quota,
          });
        }
        if (!meta.force && meta.expectedRev !== Number(existing.rev)) {
          return jsonResp({ error: 'conflict', cloud: normalizeSlot(existing) }, 409);
        }
      }

      // Enforce 64 MB total per-user quota (accounting for oldest snapshot(s) that will be pruned on this write)
      const qBefore = await getUserQuota(db, uid);
      const { results: willPrune } = await db.prepare(
        'SELECT size_bytes FROM cloud_snapshots WHERE user_id = ? AND slot_id = ? ORDER BY rev DESC LIMIT -1 OFFSET ?'
      ).bind(uid, slotId, MAX_SNAPSHOTS_PER_SLOT - 1).all();
      const reclaimBytes = (willPrune || []).reduce((a, r) => a + Number(r.size_bytes || 0), 0);
      if (qBefore.usedBytes - reclaimBytes + payload.byteLength > MAX_USER_TOTAL_BYTES) {
        return jsonResp({
          error: 'quota_exceeded',
          usedBytes: qBefore.usedBytes,
          maxBytes: MAX_USER_TOTAL_BYTES,
        }, 413);
      }

      // Until migration 0003 reaches a database, retain the old write path. Keep the hints and
      // revision in the same conditional write so a racing client cannot label someone else's save.
      const hints = cloudEntry(rawMeta);
      const entryColumn = existing ? Object.hasOwn(existing, 'entry_json') :
        hints && (await db.prepare('PRAGMA table_info(cloud_slots)').all()).results.some(x => x.name === 'entry_json');
      const entryArgs = entryColumn ? [hints ? JSON.stringify(hints) : null] : [];
      const nextRev = existing ? Number(existing.rev) + 1 : 1;
      // Concurrent writes may propose the same revision. Each candidate needs its own
      // object so a losing conditional update never replaces or deletes the winner's bytes.
      const r2Key = `saves/${uid}/${slotId}/rev-${nextRev}-${crypto.randomUUID()}.json.gz`;

      await bucket.put(r2Key, payload, {
        httpMetadata: { contentType: 'application/gzip' },
        customMetadata: { userId: uid, slotId, rev: String(nextRev), sha256: sha },
      });

      if (!existing) {
        try {
          await db.prepare(
            'INSERT INTO cloud_slots (user_id, slot_id, name, asn, mode, preset, scn, tier, day, cash, game_version, branch_version, rev, sha256, size_bytes, r2_key, updated_at' +
            (entryColumn ? ', entry_json' : '') + ') VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?' +
            (entryColumn ? ', ?' : '') + ')'
          ).bind(
            uid, slotId, meta.name, meta.asn, meta.mode, meta.preset, meta.scn, meta.tier,
            meta.day, meta.cash, meta.gameVersion, meta.branchVersion, nextRev, sha, payload.byteLength, r2Key, now, ...entryArgs
          ).run();
        } catch {
          await bucket.delete(r2Key);
          const race = await db.prepare('SELECT * FROM cloud_slots WHERE user_id = ? AND slot_id = ?').bind(uid, slotId).first();
          return jsonResp({ error: 'conflict', cloud: race ? normalizeSlot(race) : null }, 409);
        }
      } else {
        const res = await db.prepare(
          'UPDATE cloud_slots SET name = ?, asn = ?, mode = ?, preset = ?, scn = ?, tier = ?, day = ?, cash = ?, ' +
          'game_version = ?, branch_version = ?, rev = ?, sha256 = ?, size_bytes = ?, r2_key = ?, updated_at = ?' +
          (entryColumn ? ', entry_json = ?' : '') +
          ' WHERE user_id = ? AND slot_id = ? AND rev = ?'
        ).bind(
          meta.name, meta.asn, meta.mode, meta.preset, meta.scn, meta.tier, meta.day, meta.cash,
          meta.gameVersion, meta.branchVersion, nextRev, sha, payload.byteLength, r2Key, now, ...entryArgs,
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
      const quota = await getUserQuota(db, uid);
      return jsonResp({
        slot: normalizeSlot({ ...updated, snap_count: snapRow ? snapRow.c : 1 }),
        unchanged: false,
        quota,
      });
    }

    if (method === 'DELETE') {
      const rlDel = await checkRateLimit(db, 'del:' + uid, 30, now);
      if (!rlDel.ok) return jsonResp({ error: 'rate_limited', retryAfter: rlDel.retryAfter }, 429);
      await deleteSlotForUser(db, bucket, uid, slotId);
      const quota = await getUserQuota(db, uid);
      return jsonResp({ ok: true, quota });
    }
  }

  return jsonResp({ error: 'not_found' }, 404);
}

const ADMIN_CSP = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

async function handleFedUpgrade(request, env, url) {
  if (request.method.toUpperCase() !== 'GET') return new Response('Method Not Allowed', { status: 405 });
  if ((request.headers.get('upgrade') || '').toLowerCase() !== 'websocket') {
    return jsonResp({ error: 'upgrade_required' }, 426);
  }
  if (!offersFedProtocol(request)) {
    return jsonResp({ error: 'subprotocol_required', expected: FED_SUBPROTOCOL }, 400);
  }
  if (!checkSameOrigin(request, url)) {
    return jsonResp({ error: 'forbidden_origin' }, 403);
  }
  const ranked = url.pathname === '/fed/ranked';
  const stub = getFedStub(env,ranked);
  if (!stub || !env || !env.DB) {
    return jsonResp({ error: 'mp_not_configured' }, 503);
  }
  const sess = await readSession(request, env.DB, env, Date.now());
  if (!sess) {
    return jsonResp({ error: 'unauthorized' }, 401);
  }
  // Rebuild headers cleanly so clients can never spoof internal X-Sot-* identity headers
  const headers = new Headers();
  for (const h of ['upgrade', 'connection', 'sec-websocket-key', 'sec-websocket-version', 'sec-websocket-protocol', 'sec-websocket-extensions']) {
    const v = request.headers.get(h);
    if (v) headers.set(h, v);
  }
  headers.set('x-sot-realm',ranked?'ranked':'main');
  headers.set('x-sot-user-id', sess.user.id);
  headers.set('x-sot-username', sess.user.username);
  headers.set('x-sot-display-name', encodeURIComponent(sess.user.displayName || sess.user.username));
  headers.set('x-sot-is-admin', sess.user.isAdmin ? '1' : '0');
  const cc = request.cf && typeof request.cf.country === 'string' ? request.cf.country : '';
  if (cc) headers.set('x-sot-cc', cc);
  return stub.fetch(new Request(request.url, { method: 'GET', headers }));
}

export async function handleRequest(request, env) {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();

  if (url.pathname === '/fed' || url.pathname === '/fed/ranked') {
    try {
      return await handleFedUpgrade(request, env, url);
    } catch (err) {
      console.error('[sot-worker] fed upgrade error', err);
      return jsonResp({ error: 'internal_error' }, 500);
    }
  }

  if (url.pathname === '/admin' || url.pathname === '/admin/') {
    if (method !== 'GET' && method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });
    return new Response(ADMIN_HTML, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'same-origin',
        'Content-Security-Policy': ADMIN_CSP,
      },
    });
  }

  if (url.pathname === '/admin/app.js') {
    if (method !== 'GET' && method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });
    return new Response(ADMIN_JS, {
      status: 200,
      headers: {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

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
  async scheduled(_controller, env) {
    if (env && env.DB) {
      try { await cleanupExpired(env.DB, Date.now()); } catch (err) { console.error('[sot-worker] scheduled cleanup error', err); }
    }
    if (env && env.FED_RELAY) {
      try { await bothRelays(env, '/internal/admin/cleanup', { method: 'POST' }); } catch (err) { console.error('[sot-worker] scheduled mp cleanup error', err); }
    }
  },
};
