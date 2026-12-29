const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function opsNetwork(t,activate=true){
  const game=load({seed:507,lang:'zh'}),{ev}=game;
  t.after(()=>{game.dom.window.close();assert.deepEqual(game.errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e9;S.lvl=10;S.nextFail=S.nextEvent=1e8;S.rules.chaos='none';
    for(const city of ['par','ams','lon']){ACT.buildPop({city});closeModal();}
    for(const p of Object.values(S.pops))p.rgen=RG_TOP;
    S.links=['par','ams','lon'].map((b,i)=>({a:'fra',b,id:'qa'+i,kind:'wave',tier:3,ready:0,km:450,cut:0,trench:'t'+i,mo:3500}));
    S.day=20;compute();renderAll();`);
  if(activate)ev('opsStart(true);compute()');
  return game;
}
test('operations preview is isolated, normal play is opt-in and ranked games keep standard economics',t=>{
  const {ev}=opsNetwork(t,false);
  ev("delete S.hub;sanitize(S);compute();window.checkSave=JSON.stringify(S);window.rr=R;window.gen=RW.gen;ACT.hubOpen()");
  assert.ok(ev('!S.hub&&JSON.stringify(S)===checkSave&&R===rr&&gen===RW.gen'));
  ev("document.querySelector('#modalCard .hub-body .pink').click()");
  assert.ok(ev('opsOn()&&!S.hub.strict&&!opsStart(true)'));
  assert.equal(ev("Object.keys(hubTabs()).every(tab=>{ACT.hubOpen({tab});return UI.hubTab===tab&&!!document.querySelector('.hub-body')&&!/undefined|NaN|\\[object Object\\]/.test($('modalCard').textContent)})"),true);
  assert.ok(ev("['puzzle','scenario'].every(mode=>!hubEligible({...S,mode}))&&!hubEligible({...S,fed:{ranked:true}})"));
  ev("S.hub.group.units=[null,{k:'constructor',a:'fra',b:'par',g:10}];S.hub.group.job={rows:[null]};S.hub.group.history=[{d:2,c:['xxx','fra'],pairs:['foo']}];S.hub.market.book=[{}];sanitize(S);compute()");
  assert.ok(ev("!hubG().units.length&&!hubG().job&&!hubG().history[0].pairs.length&&Number.isFinite(R.costMo)"));
});
test('capital projects spend once, consume real capacity and survive a save without duplicating circuit income',t=>{
  const {ev}=opsNetwork(t);
  ev("window.u=hubTerms();window.beforeCash=S.cash;window.beforeBiz=S.biz.length;window.sign=()=>hubGroupAct('openUnit',{k:u.k,pair:u.v.k,g:u.g});sign();sign();compute()");
  assert.ok(ev("S.cash===beforeCash-u.setup&&hubG().units.length===1&&R.hubMoney.group.income===u.price&&R.l2.divisionaccess>0&&S.biz.length===beforeBiz"));
  assert.ok(ev("R.revMo===moneyLines().rev.reduce((n,x)=>n+x[1],0)||Math.abs(R.revMo-moneyLines().rev.reduce((n,x)=>n+x[1],0))<.02"));
  ev("S.loans.push({id:'v1',bank:'vult',bal:0,amount:7e6,share:.12,covs:[],start:S.day});compute()");
  assert.ok(ev("R.cost.revshare>=R.rev.hub*.12&&R.cost.revshare===revenueShareBase(R.rev)*.12&&deskForecast().shares>0"));
  ev("S=JSON.parse(JSON.stringify(S));sanitize(S);compute();window.orig=JSON.stringify(S);window.baseline=R;window.gen=RW.gen;hubStress('pair')");
  assert.ok(ev("JSON.stringify(S)===orig&&R===baseline&&gen===RW.gen&&R.hubMoney.group.income>0"));
  ev("for(const l of S.links)l.cut=200;compute()");
  assert.ok(ev("!R.l2.divisionaccess&&R.hubMoney.group.income===0&&R.hubMoney.group.cost>u.cost"));
});
test('rolling takeover protects overlap, enforces migration windows and retains only delivered customers',t=>{
  const {ev}=opsNetwork(t);
  ev(`window.q=hubJobQuote();hubGroupAct('acquire',{home:q.home,price:hubJobPrice(q,true),full:true});
    window.swap=i=>hubGroupAct('cutover',{c:hubG().job.rows[i].c,keep:true});swap(0);swap(1);compute();`);
  assert.ok(ev('hubG().job.rows[0].keep&&hubG().job.rows[1].at===null&&R.hubMoney.group.cost>R.hubMoney.group.income'));
  ev(`for(let i=1;i<=90;i++){S.day++;if(i===7)swap(1);if(i===12)hubGroupAct('release',{c:hubG().job.rows[0].c});
    compute();hubDay(R);hubDay(R);if(i===15){S=JSON.parse(JSON.stringify(S));sanitize(S);}}`);
  assert.equal(ev('hubG().last.kept'),2);
  assert.ok(ev('hubG().wins===1&&hubG().job.rows.length===2&&hubG().job.rows[0].days===90&&R.hubFlows.length===2'));
  ev('S=JSON.parse(JSON.stringify(S));sanitize(S);S.day++;compute();hubDay(R)');
  assert.ok(ev('hubG().wins===1&&hubG().job.rows.length===2&&R.hubMoney.group.income>R.hubMoney.group.cost'));
});
test('joint contracts settle by both legs, equipment rolls over within budget and annual snapshots are bounded',t=>{
  const {ev}=opsNetwork(t);
  ev("window.q=hubJointDraft();hubGroupAct('joint',{p:q.p.join('|'),g:q.g});compute()");
  assert.ok(ev("hubG().bid&&R.l2.joint0>0&&R.l2.joint1>0&&hubBidLedger(hubG().bid,R).q>0"));
  ev("S.links.find(l=>samePair(l,q.p[0],q.p[1])).cut=S.day+5;compute()");
  assert.equal(ev('hubBidLedger(hubG().bid,R).q'),0);
  ev("hubGroupAct('research',{k:'cool'});S.day+=60;compute();hubDay(R)");
  assert.ok(ev('R.hubPlant.save>0'));
  ev(`hubG().auto=true;for(const p of Object.values(S.pops))p.rgen=0;S.day=2100;S.cash=1e6;compute();hubDay(R);`);
  assert.ok(ev('hubG().spent>0&&hubG().spent<=hubG().limit&&hubG().history.length===2&&Object.keys(hubG().renew).length'));
});

test('a partner day requires actual traffic on the active multiplayer wave',t=>{
  const {ev}=opsNetwork(t);
  ev("window.q=hubJointDraft();hubGroupAct('joint',{p:q.p.join('|'),g:q.g});compute()");
  ev(`window.base=S.links.find(l=>samePair(l,q.p[0],q.p[1]));
    S.fed=fedNewState();S.fed.deals.push({id:'player1',role:'buy',deal:'wave',on:true,terms:{a:base.a,b:base.b,gbps:100,monthly:100}});
    fedWaveLinks(S);window.wv=S.links.find(l=>l.fwv);wv.standby=true;compute();`);
  assert.equal(ev("hubBidLedger(hubG().bid,R).partners"),0);
  ev('base.standby=true;wv.standby=false;compute()');
  assert.ok(ev("R.load[wv.id]>0&&hubBidLedger(hubG().bid,R).partners===1"));
  ev('S.fed.deals[0].on=false');
  assert.equal(ev("hubBidLedger(hubG().bid,R).partners"),0);
});
