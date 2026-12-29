const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
const {lit}=require('../scripts/lib/js-literal');

function trade(t,role='global'){
  const h=load({seed:235,lang:'zh'});
  t.after(()=>{h.dom.window.close();assert.deepEqual(h.errors,[]);});
  const ev=h.ev;
  ev(`UI.tco=${lit(role)};UI.startCity=${lit(role==='hyper'?'fra':'sha')};ACT.start({});
    closeModal();S.cash=1e9;S.nextFail=S.nextEvent=1e6;S.lvl=8;
    window.pop=c=>{if(!S.pops[c])ACT.buildPop({city:c});S.pops[c].rgen=RG_TOP;};
    window.join=(a,b,own=false)=>{pop(a);pop(b);const base={a,b,id:a+b,day:0,cut:0,ready:0,mo:1,trench:a+b,km:kmBetween(a,b)};
      S.links.push(own?{...base,kind:'df',sys:'lite',ch:['zr4'],pairs:1,own:true}:{...base,kind:'wave',tier:3});};
    window.tradePick=(net='cer',a='sha',b='pek',g=10,mark=90)=>{
      Object.assign(ocnView(),{a,tradeNet:net,tradeTo:b,tradeG:g,tradeMark:mark});
      return ocnTradeDraft(ocnView()).offer;
    };
    window.sign=o=>ocnTradeAct('cnTradeSign',{stamp:o.stamp});
    opsStart(true);compute()`);
  assert.equal(ev('charter()'),role);
  return ev;
}

test('All named and provincial buyers have a matching local order and only genuine international handoffs',t=>{
  const ev=trade(t);
  assert.equal(ev('Object.keys(OCN_TRADE_KIND).length'),12);
  assert.ok(ev(`Object.keys(OCN_TRADE_KIND).every(id=>[...OCN_AT.keys()].some(c=>
    ocnTradeList(c).includes(id)&&ocnTradeChoices(c,id).length))`));
  assert.ok(ev(`NETS.filter(n=>n.cn&&n.id.startsWith('idc')).every(n=>[...OCN_AT.keys()].some(c=>ocnTradeList(c).includes(n.id))&&
    !ocnTradeEndpoint(n.pops[0],'hkg',n.id))`));
  assert.ok(ev("OCN_REGIONS.every(x=>x.cities.some(c=>ocnTradeBuyer(c,'cgb')))"));
  assert.ok(ev(`ocnTradeBuyer('cgo','dhm')&&ocnTradeEndpoint('sha','hkg','mdv')&&
    !ocnTradeEndpoint('sha','pek','mdv')&&!ocnTradeEndpoint('sha','hkg','mds')&&
    !ocnTradeEndpoint('sha','hkg','cgb')&&!ocnTradeEndpoint('sha','fnj','cer')`));
});

test('A map quote commits once, uses shared provincial headroom and earns only against actual delivered circuits',t=>{
  const ev=trade(t);
  ev("join('sha','pek');compute()");
  assert.ok(ev("hubAlertList().some(x=>x.part==='cnTrade'&&x.d.city==='sha')"));
  assert.ok(ev(`const sale=maOffers()[0],marker=hubAlertList().find(x=>x.part==='group'&&x.d.contract===sale.id);
    marker&&marker.d.city!=='sha'&&[sale.home,...sale.rows.map(x=>x.c)].includes(marker.d.city)`));
  ev("ACT.hubPanel({city:'sha',part:'cnTrade',contract:'mds'});window.sheet=()=>document.querySelector('.hub-sheet .trade-cn')");
  assert.ok(ev("sheet()&&ocnView().tradeNet==='mds'"));
  ev("ACT.hubInline({action:'cnTradeSelect',d:{key:'mark',v:90}});window.before=ocnProvinceRoom('sha');window.money=S.cash;window.offer=ocnTradeDraft(ocnView()).offer;");
  assert.equal(ev('offer.why'),'');
  assert.ok(ev("offer.x.net==='mds'&&offer.x.b==='pek'&&offer.x.mark===90"));
  assert.ok(ev("!sign({...offer,stamp:''})&&money===S.cash"));
  ev(`[...sheet().querySelectorAll('[data-act=hubInline]')].find(el=>JSON.parse(el.dataset.args).action==='cnTradeSign').click();compute()`);
  assert.equal(ev("S.hub.cnTrade.deals.length"),1);
  assert.ok(ev("window.post=S.cash;!sign(offer)&&S.cash===post&&S.hub.cnTrade.deals[0].profit===-offer.quote.setup"));
  assert.equal(ev("before-ocnProvinceRoom('sha')"),40);
  assert.ok(ev(`window.x=S.hub.cnTrade.deals[0];window.id=ocnTradeId(x);
    R.l2[id]===40&&R.load.shapek>=40&&R.hubMoney.cnTrade.income>0&&S.biz.length===0`));
  ev("S.links[0].cut=20;compute()");
  assert.ok(ev("!R.l2[id]&&R.hubMoney.cnTrade.income===0&&ocnTradeResult(x,R).credit>0"));
  ev(`S.links[0].cut=0;const raw=JSON.parse(JSON.stringify(S));
    raw.hub.cnTrade.deals.push(x,{...x,b:'hkg'},{...x,net:'cnt',g:1e7},null);
    S=sanitize(raw);compute();S.day++;ocnTradeDay(R);ocnTradeDay(R)`);
  assert.ok(ev('S.hub.cnTrade.deals.length===1&&S.hub.cnTrade.deals[0].days===1'));
  ev('S.day=OCN_TERM;ocnTradeDay(R);ocnTradeDay(R);compute()');
  assert.ok(ev("!S.hub.cnTrade.deals.length&&S.hub.cnTrade.history.length===1&&!ocnTradeHeld('sha')&&!R.l2[id]"));
});

