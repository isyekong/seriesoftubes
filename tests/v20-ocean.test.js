const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function ocean(t){
  const g=load({seed:122,lang:'zh'});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.ev(`UI.startCity='nyc';ACT.start({});closeModal();S.cash=1e10;S.day=40;S.lvl=19;S.rules.chaos='none';S.nextFail=S.nextEvent=1e8;
  for(const c of ['nyc','bos','lon','dub'])S.pops[c]={routers:3,rgen:RG_TOP,down:0,day:0};
  S.links=[];S.biz=[];S.transit=[];opsStart(true);compute();
  ACT.sysPlan({a:'nyc',b:'lon'});ACT.oceanDraft({key:'on'});
  window.editSea=(key,v)=>ACT.oceanDraft({key,v});
  window.buildSea=()=>{ACT.spBuild();return oceanProjects().length;};
  window.seaProj=()=>oceanProjects()[0];
  window.cable=()=>oceanLinks(seaProj())[0];
  window.lightSea=()=>{const l=cable(),q=oceanStageOffer(l);ACT.hubDo({action:'oceanStage',d:{id:l.id,o:q.o,cost:q.cost}});return l.ch.length;};
  window.preSell=()=>{const l=cable(),u=hmDraft();u.link=l.id;u.plan='iru';u.g=100;
    const a=hmQuote(l,u.plan,u.g);if(!a||!a.ok)return false;
    const d={id:l.id,stamp:a.stamp};hubCableAct('cableOrder',d);return hubCableAct('cableOrder',{...d,review:true});};
  window.seaTick=d=>{S.day=d;oceanConstructionDay();compute();hubCableDay();oceanDay();};
  window.reloadSea=()=>{closeModal();S=sanitize(JSON.parse(JSON.stringify(S)));compute();};`);
  return g.ev;
}
test('A guarded transatlantic build compares alternate landings, holds extra pairs and preserves a safe identity',t=>{
  const ev=ocean(t);
  ev(`editSea('name','北海\\u202e<b>1</b>\\u0000'+('名'.repeat(70)));editSea('color',OCEAN_COLORS[3]);
    editSea('emblem',OCEAN_MARKS[2]);editSea('reserve',1);editSea('shield',true);editSea('joint',true);
    window.preview=oceanQuote(UI.sp);window.preCash=S.cash`);
  assert.equal(ev('preview.why'),'');
  assert.ok(ev('preview.pair.cost>preview.direct.cost&&preview.pair.cap>preview.direct.cap&&preview.partner&&preview.credit>0'));
  assert.ok(ev('SPM.G.some(x=>x.protect)'));
  assert.equal(ev('buildSea()'),1);
  assert.ok(ev("seaProj().systems.length===2&&new Set(seaProj().lands).size===4&&oceanLinks(seaProj()).every(l=>l.fp===2)"));
  assert.ok(ev("seaProj().name.length===30&&!/[<>\\u202e]/.test(seaProj().name)&&seaProj().name.startsWith('北海')"));
  assert.equal(ev("seaProj().color"),ev("OCEAN_COLORS[3]"));
  assert.equal(ev("seaProj().emblem"),ev("OCEAN_MARKS[2]"));
  assert.equal(ev('seaProj().paid+preview.pop'),ev('preview.due'));
  assert.ok(ev('preCash>S.cash&&preCash-S.cash<=preview.due'),'the normal build achievement may also award cash');
  assert.ok(ev("!!$('oceanDesk')&&$('oceanDesk').textContent.includes(seaProj().name)"));
  ev('reloadSea()');
  assert.ok(ev("seaProj().stage===1&&seaProj().paid===preview.due-preview.pop&&seaProj().systems.every(id=>sysGet(id))"));
  assert.ok(ev("oceanLinks(seaProj()).every(l=>!capOf(l))"));
});

test('Staged financing follows a rerouted system, while a cancelled sponsor right is bought out only once',t=>{
  const ev=ocean(t);
  ev("ACT.spAdd({v:'dub'});editSea('joint',true)");
  assert.equal(ev('buildSea()'),1);
  assert.ok(ev("techPanel().includes(tr('ops.tech.title'))&&seaProj().credit>0"));
  ev(`closeModal();window.project=seaProj();window.original=project.ids[0];
    ACT.sysLight({id:project.id,a:'nyc',b:'dub',n:1});
    UI.confirm=original;ACT.rmLink({id:original});
    window.afterRemoval=S.cash;reloadSea();seaTick(S.day+1);`);
  assert.ok(ev("oceanProjects().length===1&&cable().id!==original&&cable().cs===project.id"));
  assert.ok(ev("S.cash===afterRemoval-project.credit&&seaProj().removed.length===1&&seaProj().stage===1"));
  assert.ok(ev('lightSea()===1'));
  ev(`window.eta=cable().ready;window.unpaid=project.total-project.paid;S.cash=0;
    seaTick(oceanPaymentDate(seaProj(),oceanLinks(seaProj())));reloadSea();oceanDay();`);
  assert.ok(ev('S.cash===0&&cable().ready===eta+1&&seaProj().waiting&&!dfLit(cable())'));
  ev("S.cash=unpaid;seaTick(cable().ready);reloadSea();oceanDay()");
  assert.ok(ev('S.cash===0&&seaProj().stage===3&&seaProj().rfs===S.day&&seaProj().fee===project.credit'));
  assert.ok(ev('capOf(cable())>0&&!oceanHeld(cable())'));
});

