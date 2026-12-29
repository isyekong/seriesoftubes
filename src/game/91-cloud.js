/* ================= CLOUD SAVES & ACCOUNT (Phase 1) =================
   Optional account & cloud save sync backed by same-origin Cloudflare Worker (/api/*) + D1 + R2.
   Offline play stays completely unchanged; when signed in, saves auto-sync with throttling (90s or 15 game days,
   plus on tab hide / leaving a network), detect conflicts via optimistic revision locking, and retain up to 5
   server-side snapshots per slot for one-click rollback. */
const CLOUD_META_K='sot-cloud-meta',CLOUD_AUTO_K='sot-cloud-auto';
const CLOUD_AUTO_MS=90000,CLOUD_AUTO_DAYS=15;
const CLOUD={
  ready:false,loading:false,offline:false,configured:true,user:null,quota:null,slots:[],
  epoch:0,abort:null,boot:null,listRev:0,removing:new Set(),copying:new Set(),batch:false,
  syncing:false,syncSlot:null,lastErr:'',authErr:'',authTab:'login',authBusy:false,
  uploadErrors:new Map(),
  auto:(()=>{try{return localStorage.getItem(CLOUD_AUTO_K)!=='0';}catch(e){return true;}})(),
  conflict:null,snaps:null,snapsFor:null,snapsLoading:false,
  lastAutoAt:Date.now(),lastAutoDay:{},inFlight:new Map(),queued:new Map(),view:null,
};
const cloudMetaLoad=()=>{try{const j=JSON.parse(localStorage.getItem(CLOUD_META_K)||'{}');return j&&typeof j==='object'&&!Array.isArray(j)?j:{};}catch(e){return {};}};
const cloudMetaSave=m=>{try{localStorage.setItem(CLOUD_META_K,JSON.stringify(m));return true;}catch(e){return false;}};
function cloudSlotMeta(id){const m=cloudMetaLoad()[id];return m&&CLOUD.user&&m.userId===CLOUD.user.id?m:null;}
function cloudSlotMetaSet(id,v){const m=cloudMetaLoad();if(v)m[id]=v;else delete m[id];return cloudMetaSave(m);}
// An old local save is never claimed on sign-in. Bind only new games created while signed in,
// explicit imports and downloads. The owner remains attached across logouts and deletions.
function cloudSlotCreated(id){
  if(CLOUD.user&&CLOUD.configured)cloudSlotMetaSet(id,{userId:CLOUD.user.id,rev:0});
}
function cloudSlotOwner(id){
  const m=cloudMetaLoad()[id];
  if(!m||!m.userId)return 'guest';
  if(m.userId!==CLOUD.user?.id)return 'other';
  return m.paused?'paused':'mine';
}
function cloudCanAuto(id){
  return !!CLOUD.user&&CLOUD.configured&&slotOkId(id)&&cloudSlotOwner(id)==='mine'&&!slotBusy(id)&&!CLOUD.removing.has(id)&&!CLOUD.copying.has(id);
}
// A switch invalidates queued saves as well as responses already on the wire. Account changes
// in another tab also invalidate this tab before it starts another upload.
const CLOUD_ACCOUNT_K='sot-cloud-account';
function cloudSetUser(user,quota,boot=false,notify=true){
  if(!boot){CLOUD.boot=null;CLOUD.loading=false;CLOUD.ready=true;}
  if(CLOUD.user?.id!==user?.id){
    CLOUD.epoch++;
    if(typeof worldResetAccount==='function')worldResetAccount();
    if(CLOUD.abort)CLOUD.abort.abort();
    CLOUD.abort=typeof AbortController==='function'?new AbortController():null;
    CLOUD.slots=[];CLOUD.listRev++;CLOUD.syncing=false;CLOUD.syncSlot=null;CLOUD.batch=false;
    CLOUD.conflict=null;CLOUD.snaps=null;CLOUD.snapsFor=null;CLOUD.snapsLoading=false;
    CLOUD.inFlight.clear();CLOUD.queued.clear();CLOUD.removing.clear();CLOUD.copying.clear();CLOUD.uploadErrors.clear();
    CLOUD.lastAutoDay={};CLOUD.lastAutoAt=Date.now();CLOUD.lastErr='';
  }
  CLOUD.user=user||null;CLOUD.quota=quota||null;CLOUD.offline=false;
  if(notify)try{localStorage.setItem(CLOUD_ACCOUNT_K,user?user.id:'');}catch(e){}
  cloudRenderHud(true);
}
const cloudScope=()=>({epoch:CLOUD.epoch,uid:CLOUD.user?.id,signal:CLOUD.abort?.signal});
function cloudCurrent(ctx){
  const active=lsGet(CLOUD_ACCOUNT_K);
  return ctx.epoch===CLOUD.epoch&&ctx.uid===CLOUD.user?.id&&(active===null||active===String(ctx.uid??''));
}
const cloudCancelled=()=>({ok:false,error:'cancelled'});
function cloudFailure(code,manual){
  if(code==='unauthorized'){cloudSetUser(null);if(typeof fedSiteDisconnect==='function')fedSiteDisconnect();}
  if(code==='network')CLOUD.offline=true;
  CLOUD.lastErr=cloudErrText(code);
  if(manual)toast(CLOUD.lastErr,'bad');
  return {ok:false,error:code};
}
function cloudSetAuto(on){CLOUD.auto=!!on;try{localStorage.setItem(CLOUD_AUTO_K,on?'1':'0');}catch(e){}cloudRenderHud(true);}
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
  slot_deleted:tr('cloud.deleted_remote_toast')+' '+tr('cloud.st_paused'),
  conflict:tr('cloud.err_conflict'),
  not_found:tr('cloud.err_not_found'),
  network:tr('cloud.err_network'),
  local_changed:tr('cloud.retry_changed'),
  busy:tr('slots.open_in_another_window'),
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
function cloudRefreshUi(accountChanged=false){
  cloudRenderHud(true);
  slotRefresh();
  if($('titleServerNext'))fsPaint();
  if(accountChanged&&fuShown()){
    UI.fu.release=null;
    if(UI.fu.v==='confirm')fuAskJoin(UI.fu.url);
    else{fuRender();fuLoad();}
  }
  const bar=$('cloudTitleBar');
  if(bar&&typeof cloudTitleBarInner==='function')bar.innerHTML=cloudTitleBarInner();
  const editing=CLOUD.view==='pw'||(CLOUD.view==='main'&&!CLOUD.user&&CLOUD.ready);
  if(!$('modal').hidden&&CLOUD.view&&(accountChanged||!editing)&&typeof cloudRenderView==='function')cloudRenderView();
}
function cloudBoot(retry=false){
  if(window.__TUBES_TEST__&&!window.__TUBES_CLOUD_TEST__)return Promise.resolve();
  if(CLOUD.boot)return CLOUD.boot;
  if(!retry&&CLOUD.ready&&!CLOUD.offline)return Promise.resolve();
  CLOUD.loading=true;
  const job=cloudApi('/api/auth/me').then(async r=>{
    if(CLOUD.boot!==job)return;
    CLOUD.ready=true;
    if(!r.ok||typeof r.data!=='object'||!r.data||!('user' in r.data)){
      CLOUD.configured=r.status!==404&&r.data?.error!=='cloud_not_configured';
      CLOUD.offline=CLOUD.configured;
      CLOUD.lastErr=cloudErrText(CLOUD.configured?'network':'cloud_not_configured');
      return;
    }
    CLOUD.lastErr='';CLOUD.configured=r.data.configured!==false;
    cloudSetUser(r.data.user,r.data.quota,true);
    if(CLOUD.user)await cloudFetchSlots();
  }).finally(()=>{
    if(CLOUD.boot!==job)return;
    CLOUD.boot=null;CLOUD.loading=false;cloudRefreshUi(true);
    if(retry&&CLOUD.user&&!CLOUD.offline&&typeof fedSiteReconnect==='function')fedSiteReconnect();
  });
  CLOUD.boot=job;cloudRefreshUi();
  return job;
}
addEventListener('storage',e=>{
  if(e.key===CLOUD_META_K){cloudRenderHud(true);return;}
  if(e.key!==CLOUD_ACCOUNT_K||e.newValue===String(CLOUD.user?.id??''))return;
  // Suspend until the backend confirms the new account. Do not overwrite the other tab's marker.
  cloudSetUser(null,null,false,false);
  if(typeof fedSiteDisconnect==='function')fedSiteDisconnect();
  cloudBoot(true);
});
addEventListener('offline',()=>{CLOUD.offline=true;cloudRefreshUi();});
addEventListener('online',()=>{
  if(!CLOUD.offline)return;
  const uid=CLOUD.user?.id;
  cloudBoot(true).then(()=>{
    // A reconnect can complete after this network was closed. Retry linked saves only
    // after confirming the same owner and refreshing remote revisions.
    if(CLOUD.auto&&!CLOUD.offline&&CLOUD.user&&(!uid||CLOUD.user.id===uid))cloudSyncAll(false,true);
  });
});
async function cloudFetchSlots(){
  if(!CLOUD.user)return [];
  const ctx=cloudScope(),rev=++CLOUD.listRev;
  const r=await cloudApi('/api/saves',{signal:ctx.signal});
  if(!cloudCurrent(ctx)||CLOUD.listRev!==rev)return null;
  if(!r.ok||!Array.isArray(r.data?.slots)){
    cloudFailure(r.status===401?'unauthorized':r.data?.error||'network',false);
    cloudRefreshUi(r.status===401);return null;
  }
  CLOUD.offline=false;CLOUD.slots=r.data.slots;
  // The API returns the full account list. A previously synced save that disappeared
  // was deleted on another device. New games have rev 0 and still need their first upload.
  const meta=cloudMetaLoad(),remote=new Set(CLOUD.slots.map(s=>s.slotId));
  for(const {id} of slotIdx()){
    if(meta[id]?.userId===ctx.uid&&meta[id].rev>0&&!remote.has(id))cloudPauseSlot(id);
  }
  if(r.data.quota)CLOUD.quota=r.data.quota;
  cloudRefreshUi();
  return CLOUD.slots;
}
function cloudSlotFind(id){return CLOUD.slots.find(x=>x.slotId===id)||null;}
function cloudUpsertSlot(s){if(!s||!s.slotId)return;CLOUD.listRev++;CLOUD.slots=[s,...CLOUD.slots.filter(x=>x.slotId!==s.slotId)].sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));}
function cloudSlotState(id){
  if(!CLOUD.user)return 'guest';
  return cloudRevisionState(id,slotIdx().find(x=>x.id===id),cloudSlotFind(id),cloudSlotMeta(id));
}
function cloudRevisionState(id,loc,rem,meta){
  if(loc&&rem&&CLOUD.conflict?.slotId===id)return 'conflict';
  if(CLOUD.syncSlot===id)return 'syncing';
  if(!loc&&rem)return 'cloud_only';
  if(loc&&!meta)return 'unlinked';
  if(loc&&meta.paused)return 'paused';
  if(loc&&!rem)return 'local_only';
  if(!loc&&!rem)return 'none';
  const localDirty=!meta.syncedAt||(meta.seq!=null?loc.seq>meta.seq:loc.at>meta.syncedAt+1500);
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
function cloudBusy(id){
  CLOUD.syncSlot=id||CLOUD.inFlight.keys().next().value||null;
  CLOUD.syncing=!!CLOUD.syncSlot||CLOUD.batch||!!CLOUD.copying.size||!!CLOUD.removing.size;
  cloudRefreshUi();
}
async function cloudUpload(id,opts={}){
  if(!CLOUD.user||!CLOUD.configured||!slotOkId(id))return {ok:false,error:'unauthorized'};
  const ctx=cloudScope(),owner=cloudSlotOwner(id);
  if(!cloudCurrent(ctx)||CLOUD.removing.has(id)||owner==='other'||(!opts.manual&&!cloudCanAuto(id)))return cloudCancelled();
  if(CLOUD.inFlight.has(id)){
    const prev=CLOUD.queued.get(id);
    if(prev){
      prev.opts.manual=prev.opts.manual||!!opts.manual;
      prev.opts.keepalive=prev.opts.keepalive||!!opts.keepalive;
      return prev.promise;
    }
    const qOpts={...opts};
    const qPromise=CLOUD.inFlight.get(id).then(r=>{
      if(!cloudCurrent(ctx))return cloudCancelled();
      CLOUD.queued.delete(id);
      if(r.conflict||r.error==='slot_deleted')return r;
      return cloudUpload(id,qOpts);
    });
    CLOUD.queued.set(id,{opts:qOpts,promise:qPromise});
    return qPromise;
  }
  const run=(async()=>{
    // Keep a rejected upload tied to its own save, even if bulk sync continues with another one.
    const fail=code=>{
      if(code!=='unauthorized'&&code!=='network')CLOUD.uploadErrors.set(id,code);
      return cloudFailure(code,opts.manual);
    };
    CLOUD.lastErr='';CLOUD.uploadErrors.delete(id);cloudBusy(id);
    try{
      const seq=slotIdx().find(e=>e.id===id)?.seq;
      const loc=await cloudReadLocalJson(id);
      if(!cloudCurrent(ctx))return cloudCancelled();
      if(!loc)return fail('not_found');
      const packed=await cloudGzipBytes(loc.txt);
      if(!cloudCurrent(ctx)||CLOUD.removing.has(id)||cloudSlotOwner(id)!==owner||(!opts.manual&&!cloudCanAuto(id)))return cloudCancelled();
      if(!packed)return fail('error');
      const meta=cloudSlotMeta(id),rem=cloudSlotFind(id);
      const remember=(sl,confirmed=true)=>{
        CLOUD.lastAutoAt=Date.now();CLOUD.lastAutoDay[id]=loc.meta.day;CLOUD.offline=false;
        cloudSlotMetaSet(id,{rev:sl.rev,sha256:sl.sha256,syncedAt:confirmed?Date.now():meta.syncedAt,seq,userId:ctx.uid,
          ...(meta?.copyOf?{copyOf:meta.copyOf,source:meta.source}:{})});
        if(CLOUD.conflict?.slotId===id)CLOUD.conflict=null;
      };
      if(opts.expectedRev===undefined&&meta&&meta.sha256===packed.sha&&rem&&rem.rev===meta.rev){
        remember(rem,false);
        if(opts.manual&&!opts.quiet)toast(tr('cloud.already_up_to_date'),'good');
        return {ok:true,unchanged:true,slot:rem};
      }
      // Even an explicit conflict resolution is conditional on the revision the player saw.
      const expectedRev=opts.expectedRev??meta?.rev??0;
      const hdrMeta={...loc.meta,expectedRev,sha256:packed.sha};
      const reqOpts={method:'PUT',signal:ctx.signal,body:packed.gz,
        headers:{'Content-Type':'application/gzip','X-Sot-Meta':cloudB64Url(JSON.stringify(hdrMeta))}};
      if(opts.keepalive&&packed.gz.byteLength<=60000)reqOpts.keepalive=true;
      const r=await cloudApi('/api/saves/'+encodeURIComponent(id),reqOpts);
      if(!cloudCurrent(ctx))return cloudCancelled();
      if(r.status===409&&r.data?.error==='slot_deleted'){
        cloudPauseSlot(id);
        return cloudFailure('slot_deleted',opts.manual);
      }
      if(r.status===409&&r.data?.cloud){
        const remote=r.data.cloud;
        cloudUpsertSlot(remote);
        // A response may have been lost after the server committed the new copy.
        if(remote.sha256===packed.sha){
          remember(remote);return {ok:true,unchanged:true,slot:remote};
        }
        if(opts.copy)return cloudFailure('conflict',true);
        CLOUD.conflict={slotId:id,cloud:remote,local:{...loc.meta,at:slotIdx().find(x=>x.id===id)?.at||Date.now()}};
        if(opts.manual)cloudConflictModal();
        else if(!CLOUD.batch)toast(tr('cloud.conflict_toast',{name:esc(loc.meta.name||tr('common.unnamed_network'))}),'bad',[{l:tr('cloud.resolve_conflict'),act:'cloudConflictOpen',args:{}}]);
        return {ok:false,conflict:true,cloud:remote};
      }
      if(!r.ok||r.data?.slot?.slotId!==id)return fail(r.status===401?'unauthorized':r.data?.error||'network');
      const sl=r.data.slot;
      if(r.data.quota)CLOUD.quota=r.data.quota;
      cloudUpsertSlot(sl);remember(sl);
      if(opts.manual&&!opts.quiet)toast(tr('cloud.synced_toast',{name:esc(loc.meta.name||tr('common.unnamed_network'))}),'good');
      return {ok:true,slot:sl,unchanged:!!r.data.unchanged};
    }catch(e){
      return cloudCurrent(ctx)?cloudFailure('network',opts.manual):cloudCancelled();
    }finally{
      if(cloudCurrent(ctx)){CLOUD.inFlight.delete(id);cloudBusy();}
      else if(!CLOUD.user)cloudRefreshUi(true);
    }
  })();
  CLOUD.inFlight.set(id,run);
  return run;
}
function cloudOnLocalWrite(id,day){
  if(id===UI.slot)cloudRenderHud(true);
  if(!CLOUD.auto||CLOUD.offline||!cloudCanAuto(id)||CLOUD.conflict?.slotId===id||CLOUD.inFlight.has(id))return;
  const now=Date.now(),meta=cloudSlotMeta(id),lastDay=CLOUD.lastAutoDay[id];
  const due=!meta?.rev?(now-CLOUD.lastAutoAt>=15000):(now-CLOUD.lastAutoAt>=CLOUD_AUTO_MS||(lastDay!==undefined&&Math.abs((day||0)-lastDay)>=CLOUD_AUTO_DAYS));
  if(due)cloudUpload(id);
}
function cloudFlush(id,keepalive){
  if(!CLOUD.auto||CLOUD.offline||!cloudCanAuto(id)||CLOUD.conflict?.slotId===id)return;
  return cloudUpload(id,{keepalive:!!keepalive});
}
function cloudOnPageHide(){
  const id=UI.slot;
  if(id&&S&&!S.lost&&!pzOn())return cloudFlush(id,true);
}
// A restore must not displace a different tab's game or a newer local save that landed during a download.
const cloudSeq=id=>Math.max(SLOT.top[id]||0,SLOT.sq[id]||0,slotIdx().find(e=>e.id===id)?.seq||0);
async function cloudWriteLocal(ctx,id,s,tier,prior,binding,valid){
  const cleanTxt=JSON.stringify(packSave(s)),seq=prior+1,stamped=slotStamp(cleanTxt,seq);
  const data=gzOk()&&stamped.length>=GZ_BG?await gzip(stamped):stamped;
  if(!cloudCurrent(ctx)||valid&&!valid())return cloudCancelled();
  if(slotBusy(id))return cloudFailure('busy',true);
  if(prior!==cloudSeq(id))return cloudFailure('local_changed',true);
  // The save, picker entry and owner belong to one revision. If a later write hits
  // the storage limit, put back the old values before publishing a new sequence.
  const key=SLOT_K+id,previous=lsGet(key),index=lsGet(SLOT_IX);
  const list=slotIdx(),ent=list.find(x=>x.id===id);
  const e=ent||{id};if(!ent)list.push(e);
  Object.assign(e,slotClean({...e,...slotMeta(s,tier||e.tier||null),seq,at:Date.now(),size:data.length,gz:data.startsWith(GZ),broken:false}));
  try{localStorage.setItem(key,data);}catch(e){saveErr(e,s);return {ok:false,error:'quota'};}
  const indexed=slotIdxPut(list);
  if(!indexed||!cloudSlotMetaSet(id,{...binding,seq,userId:ctx.uid})){
    SLOT.ixRaw=null;
    try{
      // Restore the shrinking key first so the old pair fits again.
      const undo=(k,v)=>v===null?localStorage.removeItem(k):localStorage.setItem(k,v);
      const shrinks=(previous?.length||0)<=data.length;
      if(shrinks)undo(key,previous);
      if(indexed)undo(SLOT_IX,index);
      if(!shrinks)undo(key,previous);
    }catch(e){saveErr(e,s);}
    return cloudFailure('local_changed',true);
  }
  SLOT.top[id]=seq;SLOT.sq[id]=seq;SLOT.txt[id]=cleanTxt;SLOT.day[id]=s.day;SLOT.no.delete(id);
  return {ok:true,seq};
}
// An independent copy can enter casual play under a new identity. Keeping a
// ranked flag or paused room without its identity would lock it out of both rooms.
function cloudDetachCopy(s){
  fedDetach(s);
  if(!s.fed||typeof s.fed!=='object')return;
  s.fed.servers=[];
  delete s.fed.ranked;delete s.fed.pausedAt;delete s.fed.pausedUrl;
}
async function cloudDownload(slotId,opts={}){
  if(!CLOUD.user||!CLOUD.configured||!slotOkId(slotId))return {ok:false,error:'unauthorized'};
  const ctx=cloudScope(),localId=opts.asNew?slotRid():slotId,prior=opts.prior??cloudSeq(localId);
  if(!cloudCurrent(ctx)||CLOUD.removing.has(slotId))return cloudCancelled();
  if(!opts.asNew&&slotRaw(slotId)&&cloudSlotOwner(slotId)==='other')return cloudFailure('busy',true);
  // A slow download can finish after the player has left the picker or started another game.
  // Leave the downloaded copy on this device, but only resume from the original screen.
  const title=$('titleResume'),view=CLOUD.view,initialSlot=UI.slot;
  const canOpen=()=>!UI.started&&!$('modal').hidden&&cloudCurrent(ctx)&&
    (title?title.isConnected:$('modal').classList.contains('cloud-dialog')&&CLOUD.view===view&&(view==='list'||CLOUD.detailId===slotId));
  CLOUD.lastErr='';cloudBusy(slotId);
  try{
    const qs=opts.rev?'?rev='+encodeURIComponent(opts.rev):'';
    const r=await fetch('/api/saves/'+encodeURIComponent(slotId)+qs,{credentials:'same-origin',signal:ctx.signal});
    if(!cloudCurrent(ctx))return cloudCancelled();
    if(!r.ok){
      const d=await r.json().catch(()=>({}));
      return cloudCurrent(ctx)?cloudFailure(r.status===401?'unauthorized':d.error||'error',true):cloudCancelled();
    }
    const txt=await cloudGunzipBytes(await r.arrayBuffer());
    if(!cloudCurrent(ctx))return cloudCancelled();
    const s=JSON.parse(txt);
    if(!s||typeof s!=='object'||s.v!==1||typeof s.day!=='number'||!s.pops||typeof s.pops!=='object'||!Array.isArray(s.links)||s.lost){
      toast(tr('game_and_settings.import_failed_that_save_is_damaged'),'bad');return {ok:false,error:'corrupt'};
    }
    for(const c of Object.keys(s.pops))if(!isCity(c)){toast(tr('save.that_save_has_a_pop_in',{city:esc(String(c).slice(0,12))}),'bad');return {ok:false,error:'bad_city'};}
    // Old cloud entries lack eligibility metadata. Checking one never creates an unwanted local slot.
    if(opts.multiplayer&&!fedEligible(s))return {ok:false,error:'solo',meta:slotMeta(s,null)};
    if(opts.valid&&!opts.valid())return cloudCancelled();
    // Restoring in place moves an identity. A separate copy is a new network.
    if(opts.asNew)cloudDetachCopy(s);
    const servers=typeof fedArrive==='function'?fedArrive(s):[];
    const respRev=Number(r.headers.get('x-sot-rev')||0);
    const respSha=r.headers.get('x-sot-sha256')||'';
    const rem=cloudSlotFind(slotId);
    if(opts.expectedRev!=null&&opts.expectedRev!==respRev){
      // The version the player reviewed is gone. Compare again before replacing local progress.
      await cloudFetchSlots();
      if(!cloudCurrent(ctx))return cloudCancelled();
      const latest=cloudSlotFind(slotId);
      if(latest&&CLOUD.conflict?.slotId===slotId)CLOUD.conflict.cloud=latest;
      return cloudFailure('conflict',true);
    }
    if(opts.backup&&slotRaw(localId)){
      const copy=await cloudStageCopy(ctx,localId);
      if(!cloudCurrent(ctx)||!copy.ok)return copy;
    }
    // Only a deliberate rollback to a historical snapshot should be pending for the next upload.
    const latest=opts.rev&&(rem?.rev||respRev)>respRev?rem.rev:respRev;
    const restore=latest>respRev;
    const binding=opts.asNew?{rev:0}:{rev:latest,sha256:restore?'':respSha,syncedAt:restore?0:Date.now()};
    const write=await cloudWriteLocal(ctx,localId,s,rem?.tier,prior,binding,opts.valid);
    if(!cloudCurrent(ctx))return cloudCancelled();
    if(!write.ok)return write;
    if(typeof fuRememberRestore==='function')fuRememberRestore(localId,servers);
    if(!opts.asNew){
      CLOUD.uploadErrors.delete(localId);
      if(!restore&&rem&&respRev>rem.rev)cloudUpsertSlot({...rem,...slotMeta(s,rem.tier),rev:respRev,sha256:respSha});
      if(CLOUD.conflict?.slotId===slotId)CLOUD.conflict=null;
    }
    CLOUD.offline=false;
    if(localId===initialSlot&&localId===UI.slot&&S&&UI.started&&!pzOn()){
      S=migrate(s);compute();slotIn(localId,{seq:write.seq});gameResume();
    }else if(opts.openAfter){
      if(canOpen())slotOpen(localId,false,null,canOpen);
    }else if(!UI.started&&opts.openAfter!==false){
      showTitle();
    }
    if(!opts.quiet)toast(opts.asNew?tr('cloud.saved_as_new_toast',{name:esc(s.name||tr('common.unnamed_network'))}):opts.rev?tr('cloud.snapshot_restored_toast',{rev:opts.rev}):tr('cloud.downloaded_toast',{name:esc(s.name||tr('common.unnamed_network'))}),'good');
    return {ok:true,localId};
  }catch(e){
    return cloudCurrent(ctx)?cloudFailure('network',true):cloudCancelled();
  }finally{
    if(cloudCurrent(ctx))cloudBusy();
    else if(!CLOUD.user)cloudRefreshUi(true);
  }
}
// Keep both preserves the remote original. Stage a copy of the local progress under a new id,
// then upload that id only. Keep the copy marker until both steps succeed, even across a reload.
async function cloudStageCopy(ctx,id){
  const loc=await cloudReadLocalJson(id);
  if(!cloudCurrent(ctx))return cloudCancelled();
  if(!loc)return cloudFailure('not_found',true);
  // Reporting a failed upload itself appends to the activity log. That entry is not a new game.
  const s=JSON.parse(loc.txt);
  const source=await cloudSha256(new TextEncoder().encode(JSON.stringify({...s,log:undefined})));
  if(!cloudCurrent(ctx))return cloudCancelled();
  const meta=cloudMetaLoad();
  // An edited copy now belongs to its player, and must not be overwritten on retry.
  let copy=Object.keys(meta).find(k=>{
    const m=meta[k];return m?.userId===ctx.uid&&m.copyOf===id&&m.source===source&&slotRaw(k)&&cloudSeq(k)===m.seq;
  });
  if(!copy){
    copy=slotRid();
    cloudDetachCopy(s);
    const write=await cloudWriteLocal(ctx,copy,s,loc.meta.tier,0,{rev:0,paused:true,copyOf:id,source});
    if(!cloudCurrent(ctx)||!write.ok)return write;
  }
  return {ok:true,localId:copy,name:loc.meta.name};
}
async function cloudCopyLocal(id,restore){
  if(!CLOUD.user||!slotOkId(id)||CLOUD.copying.has(id))return cloudCancelled();
  const ctx=cloudScope(),prior=cloudSeq(id);
  CLOUD.copying.add(id);cloudBusy(id);
  try{
    const staged=await cloudStageCopy(ctx,id);
    if(!cloudCurrent(ctx)||!staged.ok)return staged;
    const copy=staged.localId;
    const uploaded=await cloudUpload(copy,{manual:true,copy:true,quiet:true});
    if(!cloudCurrent(ctx)||!uploaded.ok)return uploaded;
    if(restore){
      const downloaded=await cloudDownload(id,{prior,openAfter:false,quiet:true});
      if(!cloudCurrent(ctx)||!downloaded.ok)return downloaded;
    }
    const m=cloudSlotMeta(copy);
    if(m){delete m.copyOf;delete m.source;cloudSlotMetaSet(copy,m);}
    toast(tr('cloud.saved_as_new_toast',{name:esc(staged.name||tr('common.unnamed_network'))}),'good');
    return {ok:true,localId:copy};
  }catch(e){
    return cloudCurrent(ctx)?cloudFailure('error',true):cloudCancelled();
  }finally{
    if(cloudCurrent(ctx)){CLOUD.copying.delete(id);cloudBusy();}
  }
}
async function cloudLoadSnapshots(slotId){
  if(!CLOUD.user||!slotOkId(slotId))return [];
  const ctx=cloudScope();
  CLOUD.lastErr='';CLOUD.snapsFor=slotId;CLOUD.snapsLoading=true;CLOUD.snaps=[];cloudSnapsModal();
  const r=await cloudApi('/api/saves/'+encodeURIComponent(slotId)+'/snapshots',{signal:ctx.signal});
  if(!cloudCurrent(ctx)||CLOUD.snapsFor!==slotId)return [];
  CLOUD.snapsLoading=false;
  if(r.ok&&Array.isArray(r.data.snapshots))CLOUD.snaps=r.data.snapshots;
  else cloudFailure(r.status===401?'unauthorized':r.data?.error||'network',true);
  if(CLOUD.view==='snaps')cloudSnapsModal();
  return CLOUD.snaps||[];
}
function cloudPauseSlot(slotId){
  CLOUD.uploadErrors.delete(slotId);
  CLOUD.listRev++;CLOUD.slots=CLOUD.slots.filter(x=>x.slotId!==slotId);
  if(cloudSlotMeta(slotId))cloudSlotMetaSet(slotId,{userId:CLOUD.user.id,rev:0,paused:true});
  if(CLOUD.conflict?.slotId===slotId)CLOUD.conflict=null;
}
async function cloudDeleteRemote(slotId){
  if(!CLOUD.user||!slotOkId(slotId)||CLOUD.removing.has(slotId)||CLOUD.copying.has(slotId))return cloudCancelled();
  const ctx=cloudScope();
  CLOUD.removing.add(slotId);cloudBusy(slotId);
  try{
    // Complete any outstanding PUT before the DELETE. Suppress new writes throughout.
    if(CLOUD.inFlight.has(slotId))await CLOUD.inFlight.get(slotId);
    if(!cloudCurrent(ctx))return cloudCancelled();
    const r=await cloudApi('/api/saves/'+encodeURIComponent(slotId),{method:'DELETE',signal:ctx.signal});
    if(!cloudCurrent(ctx))return cloudCancelled();
    if(!r.ok)return cloudFailure(r.status===401?'unauthorized':r.data?.error||'network',true);
    if(r.data?.quota)CLOUD.quota=r.data.quota;
    cloudPauseSlot(slotId);
    toast(tr('cloud.deleted_remote_toast'),'good');
    return {ok:true};
  }finally{
    if(cloudCurrent(ctx)){CLOUD.removing.delete(slotId);cloudBusy();}
    else if(!CLOUD.user)cloudRefreshUi(true);
  }
}
async function cloudSyncAll(manual,fresh=false){
  if(!CLOUD.user||!CLOUD.configured||CLOUD.batch)return cloudCancelled();
  const ctx=cloudScope();
  const summary={synced:0,failed:0,conflicts:0,skipped:0};
  CLOUD.batch=true;CLOUD.lastErr='';cloudBusy();
  try{
    const slots=fresh?CLOUD.slots:await cloudFetchSlots();
    if(!cloudCurrent(ctx))return cloudCancelled();
    if(!slots){
      if(manual&&CLOUD.lastErr)toast(CLOUD.lastErr,'bad');
      return {ok:false,...summary,failed:1};
    }
    let lastErr='';
    for(const {id,broken} of slotIdx()){
      if(!manual&&(!CLOUD.auto||CLOUD.offline))break;
      const state=cloudSlotState(id);
      if(state==='conflict'){summary.conflicts++;continue;}
      if(broken||!cloudCanAuto(id)||state==='cloud_newer'||state==='syncing'||(!manual&&state==='synced')){
        summary.skipped++;continue;
      }
      const r=await cloudUpload(id);
      if(!cloudCurrent(ctx))return cloudCancelled();
      if(r.conflict)summary.conflicts++;
      else if(r.ok)summary.synced++;
      else{summary.failed++;lastErr=CLOUD.lastErr;}
    }
    if(lastErr)CLOUD.lastErr=lastErr;
    const ok=!summary.failed&&!summary.conflicts;
    if(manual){
      const msg=!ok||summary.skipped?tr('cloud.sync_summary',{n:summary.synced,...summary}):tr('cloud.sync_all_done',{n:summary.synced});
      toast(msg,ok?'good':'bad');
      if(summary.conflicts&&CLOUD.conflict)cloudConflictModal();
    }
    return {ok,...summary};
  }finally{
    if(cloudCurrent(ctx)){CLOUD.batch=false;cloudBusy();}
  }
}
