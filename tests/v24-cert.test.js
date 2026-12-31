// Global backbone certification, measured peering policy and failure drills.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
const backbone = require('./t1-backbone');
const asJSON = (ev,expr) => JSON.parse(ev(`JSON.stringify(${expr})`));

test('R03: a single-city 11 × 100G club, 55% delivery or a severe RX imbalance cannot win', async () => {
  const {ev,errors} = load();
  backbone(ev,false);
  const drill=await ev('t1Drill()');
  assert.ok(drill.rate>=.85);
  assert.equal(ev('t1Today()'),true);
  for(const change of [
    "S.coldPeer={lvl:true}","S.te={on:true,script:'prefer lvl'}",
    "S.links[0].deg=S.day+1","S.pni[0].sacrif=true","S.pni[0].pref='low'",
    "S.pairMet={[edgeKey(S.links[0])]:'avoid'}",
  ]){
    assert.equal(ev(`(()=>{const original=S;try{S=JSON.parse(JSON.stringify(S));${change};return t1Resilience();}finally{S=original;}})()`),null,change);
  }
  ev('R.served=1100;R.demand=2000');
  assert.equal(ev('t1Sf()'),.55);
  assert.equal(ev('t1Today()'),false);
  ev('compute();R.peerDir.lvl=[80,10]');
  assert.equal(ev('t1PeerStatus(NET.lvl).imbalance'),true);
  assert.equal(ev('t1Today()'),false);
  ev("S.pni=t1Need().map(n=>({id:'x'+n.id,net:n.id,city:'fra',tier:1}));S.biz=[];ACT.launchBB({city:'fra'});S.pops.fra.bb.d=2000;compute()");
  assert.equal(ev('S.pni.length'),11);
  assert.ok(ev('t1Reach()')>=.999);
  assert.equal(ev('t1Need().some(t1PniOk)'),false);
  assert.ok(ev('t1Sf()')<.98);
  assert.ok(ev('t1Need().some(n=>t1PeerStatus(n).imbalance)'));
  assert.equal(ev('t1Today()||isTier1()'),false);
  ev("S.pni.push({...S.pni[0],id:'sameCity'});compute()");
  assert.equal(ev('t1PeerStatus(t1Need()[0]).cities'),1);
  assert.deepEqual(errors,[]);
});

test('T01: certification requires real customer sites and unrounded local evening quality', () => {
  const {ev,errors} = load();
  backbone(ev,false);
  ev("R.served=R.demand*.979999");
  assert.equal(ev('t1Service().quality'),false);
  ev("compute();R.tide={series:{cityDem:{},citySrv:{}}};for(const c in S.pops){const a=R.tide.series; a.cityDem[c]=Array(24).fill(180); a.citySrv[c]=Array.from({length:24},(_,h)=>{const hour=opsTideLocal(c,h).hour;return t1Reg(c)==='AS'&&hour>=19&&hour<23?180*.94999:180;});}");
  const q=asJSON(ev,'t1Service()');
  assert.ok(q.sf>.98&&q.regional>.95&&q.peak<.95);
  assert.equal(q.busy,'AS');
  assert.equal(q.quality,false);
  ev("compute();R.citySrv.sin=0");
  assert.equal(ev('t1Service().pops'),9);
  assert.equal(ev('t1Service().scale'),false);
  ev("R.reachNT=1;R.reachIndependent=.9989999");
  assert.equal(ev('t1Independent()'),false,'temporary routes and federation do not count');
  ev("R.reachIndependent=.999");
  assert.equal(ev('t1Independent()'),true);
  assert.deepEqual(errors,[]);
});

