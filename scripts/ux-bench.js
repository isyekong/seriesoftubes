#!/usr/bin/env node
// Browser input benchmark for two built releases. See docs/ux-performance.md.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { parseArgs } = require('node:util');
const { chromium } = require('playwright-core');

const { values: options } = parseArgs({ options: {
  base: { type: 'string' }, head: { type: 'string', default: '_site' },
  steps: { type: 'string', default: '8' }, recheck: { type: 'string', default: '0' },
  runs: { type: 'string', default: '20' }, profiles: { type: 'string', default: 'desktop,phone' },
  only: { type: 'string', default: 'drag,panel,tabs,heap' }, out: { type: 'string' }, chrome: { type: 'string' },
} });
const profiles = {
  desktop: { width: 1440, height: 900, density: 1, touch: false, cpu: 1 },
  phone: { width: 390, height: 844, density: 3, touch: true, cpu: 4 },
};
const runs = Number(options.runs), only = new Set(options.only.split(','));
const steps = Number(options.steps), recheck = Number(options.recheck);
const selected = [...new Set(options.profiles.split(','))];
if (!options.base || !Number.isInteger(runs) || runs < 1 || selected.some(k => !Object.hasOwn(profiles, k))
    || !Number.isInteger(steps) || steps < 4 || steps > 10 || !Number.isInteger(recheck) || recheck < 0
    || [...only].some(k => !['drag', 'panel', 'tabs', 'heap'].includes(k))) {
  throw new Error('Usage: node scripts/ux-bench.js --base DIR --head DIR [--runs 20] [--profiles desktop,phone] [--only drag,panel,tabs,heap] [--steps 8] [--recheck 5] [--out results.json]');
}
const root = 'https://ux-bench.test/', park = 'https://park.test/';
const save = fs.readFileSync(path.join(__dirname, '../tests/fixtures/huge-network.json'), 'utf8');
const hash = data => createHash('sha256').update(data).digest('hex');
const builds = Object.fromEntries(['base', 'head'].map(k => {
  const dir = path.resolve(options[k]);
  return [k, { dir, html: hash(fs.readFileSync(path.join(dir, 'index.html'))) }];
}));
const percentile = (a, p) => [...a].sort((x, y) => x - y)[Math.ceil(a.length * p) - 1];
function summarize(rows) {
  const result = {};
  for (const key of Object.keys(rows[0])) {
    const a = rows.flatMap(r => r[key]);
    result[key] = { n: a.length, p50: +percentile(a, .5).toFixed(2), p95: +percentile(a, .95).toFixed(2) };
  }
  return result;
}

