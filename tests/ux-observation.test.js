const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '../docs/ux-observation/index.html'), 'utf8');
function observation(t) {
  const dom = new JSDOM(html, { runScripts: 'dangerously' });
  t.after(() => dom.window.close());
  const w = dom.window;
  const $ = id => w.document.getElementById(id);
  const select = (id, index) => {
    $(id).selectedIndex = index;
    $(id).dispatchEvent(new w.Event('change', { bubbles: true }));
  };
  let now = 100;
  w.performance.now = () => now;
  const start = () => {
    $('consent').click();
    $('start').click();
    assert.equal($('running').hidden, false);
  };
  const stop = seconds => {
    now += seconds * 1000;
    $('stop').click();
  };
  const read = () => JSON.parse(w.eval('JSON.stringify(summary())'));
  return { w, $, select, start, stop, read };
}

test('the offline observation sheet offers twelve scripts without storage, network calls, text entry or automatic recording', t => {
  const { w, $, select, read } = observation(t);
  const d = w.document;
  assert.match(d.querySelector('[http-equiv]').content, /connect-src 'none'/);
  assert.equal(d.querySelector('[src], [href], textarea, form, input:not([type=checkbox])'), null);
  assert.doesNotMatch(html, /localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|document\.cookie/);
  assert.equal($('consent').checked, false);
  assert.equal($('start').disabled, true);
  $('start').click();
  assert.equal($('running').hidden, true);
  const scripts = new Set();
  for (let group = 0; group < 3; group++) {
    for (let task = 0; task < 4; task++) {
      select('group', group);
      select('task', task);
      scripts.add($('script').textContent);
      assert.equal($('guide').open, false);
      assert.ok($('criteria').textContent);
    }
  }
  assert.equal(scripts.size, 12);
  assert.deepEqual(read(), []);
});

test('consent is per task, withdrawing discards a running or stopped task, and abandonment needs a stage', t => {
  const { $, start, stop, select, read } = observation(t);
  $('consent').click();
  select('task', 1);
  assert.equal($('start').disabled, true);
  start();
  assert.equal($('version').disabled, true);
  $('more').click();
  $('exit').click();
  assert.equal($('running').hidden, true);
  assert.equal($('download').disabled, true);
  start();
  stop(8);
  select('outcome', 3);
  assert.equal($('record').disabled, true);
  select('stage', 1);
  assert.equal($('record').disabled, false);
  $('exit').click();
  assert.deepEqual(read(), []);
  assert.equal($('consent').checked, false);
  start();
  stop(17);
  select('outcome', 3);
  select('stage', 2);
  $('record').click();
  assert.equal(read()[0].meanSeconds, null);
  assert.deepEqual(read()[0].abandoned, { '读懂报价': 1 });
});

test('local JSON contains only grouped measures, compares versions and excludes abandoned trials from completion times', async t => {
  const { w, $, select, start, stop, read } = observation(t);
  start();
  stop(8);
  select('outcome', 1);
  $('record').click();
  start();
  stop(16);
  select('outcome', 1);
  $('more').click();
  assert.equal($('record').disabled, true, 'missteps cannot be marked first-pass success');
  select('outcome', 2);
  $('record').click();
  start();
  stop(50);
  select('outcome', 3);
  select('stage', 1);
  $('record').click();
  select('version', 1);
  start();
  stop(4);
  select('outcome', 1);
  $('record').click();
  const data = read();
  assert.deepEqual(data[0], {
    group:'新手',task:'继续旧档',version:'改版前',count:3,first:1,firstPercent:33,errors:1,
    completed:2,meanSeconds:12,abandoned:{'找到清单':1}
  });
  assert.equal(data.length, 2);
  assert.equal(data[1].version, '改版后');
  assert.equal(data[1].meanSeconds, 4);
  assert.equal($('totals').children.length, 2);
  let file, download;
  w.Blob = Blob;
  w.URL.createObjectURL = blob => { file = blob; return 'blob:offline'; };
  w.HTMLAnchorElement.prototype.click = function () { download = this.download; };
  $('download').click();
  assert.equal(download, 'ux-summary.json');
  assert.equal(file.type, 'application/json');
  assert.deepEqual(JSON.parse(await file.text()), data);
  w.confirm = () => false;
  $('clear').click();
  assert.equal(read().length, 2);
  w.confirm = () => true;
  $('clear').click();
  assert.deepEqual(read(), []);
  start();
  stop(9);
  select('outcome', 1);
  $('record').click();
  w.dispatchEvent(new w.Event('pagehide'));
  assert.deepEqual(read(), []);
});
