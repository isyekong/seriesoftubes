// The menu and HUD describe the current network only. A failed bulk upload of a different
// network, for example, must not put a red warning on a save that is already synced.
const CLOUD_HUD={
  guest:[()=>tr('cloud.st_guest'),'M13.9 10a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0M12 17c.5-4 7.5-4 8 0'],
  loading:[()=>tr('fedui.loading'),'M11 14h.1M16 14h.1M21 14h.1'],
  local_only:[()=>tr('cloud.st_local_only'),'M12 9h6l2 2v6h-8zM15 14h2v3h-2z'],
  unlinked:[()=>tr('cloud.st_unlinked'),'M12 13h8M16 9v8'],
  paused:[()=>tr('cloud.st_paused'),'M13.5 10v7M18.5 10v7'],
  offline:[()=>tr('fedui.offline'),'M7 3l18 19'],
  syncing:[()=>tr('cloud.st_syncing'),'M11 13a5 5 0 0 1 9-2l-3 .5M21 14a5 5 0 0 1-9 2l3-.5'],
  pending:[()=>tr('cloud.st_pending'),'M12 13l4-4 4 4M16 9v9'],
  cloud_newer:[()=>tr('cloud.st_cloud_newer'),'M12 13l4 4 4-4M16 17V8'],
  conflict:[()=>tr('cloud.st_conflict'),'M16 8v5M16 17v.1'],
  error:[()=>tr('cloud.st_error'),'M12 9l8 8m0-8-8 8'],
  synced:[()=>tr('cloud.st_synced'),'M11 13l4 4 6-7']
};
function cloudCurrentSave(){
  const id=UI.slot,code=CLOUD.uploadErrors.get(id);
  let state;
  if(!CLOUD.configured)state='local_only';
  else if(CLOUD.loading)state='loading';
  else if(CLOUD.offline)state='offline';
  else if(!CLOUD.user)state='guest';
  else if(id&&(CLOUD.syncSlot===id||CLOUD.inFlight.has(id)||CLOUD.removing.has(id)||CLOUD.copying.has(id)))state='syncing';
  else{
    state=cloudSlotState(id);
    if(state==='none'||state==='cloud_only')state='local_only';
    if(code&&state!=='conflict'&&state!=='paused')state='error';
  }
  const label=CLOUD_HUD[state][0]();
  const detail=[tr('cloud.menu_title'),state==='guest'?tr('cloud.guest_hint'):label];
  if(state==='error')detail.push(cloudErrText(code));
  if(CLOUD.user&&CLOUD.auto)detail.push(tr('cloud.every_min',{m:CLOUD.intervalMin}));
  if(CLOUD.user&&!CLOUD.auto)detail.push(tr('cloud.auto_sync_label')+' '+tr('common.off'));
  return {id,state,label,detail:detail.join(' · ')};
}
// A normal HUD repaint need not touch storage. Cloud requests and local writes refresh
// explicitly, even when the simulation is paused. Rendering a different slot also refreshes.
let cloudHudSlot,cloudHudLang;
function cloudRenderHud(refresh=false){
  const b=$('hCloud');if(!b)return;
  const id=S&&UI.started&&!S.lost&&!pzOn()&&UI.slot;
  if(!id){b.hidden=true;return;}
  if(!refresh&&!b.hidden&&cloudHudSlot===id&&cloudHudLang===LANG)return;
  cloudHudSlot=id;cloudHudLang=LANG;
  const {state,label,detail}=cloudCurrentSave();
  if(!b.hidden&&b.title===detail&&b.dataset.state===state)return;
  b.hidden=false;b.dataset.state=state;b.title=detail;b.setAttribute('aria-label',detail);
  $('hCloudMark').setAttribute('d',CLOUD_HUD[state][1]);
  if($('hCloudText').textContent!==label)announce(tr('cloud.menu_title')+' · '+label);
  $('hCloudText').textContent=label;
  if($('menuCloudState'))menuCloudRefresh();
  if(refresh&&!window.__TUBES_TEST__)fitHud();
}
