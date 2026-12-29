const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function network(t){
  const g=load({seed:2006,lang:'zh',online:false});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.ev(`UI.startCity='fra';ACT.start({});closeModal();S.cash=1e10;S.lvl=20;S.rules.chaos='none';S.nextFail=S.nextEvent=1e8;
    for(const c of ['par','ams','lon']){ACT.buildPop({city:c});closeModal();}
    for(const p of Object.values(S.pops))p.rgen=RG_TOP;
    S.links=['par','ams','lon'].map((b,i)=>({a:'fra',b,id:'lx'+i,kind:'wave',tier:3,ready:0,km:450,cut:0,trench:'t'+i,mo:3500}));
    S.day=20;opsStart(true);compute();
    window.openDivision=k=>{hubGroupAct('unitKind',{v:k});const q=hubTerms();return q.ok&&hubGroupAct('openUnit',{pair:q.v.k,k,g:q.g})};
    window.reload=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute()};`);
  return g.ev;
}
test('two systems with no common fibre can share a shore; a drill cuts the landing and the next run compares a route outside the fault domain',t=>{
  const ev=network(t);
  ev(`S.links[0].sub=S.links[1].sub=true;compute();
    window.trial=hubStress('landing','fra');`);
  assert.ok(ev("trial.landing==='fra'&&trial.cut.length===2&&trial.shared[0][1]===2&&trial.grade!=='S'"));
  assert.ok(ev("labScenario('single','lx0').cut.length===1"));
  ev(`hubGroupAct('stress',{k:'landing',target:'fra'});S.links[1].a='lon';compute();
     hubGroupAct('stress',{k:'landing',target:'fra'});`);
  assert.ok(ev("hubDraft().previous.cut.length===2&&hubDraft().trial.cut.length===1&&hubDraft().trial.shared.length===0"));
});
test('every exercise preserves actual topology, finances, incident log, observation samples, next random number and route worker generation',t=>{
  const ev=network(t);
  ev(`S.biz.push({type:'stream',city:'par',id:'serve',bw:150,rate:75,mood:80,reqs:[],name:'TV',since:1});
    compute();window.orig=JSON.stringify(S);window.gen=RW.gen;window.live=R;
    window.runs=LAB_KINDS.map(k=>hubStress(k));`);
  assert.ok(ev('runs.length===11&&runs.every(x=>x.retained>=0&&x.retained<=1&&Number.isFinite(x.dayLoss))'));
  assert.ok(ev("runs.find(x=>x.k==='video').extra>0"));
  assert.ok(ev("runs.find(x=>x.k==='cores').down.length===2"));
  assert.ok(ev('JSON.stringify(S)===orig&&RW.gen===gen&&live===R'));
  ev("labShow(runs[0]);ACT.labReturn({repeat:true})");
  assert.ok(ev("UI.hubSection==='plant'&&!LAB_MAP&&JSON.stringify(S)===orig"));
});
test('cross-career divisions unlock progressively and cannot evade location, site and bandwidth checks',t=>{
  const ev=network(t);
  assert.equal(ev("S.lvl=10;openDivision('core')"),false);
  assert.equal(ev("S.lvl=20;openDivision('compute')"),false);
  assert.equal(ev("openDivision('edge')"),false);
  assert.equal(ev("openDivision('glass')"),false);
  assert.equal(ev("openDivision('core')"),true);
  ev('compute();reload()');
  assert.equal(ev('R.l2.divisioncore'),ev("10*opsTideScale(hubG().units[0].a,'office')"));
  assert.ok(ev('hubG().units[0].local===true&&hubUnitLedger(hubG().units[0],R).income===R.hubMoney.group.income'));
});
test('a budget grows one proven unit only once per eligible month and does not reset annual spend on load',t=>{
  const ev=network(t);
  ev(`openDivision('core');openDivision('access');
    hubGroupAct('unitLimit',{v:1e7});hubGroupAct('unitFirst',{v:'core'});S.ops.policy.budget=25e6;
    for(const x of hubG().units)x.run=99;
    do S.day++;while(cal(S.day).d!==1);
    compute();window.cash0=S.cash;divisionDay(R);divisionDay(R);compute();`);
  assert.ok(ev("hubG().plan.spent===cash0-S.cash&&hubG().plan.spent>0&&hubG().units[0].g===40&&hubG().units[1].g===10"));
  ev("window.paid=hubG().plan.spent;reload();divisionDay(R)");
  assert.ok(ev('paid===hubG().plan.spent&&S.cash===cash0-paid'));
});
