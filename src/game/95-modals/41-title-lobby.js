// The lobby is available before a game exists. Only inspect a full save after the player selects it.
function titleLobby(){
  if(!fsCan())return;
  UI.tstep='lobby';slotIdx(true);
  openModal(`<div class="title-lobby">
    <div class="thead"><button class="tback" data-act="titleStep" data-args='{"s":"home"}' aria-label="${tr('common.back')}">‹</button>
      <h2>${tr('title.lobby')}</h2><div id="cloudTitleBar">${cloudTitleBarInner()}</div></div>
    ${fuInviteNote()}
    <p class="note">${tr('fedui.join_a_server_to_meet_other')}</p>
    <div id="lobbySite" class="lobby-site" role="status">${fsOnline()?tr('fedui.looking_for_servers'):tr('fedui.multiplayer_needs_a_connection')}</div>
    <button class="door lobby-create" data-act="titleOnlineNew">
      <i aria-hidden="true">＋</i><b>${tr('title.online_new')}</b><span>${tr('title.no_challenges')}</span>
    </button>
    <div id="lobbyNetworks"></div>
    <p class="note">${tr('title.solo_note')}</p>
  </div>`,'title-lobby-screen');
  $('modalCard').scrollTop=0;
  titleLobbyRefresh();
  // The home screen does not fetch multiplayer data. The lobby can show the site's current population.
  const site=$('lobbySite');
  if(fsOnline())fedSiteInfoLoad().then(info=>{
    if(!site.isConnected)return;
    if(!info){site.hidden=true;return;}
    site.innerHTML=`<b>${fuIcon()} ${esc(info.name)}</b><span>${tr('fedui.site_official_badge')} · ${tr('fedui.site_online_n',{n:info.online})}</span>`;
    site.hidden=false;
  });
}
function titleLobbyRefresh(){
  const el=$('lobbyNetworks');
  if(!el||el.getAttribute('aria-busy')==='true')return;
  const list=slotByAt(slotIdx()),ids=new Set(list.map(e=>e.id));
  const remote=CLOUD.user?CLOUD.slots.filter(x=>!ids.has(x.slotId)&&slotOkId(x.slotId)):[];
  const row=(e,cloud)=>{
    const id=cloud?e.slotId:e.id,st=cloudSlotState(id);
    const reason=e.broken?tr('slots.damaged_export_or_delete'):slotBusy(id)?tr('slots.open_in_another_window'):
      e.multi===false||e.mode==='sandbox'||e.mode==='scenario'?tr('title.solo_only'):'';
    const review=st==='conflict'||st==='cloud_newer';
    const hint=reason||(review?tr('title.network_details'):cloud?tr('cloud.download_play'):tr('title.server_next'));
    return `<button class="lobby-network" data-act="${review?'cloudDetailOpen':'titleNetwork'}" data-args='{"id":"${id}"}'${reason?' disabled':''}>
      <span><b>${esc(e.name||tr('common.unnamed_network'))}</b><small>${esc([e.asn?'AS'+e.asn:'',dateStr(e.day)].filter(Boolean).join(' · '))}</small></span>
      <span>${hint}${reason?'':' ›'}</span></button>`;
  };
  const html=list.length||remote.length?`<h3>${tr('title.network_picker')}</h3>${list.map(e=>row(e,false)).join('')}${remote.map(e=>row(e,true)).join('')}`:'';
  if(el._rows!==html){el._rows=html;el.innerHTML=html;}
}
// A new multiplayer game uses Couch Mode. Keep the ordinary setup choices separate if the player goes back.
function titleOnlineNew(){
  if(!fsCan()||!$('lobbyNetworks'))return;
  tDefaults();
  UI.onlineSetup={tlv:UI.tlv,tbase:UI.tbase,preset:UI.preset,mods:UI.mods,fs:UI.fs};
  tLvl('relaxed');UI.fs=null;fsUI().on=true;titleStep('co');
}
function titleServerReady(){
  return fsOnline()&&fsUsable()&&!!fsSel()&&!FdUrl(fsSel());
}
function titleServerLogin(){
  return fedIsSiteUrl(fsSel())&&CLOUD.configured&&!CLOUD.user;
}
function titleServerAction(){
  const b=$('titleServerNext');
  if(!b)return;
  b.disabled=!titleServerReady();
  b.textContent=titleServerLogin()?tr('fedui.site_login_and_join'):tr('title.ready_join');
}
// Only return to this picker. Signing in never creates a game or joins a server by itself.
function titleReturnToPicker(intent){
  if(intent?.act!=='titleServer'||UI.started||!UI.onlineSetup||intent.setup!==UI.onlineSetup)return false;
  CLOUD.view=null;titleStep('server');return true;
}
function titleServerHtml(){
  return `<div class="tstep lobby-picker">${tBack('co')}<h2>${tr('title.server_next')}</h2>
    <p class="note"><b>${esc(UI.nm||tr('common.unnamed_network'))}</b> · ${tSum()}</p>
    <div id="fsBox">${fsHtml()}</div>
    <div class="btns cta tgo">${btn(tr('title.ready_join'),'start',{},'pink big',true,'',' id="titleServerNext"')}</div>
  </div>`;
}
async function titleNetwork(id){
  const el=$('lobbyNetworks');
  if(!el||el.getAttribute('aria-busy')==='true'||!slotOkId(id))return;
  const reset=()=>{if(el.isConnected){el.removeAttribute('aria-busy');titleLobbyRefresh();}};
  el._rows=null;
  el.setAttribute('aria-busy','true');
  el.innerHTML=`<p class="note" role="status">${tr('title.net_check')}</p>`;
  if(!slotRaw(id)){
    if(!cloudSlotFind(id))return reset();
    const result=await cloudDownload(id,{openAfter:false});
    if(!result.ok||!el.isConnected)return reset();
  }
  // Keep the picker busy until the slot lock and any decompression have finished.
  slotOpen(id,false,()=>{
    if(fedEligible())ACT.fuOpen({v:'join'});
  },save=>{
    if(!el.isConnected)return false;
    if(fedEligible(save))return true;
    reset();toast(tr('title.solo_note'),'');return false;
  });
}