test('T01: classic promotion after 30 days, 14 grace days, victory and cached drill survive migration', async () => {
  const {ev,errors} = load();
  backbone(ev,false);
  assert.equal(ev('t1Resilience()'),null);
  ev("dayTick()");
  assert.equal(ev("S.tx.t1.invited===true&&!S.tx.t1.n1&&!S.tx.t1.r"),true,'four checks passed, invited without an implicit drill');
  const result=await ev('t1Drill()');
  assert.ok(result?.rate>=.85);
  ev("window.__previews=0;const prev=rwPreview;rwPreview=(...args)=>{__previews++;return prev(...args)};for(let i=0;i<29;i++)dayTick()");
  assert.equal(ev('S.tx.t1.r'),29,ev('t1Why()'));
  assert.equal(ev('isTier1()'),false);
  ev("dayTick();ACT.t1Open({})");
  assert.equal(ev('S.won&&isTier1()'),true);
  ev('S.won=false;renderHUD()');
  assert.match(ev("$('hTier').textContent"),/^Tier 1/,'live rank is independent of the campaign victory');
  ev('S.won=true');
  assert.equal(ev("document.querySelectorAll('#t1Cert .t1-check.passed').length"),5);
  assert.equal(ev('__previews'),0,'no automatic drill on a day or in the renderer');
  ev('closeModal();S=migrate(JSON.parse(JSON.stringify(packSave(S))));compute()');
  assert.equal(ev('t1Resilience()'),result.rate);
  ev("S.transit.push({id:'paid',net:'cog',city:'fra',tier:0,pref:'low'});compute()");
  assert.equal(ev('t1Resilience()'),null);
  assert.equal(ev('t1Independent()'),false);
  const trial=asJSON(ev,'transitTrial(null)');
  assert.equal(trial.independent,true);
  assert.equal(trial.wouldBeTier1,true,'removing the new port restores the exact tested topology');
  ev("S.links[0].tier=3;compute()");
  assert.equal(ev('transitTrial(null).wouldBeTier1'),false,'an untested topology cannot certify');
  ev("for(let i=0;i<14;i++)dayTick()");
  assert.equal(ev('isTier1()'),true);
  ev("dayTick()");
  assert.equal(ev('isTier1()'),false);
  assert.equal(ev('S.won'),true);
  ev("const legacy=JSON.parse(JSON.stringify(packSave(S)));delete legacy.tx.t1;delete legacy.duplexVer;S=migrate(legacy);compute();checkGoals()");
  assert.equal(ev('S.won'),true);
  assert.match(ev('t1Panel()'),/Tier 1 victory recorded/);
  ev('renderHUD()');
  assert.match(ev("$('hTier').parentElement.title"),/Tier 1 victory recorded/);
  assert.doesNotMatch(ev("$('hTier').textContent"),/^Tier 1/);
  assert.deepEqual(errors,[]);
});

test('T02: rwPreview tests shared trench and landing failures together, and leaves the live day alone', async () => {
  const page=load(),worker=load(),{ev}=page;
  page.dom.window.structuredClone=worker.dom.window.structuredClone=globalThis.structuredClone;
  backbone(ev,false);
  ev("S.biz=S.biz.slice(0,3);S.links=S.links.slice(0,2);S.links[0].trench=S.links[1].trench='shared';S.pni=[];S.transit=[{id:'ipa',net:'cog',city:'ams',tier:4,n:1,down:0}];compute()");
  assert.deepEqual(asJSON(ev,'t1Domains().map(x=>x.ids)'),[['lfra','lams']]);
  ev("S.links[1].trench='other';for(const l of S.links)l.sub=true;compute()");
  const domains=asJSON(ev,'t1Domains()');
  assert.ok(domains.some(x=>x.unit==='port:ams'&&x.ids.length===2));
  ev("window.__q=[];rwOn=()=>true;rwStart=()=>({postMessage:m=>__q.push(structuredClone(m))});window.__state=S;window.__r=R;window.__gen=RW.gen");
  worker.ev('window.postMessage=m=>{window.__out=structuredClone(m)}');
  const pending=ev('t1Drill()');
  for(let i=0;i<domains.length;i++){
    assert.equal(ev('__q.length'),1,'one preview per task');
    assert.equal(ev('__q[0].mode'),'t1');
    worker.dom.window.__m=ev('__q.shift()');
    worker.ev('rwServe(__m)');
    page.dom.window.__answer=worker.ev('__out');
    ev('rwMsg(__answer)');
    await new Promise(resolve=>setImmediate(resolve));
  }
  const cert=await pending;
  // Compare to an independent normal route with both links explicitly
  // cut. Interconnect losses differ slightly between the three cities.
  const direct=ev(`(()=>{const live=S,old=R,gen=RW.gen,hot=UI.hotMap;
    try{S=JSON.parse(JSON.stringify(S));for(const l of S.links)l.cut=S.day+1;
      compute();return {rate:R.served/old.served,isolated:R.citySrv.fra+R.citySrv.lon};}
    finally{S=live;R=old;RW.gen=gen;UI.hotMap=hot;}})()`);
  assert.equal(direct.isolated,0);
  assert.ok(direct.rate>0.32&&direct.rate<0.34);
  assert.ok(Math.abs(cert.rate-direct.rate)<1e-10,'N-1 includes both branches of the shared landing');
  assert.equal(cert.n,2);
  assert.equal(ev('S===__state&&R===__r&&RW.gen===__gen&&S.links.every(l=>!l.cut)'),true);
  ev("S.links[0].tier=2;compute()");
  assert.equal(ev('t1Resilience()'),null);
  assert.match(ev('t1Panel()'),/Topology changed/);
  assert.deepEqual([...page.errors,...worker.errors],[]);
});

