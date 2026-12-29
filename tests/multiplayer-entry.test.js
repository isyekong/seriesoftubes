// Local-only entry flows: no account or relay beyond the fake test network.
const test = require('node:test');
const assert = require('node:assert/strict');
const { fedPage, advanceUntil, settle, URL1, SERVERS_JSON } = require('./helpers/fed');

function entryPage(t) {
  const p = fedPage({ lang: 'zh', registry: SERVERS_JSON, url: URL1.replace(/^wss:/, 'https:').replace(/\/fed$/, '/') });
  const { w, ev } = p, networks = [], saves = new Map(), relay = p.net.node(URL1);
  t.after(() => {
    w.close();
    assert.deepEqual(p.errors, []);
  });
  w.__TUBES_CLOUD_TEST__ = true;
  w.fetch = async url => {
    if (url === '/api/mp/my-networks') return Response.json({
      configured: true, networks, activeCount: networks.filter(n => n.active).length, maxNetsPerUser: 1,
    });
    if (url === '/api/saves') return Response.json({ slots: [] });
    if (saves.has(url)) return Response.json(saves.get(url), { headers: { 'x-sot-rev': '1' } });
    return Response.json({ configured: false });
  };
  ev("FU.can=true;CLOUD.ready=true;CLOUD.auto=false;FS.srvs=[];FS.fetched=true;FS.failed=false;showTitle()");
  const find = sel => w.document.querySelector('#modalCard ' + sel);
  const click = sel => {
    const b = find(sel);
    assert.ok(b && !b.disabled, 'expected enabled ' + sel);
    b.click();
  };
  const wait = async expr => assert.ok(await advanceUntil(p, () => ev(expr)), expr);
  const type = (sel, text) => {
    const b = find(sel);
    b.value = text;
    b.dispatchEvent(new w.Event('input'));
  };
  return { ...p, networks, saves, relay, click, type, find, wait };
}

test('a locked solo network stays intact when copying settings, going back, and starting a fresh network offline', async t => {
  const { ev, click, net, find, wait } = entryPage(t);
  ev("UI.nm='原网络';UI.startCity='ams';UI.tco='boutique';UI.mods=['economics'];ACT.start();S.day=119;S.cash=987654;save(true);ACT.fuEntry()");
  const id = ev('UI.slot'), asn = ev('S.asn');
  assert.ok(find('[data-fu=blocked]'));
  assert.ok(find('.why').textContent.includes(ev('GAME_MOD_NAME.economics')));
  for (let i = 0; i < 2; i++) {
    click('[data-act=titleCopy]');
    assert.equal(find('#nmIn').value, '原网络');
    assert.equal(find('#homeSel').value, 'ams');
    assert.equal(ev('UI.tco'), 'boutique');
    assert.equal(find('#asnIn').value, '');
    assert.equal(ev('UI.mods.length'), 0);
    click('.tgo button');
    assert.equal(ev('UI.slot'), id);
    assert.equal(ev('S.day'), 119);
    assert.equal(ev('fedEligible()'), false);
    if (!i) {
      click('.tback');
      click('.tback');
      assert.ok(find('[data-fu=blocked]'));
    }
  }
  click('[data-act=titleSoloStart]');
  await wait('fedEligible() && UI.started');
  assert.equal(ev('S.name'), '原网络');
  assert.equal(ev('S.home'), 'ams');
  assert.equal(ev('S.rules.preset'), 'oncall');
  assert.equal(ev('S.rules.mods.length'), 0);
  assert.notEqual(ev('UI.slot'), id);
  assert.ok(ev('S.day') <= 1);
  const prior = await ev(`cloudReadLocalJson('${id}')`);
  assert.equal(prior.meta.day, 119);
  assert.equal(prior.meta.cash, 987654);
  assert.equal(prior.meta.asn, asn);
  assert.equal(prior.meta.multi, false);
  assert.deepEqual(net.opened, []);
});