test('The last ASN service day posts before surrendering capacity and remains closed on reload',t=>{
  const ev=trade(t);
  ev("join('sha','pek');compute();window.offer=tradePick();");
  assert.ok(ev("sign(offer)"));
  ev(`compute();window.book=()=>S.hub.cnTrade.deals[0];
    for(let i=1;i<OCN_TERM;i++){S.day++;ocnTradeDay(R);}
    S=sanitize(JSON.parse(JSON.stringify(S)));compute();window.penultimate=book().profit;
    window.finalOrder=book();S.day++;compute();`);
  assert.ok(ev("book().days===89&&R.hubMoney.cnTrade.income>0&&ocnTradeHeld('sha')===10"));
  ev(`const row=R.hubMoney.cnTrade;window.net=(row.income-row.cost)/monLen(S.day);
    ocnTradeDay(R);ocnTradeDay(R);compute();`);
  assert.ok(ev("finalOrder.days===90&&!book()&&!ocnTradeHeld('sha')&&!R.hubMoney.cnTrade.income"));
  ev("S=sanitize(JSON.parse(JSON.stringify(S)));compute();ocnTradeDay(R)");
  assert.ok(ev("S.hub.cnTrade.history.length===1&&Math.abs(S.hub.cnTrade.history[0].profit-penultimate-net)<1e-6"));
});

test('Compact mainland cloud networks can earn the metro equivalent without western campuses',t=>{
  const ev=trade(t,'hyper');
  ev(`S.rules.mods.push('compact');opsChinaAct('cnLicence');S.cnLic.ready=S.day+1;dayTick();
    join('sha','cgo');S.links[0].tier=5;ACT.buyTransit({city:'sha',net:'ctc',tier:4});
    ACT.hsRegion({city:'cgo'});S.hs.rg.cgo.ready=0;compute();
    opsChinaAct('cnLaunch',{cost:hsLic('CN')});compute();
    window.plan=Object.assign(ocnView(),{a:'sha',b:'cgo',g:40,job:'train',west:false});`);
  assert.ok(ev("!ocnPoolOpen()&&!ocnAwardFacts(R).small&&ocnAwardPanel().includes(tr('ops.badge.metro'))"));
  assert.ok(ev("opsChinaAct('cnSign',{ticket:ocnStamp(ocnDraft(plan))})"));
  ev("compute();window.facts=ocnAwardFacts(R);ocnAwardDay(R)");
  assert.equal(ev("facts.rows[2].join('/')"),'40/40');
  assert.ok(ev("S.hub.cnAwards.won.compute===S.day&&facts.rows[7][1]===3"));
  ev("S.rules.mods.pop();compute()");
  assert.ok(ev("!ocnAwardFacts(R).metro&&ocnAwardFacts(R).rows[2].join('/')==='0/800'"));
});

test('An international partner only uses a dedicated legal span to its real POP',t=>{
  const ev=trade(t);
  ev("join('sha','hkg');join('sha','pek');join('pek','tok');join('tok','hkg');compute();window.q=tradePick('mdv','sha','hkg')");
  assert.equal(ev('q.why'),'');
  assert.ok(ev("q.pin.join('|')==='sha|hkg'&&sign(q)"));
  ev('compute();window.id=ocnTradeId(q.x)');
  assert.ok(ev("R.l2[id]===10&&R.load.shahkg>=10&&R.hubMoney.cnTrade.income>0"));
  ev("S.links[0].cut=1;compute()");
  assert.ok(ev("!R.l2[id]&&!ocnTradeFlows().length&&!R.hubMoney.cnTrade.income"),'never route via another overseas POP');
});

test('Owned glass earns a delivery bonus, while slow financial circuits lose credit',t=>{
  const ev=trade(t,'broker');
  ev("join('sha','pek',true);compute();window.q=tradePick('cnt')");
  assert.equal(ev('q.why'),'');
  assert.ok(ev("window.prevCash=S.cash;sign(q)&&S.cash===prevCash-q.quote.setup"));ev('compute()');
  assert.ok(ev("R.hubMoney.cnTrade.income>q.quote.gross"));
  ev("S.links[0].km+=5000;compute()");
  assert.ok(ev("R.hubMoney.cnTrade.income<q.quote.gross"));
});

test('Cloud orders need local launch and live slots, include partner share and never cross the boundary',t=>{
  const ev=trade(t,'hyper');
  ev(`opsChinaAct('cnLicence');S.cnLic.ready=S.day+1;dayTick();join('sha','zhy');
    S.links[0].tier=5;ACT.buyTransit({city:'sha',net:'ctc',tier:4});
    ACT.hsRegion({city:'zhy'});S.hs.rg.zhy.ready=0;compute()`);
  assert.ok(ev("!sign(tradePick('cer','sha','zhy'))&&!ocnTradeChoices('sha','mdv').length"));
  ev("opsChinaAct('cnLaunch',{cost:hsLic('CN')});compute();window.q=tradePick('cer','sha','zhy')");
  assert.equal(ev('q.why'),'');
  assert.ok(ev('sign(q)'));ev("compute()");
  assert.equal(ev("hsSlotsUsed('zhy')"),1);
  assert.equal(ev('q.quote.share'),.35);
  assert.ok(ev("R.hubMoney.cnTrade.income>0"),ev("JSON.stringify([ocnTradeResult(q.x,R),R.l2,ocnPathQoE('sha',R,10)])"));
  assert.equal(ev("R.hubMoney.cnTrade.income"),ev("Math.round(q.quote.gross*.65*ocnTradeResult(q.x,R).quality)"));
  ev("S.hs.rg.zhy.ready=S.day+2;compute()");
  assert.equal(ev('R.hubMoney.cnTrade.income'),0);
});
