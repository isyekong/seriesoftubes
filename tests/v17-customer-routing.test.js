const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function setup(t){
  const g=load({seed:98});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.dom.window.structuredClone=globalThis.structuredClone;
  g.ev(`UI.pitched=true;ACT.start({});closeModal();UI.speed=0;S.lvl=8;S.day=16;S.cash=1e10;
    for(const g of GOALS)S.done[g.id]=0;S.rules.chaos='none';S.nextEvent=S.nextFail=1e9;
    S.pops={};S.biz=[];S.transit=[];S.ixp={};S.caches=[];S.pni=[];S.hist=[];
    for(const c of ['fra','par','ams','lon'])S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    window.wire=(id,a,b,tier=1)=>({id,a,b,km:500,kind:'wave',tier,mo:1,ready:0,cut:0,trench:id});
    S.links=[wire('fp','fra','par'),wire('pa','par','ams'),wire('pl','par','lon')];
    opsStart();compute();
    window.grant=(t='video',g=30,k='fra|par',cities=k.split('|'),extra={})=>({id:'mktC'+t,side:'client',k,t,net:OM_PARTNER[t],cities,g,rate:100,until:80,lat:0,unit:1,quality:0,days:0,...extra});
    window.result=()=>omClientService(omBook()[0],R);
    window.near=(a,b)=>Math.abs(a-b)<1e-6;`);
  return g.ev;
}

test('video consumes its named ASN, remote transit, IX, PNI and cache, without inventing a private circuit',t=>{
  const ev=setup(t);
  ev(`omBook().push(grant());compute()`);
  assert.ok(ev("R.demTo.nfx===30&&result().sf===0&&R.hubMoney.market.income===0&&!R.egT.l2&&!R.l2.mktCvideo"));
  ev(`S.transit.push({id:'tx',city:'par',net:'cog',tier:2,down:0,hist:[]});compute()`);
  assert.ok(ev("result().sf===1&&near(R.useT.tx,27)&&near(R.useTDir.tx[1],3)&&near(R.loadDir.fp[0],1.5)&&near(R.load.fp,13.5)&&result().hot==='fp'"));
  assert.ok(ev("near(R.netEg.nfx.t,30)&&R.p95.tx>0&&R.hubMoney.market.income===3000"));
  ev(`S.links[0].cut=S.day+5;compute()`);
  assert.ok(ev("near(result().sf,.5)&&near(R.hubMoney.market.income,1500)&&near(R.useT.tx,13.5)&&near(R.useTDir.tx[1],1.5)"));
  ev(`S.links[0].cut=0;S.ixp.fra=1;S.peers['nfx@fra']=true;compute()`);
  assert.ok(ev("result().ix>0&&near(R.useIx.fra,27)&&near(R.useIxDir.fra[1],3)&&near(R.useT.tx,0)"));
  ev(`S.ixp={};S.pni.push({id:'peer',city:'par',net:'nfx',tier:1,n:1});compute()`);
  assert.ok(ev('near(result().pni,1)&&near(R.usePni.peer,27)&&near(R.usePniDir.peer[1],3)&&near(R.useT.tx,0)'));
  ev(`S.caches.push({id:'ca',city:'fra',net:'nfx'});compute()`);
  assert.ok(ev('near(result().cache,.85)&&near(R.useCache.ca,25.5*.9)&&near(R.useCacheDir.ca[1],25.5*.1)&&near(R.usePni.peer,4.5*.9)&&near(R.usePniDir.peer[1],4.5*.1)'));
  const signature='JSON.stringify([R.clients,R.tide,R.netEg.nfx,R.hubMoney.market])',before=ev(signature);
  ev(`{const {o,p,tr}=rwPack(R),c=structuredClone({o,p},{transfer:tr});R=rwUnpack(c.o,c.p);}`);
  assert.equal(ev(signature),before);
});

