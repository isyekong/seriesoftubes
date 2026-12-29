/* ================= CLOUD SAVES & ACCOUNT MODALS ================= */
function cloudBadgeHtml(st){
  if(st==='synced')return `<span class="ctag ok">☁️ ${tr('cloud.st_synced')}</span>`;
  if(st==='pending')return `<span class="ctag warn">☁️ ${tr('cloud.st_pending')}</span>`;
  if(st==='local_only')return `<span class="ctag muted">💾 ${tr('cloud.st_local_only')}</span>`;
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
function cloudOnlyRowsHtml(){
  if(!CLOUD.user||!CLOUD.slots.length)return '';
  const localIds=new Set(slotIdx().map(e=>e.id));
  const rem=CLOUD.slots.filter(s=>!localIds.has(s.slotId));
  if(!rem.length)return '';
  return rem.map(s=>{
    const nm=esc(s.name||tr('common.unnamed_network'));
    const bits=[s.asn?'AS'+s.asn:'',dateStr(s.day),s.tier||''].filter(Boolean).join(' · ');
    return `<div class="slot cloud-only" data-slot="${s.slotId}"><button class="slot-go" data-act="cloudPullOpen" data-args='{"id":"${s.slotId}"}'><i aria-hidden="true">${slotIcon(s)}</i><span class="sn">${cloudBadgeHtml('cloud_only')}<b>${nm}</b><small>${bits}</small></span><span class="sm"><em>${fmt$(s.cash)}</em><small>${s.updatedAt?slotAgo(s.updatedAt):''}</small></span></button><button class="slot-more" data-act="cloudSnaps" data-args='{"id":"${s.slotId}"}' aria-label="${tr('cloud.snapshots')}" title="${tr('cloud.snapshots')}">🕒</button></div>`;
  }).join('');
}
function cloudHasSlots(){return !!CLOUD.user&&CLOUD.slots.length>0;}
function cloudTitleBarInner(){
  if(!CLOUD.configured)return `<span class="cbar-txt">☁️ ${tr('cloud.title_guest')}</span>${btn(tr('cloud.manage_btn'),'cloudOpen',{},'ghost sm')}`;
  if(!CLOUD.user)return `<span class="cbar-txt">☁️ ${tr('cloud.guest_hint')}</span>${btn(tr('cloud.sign_in_btn'),'cloudOpen',{},'sm')}`;
  const st=CLOUD.conflict?cloudBadgeHtml('conflict'):CLOUD.syncing?cloudBadgeHtml('syncing'):cloudBadgeHtml('synced');
  return `<span class="cbar-txt"><b>☁️ ${esc(CLOUD.user.displayName)}</b> ${st}</span><span class="cbar-acts">${CLOUD.conflict?btn(tr('cloud.resolve_conflict'),'cloudConflictOpen',{},'pink sm'):btn(tr('cloud.sync_now'),'cloudSyncAll',{},'ghost sm')}${btn(tr('cloud.account_btn'),'cloudOpen',{},'ghost sm')}</span>`;
}
function cloudTitleBar(){return `<div class="cloud-bar" id="cloudTitleBar">${cloudTitleBarInner()}</div>`;}
function cloudMenuTile(){
  const lbl=CLOUD.user?`${tr('cloud.menu_title')} · ${esc(CLOUD.user.displayName.slice(0,10))}`:tr('cloud.menu_title');
  return `<button class="mtile" data-act="cloudOpen"><i aria-hidden="true">☁️</i><span>${lbl}</span></button>`;
}
function cloudRenderView(){
  if(CLOUD.view==='main')cloudModal(true);
  else if(CLOUD.view==='pw')cloudPwModal(true);
  else if(CLOUD.view==='conflict')cloudConflictModal(true);
  else if(CLOUD.view==='snaps')cloudSnapsModal(true);
}
function cloudModal(refresh){
  CLOUD.view='main';
  const closeAct=UI.started?'cloudClose':'cloudClose';
  if(!CLOUD.configured){
    openModal(`<div style="display:flex;align-items:center"><div class="grow"><div class="eyebrow">☁️ ${tr('cloud.eyebrow')}</div><h2 style="font-size:26px">${tr('cloud.title')}</h2></div><button class="x" data-act="${closeAct}" aria-label="${tr('common.close')}">×</button></div>
    <p class="why">${tr('cloud.not_configured_detail')}</p>
    <p class="note">${tr('cloud.not_configured_hint')}</p>
    <div class="btns" style="margin-top:12px">${btn(tr('common.close'),closeAct,{},'ghost big')}</div>`);
    return;
  }
  if(!CLOUD.user){
    const tab=CLOUD.authTab==='register'?'register':'login';
    const prevU=$('clUser')?$('clUser').value:'',prevE=$('clEmail')?$('clEmail').value:'',prevD=$('clDisp')?$('clDisp').value:'';
    openModal(`<div style="display:flex;align-items:center"><div class="grow"><div class="eyebrow">☁️ ${tr('cloud.eyebrow')}</div><h2 style="font-size:26px">${tr('cloud.auth_title')}</h2></div><button class="x" data-act="${closeAct}" aria-label="${tr('common.close')}">×</button></div>
    <p class="tagline">${tr('cloud.auth_desc')}</p>
    <div class="seg" style="margin:8px 0 12px">${segB(tr('cloud.tab_login'),'cloudAuthTab',{t:'login'},tab==='login')}${segB(tr('cloud.tab_register'),'cloudAuthTab',{t:'register'},tab==='register')}</div>
    ${CLOUD.authErr?`<p class="why" id="clErr">${esc(CLOUD.authErr)}</p>`:''}
    <div class="cform">
      <label class="f" for="clUser">${tr('cloud.username')}</label>
      <input class="t" id="clUser" maxlength="24" autocomplete="username" placeholder="${tr('cloud.username_ph')}" value="${esc(prevU)}">
      ${tab==='register'?`<label class="f" for="clEmail">${tr('cloud.email')}</label><input class="t" id="clEmail" type="email" maxlength="120" autocomplete="email" placeholder="${tr('cloud.email_ph')}" value="${esc(prevE)}"><label class="f" for="clDisp">${tr('cloud.display_name')}</label><input class="t" id="clDisp" maxlength="24" autocomplete="nickname" placeholder="${tr('cloud.display_name_ph')}" value="${esc(prevD)}">`:''}
      <label class="f" for="clPass">${tr('cloud.password')}</label>
      <input class="t" id="clPass" type="password" maxlength="128" autocomplete="${tab==='register'?'new-password':'current-password'}" placeholder="${tr('cloud.password_ph')}">
      ${tab==='register'?`<label class="f" for="clPass2">${tr('cloud.password_confirm')}</label><input class="t" id="clPass2" type="password" maxlength="128" autocomplete="new-password" placeholder="${tr('cloud.password_confirm_ph')}">`:''}
    </div>
    ${tab==='register'?`<p class="note" style="margin-top:8px">🛡️ ${tr('cloud.pow_hint')}</p>`:''}
    <div class="btns" style="margin-top:12px"><button class="b pink big" id="clSubmit" data-act="cloudAuthSubmit" data-args="{}"${CLOUD.authBusy?' disabled':''}>${CLOUD.authBusy?tr('cloud.pow_solving'):tab==='register'?tr('cloud.register_submit'):tr('cloud.login_submit')}</button>${btn(tr('common.cancel'),closeAct,{},'ghost big')}</div>`);
    if(!refresh){const u=$('clUser');if(u)u.focus();}
    for(const fid of ['clUser','clEmail','clDisp','clPass','clPass2']){const el=$(fid);if(el)el.addEventListener('keydown',e=>{if(e.key==='Enter')ACT.cloudAuthSubmit({});});}
    return;
  }
  const locals=slotByAt(slotIdx()),remMap=new Map(CLOUD.slots.map(s=>[s.slotId,s]));
  const ids=[...locals.map(e=>e.id),...CLOUD.slots.map(s=>s.slotId).filter(id=>!locals.some(e=>e.id===id))];
  const rows=ids.map(id=>{
    const loc=locals.find(e=>e.id===id),rem=remMap.get(id),st=cloudSlotState(id),src=loc||rem;
    const nm=esc(src.name||tr('common.unnamed_network'));
    const cur=id===UI.slot&&UI.started?` <span class="tag st on">${tr('cloud.current_slot')}</span>`:'';
    const metaBits=[src.asn?'AS'+src.asn:'',dateStr(src.day),fmt$(src.cash),rem?`v${rem.rev}`:'',rem&&rem.sizeBytes?slotSize(rem.sizeBytes):''].filter(Boolean).join(' · ');
    const acts=[];
    if(st==='conflict')acts.push(btn(tr('cloud.resolve_conflict'),'cloudConflictSlot',{id},'pink sm'));
    else if(loc)acts.push(btn(st==='synced'?tr('cloud.sync_btn'):tr('cloud.upload_btn'),'cloudSyncSlot',{id},st==='pending'||st==='local_only'?'pink sm':'ghost sm',CLOUD.syncing));
    if(rem&&(st==='cloud_only'||st==='cloud_newer'))acts.push(btn(st==='cloud_only'?tr('cloud.download_play'):tr('cloud.pull_btn'),'cloudPullOpen',{id},'sm',CLOUD.syncing));
    if(rem)acts.push(btn(`${tr('cloud.snapshots')}${rem.snapCount?` (${rem.snapCount})`:''}`,'cloudSnaps',{id},'ghost sm'));
    if(rem)acts.push(btn(tr('cloud.delete_cloud'),'cloudDelAsk',{id},'ghost sm'));
    return `<div class="cslot"><div class="cslot-hd"><div class="grow"><div class="nm">${slotIcon(src)} ${nm}${cur} ${cloudBadgeHtml(st)}</div><div class="meta">${metaBits}</div></div></div><div class="btns" style="margin-top:6px">${acts.join('')}</div></div>`;
  }).join('');
  const cfSz=n=>{const b=Number(n||0);return b<=0?'0 B':b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':(b%1048576===0?(b/1048576):+(b/1048576).toFixed(1))+' MB';};
  const q=CLOUD.quota||{usedBytes:0,maxBytes:64*1024*1024,maxSaveBytes:8*1024*1024};
  const qPct=Math.min(100,Math.round(((q.usedBytes||0)/(q.maxBytes||64*1024*1024))*100));
  const qCls=qPct>=90?'bad':qPct>=70?'warn':'';
  const admBtn=CLOUD.user.isAdmin?btn(`🛡️ ${tr('cloud.admin_btn')}`,'cloudAdmin',{},'sm'):'';
  openModal(`<div style="display:flex;align-items:center"><div class="grow"><div class="eyebrow">☁️ ${tr('cloud.eyebrow')} · <span class="nocase">@${esc(CLOUD.user.username)}${CLOUD.user.email?' · '+esc(CLOUD.user.email):''}</span></div><h2 style="font-size:26px">${esc(CLOUD.user.displayName)}</h2></div><button class="x" data-act="${closeAct}" aria-label="${tr('common.close')}">×</button></div>
  ${CLOUD.lastErr?`<p class="why">${esc(CLOUD.lastErr)}</p>`:''}
  <div class="cquota"><div class="cquota-hd"><span>${tr('cloud.quota_label')}</span><span class="num">${cfSz(q.usedBytes||0)} / ${cfSz(q.maxBytes||64*1024*1024)} · ${tr('cloud.max_file_label',{size:cfSz(q.maxSaveBytes||8*1024*1024)})}</span></div><div class="cquota-bar ${qCls}"><i style="width:${qPct}%"></i></div></div>
  <div class="setline" style="margin:8px 0"><div class="setl"><span>${tr('cloud.auto_sync_label')}</span><small>${tr('cloud.auto_sync_desc')}</small></div><div class="seg">${segB(tr('common.on'),'cloudAuto',{v:1},CLOUD.auto)}${segB(tr('common.off'),'cloudAuto',{v:0},!CLOUD.auto)}</div></div>
  <div class="btns" style="margin:8px 0">${UI.slot&&S&&!S.lost&&!pzOn()?btn(tr('cloud.sync_current'),'cloudSyncSlot',{id:UI.slot},'pink sm',CLOUD.syncing):''}${btn(tr('cloud.sync_all'),'cloudSyncAll',{},'sm',CLOUD.syncing)}${admBtn}${btn(tr('cloud.change_pw'),'cloudPwOpen',{},'ghost sm')}${btn(tr('cloud.logout'),'cloudLogout',{},'ghost sm')}</div>
  <h3 style="margin-top:12px">${tr('cloud.slots_heading',{n:ids.length})}</h3>
  ${rows||`<p class="note">${tr('cloud.no_slots')}</p>`}
  <div class="btns" style="margin-top:12px">${btn(tr('common.close'),closeAct,{},'ghost big')}</div>`);
}
function cloudPwModal(){
  CLOUD.view='pw';
  openModal(`<div style="display:flex;align-items:center"><div class="grow"><div class="eyebrow">☁️ <span class="nocase">@${esc(CLOUD.user&&CLOUD.user.username||'')}</span></div><h2 style="font-size:26px">${tr('cloud.change_pw')}</h2></div><button class="x" data-act="cloudOpen" aria-label="${tr('common.close')}">×</button></div>
  ${CLOUD.authErr?`<p class="why">${esc(CLOUD.authErr)}</p>`:''}
  <div class="cform">
    <label class="f" for="clCurPw">${tr('cloud.current_pw')}</label>
    <input class="t" id="clCurPw" type="password" maxlength="128" autocomplete="current-password">
    <label class="f" for="clNewPw">${tr('cloud.new_pw')}</label>
    <input class="t" id="clNewPw" type="password" maxlength="128" autocomplete="new-password" placeholder="${tr('cloud.password_ph')}">
    <label class="f" for="clNewPw2">${tr('cloud.password_confirm')}</label>
    <input class="t" id="clNewPw2" type="password" maxlength="128" autocomplete="new-password">
  </div>
  <div class="btns" style="margin-top:12px">${btn(tr('cloud.save_pw'),'cloudPwSubmit',{},'pink big')}${btn(tr('common.back'),'cloudOpen',{},'ghost big')}</div>`);
  for(const fid of ['clCurPw','clNewPw','clNewPw2']){const el=$(fid);if(el)el.addEventListener('keydown',e=>{if(e.key==='Enter')ACT.cloudPwSubmit({});});}
}
function cloudConflictModal(){
  const c=CLOUD.conflict;if(!c){cloudModal();return;}
  CLOUD.view='conflict';
  const loc=c.local||slotIdx().find(x=>x.id===c.slotId)||{};
  const rem=c.cloud||{};
  openModal(`<div style="display:flex;align-items:center"><div class="grow"><div class="eyebrow">⚠️ ${tr('cloud.conflict_eyebrow')}</div><h2 style="font-size:26px">${tr('cloud.conflict_title')}</h2></div><button class="x" data-act="cloudOpen" aria-label="${tr('common.close')}">×</button></div>
  <p class="tagline">${tr('cloud.conflict_desc')}</p>
  <div class="ccmp">
    <div class="ccard">
      <div class="eyebrow">💻 ${tr('cloud.side_local')}</div>
      <b>${esc(loc.name||tr('common.unnamed_network'))}</b>
      <div class="meta">${dateStr(loc.day||0)} · ${fmt$(loc.cash||0)}</div>
      <div class="meta">${loc.at?slotAgo(loc.at):''}</div>
    </div>
    <div class="ccard">
      <div class="eyebrow">☁️ ${tr('cloud.side_cloud')} · <span class="nocase">v${rem.rev||1}</span></div>
      <b>${esc(rem.name||tr('common.unnamed_network'))}</b>
      <div class="meta">${dateStr(rem.day||0)} · ${fmt$(rem.cash||0)}</div>
      <div class="meta">${rem.updatedAt?slotAgo(rem.updatedAt):''}</div>
    </div>
  </div>
  <div class="menu-list" style="margin-top:12px">
    ${btn(tr('cloud.conflict_use_local'),'cloudResolve',{choice:'local'},'pink big')}
    ${btn(tr('cloud.conflict_use_cloud'),'cloudResolve',{choice:'cloud'},'big')}
    ${btn(tr('cloud.conflict_keep_both'),'cloudResolve',{choice:'both'},'ghost big')}
  </div>`);
}
function cloudSnapsModal(){
  const id=CLOUD.snapsFor;if(!id){cloudModal();return;}
  CLOUD.view='snaps';
  const rem=cloudSlotFind(id),loc=slotIdx().find(x=>x.id===id);
  const nm=esc((rem&&rem.name)||(loc&&loc.name)||tr('common.unnamed_network'));
  const list=CLOUD.snapsLoading?`<p class="note">${tr('cloud.snaps_loading')}</p>`:(!CLOUD.snaps||!CLOUD.snaps.length)?`<p class="note">${tr('cloud.snaps_empty')}</p>`:
    CLOUD.snaps.map((sn,idx)=>`<div class="cslot"><div class="cslot-hd"><div class="grow"><div class="nm"><b>v${sn.rev}</b>${idx===0?` <span class="tag st on">${tr('cloud.latest')}</span>`:''} · ${esc(sn.name||nm)}</div><div class="meta">${dateStr(sn.day)} · ${fmt$(sn.cash)} · ${slotSize(sn.sizeBytes)}${sn.branchVersion?' · '+esc(sn.branchVersion):''}${sn.createdAt?' · '+slotAgo(sn.createdAt):''}</div></div></div><div class="btns" style="margin-top:6px">${btn(tr('cloud.restore_here'),'cloudSnapRestore',{id,rev:sn.rev,asNew:0},'sm')}${btn(tr('cloud.restore_new'),'cloudSnapRestore',{id,rev:sn.rev,asNew:1},'ghost sm')}</div></div>`).join('');
  openModal(`<div style="display:flex;align-items:center"><div class="grow"><div class="eyebrow">🕒 ${tr('cloud.snapshots_eyebrow')}</div><h2 style="font-size:26px">${nm}</h2></div><button class="x" data-act="cloudOpen" aria-label="${tr('common.close')}">×</button></div>
  <p class="tagline">${tr('cloud.snapshots_desc')}</p>
  ${list}
  <div class="btns" style="margin-top:12px">${btn(tr('common.back'),'cloudOpen',{},'ghost big')}</div>`);
}
