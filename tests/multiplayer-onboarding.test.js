// A same-origin official relay, with both the account API and the game network simulated locally.
const test = require('node:test');
const assert = require('node:assert/strict');
const { fedPage, advanceUntil, settle, key, URL1, SERVERS_JSON } = require('./helpers/fed');

async function lobby(t) {
  const p = fedPage({ lang: 'zh', registry: SERVERS_JSON, url: URL1.replace(/^wss:/, 'https:').replace(/\/fed$/, '/') });
  t.after(() => p.dom.window.close());
  const { ev, net, w } = p;
  const relay = net.node(URL1), networks = [], released = [];
  let user = null;
  w.__TUBES_CLOUD_TEST__ = true;
  w.fetch = async (path, options) => {
    if (path === '/api/auth/login') user = { id: 'mock-demo-player', username: 'mock_demo', displayName: '演示玩家' };
    if (path.startsWith('/api/auth/')) return Response.json({ user, configured: true });
    if (path === '/api/saves') return Response.json({ slots: [] });
    if (path === '/api/mp/my-networks') return Response.json({
      configured: true, networks, activeCount: networks.filter(n => n.active).length, maxNetsPerUser: 5
    });
    if (path === '/api/mp/unbind') {
      const { pubKey } = JSON.parse(options.body);
      released.push(pubKey);
      networks.find(n => n.pubKey === pubKey).active = false;
      return Response.json({ ok: true });
    }
    if (path === '/api/mp/info') return Response.json({ configured: false });
    return Response.json({});
  };
  const find = sel => w.document.querySelector('#modalCard ' + sel);
  const click = sel => {
    const b = find(sel);
    assert.ok(b && !b.disabled, 'expected an enabled ' + sel);
    b.click();
  };
  const login = async () => {
    ev("$('clUser').value='mock_demo';$('clPass').value='fake-local-only'");
    click('[data-act=cloudAuthSubmit]');
    assert.ok(await advanceUntil(p, () => ev('!!CLOUD.user && !CLOUD.authBusy')));
  };
  await ev('cloudBoot()');
  ev("UI.nm='Demo A';ACT.start({});ACT.fuOpen({v:'join'})");
  const join = '[data-act="fuJoin"][data-args*="relay.example.net"]';
  assert.ok(await advanceUntil(p, () => find(join)));
  click(join);
  assert.ok(await advanceUntil(p, () => find('#clUser')));
  assert.equal(ev('CLOUD.afterAuth?.act'), 'fuJoin');
  return { ...p, find, click, login, relay, networks, released };
}

for (const other of [false, true]) {
  test('cancel joining, then log in from the menu on ' + (other ? 'another save' : 'the same save'), async t => {
    const { ev, find, click, login, errors } = await lobby(t);
    const slot = ev('UI.slot');
    click('[data-act=cloudClose]');
    assert.equal(ev('CLOUD.afterAuth'), null);
    assert.ok(find('[data-fu=confirm]'), 'cancel returns to the chosen server');
    if (other) {
      ev("ACT.toTitle();UI.nm='Demo B';ACT.start({})");
      assert.notEqual(ev('UI.slot'), slot);
    }
    ev('ACT.menu({})');
    click('[data-act=cloudOpen]');
    await login();
    assert.equal(find('[data-fu=confirm]'), null);
    assert.equal(ev('!!S.fed?.on'), false);
    assert.deepEqual(errors, []);
  });
}

test('changing saves before answering the log-in prompt drops the intent', async t => {
  const { ev, errors } = await lobby(t);
  ev("ACT.toTitle();UI.nm='Demo B';ACT.start({})");
  assert.equal(ev('CLOUD.afterAuth'), null);
  assert.equal(ev('!!S.fed?.on'), false);
  assert.deepEqual(errors, []);
});

test('official multiplayer waits for confirmation on the original save after login', async t => {
  const p = await lobby(t);
  const { ev, find, click, login, errors } = p;
  const slot = ev('UI.slot');
  await login();
  const panel = find('[data-fu=confirm]');
  assert.ok(panel);
  assert.match(panel.textContent, /Demo A/);
  assert.equal(JSON.parse(find('[data-act=fuJoin][data-args*=confirm]').dataset.args).url, URL1);
  assert.ok(panel.textContent.includes('Packet Lunch'));
  assert.ok(panel.textContent.includes(ev("tr('fedui.visible_here')")));
  assert.equal(ev('CLOUD.afterAuth'), null);
  assert.equal(ev('UI.slot'), slot);
  assert.equal(ev('!!S.fed?.on'), false);
  click('[data-act=fuJoin][data-args*=confirm]');
  assert.ok(await advanceUntil(p, () => ev("fedStatus().state==='connected'")));
  assert.equal(ev('S.fed.servers[0]'), URL1);
  assert.deepEqual(errors, []);
});

test('a pending official connection can be cancelled without a success message or a retry', async t => {
  const p = await lobby(t);
  const { ev, click, login, relay, net, errors } = p;
  relay.mute = true;
  await login();
  click('[data-act=fuJoin][data-args*=confirm]');
  assert.ok(await advanceUntil(p, () => ev("!!$('modalCard').querySelector('[data-act=fuLeave]')")));
  assert.ok(ev("$('modalCard').textContent.includes(tr('fedui.site_pending'))"));
  assert.equal(ev('!!FU.msg?.joinedUrl'), false);
  click('[data-act=fuLeave]');
  net.advance(60000);
  await settle();
  assert.equal(ev("fedStatus().state"), 'off');
  assert.equal(net.opened.length, 1);
  assert.deepEqual(errors, []);
});