test('official slots are checked before creating a game, including after changing accounts in another tab', async t => {
  const { ev, click, find, type, net, networks, relay, wait } = entryPage(t);
  networks.push({ active: true, pubKey: 'previous', netName: '原网络' });
  ev("cloudSetUser({id:'a'});titleLobby();titleOnlineNew();titleStep('server')");
  type('#fsUrl', URL1);
  await wait('fuSlotsFull(true)');
  click('#titleServerNext');
  assert.ok(find('[data-fu=bindings]'));
  assert.equal(ev('S'), null);
  assert.equal(ev('slotIdx().length'), 0);
  click('.fu-back');
  assert.equal(find('#fsUrl').value, URL1);
  networks.pop();
  ev("cloudSetUser({id:'b'});cloudRefreshUi(true)");
  assert.ok(find('#titleServerNext').disabled);
  await wait("!!fuAccount() && !$('titleServerNext').disabled");
  assert.deepEqual(net.opened, []);
  const take = relay.take.bind(relay);
  relay.take = (ws, text) => {
    if (JSON.parse(text).m === 'auth') networks.push({ active: true, pubKey: ev('S.fed.key.pub') });
    take(ws, text);
  };
  click('#titleServerNext');
  await wait("fedStatus().state==='connected'");
  assert.equal(ev('S.rules.preset'), 'oncall');
  assert.equal(ev('slotIdx().length'), 1);
  await wait('fuAccount()?.activeCount===1');
  assert.ok(find('.fu-quota').textContent.includes(ev("tr('fedui.site_my_nets_title',{cur:1,max:1})")));
  assert.deepEqual(net.opened, [URL1], 'exactly one consent and one connection');
});

test('a blocked legacy cloud save can be reviewed without writing it or abandoning the active local game', async t => {
  const { ev, saves, click, find, wait } = entryPage(t);
  ev("UI.nm='Local';ACT.start();cloudSetUser({id:'a'});CLOUD.slots=[{slotId:'legacy',name:'Old',day:70}];ACT.fuOpen({v:'saves'})");
  const id = ev('UI.slot'), remote = ev('packSave(S)');
  remote.rules = { preset: 'oncall', mods: ['economics'] };
  saves.set('/api/saves/legacy', remote);
  click('.lobby-network[data-args*=legacy]');
  await wait("UI.fu.v==='blocked'");
  assert.equal(ev("slotRaw('legacy')"), null);
  assert.equal(ev('UI.slot'), id);
  click('.fu-back');
  click('.lobby-network[data-args*=legacy]');
  assert.ok(find('[data-act=titleCopy]'));
  assert.equal(ev('UI.slot'), id);
});

test('checking an account from the title lobby returns there, and cancelling a paused retry keeps the same identity', async t => {
  const { ev, click, relay, wait, find, net } = entryPage(t);
  ev('titleLobby()');
  click('[data-act=cloudOpen]');
  click('[data-act=cloudClose]');
  assert.ok(find('#lobbyNetworks'));
  ev(`cloudSetUser({id:'a'});UI.nm='City';ACT.start();ACT.fuEntry({url:'${URL1}'})`);
  await wait("!!fuAccount() && !$('modalCard').querySelector('[data-act=fuJoin]').disabled");
  assert.deepEqual(net.opened, []);
  click('[data-act=fuJoin]');
  await wait("fedStatus().state==='connected'");
  const key = ev('S.fed.key.pub');
  click('[data-act=fuLeave]');
  assert.equal(ev("fedStatus().state"), 'connected');
  click('[data-act=fuPauseGo]');
  assert.equal(ev('S.fed.on'), false);
  assert.equal(ev('S.fed.pausedUrl'), URL1);
  relay.mute = true;
  click('[data-act=fuResume]');
  assert.equal(ev('UI.fu.v'), 'confirm');
  assert.equal(net.opened.length, 1);
  click('[data-act=fuJoin]');
  await wait('!!FU.attempt');
  click('[data-act=fuLeave]');
  assert.equal(ev('S.fed.key.pub'), key);
  assert.equal(ev('S.fed.on'), false);
  assert.equal(ev('S.fed.pausedUrl'), URL1);
  assert.equal(ev('slotIdx()[0].play'), 'paused');
  net.advance(60000);
  await settle();
  assert.equal(net.opened.length, 2);
});

