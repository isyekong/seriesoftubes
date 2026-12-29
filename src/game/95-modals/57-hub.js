// Navigation is deliberately transient. No HTML, translated labels or open tabs in a save.
const HUB_CHANGES=new Set(['start','tideBand','tidePriority','marketReserve','marketBid','marketSign','marketRule',
  'marketWithdraw','marketRemove','openUnit','closeUnit','acquire','release','cutover','joint','research','maintain','maintAuto',
  'maintBudget','cablePlan','cableOrder','cableExit','cableShip','cablePrep']);
const hubFrozen=action=>HUB_CHANGES.has(action)&&!!chFrozen();
function hubRuleNote(){
  const z=chFrozen();
  return z?`<p class="why">${esc(tr('change_freeze.frozen_why',{show:z.show,date:dateStr(z.until)}))}</p>`:'';
}
const opsBtn=(label,action,d={},cls='sm',disabled=false)=>btn(label,'hubDo',{action,d},cls,disabled||hubFrozen(action));
function opsSelect(label,action,d,options,value){
  return `<label class="hub-select"><span>${esc(label)}</span><select${hubFrozen(action)?' disabled':''} data-chg="hubDo" data-args="${esc(JSON.stringify({action,d}))}">${options.map(([v,l])=>`<option value="${esc(v)}"${String(value)===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
}
const hubTabs=()=>({
  home:opsT('经营概览','Overview'),tide:opsT('潮汐流量','Traffic tides'),market:opsT('带宽市场','Bandwidth'),
  clients:opsT('超级客户','Key accounts'),china:opsT('中国业务','China'),group:opsT('集团与并购','Group & M&A'),
  plant:opsT('工程与设备','Engineering'),atlas:opsT('战略地图','Atlas'),alliance:opsT('联合投标','Joint bids'),report:opsT('季度报告','Reports')
});
const hubGo=(tab,label=hubTabs()[tab],cls='sm')=>opsBtn(label,'go',{tab},cls);
const hubKv=(key,val)=>`<div class="hub-row"><span>${key}</span><strong>${val}</strong></div>`;
const hubStat=(name,v)=>`<div class="hub-kpi"><small>${name}</small><strong>${v}</strong></div>`;
const hubMo=v=>fmt$(v)+opsT('/月','/mo');
function hubEntry(){
  const t=opsT;
  const before=R,old=S.hub,hot=UI.hotMap,gen=RW.gen;
  let next;
  // A synchronous preview must not invalidate an in-flight day on the worker.
  try{S.hub=hubClean({},S);compute();next=R;}finally{S.hub=old;R=before;UI.hotMap=hot;RW.gen=gen;}
  return `<section class="hub-banner"><small>${esc(S.name)} · AS${S.asn}</small><h3>${t('让每一段闲置带宽产生价值','Make idle capacity pay')}</h3><p>${t('为这张网络开启分时流量和动态市场。签约前可查看负载与报价，季度结束后查看履约与份额。','Add time-of-day traffic and market pricing to this network. Check load and prices before signing. Review delivery and share each quarter.')}</p></section>
    <div class="hub-grid"><section class="hub-card"><h3>${t('今天的试算','Today’s estimate')}</h3>
    ${hubKv(t('月结余','Monthly margin'),fmt$(before.revMo-before.costMo)+' → '+fmt$(next.revMo-next.costMo))}
    ${hubKv(t('转接费用','Transit'),fmt$(before.cost.transit||0)+' → '+fmt$(next.cost.transit||0))}
    ${hubKv(t('需求','Demand'),fmtG(before.demand)+' → '+fmtG(next.demand))}
    <p class="hub-meta">${t('按当前网络估算。新订单和之后的分时采样会改变账单。','Current topology only. New orders and time samples change future bills.')}</p></section>
    <section class="hub-card"><h3>${t('选择经营规则','Choose your terms')}</h3>
    <p>${t('只影响当前存档，启用后合同持续结算。建议先导出一份存档。','Applies to this save only. Contracts keep settling once enabled. Export a backup first.')}</p>
    <div class="hub-actions">${opsBtn(t('轻松经营','Relaxed'),'start',{},'pink')}
    ${opsBtn(t('严格履约','Strict SLA'),'start',{strict:true})} ${btn(tr('common.export_save'),'exportSave',{},'ghost sm')}</div>
    <p class="hub-meta">${t('轻松经营仍按交付结算。严格履约会额外扣除违约金。关闭窗口即可保留原有规则。','Both pay for actual delivery. Strict contracts also charge penalties. Close to keep your current rules.')}</p></section></div>`;
}
function hubHome(){
  const t=opsT,h=S.hub,flows=R.hubFlows||[],need=flows.reduce((s,x)=>s+x.peak,0),done=flows.reduce((s,x)=>s+x.used,0);
  const hot=S.links.map(l=>({l,u:(R.load[l.id]||0)/Math.max(1,capOf(l))})).sort((a,b)=>b.u-a.u)[0];
  const pick=flows.find(x=>x.used<x.peak*.995);
  const card=(tab,lead,desc)=>`<section class="hub-card"><h3>${lead}</h3><p>${desc}</p>${hubGo(tab)}</section>`;
  const records=Object.entries(R.hubMoney||{});
  return `<div class="hub-stats">${hubStat(t('全网月结余','Net / month'),fmt$(R.revMo-R.costMo))} ${hubStat(t('项目流量','Project traffic'),fmtG(done))} ${hubStat(t('履约率','Delivered'),need?pct(done/need):'—')} ${hubStat(t('规则','Terms'),h.strict?t('严格','Strict'):t('轻松','Relaxed'))}</div>
  <section class="hub-banner"><small>${t('值班简报','Shift brief')}</small>
  ${pick?`<h3>${esc(cityName(pick.city))} · ${t('交付缺口','Shortfall')} ${fmtG(pick.peak-pick.used)}</h3>${opsBtn(t('查看节点','Inspect site'),'focus',{city:pick.city})}`:
    !hot?`<h3>${t('建设第一条骨干线路，打开两地间的带宽市场。','Build a link between two sites to enter the market.')}</h3>${btn(tr('common.back_to_the_map'),'closeModal',{},'sm')}`:
    `<h3>${esc(cityName(hot.l.a))} → ${esc(cityName(hot.l.b))} · ${pct(hot.u)}</h3><p>${hot.u>.8?t('这是当前最忙的线路。比较错峰、短租与扩建的成本。','Your busiest span. Compare shifting, renting and building.'):t('仍有容量可用。比较带宽市场报价与季度投标的回报。','Room to grow. Compare wholesale offers with quarterly bids.')}</p>${hubGo(hot.u>.8?'tide':'market')} ${hubGo('clients')}`}</section>
  ${hubDeadlines()}
  <div class="hub-grid"><section class="hub-card"><h3>${t('项目月结余','Project margin')}</h3>${records.map(([k,v])=>hubKv(hubTabs()[k],fmt$(v.income-v.cost))).join('')}<p class="hub-meta">${t('全网账单另计线路与节点的共享成本。','Shared links and sites are billed network-wide.')}</p>${hubGo('report')}</section>
  ${card('china',t('区域发展','Regional growth'),t('检查本地接入、跨网体验与东西部算力布局。','Inspect carrier mix, local access and compute placement.'))}
  ${card('group',t('资本配置','Capital allocation'),t('接管旧网、安排割接并投资区域业务。','Take over an installed base, migrate traffic and fund expansion.'))}
  <section class="hub-card"><h3>${t('自动运营','Automation')}</h3><p>${t('在各市场设置交易策略，交给常规指令管理网络扩容。','Set policies by market. Delegate network upgrades to standing orders.')}</p><div class="hub-actions">${btn(tr('ops.standing_orders'),'opsOpen',{},'sm')} ${hubGo('plant')}</div></section></div>`;
}
function hubBody(tab){
  if(!opsOn())return hubEntry();
  switch(tab){
    case 'home':return hubHome();
    case 'tide':return opsTidePanel();
    case 'market':case 'clients':case 'report':return opsMarketPanel(tab);
    case 'china':return opsChinaPanel();
    default:return hubGroupPanel(tab);
  }
}
function hubOpen({tab='home'}={},keep=false){
  if(!hubEligible(S)||S.lost)return;
  const tabs=hubTabs(),card=$('modalCard'),old=card.querySelector('.hub-body'),y=keep&&old?old.scrollTop:0;
  const key=keep?document.activeElement?.dataset?.args:null;
  UI.hubTab=tab=opsOn()&&own(tabs,tab)?tab:'home';
  const {y:year,m}=cal(S.day);
  openModal(`<header class="hub-title"><div><small>${hubLabel()} · AS${S.asn} · ${year} Q${1+Math.floor(m/3)}</small>
    <h2>${opsOn()?tabs[tab]:opsT('开启动态经营','Enter the market')}</h2></div>
    ${opsOn()?'<div class="hub-jump">'+opsSelect(opsT('转到','Go to'),'go',{},Object.entries(tabs),tab)+'</div>':''}
    <button class="x" data-act="closeModal" aria-label="${esc(tr('common.close'))}">×</button></header>
    <div class="hub-main${opsOn()?'':' hub-welcome'}">${!opsOn()?'':`<nav aria-label="${hubLabel()}">${Object.entries(tabs).map(([k,label])=>btn(label,'hubDo',{action:'go',d:{tab:k}},'sm',false,'',k===tab?'aria-current="page"':'')).join('')}</nav>`}
    <div class="hub-body" tabindex="0">${hubRuleNote()}${hubBody(tab)}</div></div>`,'hub');
  card.scrollTop=0;
  const nav=card.querySelector('nav'),on=nav?.querySelector('[aria-current]');
  if(on&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft=on.offsetLeft-12;
  if(key)Array.from(card.querySelectorAll('[data-args]')).find(e=>e.dataset.args===key&&!e.disabled)?.focus({preventScroll:true});
  card.querySelector('.hub-body').scrollTop=y;
}
