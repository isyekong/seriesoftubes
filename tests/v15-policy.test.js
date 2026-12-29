const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function desk(t,hyper=false){
  const g=load({seed:48}),{ev,dom}=g;
  t.after(()=>{dom.window.close();assert.deepEqual(g.errors,[]);});
  ev(`ACT.start({});${hyper?"ACT.charter({k:'hyper'});":''}closeModal();S.cash=1e9;S.lvl=10;S.nextFail=S.nextEvent=1e8;S.rules.chaos='none';
    ACT.buildPop({city:'par'});closeModal();
    for(const p of Object.values(S.pops))p.rgen=RG_TOP;
    S.links=[{a:'fra',b:'par',id:'fp',kind:'wave',tier:3,ready:0,km:450,cut:0,trench:'t',mo:3500}];
    S.day=20;opsStart(false);compute();`);
  const ui=a=>[...dom.window.document.querySelectorAll('.hub-body [data-args]')].find(n=>JSON.parse(n.dataset.args).action===a);
  return {ev,ui};
}
const restore='S=migrate(JSON.parse(JSON.stringify(S)));compute();';

test('Presets are opt-in and the same cap, rent reserve and cash floor apply to leases and crews',t=>{
  const {ev}=desk(t);
  assert.ok(ev("R.load.fp=790;omOrders(omRoutes());!opsPolicyOn(opsPolicy())&&!omBook().length"));
  assert.ok(ev("opsPolicySet('budget',10000)&&opsPolicySet('floor',OPS_FLOORS.at(-1))"));
  assert.ok(ev("opsDelegate({k:'fra|par',side:'buy',rate:1e5,g:400,t:'firm'})"));
  ev("S.cash=S.ops.floor;omOrders(omRoutes())");
  assert.equal(ev('omBook().length'),0);
  ev("S.cash=1e9;opsPolicySpend(9500);omOrders(omRoutes())");
  assert.equal(ev('omBook().length'),1);
  assert.ok(ev('opsPolicy().rent>0&&opsPolicy().rent<=500&&opsPolicy().spent===9500+opsPolicy().rent'));
  assert.equal(ev('S.cash'),1e9);
  assert.equal(ev("opsShift().can('routers',1000)"),false);
  ev(restore);
  assert.ok(ev("opsPolicy().rules.length===1&&opsPolicy().spent>9500&&opsPolicy().log[0].why==='ok'"));
  assert.ok(ev("S.day=32;opsPolicyRoom()===10000"));
  assert.equal(ev('Object.keys(OPS_PLANS).length'),6);
  assert.ok(ev("Object.keys(OPS_PLANS).every(k=>opsPolicySet('mode',k)&&opsPolicy().mode===k)"));
  assert.ok(ev("opsPolicySet('mode','quality')&&opsPolicy().priority&&S.hub.market.reserve===35&&S.hub.tide.priority==='realtime'"));
  assert.ok(ev("opsPolicySet('mode','economy')&&S.hub.tide.band==='night'&&opsPolicy().shift&&!opsPolicy().sell"));
});

test('Confirming a trade can create one rule. Pause and removal preserve the signed contract',t=>{
  const {ev,ui}=desk(t);
  ev("hubOpen({tab:'market'})");
  ui('marketAuto').click();
  assert.ok(ui('marketAuto').checked);
  ui('marketSign').click();
  assert.ok(ev("opsPolicy().rules.length===1&&omBook().length===1&&opsPolicy().rules[0].rate===omBook()[0].rate"));
  ev("opsMarketAct('marketPause');compute()");
  assert.ok(ev("opsPolicy().paused&&R.hubMoney.market.income>0"));
  ui('marketRemove').click();
  assert.ok(ev("!opsPolicy().rules.length&&omBook().length===1"));
});

test('Migrating an old order book merges rules and service history into one ledger',t=>{
  const {ev}=desk(t);
  ev(`window.oldSave=JSON.parse(JSON.stringify(S));delete oldSave.ops.policy;
    oldSave.hub.market.rules=[{k:'fra|par',side:'buy',g:20,t:'firm',rate:400},null,{k:'fra|<bad>',side:'sell'}];
    oldSave.hub.market.trust={video:.4};
    S=migrate(oldSave);compute();`);
  assert.equal(ev('opsPolicy().rules.length'),1);
  assert.equal(ev('S.tx.m.nfx.service.trust'),.4);
  ev('txDeliverySettle("nfx",.15,110,120);'+restore);
  assert.ok(ev("txDeliveryTrust('nfx')<.4&&S.tx.m.nfx.service.breach>S.day&&S.tx.m.nfx.service.cut>0"));
  assert.ok(ev("!('trust' in S.hub.market)&&!('rules' in JSON.parse(JSON.stringify(S.hub.market)))"));
});

test('Real rivals pay for undercutting from their own treasury, once per day and across reloads',t=>{
  const {ev}=desk(t);
  ev("S.rules.mods.push('rivals');S.rv=rvNew(S);S.day=60;compute();hubDay(R)");
  assert.ok(ev('opsCompetitors()[0].balance===S.rv.r[0]'));
  assert.ok(ev('S.hub.market.war?.id.startsWith("isp:")'));
  ev(restore);
  const before=ev('S.rv.r[S.hub.market.war.i].cash');
  const daily=ev('S.hub.market.war.daily');
  ev('S.day++;compute();hubDay(R);hubDay(R)');
  assert.equal(ev('S.rv.r[S.hub.market.war.i].cash'),before-daily);
  ev(restore+'hubDay(R)');
  assert.equal(ev('S.rv.r[S.hub.market.war.i].cash'),before-daily);
});