const RANKED = URL1 + '/ranked';
function rankedPage(t) {
  const p = entryPage(t), { ev, w } = p;
  const startBodies = [], paths = [], ranked = [];
  const baseFetch = w.fetch;
  const rankedNode = p.net.node(RANKED, { server: require('./helpers/fed').key('league').pub });
  const take = rankedNode.take.bind(rankedNode);
  rankedNode.take = (ws, text) => {
    const frame = JSON.parse(text);
    if (frame.m === 'auth' && !ranked.length) ranked.push({ pubKey: frame.key, active: true });
    take(ws, text);
  };
  w.fetch = async (url, opts) => {
    paths.push(url);
    if (url === '/api/mp/ranked-start') {
      startBodies.push(JSON.parse(opts.body));
      return Response.json({ ok: true });
    }
    if (url === '/api/mp/my-networks?ranked=1') {
      const pendingNetwork = ranked.length ? undefined : startBodies.at(-1)?.announce.key;
      return Response.json({ configured: true, pendingNetwork, networks: ranked, activeCount: ranked.filter(n => n.active).length, maxNetsPerUser: 1 });
    }
    if (url === '/api/mp/unbind?ranked=1') {
      ranked.find(n => n.pubKey === JSON.parse(opts.body).pubKey).active = false;
      return Response.json({ ok: true });
    }
    return baseFetch(url, opts);
  };
  ev("cloudSetUser({id:'alice'});FED_SITE.info={url:fedSiteOriginUrl(),name:'Casual',online:2,ranked:{url:fedSiteOriginUrl()+'/ranked',name:'Ranked',online:1}};FED_SITE.at=fedNow()");
  return { ...p, startBodies, paths, ranked };
}

test('ranked play checks the opening company, offers a fresh start, and restores only the original room', async t => {
  const { ev, find, click, wait, net, paths, startBodies, networks } = rankedPage(t);
  networks.push({ active: true, pubKey: 'casual' });
  ev("UI.nm='Old';UI.tco='boutique';ACT.start();S.day=47;save(true);ACT.fuEntry({url:fedRankedUrl()})");
  assert.equal(await ev('fedJoinWhy(fedRankedUrl())'), 'rank_blocked');
  assert.equal(find('[data-act=fuJoin]'), null);
  assert.ok(find('[data-act=titleRanked]'));
  click('[data-act=titleRanked]');
  assert.equal(find('#nmIn').value, 'Old');
  assert.equal(ev('UI.tco'), 'global');
  assert.equal(ev('S.day'), 47);
  click('.tback');
  assert.ok(find('[data-fu=confirm]'));
  click('[data-act=titleRanked]');
  click('.tgo button');
  await wait("!!fuAccount(fedRankedUrl()) && !$('titleServerNext').disabled");
  assert.equal(ev('fsSel()'), RANKED);
  assert.deepEqual(net.opened, []);
  click('#titleServerNext');
  await wait("fedStatus().state==='connected' && fuAccount(fedRankedUrl())?.activeCount===1 && fuAccount()?.activeCount===1");
  assert.equal(ev('S.fed.ranked'), true);
  assert.equal(ev('slotIdx().length'), 2);
  assert.equal(startBodies.length, 1);
  assert.equal(find('[data-act=fuOpen][data-args*="join"]'), null, 'no add-server button for a ranked save');
  assert.equal(startBodies[0].announce.body.day, 0);
  assert.deepEqual(startBodies[0].announce.body.pops, [ev('S.home')]);
  assert.equal(startBodies[0].announce.key, ev('S.fed.key.pub'));
  assert.deepEqual(net.opened, [RANKED]);
  assert.equal(await ev('fedJoinWhy(fedSiteUrl())'), 'rank_exclusive');
  assert.equal(await ev("fedJoinWhy('wss://elsewhere.example.org/fed')"), 'rank_exclusive');
  assert.equal(ev("document.querySelectorAll('#modalCard .fu-quota').length"), 2);
  assert.ok(ev('fuSlotsFull(false,fedSiteUrl())'));
  assert.ok(!ev('fuSlotsFull(false,fedRankedUrl())'));
  ev("S.day=82;fedStop();fedSanitize(S);fedWake()");
  await wait("fedStatus().state==='connected'");
  assert.deepEqual(net.opened, [RANKED, RANKED]);
  assert.equal(startBodies.length, 1, 'resuming an admitted save does not apply again');
  ev("ACT.fuOpen({v:'bindings',ranked:true,back:'home'})");
  click('[data-act=fuUnbind]');
  click('.asking [data-act=fuUnbind]');
  await wait("fuAccount(fedRankedUrl())?.activeCount===0");
  assert.equal(networks[0].active, true);
  assert.ok(paths.includes('/api/mp/unbind?ranked=1'));
  assert.ok(!paths.includes('/api/mp/unbind'));
});

