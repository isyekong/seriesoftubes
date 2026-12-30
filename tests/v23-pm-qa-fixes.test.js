const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load: load0 } = require('./harness');

const open = [];
test.afterEach(() => {
  for (const p of open.splice(0)) {
    try { p.ev('pieGlobeClose();closeModal()'); } catch (e) {}
    p.dom.window.close();
  }
});
const load = (opts) => { const p = load0(opts); open.push(p); return p; };

test('Module A.1: Goal predicates (fab/campus/ops_emp/pie_dsn) and silent legacy goalV migration', () => {
  const { ev, errors } = load({ seed: 21 });
  ev("ACT.modeSet({m:'normal'});ACT.start({});closeModal();");
  assert.equal(ev('S.goalV'), 1, 'fresh games stamp goalV=1');

  // fab hidden in autarky
  ev("S.rules.mods=['autarky'];");
  assert.equal(ev("goals().some(g=>g.id==='fab')"), false, 'fab goal hidden in autarky');
  ev("S.rules.mods=[];");

  // campus goal requires real campus expansion, not merely 5 buildings
  ev("S.pops.fra.site2=true;S.pops.fra.sites=5;S.pops.fra.campus=0;");
  assert.equal(ev("GOALS.find(g=>g.id==='campus').ok()"), false, '5 sites without campus does not pass campus goal');
  ev("S.pops.fra.campus=1;");
  assert.equal(ev("GOALS.find(g=>g.id==='campus').ok()"), true, 'real campus passes campus goal');

  // ops_emp counts M&A history / deals
  ev("S.cash=1e9;S.lvl=16;opsStart(false);");
  assert.equal(ev("GOALS.find(g=>g.id==='ops_emp').ok()"), false, 'ops_emp false before group/ocean/ma');
  ev("S.hub.ma.history.push({id:'net:cog',d:10,mode:'full',net:1e6});");
  assert.equal(ev("GOALS.find(g=>g.id==='ops_emp').ok()"), true, 'ops_emp satisfied by completed M&A history');

  // pie_dsn reads spaceDsnReadiness(S).score >= 75
  ev("S.won=true;S.pie=pieBlank(S.day);S.pie.co=true;for(const c of ['nyc','sin'])if(!S.pops[c])S.pops[c]={routers:1,rgen:0,down:0};");
  ev("S.pie.dishes=[{id:'d1',city:'fra',ant:8,band:0},{id:'d2',city:'nyc',ant:8,band:0},{id:'d3',city:'sin',ant:8,band:0}];S.pie.rd.las=true;S.pie.rd.vband=true;compute();");
  assert.ok(ev("spaceDsnReadiness(S).score >= 75"), 'DSN readiness score reaches >=75');
  assert.equal(ev("GOALS.find(g=>g.id==='pie_dsn').ok()"), true, 'pie_dsn goal completes via .score');

  // Legacy save without goalV silently marks already-passed goals without cash windfall
  ev("const leg=JSON.parse(JSON.stringify(S));delete leg.goalV;leg.day=60;leg.done={m2:10,c3:10,tb:50,ops_emp:50,pie_dsn:50};leg.cash=100000;S=migrate(leg);compute();checkGoals();");
  assert.equal(ev('S.goalV'), 1, 'migrated save upgraded to goalV=1');
  assert.equal(ev("S.done.qoe !== undefined"), true, 'legacy qoe stamped silently');
  assert.equal(ev("S.done.campus !== undefined"), true, 'legacy campus stamped silently');
  assert.equal(ev('S.cash'), 100000, 'no retroactive cash burst on legacy migration');
  assert.deepEqual(errors, []);
});

