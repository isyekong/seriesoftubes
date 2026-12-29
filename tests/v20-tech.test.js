const test = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('./harness');
function game(t){
  const {ev,dom,errors}=load({seed:42,lang:'zh'});
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e9;S.lvl=15;S.nextFail=S.nextEvent=1e8;
    for(const city of ['lon','par']){ACT.buildPop({city});closeModal()}
    S.day=100;opsStart(true);S.day=200;opsPolicy().budget=25e6;compute();
    window.startJob=(k,id,region='*')=>techAct('techStart',{k,id,region,token:techManifest(techPreview(k,region,id))});
    window.stepJob=(n=1)=>{while(n--){S.day++;techDay();}};
    window.finishJob=()=>{for(let i=0;i<80&&S.hub.tech.batch;i++)stepJob();return !S.hub.tech.batch};
    window.reloadJob=()=>{S=JSON.parse(JSON.stringify(S));sanitize(S);compute()};`);
  return ev;
}
test('Core fabric commissioning is physical, staged and checkpoint-safe under a second failure',t=>{
  const ev=game(t);
  ev("Object.assign(S.pops.fra,{routers:2,rgen:12});techAct('techBudget',{v:5e6});window.old=nodeCap('fra');window.funds=S.cash");
  assert.ok(ev("startJob('router','fra')"));
  ev("stepJob();window.booked=S.cash;window.spent=S.hub.tech.spent");
  assert.ok(ev("nodeCap('fra')===old/2&&booked===funds-spent&&spent>0"));
  ev("reloadJob();techDay()");
  assert.ok(ev("nodeCap('fra')===old/2&&S.cash===booked&&S.hub.tech.spent===spent"));
  ev("S.pops.fra.rdown=S.day+3;stepJob()");
  assert.ok(ev("S.hub.tech.batch.paused&&S.hub.tech.batch.reason==='rollback'&&nodeCap('fra')===old/2"));
  ev("stepJob(3);techAct('techPause');stepJob(3);compute()");
  assert.ok(ev("!S.hub.tech.batch&&nodeCap('fra')===old*2&&techPortG('fra',12)===6400&&cachePerPort('fra')===64&&S.cash===booked&&R.tech.maintenance>0"));
  ev("reloadJob()");
  assert.ok(ev("nodeCap('fra')===old*2&&!startJob('router','fra')"));
});
test('All router generations, budget deferral, stale quote, pause and an old save',t=>{
  const ev=game(t);
  ev("delete S.hub.tech;S.pops.par.routers=2;reloadJob();techAct('techBudget',{v:50000})");
  assert.ok(ev("!S.hub.tech.batch&&!techPreview('router','CN').length&&!techAct('techStart',{k:'router',token:0})"));
  assert.ok(ev("startJob('router',undefined,'EU')"));
  ev("stepJob();techAct('techPause');stepJob(4)");
  assert.ok(ev("S.hub.tech.done===1&&S.hub.tech.batch.paused&&S.hub.tech.batch.queue.length===2"));
  ev("techAct('techPause');stepJob(3)");
  assert.ok(ev("S.hub.tech.spent<=5e4&&S.hub.tech.batch.reason==='limit'"));
  assert.ok(ev("finishJob()"));
  ev("techAct('techBudget',{v:5e6});window.gens=[techPortG('fra',S.pops.fra.rgen)];for(let j=0;j<4;j++){stepJob();startJob('router','fra');finishJob();gens.push(techPortG('fra',S.pops.fra.rgen))}");
  assert.equal(ev("gens.join(',')"),'400,800,1600,3200,6400');
  assert.ok(ev("!techPanel().includes('undefined')"));
});
test('Real line and SDM upgrades preserve lit wavelengths and boost physical spectrum and power',t=>{
  const ev=game(t);
  ev(`S.links=[{id:'x',a:'fra',b:'par',kind:'df',own:true,sys:'lite',ready:0,km:450,ch:['zr4'],pairs:1},
    {id:'y',a:'fra',b:'lon',kind:'df',own:true,sub:true,sys:'roadm',ready:0,km:1100,ch:['tp16'],pairs:1}];
    techAct('techBudget',{v:5e6});window.x=S.links[0];window.y=S.links[1];compute();window.bs=[dfLit(x),ghzMax(x),chMax(y),pwrMax(y),R.cost.optical];`);
  assert.ok(ev("startJob('optic','x')&&finishJob()&&x.sys==='roadm'&&ghzMax(x)>bs[1]"));
  assert.ok(ev("startJob('optic','x')&&finishJob()&&x.sys==='cl'&&dfLit(x)===bs[0]"));
  assert.ok(ev("startJob('sdm','y')&&finishJob()&&pwrMax(y)===bs[3]*1.5&&chMax(y)===bs[2]*1.5&&y.pairs===1&&!startJob('sdm','y')"));
  ev("compute()");
  assert.ok(ev("R.cost.optical<bs[4]&&R.tech.optics>0&&R.tech.maintenance>0"));
  ev("reloadJob()");
  assert.ok(ev("techSdm(S.links[1])&&R.tech.optics>0"));
});
test('Five service stages, life extension, renewal, intelligent TE and cooling alter actual costs and transit load',t=>{
  const ev=game(t);
  ev("Object.assign(S.pops.fra,{rgen:12,rday:0});S.day=4300;S.core={run:3};S.te={on:true};window.plantCost=hubPlant('fra').fee");
  assert.equal(ev("[1,1300,2100,3400,4300].map(d=>techStage('fra',d)).join(',')"),'0,1,2,3,4');
  assert.ok(ev("plantCost>0&&startJob('extend','fra')&&finishJob()&&techSupport('fra')&&hubPlant('fra').fee<plantCost"));
  assert.ok(ev("startJob('renew','fra')&&finishJob()&&hubPlant('fra').fee===0"));
  ev("window.beforePass=corePass('fra');compute();window.popsPrice=R.cost.pops");
  assert.ok(ev("startJob('smart','fra')&&finishJob()&&corePass('fra')<beforePass"));
  assert.ok(ev("startJob('liquid','fra')&&finishJob()&&techLiquid('fra')"));
  ev("compute()");
  assert.ok(ev("R.cost.pops<popsPrice&&R.cost.pops>=0&&R.rev.hub===0"));
  ev("S.te.on=false");
  assert.ok(ev("corePass('fra')===beforePass"));
});
