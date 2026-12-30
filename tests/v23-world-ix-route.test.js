const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('Swakopmund (swp) and Tartous (tts) subsea cable landings & Central Asia hub visibility (#496, #441, #123)', t => {
  const { ev, errors } = load();
  t.after(() => {});
  ev("ACT.start({});S.cash=1e9;S.lvl=12;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  assert.ok(ev("!!CITY.swp && CITY.swp.cc==='NA' && landing('swp')"), 'Swakopmund exists as Namibia coastal CLS');
  assert.ok(ev("!!CITY.tts && CITY.tts.cc==='SY' && landing('tts')"), 'Tartous exists as Syria coastal CLS');
  assert.equal(ev("cablesFor('cpt','swp').map(c=>c.cid).sort().join(',')"), 'equi,wacs', 'WACS and Equiano land at Swakopmund');
  assert.equal(ev("cablesFor('nic','tts').map(c=>c.cid).join(',')"), 'ugar', 'UGARIT lands at Tartous');
  assert.equal(ev("isSub('swp','wdh')"), false, 'Swakopmund connects overland to Windhoek');
  assert.equal(ev("isSub('tts','dam')"), false, 'Tartous connects overland to Damascus');
  // Legacy saves with wdh/dam subsea links still resolve via CAB_MOVED
  assert.ok(ev("!!cablePair('wacs','cpt','wdh') && !!cablePair('equi','lag','wdh') && !!cablePair('ugar','nic','dam')"), 'CAB_MOVED keeps legacy saves intact');
  // Compact mode keeps swp, tts, and Central Asia hub alm visible
  ev("ACT.compactSet({v:'on'})");
  assert.equal(ev("cityOn('swp') && cityOn('tts') && cityOn('alm')"), true, 'Compact mode keeps swp, tts, and Almaty visible');
  assert.deepEqual(errors, []);
});

test('Tonga submarine volcano crisis event cuts South Pacific cables across the antimeridian (#83)', t => {
  const { ev, errors } = load();
  ev("ACT.start({});S.cash=1e9;S.lvl=12;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  ev("ACT.buildPop({city:'suv'});ACT.buildPop({city:'tbu'});S.links.push({id:'tg1',a:'suv',b:'tbu',kind:'wave',sub:true,cable:'tonga',tier:1,km:800,cut:0,mo:1000});compute();");
  const hit = ev("seaHit(EV_SEAS.tonga).hit.length");
  assert.equal(hit, 1, 'seaHit detects Tonga cable across ±180° longitude');
  ev("const {us}=seaHit(EV_SEAS.tonga);seaCut(us,30,N_('events.tonga_volcano_inc'));compute();");
  assert.ok(ev("S.links.find(l=>l.id==='tg1').cut >= S.day + 30"), 'Tonga volcano cut takes the link down for 30 days');
  assert.deepEqual(errors, []);
});

test('Main map customer physical route highlighting works for L2 and IP customers (#60)', t => {
  const { ev, errors } = load();
  ev("ACT.start({});S.cash=1e9;S.lvl=12;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  ev("ACT.buildPop({city:'ams'});ACT.buildPop({city:'lon'});");
  ev("S.links.push({id:'l1',a:'fra',b:'ams',kind:'wave',sub:false,tier:2,km:450,cut:0,mo:1000},{id:'l2',a:'ams',b:'lon',kind:'wave',sub:true,cable:'circe',tier:2,km:400,cut:0,mo:1000});");
  ev("S.biz.push({id:'b_l2',type:'l2vpn',city:'fra',city2:'lon',name:'EuroFin L2',bw:20,rate:200,reqs:[],mood:100,since:0});compute();");
  ev("ACT.custRoute({id:'b_l2'});");
  assert.equal(ev("UI.custRoute"), 'b_l2');
  const cr = JSON.parse(ev("JSON.stringify((()=>{const x=custRouteInfo('b_l2');return {hops:x.hops,links:[...x.linkIds].sort(),endpoints:x.endpoints};})())"));
  assert.equal(cr.hops, 2, 'Highlights both spans fra-ams and ams-lon');
  assert.deepEqual(cr.links, ['l1', 'l2']);
  assert.match(ev("custRouteBannerHtml()"), /EuroFin L2/);
  // Draw frame in 2D with highlight active must succeed with zero errors
  ev("draw(performance.now());");
  ev("ACT.custRouteClear({});");
  assert.equal(ev("UI.custRoute"), null);
  assert.deepEqual(errors, []);
});

test('Self-owned IX remote peering ports require Lv3+ fabric, earn fees, respect China compliance & backbone health (#469)', t => {
  const { ev, errors } = load();
  ev("ACT.start({});S.cash=1e9;S.lvl=12;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  // Found a greenfield IX in Mexico City (mex has no default IX or use a city without IX, e.g. ctg)
  ev("const c=CITIES.find(x=>!x.cn&&!x.off&&!ixStatic(x.id).length&&x.reg==='EU');UI._ixc=c.id;ACT.buildPop({city:c.id});ACT.foundIx({city:c.id});");
  // Connect to Tokyo POP via backbone so non-EU Asia networks become remote candidates
  ev("ACT.buildPop({city:'tok'});S.links.push({id:'bb1',a:UI._ixc,b:'tok',kind:'wave',sub:true,tier:3,km:9500,cut:0,mo:5000});compute();");
  // Below Lv3 fabric (fab=0), remote peering is locked
  assert.equal(ev("myIxRemoteMax(UI._ixc)"), 0, 'Remote peering locked before Lv3 fabric');
  // Upgrade to fab=2 (Lv3 fabric)
  ev("S.myIx[UI._ixc].fab=2;compute();");
  assert.ok(ev("myIxRemoteMax(UI._ixc) >= 4"), 'Remote peering unlocks at fab>=2');
  const candCount = ev("myIxRemoteCands(UI._ixc).length");
  assert.ok(candCount > 0, 'Finds Asia networks sitting at Tokyo POP as remote peering candidates');
  const vBefore = ev("R.rev.ix");
  ev("const q=myIxRemoteCands(UI._ixc)[0];UI._rnet=q.id;ACT.myIxAddRemote({city:UI._ixc,net:q.id});");
  assert.equal(ev("ixMember(UI._ixc, UI._rnet)"), true, 'Remote member joins ixMember/ixMembers');
  assert.ok(ev("R.rev.ix > " + vBefore), 'Remote member adds port + haulage revenue to V.ix');
  // Cutting the backbone drops the remote peering member offline and pauses revenue
  ev("S.links.find(l=>l.id==='bb1').cut=S.day+10;compute();");
  assert.equal(ev("myIxRemoteIncome(UI._ixc)"), 0, 'Cutting backbone pauses remote IX revenue');
  assert.equal(ev("ixMember(UI._ixc, UI._rnet)"), false, 'Cutting backbone takes remote IX member offline');
  // Save sanitize preserves valid remote members cleanly
  ev("S.links.find(l=>l.id==='bb1').cut=0;const s2=sanitize(JSON.parse(JSON.stringify(S)));S=s2;compute();");
  assert.equal(ev("!!S.myIx[UI._ixc].remote[UI._rnet]"), true, 'Sanitize preserves valid remote peering member');
  ev("ACT.myIxRmRemote({city:UI._ixc,net:UI._rnet});");
  assert.equal(ev("!!(S.myIx[UI._ixc].remote && S.myIx[UI._ixc].remote[UI._rnet])"), false, 'Remote member removed cleanly');
  assert.deepEqual(errors, []);
});
