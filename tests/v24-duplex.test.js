const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function start(t){
  const g=load({seed:18,lang:'zh'}),{ev}=g;
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.dom.window.structuredClone=structuredClone;
  ev(`UI.pitched=true;UI.startCity='fra';ACT.start({});closeModal();UI.speed=0;
    S.rules.chaos='none';S.nextEvent=S.nextFail=1e9;S.lvl=8;S.day=16;S.cash=1e10;
    S.pops={};S.biz=[];S.transit=[];S.ixp={};S.caches=[];S.pni=[];S.hist=[];
    for(const c of ['fra','par','ams'])S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    window.wire=(id,a='fra',b='par',tier=1)=>({id,a,b,km:200,kind:'wave',tier,mo:1,ready:0,cut:0});
    window.tx=(id='tx',city='par',net='cog',tier=1)=>({id,city,net,tier,down:0,hist:[]});
    window.biz=(type,bw,id=type)=>({type,bw,id,city:'fra',city2:'par',name:type,reqs:[],rate:40,until:10000,mood:100,since:0});
    window.near=(a,b)=>Math.abs(a-b)<1e-6;
    window.pair=(v,x,y)=>near(v[0],x)&&near(v[1],y);
    window.reload=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute();};
    S.links=[wire('w')];S.transit=[tx()];
    // Keep these calibration flows domestic, avoiding the independent
    // cross-border loss applied to part of a global destination mix.
    cityShares=(weights,c)=>Float64Array.from(NETS,n=>n.id===(c==='fra'?'ggl':'fbk')?1:0);
    compute();`);
  return ev;
}

test('D01 two independently directed senders on a 100G wave, reverse bundle, failure and standby',t=>{
  const ev=start(t);
  ev(`S.transit=[];DUPLEX_TX.host=1;
    S.pni=[{id:'a',city:'par',net:'ggl',tier:2},{id:'b',city:'fra',net:'fbk',tier:2}];
    S.biz=[biz('host',80,'one'),{...biz('host',80,'two'),city:'par'}];compute();`);
  assert.ok(ev("near(R.served,160)&&pair(R.loadDir.w,80,80)&&near(R.load.w,80)&&near(R.nodeLoad.fra,160)"));
  ev('S.biz[0].bw=120;S.biz[1].bw=70;compute()');
  assert.ok(ev("near(R.served,170)&&pair(R.loadDir.w,100,70)&&pair(R.corridorDir['fra|par'],100,70)"));
  ev("S.links.unshift({...wire('rev','par','fra'),standby:true});compute()");
  assert.ok(ev("near(R.served,190)&&pair(R.loadDir.w,100,70)&&pair(R.loadDir.rev,0,20)"));
  ev("S.links.shift();S.links[0].a='par';S.links[0].b='fra';compute()");
  assert.ok(ev("pair(R.loadDir.w,70,100)&&pair(R.corridorDir['fra|par'],100,70)"));
  ev("S.links[0].cut=S.day+2;compute()");
  assert.ok(ev("!R.served&&!R.load.w"));
});

test('D02 downloads and origin traffic share an IPT port without sharing a queue or cache eligibility',t=>{
  const ev=start(t);
  ev("S.transit[0].city='fra';S.pops.fra.bb={d:80};S.biz=[biz('host',80)];compute()");
  assert.ok(ev("R.fl.length===2&&near(R.served,160)&&pair(R.useTDir.tx,76,84)&&near(R.useT.tx,84)&&near(R.nodeLoad.fra,160)"));
  ev('S.biz[0].bw=140;compute()');
  assert.ok(ev('near(R.useTDir.tx[1],100)&&R.fl[0].rem===0&&near(R.fl[0].gt,80)&&R.fl[1].rem>40'));
  ev("S.caches=[{id:'local',city:'fra',net:'ggl',tier:1}];compute()");
  assert.ok(ev("R.fl.every(f=>!f.cache||f.txShare===.15)&&near(R.egT.c,68)&&pair(R.useCacheDir.local,57.8,10.2)"));
  assert.ok(ev("near(R.accessEg.ggl,80)&&near(qxCache(),.85)"),"uncacheable origin uploads cannot block the cache milestone");
  assert.ok(ev("duplexShare({type:'tcust',net:'ggl'})>.5&&duplexShare({type:'tcust',net:'cmc'})<.5"));
  ev('S.biz=[];S.caches=[];compute()');
  assert.ok(ev('R.fl.length===1&&pair(R.useTDir.tx,68,12)'));
});

