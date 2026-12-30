// Routing, pricing and forecast controls share the same time-of-day profiles.
const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function setup(t,hyper=false){
  const g=load({seed:235});
  t.after(()=>g.dom.window.close());
  g.dom.window.structuredClone=globalThis.structuredClone;
  g.ev(`UI.pitched=true;ACT.start({});${hyper?"ACT.charter({k:'hyper'});":''}
    closeModal();UI.speed=0;S.lvl=8;S.day=14;S.cash=1e10;for(const g of GOALS)S.done[g.id]=0;S.rules.chaos='none';S.nextEvent=S.nextFail=1e9;
    S.pops={fra:{routers:3,rgen:RG_TOP,down:0},par:{routers:3,rgen:RG_TOP,down:0}};
    S.biz=[];S.transit=[];S.ixp={};S.caches=[];S.pni=[];S.hist=[];
    S.links=[{id:'fiber',a:'fra',b:'par',km:500,kind:'wave',tier:1,mo:1,ready:0,cut:0}];compute();`);
  return g;
}

test('peak hour follows local time, office and home demand diverge at weekends, deferred work is conserved',t=>{
  const {ev,errors}=setup(t);
  assert.equal(ev('R.tide'),undefined);
  ev('opsStart();compute()');
  const peak=(c,k)=>ev(`(()=>{const x=opsTideCurve('${c}','${k}');return x.indexOf(Math.max(...x))})()`);
  assert.equal(peak('sha','home'),13);
  assert.equal(peak('nyc','home'),2);
  assert.equal(peak('fra','office'),14);
  assert.ok(ev("opsTideScale('fra','home',19)>1&&opsTideScale('fra','office',19)<1"));
  assert.ok(ev("opsTideScale('sha','office',dayOf(1,10,11))>opsTideScale('sha','office',dayOf(1,10,5))"));
  assert.ok(ev(`TIDE_FLEX.every(k=>['fra','bom'].every(c=>
    Math.abs(opsTideMean(opsTideCurve(c,k,14,'night'))-opsTideMean(opsTideCurve(c,k,14,'day')))<1e-10))`));
  assert.deepEqual(errors,[]);
});

test('day/night projects on one path share peak capacity without freeing slots held by dedicated circuits or crossing outages',t=>{
  const {ev,errors}=setup(t);
  ev(`opsStart();opsMarketFlows=()=>['video','backup'].map(kind=>({id:'mktC'+kind,kind,a:'fra',b:'par',name:kind,bw:65}));
    S.biz.push({type:'l2vpn',id:'leased',bw:10,rate:5,name:'Dedicated',city:'fra',city2:'par',reqs:[]});compute()`);
  assert.ok(ev("R.hubFlows.length===2&&R.hubFlows.every(x=>x.used<x.peak)"));
  assert.equal(ev('R.l2.leased'),10);
  assert.ok(ev('Math.abs(R.load.fiber-100)<1e-6'));
  ev("ACT.hubDo({action:'tidePriority',d:{v:'media'}})");
  assert.equal(ev('R.l2.mktCvideo'),65);
  assert.ok(ev('R.l2.mktCbackup<65&&R.load.fiber<=100.00001'));
  const cash=ev('S.cash');
  ev("ACT.hubDo({action:'tideBand',d:{v:'night'}})");
  assert.ok(ev('R.hubFlows.every(x=>x.used===x.peak)'));
  assert.equal(ev('R.l2.leased'),10);
  assert.ok(ev('R.load.fiber<100&&R.load.fiber>70'));
  assert.ok(ev('Math.abs(Math.max(...opsTidePlot(S.day).span(S.links[0]))-R.load.fiber)<1e-6'));
  assert.equal(ev('S.cash'),cash);
  ev('S.links[0].cut=S.day+3;compute()');
  assert.ok(ev('R.hubFlows.every(x=>x.used===0)&&!R.load.fiber'));
  assert.deepEqual(errors,[]);
});

