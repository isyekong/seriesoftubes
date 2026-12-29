const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function setup(t,role='global',rv=false){
  const g=load({seed:190,online:false});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.ev(`UI.tco='${role}';UI.pitched=true;UI.startCity='fra';ACT.start({});closeModal();
    S.cash=1e9;S.lvl=21;S.nextFail=S.nextEvent=1e8;S.rules.chaos='none';S.day=61;
    ${rv?"S.rules.mods.push('rivals');S.rv=rvNew(S);":''}
    compute();opsStart(true);compute();
    window.offer=()=>maOffers()[0];window.buy=(p,m)=>maAct('maBuy',{id:p.id,price:maQuote(p,m).price,mode:m});
    window.reload=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute()};`);
  return g.ev;
}
test('regional estates persist and the three forecasts have no side effects, a stale quote cannot acquire an estate',t=>{
  const ev=setup(t);
  assert.ok(ev('maOffers().length===2&&offer().rows.length>1&&offer().debt>0'));
  const snapshot=ev('JSON.stringify(S)');
  assert.ok(ev(`MA_MODES.every(k=>{const q=maQuote(offer(),k);return [q.keep,q.trim,q.exit,q.income,q.cost,q.price].every(Number.isFinite)&&q.exit<S.cash})`));
  assert.equal(ev('JSON.stringify(S)'),snapshot);
  const offer=ev('JSON.stringify(offer())');
  ev('reload()');
  assert.deepEqual(JSON.parse(ev('JSON.stringify(offer())')),JSON.parse(offer));
  assert.ok(!ev("maAct('maBuy',{id:offer().id,mode:'full',price:0})"));
  assert.ok(ev("window.lot=offer();window.before=S.cash;window.total=maQuote(lot,'full').price;buy(lot,'full')"));
  assert.ok(ev("S.cash===before-total&&!buy(lot,'full')&&maGet(lot.id).rows.every(x=>S.links.some(l=>l.id===x.link))"));
  ev('reload();hubDay(R);compute()');
  assert.ok(ev("S.cash===before-total&&maGet(lot.id).rows.every(x=>S.links.some(l=>l.id===x.link))"));
});
test('All estate sectors use real names and legacy placeholder repairs preserve seller names',t=>{
  const ev=setup(t);
  assert.ok(ev(`OM_CLIENTS.every(([t],i)=>maCustomerName('',i,'fra')===omName(t)+' · FRA')`));
  ev(`window.row=offer().rows[0];window.beforeCash=S.cash;
    row.name='null · '+row.c.toUpperCase();offer().rows[1].name='Original customer';reload();`);
  assert.ok(ev(`offer().rows[0].name&&!offer().rows[0].name.startsWith('null · ')&&
    offer().rows[1].name==='Original customer'&&S.cash===beforeCash`));
  const name=ev('offer().rows[0].name');
  ev('reload()');
  assert.equal(ev('offer().rows[0].name'),name);
});
test('a pass awards one competing bid using the actual regional budgets and cannot be replayed',t=>{
  const ev=setup(t);
  ev(`window.budgets=Object.fromEntries(opsCompetitors().map(v=>[v.id,v.balance.cash]));
    window.p=offer();window.pass=()=>maAct('maPass',{id:p.id});`);
  assert.ok(ev('pass()&&!pass()'));
  ev('reload();window.event0=S.hub.ma.history[0]');
  assert.ok(ev('event0.buyer&&event0.buyer!==p.source&&S.hub.market.funds[event0.buyer].cash===budgets[event0.buyer]-event0.price'));
  assert.ok(ev('S.hub.market.funds[p.source].cash===budgets[p.source]+event0.price'));
});
test('insolvency escrows real backbone endpoints, disables the old takeover and keeps inherited construction dates',t=>{
  const ev=setup(t,'global',true);
  ev(`window.isp=S.rv.r[0];isp.k=Object.keys(RV_ROSTER).find(k=>RV_ROSTER[k].bust);
    isp.cities=['fra','ams','par'];isp.l=[];rvLinkAdd(isp,'fra','ams','df',S.day+24);
    rvLinkAdd(isp,'fra','par','df',0);isp.n=12;isp.cash=-10;isp.sb=1;rvBurn(S.day,0);
    window.sale=maOffers().find(p=>p.reason==='bust');window.oldCash=S.cash;ACT.rvBuy();`);
  assert.ok(ev('sale&&isp.out&&!isp.l.length&&!rvBust()&&S.cash===oldCash'));
  assert.ok(ev("sale.rows.some(x=>x.c==='ams'&&x.build===S.day+24)&&buy(sale,'plant')"));
  ev('compute();window.deal=maGet(sale.id)');
  assert.ok(ev('maLedger(deal,R).income===0&&maLedger(deal,R).cost>0&&S.links.some(l=>l.ready===S.day+24)'));
});
for(const [role,kind] of [['global','access'],['hyper','compute'],['boutique','fast'],['broker','glass']]){
  test(role+' inherits a career-specific operating obligation with no client-only asset credit',t=>{
    const ev=setup(t,role);
    assert.equal(ev('offer()?.k'),kind);
    if(role==='hyper')assert.ok(ev('offer().rows.every(x=>x.cc===CITY[offer().home].cc)'));
    if(role==='broker')assert.ok(ev('offer().rows.some(x=>x.build>S.day)'));
    ev('window.count=[Object.keys(S.pops).length,S.links.length]');
    assert.ok(ev("buy(offer(),'clients')"));
    ev('reload();window.deal=S.hub.ma.deals[0]');
    assert.ok(ev('!deal.debt&&deal.rows.every(x=>!x.link&&x.extra&&!maImpact(deal,x).value)'));
    assert.ok(ev('S.links.length===count[1]&&Object.keys(S.pops).length===count[0]'));
  });
}
