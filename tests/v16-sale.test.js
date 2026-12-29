const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function supply(t){
  const game=load({seed:48}),{ev,dom}=game;
  t.after(()=>{dom.window.close();assert.deepEqual(game.errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e9;S.lvl=15;S.nextFail=S.nextEvent=1e8;S.rules.chaos='none';
    ACT.buildPop({city:'par'});closeModal();
    for(const p of Object.values(S.pops))p.rgen=RG_TOP;
    S.links=[{a:'fra',b:'par',id:'fp',kind:'wave',tier:3,ready:0,km:450,cut:0,trench:'t',mo:3500}];
    S.day=20;opsStart(false);compute();window.route=()=>omRoutes().get('fra|par');
    window.quote=(t,addon={})=>omPreview(route(),{prod:t,mark:100,side:'sell',g:100,...addon});
    window.sign=(t,addon)=>omPlace(route(),quote(t,addon));`);
  const ui=(action,key)=>[...dom.window.document.querySelectorAll('.hub-body [data-args]')].find(n=>{
    const data=JSON.parse(n.dataset.args);
    return data.action===action&&(!key||data.d.key===key);
  });
  return {ev,ui,dom};
}
const reload='S=migrate(JSON.parse(JSON.stringify(S)));compute();';
test('Inventory reconciles spare plant, actual sales, backup, endpoint room and excludes added rentals',t=>{
  const {ev}=supply(t);
  ev(`S.links[0].tier=5;S.hub.market.reserve=10;
    S.hub.market.standby=[{k:'fra|par',g:360,until:200,fee:1}];compute();
    omBook().push({id:'mktCoffice',k:'fra|par',t:'office',side:'client',g:1200,until:80});
    R.load.fp=2100;`);
  assert.equal(ev('route().base'),6400);
  assert.equal(ev('route().own'),2100);
  assert.equal(ev('route().sold'),1200);
  assert.equal(ev('Math.round(route().security+route().backup)'),1000);
  assert.equal(ev('route().sale'),2100);
  ev("omBook().push({id:'mktBfra|par',side:'buy',k:'fra|par',g:1000,link:'fp',until:30})");
  assert.equal(ev('route().sale'),2100);
  assert.equal(ev('route().cap'),7400);
  ev('R.nodeCap.fra=2000;R.nodeLoad.fra=50');
  assert.equal(ev('route().sale'),190);
});

test('Manual input recomputes elasticity and margin in place and rejects a stale confirmation',t=>{
  const {ev,ui,dom}=supply(t);
  ev("hubOpen({tab:'market'})");
  const option=ui('marketDraft','mark');
  option.value='0';option.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
  const input=dom.window.document.querySelector('[data-om-rate]');
  const change=value=>{input.value=value;input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));};
  const spot=ev('omQuote(route()).spot');
  change(spot);
  const fixed=JSON.parse(ui('marketSign').dataset.args);
  const booked=ev('omPreview(route(),omView()).g');
  change(spot*2);
  assert.ok(ui('marketSign').disabled);
  assert.equal(ev('omPreview(route(),omView()).g'),0);
  assert.ok(input.isConnected);
  ev(`ACT.hubDo(${JSON.stringify(fixed)})`);
  assert.equal(ev('omBook().length'),0);
  assert.ok(booked>0);
  // Deterministic market snapshot for the 385 x 1,350 acceptance example.
  ev(`S.links[0].tier=5;compute();window.street=omQuote;
    omQuote=()=>({spot:385,pool:5000,stock:0,unit:7});window.q=omFill(route(),{t:'firm',g:1350,rate:385});omQuote=street;`);
  assert.equal(ev('q.g'),1350);
  assert.equal(ev('q.revenue'),519750);
  assert.ok(ev('q.margin<q.revenue&&q.margin===q.revenue-(q.unit+route().lineRate)*q.g'));
});

test('A shared trench or landing station disqualifies protection and damage reprices only the SLA',t=>{
  const {ev}=supply(t);
  ev("S.links.push({...S.links[0],id:'alt',standby:true});compute()");
  assert.equal(ev("quote('firm',{diverse:true}).reason"),'diverse');
  ev("S.links[1].trench='other';for(const l of S.links)l.sub=true;compute()");
  assert.equal(ev("quote('firm',{diverse:true}).reason"),'diverse');
  ev("for(const l of S.links)l.sub=false;compute()");
  assert.ok(ev("sign('firm',{lowLat:true,diverse:true})"));
  ev('compute();'+reload);
  assert.ok(ev("omBook()[0].diverse&&omBook()[0].lowLat&&route().backup===omBook()[0].g"));
  const fee=ev('R.hubMoney.market.income');
  assert.ok(fee>0);
  ev('S.links[1].cut=S.day+4;compute()');
  assert.equal(ev('R.hubMoney.market.income'),fee*.5);
  ev('S.links[1].cut=0;compute()');
  assert.equal(ev('R.hubMoney.market.income'),fee);
});

test('IRU advances are credited once, earn no second monthly revenue and unwind after prolonged failure',t=>{
  const {ev}=supply(t),cash=ev('S.cash');
  assert.ok(ev("sign('iru')"));
  const credit=ev('omIruCredit(omBook()[0])');
  assert.ok(credit>0);
  assert.equal(ev("sign('iru')"),false);
  ev(reload);
  assert.equal(ev('S.cash'),cash+credit);
  assert.equal(ev('R.hubMoney.market.income'),0);
  assert.ok(ev('omBook()[0].until-S.day>=1096'));
  ev("S.day++;compute();hubDay(R);S.links[0].cut=S.day+60;for(let i=0;i<29;i++){S.day++;compute();hubDay(R);}"+reload);
  const refund=ev('omIruReturn(omBook()[0])');
  assert.ok(refund>0&&refund<credit);
  ev("S.day++;compute();hubDay(R);hubDay(R);"+reload+'hubDay(R)');
  assert.equal(ev('S.cash'),cash+credit-refund);
  assert.ok(ev("!omBook().length&&S.hub.market.closed.length===1&&S.hub.market.closed[0].failed"));
});

test('An off-peak delivery yields to other traffic and returns when demand falls',t=>{
  const {ev}=supply(t);
  assert.ok(ev("sign('offpeak')"));
  ev('S.day++;compute();R.load.fp=900;hubDay(R);compute()');
  assert.equal(ev('omBook()[0].flex'),0);
  assert.equal(ev('R.hubMoney.market.income'),0);
  ev('S.day++;compute();hubDay(R);compute()');
  assert.ok(ev('omBook()[0].flex===1&&R.hubMoney.market.income>0'));
});

test('Rescue contracts require a real shortage and have priority over other spot traffic',t=>{
  const {ev}=supply(t);
  assert.equal(ev("quote('rescue').reason"),'crisis');
  ev(`S.links[0].tier=1;S.hub.market.crisis={zone:'red',from:S.day,until:50,cuts:[],backups:[],impacts:opsCompetitors().map(c=>({id:c.id,k:'fra|par',until:50}))};compute();`);
  assert.ok(ev("sign('rescue')"));
  ev(`omBook().push({id:'mktCoffice',side:'client',net:'mlv',cities:['fra','par'],k:'fra|par',t:'office',g:200,until:50,rate:20,unit:5,lat:0,quality:0,days:0});compute();`);
  assert.ok(ev("omBook()[0].until===S.day+8&&R.l2[omBook()[0].id]===omBook()[0].g&&omClientService(omBook()[1],R).moved<100"));
});

test('Past losses stop a delegated renewal until a better price clears them',t=>{
  const {ev}=supply(t);
  ev(`opsDelegate({k:'fra|par',side:'sell',rate:1,t:'firm'});
    S.hub.market.last['fra|par']={d:S.day,t:'firm',loss:500,rate:1};omOrders(omRoutes());`);
  assert.ok(ev("!omBook().length&&opsPolicy().log[0].why==='margin'"));
  ev("S.hub.market.last['fra|par'].loss=0;omOrders(omRoutes())");
  assert.equal(ev('omBook().length'),1);
});
