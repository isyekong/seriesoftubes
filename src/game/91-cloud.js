/* ================= CLOUD SAVES & ACCOUNT (Phase 1) =================
   Optional account & cloud save sync backed by same-origin Cloudflare Worker (/api/*) + D1 + R2.
   Offline play stays completely unchanged; when signed in, saves auto-sync with throttling (90s or 15 game days,
   plus on tab hide / leaving a network), detect conflicts via optimistic revision locking, and retain up to 5
   server-side snapshots per slot for one-click rollback. */
const CLOUD_META_K='sot-cloud-meta',CLOUD_AUTO_K='sot-cloud-auto';
const CLOUD_AUTO_MS=90000,CLOUD_AUTO_DAYS=15;
const CLOUD={
  ready:false,configured:true,user:null,slots:[],
  syncing:false,syncSlot:null,lastErr:'',authErr:'',authTab:'login',
  auto:(()=>{try{return localStorage.getItem(CLOUD_AUTO_K)!=='0';}catch(e){return true;}})(),
  conflict:null,snaps:null,snapsFor:null,snapsLoading:false,
  lastAutoAt:Date.now(),lastAutoDay:{},inFlight:new Map(),queued:new Map(),view:null,
};
const cloudMetaLoad=()=>{try{const j=JSON.parse(localStorage.getItem(CLOUD_META_K)||'{}');return j&&typeof j==='object'&&!Array.isArray(j)?j:{};}catch(e){return {};}};
const cloudMetaSave=m=>{try{localStorage.setItem(CLOUD_META_K,JSON.stringify(m));}catch(e){}};
function cloudSlotMeta(id){const m=cloudMetaLoad()[id];return m&&CLOUD.user&&m.userId===CLOUD.user.id?m:null;}
function cloudSlotMetaSet(id,v){const m=cloudMetaLoad();if(v)m[id]=v;else delete m[id];cloudMetaSave(m);}
function cloudSetAuto(on){CLOUD.auto=!!on;try{localStorage.setItem(CLOUD_AUTO_K,on?'1':'0');}catch(e){}}
const cloudErrText=code=>({
  cloud_not_configured:tr('cloud.err_not_configured'),
  invalid_username:tr('cloud.err_invalid_username'),
  invalid_password:tr('cloud.err_invalid_password'),
  username_taken:tr('cloud.err_username_taken'),
  invalid_credentials:tr('cloud.err_invalid_credentials'),
  unauthorized:tr('cloud.err_unauthorized'),
  rate_limited:tr('cloud.err_rate_limited'),
  save_too_large:tr('cloud.err_save_too_large'),
  slot_limit_reached:tr('cloud.err_slot_limit'),
  conflict:tr('cloud.err_conflict'),
  not_found:tr('cloud.err_not_found'),
  network:tr('cloud.err_network'),
}[code]||tr('cloud.err_generic'));