test('Module A.2: Router audit math, NOC_GO IPC, FREEZE_ACTS, M&A rival count, guideJump lock toast, beginNetwork reset, sysQuote HTML strip, and ?lang=zh boot', () => {
  const { ev, dom, errors } = load({ lang: 'zh', seed: 22 });
  ev("ACT.modeSet({m:'sandbox'});ACT.start({});closeModal();");

  // rtrAudit includes base router opex + capex amortization (not absurd 400,000 Gbps/$k·mo)
  const aud0 = JSON.parse(ev('JSON.stringify(rtrAudit(0))'));
  assert.ok(aud0.tco > 1000 && aud0.gbpsPerK > 100 && aud0.gbpsPerK < 500, `realistic rtrAudit(0): ${JSON.stringify(aud0)}`);

  // NOC_GO includes v2.3 buttons & FREEZE_ACTS includes v2.3 bulk actions
  for (const k of ['bulkSwapModel', 'cancelAllTransit', 'custRoute', 'fpLost', 'fpNet', 'transitImpact']) {
    assert.equal(ev(`NOC_GO.includes('${k}')`), true, `NOC_GO includes ${k}`);
  }
  for (const k of ['cancelAllTransit', 't1PeerAll', 'buyVxcBundle', 'batchUpWaves', 'batchRmWaves', 'bulkSwapModel', 'bbWindDown', 'bbSellRival', 'myIxAddRemote', 'myIxRmRemote']) {
    assert.equal(ev(`FREEZE_ACTS.includes('${k}')`), true, `FREEZE_ACTS includes ${k}`);
  }

  // maPanel empty-state rival count uses opsCompetitors (not S.rv)
  ev("S.rv=null;S.dynamic='relaxed';opsStart(false);compute();");
  const maHtml = ev('maPanel()');
  assert.doesNotMatch(maHtml, /0 个市场竞争对手|0 market rivals/, 'M&A empty state counts opsCompetitors when S.rv is null');

  // guideJump shows feedback toast when jumping to locked features
  ev("ACT.modeSet({m:'normal'});ACT.start({});closeModal();toastClear();ACT.guideJump({to:'pie'});");
  assert.ok(dom.window.document.querySelectorAll('#toasts .toast').length >= 1, 'locked Pie jump emits toast feedback');

  // beginNetwork resets UI transient state
  ev("UI.left='noc';UI.tab='links';UI.custRoute='x';UI.models=true;ACT.start({});closeModal();");
  assert.equal(ev('UI.left'), 'goals', 'beginNetwork resets left tab');
  assert.equal(ev('UI.tab'), 'cust', 'beginNetwork resets city panel tab');
  assert.equal(ev('UI.custRoute'), null, 'beginNetwork clears custRoute');
  assert.equal(ev('UI.models'), false, 'beginNetwork closes router model drawer');

  // sysQuote strips HTML tags from linkFromWhy
  ev("S.cash=1e12;S.lvl=16;");
  const qWhy = ev("sysQuote(['cgo','fra'],1,'standard').why || ''");
  assert.doesNotMatch(qWhy, /<\/?[a-z][^>]*>/i, `sysQuote.why has no raw HTML tags: ${qWhy}`);

  // index.html checks URLSearchParams('lang') before localStorage
  const idxHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.match(idxHtml, /URLSearchParams\(location\.search\)\.get\('lang'\)/, 'index.html honors ?lang= URL query parameter at boot');
  assert.deepEqual(errors, []);
});

test('Module A.3: China regional Operations ASNs, regional RIR, DDoS deal state + grace hint, Pie 0-coastal copy, and puzzle tooltip', () => {
  const { ev, dom, errors } = load({ lang: 'zh', seed: 23 });
  const d = dom.window.document;

  // Regional RIR mapping
  assert.equal(ev("rirOf('cgo')"), 'CNNIC / APNIC');
  assert.equal(ev("rirOf('hkg')"), 'APNIC');
  assert.equal(ev("rirOf('nyc')"), 'ARIN');
  assert.equal(ev("rirOf('sao')"), 'LACNIC');
  assert.equal(ev("rirOf('jnb')"), 'AFRINIC');
  assert.equal(ev("rirOf('fra')"), 'RIPE NCC');

  // Mainland China Operations accounts use authentic CN CDN/Cloud ASNs (never Netflix/Google)
  ev("ACT.modeSet({m:'sandbox'});UI.startCity='cgo';ACT.start({});closeModal();S.nextFail=S.nextEvent=1e9;");
  ev("S.pops.pek={routers:3,rgen:RG_TOP,down:0};S.pops.sha={routers:3,rgen:RG_TOP,down:0};");
  ev("S.links.push({id:'cn1',a:'cgo',b:'pek',kind:'wave',tier:5,ready:0,km:690,mo:2000,trench:'cgo|pek',cut:0});");
  ev("opsStart(false);compute();");
  const cnLots = JSON.parse(ev("JSON.stringify(omLots(omRoutes(R,true)).filter(o=>o.area==='CN').map(o=>({t:o.t,net:o.net})))"));
  assert.ok(cnLots.length >= 8, 'CN operations lots generated');
  assert.equal(cnLots.find((x) => x.t === 'video').net, 'iqy', 'CN video lot uses iQIYI (iqy), not Netflix');
  assert.equal(cnLots.find((x) => x.t === 'ai').net, 'hwc', 'CN ai lot uses Huawei Cloud (hwc), not Google');
  assert.equal(cnLots.find((x) => x.t === 'game').net, 'tcs', 'CN game lot uses Tencent Cloud (tcs)');
  assert.equal(cnLots.find((x) => x.t === 'cloud').net, 'abc', 'CN cloud lot uses Alibaba Cloud (abc)');

  // DDoS scrubbing offer is state 1 (not 2 Ready) without scrubbing center and shows grace-period hint
  ev("S.offers=[{id:'dd1',type:'scrub',city:'cgo',city2:null,bw:100,rate:120,reqs:[],exp:S.day+20,name:'Test Bank'}];compute();");
  assert.equal(ev("dlSt(S.offers[0])"), 1, 'DDoS offer without scrubbing center is dlSt=1, not Ready=2');
  const dlHtml = ev("dlOffer(S.offers[0], dlSt(S.offers[0]))");
  assert.match(dlHtml, /宽限期|grace period/, 'unmet offer explains 15-day grace period');

  // Mainland China cross-border IP offer warns about GFW when no premium border wave exists
  ev("S.pops.hkg={routers:1,rgen:0,down:0};");
  const cbWarn = ev("offerWarn({id:'cb1',type:'dia',city:'cgo',city2:'hkg',bw:10,rate:100,reqs:[]})");
  assert.match(cbWarn, /精品跨境波道|GFW/, 'CN cross-border IP offer displays GFW warning');

  // Pie 0-coastal-POP copy vs all-coastal-used copy
  ev("S.pops={cgo:{routers:1,rgen:0,down:0}};S.pieV=1;pieInit();ACT.pieFound();");
  const noCoastHtml = ev("piePadPick(S.pie, true)");
  assert.match(noCoastHtml, /尚无沿海节点|No coastal POP yet/, 'inland-only network shows no-coastal-POP copy');

  // Puzzle HUD #hAsn tooltip does not leak ASN tooltip
  ev("ACT.pzStart({id:PZ[0].id});renderHUD();");
  assert.equal(d.getElementById('hAsn').title, ev("tr('puzzles.puzzle')"), 'puzzle #hAsn title is localized puzzle label');
  assert.deepEqual(errors, []);
});

