import {fxHandle,fxHeartbeat} from './fed-economy.js';
// Series of Tubes — Cloudflare Durable Object Multiplayer Relay (Phase 2 + Phase 3)
// Implements the standalone single-server subset of `tubes-fed.1` using a single SQLite-backed
// Durable Object (`idFromName('main')`) with WebSocket Hibernation:
// - Zero external VPS required; fits comfortably inside Cloudflare Workers Free Plan limits.
// - Live `state` frames are kept strictly in DO memory (0 SQLite writes) with a 15-minute TTL.
// - Account-linked identity binding: every client connection is authenticated by worker/index.js
//   via same-origin HttpOnly session cookie; each account owns up to MAX_NETS_PER_USER (5) active
//   network identities, preventing alt spam and cross-account pubKey hijacking.
// - Full cryptographic verification (Ed25519 signatures, canonical JSON, receipts, proofs, bound
//   auth, and spot-checkable `rank` / `rankwhy` answers matching 84-fed-rules.js byte-for-byte).

import {initWorld, recordSeason, pruneWorld, retireOperator, restoreOperator, worldPopulation, worldSummary, worldStandings, enterWorld} from './world.js';

export const MAX_NETS_PER_USER = 5;
export const FED_SUBPROTOCOL = 'tubes-fed.1';

const FED_VERS = [1];
const FED_EPOCH = 1735689600;
const FED_SKEW = 600;
const FED_SLOT = 300;
const FED_WIN = 288;
const FED_CARRY = 604800;
const FED_DAY = 86400;
const FED_FRAME = 65536;
const FED_STATE_LIFE = 900;
const FED_NEWCOMER = 30;
const FED_CUST_MAX = 128;
const FED_UP_MAX = 16;
const FED_IX_NETS = 48;
const FED_MAX_ITEMS = 256;
const FED_MAX_SUBS = 16;
const FED_MAX_OFFERS_PER_KEY = 512;
const FED_MAX_OFFERS_PER_PAIR = 64;
const FED_MAX_REPORTS_PER_DAY = 20;
const FED_MAX_CLIENTS = 500;
const FED_IMPL = { name: 'tubes-cf-do', version: '1.0.0' };
const FED_FEATS = ['bind', 'state', 'ix2', 'cloud'];
const FED_FLOOR = { pops: 10, pies: 100, traffic: 1000, total: 1000, cone: 10 };
const FED_BOARDS = ['pops', 'pies', 'traffic', 'total', 'cone'];
const FED_MEASURES = ['total', 'growth', 'now'];
const FED_DIVISIONS = ['all', 'human', 'ai'];
const FED_REASONS = ['cheating', 'offensive_name', 'spam', 'abuse', 'legal'];
const FED_NAME_RE = /^[A-Za-z0-9_]{1,32}$/;
const FED_B64A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const FED_PKCS8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);
const FED_WEAK = [
  '00'.repeat(32),
  '01' + '00'.repeat(31),
  '26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc05',
  'c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac037a',
];
const FED_KIND = {
  announce: [16384, 0],
  stats: [40960, 777600],
  offer: [4096, 2592000],
  accept: [1024, 2592000],
  decline: [1024, 2592000],
  genesis: [2048, 0],
  operators: [8192, 0, 1],
  server: [16384, 0, 1],
  hide: [32768, 0],
  shun: [1024, 7776000],
  unshun: [1024, 7776000],
  leave: [512, 0],
  report: [1024, 2592000],
  state: [40960, 900],
};
const FED_CLIENT_PUT_KINDS = new Set(['announce', 'stats', 'offer', 'accept', 'decline', 'leave', 'report']);
const FED_SUB_ALLOWED_KINDS = new Set(['announce', 'stats', 'offer', 'accept', 'decline', 'leave', 'hide']);
const FED_PROTO_NAMES = ['__proto__', 'constructor', 'prototype'];
const FED_LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
const FED_BIDI_RE = /[\u202a-\u202e\u2066-\u2069]/;
const TE = new TextEncoder();

/* ---------- Core helpers (matching 81-fed-core.js & 82-fed-records.js) ---------- */

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const fedDiv = (a, b) => { const r = ((a % b) + b) % b; return (a - r) / b; };
const fedSlot = (x) => x - (((x % FED_SLOT) + FED_SLOT) % FED_SLOT);
const byStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function fedB64(u) {
  const A = FED_B64A;
  let s = '';
  let i = 0;
  for (; i + 2 < u.length; i += 3) {
    const n = (u[i] << 16) | (u[i + 1] << 8) | u[i + 2];
    s += A[(n >> 18) & 63] + A[(n >> 12) & 63] + A[(n >> 6) & 63] + A[n & 63];
  }
  if (u.length - i === 1) {
    const n = u[i] << 16;
    s += A[(n >> 18) & 63] + A[(n >> 12) & 63];
  } else if (u.length - i === 2) {
    const n = (u[i] << 16) | (u[i + 1] << 8);
    s += A[(n >> 18) & 63] + A[(n >> 12) & 63] + A[(n >> 6) & 63];
  }
  return s;
}

function fedUnb64(s) {
  if (typeof s !== 'string' || s.length % 4 === 1 || !/^[A-Za-z0-9_-]*$/.test(s)) return null;
  const out = new Uint8Array((s.length * 3) >> 2);
  let acc = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < s.length; i++) {
    acc = ((acc << 6) | FED_B64A.indexOf(s[i])) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 255;
    }
  }
  return fedB64(out) === s ? out : null;
}

function fedBin(s, n) {
  const u = typeof s === 'string' && s.length === Math.ceil((n * 4) / 3) ? fedUnb64(s) : null;
  return u && u.length === n ? u : null;
}

function fedWeakKey(u) {
  const y = Array.from(u, (b, i) => (i === 31 ? b & 127 : b).toString(16).padStart(2, '0')).join('');
  return FED_WEAK.includes(y) || /^(e[c-f]|f[0-9a-f])(ff){30}7f$/.test(y);
}

function fedSize(s) {
  let n = s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0x80) {
      n++;
      if (c >= 0x800) {
        if (c >= 0xd800 && c < 0xdc00) i++;
        else n++;
      }
    }
  }
  return n;
}

function fedStrOk(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 32) return false;
    if (c >= 0xd800 && c < 0xe000) {
      if (c >= 0xdc00) return false;
      const d = s.charCodeAt(i + 1);
      if (!(d >= 0xdc00 && d < 0xe000)) return false;
      i++;
    }
  }
  return true;
}

function fedValues(v, d = 1) {
  if (v === null) return 'bad_value';
  const t = typeof v;
  if (t === 'string') return fedStrOk(v) ? null : 'bad_string';
  if (t === 'number') return Number.isSafeInteger(v) && !Object.is(v, -0) ? null : 'bad_number';
  if (t === 'boolean') return null;
  if (t !== 'object') return 'bad_value';
  if (d > 8) return 'too_deep';
  if (Array.isArray(v)) {
    for (const x of v) {
      const e = fedValues(x, d + 1);
      if (e) return e;
    }
    return null;
  }
  for (const k of Object.keys(v)) {
    if (FED_LONE.test(k)) return 'bad_string';
    if (!FED_NAME_RE.test(k) || FED_PROTO_NAMES.includes(k)) return 'bad_name';
    const e = fedValues(v[k], d + 1);
    if (e) return e;
  }
  return null;
}

function fedCanon(v) {
  const t = typeof v;
  if (t === 'string') return '"' + v.replace(/[\\"]/g, (c) => '\\' + c) + '"';
  if (t === 'number' || t === 'boolean') return String(v);
  if (Array.isArray(v)) return '[' + v.map(fedCanon).join(',') + ']';
  return '{' + Object.keys(v).sort().map((k) => fedCanon(k) + ':' + fedCanon(v[k])).join(',') + '}';
}

function fedUnsigned(r) {
  const o = {};
  for (const k of Object.keys(r)) if (k !== 'sig' && k !== 'sigs') o[k] = r[k];
  return o;
}

async function fedSha(bytes) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

async function fedId(r) {
  const multi = !!(FED_KIND[r.kind] && FED_KIND[r.kind][2]);
  return fedB64(await fedSha(TE.encode(fedCanon(multi ? fedUnsigned(r) : r))));
}

async function fedAsn(pub) {
  const raw = fedBin(pub, 32);
  if (!raw) return 0;
  const h = await fedSha(raw);
  return 4200000000 + (((((h[0] << 24) >>> 0) + (h[1] << 16) + (h[2] << 8) + h[3]) % 94967295));
}

function fedRandomBytes(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return a;
}

const VERIFY_KEY_CACHE = new Map();
const SIGN_KEY_CACHE = new Map();

async function fedNewKey() {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { pub: fedB64(pub), priv: fedB64(der.slice(der.length - 32)) };
}

async function fedImportSigner(seed) {
  let cached = SIGN_KEY_CACHE.get(seed);
  if (cached) return cached;
  const raw = fedBin(seed, 32);
  if (!raw) throw new Error('invalid_seed');
  const der = new Uint8Array(48);
  der.set(FED_PKCS8, 0);
  der.set(raw, 16);
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'Ed25519' }, true, ['sign']);
  const jwk = await crypto.subtle.exportKey('jwk', key);
  cached = { key, pub: jwk.x };
  if (SIGN_KEY_CACHE.size > 16) SIGN_KEY_CACHE.clear();
  SIGN_KEY_CACHE.set(seed, cached);
  return cached;
}

async function fedSignText(seed, text) {
  const signer = await fedImportSigner(seed);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, signer.key, TE.encode(text)));
  return fedB64(sig);
}

async function fedSignRec(seed, kind, body, t) {
  const signer = await fedImportSigner(seed);
  const rec = { v: 1, kind, key: signer.pub, t, body };
  rec.sig = await fedSignText(seed, fedCanon(rec));
  return rec;
}

async function fedSignMultiRec(seed, kind, body, t) {
  const signer = await fedImportSigner(seed);
  const rec = { v: 1, kind, key: signer.pub, t, body };
  const sig = await fedSignText(seed, fedCanon(rec));
  rec.sigs = [{ key: signer.pub, sig }];
  return rec;
}

async function fedVerify(pub, sig, bytes) {
  const sb = fedBin(sig, 64);
  const pb = fedBin(pub, 32);
  if (!sb || !pb || fedWeakKey(pb)) return false;
  try {
    let k = VERIFY_KEY_CACHE.get(pub);
    if (!k) {
      k = await crypto.subtle.importKey('raw', pb, { name: 'Ed25519' }, false, ['verify']);
      if (VERIFY_KEY_CACHE.size > 512) VERIFY_KEY_CACHE.clear();
      VERIFY_KEY_CACHE.set(pub, k);
    }
    return await crypto.subtle.verify({ name: 'Ed25519' }, k, sb, bytes);
  } catch {
    return false;
  }
}

/* ---------- Schema validators (matching 82-fed-records.js) ---------- */

const FdBF = 'bad_field';
const FdMF = 'missing_field';
const fedLen = (s) => { let n = 0; for (const _ of s) n++; return n; };
const FdK = (v) => { const u = fedBin(v, 32); return u && !fedWeakKey(u) ? null : 'bad_key'; };
const FdBox = (v) => (fedBin(v, 32) ? null : 'bad_key');
const FdSig = (v) => (fedBin(v, 64) ? null : 'bad_sig');
const FdId = (v) => (fedBin(v, 32) ? null : FdBF);
const FdText = (lo, hi) => (v) => {
  if (typeof v !== 'string' || FED_BIDI_RE.test(v)) return FdBF;
  const n = fedLen(v);
  return n >= lo && n <= hi ? null : FdBF;
};
const FdName = (v) => FdText(1, 40)(v) || (/[^ ]/.test(v) ? null : FdBF);
const FdCity = (v) => (typeof v === 'string' && /^[a-z0-9]{2,8}$/.test(v) ? null : FdBF);
const FdCC = (v) => (typeof v === 'string' && /^[A-Z]{2}$/.test(v) ? null : FdBF);
const FdInt = (lo, hi) => (v) => (Number.isSafeInteger(v) && v >= lo && v <= hi ? null : FdBF);
const FdMbps = FdInt(0, 1e9);
const FdTraffic = FdInt(0, 1e12);
const FdMoney = FdInt(0, 1e12);
const FdDays = FdInt(1, 3650);
const FdBool = (v) => (typeof v === 'boolean' ? null : FdBF);
const FdOne = (...a) => (v) => (a.includes(v) ? null : FdBF);

function fedLocal4(h) {
  const p = h.split('.');
  if (p.length !== 4 || !p.every((x) => /^(0|[1-9][0-9]{0,2})$/.test(x) && +x <= 255)) return false;
  const [a, b] = p.map(Number);
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

function fedLocal6(h) {
  const hv = h.split('::');
  if (hv.length > 2) return false;
  const pt = (s) => (s === '' ? [] : s.split(':'));
  const hd = pt(hv[0]);
  const tl = hv.length === 2 ? pt(hv[1]) : [];
  if (![...hd, ...tl].every((g) => /^[0-9a-f]{1,4}$/.test(g))) return false;
  const fill = 8 - hd.length - tl.length;
  if (hv.length === 2 ? fill < 1 : fill !== 0) return false;
  const g = [...hd, ...Array(hv.length === 2 ? fill : 0).fill('0'), ...tl].map((x) => parseInt(x, 16));
  let at = -1;
  let len = 0;
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > len && j - i >= 2) { at = i; len = j - i; }
    if (j > i) i = j - 1;
  }
  const x = g.map((n) => n.toString(16));
  const t = at < 0 ? x.join(':') : x.slice(0, at).join(':') + '::' + x.slice(at + len).join(':');
  return t === h && ((g[0] & 0xfe00) === 0xfc00 || h === '::1');
}