// Keep the production frame loop, workers and autosave. Only the game clock is paused.
async function open(browser, profile, build) {
  const { width, height, density, touch, cpu } = profile;
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: density, isMobile: touch, hasTouch: touch,
    locale: 'zh-CN', serviceWorkers: 'block',
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.href === park) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Break</title>' });
    if (url.origin !== new URL(root).origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { configured: false, user: null, slots: [] } });
    const file = path.resolve(build.dir, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(build.dir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ path: file });
  });
  await context.routeWebSocket('**/*', socket => socket.close());
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && m.text().startsWith('[tubes]')) errors.push(m.text()); });
  await page.addInitScript(data => {
    localStorage.setItem('sot-save-v1', data);
    localStorage.setItem('sot-lang', 'zh');
    localStorage.setItem('sot-seen-version', '1.0.0');
    localStorage.setItem('sot-mute', '1');
  }, save);
  await page.goto(root, { waitUntil: 'load', timeout: 180000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    if (!UI.started || S.home !== 'fra' || UI.speed !== 0) throw new Error('Expected paused Frankfurt save');
    closeModal();
    const c = CITY.fra;
    Object.assign(cam, { x: c.x, y: c.y, z: 4 });
    const b = window.__ux = { lifecycle: [] };
    const next = () => new Promise(resolve => requestAnimationFrame(resolve));
    b.settle = async () => { await next(); await next(); };
    for (const event of ['visibilitychange', 'freeze', 'resume']) {
      document.addEventListener(event, () => b.lifecycle.push(event === 'visibilitychange' ? document.visibilityState : event));
    }
    // Start at a trusted pointer release, before the game's handlers. Require the target control
    // to win a hit test on two consecutive animation frames, including a chance to paint.
    document.addEventListener('pointerup', e => {
      if (!b.armed || !e.isTrusted) return;
      const { tab, resolve, reject } = b.armed;
      b.armed = null;
      const control = tab === 'links' ? 'cust' : 'links', start = e.timeStamp;
      let ready = false;
      function check() {
        const button = document.querySelector(`#panel button[data-act=tab][data-args*="${control}"]`);
        let hit = false;
        if (UI.sel?.id === 'fra' && UI.tab === tab && button && !button.disabled) {
          const rect = button.getBoundingClientRect();
          hit = button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        }
        const ms = performance.now() - start;
        if (hit && ready) { resolve(ms); return; }
        if (ms > 20000) { reject(new Error(`Panel not usable: ${JSON.stringify(UI.sel)} / ${UI.tab} / ${control}`)); return; }
        ready = hit;
        requestAnimationFrame(check);
      }
      requestAnimationFrame(check);
    }, true);
    b.arm = tab => { b.result = new Promise((resolve, reject) => { b.armed = { tab, resolve, reject }; }); };
    // Sample frame intervals only while the camera is changing on a real pan.
    b.pan = () => {
      const times = b.times = [];
      let x = cam.x;
      function frame(t) {
        if (b.times !== times) return;
        if (UI.drag?.mode === 'pan' && cam.x !== x) { times.push(t); x = cam.x; }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    };
    await b.settle();
  });
  const meta = await page.evaluate(() => {
    const x = Math.round(CW / 2), y = Math.round(CH / 2) + 4;
    if (pickCity(x, y)?.id !== 'fra' || document.elementFromPoint(x, y)?.id !== 'map') throw new Error('Cannot select Frankfurt');
    for (let j = -170; j <= 165; j += 20) for (let i = -140; i <= 20; i += 20) {
      const a = x + i, b = y + j;
      if (document.elementFromPoint(a, b)?.id === 'map' && !hitCity(a, b)) {
        return { day: S.day, pops: Object.keys(S.pops).length, links: S.links.length, map: glOn() ? 'WebGL' : '2D',
          city: { x, y }, pan: { x: a, y: b } };
      }
    }
    throw new Error('No drag origin');
  });
  if (cpu !== 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await cdp.send('HeapProfiler.enable');
  if (errors.length) throw new Error(errors.join('; '));
  return { browser, profile, build, context, page, cdp, touch, meta, errors, misses: [] };
}

async function drag({ page, cdp, touch, meta }) {
  const { x, y } = meta.pan;
  const finger = (type, px) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: px === undefined ? [] : [{ x: px, y }],
  });
  await page.evaluate(() => window.__ux.pan());
  if (touch) await finger('touchStart', x);
  else { await page.mouse.move(x, y); await page.mouse.down(); }
  // Out and back over the same 120 CSS pixels. Send sequentially so every move can reach the page.
  for (let i = 1; i <= 2 * steps; i++) {
    const px = x + 120 / steps * Math.min(i, 2 * steps - i);
    if (touch) await finger('touchMove', px);
    else await page.mouse.move(px, y);
  }
  await page.evaluate(() => window.__ux.settle());
  if (touch) await finger('touchEnd'); else await page.mouse.up();
  return page.evaluate(({ x, y }) => {
    const times = window.__ux.times;
    window.__ux.times = null;
    if (times.length < 3 || pickCity(x, y)?.id !== 'fra' || UI.sel) throw new Error(`Pan failed (${times.length} frames)`);
    return times.slice(1).map((v, i) => +(v - times[i]).toFixed(2));
  }, meta.city);
}

async function click({ page, touch }, target, expected) {
  const point = typeof target === 'string' ? await page.locator(target).evaluate(el => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }) : target;
  if (expected) await page.evaluate(k => window.__ux.arm(k), expected);
  if (touch) await page.touchscreen.tap(point.x, point.y); else await page.mouse.click(point.x, point.y);
  if (expected) return page.evaluate(() => {
    if (window.__ux.armed) throw new Error('No pointer release');
    return window.__ux.result;
  });
  await page.evaluate(() => window.__ux.settle());
}

