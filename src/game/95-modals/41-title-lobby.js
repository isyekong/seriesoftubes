// The title and the in-game picker share the same inventory. No save is unpacked until selected.
function titleLobby(){
  if(!fsCan())return;
  UI.fu=null;UI.tstep='lobby';slotIdx(true);
  openModal(`<div class="title-lobby">
    <div class="thead"><button class="tback" data-act="titleStep" data-args='{"s":"home"}' aria-label="${tr('common.back')}">‹</button>
      <h2>${tr('title.lobby')}</h2><div id="cloudTitleBar">${cloudTitleBarInner()}</div></div>
    ${fuInviteNote()}
    <div id="lobbySite" class="lobby-site" role="status"></div>
    <div class="title-roster">${worldRosterButton()}</div>
    <h3>${tr('title.network_picker')}</h3><p class="note">${tr('mpentry.per_save')}</p>
    <div id="lobbyNetworks"></div>
    <button class="door lobby-create" data-act="titleOnlineNew">
      <i aria-hidden="true">＋</i><b>${tr('title.online_new')}</b><span>${tr('title.no_challenges')}</span>
    </button>
    <div id="titleRanked"></div>
    ${fpInviteInput()}
  </div>`,'title-lobby-screen');
  $('modalCard').scrollTop=0;
  titleLobbyRefresh();titleLobbySite();
}
async function titleLobbySite(retry=false){
  const site=$('lobbySite');
  if(!site)return;
  const fallback=()=>site.innerHTML=`<span>${fsOnline()?tr('fedui.couldn_t_reach_the_server_list'):tr('fedui.multiplayer_needs_a_connection')}</span>${btn(tr('common.try_again'),'titleRetryServers',{},'ghost sm')}`;
  if(!fsOnline())return fallback();
  const req=site.req={};site.innerHTML=tr('fedui.looking_for_servers');
  const info=await fedSiteInfoLoad(retry).catch(()=>null);
  if(!site.isConnected||site.req!==req)return;
  if(!info)return fallback();
  site.innerHTML=`<b>${fuIcon()} ${esc(info.name)}</b><span>${info.ranked?tr('mpentry.casual'):tr('fedui.site_official_badge')} · ${tr('fedui.site_online_n',{n:info.online})}</span>`;
  $('titleRanked').innerHTML=info.ranked?`<button class="door lobby-create" data-act="titleRanked">
    <i aria-hidden="true">🏆</i><b>${tr('mpentry.rank_start')} · ${tr('fedui.site_online_n',{n:info.ranked.online})}</b>
    <span>${tr('mpentry.rank_rules')}</span></button>`:'';
}
const titleSolo=e=>e.multi===false||e.mode==='sandbox'||e.mode==='scenario';
function titleEntrySummary(e){
  return [e.ranked?tr('mpentry.ranked'):'',e.home&&own(CITY,e.home)?esc(cityName(e.home)):'',e.asn?'AS'+Number(e.asn):'',dateStr(e.day),e.popCount?tr('mpentry.pops',{n:e.popCount}):''].filter(Boolean).join(' · ');
}
function titleLobbyRows(){
  const list=slotInventory();
  const row=({id,local,remote})=>{
    const e=local||remote,st=cloudSlotState(id);
    const reason=e.broken?tr('slots.damaged_export_or_delete'):slotBusy(id)?tr('slots.open_in_another_window'):'';
    const review=st==='conflict'||st==='cloud_newer',solo=titleSolo(e);
    const hint=reason||(review?tr('title.network_details'):solo?tr('title.solo_only'):
      e.multi===undefined?tr('mpentry.check'):e.play==='joined'?tr('mpentry.resume'):e.play==='paused'?tr('mpentry.paused'):tr('mpentry.ready'));
    return `<button class="lobby-network${solo?' lobby-solo':''}" data-act="${review?'cloudDetailOpen':'titleNetwork'}" data-args='{"id":"${id}"}'${reason?' disabled':''}>
      <span><b>${esc(e.name||tr('common.unnamed_network'))}</b><small>${!local?tr('mpentry.cloud')+' · ':''}${titleEntrySummary(e)}</small>
      ${!reason&&solo&&!review?`<small>${tr('mpentry.options')}</small>`:''}</span>
      <span>${hint}${reason?'':' ›'}</span></button>`;
  };
  return list.map(row).join('');
}
function titleLobbyRefresh(){
  const el=$('lobbyNetworks');
  if(!el||el.getAttribute('aria-busy')==='true')return;
  const html=titleLobbyRows();
  if(el._rows!==html){el._rows=html;el.innerHTML=html;}
}
// Keep setup temporary, including when it overlays a running solo game. Only beginGame commits a switch.
function titleOnlineNew(copy,ranked=false){
  if(!fsCan()||(!copy&&!$('lobbyNetworks')))return;
  const prev={};for(const k of ['tlv','tbase','preset','mods','fs','tco','startCity','nm','asnTxt','asnSug','mode','tstep'])prev[k]=UI[k];
  UI.onlineSetup={prev,copy,game:S,slot:UI.slot,ranked,backUrl:UI.fu?.v==='confirm'?UI.fu.url:null};
  UI.tco=null;tDefaults();tLvl('normal');UI.mode='normal';
  UI.nm=copy?.name||randomNetworkName();UI.asnTxt='';UI.asnSug=asnSuggest();
  if(ranked)UI.tco='global';else if(copy&&own(CHARTERS,copy.charter))UI.tco=copy.charter;
  if(copy&&homeOk(copy.home))UI.startCity=copy.home;
  if(!homeOk(UI.startCity))UI.startCity='fra';
  UI.fs=null;fsUI().on=true;
  if(ranked)UI.fs.url=fedRankedUrl();
  titleStep('co');
}
function titleSetupRestore(){
  const setup=UI.onlineSetup;if(!setup)return;
  Object.assign(UI,setup.prev);UI.onlineSetup=null;
}
function titleJoinBack(){
  const setup=UI.onlineSetup;titleSetupRestore();
  if(setup?.backUrl&&setup.game===S&&setup.slot===UI.slot)return fuAskJoin(setup.backUrl);
  if(setup?.copy&&setup.game===S&&setup.slot===UI.slot)return titleBlocked(setup.copy);
  if(UI.started)return ACT.fuOpen({v:'saves'});
  titleLobby();
}
function titleRankBlocked(){
  return fedIsRankedUrl(fsSel())&&(UI.tco!=='global'||UI.preset!=='oncall'||UI.mods.length>0);
}
function titleServerReady(){
  return fsOnline()&&fsUsable()&&!!fsSel()&&!FdUrl(fsSel());
}
function titleServerLogin(){
  return fedIsSiteUrl(fsSel())&&CLOUD.configured&&!CLOUD.user;
}
function titleServerAction(){
  const b=$('titleServerNext');
  if(!b){
    const start=UI.tstep==='lvl'&&$('modalCard').querySelector('.tgo [data-act=start]');
    if(start)start.textContent=$('fsTog')?.getAttribute('aria-checked')==='true'&&fsSel()?tr('title.ready_join'):tr('common.start_building');
    return;
  }
  const url=fsSel(),site=fedIsSiteUrl(url),ranked=fedIsRankedUrl(url),ready=titleServerReady();
  const picked=$('fsPicked');if(picked)picked.innerHTML=fsPicked();
  const hint=$('titleInvite');if(hint)hint.innerHTML=fpInviteHint(fsSel());
  const quota=$('titleQuota');
  if(quota){
    const store=fuQuotaStore(url);
    quota.innerHTML=(ranked?`<p class="entry-hint">${tr('mpentry.rank_rules')}</p>`:'')+(site?fuQuota('setup',url):'');
    if(site&&CLOUD.user&&CLOUD.user!==store.owner)fuFetchQuota(url).then(()=>{
      if(b.isConnected&&fsSel()===url&&CLOUD.user===store.owner)titleServerAction();
    });
  }
  const full=site&&fuSlotsFull(true,url),blocked=titleRankBlocked();
  b.disabled=!ready||blocked||site&&!!CLOUD.user&&!fuAccount(url);
  b.textContent=titleServerLogin()?tr('mpentry.login'):full?tr('fedui.site_manage'):tr('title.ready_join');
  const status=$('titleServerStatus');
  if(status)status.innerHTML=blocked?`${tr('mpentry.rank_setup')} ${btn(tr('mpentry.rank_start'),'titleRanked',{},'ghost sm')}`:
    full?fuFullText(url):UI.fs?.typed.trim()&&FdUrl(url)?tr('fedui.that_is_not_a_server_address'):'';
}
// Authentication only returns to the picker, never starts or joins a network.
function titleReturnToPicker(intent){
  if(intent?.act==='world'&&intent.game===S&&intent.slot===UI.slot&&WORLD.view){
    CLOUD.view=null;WORLD.view.data=null;worldLoad();return true;
  }
  const setup=UI.onlineSetup;
  if(intent?.act!=='titleServer'||!setup||intent.setup!==setup||setup.game!==S||setup.slot!==UI.slot)return false;
  CLOUD.view=null;titleStep('server');return true;
}
function titleServerHtml(){
  return `<div class="tstep lobby-picker">${tBack(UI.onlineSetup?.fromLevel?'lvl':'co')}<h2>${tr('mpentry.review_new')}</h2>
    <div class="entry-ticket"><b>${esc(UI.nm||tr('common.unnamed_network'))}</b><p>${tSum()} · ${UI.onlineSetup?.fromLevel?entryModeLabel():tr('title.no_challenges')}</p><p>${tr('mpentry.new_save')}</p></div>
    <div id="fsBox">${fsHtml()}</div>
    <div id="titleQuota"></div><div id="titleServerStatus" role="status" class="why"></div>
    <div id="titleInvite">${fpInviteHint(fsSel())}</div>${fuVisibility()}
    <div class="btns cta tgo">${btn(tr('title.ready_join'),'start',{},'pink big',true,'',' id="titleServerNext"')}</div>
    <div class="btns">${btn(tr('mpentry.start_solo'),'titleSoloStart',{},'ghost')}</div>
  </div>`;
}
function titleBlocked(meta){
  UI.fu={v:'blocked',entry:meta,slot:UI.slot};FU.msg=null;fuRender();
}
async function titleNetwork(id){
  const el=$('lobbyNetworks');
  if(!el||$('modal').hidden||el.getAttribute('aria-busy')==='true'||!slotOkId(id))return;
  // Closing the map's picker hides its dialog but can leave the element mounted.
  // Only the game and picker that requested a download may finish the switch.
  const ctx=cloudScope(),game=S,from=UI.slot;
  const valid=()=>el.isConnected&&!$('modal').hidden&&game===S&&from===UI.slot&&cloudCurrent(ctx);
  if(id===UI.slot&&UI.started)return ACT.fuEntry();
  const row=slotInventory().find(r=>r.id===id);
  if(!row)return titleLobbyRefresh();
  if(['conflict','cloud_newer'].includes(cloudSlotState(id)))return ACT.cloudDetailOpen({id});
  const reset=()=>{if(el.isConnected){el.removeAttribute('aria-busy');titleLobbyRefresh();}};
  const blocked=meta=>{reset();titleBlocked({...meta,id});};
  const e=row.local||row.remote;
  if(titleSolo(e)&&e.home)return blocked(e);
  el._rows=null;el.setAttribute('aria-busy','true');
  el.innerHTML=`<p class="note" role="status">${tr('title.net_check')}</p>`;
  if(!row.local){
    const result=await cloudDownload(id,{openAfter:false,multiplayer:true,valid});
    if(!valid())return reset();
    if(result.error==='solo'){
      Object.assign(row.remote,slotEntryFields(result.meta));return blocked(result.meta);
    }
    if(!result.ok)return reset();
  }else if(UI.started&&e.multi!==true){
    const local=await cloudReadLocalJson(id).catch(()=>null);
    if(!valid())return reset();
    if(local&&!local.meta.multi)return blocked(local.meta);
  }
  if(!valid())return reset();
  const open=picker=>slotOpen(id,false,()=>ACT.fuEntry(),save=>{
    if(!picker?.isConnected||$('modal').hidden||!cloudCurrent(ctx)){reset();return false;}
    if(fedEligible(save))return true;
    const meta=slotMeta(save,null),list=slotIdx(),entry=list.find(x=>x.id===id);
    if(entry){Object.assign(entry,slotEntryFields(meta));slotIdxPut(list);}
    blocked(meta);return false;
  });
  if(!UI.started)return open(el);
  slotBeforeSwitch(old=>{
    // Saving may replace the picker with a progress or retry dialog.
    if(!cloudCurrent(ctx)){ACT.fuOpen({v:'saves'});return;}
    slotRelease(old);gameClear();showTitle();open($('titleResume'));
  });
}
