// Enter from a map control, invitation or the save picker. This step never dials a server.
function fuEntryReturn(v){
  if(v==='setup'&&UI.onlineSetup&&UI.fu?.v==='bindings'){
    UI.fu=null;titleStep('server');return true;
  }
  if(v==='blocked'&&S&&UI.started&&!fedEligible()){
    titleBlocked({...slotMeta(S,null),id:UI.slot});return true;
  }
  if(v==='saves'&&!UI.started){titleLobby();return true;}
  return false;
}
// A refresh can overlap a login or a switch in a second tab. Only this account owns the result.
const FU_RANKED={};
const fuQuotaStore=url=>fedIsRankedUrl(url)?FU_RANKED:FU;
async function fuFetchQuota(url){
  const user=CLOUD.user,store=fuQuotaStore(url);if(!user)return;
  if(store.quotaJob?.user===user)return store.quotaJob.promise;
  const job=store.quotaJob={user};
  job.promise=cloudApi(fedSlotPath('my-networks',url)).catch(()=>null).then(r=>{
    if(CLOUD.user!==user||store.quotaJob!==job)return;
    store.owner=user;store.myNets=r?.ok&&r.data?.configured?r.data:null;
    store.accountError=!store.myNets;
  }).finally(()=>{if(store.quotaJob===job)store.quotaJob=null;});
  return job.promise;
}
// A list requested before the relay accepted a change cannot describe the new membership.
function fuQuotaChanged(url){
  const store=fuQuotaStore(url);
  store.quotaJob=store.owner=store.myNets=null;store.accountError=false;
  const user=CLOUD.user;if(!user)return;
  fuFetchQuota(url).then(()=>{
    if(user!==CLOUD.user)return;
    if(fuShown()&&['home','confirm','join','bindings'].includes(UI.fu?.v))fuRender();
    if($('titleServerNext'))titleServerAction();
  });
}
function fuBoundSlot(pubKey,url){
  if(!pubKey||!fuAccount(url)?.networks?.some(n=>n.pubKey===pubKey&&n.active))return null;
  return slotInventory().find(({id,local,remote})=>{
    const e=local||remote;
    return e.networkId===pubKey&&!!e.ranked===fedIsRankedUrl(url)&&e.multi&&!e.broken&&!slotBusy(id)&&(!local||cloudSlotOwner(id)!=='other');
  });
}
function fuAbortAttempt(j){
  if(!j||j.game!==S||j.slot!==UI.slot)return;
  FU.attempt=null;
  if(j.existing){
    // A cancelled retry must not remove an already joined server or pause live deals.
    const c=FED.live?.conns.get(j.url);
    if(c&&c.state!=='connected'&&j.cut)fedSitePause(c,j.cut);
    return;
  }
  fedLeave(j.url);
  if(j.fresh&&S.fed&&!S.fed.on&&!S.fed.deals.length&&!S.fed.out.length){S.fed=null;fedSaved();return;}
  if(j.pausedAt&&S.fed&&!S.fed.on){
    S.fed.pausedAt=j.pausedAt;S.fed.pausedUrl=j.pausedUrl;fedSaved();
  }
}
function fuPauseServer(url){
  const last=S.fed.servers.length===1;
  if(last){S.fed.pausedUrl=url;S.fed.pausedAt=fedNow();}
  fedLeave(url);return last;
}
function fuCancelLogin(intent){
  if(!intent||intent.game!==S||intent.slot!==UI.slot||!UI.started)return false;
  if(intent.act==='fuJoin'){fuAskJoin(intent.url);return true;}
  if(intent.act==='fuOpen'){ACT.fuOpen({v:'home'});return true;}
  return false;
}
function fuCloudBack(){
  const b=CLOUD.entryBack;CLOUD.entryBack=null;
  if(!b||b.game!==S||b.slot!==UI.slot)return false;
  if(b.title)titleLobby();else ACT.fuOpen({v:'saves'});
  $('modalCard').scrollTop=b.top;
  return true;
}
Object.assign(ACT,{
 fuEntry:({url}={})=>{
   if(url&&FdUrl(url))return;
   if(!S||!UI.started){
     if(url)UI.fedInvite=url;
     return titleLobby();
   }
   if(!fedEligible())return ACT.fuOpen({v:'blocked'});
   const invite=url||fuInv();
   if(S.fed?.on&&(!invite||S.fed.servers.includes(invite)))return ACT.fuOpen({v:'home'});
   if(!invite&&S.fed?.pausedAt)return ACT.fuOpen({v:'paused'});
   const selected=invite||(S.fed?.ranked?fedRankedUrl():fuRestored()[0]||FED_SITE.info?.url);
   if(selected)return fuAskJoin(selected);
   ACT.fuOpen({v:'join'});
   // The official directory may arrive after entry from the map. Never replace a player's choice.
   const sheet=UI.fu;
   if(fsOnline()&&CLOUD.configured)fedSiteInfoLoad().then(info=>{
     if(info&&fuShown()&&UI.fu===sheet&&sheet.v==='join'&&!document.activeElement?.closest('.fedui')&&!sheet.typed&&!$('fuUrl')?.value&&!$('fpInviteCode')?.value)
       fuAskJoin(info.url);
   });
 },
 fuUseSlot:({pubKey})=>{
   if(UI.fu?.v!=='bindings'||FU.busy)return;
   const row=fuBoundSlot(pubKey,UI.fu.bindingUrl);if(!row)return;
   titleSetupRestore();UI.fu=null;
   if(UI.started&&row.id===UI.slot)return ACT.fuEntry();
   ACT.fuOpen({v:'saves'});titleNetwork(row.id);
 },
 fuBlockedBack:()=>{
   const e=UI.fu?.entry;
   if(!e||e.id===UI.slot)return ACT.fuClose();
   if(!UI.started)showTitle();
   if(!slotRaw(e.id))return ACT.cloudDetailOpen({id:e.id});
   slotOpen(e.id,false);
 },
 fuPauseGo:()=>{
   const page=UI.fu;
   if(!fuShown()||page?.v!=='pause'||page.slot!==UI.slot||!S.fed?.servers.includes(page.url))return;
   const last=fuPauseServer(page.url);FU.msg=null;fuDot();
   ACT.fuOpen({v:last?'paused':'home'});
 },
 fuResume:()=>{
   const url=S?.fed?.pausedUrl;
   if(url&&!FdUrl(url))return fuAskJoin(url);
   ACT.fuOpen({v:'join'});
 },
 fuRetry:({url})=>{
   const c=FED.live?.conns.get(url);
   if(!c||!fedLive(c)||c.state==='connected')return;
   const st=FED.st[url];
   if(st?.cut)return ACT.fuJoin({url});
   if(!fsOnline())return toast(tr('fedui.multiplayer_needs_a_connection'),'bad');
   if(c.calm>fedNow())return toast(tr('mpentry.wait_retry'),'');
   if(c.state==='offline'||c.state==='waiting')fedDial(c);
 },
});