for(const wholesale of [false,true])test('T03: measured imbalance, 31-day notice, repair and settlement '+(wholesale?'Wholesale':'classic'), () => {
  const {ev,errors} = load();
  backbone(ev,wholesale);
  ev("R.peerDir.lvl=[1.99,0];R.demTo.lvl=50");
  assert.equal(ev("txOff(NET.lvl,false)"),null);
  ev("R.peerDir.lvl=[3,.01]");
  assert.equal(ev('txPair(NET.lvl).ratio'),300,'the 1 Gbps minimum applies on the quieter side');
  assert.equal(ev('txOverG(NET.lvl)'),0);
  ev("R.peerDir.lvl=[.1,5]");
  assert.equal(ev('txOverG(NET.lvl)'),2,'only the portion above 3 × 1 Gbps is charged');
  ev("R.peerDir.lvl=[20,5];R.peerDir.tng=[20,5];R.demTo.tng=50");
  assert.equal(ev('txOff(NET.lvl,false)'),'ratio');
  assert.equal(ev('txOff(NET.tng,false)'),null);
  ev("txDrift(NET.lvl,null,S.day)");
  assert.equal(ev("txNotice('lvl').ga-S.day"),31);
  assert.match(ev('t1PeerLine(NET.lvl)'),/txSettle/);
  ev("R.peerDir.lvl=[20,10];txDisputeDay(++S.day)");
  assert.equal(ev("!!txNotice('lvl')"),false);
  ev("R.peerDir.lvl=[5,25];txDrift(NET.lvl,null,S.day);S.day+=31;compute()");
  assert.equal(ev("txDark('lvl')"),true);
  assert.equal(ev("t1PeerStatus(NET.lvl).cities"),0);
  assert.ok(ev("txSettleQ(NET.lvl).mo")>0);
  ev("ACT.txSettle({net:'lvl'})");
  assert.equal(ev("!!txSettled('lvl')&&!txDark('lvl')&&t1PniOk(NET.lvl)"),true);
  ev("S=migrate(JSON.parse(JSON.stringify(packSave(S))));compute()");
  assert.equal(ev("!!txSettled('lvl')"),true);
  ev("R.peerDir.lvl=[50,8]");
  assert.ok(ev('txSettleAll(R)')>0);
  assert.equal(ev("t1PeerStatus(NET.lvl).imbalance"),false);
  ev("ACT.txSettle({net:'lvl',stop:1})");
  assert.equal(ev("!!txNotice('lvl')"),true);
  ev("S.rules.preset='soft';R.peerDir.lvl=[50,8]");
  assert.equal(ev("txOverRatio(NET.lvl,txPair(NET.lvl))"),false);
  assert.deepEqual(errors,[]);
});

