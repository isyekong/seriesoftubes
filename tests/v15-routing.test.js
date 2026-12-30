// The same 24 values must survive path changes, the worker wire and billing.
// No display-only extrapolation from the largest endpoint or a daily peak.
const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function setup(t){
  const g=load({seed:235});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.dom.window.structuredClone=globalThis.structuredClone;
  g.ev(`UI.pitched=true;ACT.start({});closeModal();UI.speed=0;S.lvl=8;S.day=16;S.cash=1e10;
    for(const g of GOALS)S.done[g.id]=0;
    S.rules.chaos='none';S.nextEvent=S.nextFail=1e9;
    S.pops={};S.biz=[];S.transit=[];S.ixp={};S.caches=[];S.pni=[];S.hist=[];
    for(const c of ['nyc','bos','tok','fra','par','lax','sea'])S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    window.wire=(id,a,b,tier=2)=>({id,a,b,km:500,kind:'wave',tier,mo:1,ready:0,cut:0});
    S.links=[wire('a','nyc','fra'),wire('b','tok','fra'),wire('c','bos','fra'),wire('bridge','fra','par',1),wire('island','lax','sea')];
    S.pops.nyc.bb={d:60};S.pops.tok.bb={d:60};
    S.transit.push({id:'tx',city:'par',net:'cog',tier:2,down:0,hist:[]});
    opsStart();compute();
    window.near=(x,y)=>Math.abs(x-y)<1e-6;
    window.allHours=fn=>Array.from({length:24},(_,i)=>i).every(h=>fn(R.tide.series,h));`);
  return g;
}

test('civil offsets and date rollovers preserve the work of every flexible job across a weekend',t=>{
  const {ev}=setup(t);
  assert.ok(ev(`CITIES.every(c=>own(TIDE_LOCAL,c.id)||own(TIDE_TZ,c.cc))`));
  assert.ok(ev(`opsTideZone('adl')===9.5&&opsTideZone('yyt')===-3.5&&opsTideZone('bom')===5.5&&opsTideZone('lax')===-8`));
  assert.ok(ev(`opsTideLocal('bom',19,18).day===19&&opsTideLocal('bom',19,18).hour===.5&&
    opsTideLocal('yyt',2,18).day===17&&opsTideLocal('yyt',2,18).hour===22.5`));
  assert.ok(ev(`['bom','adl','nyc','sha'].every(c=>[18,19,20,21].every(d=>
    TIDE_FLEX.every(k=>near(opsTideMean(opsTideCurve(c,k,d,'day')),opsTideMean(opsTideCurve(c,k,d,'night'))))&&
    TIDE_SERVICE.realtime.every(k=>opsTideCurve(c,k,d,'day')===opsTideCurve(c,k,d,'night'))))`));
  const work=ev('opsTideMean(R.tide.series.cityDem.nyc)');
  const morning=ev('Array.from(R.tide.series.cityDem.nyc.slice(0,12))');
  ev("hubObserve(12);S.hub.tide.band='night';compute()");
  assert.deepEqual(ev('Array.from(R.tide.series.cityDem.nyc.slice(0,12))'),morning);
  assert.ok(Math.abs(ev('opsTideMean(R.tide.series.cityDem.nyc)')-work)<1e-7);
  ev("hubObserve(18);S.hub.tide.band='day';compute()");
  assert.ok(Math.abs(ev('opsTideMean(R.tide.series.cityDem.nyc)')-work)<1e-7);
});

test('a shared corridor routes more work across time zones than at coincident peaks, including IX and PNI spills',t=>{
  const {ev}=setup(t);
  // The bridge now constrains RX (85% of these households' demand).
  // Two local peaks need to exceed 100G RX for this spill fixture.
  ev('S.pops.nyc.bb.d=S.pops.tok.bb.d=69;compute()');
  const spread=ev('R.served');
  assert.ok(ev('R.demand>100&&R.load.bridge<100&&R.served>100'));
  assert.ok(ev(`allHours((s,h)=>near(s.load.bridge[h],s.load.a[h]+s.load.b[h])&&
    near(s.useT.tx[h],s.load.bridge[h])&&near(s.nodeLoad.par[h],s.useTDir.tx[0][h]+s.useTDir.tx[1][h])&&
    s.citySrv.tok[h]<=s.cityDem.tok[h]+1e-7)`));
  ev(`S.pops.bos.bb=S.pops.tok.bb;delete S.pops.tok.bb;compute()`);
  assert.ok(ev('near(R.load.bridge,100)'));
  assert.ok(ev('R.served')<spread-1);
  assert.ok(ev('Math.max(...opsTideForecast(S.day+1).series.load.bridge)>100'));
  ev(`S.ixp.par=1;S.rs.par=true;S.pni=[{id:'peer',city:'par',net:'ggl',tier:0,n:1}];compute()`);
  assert.ok(ev('R.useIx.par>0&&R.usePni.peer>0&&R.useT.tx<90'));
  assert.ok(ev(`allHours((s,h)=>s.load.bridge[h]<=100.000001&&
    near(s.load.bridge[h],s.useT.tx[h]+s.usePni.peer[h]+s.useIx.par[h])&&
    near(s.loadDir.bridge[0][h]+s.loadDir.bridge[1][h],s.nodeLoad.fra[h]))`));
  assert.ok(ev(`R.tide.ports.$tx.every((v,i)=>near(v,R.tide.series.useT.tx.slice(i*3,i*3+3).reduce((a,x)=>a+x,0)/3))`));
  assert.ok(ev('near(R.p95.tx,opsTideP95(R.tide.ports.$tx))'));
});