async function memory(game, attempt = 0) {
  const { page, cdp } = game;
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576;
  };
  await page.evaluate(() => { window.__ux.lifecycle = []; });
  const before = await heap();
  // Headless Chromium keeps Playwright tabs visibly focused. Exercise a real hidden → frozen
  // → resumed transition with the back/forward cache. A reload is not a valid sample.
  await page.goto(park, { waitUntil: 'load' });
  // Let the page finish its forced save before attempting to restore it on a slow CPU.
  await page.waitForTimeout(2000);
  await page.goBack({ waitUntil: 'commit' });
  const events = await page.evaluate(async () => {
    if (!window.__ux) return { miss: JSON.stringify(performance.getEntriesByType('navigation')[0]?.notRestoredReasons) || 'unknown' };
    await window.__ux.settle();
    return window.__ux.lifecycle;
  });
  if (events.miss) {
    // A reloaded document has lost all warmed resources. Discard both heap samples and
    // retry from the original fixture in a fresh context. Never count reloads as restores.
    const { misses } = game;
    misses.push(events.miss);
    console.error('Back/forward cache miss', events.miss);
    if (attempt >= 2) throw new Error('Three consecutive back/forward cache misses');
    await game.context.close();
    const fresh = await open(game.browser, game.profile, game.build);
    if (JSON.stringify(fresh.meta) !== JSON.stringify(game.meta)) throw new Error('The retry opened a different map');
    Object.assign(game, fresh, { misses });
    return memory(game, attempt + 1);
  }
  if (events.join(',') !== 'hidden,freeze,resume,visible') throw new Error('Lifecycle events: ' + events);
  const after = await heap();
  return { heapMiB: +after.toFixed(4), deltaMiB: +(after - before).toFixed(4) };
}

async function measure(game, metrics) {
  const row = {};
  if (metrics.has('drag')) row.dragMs = await drag(game);
  if (metrics.has('panel') || metrics.has('tabs')) {
    const panel = await click(game, game.meta.city, 'cust');
    if (metrics.has('panel')) row.panelMs = panel;
    if (metrics.has('tabs')) {
      row.linksMs = await click(game, '#panel button[data-act=tab][data-args*=links]', 'links');
      row.customersMs = await click(game, '#panel button[data-act=tab][data-args*=cust]', 'cust');
    }
    await click(game, '#panel [data-act=closePanel]');
  }
  if (metrics.has('heap')) Object.assign(row, await memory(game));
  const clean = await game.page.evaluate(day => S.day === day && UI.speed === 0 && !UI.sel && !UI.tickErr, game.meta.day);
  if (!clean || game.errors.length) throw new Error('Game state diverged. ' + game.errors.join('; '));
  return row;
}

async function paired(games, profile, count, metrics, checkpoint) {
  const samples = { base: [], head: [] };
  for (let i = 0; i < count; i++) {
    for (const k of (i % 2 ? ['head', 'base'] : ['base', 'head'])) samples[k].push(await measure(games[k], metrics));
    console.error(`${profile} ${i + 1}/${count}`);
    const summary = { base: summarize(samples.base), head: summarize(samples.head) };
    checkpoint({ completed: i + 1, summary, samples });
  }
}

async function main() {
  const executablePath = options.chrome || process.env.PERF_CHROME || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const out = { started: new Date().toISOString(), fixture: hash(save), builds, runs, steps, recheck, only: [...only], results: {} };
  const checkpoint = () => { if (options.out) fs.writeFileSync(options.out, JSON.stringify(out, null, 2) + '\n'); };
  for (const profile of selected) {
    const games = {}, browsers = [];
    try {
      for (const k of ['base', 'head']) {
        const browser = await chromium.launch({ executablePath, ignoreDefaultArgs: ['--disable-back-forward-cache'] });
        browsers.push(browser);
        out.chromium = browser.version();
        games[k] = await open(browser, profiles[profile], builds[k]);
        console.error(profile, k, games[k].meta);
        console.error('warm-up', await measure(games[k], only));
      }
      if (JSON.stringify(games.base.meta) !== JSON.stringify(games.head.meta)) throw new Error('Different map or input target between builds');
      const batch = out.results[profile] = { profile: profiles[profile], ...games.base.meta,
        misses: { base: games.base.misses, head: games.head.misses } };
      await paired(games, profile, runs, only, partial => { Object.assign(batch, partial); checkpoint(); });
      console.error(JSON.stringify(batch.summary));
      const slow = Object.entries(batch.summary.head).filter(([k]) => k.endsWith('Ms')).sort((a, b) => b[1].p95 - a[1].p95)[0];
      if (recheck && slow) {
        const key = slow[0], task = key === 'dragMs' ? 'drag' : key === 'panelMs' ? 'panel' : 'tabs';
        await paired(games, profile + '-' + task, recheck, new Set([task]), partial => {
          batch.recheck = { key, ...partial };
          checkpoint();
        });
        console.error('recheck', key, JSON.stringify(batch.recheck.summary));
      }
    } finally {
      for (const b of browsers) await b.close();
    }
  }
  if (!options.out) console.log(JSON.stringify(out, null, 2));
}
main().catch(e => { console.error(e); process.exitCode = 1; });