test('D03 multiple BGP sessions cannot each spend the entire IX, L2 earns one fee and reserves both ways',t=>{
  const ev=start(t);
  ev(`S.ixp.fra=1;S.rs.fra=true;window.nets=Array.from(ixSessions('fra')).slice(0,2);S.transit=[];S.pops.fra.bb={d:180};
    cityShares=()=>Float64Array.from(NETS,n=>nets.includes(n.id)?.5:0);compute();`);
  assert.ok(ev("near(R.useIx.fra,100)&&pair(R.useIxDir.fra,100,100*.15/.85)&&nets.length===2&&nets.every(id=>R.peerDir[id][0]>0)"));
  ev("S.ixp={};S.pops.fra.bb=null;S.biz=[biz('l2vpn',100)];compute()");
  assert.ok(ev("R.l2.l2vpn===100&&R.egT.l2===100&&pair(R.loadDir.w,100,100)&&R.rev.business===4000"));
  ev("S.links[0].noL2=true;compute()");
  assert.ok(ev("!R.l2.l2vpn&&!R.rev.business"));
  ev("S.links[0].noL2=false;S.links[0].l2Only=true;S.transit=[tx()];S.pops.fra.bb={d:5};S.biz[0].bw=60;compute()");
  assert.ok(ev("R.l2.l2vpn===60&&pair(R.loadDir.w,60,60)&&!R.served"));
});

test('D04 disjoint top 12 of 240 samples on each side are excluded independently, including month rollover',t=>{
  const ev=start(t);
  ev(`opsStart();S.day=60;S.transit[0].hist=Array(29).fill(10);
    const rx=Array(232).fill(10),up=rx.slice();
    rx.fill(100,0,12);up.fill(100,12,24);S.meterDir={'T:tx':[59,8,rx,up]};
    compute();window.billing=()=>{R.tide.portsDir.$tx=[Array(8).fill(10),Array(8).fill(10)];duplexBilling(R);};billing();`);
  assert.equal(ev('R.p95.tx'),10);
  assert.ok(ev('transitMo(S.transit[0],R.p95.tx,null)===transitMo(S.transit[0],20,null)'));
  ev('S.meterDir["T:tx"][3][24]=100;billing()');
  assert.equal(ev('R.p95.tx'),100);
  ev(`S.meterDir["T:tx"][3][24]=10;billing();duplexDay(R,false);S.hist.push({d:S.day});S.transit[0].hist.push(10);
    window.saved=JSON.stringify(S.meterDir);duplexDay(R,true);billing();`);
  assert.ok(ev('saved===JSON.stringify(S.meterDir)&&R.p95.tx===10'));
  ev('reload();reload();billing()');
  assert.ok(ev('saved===JSON.stringify(S.meterDir)&&R.p95.tx===10'));
  ev('S.day++;billing();duplexDay(R,false)');
  assert.ok(ev('S.meterDir["T:tx"][2].length===240&&R.p95.tx===10'));
});

test('D04 old daily and hourly scalar histories keep their value, contracts, cash and achievement',t=>{
  const ev=start(t);
  ev(`S.pops.fra.bb={d:100};S.transit[0].hist=Array(29).fill(37);
    S.biz=[biz('l2vpn',5)];S.won=true;delete S.meterDir;delete S.duplexVer;
    window.cash=S.cash;reload();reload();compute();`);
  assert.ok(ev("S.won&&S.cash===cash&&S.duplexVer===1&&R.l2.l2vpn===5&&R.demand===100&&pair(R.useTDir.tx,85,15)&&R.p95.tx===37"));
  ev("opsStart();S.hub.tide.ports.$tx=[S.day,...Array(240).fill(44)];reload();reload()");
  assert.ok(ev('S.cash===cash&&S.pops.fra.bb.d===100&&R.p95.tx===44'));
});

