// Multiplayer sheets (95-modals/47-49-fed-*.js): opening them, joining and leaving, the boards' filters, operators.
// The core's own actions (93-fed.js) stay what the agent and tests call; these are the buttons around them.
// Runs one async step with the sheet's buttons disabled, then shows its result in the sheet.
async function fuDo(p,okHtml){const game=S,slot=UI.slot,page=UI.fu,view=page?.v;FU.busy=true;FU.msg=null;fuRender();let r;try{r=await p;}catch(e){r={error:'internal'};}FU.busy=false;
  if(game!==S||slot!==UI.slot)return null;
  if(page!==UI.fu||view!==page?.v){if(fuShown())fuRender();return r;}
  if(r&&r.error)FU.msg={bad:true,html:fuErrText(r.error)};else if(okHtml)FU.msg={html:okHtml};return r;}
// Login returns to a confirmation screen. Only the original game and save slot may accept it.
function fuLogin(url){
  UI.fu=null;FU.msg=null;
  ACT.cloudOpen({afterAuth:{act:url?'fuJoin':'fuOpen',url,game:S,slot:UI.slot}});
}
function fuAskJoin(url,cut){
  if(!S||!UI.started||!fedEligible()||FdUrl(url))return;
  UI.fu={v:'confirm',url,slot:UI.slot,account:CLOUD.user?.id,cut};FU.msg=null;fuRender();fuLoad();
}
async function fuStartJoin(url){
  const game=S,slot=UI.slot,sheet=UI.fu;
  if(!CLOUD.ready)await cloudBoot();
  if(game!==S||slot!==UI.slot||!UI.started||!fedEligible()||UI.fu!==sheet)return;
  if(!CLOUD.user)fuLogin(url);else fuAskJoin(url);
}
// Remember only URLs for the picker. Reading a save or a recent server never initiates a connection.
function fuUrls(key,list){
  try{
    const v=list===undefined?JSON.parse(lsGet(key)||'[]'):list;
    const urls=Array.isArray(v)?[...new Set(v.filter(u=>typeof u==='string'&&!FdUrl(u)))].slice(0,FED_MAX_SERVERS):[];
    if(list!==undefined){if(urls.length)localStorage.setItem(key,JSON.stringify(urls));else lsDel(key);}
    return urls;
  }catch(e){return [];}
}
const fuRestored=()=>slotOkId(UI.slot)?fuUrls('sot-fed-restore:'+UI.slot):[];
function fuRememberRestore(slot,urls){if(slotOkId(slot))fuUrls('sot-fed-restore:'+slot,urls);}
function fuOfferRestore(){
  if(fedEligible()&&!S.fed?.on&&fuRestored().length)
    toast(tr('fedui.restore_note'),'',[{l:tr('title.lobby'),act:'fuOpen',args:{v:'join'}}]);
}
function fuCheckJoin(){
  const j=FU.attempt;if(!j)return;
  if(j.game!==S||j.slot!==UI.slot){FU.attempt=null;return;}
  const st=FED.st[j.url];if(!st)return;
  const active=fuShown()&&UI.fu?.v==='home';
  if(st.state==='connected'){
    FU.attempt=null;
    if(UI.fedInvite===j.url)UI.fedInvite=null;
    fuRememberRestore(j.slot,fuRestored().filter(u=>u!==j.url));
    track('fed_join');
    if(fedIsSiteUrl(j.url))fuQuotaChanged(j.url);
    if(active){
      FU.msg={joinedUrl:j.url,html:tr('fedui.joined_server',{server:esc(fuSrvOf(j.url)?.name||j.url)})};
      fuLoad();
    }
  }else if(st.cut==='max_nets'||st.cut==='key_taken'){
    fuAbortAttempt(j);
    if(active)fuAskJoin(j.url,st.cut);
  }
}
Object.assign(ACT,{
 fuOpen:({v='home',id,key,back,ranked}={})=>{
   if(fuEntryReturn(v))return;
   if(v==='home'&&WORLD.sampledAt&&Date.now()-WORLD.sampledAt>5000)worldPulse();
   if(v==='confirm'&&UI.fu?.v==='bindings'&&UI.fu.slot===UI.slot)return fuAskJoin(UI.fu.url);
   if(!['pause','paused','blocked','saves','invite','contracts','home','join','bindings','move','quit','opkey','boards','filters','glass','server','net','report'].includes(v))return;
   const was=UI.fu&&UI.fu.v;if(!UI.fu)UI.fu={};if(v!==was)FU.msg=null;if(v==='boards'&&was!=='filters')FU.facets=null;
   if(v==='bindings')UI.fu.bindingUrl=ranked?fedRankedUrl():fedSiteUrl();
   UI.fu.v=v;UI.fu.release=null;if(id!==undefined)UI.fu.id=id;if(key!==undefined)UI.fu.key=key;UI.fu.back=back||null;if(v==='server'&&id!==undefined)FU.chain=null;
   if(v==='join'){
     const page=UI.fu,job={state:fsOnline()?'loading':'offline'};page.catalog=job;
     fuRender();fuLoad();
     if(job.state==='loading')fedCatalogLoad().catch(()=>false).then(async ok=>{
       if(UI.fu!==page||page.v!=='join'||page.catalog!==job)return;
       await fuLoad();
       if(UI.fu!==page||page.v!=='join'||page.catalog!==job||!fuShown())return;
       job.state=ok?'ready':'failed';fuRender();
     });
     return;
   }
   fuRender();fuLoad();},
 fuClose:()=>{if(UI.fu?.v==='bindings'&&UI.fu.back==='setup'&&fuEntryReturn('setup'))return;UI.fu=null;FU.msg=null;if(UI.setOpen){if(!S||!UI.started)showTitle();else ACT.settings();return;}if(!S||!UI.started)showTitle();else closeModal();},
 fuJoin:async({url,confirm}={})=>{if(FU.busy)return;
   const site=fedIsSiteUrl(url);
   if(!fedEligible()||FdUrl(url)){FU.msg={bad:true,html:fuErrText(!fedEligible()?'mode':'url')};fuRender();return;}
   if(fedRoomWhy(url))return fuAskJoin(url);
   if(!confirm||site&&!CLOUD.user)return site?fuStartJoin(url):fuAskJoin(url);
   if(!fuShown()||UI.fu?.v!=='confirm'||UI.fu.url!==url||UI.fu.slot!==UI.slot||!UI.started)return;
   if(site&&(UI.fu.account!==CLOUD.user?.id||fuSlotsFull(false,url)||!fuAccount(url)))return fuAskJoin(url);
   return fuConnect(url);},
 fuSiteLogin:()=>fuLogin(),
 fuUnbind:async({pubKey,cancel}={})=>{
   if(UI.fu?.v!=='bindings'||FU.busy)return;
   if(cancel){UI.fu.release=null;fuRender();return;}
   const url=UI.fu.bindingUrl;
   if(typeof pubKey!=='string'||!fuAccount(url)?.networks?.some(n=>n.active&&n.pubKey===pubKey))return;
   if(UI.fu.release!==pubKey){UI.fu.release=pubKey;FU.msg=null;fuRender();return;}
   UI.fu.release=null;
   const user=CLOUD.user;
   const r=await fuDo(cloudApi(fedSlotPath('unbind',url),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pubKey})}).then(x=>x&&x.ok?{ok:true}:{error:(x&&x.data&&x.data.error)||'internal'}),tr('fedui.site_unbind_done'));
   if(r&&r.ok&&user===CLOUD.user){
     if(S?.fed?.key?.pub===pubKey){
       for(const u of S.fed.servers.filter(u=>fedIsSiteUrl(u)&&fedIsRankedUrl(u)===fedIsRankedUrl(url)))fuPauseServer(u);
     }
     fuQuotaChanged(url);
   }
   if(fuShown()){fuRender();fuLoad();}},
 fuJoinTyped:()=>{const el=$('fuUrl');if(!el)return;const u=el.value.trim();UI.fu.typed=u;ACT.fuJoin({url:u});},
 fuLeave:({url}={})=>{if(typeof url!=='string')return;
   if(FU.attempt?.url===url){fuAbortAttempt(FU.attempt);fuDot();return ACT.fuOpen({v:'join'});}
   if(!S?.fed?.servers.includes(url))return;
   UI.fu={v:'pause',url,slot:UI.slot};FU.msg=null;fuRender();},
 fuQuit:async()=>{if(FU.busy)return;const page=UI.fu;
   const result=await fuDo(fedQuit().then(ok=>ok?{ok:true}:{error:'no_key'}));
   if(!page||page!==UI.fu||!fuShown())return;
   if(result?.ok){page.v='home';fuDot();fuLoad();}
   fuRender();},
 fuShare:({on}={})=>{fedShare(on!==false);fuRender();},
 fuMute:({key,on}={})=>{fedMute(key,on!==false);fuRender();},
 // The small map in a network's card (49-fed-netmap.js): ± zoom, 0 shows the whole network again.
 fnmPeers:()=>{FNM.peers=!FNM.peers;fuRender();},
 fnmZoom:({d}={})=>{if(d===0){if(FNM.fit)FNM.view={cx:FNM.fit.cx,cy:FNM.fit.cy,z:FNM.fit.z};fnmKick();}else fnmZoomAt(d>0?1.6:1/1.6);},
 fuMoveGo:()=>{if(fedExportMove())track('fed_move');ACT.fuOpen({v:'home'});},
 fuOpKeyGo:async()=>{const el=$('fuOpIn'),seed=el?el.value.trim():'';if(FU.busy)return;
   const r=await fuDo(fedOpKeySet(seed).then(ok=>ok?{ok:true}:{error:'bad_key'}));
   if(r&&r.ok){ACT.fuOpen({v:'home'});FU.msg={html:tr('fedui.operator_key_imported')};fuRender();}else{FU.msg={bad:true,html:tr('fedui.that_is_not_an_operator_key')};fuRender();}},
 fuOpKeyDel:async()=>{await fedOpKeyDel();FU.opKey=null;FU.msg={html:tr('fedui.operator_key_removed')};fuLoad();},
 // Board chips: one dimension each; null clears it. A wider region clears the narrower ones.
 // The HUD's rank chip and the menu tile.
 fuBoards:()=>{if(fuRankOn())ACT.fuOpen({v:'boards'});},
 // The board's note: one line, or all of it.
 fuNote:()=>{if(!UI.fu)return;UI.fu.note=!UI.fu.note;fuRender();},
 // A folded block of the open sheet (settings, the rest of a long list): view state, gone when the sheet closes.
 fuFold:({k}={})=>{if(!UI.fu||typeof k!=='string'||k.length>40)return;UI.fu.o=UI.fu.o||{};UI.fu.o[k]=!UI.fu.o[k];fuRender();},
 fuQ:({k,v}={})=>{const q=fuQ(),ok={board:FU_BOARDS,measure:FU_MEASURES,division:['all','human','ai']};
   if(ok[k]){if(!ok[k].includes(v))return;q[k]=v;}
   else if(['model','harness','home','from','continent','country','city','age','gday','tier1','policy','peers','server'].includes(k)){
     if(v===null||v===undefined||v==='')delete q[k];else q[k]=v;
     if(k==='continent'){delete q.country;delete q.city;}if(k==='country')delete q.city;}
   else return;
   fuBoardsLoad().then(()=>{if(UI.fu&&(UI.fu.v==='boards'||UI.fu.v==='filters'))fuRender();});},
 fuFilt:({k,v}={})=>ACT.fuQ({k,v:v===''?null:v}),
 fuOpSign:async({srv,id}={})=>{const p=FU.chain&&FU.chain.pending.find(x=>x.id===id);if(!p||FU.busy)return;
   const r=await fuDo(fedOpCosign(srv,p),tr('fedui.signed'));if(r&&r.ok)FU.chain=await fedOpChain(srv);fuRender();},
 fuOpHide:async({srv,key,list,on}={})=>{if(FU.busy)return;await fuDo(fedOpHide(srv,key,list,!!on),tr('fedui.done'));fuLoad();},
 fuOpShun:async({srv,key,reason}={})=>{if(FU.busy)return;await fuDo(fedOpShun(srv,key,reason||null),tr('fedui.done'));fuLoad();},
});