function FdUrl(v) {
  if (typeof v !== 'string' || v.length > 200) return FdBF;
  const m = /^wss:\/\/([a-z0-9.-]+|\[[0-9a-f:]+\])(?::([1-9][0-9]{0,4}))?(\/[A-Za-z0-9._~\/-]*)?$/.exec(v);
  if (!m || (m[2] && +m[2] > 65535)) return FdBF;
  const h = m[1];
  if (h[0] === '[') return fedLocal6(h.slice(1, -1)) ? null : FdBF;
  if (/^[0-9.]+$/.test(h)) return fedLocal4(h) ? null : FdBF;
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h) ? null : FdBF;
}

const FdList = (T, o) => (v, c) => {
  if (!Array.isArray(v)) return FdBF;
  if (v.length > o.max) return 'too_many';
  if (v.length < (o.min || 0)) return FdBF;
  for (const x of v) { const e = T(x, c); if (e) return e; }
  if (o.set || o.asc) {
    const by = o.by || ((x) => x);
    const seen = new Set();
    let prev;
    for (const x of v) {
      const k = by(x);
      if (o.set && seen.has(k)) return 'duplicate';
      seen.add(k);
      if (o.asc && prev !== undefined && !(k > prev)) return FdBF;
      prev = k;
    }
  }
  return null;
};

const FdKeys = (max, o = {}) => FdList(FdK, { max, set: 1, ...o });

const FdObj = (fields, post) => (v, c = {}) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return FdBF;
  for (const k of Object.keys(v)) if (!fields.some((f) => f[0] === k)) return 'unknown_field';
  const cc = { ...c, o: v };
  for (const [k, T, opt] of fields) {
    if (!own(v, k)) { if (!opt) return FdMF; continue; }
    const e = T(v[k], cc);
    if (e) return e;
  }
  return post ? post(v, c) : null;
};

const FdPorts = FdList(FdObj([['mbps', FdMbps], ['monthly', FdMoney]]), { max: 8, min: 1, asc: 1, by: (x) => x.mbps });
const FdAt = FdList(FdCity, { max: 16, min: 1, set: 1 });
const FED_DEALS = ['peering', 'transit', 'pni', 'swap', 'consortium', 'port', 'wave', 'cofound', 'edge', 'onramp'];
const FED_AUTO = FdOne('auto', 'review', 'decline');
const FdLeg = FdObj([['a', FdCity], ['b', FdCity], ['mbps', FdMbps]]);
const FdAB = (v) => (v.a < v.b ? null : FdBF);
const FdRoute = FdObj([['a', FdCity], ['b', FdCity]], FdAB);
const FdWaveG = FdOne(100, 400, 800, 1600);
const FdWave = FdObj([
  ['routes', FdList(FdRoute, { max: 32, min: 1, set: 1, by: (x) => x.a + '|' + x.b })],
  ['sizes', FdList(FdObj([['gbps', FdWaveG], ['monthly', FdMoney]]), { max: 4, min: 1, asc: 1, by: (x) => x.gbps })],
  ['term', FdDays],
]);
const FdIxMember = FdObj([['at', FdCity], ['nets', FdList(FdCity, { max: FED_IX_NETS, set: 1 })], ['players', FdInt(0, 64)]]);
const FdIx = FdObj(
  [['ports', FdPorts], ['join', FdOne('anyone', 'selective', 'approval')], ['at', FdAt], ['members', FdList(FdIxMember, { max: 16, min: 1, set: 1, by: (x) => x.at }), 1]],
  (x) => (!own(x, 'members') || x.members.every((m) => x.at.includes(m.at)) ? null : FdBF)
);
const FdFounded = ['founded', FdInt(0, 1e7), 1];
const FED_TERMS = {
  peering: FdObj([['at', FdAt], ['via', FdOne('ix', 'pni')]]),
  transit: FdObj([['mbps', FdMbps], ['perGbps', FdMoney], ['term', FdDays], ['at', FdAt], FdFounded]),
  pni: FdObj([['at', FdCity], ['mbps', FdMbps], ['setup', FdMoney], ['monthly', FdMoney], ['term', FdDays], FdFounded]),
  port: FdObj([['at', FdCity], ['mbps', FdMbps], ['monthly', FdMoney], ['term', FdDays], FdFounded]),
  swap: FdObj([['give', FdLeg], ['take', FdLeg], ['term', FdDays]]),
  wave: FdObj([['a', FdCity], ['b', FdCity], ['gbps', FdWaveG], ['monthly', FdMoney], ['term', FdDays], FdFounded], FdAB),
  consortium: FdObj([['name', FdName], ['a', FdCity], ['b', FdCity], ['members', FdInt(2, 16)], ['share', FdMoney], ['pairs', FdInt(1, 16)]]),
  cofound: FdObj([['at', FdCity], ['share', FdInt(100, 500)], ['setup', FdMoney], ['monthly', FdMoney], ['term', FdDays]]),
  edge: FdObj([['at', FdCity], ['nodes', FdInt(1, 16)], ['monthly', FdMoney], ['term', FdDays], FdFounded]),
  onramp: FdObj([['at', FdCity], ['mbps', FdMbps], ['monthly', FdMoney], ['term', FdDays], FdFounded]),
};
const FdEdgeCard = FdObj([['at', FdList(FdCity, { max: 64, min: 1, set: 1 })], ['monthly', FdMoney], ['cap', FdInt(1, 16)], ['term', FdDays]]);
const FdRampCard = FdObj([['at', FdAt], ['ports', FdPorts], ['term', FdDays]]);
const FdBytes = (lo, hi) => (v) => {
  if (typeof v !== 'string' || v.length > Math.ceil((hi * 4) / 3)) return FdBF;
  const u = fedUnb64(v);
  return u && u.length >= lo && u.length <= hi ? null : FdBF;
};
const FdEnc = FdObj([['n', FdBytes(12, 12)], ['c', FdBytes(17, 2048)]]);
const FED_OFFER = FdObj(
  [
    ['to', (v, c) => FdK(v) || (v === c.rec.key ? FdBF : null), 1],
    ['deal', FdOne(...FED_DEALS)],
    ['basis', (v, c) => (c.o.deal === 'consortium' ? FdBF : FdId(v)), 1],
    ['renews', FdId, 1],
    ['terms', (v, c) => FED_TERMS[c.o.deal](v)],
  ],
  (b) => ((!own(b, 'to') && b.deal !== 'consortium') || (!own(b, 'basis') && ['peering', 'transit', 'pni', 'port', 'wave', 'cofound', 'edge', 'onramp'].includes(b.deal)) ? FdMF : null)
);

const FED_BODY = {
  announce: FdObj(
    [
      ['name', FdName],
      ['asn', (v, c) => (v === c.asn ? null : FdBF)],
      ['box', FdBox],
      ['home', FdCC],
      ['day', FdInt(0, 1e7)],
      ['founded', (v, c) => FdInt(0, fedDiv(c.rec.t, FED_DAY))(v)],
      ['pops', FdList(FdCity, { max: 512, set: 1 })],
      ['ix', (v, c) => FdList(FdCity, { max: 512, set: 1 })(v) || (Array.isArray(c.o.pops) && v.every((x) => c.o.pops.includes(x)) ? null : FdBF)],
      ['cust', FdInt(0, 1e7)],
      ['mix', FdObj([['content', FdInt(0, 1000)], ['eyeball', FdInt(0, 1000)], ['enterprise', FdInt(0, 1000)]], (m) => (m.content + m.eyeball + m.enterprise === 1000 ? null : FdBF))],
      ['traffic', FdObj([['in', FdTraffic], ['out', FdTraffic]])],
      ['policy', FdOne('open', 'selective', 'restrictive')],
      ['cond', (v, c) => (c.o.policy !== 'selective' ? FdBF : FdObj([['minMbps', FdMbps], ['maxRatio', FdInt(100, 100000)], ['minShared', FdInt(0, 64)], ['rpki', FdBool], ['tier1', FdBool], ['ai', FdBool]])(v)), 1],
      ['rates', FdObj([
        ['transit', FdObj([['perGbps', FdMoney], ['commit', FdList(FdObj([['mbps', FdMbps], ['off', FdInt(0, 900)]]), { max: 8, asc: 1, by: (x) => x.mbps })], ['term', FdDays]]), 1],
        ['pni', FdObj([['setup', FdMoney], ['ports', FdPorts], ['term', FdDays]]), 1],
        ['ix', FdIx, 1],
        ['wave', FdWave, 1],
        ['edge', FdEdgeCard, 1],
        ['onramp', FdRampCard, 1],
      ])],
      ['auto', FdObj(FED_DEALS.map((d) => [d, FED_AUTO, ['wave', 'cofound', 'edge', 'onramp'].includes(d) ? 1 : 0]))],
    ],
    (b) => (b.policy === 'selective' && !own(b, 'cond') ? FdMF : null)
  ),
  stats: FdObj([
    ['mode', FdOne('normal', 'sandbox', 'open_gates', 'puzzle', 'scenario', 'weekly', 'architect')],
    ['pops', (v) => {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return FdBF;
      const ks = Object.keys(v);
      if (ks.length > 512) return 'too_many';
      for (const k of ks) if (FdCity(k) || FdInt(1, 1000)(v[k])) return FdBF;
      return null;
    }],
    ['pies', FdInt(0, 1e7), 1],
    ['traffic', (v, c) => FdList(FdObj([['key', FdK], ['in', FdTraffic], ['out', FdTraffic]]), { max: 256, set: 1, by: (x) => x.key })(v) || (v.some((x) => x.key === c.rec.key) ? FdBF : null)],
    ['total', FdTraffic, 1],
    ['cust', (v, c) => FdKeys(FED_CUST_MAX)(v) || (v.includes(c.rec.key) ? FdBF : null), 1],
    ['up', (v, c) => FdKeys(FED_UP_MAX)(v) || (v.includes(c.rec.key) ? FdBF : null), 1],
    ['tier1', FdBool],
    ['tier2', FdBool, 1],
    ['ai', FdObj([['model', FdText(1, 64)], ['harness', FdText(1, 64)]]), 1],
    ['shareCountry', FdBool],
  ]),
  offer: (v, c) => (v && typeof v === 'object' && own(v, 'to') ? FdObj([['to', (x, cc) => FdK(x) || (x === cc.rec.key ? FdBF : null)], ['enc', FdEnc]])(v, c) : FED_OFFER(v, c)),
  accept: FdObj([['offer', FdId], ['to', FdK]]),
  decline: FdObj([['offer', FdId], ['to', FdK], ['enc', FdEnc]]),
  leave: FdObj([]),
  report: FdObj([['server', FdId], ['target', (v, c) => FdK(v) || (v === c.rec.key ? FdBF : null)], ['reason', FdOne('cheating', 'offensive_name', 'spam', 'abuse')]]),
};
FED_BODY.state = FED_BODY.stats;

function fedEnv(v, allowedKinds) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return FdBF;
  if (!own(v, 'v')) return FdMF;
  if (v.v !== 1) return 'bad_version';
  if (!own(v, 'kind')) return FdMF;
  if (typeof v.kind !== 'string' || !allowedKinds.has(v.kind)) return 'bad_kind';
  const multi = !!(FED_KIND[v.kind] && FED_KIND[v.kind][2]);
  const need = ['v', 'kind', 'key', 't', 'body', multi ? 'sigs' : 'sig'];
  for (const k of need) if (!own(v, k)) return FdMF;
  for (const k of Object.keys(v)) if (!need.includes(k)) return 'unknown_field';
  if (FdK(v.key)) return 'bad_key';
  if (!Number.isSafeInteger(v.t)) return FdBF;
  if (!v.body || typeof v.body !== 'object' || Array.isArray(v.body)) return FdBF;
  if (!multi) return FdSig(v.sig);
  return 'bad_kind';
}

function fedTimeOk(t, now, age) {
  if (t < FED_EPOCH) return 'too_old';
  if (t > now + FED_SKEW) return 'too_new';
  return age && now - t > age ? 'too_old' : null;
}

async function fedCheckRecord(v, now, allowedKinds) {
  const ve = fedValues(v);
  if (ve) return { ok: false, error: ve };
  const ee = fedEnv(v, allowedKinds);
  if (ee) return { ok: false, error: ee };
  const K = FED_KIND[v.kind];
  const canon = fedCanon(v);
  if (fedSize(canon) > K[0]) return { ok: false, error: 'too_big' };
  const asn = v.kind === 'announce' && Number.isSafeInteger(v.body.asn) ? await fedAsn(v.key) : -1;
  const be = FED_BODY[v.kind](v.body, { rec: v, asn });
  if (be) return { ok: false, error: be };
  const sigOk = await fedVerify(v.key, v.sig, TE.encode(fedCanon(fedUnsigned(v))));
  if (!sigOk) return { ok: false, error: 'bad_sig' };
  const te = fedTimeOk(v.t, now, K[1]);
  if (te) return { ok: false, error: te };
  const id = fedB64(await fedSha(TE.encode(canon)));
  return { ok: true, kind: v.kind, id, rec: v, raw: canon };
}