test('Module B: Cable Broker & Boutique tailored onboarding/goals, and Deep Space progressive DSN + 1-click jumps', () => {
  const { ev, dom, errors } = load({ lang: 'zh', seed: 24 });
  const d = dom.window.document;

  // 1. Cable Broker Day-1 onboarding uses TUT_BROKER (not broadband) and opens links tab
  ev("window.__TUBES_TUT__=true;localStorage.removeItem('sot-tut');UI.tco='broker';ACT.modeSet({m:'normal'});ACT.start({});closeModal();");
  assert.equal(ev('charter()'), 'broker');
  assert.equal(ev('UI.tab'), 'links', 'broker starts on Infrastructure tab');
  const bkCoach = d.getElementById('coach').textContent;
  assert.match(bkCoach, /光缆经纪商|暗纤/, 'broker Day-1 coach teaches dark fiber workflow');
  assert.doesNotMatch(bkCoach, /开通宽带/, 'broker Day-1 coach never tells player to launch broadband');

  // 2. Low-Latency Boutique gets TUT_BOUTIQUE, 4 exclusive milestone goals, and financial hub tip
  ev("localStorage.removeItem('sot-tut');UI.tco='boutique';UI.startCity='cgo';ACT.modeSet({m:'normal'});ACT.start({});closeModal();");
  assert.equal(ev('charter()'), 'boutique');
  const btGoalIds = JSON.parse(ev('JSON.stringify(goals().map(g=>g.id))'));
  for (const id of ['bt_fin', 'bt_lat', 'bt_fast', 'bt_sol']) {
    assert.ok(btGoalIds.includes(id), `boutique goals include ${id}`);
  }
  const btCoach = d.getElementById('coach').textContent;
  assert.match(btCoach, /低时延专营商|金融枢纽/, 'boutique Day-1 coach teaches financial hub workflow');
  const btCard = ev('charterCard()');
  assert.match(btCard, /金融枢纽/, 'boutique charter card suggests target financial hubs');

  // 3. Deep Space progressive DSN scoring + recommended cities + 1-click jump buttons
  ev("window.__TUBES_TUT__=false;UI.startCity='fra';ACT.modeSet({m:'sandbox'});ACT.start({});closeModal();S.pieV=1;pieInit();ACT.pieFound();");
  assert.equal(ev('spaceDsnReadiness(S).score'), 0, '0 dishes & 0 R&D = 0% DSN readiness');
  ev("ACT.pieDish({city:'fra'});S.pie.dishes[0].ant=4;compute();");
  const partial = JSON.parse(ev('JSON.stringify(spaceDsnReadiness(S))'));
  assert.equal(partial.covered, 0, '4 antennas is not yet sector-ready (needs 8)');
  assert.ok(partial.score > 0 && partial.score < 20, `4 antennas gives smooth partial DSN score: ${partial.score}%`);
  ev("ACT.pieOpen({});ACT.pieTab({t:'space'});");
  const spHtml = d.getElementById('modalCard').innerHTML;
  assert.match(spHtml, /推荐扇区城市|Recommended sector hubs/, 'Deep Space checklist lists recommended sector cities');
  assert.match(spHtml, /data-act="pieTab"[^>]*dish/, 'Deep Space checklist includes 1-click Ground Stations jump');
  assert.match(spHtml, /data-act="pieTab"[^>]*co/, 'Deep Space checklist includes 1-click Space R&D jump');
  assert.deepEqual(errors, []);
});
