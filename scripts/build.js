#!/usr/bin/env node
// Builds the deployable site into _site/ (or $OUT) for GitHub Pages: copies the static files in site/,
// assembles the game page from src/ into one index.html, and stamps the version (from package.json) and
// the build date into the files that carry them. The output is plain static files and nothing else,
// because GitHub Pages is where the game lives (docs/adr/0001-github-pages-only.md).
//
//   npm run build                                   VERSION, BUILD_DATE and OUT can be set in the environment
//   REQUIRE_NOTES=1 npm run build                   fail when CHANGELOG.md has no bullets for this version
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { shipped, ROOT } = require('./lib/page');

const PKG = require(path.join(ROOT, 'package.json'));
const VERSION = process.env.VERSION || PKG.version;
const UPSTREAM_VERSION = String(process.env.UPSTREAM_VERSION ?? PKG.upstreamVersion ?? VERSION).trim();
const BUILD_DATE = process.env.BUILD_DATE || new Date().toISOString().slice(0, 10);
const OUT = path.resolve(ROOT, process.env.OUT || '_site');
const die = (msg) => { console.error(`error: ${msg}`); process.exit(1); };
const gitOut = (args) => { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

// Prereleases can have a separate tag while retaining a numeric save version.
const RELEASE_TAGS = PKG.releaseTags || {};
for (const [v, tag] of Object.entries(RELEASE_TAGS)) {
  if (!/^\d+\.\d+\.\d+$/.test(v) || typeof tag !== 'string' || !tag.startsWith('v'+v+'-') ||
      !/^v[0-9.]+-[A-Za-z0-9.-]+$/.test(tag)) die('Invalid prerelease tag for '+v);
}
if (!/^[0-9]+\.[0-9]+\.[0-9]+([-.+][0-9A-Za-z.-]+)?$/.test(VERSION)) die(`VERSION '${VERSION}' is not a semantic version`);
if (UPSTREAM_VERSION && !/^[0-9]+\.[0-9]+\.[0-9]+([-.+][0-9A-Za-z.-]+)?$/.test(UPSTREAM_VERSION)) die(`UPSTREAM_VERSION '${UPSTREAM_VERSION}' is not a semantic version`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(BUILD_DATE)) die(`BUILD_DATE '${BUILD_DATE}' is not YYYY-MM-DD`);
if (OUT === ROOT || OUT === path.join(ROOT, 'site') || OUT === path.join(ROOT, 'src')) die(`refusing to build into ${OUT}`);

// Fork internal build identity: tracks both this repo's own `version`, optional `branchVersion`,
// commit SHA, and the `upstreamVersion` base so every push/deploy triggers update detection and cache invalidation.
const BRANCH_VERSION = String(process.env.BRANCH_VERSION ?? PKG.branchVersion ?? '').trim();
if (BRANCH_VERSION && !/^[0-9A-Za-z._-]{1,32}$/.test(BRANCH_VERSION)) die(`BRANCH_VERSION '${BRANCH_VERSION}' has invalid characters`);
const rawSha = (process.env.BUILD_COMMIT || process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || gitOut(['rev-parse', '--short=7', 'HEAD'])).trim();
const GIT_SHA = /^[0-9a-fA-F]{7,40}$/.test(rawSha) ? rawSha.slice(0, 7).toLowerCase() : '';
const rawBranch = (process.env.WORKERS_CI_BRANCH || process.env.CF_PAGES_BRANCH || process.env.GITHUB_REF_NAME || gitOut(['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
const GIT_BRANCH = /^[0-9A-Za-z._/-]{1,64}$/.test(rawBranch) && rawBranch !== 'HEAD' ? rawBranch : '';
// Untagged cycle milestones and preview branches carry local notes without individual GitHub release tags.
// Keep the whole cycle available in the offline picker on both v2.0 and main.
const NOTE_REF = GIT_BRANCH || 'main';
const VER_TAG = RELEASE_TAGS[VERSION] || 'v'+VERSION;
const VER_TAGGED = gitOut(['cat-file', '-t', `${VER_TAG}:CHANGELOG.zh-CN.md`]) === 'blob';
const UNTAGGED_NOTES = ['1.5.0','1.6.0','1.7.0','1.8.0','1.9.0','2.0.0','2.1.0','2.2.0'];
const PREVIEWS = [...UNTAGGED_NOTES, ...(!process.env.VERSION && (GIT_BRANCH === 'v2.0' || !VER_TAGGED) ? [VERSION] : [])];
const BUILD_ID = String(process.env.BUILD_VERSION || (BRANCH_VERSION ? (GIT_SHA ? `${BRANCH_VERSION}+${GIT_SHA}` : BRANCH_VERSION) : (GIT_SHA ? `${VERSION}+${GIT_SHA}` : VERSION))).trim();
if (!/^[0-9A-Za-z._+-]{1,64}$/.test(BUILD_ID)) die(`BUILD_VERSION '${BUILD_ID}' has invalid characters`);
const BUILD_TS = process.env.BUILD_TS !== undefined ? Number(process.env.BUILD_TS) : Math.floor(Date.now() / 1000);
if (!Number.isFinite(BUILD_TS) || BUILD_TS < 0) die(`BUILD_TS '${process.env.BUILD_TS}' is not a valid timestamp`);
const CACHE_VERSION = (BUILD_ID === VERSION || BUILD_ID.startsWith(`${VERSION}+`) ? BUILD_ID : `${VERSION}-${BUILD_ID}`).replace(/[^0-9A-Za-z._-]/g, '-');
const BRANCH_NOTE = String(BRANCH_VERSION ? process.env.BRANCH_NOTE || '' : '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120);

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'site'), OUT, { recursive: true });
if (fs.existsSync(path.join(OUT, 'index.html'))) die('site/index.html must not exist: the page is assembled from src/');
// The page and the translations ship with labels shrunk to short ids (docs/adr/0003-translations-by-label.md).
const D = require('./lib/dict');
const { html: page0, dicts } = shipped(Object.fromEntries(D.langs().map((l) => [l, D.read(l).dict])));
fs.writeFileSync(path.join(OUT, 'index.html'), page0);
for (const [lang, dict] of Object.entries(dicts)) fs.writeFileSync(path.join(OUT, 'i18n', `${lang}.js`), D.format(lang, '', dict));

for (const f of ['index.html', 'sitemap.xml', 'llms.txt', 'sw.js']) {
  const p = path.join(OUT, f);
  fs.writeFileSync(
    p,
    fs.readFileSync(p, 'utf8')
      .replaceAll('__VERSION__', VERSION)
      .replaceAll('__UPSTREAM_VERSION__', UPSTREAM_VERSION)
      .replaceAll('__BUILD_DATE__', BUILD_DATE)
      .replaceAll('__BRANCH_VERSION__', BRANCH_VERSION)
      .replaceAll('__BUILD_ID__', BUILD_ID)
      .replaceAll('__BUILD_TS__', String(Math.floor(BUILD_TS)))
      .replaceAll('__CACHE_VERSION__', CACHE_VERSION)
  );
}

// The federation server registry, as one static same-origin file (docs/FEDERATION-PROTOCOL.md 11.3). Built in Node
// so the build needs no Go; CI checks it matches `relay build-servers-json` byte for byte.
require('./registry').build(path.join(ROOT, 'federation', 'servers'), path.join(OUT, 'federation', 'servers.json'));
fs.writeFileSync(path.join(OUT, 'federation', 'relay.json'), JSON.stringify(relayFeed()) + '\n');
// The authority file (docs/FEDERATION-PROTOCOL.md 11.5): bans and the oldest relay allowed, signed with AUTHORITY_KEY
// (the release workflow's secret). Without the key the inputs are still checked, and no file is written.
try { require('./authority').build(OUT, VERSION); } catch (e) { if (e instanceof require('./authority').Fault) die(e.message); throw e; }

/* The relay's update feed (docs/RELAY.md "Update notices"): relays read it beside servers.json; the game page never
   asks for it. The relay ships with every release, so its newest version is the game's. A release that fixes a relay
   security issue sets package.json "relaySecurity" to its own version (the release skill): it is marked security, and
   relays older than relaySecurity hear "security" until they update, whatever came after it. */
function relayFeed() {
  const sec = PKG.relaySecurity;
  if (sec !== undefined && (typeof sec !== 'string' || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(sec))) die(`package.json relaySecurity '${sec}' is not a version x.y.z`);
  const m = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8').match(new RegExp(`^## \\[${VERSION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\] — (\\d{4}-\\d{2}-\\d{2})`, 'm'));
  const f = { v: 1, version: VERSION, released: m ? m[1] : BUILD_DATE, security: sec === VERSION,
    notes: PREVIEWS.includes(VERSION)?`https://github.com/isyekong/seriesoftubes/blob/${NOTE_REF}/CHANGELOG.md`:`https://github.com/isyekong/seriesoftubes/releases/tag/${RELEASE_TAGS[VERSION] || 'v'+VERSION}` };
  if (sec) f.minSafe = sec;
  return f;
}

// Release notes for this version, baked into the page ("What's new") and published as version.json so
// open games can spot a newer release.
const release = require('./cn-release');
const {locales,announce} = release.playerNotes(VERSION), archive = release.archive(VERSION,Math.max(5,UNTAGGED_NOTES.length+2));
if (process.env.REQUIRE_NOTES === '1') release.body(VERSION); // GitHub requires both full logs.
const notes = JSON.stringify(locales.en || []);
const page = path.join(OUT, 'index.html'), PH = '/*__RELEASE_NOTES__*/[]', html = fs.readFileSync(page, 'utf8');
if (!html.includes('/*__NOTE_ARCHIVE__*/{}') || !html.includes('/*__LOCALE_NOTES__*/{}')) die('localized notes placeholder missing from the page');
if (!html.includes('/*__ANNOUNCE_NOTES__*/false')) die('release announcement placeholder missing from the page');
if (!html.includes(PH)) die('release-notes placeholder missing from the page');
// Function replacer: no $& / $$ expansion. Escape "<" so a note can never close the <script>.
// This edition only ships reviewed player copy. Older page templates also have a story slot.
const story = '[]', PS = '/*__RELEASE_STORY__*/[]';
if (!html.includes(PS)) die('release-story placeholder missing from the page');
const withNotes=html.replace('/*__ANNOUNCE_NOTES__*/false',String(announce))
  .replace('/*__NOTE_PREVIEWS__*/[]', () => JSON.stringify(PREVIEWS))
  .replace("/*__NOTE_REF__*/'v2.0'", () => JSON.stringify(NOTE_REF))
  .replace('/*__RELEASE_TAGS__*/{}', () => JSON.stringify(RELEASE_TAGS));
fs.writeFileSync(page, withNotes.replace('/*__NOTE_ARCHIVE__*/{}', () => JSON.stringify(archive).replace(/</g, '\\u003c')).replace('/*__LOCALE_NOTES__*/{}', () => JSON.stringify(locales).replace(/</g, '\\u003c')).replace(PH, () => notes.replace(/</g, '\\u003c')).replace(PS, () => story.replace(/</g, '\\u003c')));
// Minified once its text is final (the notes above went into comment placeholders), so the CSP hashes what ships.
fs.writeFileSync(page, require('./lib/minify').minifyPage(fs.readFileSync(page, 'utf8')));
// Last change to the page: its Content Security Policy, with the hashes of its finished inline scripts.
fs.writeFileSync(page, require('./lib/csp').withCsp(fs.readFileSync(page, 'utf8')));
fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({
  version: VERSION,
  upstream: UPSTREAM_VERSION,
  repo: 'https://github.com/isyekong/seriesoftubes',
  upstreamRepo: 'https://github.com/fjaeckel/seriesoftubes',
  branch: BRANCH_VERSION,
  commit: GIT_SHA,
  gitBranch: GIT_BRANCH,
  build: BUILD_ID,
  buildTs: Math.floor(BUILD_TS),
  date: BUILD_DATE,
  branchNote: BRANCH_NOTE,
  announce,
  notes: JSON.parse(notes),
  locales,
  story: JSON.parse(story),
}, null, 2) + '\n');

// Nothing may ship half-stamped.
const left = [];
const scan = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) scan(p);
  else if (/__VERSION__|__UPSTREAM_VERSION__|__BUILD_DATE__|__BRANCH_VERSION__|__BUILD_ID__|__BUILD_TS__|__CACHE_VERSION__/.test(fs.readFileSync(p, 'latin1'))) left.push(path.relative(OUT, p));
} };
scan(OUT);
if (left.length) die(`unreplaced placeholders left in ${left.join(', ')}`);
console.log(`Built Series of Tubes ${VERSION} (upstream ${UPSTREAM_VERSION}) [${BUILD_ID}] (${BUILD_DATE}) into ${path.relative(ROOT, OUT) || OUT}/`);
