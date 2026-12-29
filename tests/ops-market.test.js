const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function market(t,hyper=false){
  const g=load({seed:48}),{ev,dom}=g;
  t.after(()=>{dom.window.close();assert.deepEqual(g.errors,[]);});
  ev(`ACT.start({});${hyper?"ACT.charter({k:'hyper'});":''}closeModal();S.cash=1e9;S.lvl=9;S.nextFail=S.nextEvent=1e9;
    ACT.buildPop({city:'par'});closeModal();S.rules.chaos='none';
    for(const c of ['fra','par'])S.pops[c].rgen=RG_TOP;
    S.links=[{a:'par',b:'fra',id:'fp',kind:'wave',tier:3,ready:0,km:475,cut:0,trench:'t',mo:4000}];
    S.day=20;opsStart(false);compute();window.innerWidth=360;`);
  const el=(a,kind='button',key)=>[...dom.window.document.querySelectorAll('.hub-body '+kind+'[data-args]')].find(n=>{
    const x=JSON.parse(n.dataset.args);return x.action===a&&(!key||x.d.key===key);
  });
  const change=(k,v)=>{
    const x=el('marketDraft','select',k);
    x.value=v;x.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
  };
  return {ev,el,change};
}

test('A signed sale uses the real line once, keeps its price, stops paying when cut and expires',t=>{
  const {ev,el,change}=market(t);
  ev("hubOpen({tab:'market'})");change('g','50');
  const sign=el('marketSign'),args=JSON.parse(sign.dataset.args);
  assert.equal(ev('omView().g'),50);
  const count=ev('S.biz.length');
  sign.click();
  ev(`ACT.hubDo(${JSON.stringify(args)})`);
  assert.equal(ev('omBook().length'),1);
  assert.equal(ev('S.biz.length'),count);
  assert.equal(ev('R.hubFlows[0].used'),50);
  assert.ok(ev('R.load.fp>=50'));
  const fee=ev('R.hubMoney.market.income');
  assert.ok(fee>0);
  ev('S.day=60;compute();hubDay(R);compute()');
  assert.ok(ev("S.hub.market.war.k==='fra|par'"));
  assert.equal(ev('R.hubMoney.market.income'),fee);
  assert.ok(ev("(()=>{const v=omRoutes().get('fra|par'),p=omQuote(v).spot,w=S.hub.market.war;S.hub.market.war=null;const ref=omQuote(v).spot;S.hub.market.war=w;return p<ref;})()"));
  ev('S.links[0].cut=S.day+5;compute()');
  assert.equal(ev('R.hubMoney.market.income'),0);
  const cost=ev('R.hubMoney.market.cost');
  assert.ok(ev('S.hub.strict=true;compute();R.hubMoney.market.cost')>cost);
  ev('S.day=omBook()[0].until;compute();hubDay(R)');
  assert.equal(ev('omBook().length'),0);
  assert.equal(ev('R.hubMoney.market.cost'),0);
});

test('Leases stay on the contracted circuit, cannot be sold on or reattached and survive saves',t=>{
  const {ev,el}=market(t);
  ev("opsMarketAct('marketSide',{v:'buy'});hubOpen({tab:'market'})");
  const spare=ev("omRoutes().get('fra|par').sale");
  el('marketSign').click();
  const g=ev('omBook()[0].g');
  assert.ok(g>0);
  assert.equal(ev("omRoutes().get('fra|par').sale"),spare);
  assert.equal(ev('capOf(S.links[0])'),800+g);
  const cost=ev('R.hubMoney.market.cost');
  assert.ok(cost>0);
  ev('S=migrate(JSON.parse(JSON.stringify(S)));compute()');
  assert.equal(ev('capOf(S.links[0])'),800+g);
  ev('S.links[0].deg=S.day+10;compute()');
  assert.equal(ev('omBase(S.links[0])'),400);
  assert.equal(ev('capOf(S.links[0])'),400+g/2);
  ev("S.links[0].deg=0;S.links[0].id='second';compute()");
  assert.equal(ev('capOf(S.links[0])'),800);
  assert.equal(ev('R.hubMoney.market.cost'),cost);
  ev("S.links[0].fwv='a multiplayer order'");
  assert.equal(ev('omRoutes().size'),0);
});

