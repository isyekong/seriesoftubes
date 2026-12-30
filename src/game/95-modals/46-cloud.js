/* ================= CLOUD SAVES & ACCOUNT MODALS ================= */
function cloudBadgeHtml(st){
  if(st==='synced')return `<span class="ctag ok">☁️ ${tr('cloud.st_synced')}</span>`;
  if(st==='pending')return `<span class="ctag warn">☁️ ${tr('cloud.st_pending')}</span>`;
  if(st==='local_only')return `<span class="ctag muted">💾 ${tr('cloud.st_local_only')}</span>`;
  if(st==='unlinked')return `<span class="ctag muted">${tr('cloud.st_unlinked')}</span>`;
  if(st==='paused')return `<span class="ctag warn">${tr('cloud.st_paused')}</span>`;
  if(st==='cloud_only')return `<span class="ctag info">☁️ ${tr('cloud.st_cloud_only')}</span>`;
  if(st==='cloud_newer')return `<span class="ctag info">☁️ ${tr('cloud.st_cloud_newer')}</span>`;
  if(st==='conflict')return `<span class="ctag bad">⚠️ ${tr('cloud.st_conflict')}</span>`;
  if(st==='syncing')return `<span class="ctag info">↻ ${tr('cloud.st_syncing')}</span>`;
  return '';
}
function cloudSlotBadge(id){
  if(!CLOUD.user)return '';
  return cloudBadgeHtml(cloudSlotState(id));
}
function cloudConfirmed(id){
  const t=cloudSlotMeta(id)?.syncedAt;
  return t?tr('entry.confirmed',{time:new Date(t).toLocaleString(LANG)}):tr('entry.waiting');
}
function cloudProgress(id){
  if(!CLOUD.user)return '';
  const meta=cloudMetaLoad(),remote=new Map(CLOUD.slots.map(s=>[s.slotId,s]));
  let n=0,recent=id;
  for(const s of slotIdx()){
    const m=meta[s.id];if(s.broken||m?.userId!==CLOUD.user.id||m.paused)continue;
    const state=cloudRevisionState(s.id,s,remote.get(s.id),m);
    if(['pending','local_only','syncing','conflict'].includes(state)||CLOUD.uploadErrors.has(s.id))n++;
    if(!id&&(m.syncedAt||0)>(meta[recent]?.syncedAt||0))recent=s.id;
  }
  const autoText=CLOUD.auto?`${tr('common.on')} · ${tr('cloud.every_min',{m:CLOUD.intervalMin})}`:tr('common.off');
  return `<div class="entry-confirmed">
    <b>${tr('cloud.auto_sync_label')} · ${autoText} · ${tr('entry.pending',{n})}</b>
    <div>${esc(cloudConfirmed(recent))}</div>
    <small>${tr('entry.local_first')}</small>
  </div>`;
}
function cloudHasSlots(){return !!CLOUD.user&&CLOUD.slots.length>0;}
function cloudRenderView(){
  if(!$('modal').classList.contains('cloud-dialog'))return;
  const top=$('modalCard').scrollTop;
  if(CLOUD.view==='main')cloudModal(true);
  else if(CLOUD.view==='list')cloudListModal();
  else if(CLOUD.view==='detail')cloudDetailModal(CLOUD.detailId);
  else if(CLOUD.view==='delete')cloudDeleteModal(CLOUD.detailId);
  else if(CLOUD.view==='conflict')cloudConflictModal();
  else if(CLOUD.view==='snaps')cloudSnapsModal();
  else if((CLOUD.view==='pw'||CLOUD.view==='profile')&&CLOUD.editFor!==CLOUD.user?.id)cloudModal();
  $('modalCard').scrollTop=top;
}
function cloudDialog(view,title,body,eyebrow=tr('cloud.eyebrow')){
  if(!$('modal').hidden&&$('lobbyNetworks'))CLOUD.entryBack={title:!UI.started,game:S,slot:UI.slot,top:$('modalCard').scrollTop};
  CLOUD.view=view;
  openModal(`<div class="cl-head"><div class="grow"><div class="cl-kicker">${eyebrow}</div><h2>${title}</h2></div>
    <button class="x" data-act="cloudClose" aria-label="${tr('common.close')}">×</button></div>
    <div class="cl-body">${body}</div>`,'cloud-dialog');
  $('modalCard').scrollTop=0;
}
function cloudNotice(){
  if(CLOUD.loading)return `<p class="note" role="status">${tr('fedui.loading')}</p>`;
  if(!CLOUD.offline&&!CLOUD.lastErr)return '';
  return `<div class="cl-notice"><p class="why" role="alert">${esc(CLOUD.lastErr||tr('cloud.err_network'))}</p>${CLOUD.offline?btn(tr('common.try_again'),'cloudRetry',{},'ghost sm'):''}</div>`;
}
function cloudInput(id,label,type,max,complete,placeholder='',value=''){
  const user=id==='clUser',pass=type==='password';
  const toggle=pass?btn(tr('common.show'),'cloudPassToggle',{id},'ghost sm',false,'',` aria-controls="${id}" aria-pressed="false" aria-label="${esc(label)} · ${tr('common.show')}"`):'';
  return `<div class="cl-field"><label class="f" for="${id}">${label}</label>
    <div class="entry-field"><input class="t" id="${id}" type="${type}" maxlength="${max}" autocomplete="${complete}" autocapitalize="none" spellcheck="false" placeholder="${user?'':esc(placeholder)}" value="${esc(value)}" aria-describedby="${user?'clUserHint ':''}${id}Error">${toggle}</div>
    ${user?`<small id="clUserHint" class="meta">${esc(placeholder)}</small>`:''}
    <small id="${id}Error" class="why" role="alert" hidden></small></div>`;
}
// No email reset service. Direct requests to the operator, without sending any account details.
function cloudRecoveryHelp(){
  return `<details class="entry-recovery"><summary>${tr('entry.recovery')}</summary>
    <p>${tr('entry.lost')}</p><p>${tr('entry.closure')}</p><p>${tr('entry.operator')}</p>
    <a href="${APP_REPO}/issues/new" target="_blank" rel="noopener noreferrer">${tr('entry.request')} ↗</a></details>`;
}
function cloudFormActions(label,act,cancel,back){
  return `<p id="clErr" class="why" role="alert" hidden></p><div class="btns cta">
    ${btn(label,act,{},'pink big',false,'',' id="clSubmit"')}${btn(cancel,back,{},'ghost big')}</div>`;
}
function cloudFormInit(refresh){
  const form=$('modalCard').querySelector('.cform');
  form.addEventListener('keydown',ev=>{
    if(ev.key==='Enter'&&!ev.isComposing&&ev.target.matches('input')){ev.preventDefault();$('clSubmit').click();}
  });
  form.addEventListener('input',ev=>{
    const el=ev.target;
    if(el.matches('input')){
      el.removeAttribute('aria-invalid');
      $(el.id+'Error').hidden=true;
      const confirm=(el.id==='clPass'||el.id==='clNewPw')&&$(el.id+'2');
      if(confirm){confirm.removeAttribute('aria-invalid');$(confirm.id+'Error').hidden=true;}
      $('clErr').hidden=true;
    }
  });
  if(!refresh&&(byKeys||!isPhone()))form.querySelector('input').focus();
  if(CLOUD.authBusy)cloudFormBusy(true);
}
function cloudFormBusy(busy,solving=false){
  const b=$('clSubmit');if(!b)return;
  if(busy&&!b.disabled)b.dataset.label=b.textContent;
  b.disabled=busy;
  b.textContent=busy?(solving?tr('cloud.pow_solving'):tr('fedui.loading')):(b.dataset.label||b.textContent);
  for(const el of $('modalCard').querySelectorAll('[data-act="cloudAuthTab"]'))el.disabled=busy;
  for(const el of $('modalCard').querySelectorAll('.cform input'))el.readOnly=busy;
}
function cloudFormError(button,message,id){
  if(button!==$('clSubmit')||$('modal').hidden)return;
  const field=id&&$(id),note=field?$(id+'Error'):$('clErr');
  note.textContent=message;note.hidden=false;
  if(field){field.setAttribute('aria-invalid','true');field.focus();}
  (field?.closest('.cl-field')||note).scrollIntoView?.({block:'center'});
  sfx('err');
}
function cloudAuthModal(refresh){
  const register=CLOUD.authTab==='register',joining=['fuJoin','titleServer'].includes(CLOUD.afterAuth?.act);
  const title=register?tr('cloud.signup_title'):CLOUD.afterAuth?tr('fedui.site_login_and_join'):tr('cloud.auth_title');
  const desc=joining?tr('cloud.join_prompt'):register?'':tr('cloud.auth_desc');
  const url=CLOUD.afterAuth?.url||fsSel();
  const prev=$('clUser')?.value||'';
  cloudDialog('main',title,`
    ${joining?`<p class="entry-ticket">${esc(CLOUD.afterAuth.act==='titleServer'?UI.nm:S?.name||'')} · ${esc(fedSiteInfoFor(url)?.name||fuSrvOf(url)?.name||url||'')}</p>`:''}
    ${desc?`<p class="note">${desc}</p>`:''}
    <div id="clStatus"${CLOUD.lastErr?'':' hidden'}>${cloudNotice()}</div>
    <div class="cl-tabs">${btn(register?tr('cloud.tab_login'):tr('cloud.tab_register'),'cloudAuthTab',{t:register?'login':'register'},'ghost sm')}</div>
    <div class="cform">
      ${cloudInput('clUser',tr('cloud.username'),'text',24,'username',tr('cloud.username_ph'),prev)}
      ${register?cloudInput('clEmail',tr('cloud.email'),'email',120,'email',tr('cloud.email_ph')):''}
      ${cloudInput('clPass',tr('cloud.password'),'password',128,register?'new-password':'current-password',register?tr('cloud.password_ph'):'')}
      ${register?`${cloudInput('clPass2',tr('cloud.password_confirm'),'password',128,'new-password',tr('cloud.password_confirm_ph'))}
        <details><summary>${tr('cloud.display_name')}</summary>${cloudInput('clDisp',tr('cloud.display_name'),'text',24,'nickname',tr('cloud.display_name_ph'))}</details>`:''}
    </div>
    ${register?`<p class="note cl-hint">${tr('cloud.pow_hint')}</p>`:''}
    ${cloudRecoveryHelp()}
    ${cloudFormActions(register?tr('cloud.register_submit'):tr('cloud.login_submit'),'cloudAuthSubmit',tr('common.cancel'),'cloudClose')}`,tr('cloud.account_btn'));
  cloudFormInit(refresh);
}
function cloudProfileModal(){
  const user=CLOUD.user;
  if(!user){cloudModal();return;}
  CLOUD.editFor=user.id;
  cloudDialog('profile',tr('cloud.change_name'),`<div class="cform">
    ${cloudInput('clProfile',tr('cloud.profile_name'),'text',24,'nickname',user.username,user.displayName||user.username)}
    </div>${cloudFormActions(tr('cloud.save_name'),'cloudProfileSubmit',tr('common.back'),'cloudOpen')}`,`@${esc(user.username)}`);
  cloudFormInit(false);
}
function cloudPwModal(){
  if(!CLOUD.user){cloudModal();return;}
  CLOUD.editFor=CLOUD.user.id;
  cloudDialog('pw',tr('cloud.change_pw'),`<div class="cform">
    ${cloudInput('clCurPw',tr('cloud.current_pw'),'password',128,'current-password')}
    ${cloudInput('clNewPw',tr('cloud.new_pw'),'password',128,'new-password',tr('cloud.password_ph'))}
    ${cloudInput('clNewPw2',tr('cloud.password_confirm'),'password',128,'new-password',tr('cloud.password_confirm_ph'))}
    </div>${cloudFormActions(tr('cloud.save_pw'),'cloudPwSubmit',tr('common.back'),'cloudOpen')}`,`@${esc(CLOUD.user.username)}`);
  cloudFormInit(false);
}
function cloudQuota(){
  const bytes=n=>n<=0?'0 B':n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':+(n/1048576).toFixed(1)+' MB';
  const {usedBytes=0,maxBytes=64*1048576,maxSaveBytes=8*1048576}=CLOUD.quota||{};
  const pct=Math.min(100,Math.round(usedBytes/(maxBytes||1)*100));
  return `<div class="cquota"><div class="cquota-hd"><b>${tr('cloud.quota_label')}</b>
    <span class="num">${bytes(usedBytes)} / ${bytes(maxBytes)}</span></div>
    <div class="cquota-bar ${pct>=90?'bad':pct>=70?'warn':''}"><i style="width:${pct}%"></i></div>
    <small>${tr('cloud.max_file_label',{size:bytes(maxSaveBytes)})}</small></div>`;
}
function cloudModal(refresh){
  if(!CLOUD.configured){
    cloudDialog('main',tr('cloud.title'),`<p class="why">${tr('cloud.not_configured_detail')}</p>
      <p class="note">${tr('cloud.not_configured_hint')}</p>
      <div class="btns">${btn(tr('common.try_again'),'cloudRetry',{},'',CLOUD.loading)}${btn(tr('common.close'),'cloudClose',{},'ghost')}</div>`);
    return;
  }
  if(!CLOUD.user){
    // A reconnect with the same guest session should not replace a form in progress.
    if(refresh&&$('clStatus')){
      const status=$('clStatus');
      status.innerHTML=cloudNotice();status.hidden=!status.innerHTML;
      return;
    }
    if(!CLOUD.ready||CLOUD.loading||CLOUD.offline){
      cloudDialog('main',tr('cloud.account_btn'),`${cloudNotice()}${btn(tr('common.back'),'cloudClose',{},'ghost')}`);
      return;
    }
    cloudAuthModal(refresh);return;
  }
  const u=CLOUD.user;
  const syncNow=UI.slot&&S&&!S.lost&&!pzOn()&&cloudCanAuto(UI.slot)&&['local_only','synced','pending'].includes(cloudSlotState(UI.slot));
  cloudDialog('main',esc(u.displayName||u.username),`
    <div class="cl-id">@${esc(u.username)}${u.email?' · '+esc(u.email):''}</div>
    ${cloudNotice()}${cloudProgress(UI.slot)}${cloudQuota()}
    ${btn(tr('cloud.all_saves'),'cloudListOpen',{},'big')}
    ${syncNow?btn(tr('cloud.sync_current'),'cloudSyncSlot',{id:UI.slot},'pink',CLOUD.syncing||CLOUD.offline):''}
    <div class="cl-auto"><div><b>${tr('cloud.auto_sync_label')}</b><p class="note">${tr('cloud.auto_sync_desc',{m:CLOUD.intervalMin})}</p></div>
      <div class="seg">${segB(tr('common.on'),'cloudAuto',{v:1},CLOUD.auto)}${segB(tr('common.off'),'cloudAuto',{v:0},!CLOUD.auto)}</div></div>
    <div class="cl-auto cl-interval"><div><b>${tr('cloud.sync_interval_label')}</b><p class="note">${tr('cloud.sync_interval_desc')}</p></div>
      <div class="seg">${CLOUD_INTERVALS.map(m=>segB(tr('cloud.interval_min',{m}),'cloudInterval',{m},CLOUD.intervalMin===m)).join('')}</div></div>
    <div class="btns">${u.isAdmin?btn(tr('cloud.admin_btn'),'cloudAdmin',{},'sm'):''}
      ${btn(tr('cloud.change_name'),'cloudProfileOpen',{},'ghost sm',CLOUD.offline)}
      ${btn(tr('cloud.change_pw'),'cloudPwOpen',{},'ghost sm',CLOUD.offline)}${btn(tr('cloud.logout'),'cloudLogout',{},'ghost sm')}</div>
    ${cloudRecoveryHelp()}`,tr('cloud.account_btn'));
}
function cloudSaveInfo(s){
  if(s.broken)return tr('slots.damaged_export_or_delete');
  return [s.asn?'AS'+s.asn:'',dateStr(s.day||0),fmt$(s.cash||0)].filter(Boolean).join(' · ');
}
function cloudSaveCard(s,remote,showName=true){
  const at=remote?(s.updatedAt||s.createdAt):s.at,size=remote?s.sizeBytes:s.size;
  return `<div class="ccard">
    <div class="cl-kicker">${remote?tr('cloud.side_cloud'):tr('cloud.side_local')}${remote?' · v'+s.rev:''}</div>
    ${showName?`<b>${esc(s.name||tr('common.unnamed_network'))}</b>`:''}
    <div class="meta">${cloudSaveInfo(s)}</div>
    <div class="meta">${[at?esc(new Date(at).toLocaleString(LANG)):'',size?slotSize(size):''].filter(Boolean).join(' · ')}</div>
  </div>`;
}
function cloudSaveTags(id){
  return `${cloudBadgeHtml(CLOUD.user?cloudSlotState(id):'local_only')}
    ${UI.started&&id===UI.slot?`<span class="ctag ok">${tr('cloud.current_slot')}</span>`:''}
    ${slotBusy(id)?`<span class="ctag warn">${tr('slots.open_in_another_window')}</span>`:''}`;
}
function cloudListModal(){
  const locals=slotIdx(),saved=slotInventory(locals);
  const input=$('entrySearch'),filter=input?.value||'',restore=input&&document.activeElement===input;
  const linked=CLOUD.user&&locals.some(s=>!s.broken&&cloudCanAuto(s.id));
  const hint=CLOUD.user&&locals.some(s=>!s.broken&&cloudSlotOwner(s.id)!=='mine');
  cloudDialog('list',tr('cloud.all_saves'),`
    ${cloudNotice()}
    <div class="cl-list-top"><b>${tr('cloud.slots_heading',{n:saved.length})}</b>
      <div class="btns">${!UI.started?btn(tr('common.import_a_save'),'importPick',{},'ghost sm'):''}
      ${linked?btn(tr('cloud.sync_all'),'cloudSyncAll',{},'sm',CLOUD.syncing||CLOUD.offline||CLOUD.batch):''}</div>
    </div>
    ${hint?`<p class="note">${tr('cloud.link_hint')}</p>`:''}
    ${cloudProgress(UI.slot)}
    ${saved.length?slotSearchHtml()+'<div class="slots entry-list">'+slotListHtml(saved)+'</div>':`<p class="note">${tr('cloud.no_slots')}</p>`}
    <div class="btns">${btn(CLOUD.user?tr('cloud.account_btn'):tr('cloud.sign_in_btn'),'cloudOpen',{},'ghost sm')}</div>`,
    CLOUD.user?'@'+esc(CLOUD.user.username):tr('cloud.guest_hint'));
  const next=$('entrySearch');
  if(next){next.value=filter;slotFilter(next);if(restore)next.focus({preventScroll:true});}
}
// Keep the confirmation visible next to the action, even in a tall sheet covering the toasts.
function cloudConfirm(key){
  UI.confirm=key;cloudRenderView();
  $('clConfirm')?.scrollIntoView?.({block:'center'});
}
function cloudConfirmHtml(text){
  return `<div class="cl-notice" id="clConfirm"><p class="why" role="alert">${text}</p>${btn(tr('common.cancel'),'cloudCancelConfirm',{},'ghost sm')}</div>`;
}
function cloudDetailModal(id){
  const loc=slotIdx().find(x=>x.id===id),rem=CLOUD.user&&cloudSlotFind(id);
  if(!loc&&!rem){cloudListModal();return;}
  CLOUD.detailId=id;
  const state=cloudSlotState(id),busy=slotBusy(id),blocked=CLOUD.syncing||CLOUD.offline||CLOUD.batch;
  const buttons=[],more=[];
  if(loc&&!UI.started){
    buttons.push(loc.broken?btn(tr('slots.try_again'),'slotRetry',{id},'pink big',busy):
      btn(tr('slots.continue_this_network'),'cont',{id},state==='cloud_newer'||state==='conflict'?'ghost':'pink big'));
  }
  if(state==='conflict')buttons.unshift(btn(tr('cloud.resolve_conflict'),'cloudConflictSlot',{id},'big',blocked||busy));
  else if(state==='cloud_only'||state==='cloud_newer'){
    buttons.unshift(btn(state==='cloud_only'&&!UI.started?tr('cloud.download_play'):tr('cloud.pull_btn'),'cloudPullOpen',{id},'pink big',blocked||busy));
  }else if(CLOUD.user&&loc&&!loc.broken){
    const label=state==='unlinked'?tr('cloud.link_btn'):state==='paused'?tr('cloud.relink_btn'):
      state==='synced'?tr('cloud.sync_btn'):state==='syncing'?tr('cloud.st_syncing'):tr('cloud.upload_btn');
    if(state==='unlinked'&&UI.confirm==='bind:'+CLOUD.user.id+':'+id)
      buttons.push(cloudConfirmHtml(tr('cloud.bind_confirm',{user:esc(CLOUD.user.username)})));
    buttons.push(btn(label,'cloudSyncSlot',{id},state==='synced'?'ghost':'',blocked||busy));
  }
  if(rem){
    buttons.push(btn(`${tr('cloud.snapshots')}${rem.snapCount?` (${rem.snapCount})`:''}`,'cloudSnaps',{id},'ghost',blocked));
    more.push(btn(tr('cloud.delete_cloud'),'cloudDelAsk',{id},'ghost sm',blocked||busy));
  }
  if(loc){
    buttons.push(btn(tr('game_and_settings.export_save_download_a_file'),'slotExport',{id},'ghost sm'));
    if(!loc.broken&&!UI.started)more.push(btn(tr('transfer.send_to_another_device'),'xfer',{id},'ghost sm'));
    if(!UI.started)more.push(btn(tr('slots.delete_this_network'),'slotDel',{id},'ghost sm',busy));
  }
  const hint=state==='unlinked'?(cloudSlotOwner(id)==='other'?tr('cloud.other_account'):tr('cloud.link_hint')):'';
  cloudDialog('detail',esc((loc||rem).name||tr('common.unnamed_network')),`
    <div class="cl-tags">${cloudSaveTags(id)}</div>
    ${cloudNotice()}
    <div class="ccmp">${loc?cloudSaveCard(loc,false,!!rem):''}${rem?cloudSaveCard(rem,true,!!loc):''}</div>
    ${loc?cloudProgress(id):''}
    ${hint?`<p class="note">${hint}</p>`:''}
    ${buttons.join('')}
    ${more.length?`<details><summary>${tr('cloud.more_actions')}</summary><div class="btns">${more.join('')}</div></details>`:''}
    ${btn(tr('cloud.all_saves'),'cloudListOpen',{},'ghost sm')}`,CLOUD.user?'@'+esc(CLOUD.user.username):tr('cloud.guest_hint'));
}
function cloudDeleteModal(id){
  const rem=CLOUD.user&&cloudSlotFind(id);
  if(!rem||CLOUD.deleteFor!==CLOUD.user.id){cloudListModal();return;}
  const local=slotIdx().some(s=>s.id===id);
  cloudDialog('delete',tr('cloud.delete_cloud_title',{name:esc(rem.name||tr('common.unnamed_network'))}),`
    ${cloudNotice()}
    ${cloudSaveCard(rem,true)}
    <p class="note">${local?tr('cloud.delete_cloud_desc'):tr('cloud.delete_only_copy')}</p>
    ${local&&cloudSlotMeta(id)?`<p class="note">${tr('cloud.delete_pause_hint')}</p>`:''}
    ${btn(tr('common.cancel'),'cloudDetailOpen',{id},'big')}
    ${btn(tr('cloud.delete_cloud_confirm'),'cloudDelGo',{id},'red',CLOUD.syncing||CLOUD.offline||slotBusy(id))}`,`@${esc(CLOUD.user.username)}`);
}
const cloudResolveKey=(c,choice)=>`resolve:${CLOUD.user.id}:${c.slotId}:${c.cloud.rev}:${cloudSeq(c.slotId)}:${choice}`;
function cloudConflictModal(){
  const c=CLOUD.conflict;
  if(!c||!CLOUD.user){cloudListModal();return;}
  const id=c.slotId,saved=slotIdx().find(x=>x.id===id)||c.local||{};
  // Use the same branch the overwrite will read, even after another local save.
  const loc=id===UI.slot&&S&&!S.lost&&!pzOn()?{...saved,...slotMeta(S,saved.tier)}:saved;
  const blocked=CLOUD.syncing||CLOUD.offline||slotBusy(id);
  const local=UI.confirm===cloudResolveKey(c,'local'),remote=UI.confirm===cloudResolveKey(c,'cloud');
  cloudDialog('conflict',tr('cloud.conflict_title'),`
    ${cloudNotice()}
    <p class="note">${tr('cloud.conflict_desc')}</p>
    <div class="ccmp">${cloudSaveCard(loc,false)}${cloudSaveCard(c.cloud,true)}</div>
    ${btn(tr('cloud.conflict_keep_both'),'cloudResolve',{choice:'both'},'big',blocked)}
    <details${local||remote?' open':''}><summary>${tr('cloud.more_actions')}</summary>
      ${local||remote?cloudConfirmHtml(local?tr('entry.replace_remote',{rev:c.cloud.rev}):tr('entry.replace_local',{rev:c.cloud.rev})):''}
      <div class="btns">
      ${btn(tr('cloud.conflict_use_local'),'cloudResolve',{choice:'local'},'ghost',blocked)}
      ${btn(tr('cloud.conflict_use_cloud'),'cloudResolve',{choice:'cloud'},'ghost',blocked)}
    </div></details>
    ${btn(tr('common.back'),'cloudDetailOpen',{id},'ghost sm')}`,`${tr('cloud.conflict_eyebrow')} · @${esc(CLOUD.user.username)}`);
}
function cloudSnapsModal(){
  const id=CLOUD.snapsFor;
  if(!id||!CLOUD.user){cloudListModal();return;}
  const rem=cloudSlotFind(id),loc=slotIdx().find(x=>x.id===id);
  const blocked=CLOUD.syncing||CLOUD.offline,other=loc&&cloudSlotOwner(id)==='other';
  const list=CLOUD.snapsLoading?`<p class="note" role="status">${tr('cloud.snaps_loading')}</p>`:
    CLOUD.snaps?.length?CLOUD.snaps.map(sn=>`<div class="ccard">
      <div class="cl-kicker">v${sn.rev} ${sn.rev===rem?.rev?`· ${tr('cloud.latest')}`:''}${sn.branchVersion?' · '+esc(sn.branchVersion):''}</div>
      <b>${esc(sn.name||rem?.name||tr('common.unnamed_network'))}</b>
      <div class="meta">${cloudSaveInfo(sn)} · ${slotSize(sn.sizeBytes)}${sn.createdAt?' · '+slotAgo(sn.createdAt):''}</div>
      ${UI.confirm==='snap:'+CLOUD.user.id+':'+id+':'+sn.rev?cloudConfirmHtml(tr('cloud.restore_confirm',{rev:sn.rev})):''}
      <div class="btns">
        ${btn(tr('cloud.restore_new'),'cloudSnapRestore',{id,rev:sn.rev,asNew:1},'sm',blocked)}
        ${btn(tr('cloud.restore_here'),'cloudSnapRestore',{id,rev:sn.rev,asNew:0},'ghost sm',blocked||other||slotBusy(id))}
      </div></div>`).join(''):
    CLOUD.lastErr?btn(tr('common.try_again'),'cloudSnaps',{id},'ghost',blocked):`<p class="note">${tr('cloud.snaps_empty')}</p>`;
  cloudDialog('snaps',esc(rem?.name||loc?.name||tr('common.unnamed_network')),`
    ${cloudNotice()}<p class="note">${tr('cloud.snapshots_desc')}</p>
    ${list}${btn(tr('common.back'),'cloudDetailOpen',{id},'ghost')}`,tr('cloud.snapshots_eyebrow'));
}