function fedAuthText(key, node, server, t, nonce, url) {
  return fedCanon(nonce ? { m: 'auth', key, node, nonce, server, t, url } : { m: 'auth', key, node, server, t });
}

async function fedAuthErr(a, node, server, now, nonce, urls) {
  if (FdK(a.key)) return 'bad_key';
  if (FdSig(a.sig) || !Number.isSafeInteger(a.t)) return 'bad_sig';
  const bound = a.url !== undefined;
  if (bound && (!nonce || typeof a.url !== 'string' || !(urls || []).includes(a.url))) return 'bad_sig';
  const text = bound ? fedAuthText(a.key, node, server, a.t, nonce, a.url) : fedAuthText(a.key, node, server, a.t);
  if (!(await fedVerify(a.key, a.sig, TE.encode(text)))) return 'bad_sig';
  return a.t > now + FED_SKEW ? 'too_new' : a.t < now - FED_SKEW ? 'too_old' : null;
}

/* ---------- Exact Ranking Engine (matches 84-fed-rules.js 100%) ---------- */

function fedWindows(now) {
  const c = fedSlot(now);
  return {
    c,
    current: { from: c - FED_WIN * FED_SLOT, to: c - FED_SLOT },
    previous: { from: c - 2 * FED_WIN * FED_SLOT, to: c - (FED_WIN + 1) * FED_SLOT },
  };
}

function fedByKey(recs) {
  const seen = new Set();
  const by = new Map();
  for (const r of recs) {
    if (!r || seen.has(r.id)) continue;
    seen.add(r.id);
    let a = by.get(r.key);
    if (!a) by.set(r.key, (a = []));
    a.push(r);
  }
  for (const [k, a] of by) {
    a.sort((x, y) => x.slot - y.slot || x.t - y.t || byStr(y.id, x.id));
    const w = [];
    for (const r of a) {
      if (w.length && w[w.length - 1].slot === r.slot) w[w.length - 1] = r;
      else w.push(r);
    }
    by.set(k, w);
  }
  return by;
}

const fedHas = (r) => !!r && r.body.mode === 'normal';

function fedEffAt(w, s) {
  if (!w) return null;
  let lo = 0;
  let hi = w.length - 1;
  let i = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (w[m].slot <= s) { i = m; lo = m + 1; } else hi = m - 1;
  }
  const r = i >= 0 ? w[i] : null;
  return r && s - r.slot < FED_CARRY ? r : null;
}

function fedP95(a) {
  if (!a.length) return 0;
  a.sort((x, y) => x - y);
  return a[a.length - 1 - fedDiv(a.length * 5, 100)];
}

function fedGrowth(cur, prev, floor) {
  const d = cur - prev;
  const b = Math.max(prev, floor);
  if (Math.abs(d) <= 9e11) return fedDiv(d * 10000, b);
  const D = BigInt(d);
  const B = BigInt(b);
  let q = (D * 10000n) / B;
  if (D < 0n && (D * 10000n) % B !== 0n) q -= 1n;
  return Number(q);
}

function fedLatest(now, states) {
  const m = new Map();
  for (const s of states) {
    if (!s || now - s.t >= FED_STATE_LIFE) continue;
    const o = m.get(s.key);
    if (!o || s.t > o.t || (s.t === o.t && byStr(s.id, o.id) < 0)) m.set(s.key, s);
  }
  return m;
}

function fedKept(q, key, l, a, day) {
  const F = q.filters || {};
  const ai = l.body.ai;
  const keys = F.keys ? new Set(F.keys) : null;
  return !(
    (q.division === 'ai' && !ai) ||
    (q.division === 'human' && ai) ||
    (F.model != null && (!ai || ai.model !== F.model)) ||
    (F.harness != null && (!ai || ai.harness !== F.harness)) ||
    (F.tier1 != null && l.body.tier1 !== F.tier1) ||
    (F.from != null && l.cc !== F.from) ||
    (F.home != null && (!a || a.home !== F.home)) ||
    (F.policy != null && (!a || a.policy !== F.policy)) ||
    ((F.ageMin != null || F.ageMax != null) && (!a || day - a.founded < (F.ageMin ?? 0) || (F.ageMax != null && day - a.founded > F.ageMax))) ||
    ((F.dayMin != null || F.dayMax != null) && (!a || a.day < (F.dayMin ?? 0) || (F.dayMax != null && a.day > F.dayMax))) ||
    (keys && !keys.has(key))
  );
}

function fedRankOne(q, key, by, ann, L) {
  const W = fedWindows(q.now);
  const from = W.previous.from;
  const last = W.current.to;
  const ex = q.exSet;
  const cs = q.citiesSet;
  const w = by.get(key);
  const pops = (r) => {
    let n = 0;
    for (const c of Object.keys(r.body.pops)) if (!cs || cs.has(c)) n += r.body.pops[c];
    return n;
  };
  const no = { listed: false, kept: false, value: 0, last: null };
  const l = fedEffAt(w, last);
  if (ex.has(key) || !fedHas(l) || (q.board === 'pies' && !own(l.body, 'pies')) || (cs && pops(l) === 0) || (q.measure === 'growth' && !fedHas(fedEffAt(w, from)))) {
    return no;
  }
  const traffic = (r, s) => {
    let i = 0;
    let o = 0;
    for (const e of r.body.traffic) {
      if (ex.has(e.key)) continue;
      const y = fedEffAt(by.get(e.key), s);
      if (cs && !(fedHas(y) && pops(y) > 0)) continue;
      if (!y) { i += e.in; o += e.out; }
      else if (fedHas(y)) {
        const z = y.body.traffic.find((x) => x.key === key);
        if (z) { i += Math.min(e.in, z.out); o += Math.min(e.out, z.in); }
      }
    }
    return [i, o];
  };
  const fd = q.founded || {};
  const both = (r, k) => {
    const z = r.body.traffic.find((x) => x.key === k);
    return !!z && z.in > 0 && z.out > 0;
  };
  const cone = (s, at = (k) => fedEffAt(by.get(k), s)) => {
    const seen = new Set([key]);
    const todo = [key];
    while (todo.length) {
      const z = todo.pop();
      const r = at(z);
      for (const y of r.body.cust || []) {
        if (seen.has(y) || ex.has(y) || !own(fd, y) || fedDiv(s, FED_DAY) - fd[y] < FED_NEWCOMER) continue;
        const ye = at(y);
        if (!fedHas(ye) || !(ye.body.up || []).includes(z) || !both(r, y) || !both(ye, z)) continue;
        seen.add(y);
        todo.push(y);
      }
    }
    return seen.size - 1;
  };
  const c = fedSlot(q.now);
  const run = (k) => {
    const s = L.get(k);
    return s ? { body: s.body } : fedEffAt(by.get(k), c);
  };
  const smp = (() => {
    const s = L.get(key);
    if (!s || s.body.mode !== 'normal') return null;
    const r = { body: s.body };
    if (q.board === 'pops') return [pops(r), 0];
    if (q.board === 'pies') return [r.body.pies || 0, 0];
    if (q.board === 'total') return [r.body.total || 0, 0];
    if (q.board === 'cone') return [cone(c, run), 0];
    let i = 0;
    let o = 0;
    for (const e of r.body.traffic) {
      if (ex.has(e.key)) continue;
      const y = run(e.key);
      if (cs && !(fedHas(y) && pops(y) > 0)) continue;
      if (!y) { i += e.in; o += e.out; }
      else if (fedHas(y)) {
        const z = y.body.traffic.find((x) => x.key === key);
        if (z) { i += Math.min(e.in, z.out); o += Math.min(e.out, z.in); }
      }
    }
    return [i, o];
  })();
  const cps = q.board === 'cone' ? (() => {
    const v = new Set();
    for (const list of by.values()) for (const r of list) { v.add(r.slot); v.add(r.slot + FED_CARRY); }
    for (let d = fedDiv(from, FED_DAY) + 1; d * FED_DAY <= last; d++) v.add(d * FED_DAY);
    return [...v].sort((x, y) => x - y);
  })() : null;
  const total = (a, b, x) => {
    const IN = [];
    const OUT = [];
    let lo = null;
    let j = 0;
    let cj = -1;
    let cv = 0;
    for (let k = a; k < b; k++) {
      const s = from + k * FED_SLOT;
      const r = fedEffAt(w, s);
      if (!fedHas(r)) continue;
      if (q.board === 'traffic') { const [i, o] = traffic(r, s); IN.push(i); OUT.push(o); }
      else if (q.board === 'total') IN.push(r.body.total || 0);
      else if (q.board === 'cone') {
        while (j < cps.length && cps[j] <= s) j++;
        if (j !== cj) { cj = j; cv = cone(s); }
        IN.push(cv);
      } else {
        lo = q.board === 'pies' ? r.body.pies || 0 : pops(r);
      }
    }
    if (x) {
      if (q.board === 'traffic') { IN.push(x[0]); OUT.push(x[1]); }
      else if (q.board === 'total' || q.board === 'cone') IN.push(x[0]);
      else lo = x[0];
    }
    return q.board === 'traffic' ? Math.max(fedP95(IN), fedP95(OUT)) : q.board === 'total' || q.board === 'cone' ? fedP95(IN) : lo || 0;
  };
  let value = total(FED_WIN, 2 * FED_WIN, smp);
  if (q.measure === 'growth') {
    const prev = total(0, FED_WIN, null);
    value = fedGrowth(value, prev, FED_FLOOR[q.board]);
  }
  return { listed: true, kept: fedKept(q, key, l, ann, fedDiv(q.now, FED_DAY)), value, last: l };
}

function fedNowOne(q, key, L, ann, cc) {
  const ex = q.exSet;
  const cs = q.citiesSet;
  const has = (k) => { const s = L.get(k); return s && s.body.mode === 'normal' && !ex.has(k) ? s : null; };
  const pops = (b) => { let n = 0; for (const c of Object.keys(b.pops)) if (!cs || cs.has(c)) n += b.pops[c]; return n; };
  const inR = (s) => !cs || pops(s.body) > 0;
  const l = has(key);
  if (!l || !inR(l) || (q.board === 'pies' && !own(l.body, 'pies'))) return { listed: false, kept: false, value: 0, last: null };
  const b = l.body;
  const day = fedDiv(q.now, FED_DAY);
  let value = 0;
  if (q.board === 'pops') value = pops(b);
  else if (q.board === 'pies') value = b.pies;
  else if (q.board === 'total') value = b.total || 0;
  else if (q.board === 'traffic') {
    let i = 0;
    let o = 0;
    for (const e of b.traffic) {
      const y = has(e.key);
      if (!y || !inR(y)) continue;
      const z = y.body.traffic.find((x) => x.key === key);
      if (z) { i += Math.min(e.in, z.out); o += Math.min(e.out, z.in); }
    }
    value = Math.max(i, o);
  } else if (q.board === 'cone') {
    const fd = q.founded || {};
    const both = (r, k) => { const z = r.body.traffic.find((x) => x.key === k); return !!z && z.in > 0 && z.out > 0; };
    const seen = new Set([key]);
    const todo = [key];
    while (todo.length) {
      const z = todo.pop();
      const r = has(z);
      for (const y of r.body.cust || []) {
        const ye = has(y);
        if (seen.has(y) || !ye || !own(fd, y) || day - fd[y] < FED_NEWCOMER) continue;
        if (!(ye.body.up || []).includes(z) || !both(r, y) || !both(ye, z)) continue;
        seen.add(y);
        todo.push(y);
      }
    }
    value = seen.size - 1;
  }
  return { listed: true, kept: fedKept(q, key, { body: b, cc: cc || null }, ann, day), value, last: { body: b, cc: cc || null } };
}

/* ---------- Frame & query validation ---------- */

const FED_FID = (v) => Number.isSafeInteger(v) && v >= 1 && v <= 2147483647;
const CLIENT_MSG = {
  fx: { id: FED_FID, key: v=>!FdK(v), cmd: v=>v&&typeof v==='object'&&!Array.isArray(v) },
  hello: { vers: Array.isArray, role: (v) => typeof v === 'string' },
  auth: { id: FED_FID, key: (v) => typeof v === 'string', t: Number.isSafeInteger, sig: (v) => typeof v === 'string' },
  challenge: { id: FED_FID, nonce: (v) => !FdId(v) },
  put: { id: FED_FID, rec: (v) => v !== undefined },
  state: { id: (v) => v === undefined || FED_FID(v), rec: (v) => v !== undefined },
  sub: { id: FED_FID, kinds: Array.isArray, since: (v) => typeof v === 'string' },
  unsub: { id: FED_FID },
  fetch: { id: FED_FID, ids: (v) => Array.isArray(v) && v.length <= FED_MAX_ITEMS },
  rank: { id: FED_FID, board: (v) => typeof v === 'string', measure: (v) => typeof v === 'string', division: (v) => typeof v === 'string' },
  rankwhy: { id: FED_FID, board: (v) => typeof v === 'string', measure: (v) => typeof v === 'string', division: (v) => typeof v === 'string', key: (v) => typeof v === 'string' },
  facets: { id: FED_FID },
  nets: { id: FED_FID, keys: (v) => Array.isArray(v) && v.length <= 64 },
  servers: { id: FED_FID },
  ping: { id: FED_FID },
  pong: { id: FED_FID },
  err: { code: (v) => typeof v === 'string' },
};

