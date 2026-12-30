// Navigation is deliberately transient. No HTML, translated labels or open tabs in a save.
const HUB_CHANGES=new Set(['maBuy','maPass','maPause','maCut','maUndo','maMerge','maRent','maRemove','maSell','cnTradeSign','cnPathSave','cnPathClear','cnPathLease','cnPathEnd','majorBid','majorCancel','marketCombat','marketStandby','marketPin','start','tideBand','tidePriority','tideWindow','tideScopeRule','tideProtect','marketReserve','marketBid','marketSign','marketRule',
  'marketPolicy','marketDelegate','marketAuto','marketPause','marketWithdraw','marketRemove','unitLimit','unitFirst','openUnit','closeUnit','acquire','release','cutover','joint','research','maintain','maintAuto',
  'maintBudget','cablePlan','cableOrder','cableExit','cableShip','cablePrep']);
const hubFrozen=action=>(/^(tech|industry|ocean)[A-Z]/.test(action)||HUB_CHANGES.has(action))&&!!chFrozen();
function hubRuleNote(){
  const z=chFrozen();
  return z?`<p class="why">${esc(tr('change_freeze.frozen_why',{show:z.show,date:dateStr(z.until)}))}</p>`:'';
}
const opsBtn=(label,action,d={},cls='sm',disabled=false)=>btn(label,'hubDo',{action,d},cls,disabled||hubFrozen(action));
function opsSelect(label,action,d,options,value){
  return `<label class="hub-select"><span>${esc(label)}</span><select${hubFrozen(action)?' disabled':''} data-chg="hubDo" data-args="${esc(JSON.stringify({action,d}))}">${options.map(([v,l])=>`<option value="${esc(v)}"${String(value)===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
}
const hubTabs=()=>({
  home:tr('ops.extra.overview'),tide:tr('ops.extra.traffic_tides'),
  market:tr('ops.map.markets_clients'),china:tr('ops.map.china_regions'),
  capital:tr('ops.map.capital_projects')
});
// Keep deep links to older sections without putting ten destinations in the main navigation.
const HUB_SECTIONS={home:['home','report','atlas'],market:['market','clients','alliance'],capital:['group','plant']};
// Accounting keys double as deep links. Their owning pages stay in the
// five-item navigation even when reached from a world event or a notice.
const HUB_DESTINATIONS={world:'home',merger:'group',major:'clients',cnTrade:'china',cnPath:'china',
  tech:'plant',industry:'plant',ocean:'plant'};
const hubSections=()=>({...hubTabs(),market:tr('ops.extra.bandwidth'),home:tr('ops.map.briefing'),
  world:tr('ops.world.title'),tech:tr('ops.tech.title'),industry:tr('ops.industry.title'),ocean:tr('ops.ocean.title'),
  merger:tr('ops.ma.title'),major:tr('ops.major.call'),cnTrade:tr('ops.trade.local'),cnPath:'IPLC / IEPL',clients:tr('ops.map.key_accounts'),group:tr('ops.map.divisions_m_a'),
  plant:tr('ops.extra.engineering'),atlas:tr('ops.extra.atlas'),alliance:tr('ops.fx.tender'),report:tr('ops.extra.reports')
});
const hubGo=(tab,label=hubSections()[tab],cls='sm')=>opsBtn(label,'go',{tab},cls);
const hubKv=(key,val)=>`<div class="hub-row"><span>${key}</span><strong>${val}</strong></div>`;
const hubStat=(name,v)=>`<div class="hub-kpi"><small>${name}</small><strong>${v}</strong></div>`;
const hubMo=v=>fmt$(v)+tr('ops.extra.mo');
function hubEntry(){
  if(S.dynamic&&!hubUnlocked('tide')){
    const modeLbl=S.dynamic==='strict'?tr('ops.strict'):tr('ops.relaxed');
    const pops=Object.keys(S.pops).length;
    return `<section class="hub-banner"><small>${esc(S.name)} · AS${S.asn}</small><h3>${tr('ux.hub_auto_title',{mode:modeLbl})}</h3>
      <p>${tr('ux.hub_auto_desc',{mode:modeLbl})}</p>
      <div class="hub-stats">${hubStat(tr('ux.hub_level'),`${S.lvl||1} / 4`)}${hubStat(tr('common.pops'),`${pops} / 4`)}</div>
      <div class="hub-actions">${btn('🧭 '+tr('guide.ops_tour_btn'),'guideOpen',{tab:'ops'},'ghost sm')} ${opsBtn(tr('ux.hub_early_open'),'start',{strict:S.dynamic==='strict'},'ghost sm')}</div></section>`;
  }
  const before=R,old=S.hub,hot=UI.hotMap,gen=RW.gen;
  let next,gap;
  // A synchronous preview must not invalidate an in-flight day on the worker.
  try{S.hub=hubClean({},S);compute();next=R;gap=Math.max(0,-deskForecast().low);}finally{S.hub=old;R=before;UI.hotMap=hot;RW.gen=gen;}
  return `<section class="hub-banner"><small>${esc(S.name)} · AS${S.asn}</small><h3>${tr('ops.extra.make_idle_capacity_pay')}</h3><p>${tr('ops.extra.add_time_of_day_traffic_and_market_pricin')}</p>
    <p class="hub-meta">${guideIsBgp()?tr('guide.hub_entry_bgp'):tr('guide.hub_entry_beg')}</p>
    <div class="hub-actions">${btn('🧭 '+tr('guide.ops_tour_btn'),'guideOpen',{tab:'ops'},'ghost sm')} ${btn('✨ '+tr('guide.new_tour_btn'),'guideOpen',{tab:'new'},'ghost sm')}</div></section>
    <div class="hub-grid"><section class="hub-card"><h3>${tr('ops.extra.todays_estimate')}</h3>
    ${hubKv(tr('ops.extra.monthly_margin_2'),fmt$(before.revMo-before.costMo)+' → '+fmt$(next.revMo-next.costMo))}
    ${hubKv(tr('ops.extra.transit'),fmt$(before.cost.transit||0)+' → '+fmt$(next.cost.transit||0))}
    ${hubKv(tr('ops.gap'),fmt$(gap))}
    ${!S.econEdition?'<p class="hub-meta">'+tr('ops.grace_detail')+'</p>':''}
    ${hubKv(tr('common.demand'),fmtG(before.demand)+' → '+fmtG(next.demand))}
    <p class="hub-meta">${tr('ops.extra.current_topology_only_new_orders_and_time')}</p></section>
    <section class="hub-card"><h3>${tr('ops.extra.choose_your_terms')}</h3>
    <p>${tr('ops.extra.applies_to_this_save_only_contracts_keep')}</p>
    <div class="hub-actions">${opsBtn(tr('ops.relaxed'),'start',{},'pink')}
    ${opsBtn(tr('ops.strict'),'start',{strict:true})} ${btn(tr('common.export_save'),'exportSave',{},'ghost sm')}</div>
    <p class="hub-meta">${tr('ops.extra.both_pay_for_actual_delivery_strict_contr')}</p></section></div>`;
}
function hubHome(){
  const h=S.hub,flows=R.hubFlows||[],need=flows.reduce((s,x)=>s+x.peak,0),done=flows.reduce((s,x)=>s+x.used,0);
  const hot=S.links.map(l=>({l,u:(R.load[l.id]||0)/Math.max(1,capOf(l))})).sort((a,b)=>b.u-a.u)[0];
  const pick=flows.find(x=>x.used<x.peak*.995);
  const card=(tab,lead,desc)=>`<section class="hub-card"><h3>${lead}</h3><p>${desc}</p>${hubGo(tab)}</section>`;
  const records=Object.entries(R.hubMoney||{});
  const mpOn=!!(S.fed&&S.fed.on);
  return `<div class="hub-stats">${hubStat(tr('ops.extra.net_month'),fmt$(R.revMo-R.costMo))} ${hubStat(tr('ops.extra.project_traffic'),fmtG(done))} ${hubStat(tr('ops.extra.delivered'),need?pct(done/need):'—')} ${hubStat(tr('ops.extra.terms'),h.strict?tr('ops.extra.strict'):tr('ops.extra.relaxed'))}</div>
  <section class="hub-banner"><small>${tr('ops.map.network_briefing')}</small>
  ${pick?`<h3>${esc(cityName(pick.city))} · ${tr('ops.extra.shortfall')} ${fmtG(pick.peak-pick.used)}</h3>${opsBtn(tr('ops.extra.inspect_site'),'focus',{city:pick.city})}`:
    !hot?`<h3>${tr('ops.extra.build_a_link_between_two_sites_to_enter_t')}</h3>${btn(tr('common.back_to_the_map'),'closeModal',{},'sm')}`:
    `<h3>${esc(cityName(hot.l.a))} → ${esc(cityName(hot.l.b))} · ${pct(hot.u)}</h3><p>${hot.u>.8?tr('ops.extra.your_busiest_span_compare_shifting_rentin'):tr('ops.extra.room_to_grow_compare_wholesale_offers_wit')}</p>${opsBtn(tr('ops.map.inspect_span'),'focus',{id:hot.l.id},'pink sm')} ${hubGo('clients')}`}
  <div class="hub-actions">${opsBtn(tr('ops.map.tide_map'),'tideMap',{},'ghost sm')} ${opsBtn('NOC','noc',{},'ghost sm')} ${opsBtn(tr('proc.title'),'purchase',{city:pick?.city||hot?.l.a||S.home},'ghost sm')}${mpOn?' '+opsBtn(tr('title.lobby'),'lobby',{},'ghost sm'):''}</div></section>
  <div class="hub-grid">${hubDeadlines()}${hubModeControls()}</div>
  ${worldTrendPanel()}${empirePanel()}
  ${opsPolicyControls()}
  ${h.group.units.length?divisionBudget():''}
  <div class="hub-grid"><section class="hub-card"><h3>${tr('ops.extra.project_margin')}</h3>${records.map(([k,v])=>hubKv(hubSections()[k],fmt$(v.income-v.cost))).join('')}<p class="hub-meta">${tr('ops.extra.shared_links_and_sites_are_billed_network')}</p>${hubGo('report')}</section>
  ${card('china',tr('ops.extra.regional_growth'),tr('ops.extra.inspect_carrier_mix_local_access_and_comp'))}
  ${card('group',tr('ops.extra.capital_allocation'),tr('ops.extra.take_over_an_installed_base_migrate_traff'))}
  <section class="hub-card"><h3>${tr('ops.extra.automation')}</h3><p>${tr('ops.extra.set_policies_by_market_delegate_network_u')}</p><div class="hub-actions">${btn(tr('ops.standing_orders'),'opsOpen',{},'sm')} ${hubGo('plant')}</div></section></div>`;
}
function hubBody(tab){
  if(!opsOn())return hubEntry();
  const note=hubUnlockNote(tab);
  if(note&&!hubUnlocked(tab))return `<section class="hub-card">${esc(note)}</section>`;
  switch(tab){
    case 'home':return hubHome();
    case 'tide':return opsTidePanel();
    case 'market':case 'clients':return opsMarketPanel(tab);
    case 'report':return empireArchive()+empireLedgerPanel()+opsMarketPanel(tab);
    case 'china':return opsChinaPanel();
    default:return hubGroupPanel(tab);
  }
}
function hubOpen({tab='home',city,id,contract}={},keep=false){
  if(!hubEligible(S)||S.lost)return;
  const tabs=hubTabs(),card=$('modalCard'),old=card.querySelector('.hub-body'),y=keep&&old?old.scrollTop:0;
  const key=keep&&document.activeElement?.dataset?.args,sections=hubSections(),active=opsOn();
  tab=active&&own(sections,tab)?tab:'home';
  const destination=tab;
  if(own(HUB_DESTINATIONS,tab))tab=HUB_DESTINATIONS[tab];
  if(destination==='major')omView().clientTab='major';
  if(destination==='cnPath'||destination==='cnTrade')ocnView().tab='access';
  if(destination==='industry'&&isCity(city)&&S.pops[city])industryView().a=city;
  const page=Object.keys(HUB_SECTIONS).find(k=>HUB_SECTIONS[k].includes(tab))||tab;
  UI.hubTab=page;UI.hubSection=tab==='capital'?'group':tab;
  if(active)hubTarget({tab:page,city,id,contract});
  const {y:year,m}=cal(S.day),sub=HUB_SECTIONS[page],gtab=page==='china'?'china':'ops';
  const inner=active&&sub?`<div class="hub-actions hub-sections">${sub.map(k=>opsBtn(sections[k],'go',{tab:k},k===UI.hubSection?'sun sm':'ghost sm')).join('')}</div>`:'';
  openModal(`<header class="hub-title"><div><small>${hubLabel()} · AS${S.asn} · ${year} Q${1+Math.floor(m/3)}</small>
    <h2>${active?tabs[page]:tr('ops.extra.enter_the_market')}</h2></div>
    <div class="hub-head-tools">${active?'<div class="hub-jump">'+opsSelect(tr('ops.extra.go_to'),'go',{},Object.entries(tabs),page)+'</div>':''}
    ${btn('? '+tr('guide.short_btn'),'guideOpen',{tab:gtab},'ghost sm',false,tr('guide.nav_title'))}
    <button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div></header>
    <div class="hub-main${active?'':' hub-welcome'}">${active?`<nav aria-label="${hubLabel()}">${Object.entries(tabs).map(([k,label])=>btn(label,'hubDo',{action:'go',d:{tab:k}},'sm',false,'',k===page?'aria-current="page"':'')).join('')}</nav>`:''}
    <div class="hub-body" tabindex="0">${hubBackButton('hub')}${hubRuleNote()}${active?guideHubInlineTip(page):''}${inner}${hubBody(UI.hubSection)}</div></div>`,'hub');
  card.scrollTop=0;
  const nav=card.querySelector('nav'),on=nav?.querySelector('[aria-current]');
  if(on&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft=on.offsetLeft-12;
  if(key)Array.from(card.querySelectorAll('[data-args]')).find(e=>e.dataset.args===key&&!e.disabled)?.focus({preventScroll:true});
  const body=card.querySelector('.hub-body');
  body.scrollTop=y;
  if(!keep&&own(HUB_DESTINATIONS,destination)){
    const target=body.querySelector('[data-hub-target="'+destination+'"]');
    if(target)body.scrollTop+=target.getBoundingClientRect().top-body.getBoundingClientRect().top;
  }
}
