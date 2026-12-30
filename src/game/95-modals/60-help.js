/* How to play: the controls, then a glossary of every term as an index of closed topics (two columns of headings; a tap
   opens one) with a search box on top that filters them as you type. One topic per line: [heading, text].
   A challenge rules things out, so with one on, the topics it touches say what is true in this game: a note naming the
   challenge, in place of the advice it makes impossible (#558). Without challenges, help is the same as ever. */
const HELP_CATS=()=>[
  ['all',tr('guide.cat_all')],
  ['core',tr('guide.cat_core')],
  ['routing',tr('guide.cat_routing')],
  ['optical',tr('guide.cat_optical')],
  ['region',tr('guide.cat_region')],
  ['ops',tr('guide.cat_ops')],
  ['challenge',tr('guide.cat_challenge')]
];
const HELP_G=()=>{const au=modeOn('autarky'),oc=modeOn('outcast'),pv=modeOn('perseverance'),ec=realEco(),bgp=guideIsBgp(),
  AU=t=>tr('help.challenge_note',{mode:tr('title.autarky_mode'),t}),OC=t=>tr('help.challenge_note',{mode:tr('title.outcast_mode'),t}),
  PV=t=>tr('help.challenge_note',{mode:tr('title.perseverance_mode'),t}),EC=t=>tr('help.challenge_note',{mode:tr('title.economics_mode'),t}),
  pair=(base,bgpExtra)=>bgp?base+' '+bgpExtra:base;
 return [
 [tr('common.eyeballs'),pair(tr('help.home_broadband_users_they_mostly'),tr('guide.help_eye_bgp')),'core'],
 ['AS / ASN',tr('terms.as'),'core'],
 ['QoE',pair(tr('terms.qoe'),tr('guide.help_qoe_bgp')),'core'],
 ...ec?[[tr('dashboard.access_network'),EC(tr('help.home_broadband_rides_an_access')),'core']]:[],
 ...ec?[[tr('reputation.reputation'),EC(tr('help.reputation')),'core']]:[],
 ['POP',tr('help.point_of_presence_your_router_in'),'core'],
 [(LANG==='en'?'': 'IP transit · ')+tr('common.ip_transit'),pair(tr('help.you_pay_a_bigger_network_per'),tr('guide.help_transit_bgp')),'routing'],
 ['Tier 1 / Tier 2',pair(tr('help.tier_1s_reach_the_whole_internet_cones'),tr('guide.help_t1_bgp')),'routing'],
 ['CDN',tr('help.content_networks_like_netchill_and'),'routing'],
 [tr('help.ix_internet_exchange'),oc?OC(tr('help.outcast_ix')):pair(tr('help.a_shared_switch_in_a_city'),tr('guide.help_ix_bgp')),'routing'],
 [tr('guide.help_ownix_h'),bgp?tr('guide.help_ownix_bgp'):tr('guide.help_ownix_beg'),'routing'],
 ['PNI',tr('help.private_network_interconnect_a_cable'),'routing'],
 [tr('help.pni_lead_times'),tr('help.a_cross_connect_with_a_small'),'routing'],
 [tr('common.supply_chain'),tr('help.routers_optics_and_new_builds_get'),'optical'],
 [tr('common.backhaul_latency'),tr('help.users_feel_the_round_trip_to'),'routing'],
 [tr('common.peering_policy'),tr('help.every_ix_port_brings_requests')+(oc?' '+OC(tr('help.outcast_peering_policy')):''),'routing'],
 [tr('common.embedded_cache'),tr('help.a_cdn_s_server_in_your'),'routing'],
 ['DE-CIX',oc?OC(tr('help.outcast_de_kicks')):tr('help.the_group_behind_several_big'),'routing'],
 [tr('common.remote_peering'),au||oc?[au?AU(tr('help.autarky_remote_peering')):'',oc?OC(tr('help.outcast_no_remote_peering')):''].filter(Boolean).join(' '):tr('help.reach_an_ix_over_a_fabric'),'routing'],
 [tr('help.how_other_networks_peer'),pair(tr('help.open_peers_with_anyone_selective'),tr('guide.help_peer_bgp')),'routing'],
 [tr('common.waves'),au?AU(tr('help.autarky_waves')):tr('help.your_fiber_links_are_leased_waves'),'optical'],
 [tr('common.95th_percentile'),tr('help.transit_bills_sample_your_usage'),'routing'],
 ...ec?[[tr('help.transit_contracts'),EC(tr('help.all_your_ports_with_one_carrier')),'routing']]:[],
 ...ec?[[tr('help.transit_and_content'),EC(tr('help.carriers_meet_content_at_hubs')),'routing']]:[],
 [tr('common.routers'),tr('help.each_pop_s_router_model_caps'),'core'],
 [tr('common.dark_fiber'),au?AU(tr('help.autarky_dark_fiber')):pair(tr('help.lease_an_iru_or_build_your'),tr('guide.help_df_bgp')),'optical'],
 [tr('common.subsea_cables'),au?AU(tr('help.autarky_subsea')):tr('help.subsea_waves_can_only_follow_cable'),'optical'],
 [tr('common.latency'),tr('help.every_link_has_latency_high'),'routing'],
 [tr('common.noc_dashboard'),tr('help.the_chart_button_or_open_noc_dashboard'),'challenge'],
 [tr('common.asia'),tr('help.a_weird_underserved_market_transit'),'region'],
 [tr('common.russia'),tr('help.moscow_needs_a_mandatory_government'),'region'],
 [tr('help.events_chains_and_wholesale'),tr('help.event_networks_a_final_a_festival'),'challenge'],
 [tr('common.bank'),tr('help.tap_your_cash_to_open_the'),'core'],
 [tr('common.lags'),tr('help.out_of_port_speed_bundle_up')+(oc?' '+OC(tr('help.outcast_lags')):''),'optical'],
 [tr('common.traffic_engineering'),pair(tr('help.tap_a_link_to_see_which'),tr('guide.help_te_bgp')),'routing'],
 [tr('common.china'),bgp?tr('guide.help_china_bgp'):tr('help.mainland_china_needs_a_license_and')+' '+tr('guide.help_china_beg'),'region'],
 [tr('guide.help_cn_igw_h'),bgp?tr('guide.help_cn_igw_bgp'):tr('guide.help_cn_igw_beg'),'region'],
 [tr('guide.help_cn_path_h'),bgp?tr('guide.help_cn_path_bgp'):tr('guide.help_cn_path_beg'),'region'],
 [tr('guide.help_cn_hub_h'),bgp?tr('guide.help_cn_hub_bgp'):tr('guide.help_cn_hub_beg'),'region'],
 [tr('guide.help_cn_l2_h'),bgp?tr('guide.help_cn_l2_bgp'):tr('guide.help_cn_l2_beg'),'region'],
 [tr('common.weird_requirements'),tr('help.some_customers_come_with_conditions'),'challenge'],
 [tr('common.customer_levels'),tr('help.as_your_peak_traffic_and_footprint'),'core'],
 [tr('help.l2vpn_ddos_protection'),tr('help.businesses_may_want_a_private'),'challenge'],
 [tr('common.ddos_attack'),tr('help.ddos_a_flood_comes_from'),'challenge'],
 [tr('common.scrubbing_centers'),tr('help.scrubbing_a_center_pulls_floods'),'challenge'],
 [tr('guide.help_warroom_h'),bgp?tr('guide.help_warroom_bgp'):tr('guide.help_warroom_beg'),'challenge'],
 [tr('common.nni_fabrics'),au?AU(tr('help.autarky_fabrics')):oc?tr('help.fabrics_sell_a_port_small_links')+' '+OC(tr('help.outcast_no_remote_peering')):tr('help.megapork_pocketfabric_and'),'routing'],
 [tr('common.conferences'),tr('help.nanog_ripe_denog_and_friends_come'),'core'],
 [tr('common.modes'),tr('help.one_game_levels_puzzles_sandbox'),'core'],
 [tr('guide.help_compact_h'),bgp?tr('guide.help_compact_bgp'):tr('guide.help_compact_beg'),'core'],
 [tr('hyper.hyperscaler'),tr('hyper_story.help',{p:pct(HS_EDGE),ct:HS_C9_CT,g:fmtG(HS_C9_BTW)}),'core'],
 [tr('common.traceroute'),pair(tr('help.tap_traceroute_on_any_of_your'),tr('guide.help_trace_bgp')),'routing'],
 [tr('common.badges'),tr('help.below_your_goals_sits_a_wall'),'core'],
 [tr('common.the_giants'),tr('help.at_customer_level_3_and_4'),'core'],
 ['RouteScript',tr('help.rules_for_your_auto_te_controller')+' '+tr('help.once_auto_te_is_installed_you'),'routing'],
 ['Auto-TE',tr('help.traffic_follows_the_shortest_path_by'),'routing'],
 [tr('common.metro_diversity'),tr('help.a_pop_is_one_building_until')+' '+tr('help.more_sites',{n:SITE_MAX,rt:RMAX,pni:PNI_LAG_MAX*2}),'core'],
 [tr('common.wave_markets'),au?AU(tr('help.autarky_wave_markets')):tr('help.what_a_wave_costs_depends_on'),'optical'],
 [tr('common.regional_quirks'),tr('help.in_the_gulf_saudi_pops_need'),'region'],
 [tr('common.boot_times'),tr('help.some_routers_take_forever_to_boot'),'core'],
 [tr('router_life.fleet'),tr('router_life.help_sup'),'core'],
 [tr('common.failures'),pv?tr('help.things_break_no_rushing')+' '+PV(tr('help.perseverance_failures')):tr('help.things_break_all_the_time_fiber'),'challenge'],
 [tr('guide.help_ops_h'),bgp?tr('guide.help_ops_bgp'):tr('guide.help_ops_beg'),'ops'],
 [tr('guide.help_tide_h'),bgp?tr('guide.help_tide_bgp'):tr('guide.help_tide_beg'),'ops'],
 [tr('guide.help_policy_h'),bgp?tr('guide.help_policy_bgp'):tr('guide.help_policy_beg'),'ops'],
 [tr('guide.help_market_h'),bgp?tr('guide.help_market_bgp'):tr('guide.help_market_beg'),'ops'],
 [tr('guide.help_major_h'),bgp?tr('guide.help_major_bgp'):tr('guide.help_major_beg'),'ops'],
 [tr('guide.help_ma_h'),bgp?tr('guide.help_ma_bgp'):tr('guide.help_ma_beg'),'ops'],
 [tr('guide.help_ocean_h'),bgp?tr('guide.help_ocean_bgp'):tr('guide.help_ocean_beg'),'ops'],
 [tr('guide.help_tech_h'),bgp?tr('guide.help_tech_bgp'):tr('guide.help_tech_beg'),'ops'],
 [tr('guide.help_div_h'),bgp?tr('guide.help_div_bgp'):tr('guide.help_div_beg'),'ops'],
 [tr('guide.help_world_h'),bgp?tr('guide.help_world_bgp'):tr('guide.help_world_beg'),'ops'],
 [tr('ux.help_cor_h'),bgp?tr('ux.help_cor_bgp'):tr('ux.help_cor_beg'),'ops'],
 [tr('ux.help_credit_h'),bgp?tr('ux.help_credit_bgp'):tr('ux.help_credit_beg'),'core'],
 [tr('ux.help_campus_h'),bgp?tr('ux.help_campus_bgp'):tr('ux.help_campus_beg'),'core'],
 [tr('ux.help_rem_ix_h'),bgp?tr('ux.help_rem_ix_bgp'):tr('ux.help_rem_ix_beg'),'routing'],
 [tr('ux.help_anycast_h'),bgp?tr('ux.help_anycast_bgp'):tr('ux.help_anycast_beg'),'challenge'],
 [tr('ux.help_space_h'),bgp?tr('ux.help_space_bgp'):tr('ux.help_space_beg'),'ops'],
 [tr('guide.help_mp_h'),bgp?tr('guide.help_mp_bgp'):tr('guide.help_mp_beg'),'challenge'],
];};
function showHelp(keepCat=false){
  if(!keepCat)UI.helpCat='all';
  const cat=UI.helpCat||'all',bgp=guideIsBgp(),inNormal=!!(UI.started&&S&&!pzOn()&&!S.scn&&!S.lost&&S.mode==='normal');
  openModal(`<div class="mhead"><div style="display:flex;align-items:center"><h2 class="helph">${tr('help.how_the_internet_works_here')}</h2><button class="x" data-act="helpClose" aria-label="${tr('common.close')}">×</button></div>
  <input class="t helpq" id="helpQ" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="🔍 ${esc(tr('help.search_transit_ix_lag'))}" aria-label="${esc(tr('help.search_transit_ix_lag'))}" aria-controls="helpGl"></div>
  <p class="tagline" style="margin:6px 0 6px">${tr('help.controls_drag_the_map_or_link')}</p>
  <div class="help-bar">
    <div class="seg guide-seg" role="radiogroup" aria-label="${esc(tr('guide.tier_label'))}">
      ${segB('🌱 '+tr('guide.tier_beginner_short'),'guideTier',{v:'beginner'},!bgp)}
      ${segB('⚡ '+tr('guide.tier_bgp_short'),'guideTier',{v:'bgp'},bgp)}
    </div>
    <div class="btns">
      ${btn('🧭 '+tr('guide.nav_title'),'guideOpen',{},'pink sm')}
      ${btn('✨ '+tr('guide.new_tour_btn'),'guideOpen',{tab:'new'},'sun sm')}
      ${btn(tr('entry.practice'),'entryPractice',{},'sm')}
      ${inNormal?btn('🔄 '+tr('guide.restart_tut'),'tutRestart',{},'ghost sm'):''}
    </div>
  </div>
  <div class="dtabs help-cats" role="tablist" aria-label="${esc(tr('guide.cat_all'))}">
    ${HELP_CATS().map(([k,l])=>`<button class="${cat===k?'on':''}" role="tab" aria-selected="${cat===k}" data-act="helpCat" data-args='${JSON.stringify({c:k})}'>${esc(l)}</button>`).join('')}
  </div>
  <div class="gl" id="helpGl">${HELP_G().map(([h,t,c])=>`<details class="gt" data-cat="${c||'core'}"${cat!=='all'&&c!==cat?' hidden':''}><summary>${h}</summary><p>${t}</p></details>`).join('')}</div><p class="meta" id="helpNone" role="status" hidden></p>
<h3 style="margin:16px 0 0">${tr('help.want_to_know_how_it_really')}</h3><div class="menu-plugs three">${[['🌍',HTIW,tr('modal_and_names.how_the_internet_works'),tr('modal_and_names.the_real_thing_follow_a_packet')],['🔗',UPSTREAM_REPO,tr('title.upstream_repo'),tr('title.upstream_repo_d')],['🐛',ISSUES,tr('modal_and_names.found_a_bug_or_have_an'),tr('modal_and_names.tell_us_on_github_a_short')]].map(([i,u,l,t])=>`<a class="mplug" href="${u}" target="_blank" rel="noopener" title="${esc(t)}"><i aria-hidden="true">${i}</i><span>${l} →</span></a>`).join('')}</div><div class="btns" style="margin-top:14px">${btn(UI.started?tr('common.back_to_the_map'):tr('common.got_it'),'helpClose',{},'big')}${latestPlayerVersion()?btn(tr('common.what_s_new_in_v',{v:esc(latestPlayerVersion())}),'whatsNewShow',{},'ghost'):''}${UI.started&&S&&!S.lost?btn(tr('common.start_a_new_network'),'newgame',{},'ghost sm'):''}</div><div class="btns" style="margin-top:6px">${UI.started&&S&&!S.lost?btn(tr('common.export_save'),'exportSave',{},'ghost sm'):''}${btn(tr('common.import_a_save'),'importPick',{},'ghost sm')}${btn(tr('transfer.from_another_device'),'xferRecv',{},'ghost sm')}${btn(tr('common.settings'),'settings',{},'ghost sm')}${fuCan()?btn(tr('mphelp.how_multiplayer_works'),'helpMp',{from:'help'},'ghost sm'):''}${btn(tr('fedui.privacy'),'privacy',{from:'help'},'ghost sm')}${isPhone()?'':btn(tr('keys.keyboard_shortcuts'),'keys',{},'ghost sm')}</div>`);
}
// The search box: hide the topics that match neither in the heading nor in the text; a short list of hits opens itself.
function helpFilter(q){const G=$('helpGl');if(!G)return;q=fold(q);let n=0;const hit=[],cat=UI.helpCat||'all';
  for(const d of G.children){const catOk=cat==='all'||d.dataset.cat===cat;const ok=catOk&&(!q||fold(d.textContent+' '+({'AS / ASN':'autonomous system',QoE:'quality of experience',PNI:'private network interconnect',[tr('help.ix_internet_exchange')]:'IX internet exchange'}[d.firstElementChild?.textContent]||'')).includes(q));d.hidden=!ok;if(ok){n++;hit.push(d);}}
  for(const d of hit){if(q&&n<=3){if(!d.open){d.open=true;d.dataset.auto='1';}}else if(d.dataset.auto){d.open=false;delete d.dataset.auto;}}
  const N=$('helpNone');if(N){N.hidden=!!n;N.textContent=n?'':tr('help.no_topic_matches_q',{q:$('helpQ').value.trim()});}}