test('D06 one-way wholesale consumes owned capacity, exhausts the local pool, settles outages only once',t=>{
  const ev=start(t);
  ev(`S.links=[{...wire('glass'),kind:'df',sys:'lite',ch:['zr4'],pairs:1,own:true}];
    S.pops.fra.bb={d:75};opsStart();compute();const q=omLaneQuote(S.links[0],0);
    window.offer={id:q.link,d:0,g:q.g,start:q.start};ACT.omLane(offer);ACT.omLane(offer);
    S.links.push({...S.links[0],id:'parallel'});compute();`);
  assert.ok(ev("S.hub.market.lanes.length===1&&!omLaneQuote(S.links[1],0)&&offer.g===omLaneLimit('fra')"));
  ev(`S.day++;compute();window.x=S.hub.market.lanes[0];window.g=x.g;window.daily=omLaneInvoice(x,R);
    window.row=Array.from(R.tide.series.loadDir.glass[0]);`);
  assert.ok(ev('daily.moved===g&&daily.income===g*OM_LANE_RATE&&!daily.cost&&row.every(v=>v>=g)'));
  ev(`opsMarketDay(R);S.hist.push({d:S.day,cash:S.cash,rev:daily.income,cost:0});hubObserve(12);
    S.links[0].cut=S.day+5;compute();reload();x=S.hub.market.lanes[0];window.cut=omLaneInvoice(x,R);`);
  assert.ok(ev('near(cut.moved,g/2)&&near(cut.income,daily.income/2)&&near(cut.cost,daily.income/4)'));
  ev('window.cash=S.cash;omCloseHours(R);omCloseHours(R)');
  assert.ok(ev('near(cash-S.cash,(daily.income-cut.income+cut.cost)/monLen(S.day))'));
  ev('S.day++;S.hub.observed=null;S.links.shift();compute()');
  assert.ok(ev('omLaneInvoice(x,R).income===0&&omLaneInvoice(x,R).cost>0'));
});

test('P01 structured clone and a full worker response preserve directional arrays and all routed results',t=>{
  const ev=start(t);
  ev(`S.biz=[biz('host',80)];S.pops.fra.bb={d:80};opsStart();compute();hubObserve(9);compute();
    window.snap=()=>JSON.stringify([R,R.fl,R.ef,UI.hotMap]);
    window.message=structuredClone({seq:1,S,load:R.load,l2route:R.l2route,efg:rwEfgOut(R.efg)});
    compute();window.bytes=snap();window.postMessage=(m,transfer)=>{window.reply=structuredClone(m,{transfer});};
    rwServe(message);R=rwUnpack(reply.R,reply.ef);UI.hotMap=reply.hot;`);
  assert.ok(ev('R.tide.series.loadDir.w.length===2&&R.tide.series.useTDir.tx[0].length===24&&R.fl.length===2'));
  assert.ok(ev('snap()===bytes'));
});

test('D02 hourly source and household curves remain distinct when they peak at different times',t=>{
  const ev=start(t);
  ev(`S.pops.fra.bb={d:80};S.biz=[biz('host',80)];
    S.links[0].tier=S.transit[0].tier=2;opsStart();compute();`);
  assert.ok(ev(`const s=R.tide.series,host=opsTideMix('fra',{cache:80}),all=opsTideMix('fra',R.tide.mix.fra);
    s.citySrv.fra.every((g,h)=>near(g,all[h])&&near(g,s.cityDem.fra[h])&&near(g,s.nodeLoad.par[h])&&
    near(s.useTDir.tx[0][h],(all[h]-host[h])*.85+host[h]*.1)&&near(s.useTDir.tx[1][h],(all[h]-host[h])*.15+host[h]*.9))`));
  ev(`S.biz[0].bw=180;S.links[0].tier=S.transit[0].tier=1;compute()`);
  assert.ok(ev('R.fl[0].rem===0&&R.fl[1].rem>0&&R.tide.series.load.w.every(g=>g<=100.000001)'));
});

test('D03 an owned 400G strand with a 100G managed wave exposes exactly 300G per direction',t=>{
  const ev=start(t);
  ev(`S.links=[{...wire('glass'),kind:'df',sys:'lite',ch:['zr4'],pairs:1,own:true}];
    S.biz=[{...biz('mwave',1),g:100,slots:1,link:'glass',rate:3000}];compute()`);
  assert.ok(ev('dfLit(S.links[0])===400&&capOf(S.links[0])===300&&R.rev.business===3000'));
  ev(`S.pops.fra.bb={d:400};S.biz.push(biz('host',400));S.transit[0].tier=3;compute()`);
  assert.ok(ev('R.loadDir.glass.every(g=>g<=300.000001)&&near(R.load.glass,300)'));
  ev('S.links[0].cut=S.day+1;compute()');
  assert.ok(ev('!R.load.glass&&!R.rev.business'));
});

