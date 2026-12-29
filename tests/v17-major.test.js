const assert=require('node:assert/strict');
const test=require('node:test');
const {load}=require('./harness');
function firm(t){
  const {ev,dom,errors}=load({seed:171});
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  ev(`beginNetwork("Long haul","lon",{mode:"sandbox"});closeModal();S.cash=1e11;S.lvl=21;
    S.nextFail=S.nextEvent=1e9;S.rules.chaos="none";S.day=89;S.links=[];
    window.connect=(a,b,km)=>{
      for(const c of [a,b])S.pops[c]={routers:6,rgen:RG_TOP,down:0};
      const id="path"+S.links.length;
      S.links.push({a,b,id,kind:"wave",tier:4,km,mo:10000,cut:0,trench:id,ready:0,day:0});
    };
    connect("lon","fra",750);connect("fra","tok",10100);connect("lon","ams",425);connect("ams","tok",10500);
    opsStart(true);compute();window.project="clearing";window.plan=()=>omMajorPlan(project,{mark:80});
    window.propose=()=>{
      omMajorAct('majorDraft',{key:'project',v:project,k:project});
      omMajorAct('majorDraft',{key:'mark',v:80,k:project});
      return omMajorAct('majorBid',{k:project,stamp:omMajorStamp(plan().bid)});
    };`);
  return ev;
}
test('protected international offer quotes two actual multi-hop paths and stays separate from the quarterly pool',t=>{
  const ev=firm(t);
  assert.ok(ev('plan().qualified'));
  assert.ok(ev('plan().bid.paths[0].every(path=>path.length===2)'));
  assert.ok(ev('propose()'));
  assert.equal(ev('propose()'),false);
  ev('S=migrate(JSON.parse(JSON.stringify(S)));compute();dayTick()');
  assert.equal(ev('omMajorHeld().length'),1);
  assert.equal(ev('omMajorClients().length'),0);
  assert.equal(ev('R.hubMoney.major.income'),0);
  assert.ok(ev('S.hub.major.past[0].result==="won"'));
  ev('S.day=S.hub.major.deals[0].from;compute();hubDay(R);compute()');
  assert.equal(ev('omMajorClients().length'),1);
  assert.ok(ev('R.clients[omMajorClients()[0].id].moved>0'));
  assert.ok(ev('R.hubMoney.major.income>0'));
  const old=ev('JSON.stringify(S.hub.major.deals)');
  ev('hubDay(R);compute();S=migrate(JSON.parse(JSON.stringify(S)));compute()');
  assert.equal(ev('JSON.stringify(S.hub.major.deals)'),old);
  ev('S.links[0].cut=S.day+45;compute()');
  assert.equal(ev('R.hubMoney.major.income'),0);
  assert.ok(ev('R.hubMoney.major.cost>0'));
  ev('for(let i=0;i<30;i++){S.day++;compute();hubDay(R);}');
  assert.equal(ev('omMajorClients().length'),0);
  assert.equal(ev('S.hub.major.past[0].result'),'late');
});
test('the six tenders enforce footprint, delivery date, duration, capacity and independent protection',t=>{
  const ev=firm(t);
  assert.equal(ev('Object.keys(OM_MAJOR).length'),6);
  assert.equal(ev('omMajorPlan("gaming",{}).qualified'),false);
  assert.equal(ev('omMajorPlan("training",{}).qualified'),false);
  assert.equal(ev('omMajorPlan("training",{}).need'),10000);
  assert.equal(ev('omMajorPlan("finals",{}).bid.until-omMajorPlan("finals",{}).bid.from'),90);
  assert.equal(ev('omMajorPlan(project,{extra:60}).bid.from-plan().bid.from'),60);
  ev('S.links[3].trench=S.links[0].trench;compute()');
  assert.equal(ev('plan().qualified'),false);
  assert.equal(ev('propose()'),false);
});

test('a substitute path does not sign a stale offer or silently replace its lost standby at closing',t=>{
  const ev=firm(t);
  assert.ok(ev('propose()'));
  ev(`window.original=S.hub.major.offers.clearing;
    S.links[0].cut=180;connect('lon','par',500);connect('par','tok',10000);compute()`);
  assert.ok(ev('plan().qualified'));
  assert.ok(ev('omMajorStamp(plan().bid)!==omMajorStamp(original)'));
  assert.equal(ev('omMajorPlan(project,original).qualified'),false);
  ev('dayTick()');
  assert.equal(ev('omMajorHeld().length'),0);
  assert.equal(ev('S.hub.major.past[0].result'),'lost');
});

test('the whole protected bid shares router room. A later shortcut does not release reserved hops',t=>{
  const ev=firm(t);
  assert.equal(ev(`(()=>{
    const routes=omRoutes();
    for(const v of routes.values()){
      if(v.a==='lon')v.roomA=250;
      if(v.b==='lon')v.roomB=250;
    }
    return omMajorPlan(project,{mark:80},routes).qualified;
  })()`),false);
  assert.ok(ev('propose()'));
  ev('dayTick();connect("lon","tok",8000);compute()');
  assert.equal(ev('omRoutes().get("lon|tok").sold'),0);
  assert.equal(ev('S.links.slice(0,4).every(l=>omRoutes().get(edgeKey(l)).backup>=200)'),true);
  assert.ok(ev(`S.links.slice(0,4).every(l=>omGuardGraph(R).all.get(l.id).room-
    omGuardGraph(R,null,true).all.get(l.id).room>=199.999)`));
});
