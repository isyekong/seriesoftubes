/* ================= PLAY GUIDE, REGIONAL HANDBOOK & RETURNING-PLAYER TOUR ================= */
const GUIDE_TABS=['new','basics','china','ops','space','ui'];
function guideStageProgress(){
  if(!hubEligible(S))return '';
  const stages=[
    ['tide','Lv4',tr('guide.stage_1_short')],
    ['clients','Lv8',tr('guide.stage_2_short')],
    ['marine','Lv13',tr('guide.stage_3_short')],
    ['division','Lv19',tr('guide.stage_4_short')]
  ];
  return `<div class="guide-stages">${stages.map(([k,lv,name])=>{
    const on=opsOn()&&hubUnlocked(k),can=hubUnlocked(k);
    return `<span class="gstage${on?' on':can?' can':''}"><b>${lv}</b> ${esc(name)}</span>`;
  }).join('')}</div>`;
}
function guideDeskCard(){
  if(!S||pzOn()||S.scn)return '';
  const hs=hubHudSummary(),bgp=guideIsBgp(),hasCn=Object.keys(S.pops).some(cnCity);
  let tutDone=false;try{tutDone=!!localStorage.getItem('sot-tut')||!!localStorage.getItem('sot-tut-hs');}catch(e){}
  const showTour=!guideTourSeen()&&hubEligible(S)&&(S.day>0||tutDone);
  const tour=showTour?`<section class="guide-desk tour" id="guideTourCard">
    <div class="guide-desk-hd"><b>✨ ${tr('guide.desk_tour_title')}</b>
      <button class="x sm" data-act="guideTourHide" aria-label="${esc(tr('common.close'))}" title="${esc(tr('common.close'))}">×</button></div>
    <p>${bgp?tr('guide.desk_tour_bgp'):tr('guide.desk_tour_beg')}</p>
    <div class="btns">${btn('✨ '+tr('guide.new_tour_btn'),'guideOpen',{tab:'new'},'pink sm')}${hs.show?btn('📊 '+hubLabel(),'hubOpen',{},'sun sm'):''}</div>
  </section>`:'';
  const sub=!hs.show?tr('guide.desk_classic_sub'):opsOn()?(hs.badge?tr('guide.desk_ops_events',{n:hs.badge}):tr('guide.desk_ops_on')):(S.dynamic&&!hubUnlocked('tide')?tr('ops.unlock',{level:4,n:4}):tr('guide.desk_ops_off'));
  const showRestart=S.mode==='normal'&&S.tut==null&&!hsGuideOn()&&S.day<10&&Object.keys(S.pops).length<=2;
  return tour+`<section class="guide-desk" id="guideQuickCard">
    <div class="guide-desk-hd"><b>🧭 ${tr('guide.quick_title')}</b><span class="guide-badge">${bgp?'⚡ '+tr('guide.tier_bgp_short'):'🌱 '+tr('guide.tier_beginner_short')}</span></div>
    <p class="meta">${esc(sub)}</p>
    ${opsOn()?guideStageProgress():''}
    <div class="btns">
      ${hs.show?btn(`📊 ${hubLabel()}${hs.badge?` <span class="cnt red">${hs.badge}</span>`:''}`,'hubOpen',{},opsOn()?'sun sm':'pink sm'):''}
      ${btn('🧭 '+tr('guide.nav_title'),'guideOpen',{tab:opsOn()?'ops':'basics'},'ghost sm')}
      ${hasCn?btn('🇨🇳 '+tr('guide.cn_short_btn'),'guideOpen',{tab:'china'},'ghost sm'):''}
      ${showRestart?btn('🔄 '+tr('guide.restart_tut'),'tutRestart',{},'ghost sm'):''}
    </div>
  </section>`;
}
function guideHubInlineTip(page){
  const key='hub_'+page;
  if(guideTipSeen(key))return '';
  const bgp=guideIsBgp();
  const map={
    home:bgp?tr('guide.hub_tip_home_bgp'):tr('guide.hub_tip_home_beg'),
    tide:bgp?tr('guide.hub_tip_tide_bgp'):tr('guide.hub_tip_tide_beg'),
    market:bgp?tr('guide.hub_tip_market_bgp'):tr('guide.hub_tip_market_beg'),
    china:bgp?tr('guide.hub_tip_china_bgp'):tr('guide.hub_tip_china_beg'),
    capital:bgp?tr('guide.hub_tip_capital_bgp'):tr('guide.hub_tip_capital_beg')
  };
  const txt=map[page];if(!txt)return '';
  return `<div class="guide-inline" role="note"><span>💡 ${txt}</span><div class="hub-actions">${btn(tr('guide.more_detail'),'guideOpen',{tab:page==='china'?'china':'ops'},'ghost sm')}<button class="x sm" data-act="guideTipHide" data-args='${JSON.stringify({k:key})}' aria-label="${esc(tr('common.close'))}">×</button></div></div>`;
}
function guideCard(icon,title,body,actions=''){
  return `<section class="guide-card"><h3><span aria-hidden="true">${icon}</span> ${title}</h3><p>${body}</p>${actions?`<div class="btns">${actions}</div>`:''}</section>`;
}
function guideTabContent(tab,bgp){
  const inGame=!!(S&&UI.started&&!pzOn()&&!S.lost);
  const canHub=inGame&&hubEligible(S);
  const jump=(label,to,cls='ghost sm')=>canHub?btn(label,'guideJump',{to},cls):'';
  if(tab==='new'){
    return `<div class="guide-banner"><b>${bgp?tr('guide.new_lead_bgp_h'):tr('guide.new_lead_beg_h')}</b><p>${bgp?tr('guide.new_lead_bgp_p'):tr('guide.new_lead_beg_p')}</p>
      ${canHub?`<div class="btns">${btn('📊 '+hubLabel(),'guideJump',{to:'hub:home'},'pink sm')}${opsOn()&&hubUnlocked('tide')?btn('🌊 '+tr('ops.map.tide_map'),'guideJump',{to:'tide'},'sun sm'):''}${opsOn()?btn('🗺️ '+tr('ops.extra.atlas'),'guideJump',{to:'atlas'},'ghost sm'):''}${inGame&&pieOn()?btn('🥧 '+tr('pie.open_pie_control'),'guideJump',{to:'pie'},'ghost sm'):''}</div>`:''}</div>
    <div class="guide-grid">
      ${guideCard('📊',tr('guide.new_1_h'),bgp?tr('guide.new_1_bgp'):tr('guide.new_1_beg'),jump(hubLabel()+' →','hub:home','sun sm'))}
      ${guideCard('🌊',tr('guide.new_2_h'),bgp?tr('guide.new_2_bgp'):tr('guide.new_2_beg'),jump(tr('ops.extra.traffic_tides')+' →','hub:tide'))}
      ${guideCard('⚔️',tr('guide.new_3_h'),bgp?tr('guide.new_3_bgp'):tr('guide.new_3_beg'),jump(tr('ops.map.markets_clients')+' →','hub:market'))}
      ${guideCard('🇨🇳',tr('guide.new_4_h'),bgp?tr('guide.new_4_bgp'):tr('guide.new_4_beg'),jump(tr('ops.map.china_regions')+' →','hub:china'))}
      ${guideCard('💰',tr('guide.new_5_h'),bgp?tr('guide.new_5_bgp'):tr('guide.new_5_beg'),jump(tr('ops.map.divisions_m_a')+' →','hub:group'))}
      ${guideCard('🚢',tr('guide.new_6_h'),bgp?tr('guide.new_6_bgp'):tr('guide.new_6_beg'),jump(tr('ops.extra.engineering')+' →','hub:plant'))}
      ${guideCard('⚡',tr('ux.gnew_9_h'),bgp?tr('ux.gnew_9_bgp'):tr('ux.gnew_9_beg'))}
      ${guideCard('🗺️',tr('ux.gnew_10_h'),bgp?tr('ux.gnew_10_bgp'):tr('ux.gnew_10_beg'))}
      ${guideCard('💳',tr('ux.gnew_11_h'),bgp?tr('ux.gnew_11_bgp'):tr('ux.gnew_11_beg'),inGame?btn(tr('common.bank')+' →','guideJump',{to:'bank'},'ghost sm'):'')}
      ${guideCard('🪐',tr('ux.gnew_12_h'),bgp?tr('ux.gnew_12_bgp'):tr('ux.gnew_12_beg'),btn('🛰️ '+tr('ux.guide_tab_space')+' →','guideOpen',{tab:'space'},'ghost sm'))}
      ${guideCard('🌐',tr('guide.new_7_h'),bgp?tr('guide.new_7_bgp'):tr('guide.new_7_beg'),inGame&&fedEligible()?btn(tr('title.lobby')+' →','guideJump',{to:'lobby'},'ghost sm'):'')}
      ${guideCard('📽️',tr('guide.new_8_h'),bgp?tr('guide.new_8_bgp'):tr('guide.new_8_beg'),jump(tr('ops.extra.reports')+' →','hub:report'))}
    </div>`;
  }
  if(tab==='basics'){
    return `<div class="guide-banner"><b>${bgp?tr('guide.bas_lead_bgp_h'):tr('guide.bas_lead_beg_h')}</b><p>${bgp?tr('guide.bas_lead_bgp_p'):tr('guide.bas_lead_beg_p')}</p>
      <div class="btns">${btn('🎯 '+tr('entry.practice'),'entryPractice',{},'pink sm')}${inGame&&!S.scn&&S.mode==='normal'?btn('🔄 '+tr('guide.restart_tut'),'tutRestart',{},'sun sm'):''}${btn('📖 '+tr('common.how_to_play'),'help',{},'ghost sm')}</div></div>
    <div class="guide-grid">
      ${guideCard('🏠',tr('guide.bas_1_h'),bgp?tr('guide.bas_1_bgp'):tr('guide.bas_1_beg'))}
      ${guideCard('🔌',tr('guide.bas_2_h'),bgp?tr('guide.bas_2_bgp'):tr('guide.bas_2_beg'))}
      ${guideCard('🤝',tr('guide.bas_3_h'),bgp?tr('guide.bas_3_bgp'):tr('guide.bas_3_beg'))}
      ${guideCard('💡',tr('guide.bas_4_h'),bgp?tr('guide.bas_4_bgp'):tr('guide.bas_4_beg'))}
      ${guideCard('🛡️',tr('guide.bas_5_h'),bgp?tr('guide.bas_5_bgp'):tr('guide.bas_5_beg'))}
      ${guideCard('🏢',tr('guide.bas_6_h'),bgp?tr('guide.bas_6_bgp'):tr('guide.bas_6_beg'))}
      ${guideCard('📊',tr('ux.gbas_7_h'),bgp?tr('ux.gbas_7_bgp'):tr('ux.gbas_7_beg'))}
      ${guideCard('💳',tr('ux.gbas_8_h'),bgp?tr('ux.gbas_8_bgp'):tr('ux.gbas_8_beg'),inGame?btn(tr('common.bank')+' →','guideJump',{to:'bank'},'ghost sm'):'')}
    </div>`;
  }
  if(tab==='china'){
    return `<div class="guide-banner"><b>${bgp?tr('guide.cn_lead_bgp_h'):tr('guide.cn_lead_beg_h')}</b><p>${bgp?tr('guide.cn_lead_bgp_p'):tr('guide.cn_lead_beg_p')}</p>
      ${canHub?`<div class="btns">${btn('📊 '+tr('ops.map.china_regions'),'guideJump',{to:'hub:china'},'pink sm')}${inGame&&S.pops.cgo?btn('📍 '+cityName('cgo'),'guideJump',{to:'city:cgo'},'ghost sm'):''}</div>`:''}</div>
    <div class="guide-grid">
      ${guideCard('🚪',tr('guide.cn_1_h'),bgp?tr('guide.cn_1_bgp'):tr('guide.cn_1_beg'))}
      ${guideCard('🔀',tr('guide.cn_2_h'),bgp?tr('guide.cn_2_bgp'):tr('guide.cn_2_beg'))}
      ${guideCard('📶',tr('guide.cn_3_h'),bgp?tr('guide.cn_3_bgp'):tr('guide.cn_3_beg'))}
      ${guideCard('⚡',tr('guide.cn_4_h'),bgp?tr('guide.cn_4_bgp'):tr('guide.cn_4_beg'))}
      ${guideCard('🏛️',tr('guide.cn_5_h'),bgp?tr('guide.cn_5_bgp'):tr('guide.cn_5_beg'))}
      ${guideCard('🌏',tr('guide.cn_6_h'),bgp?tr('guide.cn_6_bgp'):tr('guide.cn_6_beg'))}
    </div>`;
  }
  if(tab==='ops'){
    return `<div class="guide-banner"><b>${bgp?tr('guide.ops_lead_bgp_h'):tr('guide.ops_lead_beg_h')}</b><p>${bgp?tr('guide.ops_lead_bgp_p'):tr('guide.ops_lead_beg_p')}</p>
      ${inGame?guideStageProgress():''}</div>
    <div class="guide-grid">
      ${guideCard('🕓',tr('guide.ops_1_h'),bgp?tr('guide.ops_1_bgp'):tr('guide.ops_1_beg'),jump(tr('ops.extra.traffic_tides')+' →','hub:tide'))}
      ${guideCard('📈',tr('guide.ops_2_h'),bgp?tr('guide.ops_2_bgp'):tr('guide.ops_2_beg'),jump(tr('ops.extra.bandwidth')+' →','hub:market'))}
      ${guideCard('🏆',tr('guide.ops_3_h'),bgp?tr('guide.ops_3_bgp'):tr('guide.ops_3_beg'),jump(tr('ops.map.key_accounts')+' →','hub:clients'))}
      ${guideCard('🧭',tr('guide.ops_4_h'),bgp?tr('guide.ops_4_bgp'):tr('guide.ops_4_beg'),jump(tr('ops.ma.title')+' →','hub:group'))}
      ${guideCard('🌊',tr('guide.ops_5_h'),bgp?tr('guide.ops_5_bgp'):tr('guide.ops_5_beg'),jump(tr('ops.extra.engineering')+' →','hub:plant'))}
      ${guideCard('👑',tr('guide.ops_6_h'),bgp?tr('guide.ops_6_bgp'):tr('guide.ops_6_beg'),jump(tr('ops.extra.overview')+' →','hub:home'))}
    </div>`;
  }
  if(tab==='space'){
    return `<div class="guide-banner"><b>${bgp?tr('ux.gsp_lead_bgp_h'):tr('ux.gsp_lead_beg_h')}</b><p>${bgp?tr('ux.gsp_lead_bgp_p'):tr('ux.gsp_lead_beg_p')}</p>
      ${inGame&&pieOn()?`<div class="btns">${btn('🥧 '+tr('pie.open_pie_control'),'guideJump',{to:'pie'},'pink sm')}</div>`:''}</div>
    <div class="guide-grid">
      ${guideCard('🚀',tr('ux.gsp_1_h'),bgp?tr('ux.gsp_1_bgp'):tr('ux.gsp_1_beg'))}
      ${guideCard('🌍',tr('ux.gsp_2_h'),bgp?tr('ux.gsp_2_bgp'):tr('ux.gsp_2_beg'))}
      ${guideCard('⚡',tr('ux.gsp_3_h'),bgp?tr('ux.gsp_3_bgp'):tr('ux.gsp_3_beg'))}
      ${guideCard('📡',tr('ux.gsp_4_h'),bgp?tr('ux.gsp_4_bgp'):tr('ux.gsp_4_beg'))}
      ${guideCard('🔴',tr('ux.gsp_5_h'),bgp?tr('ux.gsp_5_bgp'):tr('ux.gsp_5_beg'))}
      ${guideCard('🧬',tr('ux.gsp_6_h'),bgp?tr('ux.gsp_6_bgp'):tr('ux.gsp_6_beg'))}
    </div>`;
  }
  return `<div class="guide-banner"><b>${tr('guide.ui_lead_h')}</b><p>${bgp?tr('guide.ui_lead_bgp'):tr('guide.ui_lead_beg')}</p></div>
  <div class="guide-grid">
    ${guideCard('🔝',tr('guide.ui_1_h'),tr('guide.ui_1_p'),canHub?btn(hubLabel(),'guideJump',{to:'hub:home'},'sun sm'):'')}
    ${guideCard('📋',tr('guide.ui_2_h'),tr('guide.ui_2_p'),inGame?btn(tr('hud_and_panels.open_noc_dashboard'),'guideJump',{to:'dash'},'ghost sm'):'')}
    ${guideCard('📍',tr('guide.ui_3_h'),tr('guide.ui_3_p'))}
    ${guideCard('🗺️',tr('guide.ui_4_h'),tr('guide.ui_4_p'),inGame?btn(tr('lens.title'),'guideJump',{to:'lens'},'ghost sm'):'')}
    ${guideCard('🔍',tr('ux.gui_5_h'),bgp?tr('ux.gui_5_bgp'):tr('ux.gui_5_beg'))}
    ${guideCard('📱',tr('ux.gui_6_h'),bgp?tr('ux.gui_6_bgp'):tr('ux.gui_6_beg'))}
  </div>`;
}
function showGuide(tab){
  const cur=GUIDE_TABS.includes(tab)?tab:(UI.guideTab||'new');
  UI.guideTab=cur;
  if(cur==='new')guideTourMark(true);
  const bgp=guideIsBgp();
  const labels={
    new:'✨ '+tr('guide.tab_new'),
    basics:'🏗️ '+tr('guide.tab_basics'),
    china:'🇨🇳 '+tr('guide.tab_china'),
    ops:'🚀 '+tr('guide.tab_ops'),
    space:'🛰️ '+tr('ux.guide_tab_space'),
    ui:'🖥️ '+tr('guide.tab_ui')
  };
  openModal(`<div class="guide-head">
    <div><div class="eyebrow">${tr('guide.eyebrow')}</div><h2>${tr('guide.title')}</h2></div>
    <div class="guide-head-r">
      <div class="seg guide-seg" role="radiogroup" aria-label="${esc(tr('guide.tier_label'))}">
        ${segB('🌱 '+tr('guide.tier_beginner_short'),'guideTier',{v:'beginner'},!bgp)}
        ${segB('⚡ '+tr('guide.tier_bgp_short'),'guideTier',{v:'bgp'},bgp)}
      </div>
      <button class="x" data-act="guideClose" aria-label="${esc(tr('common.close'))}">×</button>
    </div>
  </div>
  <nav class="dtabs guide-tabs" aria-label="${esc(tr('guide.title'))}">
    ${GUIDE_TABS.map(k=>`<button class="${k===cur?'on':''}" data-act="guideOpen" data-args='${JSON.stringify({tab:k})}' aria-pressed="${k===cur}">${labels[k]}</button>`).join('')}
  </nav>
  <div class="guide-body">${guideTabContent(cur,bgp)}</div>
  <div class="btns" style="margin-top:14px">
    ${btn(UI.guideFrom==='hub'?hubLabel():UI.guideFrom==='help'?tr('common.how_to_play'):UI.started?tr('common.back_to_the_map'):tr('common.got_it'),'guideClose',{},'pink big')}
    ${UI.guideFrom==='help'?'':btn('📖 '+tr('common.how_to_play'),'help',{},'ghost')}
  </div>`,'guide-modal');
  $('modalCard').scrollTop=0;
  renderHUD();renderLeft();
}
Object.assign(ACT,{
  guideOpen:({tab}={})=>{
    if(!$('modal').hidden){
      if($('modal').classList.contains('hub'))UI.guideFrom='hub';
      else if($('helpGl'))UI.guideFrom='help';
      else if(!$('modal').classList.contains('guide-modal'))UI.guideFrom=null;
    }else UI.guideFrom=null;
    showGuide(tab);
  },
  guideClose:()=>{
    const from=UI.guideFrom;UI.guideFrom=null;
    if(from==='hub'&&S&&UI.started&&hubEligible(S)&&!S.lost){hubOpen({tab:UI.hubSection||'home'});return;}
    if(from==='help'){showHelp();return;}
    if(UI.started)closeModal();else showTitle();
  },
  guideJump:({to}={})=>{
    UI.guideFrom=null;
    if(!S||!UI.started||pzOn()||S.lost)return;
    if(String(to).startsWith('hub:')){
      const tab=to.slice(4);
      if(!opsOn()){hubOpen();return;}
      hubOpen({tab});return;
    }
    if(to==='tide'){if(opsOn()&&hubUnlocked('tide')){closeModal();ACT.hubDo({action:'tideMap',d:{}});}else toast(tr('ux.guide_jump_ops_lock'),'');return;}
    if(to==='atlas'){if(opsOn()){hubOpen({tab:'atlas'});}else toast(tr('ux.guide_jump_ops_lock'),'');return;}
    if(to==='pie'){if(pieOn()){closeModal();ACT.pieOpen();}else toast(tr('ux.guide_jump_pie_lock'),'');return;}
    if(to==='bank'){closeModal();ACT.bank();return;}
    if(to==='lobby'){if(fedEligible()){ACT.fuOpen({v:'home'});}else toast(tr('ux.guide_jump_mp_lock'),'');return;}
    if(to==='dash'){closeModal();ACT.dash();return;}
    if(to==='lens'){lensOpen();return;}
    if(String(to).startsWith('city:')){const c=to.slice(5);if(isCity(c)){closeModal();ACT.focusCity({city:c});}}
  },
  guideTier:({v}={})=>{
    if(!guideSetTier(v))return;
    sfx('click');
    if(UI.setOpen)refreshSettings();
    else if(!$('modal').hidden&&$('modal').classList.contains('guide-modal'))showGuide(UI.guideTab);
    else if(!$('modal').hidden&&$('helpGl')){const q=$('helpQ')?.value||'';showHelp();if(q){$('helpQ').value=q;helpFilter(q);}}
    else if(!$('modal').hidden&&$('modal').classList.contains('hub'))hubOpen({tab:UI.hubSection||'home'},true);
    else if(!$('modal').hidden&&$('guideChoiceBox')){$('guideChoiceBox').outerHTML=guideChoiceHtml();}
    if(S&&UI.started){renderCoach();renderLeft();renderPanel();}
  },
  guideTourHide:()=>{guideTourMark(true);renderHUD();renderLeft();},
  guideTipHide:({k}={})=>{if(typeof k==='string'&&k.length<24){guideTipMark(k,true);if(!$('modal').hidden&&$('modal').classList.contains('hub'))hubOpen({tab:UI.hubSection||'home'},true);}},
  tutRestart:()=>{
    if(!S||!UI.started||pzOn()||S.scn||S.lost)return;
    closeModal();
    if(hyper()&&S.hs){try{localStorage.removeItem(HS_GD_KEY);}catch(e){}S.hs.guide=0;renderCoach();return;}
    try{localStorage.removeItem('sot-tut');}catch(e){}
    S.tut=0;selectCity(S.home);UI.tab=broker()?'links':'cust';renderPanel();renderCoach();
    if(S.tut===null)toast(tr('guide.tut_all_done_note'),'goal',[{l:tr('entry.practice'),act:'entryPractice',args:{}}]);
  }
});