function parseClientFrame(text, phase) {
  if (typeof text !== 'string') return { error: 'bad_frame', close: true };
  if (fedSize(text) > FED_FRAME) return { error: 'too_big', close: true };
  let f;
  try { f = JSON.parse(text); } catch { return { error: 'bad_json', close: true }; }
  if (!f || typeof f !== 'object' || Array.isArray(f) || typeof f.m !== 'string') return { error: 'bad_frame', close: true };
  if (!own(CLIENT_MSG, f.m)) return { error: 'bad_frame', close: true };
  if (phase === 'new' && f.m !== 'hello') return { error: 'not_ready', close: true };
  if (phase === 'ready' && f.m === 'hello') return { error: 'bad_frame', close: true };
  for (const [k, ok] of Object.entries(CLIENT_MSG[f.m])) {
    if (!ok(f[k])) return { error: 'bad_frame', close: phase === 'new' };
  }
  if (f.m === 'hello') {
    if (f.role !== 'client' && f.role !== 'node') return { error: 'bad_frame', close: true };
    if (!Array.isArray(f.vers) || !f.vers.includes(1)) return { error: 'unsupported', close: true };
  }
  return { f };
}

function parseRankSlice(f) {
  if (!FED_BOARDS.includes(f.board) || !FED_MEASURES.includes(f.measure) || !FED_DIVISIONS.includes(f.division)) {
    return { error: FdBF };
  }
  const n = f.n === undefined ? 50 : f.n;
  if (!Number.isSafeInteger(n) || n < 1 || n > 100) return { error: FdBF };
  const rawF = f.filters === undefined ? {} : f.filters;
  if (!rawF || typeof rawF !== 'object' || Array.isArray(rawF)) return { error: FdBF };
  const filters = {};
  if (rawF.cities !== undefined) {
    if (!Array.isArray(rawF.cities) || rawF.cities.length > 512 || rawF.cities.some((c) => FdCity(c))) return { error: FdBF };
    filters.cities = rawF.cities;
  }
  if (rawF.model !== undefined) {
    if (FdText(1, 64)(rawF.model)) return { error: FdBF };
    filters.model = rawF.model;
  }
  if (rawF.harness !== undefined) {
    if (FdText(1, 64)(rawF.harness)) return { error: FdBF };
    filters.harness = rawF.harness;
  }
  if (rawF.home !== undefined) {
    if (FdCC(rawF.home)) return { error: FdBF };
    filters.home = rawF.home;
  }
  if (rawF.from !== undefined) {
    if (FdCC(rawF.from)) return { error: FdBF };
    filters.from = rawF.from;
  }
  if (rawF.policy !== undefined) {
    if (!['open', 'selective', 'restrictive'].includes(rawF.policy)) return { error: FdBF };
    filters.policy = rawF.policy;
  }
  if (rawF.tier1 !== undefined) {
    if (typeof rawF.tier1 !== 'boolean') return { error: FdBF };
    filters.tier1 = rawF.tier1;
  }
  for (const k of ['ageMin', 'ageMax', 'dayMin', 'dayMax']) {
    if (rawF[k] !== undefined) {
      if (!Number.isSafeInteger(rawF[k]) || rawF[k] < 0 || rawF[k] > 1e7) return { error: FdBF };
      filters[k] = rawF[k];
    }
  }
  if (rawF.keys !== undefined) {
    if (!Array.isArray(rawF.keys) || rawF.keys.length > 256 || rawF.keys.some((k) => FdK(k))) return { error: FdBF };
    filters.keys = rawF.keys;
  }
  return { q: { board: f.board, measure: f.measure, division: f.division, filters }, n };
}

function canonicalWsUrlFromRequest(reqUrl, env) {
  const configured = env && typeof env.FED_PUBLIC_URL === 'string' ? env.FED_PUBLIC_URL.trim() : '';
  if (configured && !FdUrl(configured)) return configured;
  try {
    const u = new URL(reqUrl);
    let host = u.hostname.toLowerCase();
    if (host === 'localhost') host = '127.0.0.1';
    const port = u.port ? ':' + u.port : '';
    const candidate = `wss://${host}${port}/fed`;
    if (!FdUrl(candidate)) return candidate;
  } catch {}
  return 'wss://seriesoftubes.yuanli.moe/fed';
}