test('Ship movement, staged finance, a typhoon hold and expedited handover preserve physical delivery dates',t=>{
  const ev=ocean(t);
  assert.equal(ev('buildSea()'),1);
  assert.equal(ev('lightSea()'),1);
  assert.ok(ev("oceanMap()[0].phase==='survey'&&oceanMap(S.day+10)[0].progress>0&&!dfLit(cable())"));
  ev("window.readyAtOrder=cable().ready;ACT.layShip({id:cable().id})");
  assert.ok(ev('cable().ready<readyAtOrder&&cable().ship2'));
  ev("S.cash=0;window.due=oceanPaymentDate(seaProj(),oceanLinks(seaProj()));window.before=cable().ready;seaTick(due);oceanConstructionDay()");
  assert.ok(ev('seaProj().waiting&&seaProj().hold===1&&cable().ready===before+1&&oceanFinance().cost>0&&!dfLit(cable())'));
  ev("S.cash=1e9;seaTick(due+1);window.stage2=S.cash;oceanConstructionDay()");
  assert.ok(ev('S.cash===stage2&&!seaProj().waiting&&seaProj().stage===2'));
  ev("seaProj().storm=12;window.at=layStart(cable())+Math.ceil(layLen(cable())*.4);window.previous=layDone(cable(),at);window.eta=cable().ready;seaTick(at)");
  assert.ok(ev('seaProj().delay===12&&Math.abs(layDone(cable(),at+5)-previous)<.0001&&cable().ready===eta+12'));
  ev('reloadSea();seaTick(cable().ready-1)');
  assert.ok(ev("!capOf(cable())&&seaProj().paid===seaProj().total&&seaProj().rfs===null&&oceanMap()[0].phase==='lay'"));
  ev('seaTick(cable().ready)');
  assert.ok(ev("seaProj().rfs===S.day&&capOf(cable())>0&&oceanMap()[0].phase==='live'"));
  assert.ok(ev('seaProj().budget>0&&oceanResponse(edgeKey(cable()))===seaProj()&&oceanSupply(edgeKey(cable()))>0'));
  assert.ok(ev("opsCompetitors('nyc','lon').some(x=>x.id===seaProj().counter&&x.cut>=.12)"));
  ev("window.since=seaProj().rfs;window.post=S.cash;reloadSea();oceanDay()");
  assert.ok(ev('seaProj().rfs===since&&S.cash===post&&!oceanCommission(seaProj())'));
});

test('IRU and consortium capacity come out of the very same optics, with one refund for each unearned right',t=>{
  const ev=ocean(t);
  ev("editSea('joint',true);editSea('staged',false);buildSea()");
  assert.ok(ev("!preSell()&&lightSea()===1"));
  ev("window.initial=S.cash");
  assert.ok(ev("preSell()&&!preSell()"));
  assert.ok(ev("const x=hmActive()[0];x.end-x.due>=3650&&S.cash-initial===hmCash(x)&&hmCash(x)===60*x.rate*x.g"));
  ev("seaTick(hmActive()[0].due)");
  assert.ok(ev("capOf(cable())===dfLit(cable())-oceanHeld(cable())-100&&hubCableFinance().delivered===100&&hubCableFinance().income===0"));
  ev("window.owed=hmOwed(hmActive()[0],S.day);cable().cut=S.day+5;seaTick(S.day+1)");
  assert.ok(ev("hmOwed(hmActive()[0],S.day)===owed&&hubCableFinance().cost>0&&!hubCableFinance().delivered"));
  ev("window.pre=S.cash;window.sponsor=Math.round(seaProj().credit*(1-(S.day+1-seaProj().rfs)/3650));S.links=[];seaTick(S.day+1)");
  assert.ok(ev("!hmActive().length&&!oceanProjects().length&&pre-S.cash===owed+sponsor"));
  ev("window.remain=S.cash;reloadSea();seaTick(S.day+1)");
  assert.ok(ev("remain===S.cash&&S.hub.ocean.history.length===1&&S.hub.marine.closed.length===1"));
});