test('D04 metered PNI is charged by directional P95, and a partial-day interruption is credited once',t=>{
  const ev=start(t);
  ev(`S.transit=[];S.pops.fra.bb={d:50};
    cityShares=()=>Float64Array.from(NETS,n=>n.id==='ktt'?1:0);
    S.pni=[{id:'korea',city:'par',net:'ktt',tier:1,n:1,site:'a'}];
    opsStart();S.hub.until=0;S.day++;compute();hubDay(R);
    window.p=S.pni[0];window.bill=R.cost.pni;window.cash=S.cash;
    S.hist.push({d:S.day,cash,rev:R.revMo,cost:R.costMo});
    window.q=R.p95Pni.korea;hubObserve(1);S.links[0].cut=S.day+1;compute();reload();`);
  assert.ok(ev('q>R.p95Pni.korea&&bill===pniMo(p,q)&&bill>R.cost.pni'));
  ev('hubTransitClose();hubTransitClose()');
  assert.ok(ev('near(S.cash-cash,(bill-R.cost.pni)/monLen(S.day))'));
});

test('D06 pending one-way orders reserve shared routers at both ends before the first delivery day',t=>{
  const ev=start(t);
  ev(`S.transit=[];S.pops.par={routers:1,rgen:0,down:0};S.pops.lon={...S.pops.ams};
    window.glass=(id,a,b)=>({...wire(id,a,b),kind:'df',sys:'lite',ch:['zr4'],pairs:1,own:true});
    S.links=[glass('fp','fra','par'),glass('pa','par','ams'),wire('lp','lon','par',2)];
    S.biz=[{...biz('l2vpn',300),city:'lon'}];opsStart();compute();
    window.ask=d=>omLaneQuote(S.links[1],d)?.g||0;
    window.first=omLaneQuote(S.links[0],0);
    window.before=ask(1);
    ACT.omLane({id:'fp',d:0,g:first.g,start:first.start});`);
  assert.ok(ev("R.nodeCap.par===400&&R.nodeLoad.par===300&&first.g>0&&before>100-first.g"));
  assert.ok(ev("ask(1)===100-first.g&&ask(0)===100-first.g"));
  ev(`ACT.omLane({id:'pa',d:1,g:before,start:first.start});closeModal();reload()`);
  assert.ok(ev("S.hub.market.lanes.length===1&&ask(1)===100-first.g"));
  ev('S.day++;compute()');
  assert.ok(ev("R.nodeLoad.par===300+first.g&&ask(1)===100-first.g"));
  ev(`ACT.omLane({id:'pa',d:1,g:ask(1),start:S.day+1});S.day++;compute()`);
  assert.ok(ev("S.hub.market.lanes.length===2&&R.nodeLoad.par===400&&S.hub.market.lanes.every(x=>omLaneMoved(x,R)===x.g)"));
});

test('D02 uncacheable RX ingest skips local caches without blending into TX origins or skewing tide forecasts',t=>{
  const ev=start(t);
  ev(`S.transit[0].city='fra';S.pops.fra.bb={d:40};
    S.caches=[{id:'local',city:'fra',net:'ggl',tier:1}];
    S.biz=[biz('host',120,'h1'),{...biz('ingest',50,'ing1'),start:0,dur:100}];compute();`);
  // Local cache serves 85% of the 40G eyeball pool only (34G); ingest (50G, 15% TX / 85% RX) never hits cache
  // and is not throttled when host (120G, 90% TX) saturates the 100G port's TX side.
  assert.ok(ev('R.fl.length===4&&near(R.egT.c,34)&&near(R.accessEg.ggl,40)&&near(qxCache(),.85)'));
  assert.ok(ev('near(R.useTDir.tx[1],100)&&R.useTDir.tx[0]>55&&R.useTDir.tx[0]<60'));
  assert.ok(ev('R.fl.filter(f=>f.txShare===.15).length===3&&R.fl.filter(f=>f.txShare===.15).every(f=>f.rem===0)&&R.fl.some(f=>f.txShare===.9&&f.rem>15)'));
  ev(`S.caches=[];S.transit[0].tier=3;opsStart();S.hub.tide.band='day';compute();
    window.pred=opsTideForecast(S.day,'night').series;
    window.exp=[pred.cityDem.fra,...pred.useTDir.tx];
    S.hub.tide.band='night';compute();
    window.act=[R.tide.series.cityDem.fra,...R.tide.series.useTDir.tx];`);
  for(let i=0;i<3;i++){
    const diff=ev(`Math.max(...exp[${i}].map((g,h)=>Math.abs(g-act[${i}][h])))`);
    assert.ok(diff<1e-6,`ingest+host tide forecast series ${i} diverged by ${diff}`);
  }
});