document.addEventListener('input',e=>{if(e.target.id==='helpQ')helpFilter(e.target.value);});
Object.assign(ACT,{
  helpCat:({c}={})=>{
    if(!HELP_CATS().some(([k])=>k===c))return;
    UI.helpCat=c;const q=$('helpQ')?.value||'';
    showHelp(true);
    if(q&&$('helpQ')){$('helpQ').value=q;helpFilter(q);}
  }
});
function showWin(){openModal(`<h1 style="font-family:var(--display);font-size:44px;margin:0">${tr('help.you_re_a_tier_1')}</h1><p class="tagline">${tr('help.name_as_asn_is_transit_free',{name:esc(S.name),asn:S.asn,days:S.day,n:S.stats.incidents})}</p><div class="btns">${btn(tr('common.keep_building'),'keepPlaying',{},'pink big')}${btn(tr('career.score'),'careerScore')}${btn(tr('help.share_my_network'),'share',{},'ghost')}</div>
  <p class="meta" style="margin:12px 0 0">${tr('help.you_built_a_cartoon_internet_now')}</p>${plugHtml(true)}`);sfx('coin');}
// The bad news of the last day, from the NOC log, so a bankruptcy is never a mystery (a balloon, a fine, lost data).
const loseWhy=()=>(S.log||[]).filter(e=>e.k==='bad'&&e.d===S.day).slice(0,4).reverse();
function showLose(){const why=loseWhy();openModal(`<h1 style="font-family:var(--display);font-size:40px;margin:0">${tr('common.bankrupt')}</h1><p class="tagline">${tr('help.the_bank_repossessed_your_routers',{name:esc(S.name),days:S.day,peak:fmtG(S.stats.peak)})}</p>${why.length?`<p class="meta"><b>${tr('help.what_happened_today')}</b></p><ul class="meta">${why.map(e=>`<li>${esc(e.t)}</li>`).join('')}</ul>`:''}${entryReview()}`);if(UI.slot){const id=UI.slot;slotDrop(id);slotFree(id);}}

