/* ================= CLOUD SAVES & ACCOUNT (Phase 1) =================
   Optional account & cloud save sync backed by same-origin Cloudflare Worker (/api/*) + D1 + R2.
   Offline play stays completely unchanged; when signed in, saves auto-sync with throttling (90s or 15 game days,
   plus on tab hide / leaving a network), detect conflicts via optimistic revision locking, and retain up to 5
   server-side snapshots per slot for one-click rollback. */
const CLOUD_META_K='sot-cloud-meta',CLOUD_AUTO_K='sot-cloud-auto';
const CLOUD_AUTO_MS=90000,CLOUD_AUTO_DAYS=15;
const CLOUD={
  ready:false,configured:true,user:null,quota:null,slots:[],
  syncing:false,syncSlot:null,lastErr:'',authErr:'',authTab:'login',authBusy:false,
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
  invalid_email:tr('cloud.err_invalid_email'),
  email_taken:tr('cloud.err_email_taken'),
  invalid_password:tr('cloud.err_invalid_password'),
  invalid_pow:tr('cloud.err_invalid_pow'),
  username_taken:tr('cloud.err_username_taken'),
  invalid_credentials:tr('cloud.err_invalid_credentials'),
  account_disabled:tr('cloud.err_account_disabled'),
  unauthorized:tr('cloud.err_unauthorized'),
  forbidden:tr('cloud.err_forbidden'),
  rate_limited:tr('cloud.err_rate_limited'),
  save_too_large:tr('cloud.err_save_too_large'),
  quota_exceeded:tr('cloud.err_quota_exceeded'),
  slot_limit_reached:tr('cloud.err_slot_limit'),
  conflict:tr('cloud.err_conflict'),
  not_found:tr('cloud.err_not_found'),
  network:tr('cloud.err_network'),
}[code]||tr('cloud.err_generic'));

const CLOUD_K256=new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
]);
const CLOUD_W256=new Uint32Array(64);
function cloudSha256Sync(bytes){
  const len=bytes.length,bitLen=len*8,padLen=((len+9+63)&~63);
  const buf=new Uint8Array(padLen);buf.set(bytes);buf[len]=0x80;
  const dv=new DataView(buf.buffer);
  dv.setUint32(padLen-8,Math.floor(bitLen/0x100000000),false);
  dv.setUint32(padLen-4,bitLen>>>0,false);
  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
  const W=CLOUD_W256,K=CLOUD_K256;
  for(let off=0;off<padLen;off+=64){
    for(let i=0;i<16;i++)W[i]=dv.getUint32(off+i*4,false);
    for(let i=16;i<64;i++){
      const w15=W[i-15],w2=W[i-2];
      const s0=((w15>>>7)|(w15<<25))^((w15>>>18)|(w15<<14))^(w15>>>3);
      const s1=((w2>>>17)|(w2<<15))^((w2>>>19)|(w2<<13))^(w2>>>10);
      W[i]=(W[i-16]+s0+W[i-7]+s1)>>>0;
    }
    let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
    for(let i=0;i<64;i++){
      const S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7));
      const ch=(e&f)^((~e)&g);
      const t1=(h+S1+ch+K[i]+W[i])>>>0;
      const S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10));
      const maj=(a&b)^(a&c)^(b&c);
      const t2=(S0+maj)>>>0;
      h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
    }
    h0=(h0+a)>>>0;h1=(h1+b)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0;h4=(h4+e)>>>0;h5=(h5+f)>>>0;h6=(h6+g)>>>0;h7=(h7+h)>>>0;
  }
  const out=new Uint8Array(32),odv=new DataView(out.buffer);
  odv.setUint32(0,h0,false);odv.setUint32(4,h1,false);odv.setUint32(8,h2,false);odv.setUint32(12,h3,false);
  odv.setUint32(16,h4,false);odv.setUint32(20,h5,false);odv.setUint32(24,h6,false);odv.setUint32(28,h7,false);
  return out;
}
function cloudHasZeroBits(u8,bits){
  let rem=bits;
  for(let i=0;i<u8.length&&rem>0;i++){
    if(rem>=8){if(u8[i]!==0)return false;rem-=8;}
    else{if((u8[i]&((0xff<<(8-rem))&0xff))!==0)return false;rem=0;}
  }
  return rem===0;
}
async function cloudSolvePow(salt,bits){
  const te=new TextEncoder();
  let n=0;
  while(n<20000000){
    const end=n+4096;
    for(;n<end;n++){
      const nonce=n.toString(36);
      if(cloudHasZeroBits(cloudSha256Sync(te.encode(`${salt}:${nonce}`)),bits))return nonce;
    }
    await new Promise(r=>setTimeout(r,0));
  }
  return null;
}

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
  return Array.from(cloudSha256Sync(bytes),b=>b.toString(16).padStart(2,'0')).join('');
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
    CLOUD.quota=r.data.quota||null;
    cloudRefreshUi();
    if(CLOUD.user)return cloudFetchSlots();
  });
}
async function cloudFetchSlots(){
  if(!CLOUD.user)return [];
  const r=await cloudApi('/api/saves');
  if(r.status===401){CLOUD.user=null;CLOUD.quota=null;CLOUD.slots=[];cloudRefreshUi();return [];}
  if(!r.ok)return CLOUD.slots;
  CLOUD.slots=Array.isArray(r.data.slots)?r.data.slots:[];
  if(r.data.quota)CLOUD.quota=r.data.quota;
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
      if(r.data.quota)CLOUD.quota=r.data.quota;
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
  if(r.data&&r.data.quota)CLOUD.quota=r.data.quota;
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
