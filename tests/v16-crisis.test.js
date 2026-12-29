const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function setup(t){
  const h=load({seed:231});
  t.after(()=>{h.dom.window.close();assert.deepEqual(h.errors,[]);});
  h.ev(`UI.pitched=true;ACT.start({});closeModal();S.day=270;S.lvl=9;S.cash=1e9;S.nextEvent=S.nextFail=1e9;
    S.rules.chaos='none';S.rules.sea='timer';S.pops={};
    for(const c of ['mrs','sin','cpt','tok','hkg','tpe','lax','mnl'])S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    S.biz=[];S.transit=[];S.ixp={};S.caches=[];S.pni=[];S.hist=[];
    window.oCable=(id,a,b,cable,tier=1)=>({id,a,b,cable,tier,kind:'wave',sub:true,ready:0,km:cablePair(cable,a,b).km,cut:0,trench:'cab:'+cable,mo:20000});
    S.links=[oCable('red1','mrs','sin','smw6'),oCable('red2','mrs','sin','peace'),
      oCable('channel','hkg','tok','apg'),oCable('strait','hkg','tpe','c2c'),oCable('pacific','lax','mnl','plcn')];
    S.biz.push({id:'private',type:'l2vpn',name:'Circuit',city:'mrs',city2:'sin',bw:40,rate:1,reqs:[],mood:100,since:0});
    opsStart();compute();`);
  return h.ev;
}

test('Red Sea multi-cut changes actual service and scarcity, first diversions and then repairs reduce the shortage',t=>{
  const ev=setup(t);
  assert.equal(ev('R.l2.private'),40);
  assert.equal(ev("omCrisisStart('red')"),true);
  ev("compute();window.shock=omCrisis('mrs|sin')");
  assert.equal(ev('R.l2.private'),0);
  assert.ok(ev("shock>0&&omCrisis('hkg|tok')===0&&omCrisis('cai|jed')>0"));
  assert.ok(ev('S.links.slice(0,2).every(linkDown)&&S.links.slice(2).every(l=>!linkDown(l))'));
  assert.equal(ev("omCrisisStart('taiwan')"),false);
  assert.ok(ev('S.inc.length>=2&&new Set(S.inc.map(i=>i.ref)).size===S.inc.length'));
  const first=ev('JSON.stringify(S.hub.market.crisis.cuts)');
  ev("S=migrate(JSON.parse(JSON.stringify(S)));compute()");
  assert.equal(ev('JSON.stringify(S.hub.market.crisis.cuts)'),first);
  assert.equal(ev("omCrisis('mrs|sin')"),ev('shock'));
  ev(`for(const a of ['mrs','sin'])S.links.push({a,b:'cpt',id:a+'-alt',tier:1,kind:'wave',ready:0,km:12000,cut:0,mo:1000});compute()`);
  assert.equal(ev('R.l2.private'),40);
  assert.ok(ev("omCrisisInfo('mrs|sin').detour>0&&omCrisis('mrs|sin')<shock"));
  ev(`S.links.length=5;for(const i of S.inc.slice())if(i.ref.includes('smw6'))clearInc(i);
    omCrisisMorning(S.day);compute()`);
  assert.equal(ev('R.l2.private'),40);
  assert.ok(ev("omCrisis('mrs|sin')>0&&omCrisis('mrs|sin')<shock"));
  ev(`S.day=S.hub.market.crisis.until;for(const i of S.inc.slice())clearInc(i);omCrisisMorning(S.day);compute()`);
  assert.equal(ev("omCrisis('mrs|sin')"),0);
  assert.equal(ev('R.l2.private'),40);
});

test('Bashi and Taiwan damage use distinct route geometries and the normal repair ships, including shared units',t=>{
  const ev=setup(t);
  assert.ok(ev("!omSeaCross([[-179,20],[179,20]],OM_SEAS.red.box)"));
  ev(`S.rules.sea='ships';S.links.push(oCable('mirror','tok','hkg','apg'));omCrisisStart('luzon');compute()`);
  assert.ok(ev('linkDown(S.links[2])&&S.links[2].cut===S.links[5].cut&&!linkDown(S.links[3])'));
  assert.ok(ev('S.inc.some(shipSea)&&new Set(S.inc.map(i=>i.ref)).size===S.inc.length'));
  assert.ok(ev("omCrisis('hkg|tok')>0&&omCrisis('mrs|sin')===0"));
  ev(`S.day=S.hub.market.crisis.until;for(const i of S.inc.slice())clearInc(i);shipDay();
    omCrisisMorning(S.day);omCrisisStart('taiwan');compute()`);
  assert.ok(ev("linkDown(S.links[3])&&omCrisis('hkg|tpe')>0&&!linkDown(S.links[0])"));
});

test('an exposed ISP pays for outage recovery and a separate route, while a cash-starved one cannot expand',t=>{
  const ev=setup(t);
  ev(`S.rules.mods.push('rivals');S.rv=rvNew(S);
    window.exposed=S.rv.r.filter(x=>!rvNet0(x).sat).slice(0,2);
    for(const [i,x] of exposed.entries()){
      x.cash=i?1:1e9;x.cities=['mrs','sin','cpt'];x.l=[];x.out=0;
      rvLinkAdd(x,'mrs','sin','sub',0,0);
    }
    omCrisisStart('red');compute()`);
  assert.ok(ev("rvOn()&&exposed.length===2&&exposed.every(x=>x.l[0].d>S.day)"));
  assert.ok(ev('exposed[0].cash<1e9&&exposed[1].cash===0'));
  const cash=ev('exposed[0].cash');
  ev('S.day+=3;omCrisisDay(R,S.day)');
  assert.ok(ev('exposed[0].cash')<cash);
  assert.ok(ev("exposed[0].l.length===3&&exposed[1].l.length===1&&S.hub.market.crisis.backups.length===1"));
  const once=ev('exposed[0].cash');
  ev("omCrisisDay(R,S.day)");
  assert.equal(ev('exposed[0].cash'),once);
  ev(`S=migrate(JSON.parse(JSON.stringify(S)));compute();
    window.plan=S.hub.market.crisis.backups[0];
    S.day=plan.ready;compute()`);
  assert.ok(ev('omSeaProtected(S.hub.market.crisis,plan.id,plan.k,S.day)'));
});

test('quiet worlds and old saves cannot create fictitious crisis payouts',t=>{
  const ev=setup(t);
  ev('for(let i=0;i<1000;i++){S.day++;omCrisisMorning(S.day)}');
  assert.equal(ev('S.hub.market.crisis'),null);
  assert.equal(ev("omCrisisClean(S,{zone:'red',from:S.day,until:1e9,cuts:[{ref:'invalid',until:1e9}],impacts:[]})"),null);
  assert.equal(ev("omCrisis('hkg|tok')"),0);
});