function entryReview(){
  const retry=entryReplay(),h=(S.hist||[]).filter(x=>Number.isFinite(x?.rev)&&Number.isFinite(x?.cost)&&Number.isInteger(x?.d)&&x.d>=0&&x.d<=S.day);
  const last=h[h.length-1]||{d:S.day,rev:R.revMo||0,cost:R.costMo||0},prev=h[Math.max(0,h.length-31)];
  const row=(label,k)=>`<div>${label} · ${prev&&prev!==last?fmt$(prev[k])+' → ':''}${fmt$(last[k])}</div>`;
  const labels={bb:tr('common.home_broadband'),pop:tr('common.new_pop'),link:tr('common.links'),transit:tr('common.transit')};
  const purchases=(S.recentSpend||[]).map(p=>{
    const where=[p.a,p.b].filter(isCity).map(c=>cityName(c)).join(' → ');
    return `<li>${esc([dateStr(p.d),labels[p.kind],where,'−'+fmt$(p.c)].filter(Boolean).join(' · '))}</li>`;
  }).join('');
  const rules=S.scn?scnName():[tr(CHARTERS[charter()].n),ruleTag()||PRESETS[rulePreset()].n].join(' · ');
  return `<div class="entry-confirmed">
    <b>${tr('common.monthly')} · ${prev&&prev!==last?dateStr(prev.d)+' → ':''}${dateStr(last.d)}</b>
    ${row(tr('common.revenue'),'rev')}${row(tr('common.costs'),'cost')}
    ${purchases?`<h3>${tr('entry.spend',{cost:fmt$(ENTRY_PURCHASE)})}</h3><ul>${purchases}</ul>`:''}
    <p>${last.rev<last.cost?tr('entry.trim'):tr('entry.reserve')}</p></div>
    <p class="note">${esc(rules)}${retry?' · '+esc(cityName(S.home))+'<br>'+tr('entry.restart'):''}</p>
    <div class="btns">${retry?btn(tr('entry.retry',{seed:retry.seed}),'entryRetry',{},'pink big'):''}
      ${btn(tr('common.start_a_new_network'),'newgame',{},retry?'ghost':'pink big')}</div>`;
}