test('server rejection returns to confirmation without claiming a slot, and release requires consent', async t => {
  const p = await lobby(t);
  const { ev, click, login, find, relay, networks, released, errors } = p;
  await login();
  const take = relay.take.bind(relay);
  relay.take = (ws, text) => {
    const frame = JSON.parse(text);
    if (frame.m !== 'auth') return take(ws, text);
    for (let i = 0; i < 5; i++) networks.push({ netName: 'Other ' + i, asn: 65000 + i, pubKey: 'old' + i, active: true });
    relay.send(ws, { m: 'err', id: frame.id, code: 'too_many' });
  };
  click('[data-act=fuJoin][data-args*=confirm]');
  assert.ok(await advanceUntil(p, () => ev("UI.fu?.cut==='max_nets' && fuSlotsFull()")));
  assert.equal(ev('!!S.fed?.on'), false);
  assert.equal(find('[data-act=fuJoin]'), null);
  assert.equal(ev('!!FU.msg?.joinedUrl'), false);
  click('[data-act=fuOpen][data-args*=bindings]');
  click('[data-act=fuUnbind]');
  assert.deepEqual(released, []);
  click('[data-act=fuUnbind][data-args*=cancel]');
  assert.deepEqual(released, []);
  click('[data-act=fuUnbind]');
  click('.asking [data-act=fuUnbind]');
  assert.ok(await advanceUntil(p, () => ev('fuAccount()?.activeCount===4')));
  assert.deepEqual(released, ['old0']);
  assert.equal(ev('!!S.fed?.on'), false);
  click('[data-act=fuOpen][data-args*=confirm]');
  assert.ok(find('[data-act=fuJoin][data-args*=confirm]'));
  assert.equal(ev('!!S.fed?.on'), false);
  assert.deepEqual(errors, []);
});

test('a resumed official save can reconnect while active, but a released slot stays offline', async t => {
  const p = await lobby(t);
  const { ev, click, login, relay, net, networks, errors } = p;
  await login();
  click('[data-act=fuJoin][data-args*=confirm]');
  assert.ok(await advanceUntil(p, () => ev("fedStatus().state==='connected'")));
  networks.push({ pubKey: ev('S.fed.key.pub'), active: true });
  ev('fedStop();fedWake()');
  assert.ok(await advanceUntil(p, () => ev("fedStatus().state==='connected'")));
  assert.equal(net.opened.length, 2);
  networks[0].active = false;
  const socket = [...relay.socks][0];
  socket.onclose({ code: 1008, reason: 'kicked' });
  net.advance(60000);
  await settle();
  assert.equal(ev('fedStatus().servers[0].cut'), 'paused');
  assert.equal(net.opened.length, 2);
  ev('fedStop();fedWake()');
  assert.ok(await advanceUntil(p, () => ev("fedStatus().servers[0]?.cut==='unbound'")));
  assert.equal(net.opened.length, 2);
  click('[data-act=fuJoin]');
  assert.equal(net.opened.length, 2);
  click('[data-act=fuJoin][data-args*=confirm]');
  assert.ok(await advanceUntil(p, () => ev("fedStatus().state==='connected'")));
  assert.equal(net.opened.length, 3);
  assert.deepEqual(errors, []);
});

test('restored cloud servers are offered only for that save and require confirmation before dialing', async t => {
  const p = await lobby(t);
  const { ev, click, login, net, find, errors } = p;
  await login();
  click('[data-act=fuClose]');
  const url = 'wss://private.example.org/fed';
  net.node(url, { server: key('restored-relay').pub });
  const mockFetch = p.w.fetch, slot = ev('UI.slot');
  const remote = ev('packSave(S)');
  remote.fed = { ...ev('fedNewState()'), on: true, servers: [url, 'invalid', url] };
  p.w.fetch = async (path, options) => path === '/api/saves/' + slot && !options.method
    ? Response.json(remote, { headers: { 'x-sot-rev': '1' } })
    : mockFetch(path, options);
  assert.equal((await ev('cloudDownload(UI.slot)')).ok, true);
  assert.equal(ev('S.fed.on'), false);
  ev("ACT.fuOpen({v:'join'})");
  assert.ok(await advanceUntil(p, () => find('[data-act=fuJoin][data-args*=private]')));
  assert.equal(ev('fuRestored().length'), 1);
  click('[data-act=fuJoin][data-args*=private]');
  assert.ok(find('[data-fu=confirm]'));
  assert.equal(net.opened.length, 0);
  click('[data-act=fuJoin][data-args*=confirm]');
  assert.ok(await advanceUntil(p, () => ev("fedStatus().state==='connected'")));
  assert.deepEqual(net.opened, [url]);
  assert.equal(ev('fuRestored().length'), 0);
  click('[data-act=fuLeave]');
  assert.equal(ev('S.fed.on'), true);
  click('[data-act=fuPauseGo]');
  assert.equal(ev('S.fed.pausedUrl'), url);
  ev("ACT.fuOpen({v:'join'})");
  assert.ok(find('[data-act=fuJoin][data-args*=private]'));
  assert.deepEqual(errors, []);
});