// Joining a selected network is the only step that may create a multiplayer identity.
// Cancel or change accounts while the asynchronous join is preparing and nothing is published.
async function fuConnect(url){
  if(FU.busy||!S||!UI.started||!fedEligible()||FdUrl(url))return;
  const ctx=cloudScope(),sheet=UI.fu;
  const j={url,game:S,slot:UI.slot,fresh:!S.fed,existing:!!S.fed?.servers.includes(url),cut:FED.st[url]?.cut,
    pausedAt:S.fed?.pausedAt,pausedUrl:S.fed?.pausedUrl};
  const valid=()=>j.game===S&&j.slot===UI.slot&&sheet===UI.fu&&sheet.v==='confirm'&&fuShown()&&
    (!fedIsSiteUrl(url)||cloudCurrent(ctx)&&!!CLOUD.user);
  const result=await fuDo(fedJoin(url,valid).then(code=>code?{error:code}:{ok:true}));
  if(j.game!==S||j.slot!==UI.slot)return;
  if(['rank_blocked','max_nets'].includes(result?.error)&&sheet===UI.fu&&fuShown()){
    if(result.error==='max_nets')fuQuotaChanged(url);
    return fuAskJoin(url,result.error);
  }
  if(result?.ok){
    FU.attempt=j;
    if(sheet===UI.fu&&fuShown()){sheet.v='home';fuRender();fuLoad();}
    fuCheckJoin();fuDot();
  }
  if(sheet===UI.fu&&fuShown())fuRender();
}