test('T01: specialist Wholesale tenders keep their own 30-day qualification and 14-day grace across saves', () => {
  for(const charter of ['broker','boutique']){
    const {ev,errors}=load({agent:true});
    backbone(ev);
    assert.ok(ev("apiStatus().tier1.checks.resilience.minimum===T1_N1"));
    ev(`S.charter='${charter}';S.chartSet=true;
      S.pni=S.pni.filter((p,i,all)=>p.net!=='lvl'||i===all.findIndex(q=>q.net==='lvl'));
      compute()`);
    assert.equal(ev("txOn()&&!t1Global()&&!t1PeerStatus(NET.lvl).ok"),true,charter);
    assert.equal(ev("t1Today()"),true,ev('t1Why()'));
    assert.equal(ev("apiStatus().tier1.checks"),undefined);
    assert.equal(ev("apiStatus().tier1.servedNeed"),'97%');
    ev("R.served=R.demand*.96999");
    assert.equal(ev("t1Today()"),false);
    ev("R.served=R.demand*.97;for(let i=0;i<29;i++)t1Day(++S.day)");
    assert.equal(ev("S.tx.t1.r===29&&!isTier1()&&!S.tx.t1.invited"),true);
    assert.match(ev("taTier1()"),/97%/);
    ev("t1Day(++S.day);S.tx.tb=S.day;t1bDay(S.day)");
    assert.equal(ev("isTier1()&&t1Holds()&&S.offers.some(t1bIs)"),true);
    ev("S=migrate(JSON.parse(JSON.stringify(packSave(S))));compute()");
    assert.equal(ev("isTier1()&&S.offers.some(t1bIs)"),true,'held qualification survives reload');
    ev("S.tx.ovr.lvl={k:'cut',d:S.day};compute();for(let i=0;i<14;i++)t1Day(++S.day)");
    assert.equal(ev("isTier1()&&S.tx.t1.m===14&&S.offers.some(t1bIs)"),true);
    ev("t1Day(++S.day)");
    assert.equal(ev("!isTier1()&&t1Cure()&&!S.offers.some(t1bIs)"),true);
    ev("delete S.tx.ovr.lvl;compute();for(let i=0;i<30;i++)t1Day(++S.day)");
    assert.equal(ev("isTier1()&&!S.tx.t1.l&&!S.tx.t1.n1"),true);
    assert.deepEqual(errors,[]);
  }
});

test('T02: routine upgrades auto-revalidate N-1 in background worker without dropping Tier 1 streak, and warn without worker', async () => {
  const page=load(),worker=load(),{ev}=page;
  page.dom.window.structuredClone=worker.dom.window.structuredClone=globalThis.structuredClone;
  backbone(ev,false);
  await ev('t1Drill()');
  ev('for(let i=0;i<20;i++)dayTick()');
  assert.equal(ev('S.tx.t1.r'),20);
  // Without worker: routine upgrade warns once with a drill button instead of staying silent.
  ev("S.pops.fra.routers++;compute();dayTick()");
  assert.equal(ev('S.tx.t1.r===20&&S.tx.t1.m===1'),true);
  assert.ok(ev("!!document.querySelector('#toasts [data-act=t1Open]')"),'stale drill reminder toast shown when worker is unavailable');
  // With worker: another routine upgrade dispatches background preview, refreshes n1, and credits the day seamlessly.
  ev("window.__q=[];rwOn=()=>true;rwStart=()=>({postMessage:m=>__q.push(structuredClone(m))})");
  worker.ev('window.postMessage=m=>{window.__out=structuredClone(m)}');
  ev("S.tx.t1.m=0;S.pops.lon.routers++;compute();dayTick()");
  assert.equal(ev('__q.length'),1,'background worker auto-drill queued');
  while(ev('__q.length')>0){
    worker.dom.window.__m=ev('__q.shift()');
    worker.ev('rwServe(__m)');
    page.dom.window.__ans=worker.ev('__out');
    ev('rwMsg(__ans)');
    await new Promise(resolve=>setImmediate(resolve));
  }
  assert.ok(ev('t1Resilience()>=T1_N1'));
  assert.equal(ev('S.tx.t1.r===21&&S.tx.t1.m===0'),true,'streak continues uninterrupted after background re-certification');
  page.dom.window.close();worker.dom.window.close();
  assert.deepEqual([...page.errors,...worker.errors],[]);
});

