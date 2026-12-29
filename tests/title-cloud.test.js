const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('a cold title with no local saves shows a late cloud list without closing a dialog', async () => {
  const { dom, ev, errors } = load();
  const w = dom.window, d = w.document;
  const slots = Array.from({ length: 4 }, (_, i) => ({
    slotId: 'wan' + i, name: 'Backbone ' + i, day: 4, asn: 211210 + i, rev: 3, updatedAt: Date.now() - 10000 * i,
  }));
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  w.__TUBES_CLOUD_TEST__ = true;
  w.fetch = async url => {
    if (url === '/api/auth/me') return Response.json({ user: { id: '1', displayName: 'Test' } });
    assert.equal(url, '/api/saves');
    await pending;
    return Response.json({ slots });
  };
  const title = d.querySelector('h1');
  const boot = w.eval('cloudBoot()');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(d.querySelector('#cloudTitleBar .ctag.ok'), null);
  release();
  await boot;
  assert.equal(d.querySelector('h1'), title, 'no page redraw');
  assert.equal(d.querySelectorAll('#slotList .cloud-only').length, 4);
  assert.ok(!d.querySelector('#slotList').closest('[hidden]'));
  assert.equal(d.querySelector('#cloudTitleBar .ctag.ok'), null, 'cloud-only progress is not synced locally');
  const resume = d.querySelector('#titleResume button');
  resume.focus();
  ev('slotRefresh()');
  assert.equal(d.activeElement, resume, 'a heartbeat keeps keyboard focus on an unchanged save');
  ev('CLOUD.user=null;CLOUD.slots=[];cloudRefreshUi()');
  assert.equal(d.querySelectorAll('.cloud-only').length, 0);
  assert.deepEqual(errors, []);
});

test('offline startup retries the account and save list when connectivity returns', async () => {
  const { ev, dom, errors } = load();
  const w = dom.window, calls = [];
  w.__TUBES_CLOUD_TEST__ = true;
  w.fetch = async url => {
    calls.push(url);
    if (calls.length === 1) throw new TypeError('offline');
    return Response.json(url === '/api/saves'
      ? { slots: [{ slotId: 'wan', name: 'Fibre', day: 7, rev: 1, updatedAt: 5 }] }
      : { user: { id: 'test', displayName: 'Tester' } });
  };
  await w.eval('cloudBoot()');
  assert.equal(ev('CLOUD.offline'), true);
  w.dispatchEvent(new w.Event('online'));
  await w.eval('CLOUD.boot');
  assert.deepEqual(calls, ['/api/auth/me', '/api/auth/me', '/api/saves']);
  assert.match(w.document.querySelector('#cloudTitleBar').textContent, /Tester/);
  assert.match(w.document.querySelector('#slotList').textContent, /Fibre/);
  assert.deepEqual(errors, []);
});

test('the title never reports synced with a pending change, conflict, or failed refresh', () => {
  const { ev, errors } = load();
  ev("CLOUD.ready=true;CLOUD.user={id:'test',displayName:'Tester'};CLOUD.slots=[{slotId:'wan',rev:1}];slotIdxPut([{id:'wan',name:'Fibre',day:1,at:10000}]);cloudSlotMetaSet('wan',{userId:'test',rev:1,syncedAt:10000})");
  assert.match(ev('cloudTitleStatus()'), /ctag ok/);
  ev("cloudSlotMetaSet('wan',{userId:'test',rev:1,syncedAt:100})");
  assert.match(ev('cloudTitleStatus()'), /Unsynced/);
  ev("CLOUD.slots[0].rev=2");
  assert.match(ev('cloudTitleStatus()'), /Conflict/);
  ev("CLOUD.lastErr='Refresh failed'");
  assert.match(ev('cloudTitleStatus()'), /Refresh failed/);
  assert.deepEqual(errors, []);
});

test('the cloud list arriving in the middle of network setup does not discard a name or ASN', () => {
  const { ev, dom, errors } = load();
  const d = dom.window.document;
  d.querySelector('.tbuild').click();
  for(const [id, value] of [['nmIn', 'Fibre Force'], ['asnIn', '201917']]){
    const input = d.getElementById(id);
    input.value = value;
    input.dispatchEvent(new dom.window.Event('input'));
  }
  ev("CLOUD.user={id:'x',displayName:'User'};CLOUD.slots=[{slotId:'wan',name:'Cloud',day:2}];cloudRefreshUi()");
  assert.equal(d.getElementById('nmIn').value, 'Fibre Force');
  d.querySelector('.tgo button').click();
  d.querySelector('.tback').click();
  assert.equal(d.getElementById('asnIn').value, '201917');
  assert.equal(d.getElementById('nmIn').value, 'Fibre Force');
  assert.deepEqual(errors, []);
});

test('the lobby starts a compatible game explicitly and never silently starts solo on an empty picker', () => {
  const { ev, dom, errors } = load();
  const d = dom.window.document;
  ev("FU.can=true;FS.srvs=[];FS.fetched=true;FS.failed=false;showTitle()");
  d.querySelector('#titlePlay').click();
  d.querySelector('[data-act=titleOnlineNew]').click();
  d.querySelector('.tgo button').click();
  assert.equal(ev("UI.tstep"), 'server');
  assert.equal(ev('UI.mods.length'), 0);
  d.querySelector('.tgo button').click();
  assert.equal(ev('S'), null);
  assert.equal(ev("!!UI.pendGame"), false);
  assert.ok(d.querySelector('#fsUrl'));
  d.querySelector('.tback').click();
  d.querySelector('.tback').click();
  assert.ok(d.querySelector('#lobbyNetworks'));
  assert.equal(ev('UI.onlineSetup'), null);
  d.querySelector('.tback').click();
  assert.ok(d.querySelector('#titlePlay'));
  assert.deepEqual(errors, []);
});

