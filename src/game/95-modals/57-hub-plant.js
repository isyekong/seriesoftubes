function hubEngineering(){
  const g=hubG(),d=hubDraft(),rows=Object.keys(S.pops).map(hubPlant).sort((a,b)=>b.fee-a.fee||b.age-a.age);
  const total=rows.reduce((n,x)=>n+(x.age>=5*365?x.price:0),0);
  const jobs={
    cool:[tr('ops.extra.liquid_cooling'),tr('ops.extra.save_7_of_site_and_rack_costs')],
    optics:[tr('ops.extra.coherent_regeneration'),tr('ops.extra.save_15_on_optical_huts_and_amplifiers')],
    relay:[tr('ops.extra.automated_handoff'),tr('ops.extra.cut_the_base_cost_of_joint_bids_from_37_t')]
  };
  const labels=[0,1,2,3,4].map(i=>techText('stage'+i));
  return `<div class="hub-stats">
   ${hubStat(tr('ops.extra.parts_support'),hubMo(R.hubPlant?.fees||0))} ${hubStat(tr('ops.extra.savings'),hubMo(R.hubPlant?.save||0))}
   ${hubStat(tr('ops.extra.sites_over_5_years'),rows.filter(x=>x.age>=5*365).length)}</div>
   ${labPanel(d)}
   <section class="hub-card" data-hub-target="ocean"><h3>${tr('ops.extra.subsea_systems')}</h3>
   <p>${tr('ops.extra.plan_landings_branches_fibre_pairs_and_li')}</p>
    ${opsBtn(tr('ops.map.design_a_cable'),'cablePlan',{},'pink sm',!cabOpen()||!!chFrozen())}</section>
   ${hubCablePanel()}
   <div data-hub-target="tech">${techPanel()}</div>
   <div data-hub-target="industry">${industryPanel()||`<p class="hub-meta">${esc(hubUnlockNote('division'))}</p>`}</div>
   <section class="hub-card"><h3>${tr('ops.extra.technology')}</h3>${hubMaturity()}
   ${Object.entries(jobs).map(([k,[name,why]])=>{
     const [price,days]=HUB_TECH[k];
     return `<div class="hub-item">${hubKv(name,g.tech[k]?hubActive(k)?'✓':hubDate(g.tech[k]):opsBtn(fmt$(price)+' · '+days+tr('ops.map.days'),'research',{k},'sm',!hubReady()||S.cash<price||!!chFrozen()))}
      <small>${why}</small></div>`;}).join('')}</section>
   <section class="hub-card"><h3>${tr('ops.extra.fleet_overhaul')}</h3>
    <p>${tr('ops.extra.monthly_support_costs_0_3_0_7_and_1_2_of')}</p>
    <div class="hub-actions">${opsBtn(tr('ops.extra.overhaul_all_5_year_sites')+fmt$(total),'maintain',{total},'sm',!total||S.cash<total)}
    ${opsBtn(tr('ops.extra.weekly_overhaul')+' · '+(g.auto?tr('common.on'):tr('common.off')),'maintAuto',{},g.auto?'sun sm':'sm')}
    ${opsSelect(tr('ops.extra.monthly_limit'),'maintBudget',{},[1e5,5e5,2e6].map(n=>[n,fmt$(n)]),g.limit)}</div>
    <details><summary>${tr('ops.extra.inventory')} · ${rows.length}</summary>
    ${rows.map(x=>`<div class="hub-item">${hubKv(hubEscCity(x.c)+' · '+labels[x.stage],hubMo(x.fee))}
       <div class="hub-actions"><small>${esc(RG[S.pops[x.c].rgen||0].n)} · ${(x.age/365).toFixed(1)} ${tr('ops.atlas.yr')}</small>
       ${x.age>=3*365?opsBtn(tr('ops.extra.renew')+fmt$(x.price),'maintain',{c:x.c,total:x.price},'sm',S.cash<x.price):''}
       ${opsBtn(tr('ops.extra.inspect_2'),'focus',{city:x.c},'ghost sm')}</div></div>`).join('')}</details></section>`;
}