test('Quarterly awards split one pool, share headroom and renew only opted-in accounts',t=>{
  const {ev,el,change}=market(t);
  ev("S.day=88;compute();hubOpen({tab:'clients'})");
  change('renew','1');change('bid','75');
  el('marketBid').click();
  change('account','ai');change('renew','0');el('marketBid').click();
  assert.equal(ev('Object.keys(S.hub.market.bids).length'),2);
  assert.equal(ev('opsMarketFlows().length'),0);
  ev('S.day=89;compute();hubDay(R);hubDay(R)');
  assert.equal(ev('S.hub.market.history.length'),1);
  assert.ok(ev("S.hub.market.history[0].rows.every(x=>Math.abs(1-x.others.reduce((a,b)=>a+b,0)-x.g/x.pool)<1e-7)"));
  assert.ok(ev("omBook().reduce((s,x)=>s+x.g*(x.t==='video'?1.12:1),0)<=640"));
  assert.equal(ev('omBook().length'),2);
  assert.equal(ev('Object.keys(S.hub.market.bids).length'),1);
  ev('S=migrate(JSON.parse(JSON.stringify(S)));S.day=90;compute();hubDay(R)');
  assert.equal(ev('S.hub.market.bids.video.q'),2);
  assert.equal(ev('R.hubFlows.length'),2);
  assert.ok(ev('R.hubMoney.market.income>0 && S.hub.market.period.income>0'));
  ev("S.day=180;compute();hubDay(R);hubOpen({tab:'report'})");
  assert.ok(ev("!omBook().some(x=>x.t==='ai')&&S.hub.market.history[0].rows.find(x=>x.t==='ai').prev>0"));
});

test('Auto-orders respect price floors, cash and load guardrails and ignore malformed records',t=>{
  const {ev,el,change}=market(t);
  ev("hubOpen({tab:'market'})");change('mark','140');el('marketRule').click();
  ev('S.day++;compute();hubDay(R)');
  assert.equal(ev('omBook().length'),0);
  ev("S.hub.market.rules[0].rate=1;S.day++;compute();hubDay(R);compute()");
  assert.ok(ev("omBook().length===1&&S.hub.market.period.auto===1"));
  ev(`S.hub.market.rules=[{side:'buy',rate:9000,g:50,k:'fra|par',t:'firm'}];S.cash=1;R.load.fp=750;omOrders(omRoutes())`);
  assert.equal(ev('omBook().length'),1);
  ev('S.cash=1e9;R.load.fp=10;omOrders(omRoutes())');
  assert.equal(ev('omBook().length'),1);
  ev('R.load.fp=750;omOrders(omRoutes())');
  assert.equal(ev('omBook().length'),2);
  ev(`S.hub.market.book.push(null,omBook()[0],{k:'<x>|fra'}, {...omBook()[0],t:'constructor'},{...omBook()[0],g:NaN});
    S.hub.market=opsMarketClean(S.hub.market,S);`);
  assert.equal(ev('omBook().length'),2);
});

test('Cloud operators bid for workloads without reselling leased glass or crossing residency boundaries',t=>{
  const {ev,el}=market(t,true);
  ev("hubOpen({tab:'market'})");
  assert.equal(el('marketSign').disabled,true);
  ev("hubOpen({tab:'clients'})");el('marketBid').click();
  assert.ok(ev('!!S.hub.market.bids.video'));
  ev("S.cnLic={state:'ok'};S.pops.sha=S.pops.par;S.links[0].b='sha'");
  assert.equal(ev('omRoutes().size'),0);
});

