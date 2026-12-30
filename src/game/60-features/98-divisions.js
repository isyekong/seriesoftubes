// One network, one pool of capital. Annual allocations authorize a small
// reinvestment in profitable, proven work. A priority is not a revenue bonus.
const UNIT_FUNDS=[0,1e5,5e5,2e6,1e7,5e7];
function divisionClean(g,s){
  const y=cal(s.day).y,h=g.plan||{};
  return {y,limit:UNIT_FUNDS.includes(h.limit)?h.limit:0,priority:own(HUB_UNITS,h.priority)?h.priority:'access',
    spent:h.y===y?omNum(h.spent,1e9):0,last:int(h.last,0,s.day,s.day)};
}
function divisionRule(k,a,b){
  if(k==='core'&&CITY[a].cc===CITY[b].cc)return false;
  if(k==='compute'){
    if(CITY[a].cc!==CITY[b].cc)return false;
    if(hyper())return !!S.hs?.cc[CITY[a].cc]&&hsLive(a)&&hsDoor(b);
    // Hosting a local cage does not confer the right to sell a cloud region.
    return !!(CITY[a].dc&&CITY[b].dc)&&(!cnCity(a)||cnOk());
  }
  if(k==='edge')return S.caches.some(c=>(c.city===a||c.city===b)&&(!cnCity(c.city)||NET[c.net]?.cn));
  return true;
}
function divisionSlots(c){
  return S.hub?.group?.units.filter(x=>x.k==='compute'&&x.local&&x.a===c).length||0;
}
function divisionService(x){
  if(!x.local)return true;
  return divisionRule(x.k,x.a,x.b)&&!(x.k==='compute'&&hyper()&&hsSlotsUsed(x.a)>hsSlots(x.a));
}
function divisionDay(r){
  const g=hubG(),p=g.plan,d=S.day,y=cal(d).y;
  if(!p)return;
  if(p.y!==y){p.y=y;p.spent=0;}
  if(p.last===d)return;
  p.last=d;
  if(!p.limit||!hubUnlocked('division')||chFrozen()||cal(d).d!==1)return;
  const v=omRoutes(r);
  for(const x of g.units.slice().sort((a,b)=>Number(b.k===p.priority)-Number(a.k===p.priority))){
    const next=hubSizes[hubSizes.indexOf(x.g)+1],delta=next-x.g;
    if(!next||x.run<90||!divisionService(x)||!hubCanRun(x.a,x.b,x.k))continue;
    const route=v.get(rvEk(x.a,x.b)),l=hubUnitLedger(x,r);
    if(!route||l.service<.985||l.income<=l.cost||route.spare<delta||x.k==='glass'&&hubGlass(x.a,x.b,true)<delta)continue;
    const q=hubUnitQuote(x.k,x.a,x.b,delta);
    if(q.setup+p.spent>p.limit||opsPolicyRoom(q.setup,q.cost)<0)continue;
    S.cash-=q.setup;p.spent+=q.setup;opsPolicySpend(q.setup,q.cost);
    x.cash-=q.setup;x.g=next;x.run=0;hubEvent('unit',x.a);
    // Re-evaluate both endpoints next month after this order is routed.
    break;
  }
}
function divisionBudget(){
  if(!hubUnlocked('division'))return '';
  const g=hubG(),p=g.plan;
  const rows=g.units.map(x=>{
    const l=hubUnitLedger(x,R),net=l.income-l.cost;
    return '<div class="hub-item">'+hubKv(hubUnit(x.k),hubMo(net))+
      '<small>'+esc(tr('ops.unit.pnl',{rev:fmt$(l.income),cost:fmt$(l.cost),margin:l.income?pct(net/l.income):'—'}))+'</small></div>';
  });
  return '<section class="hub-card"><h3>'+tr('ops.unit.fund')+'</h3>'+
    hubKv(tr('ops.unit.invested'),fmt$(p.spent)+' / '+fmt$(p.limit))+
    '<div class="hub-actions">'+opsSelect(tr('ops.unit.limit'),'unitLimit',{},UNIT_FUNDS.map(n=>[n,n?fmt$(n):tr('ops.unit.off')]),p.limit)+
    opsSelect(tr('ops.unit.first'),'unitFirst',{},Object.keys(HUB_UNITS).map(k=>[k,hubUnit(k)]),p.priority)+
    '</div><p class="hub-meta">'+tr('ops.unit.rule')+'</p>'+rows.join('')+'</section>'+(typeof verticalCardHtml==='function'?verticalCardHtml():'');
}