test('first ranked connection resumes an approved opening after a long outage without reapplying or reviving a released slot', async t => {
  const { ev, net, startBodies, wait, ranked } = rankedPage(t);
  const relay = net.nodes.get(RANKED);
  relay.up = false;
  ev("UI.tco='global';ACT.start()");
  assert.equal(await ev('fedJoin(fedRankedUrl())'), null);
  await wait("fedStatus().state==='offline'");
  assert.equal(ranked.length, 0);
  ev('fedStop();S.day=15;fedSanitize(S)');
  net.advance(601000);
  relay.up = true;
  ev('fedWake()');
  await wait("fedStatus().state==='connected'");
  assert.equal(startBodies.length, 1);
  assert.equal(ranked[0].pubKey, startBodies[0].announce.key);
  ev('fedStop()');
  ranked[0].active = false;
  const attempts = net.opened.length;
  ev('fedWake()');
  await wait("fedStatus().state==='offline'");
  assert.equal(net.opened.length, attempts);
});

test('ranked selection keeps incompatible companies and mature saves out, including a rejected first announcement', async t => {
  const { ev, click, find, wait, w, net } = rankedPage(t);
  ev("titleLobby()");
  await wait("!!$('titleRanked').querySelector('button')");
  click('[data-act=titleRanked]');
  click('.tgo button');
  await wait("!!fuAccount(fedRankedUrl()) && !$('titleServerNext').disabled");
  const base = w.fetch;
  w.fetch = (url, opts) => url === '/api/mp/ranked-start'
    ? Response.json({ error: 'ranked_ineligible' }, {status: 409}) : base(url, opts);
  click('#titleServerNext');
  await wait("UI.fu?.cut==='rank_blocked'");
  assert.equal(ev('S.fed'), null);
  assert.ok(find('[data-act=titleRanked]'));
  assert.deepEqual(net.opened, []);
  for (const change of ["day:2", "charter:'broker'", "rules:makeRules('soft')", "fed:{...fedNewState(),key:{pub:'old'}}", "pops:{fra:{},ams:{}}"]) {
    assert.equal(ev('fedRoomWhy(fedRankedUrl(),{...S,' + change + '})'), 'rank_blocked');
  }
  assert.equal(ev('fedRoomWhy(fedSiteUrl())'), null);
});

test('an account switch or a newly occupied ranked slot cancels admission before any game connection', async t => {
  const { ev, w, click, wait, net, find, ranked } = rankedPage(t);
  const base = w.fetch;
  let release;
  const original = new Promise(resolve => { release = resolve; });
  let checking = false;
  w.fetch = (url, opts) => {
    if (url !== '/api/mp/ranked-start') return base(url, opts);
    checking = true;
    return original;
  };
  ev("UI.tco='global';ACT.start();ACT.fuEntry({url:fedRankedUrl()})");
  await wait("!!fuAccount(fedRankedUrl()) && !$('modalCard').querySelector('[data-act=fuJoin]').disabled");
  click('[data-act=fuJoin]');
  assert.ok(await advanceUntil({net}, () => checking));
  ev("cloudSetUser({id:'other'});cloudRefreshUi(true)");
  release(Response.json({ok:true}));
  await wait("!!fuAccount(fedRankedUrl()) && !FU.busy");
  assert.equal(ev('S.fed'), null);
  assert.deepEqual(net.opened, []);
  w.fetch = (url, opts) => {
    if (url !== '/api/mp/ranked-start') return base(url, opts);
    ranked.push({ active: true, pubKey: 'previous' });
    return Response.json({error:'max_nets'}, {status:409});
  };
  click('[data-act=fuJoin]');
  await wait("fuSlotsFull(true,fedRankedUrl()) && UI.fu.cut==='max_nets'");
  assert.equal(ev('S.fed'), null);
  assert.deepEqual(net.opened, []);
  assert.equal(find('[data-act=fuJoin]'), null);
  click('[data-act=fuOpen][data-args*=bindings]');
  assert.equal(ev('UI.fu.bindingUrl'), RANKED);
});