function subsea(t){
  const {ev,el}=market(t);
  ev(`ACT.buildPop({city:'lon'});ACT.buildPop({city:'nyc'});closeModal();
    for(const c of ['nyc','lon'])S.pops[c].rgen=RG_TOP;
    S.links=[{a:'nyc',b:'lon',id:'cb',kind:'df',sub:true,own:true,ready:250,km:6000,cut:0,trench:'t',mo:160000,day:0,ch:['tp16'],sys:'roadm',pairs:1}];
    compute();hubOpen({tab:'plant'});`);
  const terms=el('cableTerms','select');
  terms.value='prepaid';terms.dispatchEvent(new terms.ownerDocument.defaultView.Event('change',{bubbles:true}));
  return {ev,el};
}
test('Submarine advances require staged optics, two-step confirmation and service on the actual reserved wave',t=>{
  const {ev,el}=subsea(t);
  assert.equal(ev("hmQuote({...S.links[0],ch:[]},'prepaid',100).ok"),false);
  const cash=ev('S.cash');
  el('cableOrder').click();
  assert.equal(ev('S.cash'),cash);
  const args=JSON.parse(el('cableOrder').dataset.args);
  el('cableOrder').click();
  ev(`ACT.hubDo(${JSON.stringify(args)})`);
  assert.equal(ev('hmActive().length'),1);
  assert.equal(ev('S.cash'),cash+ev('hmCash(hmActive()[0])'));
  assert.equal(ev('hubCableFinance().income'),0);
  const due=ev('hmActive()[0].due');
  el('cableShip').click();
  assert.ok(ev('S.links[0].ready<250'));
  assert.equal(ev('hmActive()[0].due'),due);
  ev('S=migrate(JSON.parse(JSON.stringify(S)));S.day=hmActive()[0].due;compute();hubDay(R)');
  assert.equal(ev('capSoldG()'),100);
  assert.equal(ev('dfLit(S.links[0])-capOf(S.links[0])'),100);
  assert.equal(ev("R.hubMoney.plant.income"),ev('hmActive()[0].rate*100'));
  assert.ok(ev('R.hubMoney.plant.cost>0'));
  ev('S.links[0].cut=S.day+5;compute()');
  assert.equal(ev('R.hubMoney.plant.income'),0);
  assert.ok(ev('R.hubMoney.plant.cost>0'));
  ev('S.day=hmActive()[0].end;compute();hubDay(R)');
  assert.equal(ev('hmActive().length'),0);
  assert.equal(ev('dfLit(S.links[0])-capOf(S.links[0])'),0);
});
test('Removing a delayed build returns unearned credit exactly once, even after a reload',t=>{
  const {ev,el}=subsea(t);
  el('cableOrder').click();el('cableOrder').click();
  const cash=ev('S.cash'),due=ev('hmActive()[0].due');
  const fee=ev('hmExit(hmActive()[0],S.day)');
  ev(`setCableReady(S.links[0],${due+5});S.day=${due};compute()`);
  assert.equal(ev('R.hubMoney.plant.income'),0);
  assert.ok(ev('R.hubMoney.plant.cost>0'));
  ev('S.links=[];S=migrate(JSON.parse(JSON.stringify(S)));compute();hubDay(R);hubDay(R)');
  assert.equal(ev('S.cash'),cash-fee);
  assert.equal(ev('S.hub.marine.closed[0].reason'),'removed');
  assert.equal(ev('hmActive().length'),0);
});

test('Metered resale stores 8 delivered samples per day, slides at 30 days and repairs legacy peaks',t=>{
  const {ev,el,change}=market(t);
  ev("hubOpen({tab:'market'})");change('prod','meter');el('marketSign').click();
  const json=expr=>JSON.parse(ev('JSON.stringify('+expr+')'));
  ev('S.day++;compute()');
  const expected=json(`(()=>{
    const x=omBook()[0],p=opsTideCurve('fra','video'),m=R.l2[x.id]/Math.max(...p);
    return Array.from({length:8},(_,i)=>Math.min(x.g,Math.round(m*p.slice(i*3,i*3+3).reduce((s,v)=>s+v,0)*1000/3)/1000));
  })()`);
  assert.ok(new Set(expected).size>1);
  const income=ev('R.hubMoney.market.income');
  ev('hubDay(R);compute();hubDay(R)');
  assert.deepEqual(json('omBook()[0].samples'),expected);
  assert.equal(ev('R.hubMoney.market.income'),income);
  ev('S=migrate(JSON.parse(JSON.stringify(S)));compute()');
  assert.deepEqual(json('omBook()[0].samples'),expected);
  assert.equal(ev('R.hubMoney.market.income'),income);
  ev(`omBook()[0].until+=2;
    for(let i=1;i<=29;i++){S.day++;compute();hubDay(R);}`);
  const first=json('omBook()[0].samples');
  assert.equal(first.length,240);
  assert.ok(first.every(n=>n>=0&&n<=100));
  const billed=first.slice().sort((a,b)=>a-b)[Math.ceil(.95*first.length)-1];
  assert.equal(ev('omMeter(omBook()[0],R).units'),billed);
  assert.equal(ev('R.hubMoney.market.income'),billed*ev('omBook()[0].rate'));
  ev('S.day++;S.links[0].cut=S.day+4;compute();hubDay(R);compute()');
  assert.deepEqual(json('omBook()[0].samples'),first.slice(8).concat(new Array(8).fill(0)));
  assert.equal(ev('R.hubMoney.market.income'),0);
  ev(`omBook()[0].hist=[17,44];delete omBook()[0].samples;S.hub.market=opsMarketClean(S.hub.market,S)`);
  const flat=[...new Array(8).fill(17),...new Array(8).fill(44)];
  assert.deepEqual(json('omBook()[0].samples'),flat);
  ev(`omBook()[0].samples[0]=1e9;S.hub.market=opsMarketClean(S.hub.market,S)`);
  assert.deepEqual(json('omBook()[0].samples'),flat);
});