test('rolling port percentiles include 240 interval means, survive saves and worker transfer, and replace today exactly once',t=>{
  const {ev,errors}=setup(t);
  ev(`S.pops.par.bb={d:60};S.transit.push({id:'tx',city:'fra',net:'cog',tier:2,down:0,hist:[500]});opsStart();compute()`);
  assert.equal(ev('R.p95.tx'),500,'old history is used until replaced');
  assert.ok(ev(`(()=>{const a=opsTidePlot(S.day).port(S.transit[0]);
    return R.tide.ports.$tx.every((n,i)=>Math.abs((a[i*3]+a[i*3+1]+a[i*3+2])/3-n)<1e-6)})()`));
  ev(`for(let i=0;i<32;i++){
     S.day++;compute();S.transit[0].hist.push(R.useT.tx);S.transit[0].hist=S.transit[0].hist.slice(-30);
     duplexDay(R,false);opsTideDay(R);S.hist.push({d:S.day,dem:R.demand,srv:R.served});
   }`);
  assert.equal(ev('S.hub.tide.ports.$tx.length'),241);
  assert.ok(ev(`S.meterDir['T:tx'].slice(2).every(samples=>samples.length===240)`));
  const p=ev('R.p95.tx');
  assert.ok(ev(`Math.abs(R.p95.tx-Math.max(...S.meterDir['T:tx'].slice(2).map(opsTideP95)))<.001`));
  assert.ok(p>1&&p<ev('Math.max(...S.transit[0].hist)'));
  assert.ok(Math.abs(p-ev('opsTideP95(S.hub.tide.ports.$tx.slice(1))'))<.001);
  ev('compute()');
  assert.equal(ev('R.p95.tx'),p);
  const signature='JSON.stringify([R.tide,R.p95,opsTidePlot(S.day).span(S.links[0])])',before=ev(signature);
  ev('{const {o,p,tr}=rwPack(R),c=structuredClone({o,p},{transfer:tr});R=rwUnpack(c.o,c.p);}');
  assert.equal(ev(signature),before);
  ev('S=migrate(JSON.parse(JSON.stringify(S)));compute()');
  assert.equal(ev('S.hub.tide.ports.$tx.length'),241);
  assert.equal(ev('R.p95.tx'),p);
  assert.ok(ev(`S.meterDir['T:tx'].slice(2).every(samples=>samples.length===240)`));
  ev("S.hub.tide.band='broken';S.hub.tide.ports.$tx[5]=-1;S=migrate(JSON.parse(JSON.stringify(S)));compute()");
  assert.ok(ev("S.hub.tide.band==='day'&&!S.hub.tide.ports.$tx&&Number.isFinite(R.cost.transit)"));
  // A port with both customer downloads and source uploads must chart hourly busy-side load.
  ev("S.biz.push({id:'host',type:'host',city:'par',bw:50,rate:100,name:'Host',reqs:[],mood:80});compute()");
  assert.ok(ev(`[S.day,S.day+1].every(day=>{
    const plot=opsTidePlot(day),series=plot.data.series;
    const busy=(curve,pair)=>curve.every((v,h)=>Math.abs(v-Math.max(pair[0][h],pair[1][h]))<1e-6);
    return busy(plot.port(S.transit[0]),series.useTDir.tx)&&busy(plot.span(S.links[0]),series.loadDir.fiber);
  })`));
  assert.deepEqual(errors,[]);
});

test('cloud use, map forecast, replay, and per-link inspection are local to the save and read-only',t=>{
  const {ev,errors}=setup(t,true);
  ev(`S.hs.cc.DE={d:50,since:0};S.transit.push({id:'tx',city:'fra',net:'cog',tier:2,down:0,hist:[]});opsStart();compute()`);
  assert.ok(ev('R.hs.cc.DE.D===50&&R.tide.ports.$tx.some(x=>x>0)'));
  ev("S.day=19;compute()");
  assert.ok(ev("R.hs.cc.DE.D>50&&S.hs.cc.DE.d===50"));
  const state=ev('JSON.stringify(S)');
  ev(`window.innerWidth=360;UI.leftOpen=true;renderTabbar();ACT.hubOpen({tab:'tide'});ACT.hubDo({action:'tideDate',d:{v:'weekend'}});
    const slider=$('tideHours').querySelector('input');slider.value='7';slider.dispatchEvent(new Event('input',{bubbles:true}));
    ACT.hubDo({action:'tideMap'});draw(0);ACT.tideReplay()`);
  assert.ok(ev("!!TIDE_MAP.timer&&!UI.leftOpen&&opsTideInspector().hour===7&&TIDE_MAP.plot.day>S.day"));
  ev("ACT.tideLive();draw(0)");
  assert.ok(ev("TIDE_MAP.live&&!TIDE_MAP.timer&&TIDE_MAP.plot.day===S.day"));
  ev("ACT.tideReturn();ACT.openTideSpan({id:'fiber'})");
  assert.ok(ev("!TIDE_MAP&&opsTideInspector().scope==='l/fiber'&&!!$('tideHours')"));
  assert.equal(ev('JSON.stringify(S)'),state);
  assert.deepEqual(errors,[]);
});
