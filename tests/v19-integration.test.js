const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function acquisition(t){
  const game=load({seed:83}),{ev,dom}=game;
  t.after(()=>{dom.window.close();assert.deepEqual(game.errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e9;S.lvl=16;S.nextFail=S.nextEvent=1e8;S.rules.chaos='none';
    S.biz=[];S.pops={};S.home='fra';S.day=20;S.transit=[];
    for(const c of ['fra','par','ams'])S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    S.links=['par','ams'].map(c=>({id:'own'+c,a:'fra',b:c,kind:'wave',tier:4,ready:0,km:500,mo:2000,trench:'own'+c,cut:0}));
    opsStart(true);compute();
    window.target={id:'ma17',home:'fra',k:'access',from:S.day,until:S.day+60,debt:365000,source:'net:att',reason:'sale',
      rows:['par','ams'].map(c=>({c,name:c+' client',cc:CITY[c].cc,g:40,cap:100,rate:26000,rent:9000,
        end:800,term:120,book:200000,life:6,sea:false,duplicate:true,risk:false,build:0}))};
    S.hub.ma.offers=[target];S.hub.ma.counter=17;S.hub.ma.next=S.day+365;
    window.deal=()=>maGet('ma17');
    window.row=(i=0)=>deal().rows[i];
    window.ledger=()=>maLedger(deal(),R);
    window.bill=(i=0)=>maRowLedger(deal(),row(i),R);
    window.closeDeal=mode=>{const price=maQuote(target,mode).price;
      const ok=maAct('maBuy',{id:target.id,mode,price});compute();return ok;};
    window.change=(action,i=0,data={})=>{const ok=maAct(action,{id:deal().id,c:row(i).c,...data});compute();return ok;};
    window.advance=n=>{for(let i=0;i<n;i++){S.day++;compute();maPlantDay(deal(),R);maIntegrate(deal(),R);}};
    window.reopen=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute();};`);
  return ev;
}

test('Estimates are read-only, retain debt through exit and separate plant from tenants',t=>{
  const ev=acquisition(t);
  ev(`window.snapshot=JSON.stringify(S);window.q=maQuote(target,'full');window.c=maQuote(target,'clients');window.b=maQuote(target,'plant');`);
  assert.ok(ev('snapshot===JSON.stringify(S)&&q.debt===365000&&q.payment>0&&q.equipment>0&&q.rent>0'));
  assert.ok(ev('b.income===0&&b.debt>0&&c.income===q.income&&c.equipment===0&&c.debt===0'));
  assert.ok(ev("q.exit<S.cash&&q.trim!==q.keep&&Object.values(q).every(Number.isFinite)"));
  assert.ok(ev("closeDeal('full')"));
  assert.ok(ev("q.income===ledger().income&&Math.abs(q.cost-ledger().cost)<.01&&R.hubMoney.merger.income===q.income"));
  ev("advance(90)");
  assert.ok(ev("Math.abs(JSON.parse(snapshot).cash+deal().cash-q.keep)<1"));
  assert.equal(ev("deal().kept"),0);
});

test('Dual running pays one customer once, and rollback isolates a failed batch through reload',t=>{
  const ev=acquisition(t);
  assert.ok(ev("closeDeal('full')&&change('maCut')&&change('maCut',1)"));
  assert.ok(ev("bill().old===1&&bill().now===1&&bill().income===row().rate&&bill().legacy>0&&bill().newCost>0"));
  ev("S.links.find(l=>l.id==='ownpar').cut=S.day+8;advance(3)");
  assert.ok(ev("bill().old===1&&bill().now===0&&row(1).accept&&!row().accept"));
  assert.ok(ev("change('maUndo')&&row().at===null&&row(1).accept&&row(1).clean===3"));
  ev('reopen();window.cash=deal().cash;window.paid=deal().paid;maIntegrate(deal(),R)');
  assert.ok(ev("deal().cash===cash&&deal().paid===paid&&row(1).accept&&row().at===null"));
  assert.ok(ev("change('maPause')&&!change('maCut')"));
  ev('advance(2)');
  assert.equal(ev("row(1).clean"),3);
  assert.ok(ev("change('maPause')&&change('maCut')"));
  ev('advance(85);compute()');
  assert.ok(ev("deal().done&&deal().kept===2&&row().keep&&row(1).keep&&!change('maUndo')"));
  ev("window.endState=JSON.stringify(deal());reopen();maIntegrate(deal(),R)");
  assert.ok(ev("deal().paid===JSON.parse(endState).paid&&deal().kept===2&&ledger().income===52000"));
});

test('Only the migrated customer meeting the final SLA is retained at day 90',t=>{
  const ev=acquisition(t);
  assert.ok(ev("closeDeal('clients')&&change('maCut')&&change('maCut',1)"));
  ev("advance(89);S.links.find(l=>l.id==='ownams').cut=S.day+3;advance(1);compute()");
  assert.ok(ev("deal().done&&deal().kept===1&&row().keep&&!row(1).keep&&bill(1).income===0"));
  ev("advance(4);reopen()");
  assert.ok(ev("deal().kept===1&&ledger().income===row().rate&&bill(1).newCost===0"));
});

test('Reorganization quotes reflect real liabilities, exclude duplicate payments and cap resale',t=>{
  const ev=acquisition(t);
  assert.ok(ev("closeDeal('full')"));
  ev("window.old=maImpact(deal(),row());window.initial=S.cash");
  assert.ok(ev("old.names.includes(row().name)&&old.fee>0&&old.value<deal().purchase/2"));
  assert.ok(ev("!change('maSell',0,{fee:old.fee,value:old.value+1})&&S.cash===initial"));
  assert.ok(ev("change('maSell',0,old)&&!change('maSell',0,old)"));
  assert.ok(ev("S.cash===initial+old.value-old.fee&&row().removed&&row().cancelled&&bill().income===0&&bill().cost===0"));
  assert.ok(ev("change('maCut',1)"));
  ev("advance(3);window.q=maImpact(deal(),row(1))");
  assert.ok(ev("row(1).accept&&!q.names.length&&q.fee<old.fee&&change('maRemove',1,q)"));
  ev('reopen()');
  assert.ok(ev("bill(1).income>0&&bill(1).legacy===0&&!change('maUndo',1)&&!change('maRemove',1,q)"));
  assert.ok(ev("row().sold&&row().proceeds===old.value&&!S.links.some(l=>l.ma)"));
});

test('Lease extension, equipment consolidation, debt amortization and liquidity are independent',t=>{
  const ev=acquisition(t);
  assert.ok(ev("closeDeal('plant')"));
  assert.ok(ev("!change('maCut')&&ledger().income===0"));
  ev("window.prior=bill();window.f=maRentFee(row());window.m=maMergeFee(row())");
  assert.ok(ev("!change('maRent',0,{fee:f+1})&&change('maRent',0,{fee:f})&&!change('maRent',0,{fee:f})"));
  assert.ok(ev("bill().rent<prior.rent&&row().term>=S.day+180"));
  assert.ok(ev("change('maMerge',0,{fee:m})&&!change('maMerge',0,{fee:m})&&bill().equipment<prior.equipment"));
  ev("window.loan=deal().debt;advance(10);reopen();advance(355)");
  assert.ok(ev("row().merged&&row().reneg&&row().fee===m+f&&deal().interest>0&&Math.abs(loan-deal().paid)<.001&&deal().debt<.001"));
  assert.equal(ev("ledger().debt"),0);
});

test('Customer-only lease release cancels the impacted account but sells no plant',t=>{
  const ev=acquisition(t);
  assert.ok(ev("closeDeal('clients')"));
  ev("window.q=maImpact(deal(),row())");
  assert.ok(ev("q.value===0&&q.names.length===1&&!change('maSell',0,q)&&!change('maMerge',0,{fee:maMergeFee(row())})"));
  assert.ok(ev("change('maRemove',0,q)&&row().cancelled&&row().extra===null&&!change('maCut')"));
  ev("reopen()");
  assert.ok(ev("bill().cost===0&&bill().income===0&&bill(1).income>0&&S.links.length===2"));
});

test('Reload rejects a forged retention record and cannot resell missing equipment',t=>{
  const ev=acquisition(t);
  assert.ok(ev("closeDeal('full')"));
  ev("S.links=S.links.filter(l=>l.id!==row().link);deal().purchase=1e12;Object.assign(row(),{at:-1,clean:99,accept:true,keep:true});reopen()");
  assert.ok(ev("!row().link&&!row().keep&&!row().accept&&row().at===null&&deal().purchase===deal().price"));
  assert.ok(ev("!change('maSell',0,maImpact(deal(),row()))&&change('maRemove',0,maImpact(deal(),row()))"));
  assert.ok(ev("row().proceeds===0&&row().removed&&bill().cost===0"));
});