test('a midday cut changes only future samples, reuses unrelated trees, and a repair cannot bill the interruption',t=>{
  const {ev}=setup(t);
  ev(`window.morning=R.tide.ports.$tx.slice();window.island=RC.g.D[CIDX.lax];window.beforeCut=RC.g.D[CIDX.nyc];
    hubObserve(12);S.links[3].cut=S.day+3;compute()`);
  assert.ok(ev(`island===RC.g.D[CIDX.lax]&&beforeCut!==RC.g.D[CIDX.nyc]`));
  assert.ok(ev(`R.tide.ports.$tx.every((v,i)=>near(v,i<4?morning[i]:0))&&R.useT.tx===0`));
  ev(`hubObserve(18);S.links[3].cut=0;compute()`);
  assert.ok(ev('island===RC.g.D[CIDX.lax]'));
  assert.ok(ev(`R.tide.ports.$tx.every((v,i)=>near(v,i<4||i>=6?morning[i]:0))&&R.useT.tx>0`));
  const signature='JSON.stringify([R.tide,R.p95,R.cost.transit])',repaired=ev(signature);
  ev('RC.on=false;compute();RC.on=true');
  assert.equal(ev(signature),repaired);
  ev(`{const {o,p,tr}=rwPack(R),c=structuredClone({o,p},{transfer:tr});R=rwUnpack(c.o,c.p);}`);
  assert.equal(ev(signature),repaired);
  ev('S=migrate(JSON.parse(JSON.stringify(S)));compute()');
  assert.ok(ev('R.tide.ports.$tx.slice(4,6).every(n=>n===0)'));
  ev('S.day++;S.links[3].cut=S.day+3;compute()');
  assert.ok(ev('!R.useT.tx&&R.p95.tx===0&&R.tide.ports.$tx.every(x=>x===0)'));
});

test('time and corridor scoped QoS share the occupied wave but never borrow a hard reservation',t=>{
  const {ev}=setup(t);
  ev(`opsMarketFlows=()=>['video','backup'].map(kind=>({id:'mktC'+kind,kind,a:'fra',b:'par',name:kind,bw:65}));
    S.biz.push({type:'l2vpn',id:'leased',bw:10,rate:5,name:'Dedicated',city:'fra',city2:'par',reqs:[]});
    S.hub.tide.priority='media';S.hub.tide.scope='lax|sea';compute();
    window.first=R.tide.series.hub.mktCvideo.slice();
    S.hub.tide.scope='fra|par';S.hub.tide.busy={from:18,to:2};compute()`);
  assert.ok(ev(`R.tide.series.hub.mktCvideo.some((x,h)=>opsTideActive(h)&&x>first[h]+1e-7)&&
    R.tide.series.hub.mktCvideo.every((x,h)=>opsTideActive(h)||near(x,first[h]))`));
  assert.ok(ev(`R.l2.leased===10&&allHours((s,h)=>s.load.bridge[h]<=100.000001&&
    near(s.load.bridge[h],10+s.hub.mktCvideo[h]+s.hub.mktCbackup[h]+s.useT.tx[h]))`));
  ev(`S.links[3].l2Only=true;S.links.push({...wire('internet','fra','par',1),noL2:true});compute()`);
  assert.ok(ev(`allHours((s,h)=>near(s.load.bridge[h],10+s.hub.mktCvideo[h]+s.hub.mktCbackup[h])&&
    near(s.load.internet[h],s.useT.tx[h]))`));
  ev('S.links.pop();compute()');
  assert.ok(ev(`R.useT.tx===0&&allHours((s,h)=>near(s.load.bridge[h],10+s.hub.mktCvideo[h]+s.hub.mktCbackup[h]))`));
});
