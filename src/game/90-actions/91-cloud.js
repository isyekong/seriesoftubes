const CLOUD_NOS=['cloudOpen','cloudClose','cloudAdmin','cloudAuthTab','cloudAuthSubmit','cloudLogout','cloudPwOpen','cloudPwSubmit','cloudAuto','cloudSyncSlot','cloudSyncAll','cloudPullOpen','cloudConflictOpen','cloudConflictSlot','cloudResolve','cloudSnaps','cloudSnapRestore','cloudDelAsk','cloudDelGo'];
Object.assign(ACT,{
 cloudOpen:()=>{CLOUD.authErr='';CLOUD.lastErr='';if(!CLOUD.ready)cloudBoot().then(()=>cloudModal());else{cloudModal();if(CLOUD.user)cloudFetchSlots();}},
 cloudAdmin:()=>{if(CLOUD.user&&CLOUD.user.isAdmin)window.open('/admin','_blank','noopener');},
 cloudClose:()=>{CLOUD.view=null;CLOUD.authErr='';if(S&&UI.started)closeModal();else showTitle();},
 cloudAuthTab:({t})=>{CLOUD.authTab=t==='register'?'register':'login';CLOUD.authErr='';cloudModal();},
 cloudAuthSubmit:async()=>{
   if(CLOUD.authBusy)return;
   const tab=CLOUD.authTab==='register'?'register':'login';
   const u=($('clUser')?$('clUser').value:'').trim(),p=$('clPass')?$('clPass').value:'';
   const e=($('clEmail')?$('clEmail').value:'').trim();
   const d=($('clDisp')?$('clDisp').value:'').trim(),p2=$('clPass2')?$('clPass2').value:'';
   if(tab==='register'&&(!e||!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e))){CLOUD.authErr=tr('cloud.err_invalid_email');cloudModal(true);sfx('err');return;}
   if(tab==='register'&&p!==p2){CLOUD.authErr=tr('cloud.err_password_mismatch');cloudModal(true);sfx('err');return;}
   CLOUD.authErr='';CLOUD.authBusy=true;
   const sb=$('clSubmit');
   try{
     let body;
     if(tab==='register'){
       if(sb){sb.disabled=true;sb.textContent=tr('cloud.pow_solving');}
       const ch=await cloudApi('/api/auth/challenge');
       if(!ch.ok||!ch.data||!ch.data.id){CLOUD.authErr=cloudErrText(ch.data&&ch.data.error);CLOUD.authBusy=false;cloudModal(true);sfx('err');return;}
       const nonce=await cloudSolvePow(ch.data.salt,Number(ch.data.bits||18));
       if(!nonce){CLOUD.authErr=tr('cloud.err_invalid_pow');CLOUD.authBusy=false;cloudModal(true);sfx('err');return;}
       body={username:u,email:e,password:p,displayName:d||u,pow:{id:ch.data.id,nonce}};
     }else{
       if(sb)sb.disabled=true;
       body={username:u,password:p};
     }
     const r=await cloudApi(tab==='register'?'/api/auth/register':'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
     if(!r.ok){CLOUD.authErr=cloudErrText(r.data&&r.data.error);CLOUD.authBusy=false;cloudModal(true);sfx('err');return;}
     CLOUD.user=r.data.user;CLOUD.quota=r.data.quota||null;CLOUD.authErr='';CLOUD.authBusy=false;
     await cloudFetchSlots();
     toast(tr('cloud.welcome_user',{name:esc(CLOUD.user.displayName)}),'good');sfx('coin');
     if(typeof fedSiteReconnect==='function')fedSiteReconnect();
     const pend=CLOUD.afterAuth;CLOUD.afterAuth=null;
     if(pend&&pend.act==='fuJoin'&&S&&UI.started&&typeof ACT.fuJoin==='function'){
       CLOUD.view=null;if(!UI.fu)UI.fu={v:'join'};await ACT.fuJoin({url:pend.url});return;
     }
     if(pend&&pend.act==='fuOpen'&&typeof ACT.fuOpen==='function'){
       CLOUD.view=null;ACT.fuOpen({v:pend.v||'home'});return;
     }
     cloudModal();
   }finally{CLOUD.authBusy=false;}
 },
 cloudLogout:async()=>{
   await cloudApi('/api/auth/logout',{method:'POST'});
   CLOUD.user=null;CLOUD.quota=null;CLOUD.slots=[];CLOUD.conflict=null;CLOUD.snaps=null;CLOUD.authErr='';CLOUD.afterAuth=null;
   if(typeof fedSiteDisconnect==='function')fedSiteDisconnect();
   toast(tr('cloud.logged_out'),'');sfx('click');
   cloudRefreshUi();
   if(!UI.started)showTitle();else cloudModal();
 },
 cloudPwOpen:()=>{CLOUD.authErr='';cloudPwModal();},
 cloudPwSubmit:async()=>{
   const cur=$('clCurPw')?$('clCurPw').value:'',nw=$('clNewPw')?$('clNewPw').value:'',nw2=$('clNewPw2')?$('clNewPw2').value:'';
   if(nw!==nw2){CLOUD.authErr=tr('cloud.err_password_mismatch');cloudPwModal();return;}
   const r=await cloudApi('/api/auth/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:cur,newPassword:nw})});
   if(!r.ok){CLOUD.authErr=cloudErrText(r.data&&r.data.error);cloudPwModal();sfx('err');return;}
   CLOUD.authErr='';toast(tr('cloud.pw_changed'),'good');sfx('coin');cloudModal();
 },
 cloudAuto:({v})=>{cloudSetAuto(!!v);sfx('click');cloudModal(true);},
 cloudSyncSlot:({id})=>{if(slotOkId(id))cloudUpload(id,{manual:true});},
 cloudSyncAll:()=>{cloudSyncAll(true);},
 cloudPullOpen:({id})=>{if(slotOkId(id))cloudDownload(id,{openAfter:!UI.started});},
 cloudConflictOpen:()=>{if(CLOUD.conflict)cloudConflictModal();else cloudModal();},
 cloudConflictSlot:({id})=>{
   const rem=cloudSlotFind(id),loc=slotIdx().find(x=>x.id===id);
   if(!rem||!loc){cloudModal();return;}
   CLOUD.conflict={slotId:id,cloud:rem,local:loc};cloudConflictModal();
 },
 cloudResolve:async({choice})=>{
   const c=CLOUD.conflict;if(!c)return;
   if(choice==='local'){const r=await cloudUpload(c.slotId,{manual:true,force:true});if(r.ok)cloudModal();}
   else if(choice==='cloud'){const r=await cloudDownload(c.slotId,{openAfter:!UI.started});if(r.ok&&UI.started)closeModal();}
   else if(choice==='both'){const r=await cloudDownload(c.slotId,{asNew:true,openAfter:false});if(r.ok){if(r.localId)await cloudUpload(r.localId,{manual:false,force:true});await cloudUpload(c.slotId,{manual:false,force:true});CLOUD.conflict=null;cloudModal();}}
 },
 cloudSnaps:({id})=>{if(slotOkId(id))cloudLoadSnapshots(id);},
 cloudSnapRestore:({id,rev,asNew})=>{
   if(!slotOkId(id)||!rev)return;
   if(!asNew&&UI.confirm!==`snap:${id}:${rev}`){UI.confirm=`snap:${id}:${rev}`;toast(tr('cloud.restore_confirm',{rev}),'');return;}
   UI.confirm=null;
   cloudDownload(id,{rev:Number(rev),asNew:!!asNew,openAfter:!asNew&&!UI.started}).then(r=>{
     if(!r.ok)return;
     if(asNew)cloudModal();
     else if(UI.started&&id===UI.slot)closeModal();
     else if(UI.started)cloudModal();
   });
 },
 cloudDelAsk:({id})=>{
   const rem=cloudSlotFind(id);if(!rem)return;
   CLOUD.view=null;
   openModal(`<h2 style="font-size:26px">${tr('cloud.delete_cloud_title',{name:esc(rem.name||tr('common.unnamed_network'))})}</h2><p class="tagline">${tr('cloud.delete_cloud_desc')}</p><div class="btns">${btn(tr('cloud.delete_cloud_confirm'),'cloudDelGo',{id},'red big')}${btn(tr('common.cancel'),'cloudOpen',{},'ghost big')}</div>`);
 },
 cloudDelGo:async({id})=>{await cloudDeleteRemote(id);cloudModal();},
});