test('official setup signs in before creating a network and returns to the selected server without auto-start', async () => {
  const { dom, ev, errors } = load();
  const w = dom.window, d = w.document;
  w.fetch = async url => Response.json(url === '/api/auth/login' ? {
    user: { id: 'mock', username: 'tester', displayName: 'Tester' },
  } : { slots: [] });
  ev("CLOUD.ready=true;FU.can=true;FS.srvs=[];FS.fetched=true;FS.failed=false;showTitle()");
  const click = sel => d.querySelector(sel).click();
  click('#titlePlay');
  click('[data-act=titleOnlineNew]');
  click('.tgo button');
  const input = d.getElementById('fsUrl');
  input.value = 'wss://example.org/fed';
  ev("FED_SITE.info={url:'wss://example.org/fed'}");
  input.dispatchEvent(new w.Event('input'));
  assert.equal(d.getElementById('titleServerNext').disabled, false);
  click('#titleServerNext');
  assert.ok(d.getElementById('clUser'));
  click('[data-act=cloudAuthTab][data-args*=register]');
  assert.ok(d.getElementById('clEmail'));
  click('[data-act=cloudClose]');
  assert.equal(ev('CLOUD.afterAuth'), null);
  assert.equal(ev('S'), null);
  click('#titleServerNext');
  assert.equal(d.getElementById('clEmail'), null, 'canceling registration clears that tab on re-entry');
  d.getElementById('clUser').value = 'tester';
  d.getElementById('clPass').value = 'sample-only';
  await w.eval('ACT.cloudAuthSubmit({})');
  assert.equal(ev('CLOUD.afterAuth'), null);
  assert.equal(ev('UI.tstep'), 'server');
  assert.equal(ev('fsSel()'), 'wss://example.org/fed');
  assert.equal(ev('S'), null);
  assert.equal(ev('!!UI.pendGame'), false);
  assert.equal(d.getElementById('titleServerNext').textContent, ev("tr('title.ready_join')"));
  assert.deepEqual(errors, []);
});

test('an offline lobby retries the registry and updates the selected server when another tab signs in', async t => {
  const { fedPage, advanceUntil, SERVERS_JSON, URL1 } = require('./helpers/fed');
  const page = fedPage({ registry: SERVERS_JSON });
  const { w, ev, errors } = page, d = w.document;
  t.after(() => w.close());
  Object.defineProperty(w.navigator, 'onLine', { configurable: true, value: false });
  ev("CLOUD.ready=true;FU.can=true;FS.srvs=[];FS.fetched=true;FS.failed=true;titleLobby();titleOnlineNew();titleStep('server')");
  assert.ok(d.getElementById('titleServerNext').disabled);
  Object.defineProperty(w.navigator, 'onLine', { configurable: true, value: true });
  w.dispatchEvent(new w.Event('online'));
  assert.ok(await advanceUntil(page, () => !ev('FS.busy') && !!d.querySelector('.fs-srv')));
  assert.equal(ev('fsSel()'), URL1);
  ev("FED_SITE.info={url:fsSel()};fsPaint()");
  const button = d.getElementById('titleServerNext');
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, ev("tr('mpentry.login')"));
  ev("cloudSetUser({id:'x',displayName:'Tester'});cloudRefreshUi(true)");
  assert.equal(button.textContent, ev("tr('title.ready_join')"));
  assert.equal(ev('S'), null);
  assert.deepEqual(errors, []);
});

test('the lobby checks old saves without starting solo and can open a compatible existing network', async () => {
  const { ev, dom, errors } = load();
  const d = dom.window.document;
  ev("FU.can=true;ACT.modeSet({m:'sandbox'});ACT.start({});ACT.toTitle();titleLobby()");
  assert.ok(d.querySelector('.lobby-network').textContent.includes(ev("tr('title.solo_only')")));
  d.querySelector('.lobby-network').click();
  assert.equal(ev('S'), null);
  assert.ok(d.querySelector('[data-fu=blocked] [data-act=titleCopy]'));
  d.querySelector('[data-fu=blocked] .fu-back').click();
  ev("const list=slotIdx();delete list[0].multi;list[0].mode='normal';slotIdxPut(list);titleLobbyRefresh()");
  assert.equal(d.querySelector('.lobby-network').disabled, false);
  d.querySelector('.lobby-network').click();
  assert.equal(ev('S'), null);
  assert.ok(d.querySelector('[data-fu=blocked] [data-act=titleCopy]'));
  d.querySelector('[data-fu=blocked] .fu-back').click();
  assert.equal(d.getElementById('lobbyNetworks').hasAttribute('aria-busy'), false);
  ev("showTitle();ACT.modeSet({m:'normal'});UI.mods=[];ACT.start({});ACT.toTitle();titleLobby()");
  d.querySelector('.lobby-network:not(:disabled)').click();
  assert.ok(ev('UI.started'));
  assert.equal(ev('UI.fu.v'), 'join');
  assert.equal(ev('!!S.fed?.on'), false);
  assert.deepEqual(errors, []);
});