test('content grants claim natural demand before adding new traffic, once per AS, city and hour',t=>{
  const ev=setup(t);
  ev(`S.pops.fra.bb={d:150};S.transit.push({id:'tx',city:'fra',net:'cog',tier:2,hist:[]});compute();
    window.original=R.demTo.nfx;window.demand=R.demand;window.natural=R.tide.series.cityDem.fra.slice();
    window.small=grant('video',original*.1,'fra|par',['fra','par'],{cityPool:[100,0]});
    omBook().push(small);compute()`);
  assert.ok(ev("original>0&&near(R.demTo.nfx,original)&&near(R.demand,demand)&&near(result().sf,1)"));
  assert.ok(ev('natural.every((g,h)=>near(g,R.tide.series.cityDem.fra[h]))'));
  ev(`small.g=original*3;compute()`);
  assert.ok(ev('near(R.demTo.nfx,small.g)&&near(R.demand,demand+small.g-original)'));
  assert.ok(ev(`natural.every((g,h)=>near(R.tide.series.cityDem.fra[h],
      g+Math.max(0,small.g*opsTideCurve('fra','video')[h]-original*g/Math.max(...natural))))`));
  assert.ok(ev(`near(R.hubMoney.market.income,small.g*small.rate)&&S.biz.length===0`));
  assert.ok(ev(`opsTideForecast(S.day+1).series.cityDem.fra.every((g,h)=>near(g,R.tide.series.cityDem.fra[h]))`));
});

test('multipoint finance uses multiple hops, measures loss, independent protection and end-to-end latency',t=>{
  const ev=setup(t);
  ev(`omBook().push(grant('finance',60,'ams|fra',['fra','ams','lon'],{diverse:true}));compute()`);
  assert.ok(ev('near(R.load.fp,60)&&near(R.load.pa,30)&&near(R.load.pl,30)&&result().sf===1'));
  assert.ok(ev('result().lat>linkLat(S.links[0])&&result().jitter>0&&result().sla===.5'));
  ev(`S.links[1].cut=S.day+2;compute()`);
  assert.ok(ev('near(result().sf,.5)&&near(result().moved,30)&&near(result().loss,.5)'));
  ev(`S.links[1].cut=0;S.links.push(wire('fa','fra','ams'),wire('fl','fra','lon'));compute()`);
  assert.ok(ev('result().protection===1&&result().sla===1'));
  ev(`S.links[3].trench=S.links[1].trench;compute()`);
  assert.ok(ev('result().protection<1&&result().sla<1'));
  ev(`omBook()[0].lat=.1;compute()`);
  assert.ok(ev('result().sf===1&&result().sla<.1'));
});

test('a two-city project can quote a real multi-hop route and loses its backup on a shared landing',t=>{
  const ev=setup(t);
  ev(`S.links.push(wire('la','lon','ams'),wire('fl','fra','lon'));
    window.quote=()=>omClientCorridor('ams|fra');`);
  assert.ok(ev("compute();quote().paths.every(p=>p.length===2)&&quote().protected>0&&omQuote(quote()).spot>0"));
  ev(`S.links[0].sub=true;S.links[4].sub=true;compute()`);
  assert.equal(ev('quote().protected'),0);
  ev(`S.links[0].cut=S.links[4].cut=S.day+2;compute()`);
  assert.equal(ev('quote()'),null);
});

test('IP protection requires independent handoff capacity and an independent route on every remote hop',t=>{
  const ev=setup(t);
  ev(`omBook().push(grant('game',30,'fra|par',['fra','par'],{cityPool:[1,0],diverse:true}));
    S.pni.push({id:'direct',city:'par',net:OM_PARTNER.game,tier:1,n:1});
    S.transit.push({id:'tx',city:'ams',net:'cog',tier:1,down:0,hist:[]});compute()`);
  assert.ok(ev('result().sf===1&&result().pni>0&&result().protection===0&&result().sla===.5'));
  ev(`S.links.push(wire('fa','fra','ams'));compute()`);
  assert.ok(ev('result().protection===1&&result().sla===1'));
  ev(`S.transit[0].down=S.day+10;compute()`);
  assert.equal(ev('result().protection'),0);
  ev(`S.transit[0].down=0;S.links[3].trench='fp';compute()`);
  assert.equal(ev('result().protection'),0);
});