test('Cloud price wars and outages come from the existing hyperscaler rivals',t=>{
  const {ev}=desk(t,true);
  ev("S.hs.rv.dn={w:1,reg:CITY.fra.reg,until:S.day+5};S.hs.rv.pw={w:0,reg:CITY.fra.reg,from:0,until:S.day+5,f:.2}");
  assert.ok(ev("opsCompetitors('fra','par')[1].down&&opsCompetitors('fra','par')[0].cut===.2"));
});

test('Regional operators are stable, finite and never all in refit at once',t=>{
  const {ev}=desk(t),ids=ev('JSON.stringify(S.hub.market.regional)');
  ev("S.day=731;compute();hubDay(R);"+restore);
  assert.equal(ev('JSON.stringify(S.hub.market.regional)'),ids);
  assert.ok(ev("!!S.hub.market.divest&&opsCompetitors().filter(c=>c.down).length===1"));
});

test('Midday outage corrects only the posted metered invoice, samples and ledger, even across reload',t=>{
  const {ev}=desk(t);
  ev(`window.v=omRoutes().get('fra|par');S.hub.strict=true;
    omPlace(v,omFill(v,{t:'meter',g:100,rate:Math.round(omQuote(v).spot*1.2)}));compute();dayTick();
    hubObserve(9);S.links[0].cut=S.day+1;compute();`+restore);
  assert.ok(ev('omBook()[0].pending.d===S.day&&S.hub.observed.h===9&&histToday()'));
  const before=ev('S.cash'),income=ev('S.hub.market.period.income');
  const dr=ev('R.hubMoney.market.income-omBook()[0].pending.income');
  const dc=ev('R.hubMoney.market.cost-omBook()[0].pending.cost');
  assert.ok(dr<0&&dc>0);
  const row=JSON.parse(ev('JSON.stringify(S.hist.at(-1))'));
  ev('omCloseHours(R)');
  const samples=JSON.parse(ev('JSON.stringify(omBook()[0].samples)'));
  assert.equal(samples.length,8);
  assert.ok(samples.slice(0,3).every(n=>n>0)&&samples.slice(3).every(n=>n===0));
  assert.ok(Math.abs(ev('S.cash')-before-(dr-dc)/31)<1e-6);
  assert.ok(Math.abs(ev('S.hub.market.period.income')-income-dr/31)<1e-6);
  assert.equal(ev('S.hist.at(-1).rev'),Math.round(row.rev+dr));
  assert.equal(ev('S.hist.at(-1).cost'),Math.round(row.cost+dc));
  assert.equal(ev('S.hist.at(-1).cash'),Math.round(row.cash+(dr-dc)/31));
  const posted=ev('JSON.stringify([S.cash,S.hist,S.hub.market.period])');
  ev('omCloseHours(R);'+restore+'omCloseHours(R)');
  assert.equal(ev('JSON.stringify([S.cash,S.hist,S.hub.market.period])'),posted);
});

test('Automated renewals cannot override a withdrawal, cash floor or shared budget',t=>{
  const {ev}=desk(t);
  ev(`opsPolicySet('mode','growth');opsPolicySet('budget',10000);
    window.lot=omLots(omRoutes())[0];window.bid={g:400,auto:true};
    S.cash=S.ops.floor;`);
  assert.equal(ev("opsPolicyRenew(lot,bid)"),null);
  ev("S.cash=1e8;opsPolicySpend(9970);lot.old={g:400}");
  assert.equal(ev("opsPolicyRenew(lot,null)"),null);
  assert.ok(ev("opsPolicyRenew(lot,bid).g<400&&opsPolicy().rent>0&&opsPolicy().spent<=10000"));
});

test('Annual leases obey progressive unlocks while an existing contract survives downsizing',t=>{
  const {ev}=desk(t);
  ev(`window.route=omRoutes().get('fra|par');window.annual={t:'long',g:100,rate:Math.round(omQuote(route).spot*.86)}`);
  assert.equal(ev('omFill(route,annual).reason'),'locked');
  assert.equal(ev("opsDelegate({k:route.k,side:'sell',...annual})"),false);
  assert.ok(ev('S.lvl=13;omPlace(route,omFill(route,annual))'));
  assert.ok(ev('S.lvl=3;compute();R.hubMoney.market.income>0'));
});

test('Metered cloud resale counts only hours actually delivered on owned fiber across route changes',t=>{
  const {ev}=desk(t,true);
  ev(`S.links.push({...S.links[0],id:'df',ch:['tp16'],sys:'roadm',kind:'df',own:true,standby:true});
    compute();window.route=omRoutes().get('fra|par');omPlace(route,omFill(route,{t:'meter',g:100,rate:Math.round(omQuote(route).spot*1.2)}));
    compute();dayTick();hubObserve(6);S.links[0].standby=true;S.links[1].standby=false;compute();
    hubObserve(15);S.links[1].standby=true;S.links[0].standby=false;compute();`+restore+'omCloseHours(R)');
  const samples=JSON.parse(ev('JSON.stringify(omBook()[0].samples)'));
  assert.equal(samples.length,8);
  assert.ok(samples.slice(0,2).every(n=>!n)&&samples.slice(2,5).every(n=>n>0)&&samples.slice(5).every(n=>!n));
});
