// A live side sheet in the same drawer as the market, even for a VXC,
// rented spectrum or a dark span that has not been commissioned yet.
const empireLineMenu=l=>empireLedgerMenu(null,l);
function empireLedgerMenu(c,l){
  if(!opsOn())return '';
  const open=hubPanelTab()==='ledger',target=c?{city:c}:{id:l.id};
  return '<div class="hub-actions">'+foldB(tr('ops.accounts.title'),'hubPanel',{...target,part:'ledger'},open)+'</div>'+
    (open?hubSheet(empireAssetPanel(c,l)):'');
}
// The advisory reroute only runs at the player's request. Never dispatch an
// action, pay a fee, log an event or save from inside this detached simulation.
function empireRemoval(city,id){
  if(!opsOn())return null;
  const live=S,old=R,hot=UI.hotMap,cache=TE_CACHE,gen=RW.gen;
  const service=r=>Object.values(empireService(r)).reduce((a,b)=>a+b,0);
  if(city?(!isCity(city)||!S.pops[city]||Object.keys(S.pops).length<2):!S.links.some(l=>l.id===id))return null;
  const was=service(R);
  let fee=0;
  try{
    S=JSON.parse(JSON.stringify(live));
    if(city){
      const im=decomImpact([city]);fee=im.fee;
      decomApply([city],im);
    }else{
      const l=S.links.find(x=>x.id===id),off=sysBrOff(new Set([id]));
      fee=etfL(l);chBack([l]);
      S.links=S.links.filter(x=>x!==l);
      trHand([l]);prunePairMet();for(const o of off)sysBrDrop(o.s);
      const system=sysOf(l);if(system)sysRecost(system);sysPrune();
    }
    compute();
    const affected=[];
    for(const l of S.links){
      const g=(R.load[l.id]||0)-(old.load[l.id]||0);
      if(g>.01)affected.push({id:l.id,a:l.a,b:l.b,g});
    }
    affected.sort((a,b)=>b.g-a.g);
    return {id,city,fee,day:S.day,before:was,after:service(R),rev:R.revMo-old.revMo,cost:R.costMo-old.costMo,
      net:(R.revMo-R.costMo)-(old.revMo-old.costMo),affected:affected.slice(0,3)};
  }finally{S=live;R=old;UI.hotMap=hot;TE_CACHE=cache;RW.gen=gen;}
}
// Keep the dated result visible until the drawer closes, even at 8× speed.
Object.assign(ACT,{
  empireTrial:({city,id})=>{
    if(!UI.started||!opsOn()||!hubUnlocked('tide')||S.lost||hubPanelTab()!=='ledger'||UI.sel?.id!==(city||id))return;
    const result=empireRemoval(city,id);
    if(result){UI.hubDrawer.trial=result;renderPanel();}
  }
});
function empireDelta(n){return (n>0?'+':'')+hubMo(n);}
function empireTotals(row){
  return hubKv(tr('common.revenue'),hubMo(row.rev))+
    hubKv(tr('ops.accounts.revenue'),fmt$(row.direct)+' + '+fmt$(row.allocatedRev))+
    hubKv(tr('common.costs'),hubMo(row.cost))+
    hubKv(tr('ops.accounts.cost'),fmt$(row.directCost)+' + '+fmt$(row.allocated));
}
function empireAssetPanel(c,l){
  const ledger=empireAccounting(),row=c?ledger.cities[c]:ledger.lines[l.id];
  if(!row)return '';
  const request=c?{city:c}:{id:l.id};
  const unlocked=hubUnlocked('tide'),trial=unlocked&&UI.hubDrawer?.trial;
  const result=trial&&(c?trial.city===c:trial.id===l.id);
  return `<section class="hub-card">
    ${hubKv(tr('career.net'),hubMo(row.net))}
    ${hubKv(tr('common.load'),fmtG(row.load)+' / '+fmtG(row.capacity))}
    ${hubKv(tr('ops.accounts.idle'),pct(row.idle))}
    ${empireTotals(row)}
    ${hubKv(tr('ops.accounts.age'),tr('career.days',{n:row.age}))}
    ${hubKv(tr('ops.accounts.value'),fmt$(row.value))}
    ${hubKv(tr('ops.accounts.payback'),row.months!==null?tr('ops.tech.months',{n:Math.ceil(row.months)}):'—')}
    <p class="hub-meta">${tr('ops.accounts.basis')}</p>
    ${row.customers.length?`<details><summary>${tr('common.customers')} · ${row.customers.length}</summary><p class="hub-meta">${row.customers.map(esc).join(' · ')}</p></details>`:''}
    ${c?empireMarketRow(cityName(c),empireImpact().cities[c]):''}
    ${!unlocked||c&&Object.keys(S.pops).length<2?'':btn(tr('ops.accounts.trial'),'empireTrial',request,'sm ghost')}
    ${result?`<div class="hub-meta">${dateStr(trial.day)} · ${tr('ops.accounts.estimate')}</div>
      ${hubKv(tr('ops.accounts.delivered'),fmtG(trial.before)+' → '+fmtG(trial.after))}
      ${hubKv('Δ '+tr('common.revenue'),empireDelta(trial.rev))}
      ${hubKv('Δ '+tr('common.costs'),empireDelta(trial.cost))}
      ${hubKv('Δ '+tr('career.net'),empireDelta(trial.net))}
      ${hubKv(tr('ops.accounts.fee'),fmt$(trial.fee))}
      ${trial.affected.map(x=>hubKv(esc(cityName(x.a))+' ⇄ '+esc(cityName(x.b)),'+'+fmtG(x.g))).join('')}`:''}
  </section>`;
}
function empireMarketRow(name,z,prev){
  if(!z)return '';
  const ranking=a=>(a.rank?'#'+a.rank+' · ':'')+(a.d?empirePercent(a.n/a.d):'—');
  return `<details class="hub-card"><summary>${esc(name)} · ${ranking(z)}</summary>
    ${hubKv(tr('ops.accounts.volume'),fmtG(z.n)+' / '+fmtG(z.d))}
    ${prev?hubKv(tr('ops.accounts.previous'),ranking(prev)+' · '+fmtG(prev.n)+' / '+fmtG(prev.d)):''}
    ${hubKv(tr('ops.accounts.peers'),fmtG(z.access)+' + '+fmtG(z.orders))}
    ${z.rivals.map(p=>hubKv(esc(p.name),fmtG(p.n)+' · '+empirePercent(p.share))).join('')}
  </details>`;
}
function empireLedgerPanel(){
  const book=empireAccounting(),impact=empireImpact(),last=S.hub.empire?.lastQuarter;
  const sorted=book.list.slice().sort((a,b)=>a.net-b.net);
  const ids=linkIds(),leaders=[...new Set([...sorted.slice(-3).reverse(),...sorted.slice(0,3)])];
  const show=x=>{
    const l=!x.city&&ids.get(x.id),name=l?cityName(l.a)+' ⇄ '+cityName(l.b)+' · '+fmtG(capOf(l)):cityName(x.id);
    const args=l?{id:x.id}:{city:x.id};
    return hubKv(btn(esc(name),'hubPanel',{...args,part:'ledger'},'ghost sm'),hubMo(x.net));
  };
  return `<section class="hub-card">
    <h3>${tr('ops.accounts.title')} · ${hubMo(book.net)}</h3>
    ${empireTotals(book)}
    <p class="hub-meta">${tr('ops.accounts.method')}</p>
    <details><summary>${tr('ops.accounts.extremes')}</summary>${leaders.map(show).join('')}</details>
  </section><section class="hub-card">
    <h3>${tr('ops.empire.share')} · ${empirePercent(impact.global.share)}</h3>
    ${hubKv(tr('ops.accounts.volume'),fmtG(impact.global.n)+' / '+fmtG(impact.global.d))}
    <p class="hub-meta">${tr('ops.accounts.formula')}</p>
    ${empireMarketRow(tr('ops.world.global'),impact.global,last?.global)}
    ${Object.entries(impact.regions).sort((a,b)=>b[1].n-a[1].n).map(([k,z])=>empireMarketRow(REG[k],z,last?.regions[k])).join('')}
  </section>`;
}