test('cloud resale is paid only for the part actually delivered over owned fiber',t=>{
  const {ev,el}=market(t,true);
  ev(`S.links.push({...S.links[0],id:'df',ch:['tp16'],sys:'roadm',kind:'df',own:true,standby:true});
    S.hub.strict=true;compute();hubOpen({tab:'market'})`);
  el('marketSign').click();
  assert.ok(ev("omBook()[0].g===100&&R.load.fp===100&&R.load.df===0"));
  assert.equal(ev('omLedger(R).rows[0].sla'),0);
  assert.equal(ev('R.hubMoney.market.income'),0);
  const penalty=ev('R.hubMoney.market.cost');
  ev("S.links[0].tier=0;compute()");
  assert.ok(ev("R.load.df>0&&R.load.df<100&&omLedger(R).rows[0].sla===R.load.df/100"));
  ev("S.links[0].standby=true;S.links[1].standby=false;compute()");
  assert.equal(ev('omLedger(R).rows[0].sla'),1);
  assert.ok(ev('R.hubMoney.market.income>0&&R.hubMoney.market.cost')<penalty);
});

test('a change freeze holds purchases, automation, traffic priorities and activation without hiding the desk',t=>{
  const {ev,el}=market(t,true);
  ev("opsMarketAct('marketSide',{v:'buy'});hubOpen({tab:'market'})");
  const data=JSON.parse(el('marketSign').dataset.args);
  ev(`S.hs.lf={g:0,from:S.day+1,until:S.day+4};hubOpen({tab:'market'});
    S.hub.market.rules=[{side:'buy',rate:9000,g:50,k:'fra|par',t:'firm'}];
    R.load.fp=750;omOrders(omRoutes())`);
  assert.ok(ev("!!chFrozen()&&!$('modalCard').textContent.includes('[object Object]')"));
  assert.ok(el('marketSign').disabled);
  assert.equal(ev(`opsMarketAct('marketSign',${JSON.stringify(data.d)})`),false);
  assert.ok(ev("!omBook().length&&capOf(S.links[0])===800"));
  assert.equal(ev("opsTideAct('tidePriority',{v:'business'})"),false);
  assert.equal(ev("opsTideAct('tideBand',{v:'night'})"),false);
  ev("S.hub=null;compute();hubOpen()");
  assert.ok(ev("!S.hub&&!opsStart()"));
  ev("S.hs.lf=null");
  assert.ok(ev('opsStart()'));
});

test('measured resale charges the delivered 95th percentile without a second load discount',t=>{
  const {ev,el,change}=market(t);
  ev("hubOpen({tab:'market'})");change('prod','meter');change('g','200');el('marketSign').click();
  ev("S.links[0].tier=1;compute()");
  assert.equal(ev('omBook()[0].g'),200);
  assert.ok(ev('Math.abs(omLedger(R).rows[0].sla-100/224)<1e-8'),'weekend peak is 12% higher');
  ev('S.day=22;compute()');
  assert.equal(ev('omLedger(R).rows[0].sla'),.5);
  assert.ok(ev("R.hubMoney.market.income>0&&R.hubMoney.market.income===omMeter(omBook()[0],R).units*omBook()[0].rate"));
});

test('priority delivery credits the full protected sale when a shared fiber is congested',t=>{
  const {ev,el}=market(t,true);
  ev(`S.day=22;S.links=[{...S.links[0],id:'df',ch:['zr4'],sys:'lite',kind:'df',own:true}];
    S.hub.tide.priority='business';compute();hubOpen({tab:'market'})`);
  el('marketSign').click();
  ev("hubG().units.push({k:'compute',g:400,a:'fra',b:'par',since:20,cash:0,run:0});compute()");
  assert.ok(ev("R.load.df===400&&R.l2.divisioncompute===300&&omBook()[0].g===100"));
  assert.equal(ev('omLedger(R).rows[0].sla'),1);
  assert.equal(ev('R.hubMedium.divisioncompute.owned'),.75);
});