test('Business contracts bill delivered Gbps even when a distant PNI slows the city',t=>{
  const ev=start(t);
  ev(`S.links[0].km=6000;S.pni=[{id:'p',city:'par',net:'ggl',tier:2,n:1,ready:0}];
    S.biz=[{...biz('stream',80),mood:3,city2:null}];compute();`);
  assert.ok(ev("near(R.served,80)&&near(R.egT.p,80)&&sfBiz(R,'fra')<.95&&sfOf(R,'fra')<.95"));
  assert.ok(ev("near(bizSf(S.biz[0]),1)&&!bizWhy(S.biz[0]).length&&!teSad()"));
  assert.equal(ev('R.rev.business'),3200);
  assert.ok(ev("custSection().includes(tr('desk.recovery'))&&custRouteInfo('stream').estimate"));
  ev('dayTick()');
  assert.ok(ev("S.biz.find(b=>b.id==='stream').mood>3"));
  ev('S.links[0].tier=0;compute()');
  assert.ok(ev("near(bizSf(S.biz[0]),10/72)&&teSad()&&bizWhy(S.biz[0]).length>0"));
  assert.ok(ev("near(R.rev.business,3200*10/72/.95)&&!custSection().includes(tr('desk.recovery'))"));
});

test('One saturated upload queue only reduces the affected contracts and event fees',t=>{
  const ev=start(t);
  ev(`S.transit[0].city='fra';
    S.biz=[biz('dia',40),biz('host',120),{...biz('ingest',50),start:0,dur:100,rate:0}];compute();`);
  // The 100G TX port carries 18G of DIA and 7.5G of ingest, leaving
  // 74.5G for 108G of hosting uploads. All downloads still fit.
  assert.ok(ev("near(bizSf(S.biz[0]),1)&&near(bizSf(S.biz[1]),74.5/108)&&near(bizSf(S.biz[2]),1)"));
  assert.ok(ev("!bizWhy(S.biz[0]).length&&bizWhy(S.biz[1]).length>0&&!bizWhy(S.biz[2]).length"));
  assert.ok(ev("near(R.rev.business,40*(40+120*74.5/108/.95))"));
  ev("eventTick(S.biz[2],S.day);R.tgtF.host=.5");
  assert.ok(ev("near(S.biz[2].srv,1)&&near(bizSf(S.biz[1]),.5*74.5/108)&&near(bizSf(S.biz[0]),1)"));
  ev("S.pops.fra.down=S.day+1;compute()");
  assert.ok(ev("S.biz.every(b=>bizSf(b)===0)"));
});

test('A shared content order only charges ordinary users for losses during their own hours',t=>{
  const ev=start(t);
  ev(`S.transit[0].city='fra';S.biz=[biz('dia',80)];opsStart();compute();
    window.baseDemand=Array.from(R.tide.series.cityDem.fra);
    omBook().push({id:'video',side:'client',k:'fra|par',t:'video',net:'ggl',cities:['fra','par'],cityPool:[100,0],
      g:200,rate:100,until:80,lat:0,unit:1,quality:0,days:0});
    compute();
    window.ratio=()=>{
      const {cityDem:d,citySrv:s}=R.tide.series;
      return baseDemand.reduce((sum,g,h)=>sum+g*s.fra[h]/d.fra[h],0)/baseDemand.reduce((sum,g)=>sum+g,0);
    };`);
  assert.ok(ev('R.tide.claims[0].base>0&&ratio()<.99&&!near(ratio(),R.citySrv.fra/R.cityDem.fra)'));
  assert.ok(ev('near(bizSf(S.biz[0]),ratio())'));
  ev('S.transit[0].tier=3;compute()');
  assert.ok(ev('near(bizSf(S.biz[0]),1)'));
});