test('the catalog lists two official rooms separately and never defaults to ranked or fails over between rooms', async t => {
  const { ev, click, find, wait } = rankedPage(t);
  ev("window.room=(url,id,name)=>({id,name,nodes:[{url}],source:'registry',site:true,sync:'closed',langs:[],operators:[]});" +
    "FED_SITE.info.sum=room(fedSiteUrl(),'casual','Casual');FED_SITE.info.serverId='casual';" +
    "FED_SITE.info.ranked.sum=room(fedRankedUrl(),'ranked','Ranked');FED_SITE.info.ranked.serverId='ranked';" +
    "fedSiteInfoLoad=async()=>FED_SITE.info");
  assert.equal(await ev('fedCatalogLoad()'), true);
  const stored = await ev("fedGet('kv','registry')");
  assert.deepEqual(Array.from(stored.servers.slice(0,2), v => v.id), ['casual','ranked']);
  ev("FS.srvs=[FED_SITE.info.ranked.sum,FED_SITE.info.sum];titleLobby();titleOnlineNew();titleStep('server')");
  await wait("!FS.busy && !!fuAccount()");
  assert.equal(ev('fsSel()'), URL1);
  assert.equal(find('#fsReview').open, false);
  click('#fsReview > summary');
  assert.equal(find('#fsOther').open, false);
  click('[data-act=fsPick][data-url$=ranked]');
  assert.equal(find('#fsReview').open, false);
  assert.ok(find('#fsPicked').textContent.includes('Ranked'));
  await wait("!!fuAccount(fedRankedUrl())");
  assert.equal(ev('fsSel()'), RANKED);
  assert.ok(find('#titleQuota').textContent.includes(ev("tr('mpentry.ranked')")));
  ev("window.c={url:fedRankedUrl(),nodes:[fedRankedUrl()],ni:0};fedNodesSet(c,[{nodes:[{url:fedSiteUrl()},{url:fedRankedUrl()}]}])");
  assert.deepEqual(Array.from(ev('c.nodes')), [RANKED]);
});

test('closing the multiplayer save picker cancels a late download and switch', async t => {
  const { ev, w, net } = entryPage(t);
  ev("UI.nm='Local';ACT.start();cloudSetUser({id:'a'});CLOUD.slots=[{slotId:'slow',name:'Slow',day:70}];ACT.fuOpen({v:'saves'})");
  const id=ev('UI.slot'),remote=ev("({...packSave(S),name:'Slow'})");
  const fetch=w.fetch;
  let release;
  w.fetch=(url,...args)=>url==='/api/saves/slow'?new Promise(resolve=>{release=resolve;}):fetch(url,...args);
  const switching=ev("titleNetwork('slow')");
  ev('ACT.fuClose()');
  release(Response.json(remote,{headers:{'x-sot-rev':'1'}}));
  await switching;
  assert.equal(ev('UI.slot'),id);
  assert.equal(ev('S.name'),'Local');
  assert.equal(ev("slotRaw('slow')"),null);
  assert.ok(ev("$('modal').hidden"));
  assert.deepEqual(net.opened,[]);
});

test('a cloud snapshot opened as a separate game cannot reuse the original multiplayer identity', async t => {
  const { ev, w, saves, net } = entryPage(t);
  ev("cloudSetUser({id:'a'});ACT.start()");
  const id=ev('UI.slot');
  const remote=ev("packSave(S)");
  remote.fed={...ev('fedNewState()'),on:true,ranked:true,servers:[URL1+'/ranked'],key:await ev('fedNewKey()')};
  saves.set('/api/saves/'+id+'?rev=3',remote);
  const result=await ev("cloudDownload(UI.slot,{asNew:true,rev:3})");
  assert.ok(result.ok);
  assert.notEqual(id,result.localId);
  const copy=await ev("cloudReadLocalJson('"+result.localId+"')");
  assert.equal(copy.meta.networkId,null);
  w.detached=JSON.parse(copy.txt);
  assert.ok(!w.detached.fed?.key?.priv);
  assert.equal(copy.meta.ranked,false);
  assert.equal(ev("fedRoomWhy('"+URL1+"',detached)"),null);
  assert.equal(ev("fedRoomWhy('"+URL1+"/ranked',detached)"),'rank_blocked');
  assert.equal(ev('UI.slot'),id);
  assert.deepEqual(net.opened,[]);
});
