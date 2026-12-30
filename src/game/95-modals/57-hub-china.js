/* China desk. The site picker is shared by each view so a player inspecting one handoff
   can return to the same draft without hunting for the province again. */
function ocnNav(tab,label,cls='sm'){return opsBtn(label,'cnPage',{tab},cls);}
function ocnLicenseCard(){
  const cost=hyper()?HS_CN.lic:CN_LIC,days=leadDays(hyper()?HS_CN.days:CN_LIC_DAYS);
  if(cnOk())return '';
  const pending=S.cnLic?.state==='pending',locked=hyper()&&lvl()<HS_CN.lv;
  return `<section class="hub-banner"><h3>${tr('ops.extra.entering_the_mainland_market')}</h3>
    <p>${hyper()?tr('ops.extra.at_level_7_open_regions_with_a_local_part'):
      tr('ops.extra.open_a_joint_venture_to_build_sites_and_t')}</p>
    ${pending?tr('ops.extra.expected_approval')+' · '+dateStr(S.cnLic.ready):`
    ${hubKv(tr('ops.extra.lead_time'),days+tr('ops.map.days'))}
    ${hubKv(tr('ops.extra.joint_venture_overhead'),hubMo(CN_JV_MO))}
    ${opsBtn(tr('ops.extra.apply')+' · '+fmt$(cost),'cnLicence',{},'sm pink',locked||S.cash<cost||!!chFrozen())}`}
  </section>`;
}
function ocnIntro(){
  if(hyper())return tr('ops.extra.serve_a_cloud_front_door_from_a_mainland');
  if(broker())return tr('ops.extra.sell_regional_backhaul_earn_30_extra_on_t');
  if(charter()==='boutique')return tr('ops.extra.carry_price_feeds_and_games_excess_one_wa');
  return tr('ops.extra.provide_private_backhaul_each_additional');
}
function ocnOffer(v){
  const p=OCN_AT.get(v.a),cn=S.hub.cn,now=cn.deals.find(x=>ocnKey(x.a)===p.id);
  const region=`<section class="hub-card">
    <div class="hub-row"><h3>${ocnRegionName(p)} · ${ocnKind(p.kind)}${OCN_AI_METROS.has(v.a)?' · '+tr('ops.extra.ai_hub'):''}</h3><span class="hub-pill">${tr('ops.extra.trust')} ${cn.trust[p.id]||0}/3</span></div>
    ${ocnStrategy(v.a)}<p class="hub-meta">${ocnIntro()}</p>
    ${now?`<p>${esc(ocnRouteLabel(now))} · ${fmtG(now.g)}</p>${ocnNav('book',tr('ops.extra.manage_active_contract'))}`:''}`;
  if(now)return region+'</section>';
  if(cnPark(CITY[v.a]))return region+`<p>${tr('ops.extra.this_is_a_compute_campus_pick_a_customer')}</p></section>`;
  if(!ocnPoolOpen())v.west=false;
  const hosts=ocnTargets(v.a,v.west),reach=ocnReach(v.a);
  if(!hosts.includes(v.b))v.b=hosts.find(c=>reach.has(c)&&(!hyper()||hsLive(c)))||hosts[0];
  if(!hosts.length)return region+`<p>${tr('ops.extra.no_matching_destination_on_this_map')}</p>${v.west?opsBtn(tr('ops.extra.regional_work'),'cnWest'):''}</section>`;
  const max=ocnMaxG(v.a);
  if(v.g>max)v.g=max;
  const x=ocnDraft(v),m=ocnTerms(x),k=x.job==='infer'?'infer':ocnKindOf(x),reason=ocnReason(x);
  const jobList=['local',...OCN_JOBS].filter(job=>ocnJobChoice(x.a,x.b,x.west,job)===job);
  const jobs=jobList.map(job=>{
    const name=ocnJobName({...x,job});
    return [job,job==='local'&&jobList.some(k=>k!=='local'&&ocnJobName({...x,job:k})===name)?tr('ops.extra.regional')+' · '+name:name];
  });
  // Only an actual placement can tell how much of an order the broker's glass will carry.
  const dBonus=hyper()||charter()==='global'?1+.08*Math.max(0,ocnLines(ocnAccess(v.a,R),x.g)-1):1;
  const revenue=Math.round(m.gross*dBonus*(1-m.share));
  const sel=hosts.map(c=>[c,cityName(c)+(OCN_COMPUTE.has(c)?' · '+tr('ops.extra.compute'):OCN_AI_METROS.has(c)?' · AI':'')+' · '+kmBetween(v.a,c)+' km'+(reach.has(c)?' ✓':'')]);
  let peak=0,when=S.day;
  for(let d=S.day+1;d<=S.day+OCN_TERM;d++){const rate=opsTideScale(v.a,k,d);if(rate>peak){peak=rate;when=d;}}
  const router=Math.min(nodeCap(x.a),nodeCap(x.b),x.via?nodeCap(x.via):Infinity);
  return `${region}
    <div class="hub-actions">${opsBtn(tr('ops.extra.regional'),'cnWest',{},v.west?'sm':'sm sun',!v.west)}
      ${ocnPoolOpen()?opsBtn(tr('ops.extra.remote_compute'),'cnWest',{},v.west?'sm sun':'sm',v.west||OCN_COMPUTE.has(v.a)):`<span class="hub-meta">${tr('ops.extra.this_compact_map_uses_metro_regions_deliv')}</span>`}</div>
    <div class="hub-actions">${opsSelect(tr('ops.extra.destination_connected'),'cnHost',{},sel,v.b)}
    ${opsSelect(tr('ops.extra.workload'),'cnJob',{},jobs,x.job)}
    ${ocnViaOk(x)?opsBtn((x.via?'✓ ':'')+tr('ops.pro.relay'),'cnRelay',{},x.via?'sm sun':'sm'):''}
    ${opsSelect(tr('ops.extra.contract_volume'),'cnSize',{},OCN_SIZES.filter(g=>g<=max).map(g=>[g,fmtG(g)]),v.g)}</div>
    ${!v.west&&ocnAiAt(x.a,x.b)?`<p class="hub-meta">${tr('ops.extra.zhengzhou_chengdu_and_guangzhou_offer_ai')}</p>`:''}
    <div class="hub-row"><span class="hub-meta">${tr('ops.extra.site_cost_index')} ${pct(ocnSiteIndex(ocnHostSite(x)))} · ${tr('ops.extra.quarterly_rate_index')} ${pct(m.demand)}</span>
    <div class="hub-actions">${opsBtn(tr('ops.extra.visit_destination'),'focus',{city:x.b},'sm ghost')}
    ${popUp(x.a)&&cnOk()?opsBtn(tr('ops.extra.plan_link'),'cnRoute',{a:x.a,b:x.b},'sm',!!chFrozen()):''}
    ${hyper()&&cnOk()&&!S.hs.cc.CN?opsBtn(tr('ops.extra.launch_cloud')+' · '+fmt$(hsLic('CN')),'cnLaunch',{cost:hsLic('CN')},'sm',S.cash<hsLic('CN')||!!chFrozen()):''}</div></div>
  </section>
  <div class="hub-grid">
    <section class="hub-card"><h3>${ocnJobName(x)} · ${tr('ops.extra.90_days')}</h3>
    ${hubKv(tr('ops.extra.forecast_peak'),fmtG(x.g*peak))}
    <p class="hub-meta">${dateStr(when)} · ${tr('ops.extra.includes_weekend_and_event_surges')}</p>
    ${!reason&&x.g*peak>router?`<p class="why">${tr('ops.extra.forecast_exceeds_endpoint_router_capacity')} · ${fmtG(router)}</p>`:''}
    ${m.ms?hubKv(tr('ops.extra.one_way_budget'),m.ms+' ms'):''}
    ${m.jitter?hubKv(tr('ops.pro.jitter'),m.jitter+' ms'):''}
    ${m.slots?hubKv(tr('hyper.slots'),m.slots):''}
    ${hubKv(tr('ops.extra.monthly_receipts'),fmt$(revenue))}
    ${broker()&&ocnLiveGlass(x)?hubKv(tr('ops.extra.extra_fibre_bonus_up_to'),hubMo(.3*m.gross)):''}
    ${hubKv(tr('ops.extra.monthly_overhead'),fmt$(m.cost))}
    ${ocnCosts(x,m)}
    ${hubKv(tr('ops.extra.monthly_margin_at_100'),fmt$(revenue-m.cost))}
    <p class="hub-meta">${tr('ops.extra.shared_network_costs_excluded_estimate_in')}</p></section>
    <section class="hub-card"><h3>${tr('ops.extra.service_terms')}</h3>
      <p>${tr('ops.extra.one_contract_per_provincial_market_averag')}</p>
      ${S.hub.strict?`<p class="hub-meta">${tr('ops.extra.below_98_pay_40_of_the_base_rate_on_the_s')}</p>`:''}
      ${reason?`<p class="why">${reason}</p>`:''}
      ${opsBtn(tr('ops.extra.sign_setup')+fmt$(m.setup),'cnSign',{ticket:ocnStamp(x)},'pink sm',!!reason)}
    </section>
  </div>`;
}
function ocnBook(v,only=''){
  const n=S.hub.cn;
  const list=n.deals.filter(x=>!only||ocnKey(x.a)===only).map(x=>{
    const row=ocnSettle(x,R),term=ocnTerms(x),data={a:x.a,start:x.start},end=v.confirm===x.a+'-'+x.start;
    return `<section class="hub-card">
      <div class="hub-row"><h3>${esc(ocnRouteLabel(x))}</h3><span class="hub-pill">${ocnJobName(x)} · ${fmtG(x.g)}</span></div>
      ${hubKv(tr('ops.extra.carried_requested'),fmtG(row.carried)+' / '+fmtG(R.hubBw?.[ocnId(x.a)]||0))}
      ${hubKv(tr('ops.extra.service_today_term'),pct(row.quality)+' / '+(x.days?pct(ocnScore(x)):'—'))}
      ${broker()?hubKv(tr('ops.extra.owned_fibre_demand'),pct(ocnOwnShare(x,R))):''}
      ${term.ms?hubKv(tr('ops.extra.one_way_target'),(Number.isFinite(row.ms)?row.ms.toFixed(1):'—')+' / '+term.ms+' ms'):''}
      ${term.jitter?hubKv(tr('ops.pro.jitter'),row.jitter.toFixed(2)+' / '+term.jitter+' ms'):''}
      ${row.extra?hubKv(tr('ops.pro.reward'),hubMo(row.extra)):''}
      ${hubKv(tr('ops.extra.margin_2'),hubMo(row.income-row.cost))}
      ${row.credit?hubKv(tr('ops.extra.credit_deducted'),hubMo(row.credit)):''}
      <p class="hub-meta">${tr('ops.extra.ends')} · ${dateStr(x.start+OCN_TERM)}</p>
      ${ocnReady(x)&&row.quality<row.del&&(!term.ms||row.ms<=term.ms)?`<p class="why">${tr('ops.extra.check_handoff_load_and_regional_compute_c')}</p>`:''}
      ${!ocnReady(x)?`<p class="why">${tr('ops.extra.service_suspended_check_both_sites_cloud')}</p>`:''}
      ${ocnRecovery(x,row)}
      <div class="hub-actions">${opsBtn(tr('ops.extra.origin'),'focus',{city:x.a},'ghost sm')}
      ${opsBtn(x.renew?tr('ops.extra.auto_renew'):tr('ops.extra.no_renewal'),'cnRenew',data,x.renew?'sm sun':'sm',!!chFrozen())}
      ${opsBtn(end?tr('ops.extra.confirm_exit'):tr('ops.extra.terminate'),'cnEnd',data,end?'sm pink':'ghost sm',!!chFrozen())}</div>
      ${end?`<p class="why">${tr('ops.extra.lose_one_trust_level_the_setup_fee_is_not')}</p>`:''}</section>`;
  }).join('');
  if(only)return list;
  return `<section class="hub-card"><h3>${tr('ops.extra.regional_portfolio')}</h3><p>${tr('ops.extra.automatic_renewal_needs_at_least_98_on_th')}</p>
   ${!list?ocnNav('offer',tr('ops.extra.find_a_first_contract'),'sm pink'):''}</section>
   <div class="hub-grid">${list}</div>
   ${n.history.length?`<section class="hub-card"><h3>${tr('ops.extra.recent_expiries')}</h3>${n.history.map(h=>hubKv(esc(ocnRouteLabel(h)),dateStr(h.end)+' · '+pct(h.q)+' · '+(h.renew?tr('ops.extra.renewed'):tr('ops.extra.closed')))).join('')}</section>`:''}`;
}
function ocnBreakdown(p){
  const sources=Object.entries(R.tide?.sources['$'+p.id]||{}).sort((a,b)=>b[1]-a[1]).slice(0,3),nets=transitTop([p.id],3);
  if(!nets.length&&!sources.length)return '';
  return `<details><summary>${tr('ops.extra.traffic_detail')}</summary>
    <div class="hub-meta">${tr('ops.extra.source_cities_at_the_port')}</div>
    ${sources.map(([id,g])=>hubKv(esc(cityName(id)),fmtG(g))).join('')}
    <div class="hub-meta">${tr('ops.extra.top_networks_reached')}</div>
    ${nets.map(([id,g])=>hubKv(esc(netName(id)),fmtG(g))).join('')}
    </details>`;
}
function ocnCarrier(v,net,lanes){
  const c=v.a,n=NET[net],p=S.transit.find(x=>x.city===c&&x.net===net),lane=lanes.get(net),offer=ocnPortOffer(c,net,v.tier);
  const label=net==='cn2'?(p&&premOn(p)?'CN2 GIA':'CN2 GT'):netName(net);
  const title=`${esc(label)} <small>AS${n.asn}</small>`;
  const strict=S.ev.gfw>S.day,loss=ocnTransitLoss(!!p&&premOn(p),strict,net);
  const data={city:c,net},freeze=!!chFrozen();
  let h='';
  if(lane)h+=lane.cap?hubKv([...lane.via].join(' + '),fmtG(lane.load)+' / '+fmtG(lane.cap)):`<p class="hub-meta">${net==='cgb'?tr('ops.extra.peer_via_the_broadnet_backbone'):tr('ops.extra.no_live_handoff')}</p>`;
  if(!lane)h+=hubKv(tr('ops.extra.est_cross_border_loss'),(100*loss).toFixed(2)+'%');
  if(p){
    const cap=p.down>S.day?0:liveCap(PORT[p.tier].g,c,p.site,p.n)*lagF(p);
    if(!lane)h+=hubKv(tr('ops.extra.port_load'),fmtG(R.useT[p.id]||0)+' / '+fmtG(cap));
    h+=hubKv(tr('ops.extra.p95_bill'),fmtG(R.p95[p.id]||0)+' · '+hubMo(transitMo(p,R.p95[p.id]||0)));
    h+=ocnBreakdown(p);
    if(!freeze)h+=opsSelect(tr('ops.extra.transit_policy'),'cnPrefer',data,Object.entries(PREF),p.pref||'normal');
    if(premCity(n,c)&&!premOnlyAt(n,c)){
      const next=!premOn(p),fee=etfPrem(p),armed=v.confirm==='port-'+p.id+'-'+fee;
      const delta=realEco()?txBill(S.transit.map(x=>x===p?{...p,premium:next}:x),R.p95)-txBill(S.transit,R.p95):
        transitMo({...p,premium:next},R.p95[p.id]||0,null)-transitMo(p,R.p95[p.id]||0,null);
      h+=`<p class="hub-meta">${esc(n.premName)} · ${(100*ocnTransitLoss(next,strict,net)).toFixed(2)}% · ${delta>=0?'+':''}${hubMo(delta)}</p>`;
      h+=opsBtn((armed?tr('ops.extra.confirm_change'):next?tr('ops.extra.go_premium'):tr('ops.extra.use_standard'))+(fee?' · '+fmt$(fee):''),'cnPremium',{...data,next,fee},'sm',freeze||fee>S.cash);
    }
  }
  if(offer){
    h+=`<p class="hub-meta">${tr('ops.extra.estimated_change')} ${hubMo(offer.delta)}${termsOn()&&!offer.prev?tr('ops.extra.12_months'):''}</p>`;
    h+=opsBtn((offer.prev?tr('ops.extra.upgrade'):tr('ops.extra.order'))+' '+PORT[v.tier].n+' · '+fmt$(offer.setup),'cnTransit',{...data,tier:v.tier,setup:offer.setup},'sm',offer.blocked||freeze||S.cash<offer.setup);
    if(offer.blocked)h+=`<p class="why">${tr('ops.extra.check_router_and_free_port_slots')}</p>`;
  }
  return `<section class="hub-card"><h3>${title}</h3>${h}</section>`;
}
function ocnAccessPanel(v,inline=false){
  const c=v.a;
  if(!popUp(c)||!cnOk())return `<section class="hub-card">${tr('ops.extra.open_a_live_site_here_to_order_local_acce')}</section>`;
  const lanes=ocnAccess(c,R),premium=OCN_PREM.filter(n=>sellsAt(NET[n],c));
  return ocnCampusPanel(c)+(inline?'':ocnPathPanel(v)+ocnTradePanel(v))+`<section class="hub-card">
    <div class="hub-row"><h3>${tr('ops.map.local_handoffs')}</h3><span class="hub-pill">${ocnLines(lanes)} / 4</span></div>
    <p class="hub-meta">${tr('ops.extra.for_backbone_and_cloud_contracts_each_han')}</p>
    ${opsSelect(tr('ops.extra.new_or_upgraded_port'),'cnTier',{},PORT.map((p,i)=>[i,p.n]),v.tier)}
    <p class="hub-meta">${tr('ops.extra.estimates_use_current_95th_percentiles_ex')}</p></section>
    <div class="hub-grid">${OCN_ACCESS.map(n=>ocnCarrier(v,n,lanes)).join('')}</div>
    <section class="hub-card"><h3>${tr('ops.extra.international_transit')}</h3>
      <p>${tr('ops.extra.premium_service_reduces_cross_border_loss')}</p>
      ${!premium.length?`<p class="hub-meta">${tr('ops.extra.no_international_backbone_products_here_e')}</p>`:''}
      <div class="hub-actions">${Object.keys(CN_IGW).filter(g=>cityOn(g)&&g!==c).map(g=>opsBtn(esc(cityName(g)),'cnOrigin',{v:g},'ghost sm')).join('')}</div>
    </section><div class="hub-grid">${premium.map(n=>ocnCarrier(v,n,lanes)).join('')}</div>`;
}
function ocnDates(v){
  const labels={home:tr('ops.extra.homes'),update:tr('ops.extra.downloads')};
  const events=opsChinaCalendar().map(e=>{
    const d=Math.max(S.day,e.from);
    const rows=Object.keys(e.profile).map(k=>[(labels[k]||ocnKind(k))+' · '+ocnEventPeak(v.a,k,d),opsChinaDemand(v.a,k,d)]).filter(([,v])=>v!==1);
    return `<section class="hub-card">
       <div class="hub-row"><h3>${e.name}</h3><span class="hub-pill">${e.from<=S.day?tr('ops.extra.live'):e.from-S.day+tr('ops.extra.days_away')}</span></div>
       <p class="hub-meta">${dateStr(e.from)} – ${dateStr(e.through)} · UTC+8</p>
       <div class="hub-actions">${e.focus.map(c=>opsBtn(esc(cityName(c)),'cnOrigin',{v:c},'ghost sm')).join('')}</div>
       ${rows.map(([k,val])=>hubKv(k,(val>=1?'+':'')+Math.round((val-1)*100)+'%')).join('')}</section>`;
  });
  return `<section class="hub-card"><h3>${esc(cityName(v.a))} · ${tr('ops.extra.demand_calendar')}</h3>
    <p>${tr('ops.extra.event_changes_before_weekend_effects_trav')}</p>
    <p class="hub-meta">${tr('ops.pro.prepare')}</p>
    ${hubGo('tide')}</section>${ocnRecord()}<div class="hub-grid">${events.join('')}</div>`;
}
function ocnTrackPanel(){
  const n=S.hub.cn.track,level=n?.level||0;
  const tasks=ocnStages(R).map(([label,done,target,days],i)=>{
    const lead=i<level?'✓':i+1;
    const progress=i<level?tr('ops.extra.done'):(Math.min(done,target)+' / '+target);
    return hubKv(lead+' · '+label,progress+' · '+(i===level&&n?n.held+'/':'')+days+tr('ops.extra.d'));
  }).join('');
  return `<section class="hub-banner"><small>${tr('ops.extra.career_challenge')} · ${level}/3</small>
    <h3>${ocnTrackTitle()}${level===3?' · '+tr('ops.extra.completed')+' '+dateStr(n.finish):''}</h3>
    ${tasks}
    <p class="hub-meta">${tr('ops.extra.complete_the_stages_in_order_missing_a_da')}</p>
    ${n?hubKv(tr('ops.extra.cost_reduction'),pct(ocnDiscount())):opsBtn(tr('ops.extra.start_challenge'),'cnTrack',{},'sm pink')}
    </section>`;
}
function ocnMilestones(){
  const n=S.hub.cn,sites=ocnSites().filter(c=>popUp(c)),active=n.deals.filter(x=>ocnSettle(x,R).quality>=.98);
  const target=(k,z,need)=>hubKv(k,(z>=need?'✓ ':'')+Math.min(z,need)+' / '+need);
  const cache=new Set(S.caches.filter(x=>sites.includes(x.city)&&R.useCache[x.id]>0).map(x=>x.city));
  const role=hyper()?target(tr('ops.extra.live_cloud_regions'),sites.filter(hsLive).length,3):
    broker()?target(tr('ops.extra.owned_fibre_projects'),active.filter(x=>ocnOwnShare(x,R)>=.98).length,3):
    charter()==='boutique'?target(tr('ops.extra.low_latency_contracts'),active.filter(x=>!x.west).length,3):
    target(tr('ops.extra.active_cache_cities'),cache.size,3);
  const gates=new Set(S.transit.filter(x=>sites.includes(x.city)&&isCnIgw(x.city)&&premOn(x)&&R.useT[x.id]>0).map(x=>x.city));
  const west=800;
  return ocnAwardPanel()+ocnTrackPanel()+`<div class="hub-grid"><section class="hub-card"><h3>${tr('ops.extra.network_reach')}</h3>
    ${target(tr('ops.extra.provincial_reach'),new Set(sites.map(ocnKey)).size,new Set(ocnSites().map(ocnKey)).size)}
    ${target(tr('ops.extra.triple_carrier_cities'),sites.filter(c=>ocnPathTriple(ocnAccess(c,R))).length,3)}
    ${role}
    ${target(tr('ops.extra.active_premium_gateways'),gates.size,2)}
    </section><section class="hub-card"><h3>${tr('ops.extra.regional_track_record')}</h3>
    ${target(tr('ops.extra.top_tier_markets'),Object.values(n.trust).filter(x=>x===3).length,3)}
    ${target(tr('ops.extra.best_98_streak_in_days'),n.best,30)}
    ${target(tr('ops.extra.spring_festival_sla_days'),n.gala,7)}
    ${ocnPoolOpen()?target(tr('ops.extra.remote_compute_peak_gbps'),n.west,west):''}
    <p class="hub-meta">${tr('ops.extra.every_active_regional_contract_must_reach')}</p></section></div>`;
}
function opsChinaPanel(){
  const n=S.hub.cn,v=ocnView(),sites=ocnSites();
  if(!sites.length)return `<section class="hub-card">${tr('ops.extra.no_mainland_markets_are_available_on_this')}</section>`;
  if(!sites.includes(v.a))v.a=sites[0];
  const m=['china','cnTrade','cnPath'].reduce((a,k)=>{
    const row=R.hubMoney?.[k];
    if(row){a.income+=row.income;a.cost+=row.cost;}
    return a;
  },{income:0,cost:0}),areas=new Set(sites.map(ocnKey)),live=new Set(sites.filter(c=>popUp(c)).map(ocnKey));
  const tabs=[['offer',tr('ops.extra.projects')],['access',tr('ops.extra.access')],['book',tr('ops.extra.contracts')],['dates',tr('ops.extra.calendar')],['goals',tr('ops.extra.challenge')+(n.track?' · '+n.track.level+'/3':'')]];
  const picker=sites.map(c=>{
    const name=cityName(c),market=ocnRegionName(OCN_AT.get(c));
    return [c,(S.pops[c]?'● ':'')+(name===market?name:market+' · '+name)+(cnPark(CITY[c])?tr('ops.extra.campus'):OCN_AI_METROS.has(c)?' · AI':'')];
  });
  return `<div class="hub-stats">${hubStat(tr('ops.extra.markets'),live.size+' / '+areas.size)}
    ${hubStat(tr('ops.extra.contracts_2'),n.deals.length)}
    ${hubStat(tr('ops.extra.monthly_margin'),fmt$(m.income-m.cost))}
    ${hubStat(tr('ops.extra.sla_streak'),n.run+tr('ops.extra.d'))}</div>
    ${ocnLicenseCard()}
    <section class="hub-card">
      ${isPhone()?'':`<div class="hub-actions">${tabs.map(([k,l])=>ocnNav(k,l,v.tab===k?'sm sun':'sm ghost')).join('')}</div>`}
      <div class="hub-actions">
        ${isPhone()?opsSelect(tr('ops.extra.regional_tools'),'cnPage',{},tabs,v.tab):''}
        ${['offer','access','dates'].includes(v.tab)?`
          ${opsSelect(tr('ops.extra.city_pop'),'cnOrigin',{},picker,v.a)}
          ${opsBtn(tr('ops.extra.locate'),'focus',{city:v.a},'sm ghost')}
          ${cnOk()&&!S.pops[v.a]?opsBtn(tr('ops.extra.build_pop')+' · '+fmt$(newPopCost(v.a)),'cnBuild',{city:v.a,cost:newPopCost(v.a)},'sm',S.cash<newPopCost(v.a)||!!chFrozen()):''}`:''}
      </div>
    </section>${v.tab==='offer'?ocnOffer(v):v.tab==='access'?ocnAccessPanel(v):v.tab==='dates'?ocnDates(v):v.tab==='book'?ocnBook(v):ocnMilestones()}`;
}