function cloudB64Url(str){
  const u=new TextEncoder().encode(str);let s='';
  for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function cloudSha256(bytes){
  if(typeof crypto!=='undefined'&&crypto.subtle&&typeof crypto.subtle.digest==='function'){
    const d=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(d),b=>b.toString(16).padStart(2,'0')).join('');
  }
  return null;
}
async function cloudGzipBytes(txt){
  const bytes=new TextEncoder().encode(txt);
  if(!gzOk())return null;
  const gz=await gzPipe(bytes,new CompressionStream('gzip'));
  const sha=await cloudSha256(bytes);
  return {gz,sha};
}
async function cloudGunzipBytes(buf){
  const u=buf instanceof Uint8Array?buf:new Uint8Array(buf);
  if(u.length>=2&&u[0]===0x1f&&u[1]===0x8b){
    if(!gzOk())throw new Error('no_gzip');
    return new TextDecoder().decode(await gzPipe(u,new DecompressionStream('gzip')));
  }
  return new TextDecoder().decode(u);
}
async function cloudApi(path,opts={}){
  if(typeof fetch!=='function')return {ok:false,status:0,data:{error:'network'}};
  try{
    const r=await fetch(path,{credentials:'same-origin',...opts});
    const ct=r.headers.get('content-type')||'';
    const data=ct.includes('application/json')?await r.json().catch(()=>({})):{};
    return {ok:r.ok,status:r.status,data,headers:r.headers};
  }catch(e){return {ok:false,status:0,data:{error:'network'}};}
}
function cloudRefreshUi(){
  slotRefresh();
  const bar=$('cloudTitleBar');
  if(bar&&typeof cloudTitleBarInner==='function')bar.innerHTML=cloudTitleBarInner();
  if(!$('modal').hidden&&CLOUD.view&&CLOUD.view!=='pw'&&!(CLOUD.view==='main'&&!CLOUD.user&&CLOUD.ready)&&typeof cloudRenderView==='function')cloudRenderView();
}
function cloudBoot(){
  if(window.__TUBES_TEST__&&!window.__TUBES_CLOUD_TEST__)return Promise.resolve();
  return cloudApi('/api/auth/me').then(r=>{
    CLOUD.ready=true;
    if(!r.ok){CLOUD.configured=r.status!==503&&r.status!==404;cloudRefreshUi();return;}
    CLOUD.configured=r.data.configured!==false;
    CLOUD.user=r.data.user||null;
    cloudRefreshUi();
    if(CLOUD.user)return cloudFetchSlots();
  });
}
async function cloudFetchSlots(){
  if(!CLOUD.user)return [];
  const r=await cloudApi('/api/saves');
  if(r.status===401){CLOUD.user=null;CLOUD.slots=[];cloudRefreshUi();return [];}
  if(!r.ok)return CLOUD.slots;
  CLOUD.slots=Array.isArray(r.data.slots)?r.data.slots:[];
  cloudRefreshUi();
  return CLOUD.slots;
}
function cloudSlotFind(id){return CLOUD.slots.find(x=>x.slotId===id)||null;}
function cloudUpsertSlot(s){if(!s||!s.slotId)return;CLOUD.slots=[s,...CLOUD.slots.filter(x=>x.slotId!==s.slotId)].sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));}
function cloudSlotState(id){
  if(!CLOUD.user)return 'guest';
  const loc=slotIdx().find(x=>x.id===id),rem=cloudSlotFind(id),meta=cloudSlotMeta(id);
  if(CLOUD.conflict&&CLOUD.conflict.slotId===id)return 'conflict';
  if(CLOUD.syncSlot===id)return 'syncing';
  if(!loc&&rem)return 'cloud_only';
  if(loc&&!rem)return 'local_only';
  if(!loc&&!rem)return 'none';
  if(!meta)return 'conflict';
  const localDirty=loc.at&&meta.syncedAt&&loc.at>meta.syncedAt+1500;
  const remoteNewer=rem.rev>meta.rev;
  if(remoteNewer&&localDirty)return 'conflict';
  if(remoteNewer)return 'cloud_newer';
  if(localDirty)return 'pending';
  return 'synced';
}
async function cloudReadLocalJson(id){
  if(id===UI.slot&&S&&!S.lost&&!pzOn()){
    let tier=null;try{tier=tierLabel();}catch(e){}
    const obj=packSave(S);delete obj.sv;
    return {txt:JSON.stringify(obj),meta:{...slotMeta(S,tier),gameVersion:APP_VERSION,branchVersion:APP_BRANCH&&!APP_BRANCH.startsWith('__')?APP_BRANCH:''}};
  }
  const raw=slotRaw(id);if(!raw)return null;
  const txt0=raw.startsWith(GZ)?await gunzip(raw):raw;
  const s=JSON.parse(txt0);if(!s||s.v!==1||s.lost)return null;
  delete s.sv;
  const e=slotIdx().find(x=>x.id===id);
  return {txt:JSON.stringify(s),meta:{...slotMeta(s,e&&e.tier||null),gameVersion:APP_VERSION,branchVersion:APP_BRANCH&&!APP_BRANCH.startsWith('__')?APP_BRANCH:''}};
}
async function cloudUpload(id,opts={}){
  if(!CLOUD.user||!CLOUD.configured||!slotOkId(id))return {ok:false,error:'unauthorized'};
  if(CLOUD.inFlight.has(id)){
    const prev=CLOUD.queued.get(id);
    if(prev){
      prev.opts.manual=prev.opts.manual||!!opts.manual;
      prev.opts.force=prev.opts.force||!!opts.force;
      prev.opts.keepalive=prev.opts.keepalive||!!opts.keepalive;
      return prev.promise;
    }
    const qOpts={...opts};
    const qPromise=CLOUD.inFlight.get(id).then(r=>{
      CLOUD.queued.delete(id);
      if(r&&r.conflict&&!qOpts.force)return r;
      return cloudUpload(id,qOpts);
    });
    CLOUD.queued.set(id,{opts:qOpts,promise:qPromise});
    return qPromise;
  }
  const run=(async()=>{
    CLOUD.syncing=true;CLOUD.syncSlot=id;CLOUD.lastErr='';cloudRefreshUi();
    try{
      const loc=await cloudReadLocalJson(id);
      if(!loc)return {ok:false,error:'not_found'};
      const packed=await cloudGzipBytes(loc.txt);
      if(!packed)return {ok:false,error:'network'};
      const meta0=cloudSlotMeta(id);
      const rem=cloudSlotFind(id);
      // Skip identical uploads during automatic sync
      if(!opts.force&&meta0&&meta0.sha256===packed.sha&&rem&&rem.rev===meta0.rev){
        CLOUD.lastAutoAt=Date.now();CLOUD.lastAutoDay[id]=loc.meta.day;
        if(opts.manual)toast(tr('cloud.already_up_to_date'),'good');
        return {ok:true,unchanged:true,slot:rem};
      }
      const expectedRev=opts.force?null:(meta0?meta0.rev:(rem?0:0));
      const hdrMeta={...loc.meta,expectedRev,force:!!opts.force,sha256:packed.sha};
      const reqOpts={
        method:'PUT',
        headers:{'Content-Type':'application/gzip','X-Sot-Meta':cloudB64Url(JSON.stringify(hdrMeta))},
        body:packed.gz,
      };
      if(opts.keepalive&&packed.gz.byteLength<=60000)reqOpts.keepalive=true;
      const r=await cloudApi(`/api/saves/${encodeURIComponent(id)}`,reqOpts);
      if(r.status===401){CLOUD.user=null;CLOUD.slots=[];if(opts.manual)toast(tr('cloud.err_unauthorized'),'bad');return {ok:false,error:'unauthorized'};}
      if(r.status===409&&r.data&&r.data.cloud){
        cloudUpsertSlot(r.data.cloud);
        CLOUD.conflict={slotId:id,cloud:r.data.cloud,local:{...loc.meta,at:(slotIdx().find(x=>x.id===id)||{}).at||Date.now()}};
        if(opts.manual)cloudConflictModal();
        else toast(tr('cloud.conflict_toast',{name:esc(loc.meta.name||tr('common.unnamed_network'))}),'bad',[{l:tr('cloud.resolve_conflict'),act:'cloudConflictOpen',args:{}}]);
        return {ok:false,conflict:true,cloud:r.data.cloud};
      }
      if(!r.ok){
        CLOUD.lastErr=cloudErrText(r.data&&r.data.error);
        if(opts.manual)toast(CLOUD.lastErr,'bad');
        return {ok:false,error:r.data&&r.data.error||'error'};
      }
      const sl=r.data.slot;
      if(sl){
        cloudUpsertSlot(sl);
        cloudSlotMetaSet(id,{rev:sl.rev,sha256:sl.sha256,syncedAt:Date.now(),userId:CLOUD.user.id});
      }
      if(CLOUD.conflict&&CLOUD.conflict.slotId===id)CLOUD.conflict=null;
      CLOUD.lastAutoAt=Date.now();CLOUD.lastAutoDay[id]=loc.meta.day;
      if(opts.manual)toast(tr('cloud.synced_toast',{name:esc(loc.meta.name||tr('common.unnamed_network'))}),'good');
      return {ok:true,slot:sl,unchanged:!!r.data.unchanged};
    }catch(e){
      CLOUD.lastErr=tr('cloud.err_network');
      if(opts.manual)toast(CLOUD.lastErr,'bad');
      return {ok:false,error:'network'};
    }finally{
      CLOUD.inFlight.delete(id);
      if(!CLOUD.inFlight.size){CLOUD.syncing=false;CLOUD.syncSlot=null;}
      cloudRefreshUi();
    }
  })();
  CLOUD.inFlight.set(id,run);
  return run;
}
function cloudOnLocalWrite(id,day){
  if(!CLOUD.user||!CLOUD.configured||!CLOUD.auto||!slotOkId(id))return;
  if(CLOUD.conflict&&CLOUD.conflict.slotId===id)return;
  if(CLOUD.inFlight.has(id))return;
  const now=Date.now(),meta=cloudSlotMeta(id),lastDay=CLOUD.lastAutoDay[id];
  const due=!meta?(now-CLOUD.lastAutoAt>=15000):(now-CLOUD.lastAutoAt>=CLOUD_AUTO_MS||(lastDay!==undefined&&Math.abs((day||0)-lastDay)>=CLOUD_AUTO_DAYS));
  if(due)cloudUpload(id,{manual:false});
}
function cloudFlush(id,keepalive){
  if(!CLOUD.user||!CLOUD.configured||!CLOUD.auto||!slotOkId(id))return;
  if(CLOUD.conflict&&CLOUD.conflict.slotId===id)return;
  cloudUpload(id,{manual:false,keepalive:!!keepalive});
}
function cloudOnPageHide(){
  const id=UI.slot;
  if(id&&S&&!S.lost&&!pzOn())cloudFlush(id,true);
}
async function cloudDownload(slotId,opts={}){
  if(!CLOUD.user||!CLOUD.configured||!slotOkId(slotId))return {ok:false,error:'unauthorized'};
  CLOUD.syncing=true;CLOUD.syncSlot=slotId;CLOUD.lastErr='';cloudRefreshUi();
  try{
    const qs=opts.rev?`?rev=${encodeURIComponent(opts.rev)}`:'';
    const r=await fetch(`/api/saves/${encodeURIComponent(slotId)}${qs}`,{credentials:'same-origin'});
    if(r.status===401){CLOUD.user=null;CLOUD.slots=[];toast(tr('cloud.err_unauthorized'),'bad');return {ok:false,error:'unauthorized'};}
    if(!r.ok){
      const d=await r.json().catch(()=>({}));
      const msg=cloudErrText(d.error);toast(msg,'bad');return {ok:false,error:d.error||'error'};
    }
    const buf=await r.arrayBuffer();
    const txt=await cloudGunzipBytes(buf);
    const s=JSON.parse(txt);
    if(!s||typeof s!=='object'||s.v!==1||typeof s.day!=='number'||!s.pops||typeof s.pops!=='object'||!Array.isArray(s.links)||s.lost){
      toast(tr('game_and_settings.import_failed_that_save_is_damaged'),'bad');return {ok:false,error:'corrupt'};
    }
    for(const c of Object.keys(s.pops))if(!isCity(c)){toast(tr('save.that_save_has_a_pop_in',{city:esc(String(c).slice(0,12))}),'bad');return {ok:false,error:'bad_city'};}
    if(typeof fedArrive==='function')fedArrive(s);
    const respRev=Number(r.headers.get('x-sot-rev')||0);
    const respSha=r.headers.get('x-sot-sha256')||'';
    const localId=opts.asNew?slotRid():slotId;
    const cleanTxt=JSON.stringify(packSave(s));
    const seq=(SLOT.sq[localId]||0)+1;
    const stamped=slotStamp(cleanTxt,seq);
    const toStore=gzOk()&&stamped.length>=GZ_BG?await gzip(stamped):stamped;
    try{localStorage.setItem(SLOT_K+localId,toStore);}catch(e){saveErr(e,s);return {ok:false,error:'quota'};}
    SLOT.sq[localId]=seq;SLOT.txt[localId]=cleanTxt;SLOT.day[localId]=s.day;SLOT.no.delete(localId);
    const list=slotIdx(),ent=list.find(x=>x.id===localId),rem=cloudSlotFind(slotId);
    const e=ent||{id:localId};if(!ent)list.push(e);
    Object.assign(e,slotClean({...e,...slotMeta(s,rem&&rem.tier||e.tier||null),seq,at:Date.now(),size:toStore.length,gz:toStore.startsWith(GZ),broken:false}));
    slotIdxPut(list);
    if(!opts.asNew){
      const latestRev=rem?rem.rev:respRev;
      // If restoring an older snapshot into the same slot, point expectedRev at latest cloud rev so next sync advances cleanly.
      cloudSlotMetaSet(localId,{rev:latestRev||respRev,sha256:opts.rev?'':respSha,syncedAt:opts.rev?0:Date.now(),userId:CLOUD.user.id});
      if(CLOUD.conflict&&CLOUD.conflict.slotId===slotId)CLOUD.conflict=null;
    }
    if(localId===UI.slot&&S&&UI.started&&!pzOn()){
      S=migrate(s);compute();slotIn(localId,{seq});gameResume();
    }else if(opts.openAfter){
      slotOpen(localId,true);
    }else if(!UI.started){
      showTitle();
    }
    toast(opts.asNew?tr('cloud.saved_as_new_toast',{name:esc(s.name||tr('common.unnamed_network'))}):opts.rev?tr('cloud.snapshot_restored_toast',{rev:opts.rev}):tr('cloud.downloaded_toast',{name:esc(s.name||tr('common.unnamed_network'))}),'good');
    return {ok:true,localId};
  }catch(e){
    toast(tr('cloud.err_network'),'bad');return {ok:false,error:'network'};
  }finally{
    CLOUD.syncing=false;CLOUD.syncSlot=null;cloudRefreshUi();
  }
}
async function cloudLoadSnapshots(slotId){
  if(!CLOUD.user||!slotOkId(slotId))return [];
  CLOUD.snapsFor=slotId;CLOUD.snapsLoading=true;CLOUD.snaps=[];cloudSnapsModal();
  const r=await cloudApi(`/api/saves/${encodeURIComponent(slotId)}/snapshots`);
  CLOUD.snapsLoading=false;
  if(r.ok&&Array.isArray(r.data.snapshots))CLOUD.snaps=r.data.snapshots;
  else CLOUD.snaps=[];
  cloudSnapsModal();
  return CLOUD.snaps;
}
async function cloudDeleteRemote(slotId){
  if(!CLOUD.user||!slotOkId(slotId))return {ok:false};
  const r=await cloudApi(`/api/saves/${encodeURIComponent(slotId)}`,{method:'DELETE'});
  if(!r.ok){toast(cloudErrText(r.data&&r.data.error),'bad');return {ok:false};}
  CLOUD.slots=CLOUD.slots.filter(x=>x.slotId!==slotId);
  cloudSlotMetaSet(slotId,null);
  if(CLOUD.conflict&&CLOUD.conflict.slotId===slotId)CLOUD.conflict=null;
  toast(tr('cloud.deleted_remote_toast'),'good');
  cloudRefreshUi();
  return {ok:true};
}
async function cloudSyncAll(manual){
  if(!CLOUD.user||!CLOUD.configured)return;
  await cloudFetchSlots();
  const ids=slotIdx().filter(e=>!e.broken).map(e=>e.id);
  let conflicts=0,synced=0;
  for(const id of ids){
    const st=cloudSlotState(id);
    if(st==='local_only'||st==='pending'||(manual&&st!=='cloud_only')){
      const r=await cloudUpload(id,{manual:false});
      if(r.conflict)conflicts++;else if(r.ok)synced++;
    }
  }
  await cloudFetchSlots();
  if(manual){
    if(conflicts&&CLOUD.conflict)cloudConflictModal();
    else toast(tr('cloud.sync_all_done',{n:synced}),'good');
  }
}
