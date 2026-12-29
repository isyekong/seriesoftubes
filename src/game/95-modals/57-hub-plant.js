function hubEngineering(){
  const t=opsT,g=hubG(),d=hubDraft(),rows=Object.keys(S.pops).map(hubPlant).sort((a,b)=>b.fee-a.fee||b.age-a.age);
  const total=rows.reduce((n,x)=>n+(x.stage>=2?x.price:0),0);
  const jobs={
    cool:[t('液冷机架','Liquid cooling'),t('降低 7% 的节点与机架费用','Save 7% of site and rack costs')],
    optics:[t('相干光再生','Coherent regeneration'),t('降低 15% 的光放与中继站费用','Save 15% on optical huts and amplifiers')],
    relay:[t('跨网自动交付','Automated handoff'),t('联合投标的运营成本由 37% 降至 29%','Cut the base cost of joint bids from 37% to 29%')]
  };
  const labels=[t('现役','Current'),t('维护期','Service'),t('延保','Extended'),t('备件稀缺','Legacy')];
  const trials={single:t('最忙线路中断','Busy line cut'),pair:t('双线中断','Two cuts'),metro:t('核心节点停电','Hub outage'),region:t('区域隔离','Region outage')};
  const a=d.trial?.d===S.day?d.trial:null;
  return `<div class="hub-stats">
   ${hubStat(t('延保与备件','Parts & support'),hubMo(R.hubPlant?.fees||0))} ${hubStat(t('技术节省','Savings'),hubMo(R.hubPlant?.save||0))}
   ${hubStat(t('五年以上设备','Sites over 5 years'),rows.filter(x=>x.stage>=2).length)}</div>
   <section class="hub-banner"><h3>${t('网络韧性演练','Resilience lab')}</h3>
   <p>${t('模拟拔线或断电，查看重新选路的结果。演练不改变网络和资金。','Simulate cuts and power failures. Your live network and cash stay unchanged.')}</p>
   <div class="hub-actions">${Object.entries(trials).map(([k,l])=>opsBtn(l,'stress',{k},a?.k===k?'sun sm':'sm',!S.links.length)).join('')}</div>
   ${a?`<div role="status"><p>${a.cut.map(k=>esc(omCorridor(k))).join(' · ')} ${a.down.slice(0,5).map(hubEscCity).join(' · ')} ${a.down.length>5?'…':''}</p>
   ${hubKv(t('保留的流量','Traffic retained'),pct(a.retained))} ${hubKv(t('流量缺口','Lost traffic'),fmtG(a.missing))}
   ${hubKv(t('预计月结余变化','Change in margin'),hubMo(-a.lost))}
   <div class="hub-actions">${a.scores.map(([c,g])=>opsBtn(hubEscCity(c)+' −'+fmtG(g),'focus',{city:c})).join('')}</div></div>`:''}
   </section>
   <section class="hub-card"><h3>${t('海缆工程','Subsea systems')}</h3>
   <p>${t('规划登陆点、分支、光纤对和开通路由。海缆运营商可立即开工，其他职业通常在 9 级解锁。','Plan landings, branches, fibre pairs and lit routes. Brokers can start immediately. Other charters normally unlock at level 9.')}</p>
    ${opsBtn(tr('ops.map.design_a_cable'),'cablePlan',{},'pink sm',!cabOpen()||!!chFrozen())}</section>
   ${hubCablePanel()}
   <section class="hub-card"><h3>${t('技术投资','Technology')}</h3>${hubMaturity()}
   ${Object.entries(jobs).map(([k,[name,why]])=>{
     const [price,days]=HUB_TECH[k];
     return `<div class="hub-item">${hubKv(name,g.tech[k]?hubActive(k)?'✓':hubDate(g.tech[k]):opsBtn(fmt$(price)+' · '+days+tr('ops.map.days'),'research',{k},'sm',!hubReady()||S.cash<price||!!chFrozen()))}
      <small>${why}</small></div>`;}).join('')}</section>
   <section class="hub-card"><h3>${t('设备延寿','Fleet overhaul')}</h3>
    <p>${t('从第 3、5、8 年起，月维护费为设备价值的 0.3%、0.7%、1.2%。翻修重置维护周期，不改变厂商停产日。启用后额外费用在 90 天内逐步生效。','Monthly support costs 0.3%, 0.7% and 1.2% of hardware value after 3, 5 and 8 years. Overhaul resets the service cycle, with vendor retirement unchanged. Fees phase in over 90 days.')}</p>
    <div class="hub-actions">${opsBtn(t('翻修全部五年以上设备 ','Overhaul all 5+ year sites ')+fmt$(total),'maintain',{total},'sm',!total||S.cash<total)}
    ${opsBtn(t('每周自动翻修','Weekly overhaul')+' · '+(g.auto?tr('common.on'):tr('common.off')),'maintAuto',{},g.auto?'sun sm':'sm')}
    ${opsSelect(t('每月上限','Monthly limit'),'maintBudget',{},[1e5,5e5,2e6].map(n=>[n,fmt$(n)]),g.limit)}</div>
    <details><summary>${t('设备清单','Inventory')} · ${rows.length}</summary>
    ${rows.map(x=>`<div class="hub-item">${hubKv(hubEscCity(x.c)+' · '+labels[x.stage],hubMo(x.fee))}
       <div class="hub-actions"><small>${esc(RG[S.pops[x.c].rgen||0].n)} · ${(x.age/365).toFixed(1)} ${t('年','yr')}</small>
       ${x.stage?opsBtn(t('翻修 ','Renew ')+fmt$(x.price),'maintain',{c:x.c,total:x.price},'sm',S.cash<x.price):''}
       ${opsBtn(t('查看','Inspect'),'focus',{city:x.c},'ghost sm')}</div></div>`).join('')}</details></section>`;
}
