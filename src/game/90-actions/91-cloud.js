const CLOUD_NOS=['cloudOpen','cloudClose','cloudAdmin','cloudAuthTab','cloudPassToggle','cloudAuthSubmit','cloudLogout','cloudProfileOpen','cloudProfileSubmit','cloudPwOpen','cloudPwSubmit','cloudAuto','cloudInterval','cloudSyncSlot','cloudSyncAll','cloudPullOpen','cloudConflictOpen','cloudConflictSlot','cloudResolve','cloudSnaps','cloudSnapRestore','cloudDelAsk','cloudDelGo','cloudListOpen','cloudDetailOpen','cloudRetry','cloudCancelConfirm','slotRetry'];
// Requests can outlast the account sheet. Keep their result without navigating
// away from a map, lobby or different save the player opened in the meantime.
const cloudViewing=view=>CLOUD.view===view&&!$('modal').hidden&&$('modal').classList.contains('cloud-dialog');
Object.assign(ACT,{
 cloudCurrentOpen:()=>{
   const id=UI.slot;
   if(!CLOUD.user||!CLOUD.configured||CLOUD.offline||!slotIdx().some(s=>s.id===id))return ACT.cloudOpen();
   const error=CLOUD.uploadErrors.get(id);
   CLOUD.lastErr=error?cloudErrText(error):'';
   ACT.cloudDetailOpen({id});
   if(!CLOUD.loading&&!CLOUD.syncing)cloudFetchSlots();
 },
 cloudOpen:({afterAuth}={})=>{CLOUD.afterAuth=afterAuth||null;CLOUD.authTab='login';CLOUD.authErr='';CLOUD.lastErr='';cloudModal();if(!CLOUD.ready||CLOUD.offline)cloudBoot(true);else if(CLOUD.user)cloudFetchSlots();},
 cloudAdmin:()=>{if(CLOUD.user&&CLOUD.user.isAdmin)window.open('/admin','_blank','noopener');},
 cloudClose:()=>{const intent=CLOUD.afterAuth;CLOUD.afterAuth=null;CLOUD.view=null;CLOUD.authErr='';if(titleReturnToPicker(intent)||fuCancelLogin(intent)||fuCloudBack())return;if(S&&UI.started)closeModal();else{showTitle();$('cloudTitleBar')?.querySelector('button')?.focus({preventScroll:true});}},
 cloudPassToggle:({id})=>{
   if(!['clPass','clPass2','clCurPw','clNewPw','clNewPw2'].includes(id))return;
   const el=$(id),b=el?.closest('.entry-field')?.querySelector('button');if(!b)return;
   const show=el.type==='password',label=show?tr('common.hide'):tr('common.show');
   el.type=show?'text':'password';
   b.textContent=label;b.setAttribute('aria-pressed',String(show));
   b.setAttribute('aria-label',el.closest('.cl-field').querySelector('label').textContent+' · '+label);
 },
 cloudAuthTab:({t})=>{
   if(CLOUD.authBusy||CLOUD.authTab===t)return;
   CLOUD.authTab=t==='register'?'register':'login';cloudModal();
 },
 cloudAuthSubmit:async()=>{
   const sb=$('clSubmit');
   if(CLOUD.authBusy||CLOUD.view!=='main'||!sb||!$('clUser'))return;
   const intent=CLOUD.afterAuth;
   const register=CLOUD.authTab==='register';
   const u=$('clUser').value.trim(),p=$('clPass').value;
   const e=$('clEmail')?.value.trim(),d=$('clDisp')?.value.trim();
   const fail=(msg,id)=>cloudFormError(sb,msg,id);
   if(!/^[a-z0-9][a-z0-9_.-]{2,23}$/i.test(u))return fail(tr('cloud.err_invalid_username'),'clUser');
   if(register&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e))return fail(tr('cloud.err_invalid_email'),'clEmail');
   if(!p)return fail(tr('cloud.pw_required'),'clPass');
   if(register&&(p.length<8||p.length>128))return fail(tr('cloud.err_invalid_password'),'clPass');
   if(register&&p!==$('clPass2').value)return fail(tr('cloud.err_password_mismatch'),'clPass2');
   CLOUD.authBusy=true;cloudFormBusy(true,register);
   try{
     let body={username:u,password:p};
     if(register){
       const ch=await cloudApi('/api/auth/challenge');
       if(sb!==$('clSubmit')||CLOUD.view!=='main')return;
       if(!ch.ok||!ch.data?.id)return fail(cloudErrText(ch.data?.error));
       const nonce=await cloudSolvePow(ch.data.salt,Number(ch.data.bits||18));
       if(sb!==$('clSubmit')||CLOUD.view!=='main')return;
       if(!nonce)return fail(tr('cloud.err_invalid_pow'));
       body={...body,email:e,displayName:d||u,pow:{id:ch.data.id,nonce}};
     }
     const r=await cloudApi(register?'/api/auth/register':'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
     if(!r.ok||!r.data?.user){
       const code=r.data?.error;
       const field={username_taken:'clUser',invalid_username:'clUser',email_taken:'clEmail',invalid_email:'clEmail',invalid_password:'clPass',invalid_credentials:'clPass'}[code];
       return fail(cloudErrText(code),field);
     }
     cloudSetUser(r.data.user,r.data.quota);CLOUD.authErr='';CLOUD.authTab='login';
     const account=cloudScope();await cloudFetchSlots();
     if(!cloudCurrent(account)||!CLOUD.user)return;
     toast(tr('cloud.welcome_user',{name:esc(CLOUD.user.displayName)}),'good');sfx('coin');
     if(typeof fedSiteReconnect==='function')fedSiteReconnect();
     if(intent&&intent===CLOUD.afterAuth){
       CLOUD.afterAuth=null;
       if(titleReturnToPicker(intent))return;
       if(intent.game===S&&intent.slot===UI.slot&&S&&UI.started){
         CLOUD.view=null;
         if(intent.act==='fuJoin')fuAskJoin(intent.url);
         else ACT.fuOpen({v:'home'});
         return;
       }
     }
     if(CLOUD.view==='main')cloudModal();
   }finally{CLOUD.authBusy=false;cloudFormBusy(false);}
 },
 cloudLogout:async()=>{
   const ctx=cloudScope(),r=await cloudApi('/api/auth/logout',{method:'POST'});
   if(!cloudCurrent(ctx))return;
   if(!r.ok&&r.status!==401){cloudFailure(r.data?.error||'network',true);cloudRefreshUi();return;}
   cloudSetUser(null);CLOUD.authErr='';CLOUD.afterAuth=null;
   if(typeof fedSiteDisconnect==='function')fedSiteDisconnect();
   toast(tr('cloud.logged_out'),'');sfx('click');
   cloudRefreshUi(true);
   if(cloudViewing('main')&&!UI.started)showTitle();
 },
 cloudProfileOpen:()=>cloudProfileModal(),
 cloudProfileSubmit:async()=>{
   const sb=$('clSubmit');
   if(CLOUD.authBusy||CLOUD.view!=='profile'||!sb||!CLOUD.user||CLOUD.editFor!==CLOUD.user.id)return;
   const displayName=$('clProfile').value.replace(/\s+/g,' ').trim();
   if(!displayName||displayName.length>24)return cloudFormError(sb,tr('cloud.err_invalid_display_name'),'clProfile');
   const ctx=cloudScope();
   CLOUD.authBusy=true;cloudFormBusy(true);
   try{
     const r=await cloudApi('/api/auth/profile',{method:'POST',signal:ctx.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName})});
     if(!cloudCurrent(ctx))return;
     if(!r.ok||r.data?.user?.id!==ctx.uid){
       const code=r.data?.error;
       if(code==='unauthorized'){cloudFailure(code,false);cloudRefreshUi(true);return;}
       if(code==='invalid_display_name')return cloudFormError(sb,tr('cloud.err_invalid_display_name'),'clProfile');
       return cloudFormError(sb,cloudErrText(code));
     }
     cloudSetUser(r.data.user,CLOUD.quota);
     toast(tr('cloud.name_changed'),'good');sfx('coin');
     if(CLOUD.view==='profile'&&sb===$('clSubmit'))cloudModal();
     else cloudRefreshUi();
   }finally{CLOUD.authBusy=false;cloudFormBusy(false);}
 },
 cloudPwOpen:()=>{CLOUD.authErr='';cloudPwModal();},
 cloudPwSubmit:async()=>{
   const sb=$('clSubmit');
   if(CLOUD.authBusy||CLOUD.view!=='pw'||!sb||!CLOUD.user||CLOUD.editFor!==CLOUD.user.id)return;
   const cur=$('clCurPw').value,nw=$('clNewPw').value;
   if(!cur)return cloudFormError(sb,tr('cloud.pw_required'),'clCurPw');
   if(nw.length<8||nw.length>128)return cloudFormError(sb,tr('cloud.err_invalid_password'),'clNewPw');
   if(nw!==$('clNewPw2').value)return cloudFormError(sb,tr('cloud.err_password_mismatch'),'clNewPw2');
   const ctx=cloudScope();
   CLOUD.authBusy=true;cloudFormBusy(true);
   try{
     const r=await cloudApi('/api/auth/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:cur,newPassword:nw})});
     if(!cloudCurrent(ctx))return;
     if(!r.ok){
       const code=r.data?.error;
       return cloudFormError(sb,cloudErrText(code),code==='invalid_credentials'?'clCurPw':code==='invalid_password'?'clNewPw':null);
     }
     toast(tr('cloud.pw_changed'),'good');sfx('coin');
     if(CLOUD.view==='pw'&&sb===$('clSubmit'))cloudModal();
   }finally{CLOUD.authBusy=false;cloudFormBusy(false);}
 },
 cloudRetry:async()=>{
   const snapshots=CLOUD.view==='snaps'&&CLOUD.snapsFor;
   await cloudBoot(true);
   if(snapshots&&CLOUD.view==='snaps'&&CLOUD.snapsFor===snapshots&&!CLOUD.offline)await cloudLoadSnapshots(snapshots);
 },
 cloudListOpen:()=>{
   UI.confirm=null;
   slotIdx(true);cloudListModal();
   if(CLOUD.user&&!CLOUD.offline&&!CLOUD.loading)cloudFetchSlots();
 },
 cloudDetailOpen:({id})=>{if(slotOkId(id)){UI.confirm=null;cloudDetailModal(id);}},
 cloudAuto:({v})=>{cloudSetAuto(!!v);sfx('click');if(UI.setOpen)refreshSettings();else if(cloudViewing('main'))cloudModal(true);},
 cloudInterval:({m})=>{cloudSetInterval(m);sfx('click');if(UI.setOpen)refreshSettings();else if(cloudViewing('main'))cloudModal(true);},
 cloudCancelConfirm:()=>{UI.confirm=null;cloudRenderView();},
 cloudSyncSlot:({id})=>{
   if(!slotOkId(id)||!CLOUD.user)return;
   const owner=cloudSlotOwner(id),key='bind:'+CLOUD.user.id+':'+id;
   if((owner==='other'||owner==='guest')&&UI.confirm!==key){
     cloudConfirm(key);return;
   }
   UI.confirm=null;
   if(owner==='other'||(owner==='guest'&&cloudSlotFind(id)))return cloudCopyLocal(id,false);
   return cloudUpload(id,{manual:true});
 },
 cloudSyncAll:()=>cloudSyncAll(true),
 cloudPullOpen:({id})=>{if(slotOkId(id)&&!CLOUD.syncing)return cloudDownload(id,{openAfter:!UI.started});},
 cloudConflictOpen:()=>{if(CLOUD.conflict)cloudConflictModal();else cloudModal();},
 cloudConflictSlot:({id})=>{
   const rem=cloudSlotFind(id),loc=slotIdx().find(x=>x.id===id);
   if(!rem||!loc){cloudModal();return;}
   CLOUD.conflict={slotId:id,cloud:rem,local:loc};cloudConflictModal();
 },
 cloudResolve:async({choice})=>{
   const c=CLOUD.conflict;if(!c||CLOUD.syncing||!CLOUD.user)return;
   if(choice==='local'||choice==='cloud'){
     const key=cloudResolveKey(c,choice);
     if(UI.confirm!==key){cloudConfirm(key);return;}
   }
   UI.confirm=null;
   if(choice==='local'){const r=await cloudUpload(c.slotId,{manual:true,expectedRev:c.cloud.rev});if(r.ok&&cloudViewing('conflict'))cloudModal();}
   else if(choice==='cloud'){const r=await cloudDownload(c.slotId,{openAfter:!UI.started,expectedRev:c.cloud.rev,backup:true});if(r.ok&&UI.started&&cloudViewing('conflict'))closeModal();}
   else if(choice==='both'){const r=await cloudCopyLocal(c.slotId,true);if(r.ok&&cloudViewing('conflict'))cloudModal();}
 },
 cloudSnaps:({id})=>{if(slotOkId(id))cloudLoadSnapshots(id);},
 cloudSnapRestore:({id,rev,asNew})=>{
   if(!slotOkId(id)||!rev)return;
   const key=`snap:${CLOUD.user?.id}:${id}:${rev}`;
   if(!asNew&&UI.confirm!==key){cloudConfirm(key);return;}
   UI.confirm=null;
   return cloudDownload(id,{rev:Number(rev),asNew:!!asNew,openAfter:!asNew&&!UI.started}).then(r=>{
     if(!r.ok||!cloudViewing('snaps')||CLOUD.snapsFor!==id)return;
     if(asNew)cloudModal();
     else if(UI.started&&id===UI.slot)closeModal();
     else if(UI.started)cloudModal();
   });
 },
 cloudDelAsk:({id})=>{
   if(!CLOUD.user||!cloudSlotFind(id)||slotBusy(id))return;
   CLOUD.detailId=id;CLOUD.deleteFor=CLOUD.user.id;cloudDeleteModal(id);
 },
 cloudDelGo:async({id})=>{
   if(CLOUD.view!=='delete'||CLOUD.detailId!==id||CLOUD.deleteFor!==CLOUD.user?.id||CLOUD.syncing||slotBusy(id))return;
   CLOUD.lastErr='';
   const r=await cloudDeleteRemote(id);
   if(CLOUD.view==='delete'&&CLOUD.detailId===id){
     if(r.ok)cloudListModal();else cloudDeleteModal(id);
   }
 },
});