function jsonOut(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/* ---------- FedRelayDO Durable Object Class ---------- */

export class FedRelayDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.schemaReady = false;
    this.cfg = null;
    this.initPromise = null;
    // Memory-only state (0 SQLite writes): liveStates, snapshot ring buffer, rate-limit timestamps
    this.liveStates = new Map(); // pubKey -> { id, key, t, body, raw }
    this.snapshots = [];         // [{ at, slot, states: Map }] (last 12 snapshots for exact rankwhy)
    this.lastSeenTouch = new Map(); // pubKey -> unix sec
    this.lastStateAt = new Map();   // pubKey -> unix sec
  }

  nowSec() {
    if (this.env && typeof this.env._nowSec === 'function') return this.env._nowSec();
    return Math.floor(Date.now() / 1000);
  }

  sqlAll(query, ...params) {
    const cur = this.ctx.storage.sql.exec(query, ...params);
    return typeof cur.toArray === 'function' ? cur.toArray() : [];
  }

  sqlFirst(query, ...params) {
    const rows = this.sqlAll(query, ...params);
    return rows.length ? rows[0] : null;
  }

  sqlRun(query, ...params) {
    return this.ctx.storage.sql.exec(query, ...params);
  }

  ensureSchema() {
    if (this.schemaReady) return;
    this.sqlRun('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.sqlRun(
      "CREATE TABLE IF NOT EXISTS identities (" +
      "pub_key TEXT PRIMARY KEY, user_id TEXT NOT NULL, username TEXT NOT NULL, display_name TEXT NOT NULL, " +
      "net_name TEXT NOT NULL DEFAULT '', asn INTEGER NOT NULL DEFAULT 0, " +
      "bound_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1)"
    );
    this.sqlRun('CREATE INDEX IF NOT EXISTS idx_identities_user ON identities(user_id, active)');
    this.sqlRun(
      "CREATE TABLE IF NOT EXISTS records (" +
      "seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, kind TEXT NOT NULL, " +
      "key TEXT NOT NULL, to_key TEXT NOT NULL DEFAULT '', offer_id TEXT NOT NULL DEFAULT '', " +
      "t INTEGER NOT NULL, slot INTEGER NOT NULL, cc TEXT NOT NULL DEFAULT '', " +
      "raw TEXT NOT NULL, rcpt TEXT NOT NULL)"
    );
    this.sqlRun('CREATE INDEX IF NOT EXISTS idx_records_kind_seq ON records(kind, seq)');
    this.sqlRun('CREATE INDEX IF NOT EXISTS idx_records_key_kind ON records(key, kind, t DESC)');
    this.sqlRun('CREATE INDEX IF NOT EXISTS idx_records_stats_slot ON records(kind, slot)');
    this.sqlRun(
      "CREATE TABLE IF NOT EXISTS excluded (" +
      "pub_key TEXT PRIMARY KEY, reason TEXT NOT NULL, by_admin TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL)"
    );
    this.sqlRun('CREATE TABLE IF NOT EXISTS ranked_admission (network TEXT PRIMARY KEY, owner TEXT NOT NULL)');
    if (!this.kvGet('ranked_pending_v1')) {
      // Older rooms kept expiring tickets, including used ones. Preserve only the latest
      // approval for each player, and never turn a released binding into a pending one.
      this.sqlRun('DELETE FROM ranked_admission WHERE rowid NOT IN (SELECT MAX(rowid) FROM ranked_admission GROUP BY owner) ' +
        'OR network IN (SELECT pub_key FROM identities) OR owner IN (SELECT user_id FROM identities WHERE active=1)');
      this.sqlRun('CREATE UNIQUE INDEX IF NOT EXISTS ranked_pending_owner ON ranked_admission(owner)');
      this.kvPut('ranked_pending_v1', true);
    }
    initWorld(this);
    this.schemaReady = true;
  }

  kvGet(k) {
    const row = this.sqlFirst('SELECT v FROM kv WHERE k = ?', k);
    if (!row) return null;
    try { return JSON.parse(row.v); } catch { return null; }
  }

  kvPut(k, val) {
    this.sqlRun(
      'INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
      k,
      JSON.stringify(val)
    );
  }

  get networkLimit() {
    return this.cfg?.ranked ? 1 : MAX_NETS_PER_USER;
  }

  async ensureInit(reqUrl, ranked = false) {
    this.ensureSchema();
    if (this.cfg) return this.cfg;
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const existing = this.kvGet('server_cfg');
      if (existing && existing.serverId && existing.nodeKey && existing.opKey && existing.genesis && existing.server) {
        this.cfg = existing;
        return this.cfg;
      }
      const now = this.nowSec();
      const url = canonicalWsUrlFromRequest(reqUrl || 'https://seriesoftubes.yuanli.moe/fed', this.env) + (ranked ? '/ranked' : '');
      const rawName = (this.env && typeof this.env.FED_SERVER_NAME === 'string' && this.env.FED_SERVER_NAME.trim()) || 'Series of Tubes CN Official';
      const name = ranked ? 'Ranked League' : FdName(rawName) ? 'Series of Tubes CN Official' : rawName;
      const desc = ranked ? 'One fresh standard network per player. Independent standings and seasonal alliances.' : (this.env && typeof this.env.FED_SERVER_DESC === 'string' && this.env.FED_SERVER_DESC.trim()) ||
        'Official Cloudflare Durable Objects relay (site account required, max 5 active networks per account).';
      const opKey = await fedNewKey();
      const nodeKey = await fedNewKey();
      const genesis = await fedSignRec(opKey.priv, 'genesis', { name, node: { key: nodeKey.pub, url } }, now);
      const serverId = await fedId(genesis);
      const server = await fedSignMultiRec(
        opKey.priv,
        'server',
        {
          server: serverId,
          head: serverId,
          name,
          nodes: [{ key: nodeKey.pub, url }],
          operators: [opKey.pub],
          sync: 'standalone',
          noLogs: true,
          langs: ['zh', 'en'],
          desc: desc.slice(0, 280),
        },
        now
      );
      const epoch = fedB64(fedRandomBytes(9));
      const cfg = { ranked, serverId, url, name, desc, opKey, nodeKey, genesis, server, epoch, createdAt: now };
      this.kvPut('server_cfg', cfg);
      this.cfg = cfg;
      return cfg;
    })();
    try {
      return await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  /* ---------- WebSocket Attachment Helpers (Hibernation-safe) ---------- */

  getSess(ws) {
    try {
      const a = typeof ws.deserializeAttachment === 'function' ? ws.deserializeAttachment() : ws.__att;
      return a && typeof a === 'object' ? a : null;
    } catch {
      return null;
    }
  }

  setSess(ws, sess) {
    if (typeof ws.serializeAttachment === 'function') {
      ws.serializeAttachment(sess);
    } else {
      ws.__att = sess;
    }
  }

  sendFrame(ws, obj) {
    try {
      ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  sendErr(ws, id, code, retry = 0, close = false) {
    const m = { m: 'err', code };
    if (id) m.id = id;
    if (retry > 0) m.retry = retry;
    this.sendFrame(ws, m);
    if (close) {
      try { ws.close(1008, code); } catch {}
    }
  }

  getSockets() {
    return typeof this.ctx.getWebSockets === 'function' ? this.ctx.getWebSockets() : [];
  }

  /* ---------- Cursors & Exclusions ---------- */

  cursorOf(seq) {
    return `${this.cfg.epoch}-${Number(seq || 0).toString(36)}`;
  }

  maxSeq() {
    const row = this.sqlFirst('SELECT COALESCE(MAX(seq), 0) AS m FROM records');
    return Number(row ? row.m : 0);
  }

  parseCursor(since) {
    if (typeof since !== 'string' || !since) return 0;
    const i = since.lastIndexOf('-');
    if (i <= 0 || since.slice(0, i) !== this.cfg.epoch) return 0;
    const raw = since.slice(i + 1);
    if (!/^[0-9a-z]+$/.test(raw)) return 0;
    const v = parseInt(raw, 36);
    if (!Number.isSafeInteger(v) || v < 0) return 0;
    return Math.min(v, this.maxSeq());
  }

  getExcludedMap() {
    const rows = this.sqlAll('SELECT pub_key, reason, by_admin, at FROM excluded ORDER BY pub_key ASC');
    const m = new Map();
    for (const r of rows) m.set(r.pub_key, r);
    return m;
  }

  sendExcludedTo(ws, sess, exMap) {
    const keys = [...exMap.keys()].sort(byStr);
    const reasonsSet = new Set();
    for (const k of sess.proved || []) {
      const r = exMap.get(k);
      if (r && FED_REASONS.includes(r.reason)) reasonsSet.add(r.reason);
    }
    const reasons = [...reasonsSet].sort();
    // Chunk cleanly under 64 KB
    const limit = FED_FRAME - 1024;
    let pos = 0;
    let started = false;
    do {
      const page = [];
      let sz = 0;
      while (pos < keys.length) {
        const b = keys[pos].length + 3;
        if (page.length > 0 && sz + b > limit) break;
        page.push(keys[pos++]);
        sz += b;
      }
      const done = pos >= keys.length;
      const frame = { m: 'excluded', keys: page, more: !done };
      if (!started && reasons.length > 0) frame.reasons = reasons;
      started = true;
      this.sendFrame(ws, frame);
    } while (pos < keys.length);
  }

  broadcastExcluded() {
    const exMap = this.getExcludedMap();
    for (const ws of this.getSockets()) {
      const sess = this.getSess(ws);
      if (sess && sess.exSent) {
        this.sendExcludedTo(ws, sess, exMap);
      }
    }
  }

  /* ---------- Record Visibility & Fanout ---------- */

  isOpenConsortiumOffer(offerId, expectedKey) {
    if (!offerId) return false;
    const row = this.sqlFirst('SELECT kind, key, to_key FROM records WHERE id = ?', offerId);
    return !!row && row.kind === 'offer' && row.key === expectedKey && row.to_key === '';
  }

  canSeeRecord(sess, row) {
    if (!row) return false;
    if (row.kind === 'report') return false;
    if (row.kind === 'offer' || row.kind === 'accept' || row.kind === 'decline') {
      if (row.kind === 'offer' && !row.to_key) return true; // open consortium project
      const proved = sess.proved || [];
      if (proved.includes(row.key) || (row.to_key && proved.includes(row.to_key))) return true;
      if (row.kind !== 'offer' && row.offer_id) {
        return this.isOpenConsortiumOffer(row.offer_id, row.to_key);
      }
      return false;
    }
    return true;
  }

  formatItem(row) {
    let rec;
    let rcpt;
    try { rec = JSON.parse(row.raw); } catch { return null; }
    try { rcpt = JSON.parse(row.rcpt); } catch { rcpt = []; }
    return { rec, rcpt };
  }

  sendPagedRecs(ws, reqId, items, extra = {}) {
    const limit = FED_FRAME - 1024;
    let pos = 0;
    do {
      const page = [];
      let sz = 0;
      while (pos < items.length) {
        const it = items[pos];
        const b = fedSize(JSON.stringify(it));
        if (b > limit) { pos++; continue; }
        if (page.length > 0 && (page.length >= FED_MAX_ITEMS || sz + b > limit)) break;
        page.push(it);
        sz += b + 1;
        pos++;
      }
      const done = pos >= items.length;
      const frame = { m: 'recs', id: reqId, items: page, cursor: extra.cursor || '', more: !done };
      if (extra.slot) frame.slot = extra.slot;
      if (extra.at) frame.at = extra.at;
      this.sendFrame(ws, frame);
    } while (pos < items.length);
  }

  fanoutRecord(row) {
    const item = this.formatItem(row);
    if (!item) return;
    const cursor = this.cursorOf(row.seq);
    for (const ws of this.getSockets()) {
      const sess = this.getSess(ws);
      if (!sess || sess.phase !== 'ready' || !sess.subs) continue;
      let targetSubId = 0;
      for (const [sidStr, sub] of Object.entries(sess.subs)) {
        const sid = Number(sidStr);
        if (sub && sub.live && Array.isArray(sub.kinds) && sub.kinds.includes(row.kind)) {
          if (!targetSubId || sid < targetSubId) targetSubId = sid;
        }
      }
      if (!targetSubId) continue;
      if (!this.canSeeRecord(sess, row)) continue;
      this.sendFrame(ws, { m: 'recs', id: targetSubId, items: [item], cursor, more: false });
    }
  }

  /* ---------- Live States & Snapshots (Memory Only) ---------- */

  pruneLiveStates(now) {
    for (const [k, st] of this.liveStates) {
      if (now - st.t >= FED_STATE_LIFE) this.liveStates.delete(k);
    }
  }

  getSnapshot(now, wantAt = 0) {
    this.pruneLiveStates(now);
    if (wantAt) {
      const hit = this.snapshots.find((s) => s.at === wantAt);
      if (hit) return hit;
    }
    const last = this.snapshots.length ? this.snapshots[this.snapshots.length - 1] : null;
    if (last && now - last.at < 10 && fedSlot(now) === last.slot) {
      return last;
    }
    const statesCopy = new Map();
    for (const [k, st] of this.liveStates) {
      if (now - st.t < FED_STATE_LIFE) statesCopy.set(k, st);
    }
    const snap = { at: now, slot: fedSlot(now), states: statesCopy };
    this.snapshots.push(snap);
    if (this.snapshots.length > 12) this.snapshots.shift();
    return snap;
  }

  /* ---------- Ranking / Facets / Nets Queries ---------- */

  loadRankingData(now) {
    const W = fedWindows(now);
    // Keep stats from (previous.from - FED_CARRY) and within stats max age (777600s) so rank and fedWhyRun match 100%
    const minSlot = W.previous.from - FED_CARRY;
    const minT = now - FED_KIND.stats[1];
    const statsRows = this.sqlAll(
      "SELECT id, key, t, slot, cc, raw, rcpt FROM records WHERE kind = 'stats' AND slot >= ? AND t >= ?",
      minSlot, minT
    );
    const statRecs = [];
    const byId = new Map();
    for (const row of statsRows) {
      try {
        const rec = JSON.parse(row.raw);
        const item = { id: row.id, key: row.key, slot: Number(row.slot), t: Number(row.t), body: rec.body, cc: row.cc || null };
        statRecs.push(item);
        byId.set(row.id, row);
      } catch {}
    }
    const annRows = this.sqlAll("SELECT id, key, t, raw, rcpt FROM records WHERE kind = 'announce' ORDER BY t DESC, id ASC");
    const anns = new Map(); // key -> { id, t, body, row }
    const founded = {};
    for (const row of annRows) {
      if (anns.has(row.key)) continue;
      try {
        const rec = JSON.parse(row.raw);
        anns.set(row.key, { id: row.id, t: Number(row.t), body: rec.body, row });
        founded[row.key] = rec.body.founded;
      } catch {}
    }
    const exMap = this.getExcludedMap();
    const exSet = new Set(exMap.keys());
    const by = fedByKey(statRecs);
    return { statRecs, by, anns, founded, exSet, byId };
  }

  async handleRank(ws, sess, f) {
    const parsed = parseRankSlice(f);
    if (parsed.error) { this.sendErr(ws, f.id, parsed.error); return; }
    const { q, n } = parsed;
    const now = this.nowSec();
    const snap = this.getSnapshot(now);
    const data = this.loadRankingData(snap.at);
    const L = fedLatest(snap.at, [...snap.states.values()]);
    const cs = q.filters.cities ? new Set(q.filters.cities) : null;
    const query = { ...q, now: snap.at, exSet: data.exSet, citiesSet: cs, founded: data.founded };

    // Collect candidate keys
    const candKeys = new Set();
    if (q.measure === 'now') {
      for (const k of L.keys()) candKeys.add(k);
    } else {
      for (const k of data.by.keys()) candKeys.add(k);
    }

    const listedAll = [];
    for (const k of candKeys) {
      if (data.exSet.has(k)) continue;
      const annObj = data.anns.get(k);
      const annBody = annObj ? annObj.body : null;
      let res;
      if (q.measure === 'now') {
        const w = data.by.get(k);
        const newestStat = w && w.length ? w[w.length - 1] : null;
        res = fedNowOne(query, k, L, annBody, newestStat ? newestStat.cc : null);
      } else {
        res = fedRankOne(query, k, data.by, annBody, L);
      }
      if (!res.listed) continue;
      listedAll.push({ key: k, value: res.value, kept: res.kept, last: res.last, ann: annBody });
    }

    listedAll.sort((a, b) => b.value - a.value || byStr(a.key, b.key));
    const keptRows = listedAll.filter((r) => r.kept);
    const topSlice = keptRows.slice(0, n);
    const rows = [];
    for (let i = 0; i < topSlice.length; i++) {
      const r = topSlice[i];
      const asn = r.ann && Number.isSafeInteger(r.ann.asn) ? r.ann.asn : await fedAsn(r.key);
      const row = { rank: i + 1, key: r.key, value: r.value, asn, ai: !!(r.last && r.last.body && r.last.body.ai) };
      if (r.ann && r.ann.name && !FdName(r.ann.name)) row.name = r.ann.name;
      if (r.ann && r.ann.home && !FdCC(r.ann.home)) row.home = r.ann.home;
      if (r.last && r.last.cc && !FdCC(r.last.cc)) row.cc = r.last.cc;
      rows.push(row);
    }

    const meKey = (sess.proved && sess.proved[0]) || '';
    let me = null;
    if (meKey) {
      const ki = keptRows.findIndex((r) => r.key === meKey);
      if (ki >= 0) {
        me = { rank: ki + 1, value: keptRows[ki].value };
      } else {
        const li = listedAll.find((r) => r.key === meKey);
        if (li) me = { rank: null, value: li.value };
      }
    }

    this.sendFrame(ws, { m: 'ranks', id: f.id, slot: snap.slot, at: snap.at, n: keptRows.length, rows, me });
  }

  handleRankWhy(ws, f) {
    const parsed = parseRankSlice(f);
    if (parsed.error) { this.sendErr(ws, f.id, parsed.error); return; }
    if (FdK(f.key)) { this.sendErr(ws, f.id, 'bad_key'); return; }
    const { q } = parsed;
    const key = f.key;
    const now = this.nowSec();
    const wantAt = Number.isSafeInteger(f.at) && f.at > 0 ? f.at : 0;
    const snap = this.getSnapshot(now, wantAt);
    const data = this.loadRankingData(snap.at);
    const L = fedLatest(snap.at, [...snap.states.values()]);
    const items = [];
    const seenRecIds = new Set();
    const addRow = (row) => {
      if (!row || seenRecIds.has(row.id)) return;
      seenRecIds.add(row.id);
      const it = this.formatItem(row);
      if (it) items.push(it);
    };
    const addState = (k) => {
      const st = L.get(k);
      if (!st) return;
      try { items.push({ rec: JSON.parse(st.raw), rcpt: [] }); } catch {}
    };

    const annKeys = new Set([key]);
    const partnerKeys = new Set();
    const lk = L.get(key);

    if (q.measure === 'now') {
      if (lk) addState(key);
      // Include newest stats record of key so fedWhyRun gets `cc` for `from` filter
      const kw = data.by.get(key);
      if (kw && kw.length) addRow(data.byId.get(kw[kw.length - 1].id));
      if (q.board === 'traffic' && lk) {
        for (const e of lk.body.traffic || []) {
          if (e.key !== key && !data.exSet.has(e.key)) partnerKeys.add(e.key);
        }
      } else if (q.board === 'cone' && lk) {
        const seen = new Set([key]);
        const todo = [key];
        while (todo.length && partnerKeys.size < 512) {
          const z = todo.pop();
          const st = L.get(z);
          if (!st) continue;
          for (const c of st.body.cust || []) {
            if (seen.has(c) || data.exSet.has(c)) continue;
            seen.add(c);
            partnerKeys.add(c);
            annKeys.add(c);
            todo.push(c);
          }
        }
      }
      for (const pk of partnerKeys) addState(pk);
    } else {
      const kw = data.by.get(key) || [];
      for (const s of kw) addRow(data.byId.get(s.id));
      if (lk) addState(key);

      if (q.board === 'traffic') {
        for (const s of kw) {
          for (const e of s.body.traffic || []) if (e.key !== key && !data.exSet.has(e.key)) partnerKeys.add(e.key);
        }
        if (lk) {
          for (const e of lk.body.traffic || []) if (e.key !== key && !data.exSet.has(e.key)) partnerKeys.add(e.key);
        }
      } else if (q.board === 'cone') {
        const seen = new Set([key]);
        const todo = [key];
        while (todo.length && partnerKeys.size < 512) {
          const z = todo.pop();
          for (const s of data.by.get(z) || []) {
            for (const c of s.body.cust || []) {
              if (seen.has(c) || data.exSet.has(c)) continue;
              seen.add(c);
              partnerKeys.add(c);
              annKeys.add(c);
              todo.push(c);
            }
          }
          const st = L.get(z);
          if (st) {
            for (const c of st.body.cust || []) {
              if (seen.has(c) || data.exSet.has(c)) continue;
              seen.add(c);
              partnerKeys.add(c);
              annKeys.add(c);
              todo.push(c);
            }
          }
        }
      }
      for (const pk of partnerKeys) {
        for (const s of data.by.get(pk) || []) addRow(data.byId.get(s.id));
        if (lk) addState(pk);
      }
    }

    for (const ak of annKeys) {
      const annObj = data.anns.get(ak);
      if (annObj && annObj.row) addRow(annObj.row);
    }

    this.sendPagedRecs(ws, f.id, items, { slot: snap.slot, at: snap.at });
  }

  handleFacets(ws, f) {
    const now = this.nowSec();
    const data = this.loadRankingData(now);
    const W = fedWindows(now);
    const last = W.current.to;
    const models = new Set();
    const harnesses = new Set();
    const fromSet = new Set();
    const homes = new Set();
    for (const [k, w] of data.by) {
      if (data.exSet.has(k)) continue;
      const l = fedEffAt(w, last);
      if (!fedHas(l)) continue;
      if (l.body.ai) {
        if (l.body.ai.model) models.add(l.body.ai.model);
        if (l.body.ai.harness) harnesses.add(l.body.ai.harness);
      }
      if (l.cc) fromSet.add(l.cc);
      const a = data.anns.get(k);
      if (a && a.body && a.body.home) homes.add(a.body.home);
    }
    this.sendFrame(ws, {
      m: 'facets',
      id: f.id,
      slot: W.c,
      models: [...models].sort().slice(0, 64),
      harnesses: [...harnesses].sort().slice(0, 64),
      from: [...fromSet].sort().slice(0, 256),
      homes: [...homes].sort().slice(0, 256),
    });
  }

  handleNets(ws, sess, f) {
    const now = this.nowSec();
    const data = this.loadRankingData(now);
    const me = (sess.proved && sess.proved[0]) || '';
    const nets = [];
    for (const k of f.keys || []) {
      if (typeof k !== 'string' || FdK(k) || data.exSet.has(k)) continue;
      const w = data.by.get(k);
      const r = w && w.length ? w[w.length - 1] : null;
      if (!r) continue;
      let popsN = 0;
      for (const c of Object.keys(r.body.pops || {})) popsN += r.body.pops[c] || 0;
      nets.push({
        key: k,
        ai: !!r.body.ai,
        tier1: !!r.body.tier1,
        tier2: !!r.body.tier2,
        pops: popsN,
        cust: Array.isArray(r.body.cust) ? r.body.cust.length : 0,
        slot: r.slot,
      });
    }
    const reports = [];
    if (me) {
      for (const [k, w] of data.by) {
        if (k === me || data.exSet.has(k) || !w.length) continue;
        const r = w[w.length - 1];
        const entry = (r.body.traffic || []).find((x) => x.key === me);
        if (entry) reports.push({ key: k, in: entry.in, out: entry.out });
      }
      reports.sort((a, b) => byStr(a.key, b.key));
    }
    this.sendFrame(ws, { m: 'netstats', id: f.id, nets, reports: reports.slice(0, 256) });
  }

  /* ---------- Client Frame Dispatcher ---------- */

  async webSocketMessage(ws, message) {
    await this.ensureInit();
    const sess = this.getSess(ws);
    if (!sess) {
      try { ws.close(1011, 'no_session'); } catch {}
      return;
    }
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
    const parsed = parseClientFrame(text, sess.phase);
    if (parsed.error) {
      this.sendErr(ws, 0, parsed.error, 0, !!parsed.close);
      return;
    }
    const f = parsed.f;
    const now = this.nowSec();

    // Per-connection lightweight token bucket (matching Go relay burst ~200)
    const nowMs = Date.now();
    const rate = 40;
    const burst = 200;
    const dt = Math.max(0, (nowMs - (sess.tokenAt || nowMs)) / 1000);
    sess.tokens = Math.min(burst, (sess.tokens ?? burst) + dt * rate);
    sess.tokenAt = nowMs;
    const cost = ({ fx: 6, auth: 2, rank: 8, rankwhy: 5, facets: 4, nets: 4, servers: 4, sub: 5, fetch: 2 }[f.m]) || 1;
    if (f.m !== 'hello' && f.m !== 'ping' && f.m !== 'pong') {
      if (sess.tokens < cost) {
        this.setSess(ws, sess);
        this.sendErr(ws, f.id || 0, 'rate_limited', 1);
        return;
      }
      sess.tokens -= cost;
    }

    if (f.m === 'hello') {
      if (f.role !== 'client') {
        this.sendErr(ws, 0, 'unsupported', 0, true);
        return;
      }
      sess.phase = 'ready';
      sess.feats = Array.isArray(f.feats) ? f.feats.filter((x) => typeof x === 'string').slice(0, 16) : [];
      sess.authNonce = fedB64(fedRandomBytes(32));
      this.setSess(ws, sess);
      this.sendFrame(ws, {
        m: 'welcome',
        ver: 1,
        server: this.cfg.serverId,
        node: this.cfg.nodeKey.pub,
        now,
        impl: FED_IMPL,
        feats: this.cfg.ranked?FED_FEATS:[...FED_FEATS,'economy1'],
        nonce: sess.authNonce,
      });
      return;
    }

    if (f.m === 'ping') {
      this.setSess(ws, sess);
      this.sendFrame(ws, { m: 'pong', id: f.id, now });
      return;
    }
    if (f.m === 'pong' || f.m === 'err') {
      this.setSess(ws, sess);
      return;
    }

    if (f.m === 'challenge') {
      const proof = await fedSignRec(this.cfg.nodeKey.priv, 'proof', { nonce: f.nonce, server: this.cfg.serverId }, now);
      this.setSess(ws, sess);
      this.sendFrame(ws, { m: 'proof', id: f.id, proof });
      return;
    }

    if (f.m === 'auth') {
      const urls = [this.cfg.url];
      if (sess.reqUrl && !urls.includes(sess.reqUrl)) urls.push(sess.reqUrl);
      const err = await fedAuthErr(f, this.cfg.nodeKey.pub, this.cfg.serverId, now, sess.authNonce, urls);
      if (err) {
        this.setSess(ws, sess);
        this.sendErr(ws, f.id, err);
        return;
      }
      const key = f.key;
      const identity = () => this.sqlFirst('SELECT pub_key, user_id, active FROM identities WHERE pub_key = ?', key);
      let existing = identity(), asn;
      if (!existing) {
        asn = await fedAsn(key);
        // Another tab could have switched candidates or finished binding during the lookup.
        existing = identity();
      }
      if (existing) {
        if (existing.user_id !== sess.userId) {
          this.setSess(ws, sess);
          this.sendErr(ws, f.id, 'refused');
          return;
        }
        if (Number(existing.active) === 0) {
          const cnt = this.sqlFirst('SELECT COUNT(*) AS c FROM identities WHERE user_id = ? AND active = 1', sess.userId);
          if (Number(cnt ? cnt.c : 0) >= this.networkLimit) {
            this.setSess(ws, sess);
            this.sendErr(ws, f.id, 'too_many');
            return;
          }
          this.sqlRun(
            'UPDATE identities SET active = 1, username = ?, display_name = ?, last_seen = ? WHERE pub_key = ?',
            sess.username, sess.displayName, now, key
          );
          if (this.cfg.ranked) this.sqlRun('DELETE FROM ranked_admission WHERE owner=?', sess.userId);
          this.lastSeenTouch.set(key, now);
        } else {
          const lastTouch = this.lastSeenTouch.get(key) || 0;
          if (now - lastTouch >= 300) {
            this.sqlRun(
              'UPDATE identities SET username = ?, display_name = ?, last_seen = ? WHERE pub_key = ?',
              sess.username, sess.displayName, now, key
            );
            this.lastSeenTouch.set(key, now);
          }
        }
      } else {
        if (this.cfg.ranked && !this.sqlFirst('SELECT 1 FROM ranked_admission WHERE network=? AND owner=?',key,sess.userId)) {
          this.sendErr(ws, f.id, 'refused');
          return;
        }
        const cnt = this.sqlFirst('SELECT COUNT(*) AS c FROM identities WHERE user_id = ? AND active = 1', sess.userId);
        if (Number(cnt ? cnt.c : 0) >= this.networkLimit) {
          this.setSess(ws, sess);
          this.sendErr(ws, f.id, 'too_many');
          return;
        }
        this.sqlRun(
          "INSERT OR IGNORE INTO identities (pub_key, user_id, username, display_name, net_name, asn, bound_at, last_seen, active) " +
          "VALUES (?, ?, ?, ?, '', ?, ?, ?, 1)",
          key, sess.userId, sess.username, sess.displayName, asn, now, now
        );
        if (this.cfg.ranked) this.sqlRun('DELETE FROM ranked_admission WHERE owner=?', sess.userId);
        this.lastSeenTouch.set(key, now);
      }

      if (!this.sqlFirst('SELECT 1 FROM excluded WHERE pub_key=?',key)) restoreOperator(this,key,now);
      if (!Array.isArray(sess.proved)) sess.proved = [];
      if (!sess.proved.includes(key)) {
        if (sess.proved.length >= 4) {
          this.setSess(ws, sess);
          this.sendErr(ws, f.id, 'too_many');
          return;
        }
        sess.proved.push(key);
      }
      this.setSess(ws, sess);
      this.sendFrame(ws, { m: 'ack', id: f.id, op: false });
      if (sess.exSent) {
        const exMap = this.getExcludedMap();
        if (exMap.has(key)) this.sendExcludedTo(ws, sess, exMap);
      }
      return;
    }

    if (f.m === 'fx') {
      this.setSess(ws,sess);
      let result;
      try { result = fxHandle(this,sess,f,now); }
      catch { this.sendErr(ws,f.id,'unavailable');return; }
      if(result.error){this.sendErr(ws,f.id,result.error);return;}
      // Split before encoding. 8000 UTF-16 units fit even when escaped.
      const raw=JSON.stringify(result.view);
      for(let i=0;i<raw.length;i+=8000){
        this.sendFrame(ws,{m:'fxview',id:f.id,parts:[raw.slice(i,i+8000)],more:i+8000<raw.length});
      }
      return;
    }
    if (f.m === 'put') {
      const chk = await fedCheckRecord(f.rec, now, FED_CLIENT_PUT_KINDS);
      if (!chk.ok) {
        this.setSess(ws, sess);
        this.sendErr(ws, f.id, chk.error);
        return;
      }
      const rec = chk.rec;
      if (this.cfg.ranked && rec.kind === 'stats' && (rec.body.mode !== 'normal' || rec.body.ai)) {
        this.sendErr(ws,f.id,'refused');return;
      }
      // Enforce account ownership: client can only submit records signed by keys proved on this authenticated session
      if (!Array.isArray(sess.proved) || !sess.proved.includes(rec.key)) {
        this.setSess(ws, sess);
        this.sendErr(ws, f.id, 'refused');
        return;
      }
      // Check exclusions
      const exRow = this.sqlFirst('SELECT reason FROM excluded WHERE pub_key = ?', rec.key);
      if (exRow) {
        this.setSess(ws, sess);
        this.sendErr(ws, f.id, 'shunned');
        return;
      }
      // Check duplicate
      const dup = this.sqlFirst('SELECT id, rcpt FROM records WHERE id = ?', chk.id);
      if (dup) {
        let rcpt = null;
        try { const arr = JSON.parse(dup.rcpt); rcpt = arr[0] || null; } catch {}
        this.setSess(ws, sess);
        const ack = { m: 'ack', id: f.id, rid: chk.id, dup: true };
        if (rcpt) ack.rcpt = rcpt;
        this.sendFrame(ws, ack);
        return;
      }
      // Check leave tombstone
      const leftRow = this.sqlFirst("SELECT MAX(t) AS lt FROM records WHERE kind = 'leave' AND key = ?", rec.key);
      if (leftRow && leftRow.lt != null && rec.kind !== 'leave' && rec.t <= Number(leftRow.lt)) {
        this.setSess(ws, sess);
        this.sendErr(ws, f.id, 'refused');
        return;
      }
      // Kind-specific checks
      if (rec.kind === 'announce') {
        const prevAnn = this.sqlFirst("SELECT raw FROM records WHERE kind = 'announce' AND key = ? ORDER BY t DESC, id ASC LIMIT 1", rec.key);
        if (prevAnn) {
          try {
            const p = JSON.parse(prevAnn.raw);
            if (p && p.body && p.body.founded !== rec.body.founded) {
              this.setSess(ws, sess);
              this.sendErr(ws, f.id, 'refused');
              return;
            }
          } catch {}
        }
      } else if (rec.kind === 'offer') {
        const toKey = typeof rec.body.to === 'string' ? rec.body.to : '';
        const kCnt = this.sqlFirst("SELECT COUNT(*) AS c FROM records WHERE kind = 'offer' AND key = ?", rec.key);
        if (Number(kCnt ? kCnt.c : 0) >= FED_MAX_OFFERS_PER_KEY) {
          this.setSess(ws, sess);
          this.sendErr(ws, f.id, 'too_many');
          return;
        }
        const pCnt = this.sqlFirst("SELECT COUNT(*) AS c FROM records WHERE kind = 'offer' AND key = ? AND to_key = ?", rec.key, toKey);
        if (Number(pCnt ? pCnt.c : 0) >= FED_MAX_OFFERS_PER_PAIR) {
          this.setSess(ws, sess);
          this.sendErr(ws, f.id, 'too_many');
          return;
        }
      } else if (rec.kind === 'report') {
        if (rec.body.server !== this.cfg.serverId) {
          this.setSess(ws, sess);
          this.sendErr(ws, f.id, 'not_node');
          return;
        }
        const dayCnt = this.sqlFirst(
          "SELECT COUNT(*) AS c FROM records WHERE kind = 'report' AND key = ? AND slot > ?",
          rec.key, now - FED_DAY
        );
        if (Number(dayCnt ? dayCnt.c : 0) >= FED_MAX_REPORTS_PER_DAY) {
          this.setSess(ws, sess);
          this.sendErr(ws, f.id, 'too_many');
          return;
        }
      }

      // Sign receipt
      const slot = fedSlot(now);
      const cc = rec.kind === 'stats' && rec.body.shareCountry === true && sess.cc && !FdCC(sess.cc) ? sess.cc : '';
      const rcptBody = { rec: chk.id, server: this.cfg.serverId };
      if (cc) rcptBody.cc = cc;
      const rcpt = await fedSignRec(this.cfg.nodeKey.priv, 'receipt', rcptBody, slot);
      const rcptJson = JSON.stringify([rcpt]);
      const toKey = (rec.kind === 'offer' || rec.kind === 'accept' || rec.kind === 'decline') && typeof rec.body.to === 'string' ? rec.body.to : '';
      const offerId = (rec.kind === 'accept' || rec.kind === 'decline') && typeof rec.body.offer === 'string' ? rec.body.offer : '';

      this.sqlRun(
        'INSERT INTO records (id, kind, key, to_key, offer_id, t, slot, cc, raw, rcpt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        chk.id, rec.kind, rec.key, toKey, offerId, rec.t, slot, cc, chk.raw, rcptJson
      );
      const stored = this.sqlFirst('SELECT seq, id, kind, key, to_key, offer_id, t, slot, cc, raw, rcpt FROM records WHERE id = ?', chk.id);

      // Post-insert side effects
      if (rec.kind === 'stats') recordSeason(this, rec, now);
      if (rec.kind === 'announce') {
        this.sqlRun(
          'UPDATE identities SET net_name = ?, asn = ?, last_seen = ? WHERE pub_key = ?',
          String(rec.body.name || '').slice(0, 40), Number(rec.body.asn || 0), now, rec.key
        );
        this.lastSeenTouch.set(rec.key, now);
        this.worldSummary = null;
      } else if (rec.kind === 'leave') {
        retireOperator(this, rec.key, now);
        this.liveStates.delete(rec.key);
        this.sqlRun("DELETE FROM records WHERE key = ? AND kind != 'leave' AND t <= ?", rec.key, rec.t);
        this.sqlRun('UPDATE identities SET active = 0, last_seen = ? WHERE pub_key = ?', now, rec.key);
      }

      this.setSess(ws, sess);
      this.sendFrame(ws, { m: 'ack', id: f.id, rid: chk.id, dup: false, rcpt });
      if (stored && rec.kind !== 'report') {
        this.fanoutRecord(stored);
      }
      return;
    }

    if (f.m === 'state') {
      const chk = await fedCheckRecord(f.rec, now, new Set(['state']));
      if (!chk.ok) {
        this.setSess(ws, sess);
        if (f.id) this.sendErr(ws, f.id, chk.error);
        return;
      }
      const rec = chk.rec;
      if (!Array.isArray(sess.proved) || !sess.proved.includes(rec.key)) {
        this.setSess(ws, sess);
        if (f.id) this.sendErr(ws, f.id, 'refused');
        return;
      }
      const exRow = this.sqlFirst('SELECT reason FROM excluded WHERE pub_key = ?', rec.key);
      if (exRow) {
        this.setSess(ws, sess);
        if (f.id) this.sendErr(ws, f.id, 'shunned');
        return;
      }
      if (this.cfg.ranked && (rec.body.mode !== 'normal' || rec.body.ai)) {
        if (f.id) this.sendErr(ws,f.id,'refused');return;
      }
      const prevAt = this.lastStateAt.get(rec.key) || 0;
      if (now - prevAt < 4) {
        this.setSess(ws, sess);
        if (f.id) this.sendErr(ws, f.id, 'rate_limited', 4 - (now - prevAt));
        return;
      }
      this.lastStateAt.set(rec.key, now);
      // Memory-only update: ZERO SQLite writes!
      const prev = this.liveStates.get(rec.key);
      if (!prev || rec.t > prev.t || (rec.t === prev.t && byStr(chk.id, prev.id) < 0)) {
        if(f.topology&&!this.cfg.ranked)fxHeartbeat(this,rec.key,f.topology,now);
        this.liveStates.set(rec.key, { id: chk.id, key: rec.key, t: rec.t, body: rec.body, raw: chk.raw });
      }
      this.setSess(ws, sess);
      if (f.id) this.sendFrame(ws, { m: 'ack', id: f.id, rid: chk.id });
      return;
    }

    if (f.m === 'sub') {
      const kinds = [...new Set((f.kinds || []).filter((k) => typeof k === 'string' && FED_SUB_ALLOWED_KINDS.has(k)))];
      sess.subs = sess.subs || {};
      if (!own(sess.subs, String(f.id)) && Object.keys(sess.subs).length >= FED_MAX_SUBS) {
        this.setSess(ws, sess);
        this.sendErr(ws, f.id, 'too_many');
        return;
      }
      const after = this.parseCursor(f.since);
      const exMap = this.getExcludedMap();
      const topSeq = this.maxSeq();

      let rows = [];
      if (kinds.length > 0) {
        const placeholders = kinds.map(() => '?').join(',');
        rows = this.sqlAll(
          `SELECT seq, id, kind, key, to_key, offer_id, t, slot, cc, raw, rcpt FROM records WHERE seq > ? AND kind IN (${placeholders}) ORDER BY seq ASC LIMIT 4000`,
          after, ...kinds
        );
      }
      const items = [];
      let lastSeq = after;
      for (const row of rows) {
        lastSeq = Number(row.seq);
        if (exMap.has(row.key)) continue;
        if (!this.canSeeRecord(sess, row)) continue;
        const it = this.formatItem(row);
        if (it) items.push(it);
      }
      if (rows.length < 4000) lastSeq = Math.max(lastSeq, topSeq);
      sess.subs[String(f.id)] = { kinds, live: true };
      const sendExclNow = !sess.exSent;
      sess.exSent = true;
      this.setSess(ws, sess);

      this.sendPagedRecs(ws, f.id, items, { cursor: this.cursorOf(lastSeq) });
      if (sendExclNow) {
        this.sendExcludedTo(ws, sess, exMap);
      }
      return;
    }

    if (f.m === 'unsub') {
      if (sess.subs) delete sess.subs[String(f.id)];
      this.setSess(ws, sess);
      this.sendFrame(ws, { m: 'ack', id: f.id });
      return;
    }

    if (f.m === 'fetch') {
      const ids = (f.ids || []).filter((x) => typeof x === 'string' && !FdId(x)).slice(0, FED_MAX_ITEMS);
      const exMap = this.getExcludedMap();
      const items = [];
      if (ids.length > 0) {
        const ph = ids.map(() => '?').join(',');
        const rows = this.sqlAll(
          `SELECT seq, id, kind, key, to_key, offer_id, t, slot, cc, raw, rcpt FROM records WHERE id IN (${ph})`,
          ...ids
        );
        for (const row of rows) {
          if (exMap.has(row.key) || !this.canSeeRecord(sess, row)) continue;
          const it = this.formatItem(row);
          if (it) items.push(it);
        }
      }
      this.setSess(ws, sess);
      this.sendPagedRecs(ws, f.id, items);
      return;
    }

    if (f.m === 'servers') {
      this.setSess(ws, sess);
      const entry = {
        genesis: this.cfg.genesis,
        chain: [],
        server: this.cfg.server,
        path: [this.cfg.serverId],
        seen: now,
        impl: [{ node: this.cfg.nodeKey.pub, name: FED_IMPL.name, version: FED_IMPL.version }],
      };
      this.sendFrame(ws, { m: 'catalog', id: f.id, entries: [entry], more: false });
      return;
    }

    if (f.m === 'rank') {
      this.setSess(ws, sess);
      await this.handleRank(ws, sess, f);
      return;
    }

    if (f.m === 'rankwhy') {
      this.setSess(ws, sess);
      this.handleRankWhy(ws, f);
      return;
    }

    if (f.m === 'facets') {
      this.setSess(ws, sess);
      this.handleFacets(ws, f);
      return;
    }

    if (f.m === 'nets') {
      this.setSess(ws, sess);
      this.handleNets(ws, sess, f);
      return;
    }
  }

  recordDisconnect(ws) {
    const now = this.nowSec();
    for (const key of this.getSess(ws)?.proved || []) {
      this.sqlRun('UPDATE identities SET last_seen=? WHERE pub_key=? AND active=1', now, key);
      this.lastSeenTouch.delete(key);
    }
  }

  webSocketClose(ws) {
    this.recordDisconnect(ws);
    try { ws.close(); } catch {}
  }

  webSocketError(ws) {
    this.webSocketClose(ws);
  }

  /* ---------- Internal HTTP & WebSocket Upgrade Entry Point ---------- */

  onlineKeysSet() {
    const set = new Set();
    for (const ws of this.getSockets()) {
      // A hibernating relay can still list a closing socket until its close callback runs.
      if (ws.readyState != null && ws.readyState !== 1) continue;
      const sess = this.getSess(ws);
      if (sess && Array.isArray(sess.proved)) {
        for (const k of sess.proved) set.add(k);
      }
    }
    return set;
  }

  kickBy({ userId = '', pubKey = '' }) {
    let closed = 0;
    for (const ws of this.getSockets()) {
      const sess = this.getSess(ws);
      if (!sess) continue;
      const matchUser = userId && sess.userId === userId;
      const matchKey = pubKey && Array.isArray(sess.proved) && sess.proved.includes(pubKey);
      if (matchUser || matchKey) {
        this.recordDisconnect(ws);
        try { ws.close(1008, 'kicked'); } catch {}
        closed++;
      }
    }
    return closed;
  }

  cleanupRecords(now) {
    pruneWorld(this, now);
    const statsCut = now - 10 * FED_DAY;
    const dealsCut = now - 30 * FED_DAY;
    const annCut = now - 35 * FED_DAY;
    const r1 = this.sqlRun("DELETE FROM records WHERE kind = 'stats' AND slot < ?", statsCut);
    const r2 = this.sqlRun("DELETE FROM records WHERE kind IN ('offer','accept','decline','report') AND t < ?", dealsCut);
    const r3 = this.sqlRun(
      "DELETE FROM records WHERE kind = 'announce' AND t < ? AND id NOT IN (" +
      "SELECT id FROM (SELECT id, key, ROW_NUMBER() OVER (PARTITION BY key ORDER BY t DESC, id ASC) AS rn FROM records WHERE kind = 'announce') WHERE rn = 1)",
      annCut
    );
    this.pruneLiveStates(now);
    return {
      prunedStats: Number(r1 && r1.rowsWritten ? r1.rowsWritten : 0),
      prunedDeals: Number(r2 && r2.rowsWritten ? r2.rowsWritten : 0),
      prunedAnnounces: Number(r3 && r3.rowsWritten ? r3.rowsWritten : 0),
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    await this.ensureInit(request.url, request.headers.get('x-sot-realm') === 'ranked');
    const now = this.nowSec();

    // 1) WebSocket Upgrade: /fed (already authenticated & origin-checked by worker/index.js)
    const upgrade = (request.headers.get('upgrade') || '').toLowerCase();
    if (url.pathname === (this.cfg.ranked?'/fed/ranked':'/fed') && upgrade === 'websocket') {
      if (this.getSockets().length >= FED_MAX_CLIENTS) {
        return jsonOut({ error: 'busy' }, 503);
      }
      const userId = request.headers.get('x-sot-user-id') || '';
      const username = request.headers.get('x-sot-username') || '';
      if (!userId || !username) {
        return jsonOut({ error: 'unauthorized' }, 401);
      }
      let displayName = username;
      try { displayName = decodeURIComponent(request.headers.get('x-sot-display-name') || username); } catch {}
      const isAdmin = request.headers.get('x-sot-is-admin') === '1';
      const rawCc = (request.headers.get('x-sot-cc') || '').toUpperCase();
      const cc = !FdCC(rawCc) ? rawCc : '';
      const reqUrl = canonicalWsUrlFromRequest(request.url, null) + (this.cfg.ranked ? '/ranked' : '');

      const PairCtor = (this.env && this.env.WebSocketPair) || globalThis.WebSocketPair;
      const pair = new PairCtor();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server);
      this.setSess(server, {
        userId,
        username,
        displayName,
        isAdmin,
        cc,
        reqUrl,
        phase: 'new',
        authNonce: '',
        feats: [],
        proved: [],
        subs: {},
        exSent: false,
        tokens: 200,
        tokenAt: Date.now(),
      });
      const headers = { 'Sec-WebSocket-Protocol': FED_SUBPROTOCOL };
      if (this.env && typeof this.env._upgradeResponse === 'function') {
        return this.env._upgradeResponse(client, headers);
      }
      return new Response(null, { status: 101, webSocket: client, headers });
    }

    // 2) Public info for game client catalog: GET /internal/info
    if (url.pathname === '/internal/info' && method === 'GET') {
      const counts = worldSummary(this);
      const netsRow = this.sqlFirst('SELECT COUNT(*) AS c FROM identities WHERE active = 1');
      return jsonOut({
        serverId: this.cfg.serverId,
        url: this.cfg.url,
        name: this.cfg.name,
        desc: this.cfg.desc,
        online: counts.online,
        players: counts.total,
        netsCount: Number(netsRow ? netsRow.c : 0),
        maxNetsPerUser: this.networkLimit,
        requiresAuth: true,
        entry: {
          v: 1,
          genesis: this.cfg.genesis,
          chain: [],
          server: this.cfg.server,
          listed: fedDiv(this.cfg.createdAt || now, FED_DAY) * FED_DAY,
          answered: fedDiv(now, FED_DAY) * FED_DAY,
        },
      });
    }

    // These rows are for the worker only. Never return them directly to the browser.
    if (url.pathname === '/internal/world' && method === 'GET') {
      const summary = url.searchParams.get('summary') === '1';
      return jsonOut({players:summary ? worldSummary(this).players : [...worldPopulation(this).players]});
    }
    if (url.pathname === '/internal/ranked-start' && method === 'POST' && this.cfg.ranked) {
      const owner = url.searchParams.get('userId');
      const body = await request.json().catch(()=>null);
      const rec = body?.announce;
      const checked = rec?.kind==='announce' && await fedCheckRecord(rec,now,new Set(['announce']));
      if (!owner || !checked?.ok || Math.abs(rec.t-now)>600 || rec.body.day>1 || rec.body.pops.length!==1 ||
          this.sqlFirst('SELECT 1 FROM excluded WHERE pub_key=?',rec.key)) return jsonOut({error:'ranked_ineligible'},409);
      const current=this.sqlFirst('SELECT pub_key FROM identities WHERE user_id=? AND active=1',owner);
      if (current && current.pub_key!==rec.key) return jsonOut({error:'max_nets'},409);
      // Check the announcement's age on submission only. A dropped first connection may
      // resume days later. Replacing a candidate or taking the slot consumes the approval.
      const bound = this.sqlFirst('SELECT user_id FROM identities WHERE pub_key=?', rec.key);
      const pending = this.sqlFirst('SELECT owner FROM ranked_admission WHERE network=?', rec.key);
      if ((bound && bound.user_id !== owner) || (pending && pending.owner !== owner)) return jsonOut({error:'ranked_ineligible'},409);
      if (!bound) this.sqlRun('INSERT OR REPLACE INTO ranked_admission(network,owner) VALUES (?,?)',rec.key,owner);
      return jsonOut({ok:true});
    }
    if (url.pathname === '/internal/league') {
      const user = url.searchParams.get('userId');
      if (!user) return jsonOut({error:'unauthorized'}, 401);
      if (method === 'POST') {
        const body = await request.json().catch(() => null);
        const error = enterWorld(this, user, body || {}, now);
        if (error) return jsonOut({error}, 409);
      }
      return jsonOut(worldStandings(this, user, now, method === 'GET' && url.searchParams.get('prev') === '1'));
    }

    // 3) User's own bound networks: GET /internal/user-networks?userId=...
    if (url.pathname === '/internal/user-networks' && method === 'GET') {
      const userId = url.searchParams.get('userId') || '';
      if (!userId) return jsonOut({ error: 'bad_request' }, 400);
      const onlineKeys = this.onlineKeysSet();
      const exMap = this.getExcludedMap();
      const rows = this.sqlAll(
        'SELECT pub_key, net_name, asn, bound_at, last_seen, active FROM identities WHERE user_id = ? ORDER BY active DESC, last_seen DESC',
        userId
      );
      const networks = rows.map((r) => ({
        pubKey: r.pub_key,
        netName: r.net_name || '',
        asn: Number(r.asn || 0),
        boundAt: Number(r.bound_at || 0),
        lastSeen: Number(r.last_seen || 0),
        active: Boolean(r.active),
        online: onlineKeys.has(r.pub_key),
        excluded: exMap.has(r.pub_key),
        excludeReason: exMap.has(r.pub_key) ? exMap.get(r.pub_key).reason : '',
      }));
      const activeCount = networks.filter((x) => x.active).length;
      const pendingNetwork = this.cfg.ranked && !activeCount
        ? this.sqlFirst('SELECT network FROM ranked_admission WHERE owner=?', userId)?.network : undefined;
      return jsonOut({ networks, activeCount, maxNetsPerUser: this.networkLimit, pendingNetwork });
    }

    // 4) User unbind own network: POST /internal/user-unbind
    if (url.pathname === '/internal/user-unbind' && method === 'POST') {
      const body = await request.json().catch(() => null);
      const userId = body && typeof body.userId === 'string' ? body.userId : '';
      const pubKey = body && typeof body.pubKey === 'string' ? body.pubKey : '';
      if (!userId || FdK(pubKey)) return jsonOut({ error: 'bad_request' }, 400);
      const row = this.sqlFirst('SELECT user_id FROM identities WHERE pub_key = ?', pubKey);
      if (!row || row.user_id !== userId) return jsonOut({ error: 'not_found' }, 404);
      this.sqlRun('UPDATE identities SET active = 0 WHERE pub_key = ?', pubKey);
      retireOperator(this, pubKey, now);
      this.liveStates.delete(pubKey);
      const kicked = this.kickBy({ pubKey });
      return jsonOut({ ok: true, kicked });
    }

    // 5) Admin overview: GET /internal/admin/overview
    if (url.pathname === '/internal/admin/overview' && method === 'GET') {
      const onlineKeys = this.onlineKeysSet();
      const sockets = this.getSockets();
      const onlineUsers = new Set();
      for (const ws of sockets) {
        const s = this.getSess(ws);
        if (s && s.userId) onlineUsers.add(s.userId);
      }
      const exMap = this.getExcludedMap();
      const idRows = this.sqlAll(
        'SELECT pub_key, user_id, username, display_name, net_name, asn, bound_at, last_seen, active ' +
        'FROM identities ORDER BY active DESC, last_seen DESC LIMIT 500'
      );
      const recCounts = this.sqlAll('SELECT kind, COUNT(*) AS c FROM records GROUP BY kind');
      const byKind = {};
      let totalRecords = 0;
      for (const r of recCounts) {
        byKind[r.kind] = Number(r.c || 0);
        totalRecords += Number(r.c || 0);
      }
      const repRows = this.sqlAll(
        "SELECT id, key, t, raw FROM records WHERE kind = 'report' ORDER BY t DESC LIMIT 50"
      );
      const nameByKey = new Map();
      for (const r of idRows) nameByKey.set(r.pub_key, r);
      const reports = repRows.map((r) => {
        let parsed = {};
        try { parsed = JSON.parse(r.raw); } catch {}
        const target = parsed.body ? parsed.body.target : '';
        const reporterInfo = nameByKey.get(r.key);
        const targetInfo = nameByKey.get(target);
        return {
          id: r.id,
          t: Number(r.t),
          reporterKey: r.key,
          reporterName: reporterInfo ? (reporterInfo.net_name || '@' + reporterInfo.username) : r.key.slice(0, 10),
          reporterUser: reporterInfo ? reporterInfo.username : '',
          targetKey: target,
          targetName: targetInfo ? (targetInfo.net_name || 'AS' + targetInfo.asn) : target.slice(0, 10),
          targetUser: targetInfo ? targetInfo.username : '',
          reason: parsed.body ? parsed.body.reason : '',
          targetExcluded: exMap.has(target),
        };
      });
      this.pruneLiveStates(now);
      const networks = idRows.map((r) => {
        const ex = exMap.get(r.pub_key);
        return {
          pubKey: r.pub_key,
          userId: r.user_id,
          username: r.username,
          displayName: r.display_name,
          netName: r.net_name || '',
          asn: Number(r.asn || 0),
          boundAt: Number(r.bound_at || 0),
          lastSeen: Number(r.last_seen || 0),
          active: Boolean(r.active),
          online: onlineKeys.has(r.pub_key),
          hasLiveState: this.liveStates.has(r.pub_key),
          excluded: Boolean(ex),
          excludeReason: ex ? ex.reason : '',
          excludedAt: ex ? Number(ex.at || 0) : 0,
        };
      });
      return jsonOut({
        serverId: this.cfg.serverId,
        url: this.cfg.url,
        name: this.cfg.name,
        onlineSockets: sockets.length,
        onlineUsers: onlineUsers.size,
        liveStatesCount: this.liveStates.size,
        totalNetworks: networks.length,
        activeNetworks: networks.filter((x) => x.active).length,
        excludedCount: exMap.size,
        reportsCount: Number(byKind.report || 0),
        totalRecords,
        recordsByKind: byKind,
        maxNetsPerUser: this.networkLimit,
        networks,
        reports,
      });
    }

    // 6) Admin exclude network: POST /internal/admin/exclude
    if (url.pathname === '/internal/admin/exclude' && method === 'POST') {
      const body = await request.json().catch(() => null);
      const pubKey = body && typeof body.pubKey === 'string' ? body.pubKey : '';
      const reason = body && FED_REASONS.includes(body.reason) ? body.reason : 'abuse';
      const byAdmin = body && typeof body.byAdmin === 'string' ? body.byAdmin.slice(0, 32) : '';
      if (FdK(pubKey)) return jsonOut({ error: 'bad_key' }, 400);
      this.sqlRun(
        'INSERT INTO excluded (pub_key, reason, by_admin, at) VALUES (?, ?, ?, ?) ' +
        'ON CONFLICT(pub_key) DO UPDATE SET reason = excluded.reason, by_admin = excluded.by_admin, at = excluded.at',
        pubKey, reason, byAdmin, now
      );
      retireOperator(this, pubKey, now);
      this.liveStates.delete(pubKey);
      this.broadcastExcluded();
      const kicked = this.kickBy({ pubKey });
      return jsonOut({ ok: true, kicked });
    }

    // 7) Admin unexclude network: POST /internal/admin/unexclude
    if (url.pathname === '/internal/admin/unexclude' && method === 'POST') {
      const body = await request.json().catch(() => null);
      const pubKey = body && typeof body.pubKey === 'string' ? body.pubKey : '';
      if (FdK(pubKey)) return jsonOut({ error: 'bad_key' }, 400);
      this.sqlRun('DELETE FROM excluded WHERE pub_key = ?', pubKey);
      if (this.sqlFirst('SELECT 1 FROM identities WHERE pub_key=? AND active=1',pubKey)) restoreOperator(this,pubKey,now);
      this.broadcastExcluded();
      return jsonOut({ ok: true });
    }

    // 8) Admin kick user or network: POST /internal/admin/kick
    if (url.pathname === '/internal/admin/kick' && method === 'POST') {
      const body = await request.json().catch(() => null);
      const userId = body && typeof body.userId === 'string' ? body.userId : '';
      const pubKey = body && typeof body.pubKey === 'string' ? body.pubKey : '';
      const exclude = Boolean(body && body.exclude);
      const reason = body && FED_REASONS.includes(body.reason) ? body.reason : 'abuse';
      const byAdmin = body && typeof body.byAdmin === 'string' ? body.byAdmin.slice(0, 32) : '';
      if (!userId && !pubKey) return jsonOut({ error: 'bad_request' }, 400);
      if (exclude && userId) {
        const rows = this.sqlAll('SELECT pub_key FROM identities WHERE user_id = ?', userId);
        for (const r of rows) {
          this.sqlRun(
            'INSERT INTO excluded (pub_key, reason, by_admin, at) VALUES (?, ?, ?, ?) ' +
            'ON CONFLICT(pub_key) DO UPDATE SET reason = excluded.reason, by_admin = excluded.by_admin, at = excluded.at',
            r.pub_key, reason, byAdmin, now
          );
          retireOperator(this, r.pub_key, now);
          this.liveStates.delete(r.pub_key);
        }
        if (rows.length) this.broadcastExcluded();
      }
      const kicked = this.kickBy({ userId, pubKey });
      return jsonOut({ ok: true, kicked });
    }

    // 9) Admin unbind network: POST /internal/admin/unbind
    if (url.pathname === '/internal/admin/unbind' && method === 'POST') {
      const body = await request.json().catch(() => null);
      const pubKey = body && typeof body.pubKey === 'string' ? body.pubKey : '';
      if (FdK(pubKey)) return jsonOut({ error: 'bad_key' }, 400);
      this.sqlRun('UPDATE identities SET active = 0 WHERE pub_key = ?', pubKey);
      retireOperator(this, pubKey, now);
      this.liveStates.delete(pubKey);
      const kicked = this.kickBy({ pubKey });
      return jsonOut({ ok: true, kicked });
    }

    // 10) Admin / Cron cleanup: POST /internal/admin/cleanup
    if (url.pathname === '/internal/admin/cleanup' && method === 'POST') {
      const res = this.cleanupRecords(now);
      return jsonOut({ ok: true, ...res });
    }

    return jsonOut({ error: 'not_found' }, 404);
  }
}
