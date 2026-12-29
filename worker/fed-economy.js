// A DO is a single writer. There is no await between validating inventory,
// allocating it, and committing the ledger. All boundaries are UTC seconds.
import {fxGroup,fxSettleGroup,fxGroupView,fxGroupHeld,fxGroupSites,fxGroupPortRate,fxGroupUsage} from './fed-alliance.js';

const SLOT=300, DAY=86400, MONTH=8640;
const stamp=t=>Math.floor(t/SLOT)*SLOT;
const validInt=(n,lo=1,hi=1e7)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const city=c=>typeof c==='string'&&/^[a-z0-9]{2,8}$/.test(c);
function corridor(k){
  if(typeof k!=='string'||k.length>17)return false;
  const [a,b,...rest]=k.split('|');
  return !rest.length&&city(a)&&city(b)&&a<b;
}
function ref(k){
  let h=17;
  for(const c of k)h=(h*31+c.charCodeAt(0))>>>0;
  return 100+h%401;
}
const empty=slot=>({v:1,at:slot,checkpoint:slot,seq:0,rev:slot*10000,orders:[],leases:[],users:{},jobs:[],assets:[],alliances:[],challenges:[]});
function profile(raw){
  if(!raw||!Array.isArray(raw.lines)||raw.lines.length>84||!Array.isArray(raw.sites)||raw.sites.length>96||
    !validInt(raw.cash,-1e15,1e15)||!validInt(raw.ack??0,-1e15,1e15))return null;
  const lines=[],sites=[],unique=new Set();
  for(const x of raw.lines){
    if(!x||!corridor(x.k)||unique.has(x.k)||!validInt(x.g,0)||!validInt(x.free,0,x.g)||
      !(Number.isFinite(x.ms)&&x.ms>=0&&x.ms<=5000)||!Array.isArray(x.domains)||x.domains.length>8)return null;
    if(x.domains.some(d=>typeof d!=='string'||!d||d.length>96||/[<>\x00-\x1f]/.test(d)))return null;
    const plants=[],seen=new Set();
    if(x.plants!==undefined){
      if(!Array.isArray(x.plants)||x.plants.length>8)return null;
      for(const y of x.plants){
        if(!y||typeof y.id!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(y.id)||seen.has(y.id)||
           !['estate','cable'].includes(y.kind)||!validInt(y.g,0,x.free))return null;
        seen.add(y.id);plants.push({id:y.id,kind:y.kind,g:y.g});
      }
    }
    unique.add(x.k);lines.push({k:x.k,g:x.g,free:x.free,plants,ms:Math.round(x.ms*1000)/1000,domains:[...new Set(x.domains)]});
  }
  for(const x of raw.sites){
    if(!x||!city(x.c)||unique.has(x.c)||!validInt(x.g,0))return null;
    unique.add(x.c);sites.push({c:x.c,g:x.g});
  }
  return {cash:raw.cash,ack:raw.ack||0,lines,sites};
}
function user(s,key){
  return s.users[key]||=( {wallet:0,posted:0,records:[],requests:[],p:null} );
}
function alive(x,t){return x.from<=t&&x.until>t;}
const flow=(x,t)=>alive(x,t)?x.g:0;
// The topology does not change between two frames. Only commitments may
// expire. Index each physical resource once and retain its exact release
// schedule only while demand exceeds capacity. A 90-day catch-up on 512
// unrelated leases has the same per-lease cost as a single five-minute slot.
function stockIndex(ctx,at){
  const meters=new Map();
  function get(key,k){return meters.get(key)?.get(k);}
  function add(key,k,g,until){
    let row=meters.get(key);
    if(!row)meters.set(key,row=new Map());
    let z=row.get(k);
    if(!z)row.set(k,z={g:0,release:[]});
    z.g+=g;z.release.push({g,until});
  }
  for(const x of ctx.s.leases)if(alive(x,at))add(x.seller,x.k,x.g,x.until);
  fxGroupUsage(ctx.s,at,add,add);
  const full=[{until:Infinity,q:1}],dark=[{until:Infinity,q:0}];
  function schedule(key,k){
    const z=get(key,k);
    if(!z)return full;
    if(z.steps)return z.steps;
    const cap=k.includes('|')?ctx.line(key,k)?.free:ctx.site(key,k)?.g;
    if(!cap)return z.steps=dark;
    if(cap>=z.g)return z.steps=full;
    const steps=z.steps=[];
    let held=z.g;
    for(const x of z.release.sort((a,b)=>a.until-b.until)){
      if(held<=cap)break;
      if(steps.at(-1)?.until!==x.until)steps.push({until:x.until,q:cap/held});
      held-=x.g;
    }
    steps.push(full[0]);
    return steps;
  }
  function rate(key,k,t){
    for(const step of schedule(key,k))if(t<step.until)return step.q;
    return 1;
  }
  function settle(x,start,stop){
    const [a,b]=x.k.split('|'),sell=schedule(x.seller,x.k),left=schedule(x.buyer,a),right=schedule(x.buyer,b);
    let i=0,j=0,k=0;
    while(start<stop){
      const route=sell[i],entry=left[j],exit=right[k];
      const end=Math.min(stop,route.until,entry.until,exit.until);
      const delivered=Math.floor(x.g*Math.min(route.q,entry.q,exit.q)+1e-9);
      x.volume+=delivered*((end-start)/SLOT);
      x.delivered=delivered;
      if(end===route.until)i++;
      if(end===entry.until)j++;
      if(end===exit.until)k++;
      start=end;
    }
  }
  return {get,schedule,rate,settle};
}
// One rolling day of delivery must be affordable across all commitments.
// A renewal only reserves the part of tomorrow that is not already covered.
function reserve(x,slot,until=x.until){
  return Math.ceil(x.g*x.rate*Math.max(0,Math.min(288,(until-slot)/SLOT))/MONTH);
}
function context(doRef,s,key,slot){
  const owners=new Map(),names=new Map(),routes=new Map();
  function identity(k){
    if(typeof k!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(k))return '';
    if(!owners.has(k)){
      const x=doRef.sqlFirst('SELECT user_id,net_name,active FROM identities WHERE pub_key=?',k);
      owners.set(k,x?.active?x.user_id:'');names.set(k,x?.net_name||'');
    }
    return owners.get(k);
  }
  function preload(keys){
    if(!doRef.sqlAll)return;
    const needed=[...new Set(keys)].filter(k=>!owners.has(k));
    for(let i=0;i<needed.length;i+=80){
      const chunk=needed.slice(i,i+80);
      for(const k of chunk)owners.set(k,'');
      const slots=chunk.map(()=>'?').join(',');
      for(const x of doRef.sqlAll('SELECT pub_key,user_id,net_name FROM identities WHERE active=1 AND pub_key IN ('+slots+')',...chunk)){
        owners.set(x.pub_key,x.user_id);
        names.set(x.pub_key,x.net_name||'');
      }
    }
  }
  const topology=k=>s.users[k]?.p;
  const lines=k=>topology(k)?.lines||[];
  function line(k,r){
    if(!routes.has(k))routes.set(k,new Map(lines(k).map(l=>[l.k,l])));
    return routes.get(k).get(r)||null;
  }
  function held(k,r,t){
    if(ctx.stock)return ctx.stock.get(k,r)?.g||0;
    return s.leases.reduce((n,x)=>n+(x.seller===k&&x.k===r?flow(x,t):0),0)+fxGroupHeld(s,k,r,t);
  }
  function free(k,r){
    const offered=s.orders.reduce((n,x)=>n+(x.seller===k&&x.k===r&&x.until>slot?x.g:0),0);
    return Math.max(0,(line(k,r)?.free||0)-held(k,r,slot)-offered);
  }
  function capacity(k,r,t=slot){
    if(ctx.stock)return ctx.stock.rate(k,r,t);
    const physical=line(k,r)?.free||0;
    return Math.min(1,physical/Math.max(1,held(k,r,t)));
  }
  function funds(k){
    const p=topology(k);
    if(!p)return 0;
    const committed=s.leases.reduce((sum,x)=>x.buyer===k?sum+reserve(x,slot):sum,0);
    return p.cash+Math.min(0,(s.users[k]?.wallet||0)-p.ack)-committed;
  }
  function pay(k,amount,why='trade'){
    if(!Number.isFinite(amount)||!s.users[k])throw Error('invalid settlement');
    // Accumulate fractional dollars, round only the displayed balance.
    const u=s.users[k],delta=Math.round((u.wallet+amount)*1e6)/1e6;
    if(Math.abs(delta)>1e15)throw Error('settlement out of range');
    const settled=Math.round(delta)-Math.round(u.wallet);u.wallet=delta;
    if(!settled)return;
    const h=u.records;
    if(h[0]?.slot===slot&&h[0].why===why)h[0].delta+=settled;
    else h.unshift({slot,delta:settled,why:String(why).slice(0,32)});
    h.length=Math.min(h.length,24);
  }
  const ctx={s,key,slot,preload,owner:identity,distinct(keys){
    const all=keys.map(identity);return all.every(Boolean)&&new Set(all).size===all.length;
  },site:(k,c)=>topology(k)?.sites.find(x=>x.c===c)||null,line,lines,free,capacity,ref,
    id:()=>('e'+(++s.seq).toString(36)),pay,funds,name:k=>{identity(k);return names.get(k);}};
  return ctx;
}
function delivery(ctx,x,t){
  const [a,b]=x.k.split('|');
  const ratio=Math.min(ctx.capacity(x.seller,x.k,t),fxGroupPortRate(ctx,x.buyer,a,t),fxGroupPortRate(ctx,x.buyer,b,t));
  return Math.floor(x.g*ratio+1e-9);
}
function advance(doRef,s,to){
  const from=s.at;
  if(to<=from)return;
  const ctx=context(doRef,s,'',to);
  if(s.leases.length||s.jobs.length)ctx.stock=stockIndex(ctx,from);
  for(const x of s.leases){
    if(!alive(x,from))continue;
    ctx.stock.settle(x,from,Math.min(x.until,to));
    const paid=Math.round(x.volume*x.rate/MONTH),due=paid-x.paid;
    if(due){ctx.pay(x.buyer,-due,'lease');ctx.pay(x.seller,due,'sale');}
    x.paid=paid;
  }
  fxSettleGroup(ctx,from,to);
  s.leases=s.leases.filter(x=>x.until>to);
  s.orders=s.orders.filter(x=>x.until>to);
  s.at=to;s.rev=to*10000;
}
function order(ctx,c){
  const {s,slot,key}=ctx;
  if(c.op==='post'){
    if(!corridor(c.k)||!validInt(c.g)||!validInt(c.term,1,25920))return 'invalid';
    const base=ref(c.k);
    if(!validInt(c.rate,Math.ceil(base/2),base*2))return 'price';
    if(s.orders.length>=256||s.orders.filter(x=>x.seller===key).length>=16||ctx.free(key,c.k)<c.g)return 'stock';
    s.orders.push({id:ctx.id(),seller:key,k:c.k,g:c.g,rate:c.rate,term:c.term,until:slot+DAY});
    return '';
  }
  if(c.op==='cancel'){
    const i=s.orders.findIndex(x=>x.id===c.id&&x.seller===key);
    if(i<0)return 'stale';
    s.orders.splice(i,1);return '';
  }
  if(c.op==='buy'||c.op==='renew'){
    const renew=c.op==='renew',pool=renew?s.leases:s.orders;
    const x=pool.find(y=>y.id===c.id);
    if(!x||x.until<=slot||c.rate!==x.rate||renew&&x.buyer!==key)return 'stale';
    if(!ctx.distinct([key,x.seller]))return 'same_account';
    const g=renew?x.g:c.g;
    if(!validInt(g)||g>x.g)return 'stock';
    const a=ctx.line(x.seller,x.k);
    if(!a||ctx.capacity(x.seller,x.k)<1||!renew&&a.free<g)return 'stock';
    const [from,to]=x.k.split('|');
    if(!ctx.site(key,from)||!ctx.site(key,to))return 'sites';
    if([from,to].some(c=>ctx.site(key,c).g<(renew?0:g)+fxGroupSites(s,key,c,slot)))return 'stock';
    const value=renew?reserve(x,slot,x.until+x.term*SLOT)-reserve(x,slot):Math.ceil(g*x.rate*Math.min(288,x.term)/MONTH);
    if(ctx.funds(key)<value)return 'funds';
    if(renew){
      if(x.until+SLOT*x.term>slot+25920*SLOT)return 'stale';
      x.until+=SLOT*x.term;return '';
    }
    if(s.leases.length>=512)return 'stock';
    x.g-=g;if(!x.g)s.orders.splice(s.orders.indexOf(x),1);
    if(ctx.free(x.seller,x.k)<g)return 'stock';
    s.leases.push({id:ctx.id(),order:x.id,seller:x.seller,buyer:key,k:x.k,g,rate:x.rate,term:x.term,
      from:slot,until:slot+x.term*SLOT,delivered:g,paid:0,volume:0});
    return '';
  }
  return fxGroup(ctx,c);
}
// A normal checkpoint is one SQLite row. Large rooms use a short manifest
// plus bounded JSON string pages. The manifest, pages and cleanup all commit
// in the same transaction, so a hibernating DO can never mix two revisions.
const STORE='economy-v1',ROW_BYTES=1600000,MAX_CHARS=16000000,PAGE_CHARS=750000;
const pageKey=i=>STORE+':'+i;
function initial(d,slot){
  if(d.exchange)return d.exchange;
  let data=d.kvGet(STORE);
  d.exchangePages=0;
  if(data?.format==='fx-pages-1'){
    if(!validInt(data.pages,1,Math.ceil(MAX_CHARS/500000))||!validInt(data.length,1,MAX_CHARS))throw Error('bad exchange manifest');
    const pages=[];
    for(let i=0;i<data.pages;i++){
      const part=d.kvGet(pageKey(i));
      if(typeof part!=='string'||!part.length||part.length>PAGE_CHARS)throw Error('missing exchange page');
      pages.push(part);
    }
    const text=pages.join('');
    if(text.length!==data.length)throw Error('incomplete exchange checkpoint');
    const state=JSON.parse(text);
    if(state.rev!==data.rev||state.v!==1)throw Error('inconsistent exchange checkpoint');
    d.exchangePages=data.pages;
    data=state;
  }
  return d.exchange=data||empty(slot);
}
function persist(d,state){
  const raw=JSON.stringify(state);
  if(raw.length>MAX_CHARS)return false;
  const size=s=>new TextEncoder().encode(s).length;
  const split=raw.length>ROW_BYTES/3&&size(raw)>ROW_BYTES;
  let pages=0;
  const write=()=>{
    if(split){
      for(let i=0;i<raw.length;){
        let part=raw.slice(i,i+PAGE_CHARS);
        // kvPut JSON-encodes strings again. A shorter page also handles
        // all-multibyte text and escaped quotation marks below the row limit.
        if(size(JSON.stringify(part))>ROW_BYTES)part=part.slice(0,500000);
        d.kvPut(pageKey(pages++),part);
        i+=part.length;
      }
      d.kvPut(STORE,{format:'fx-pages-1',pages,length:raw.length,rev:state.rev});
    }else d.kvPut(STORE,state);
    for(let i=pages;i<d.exchangePages;i++)d.sqlRun('DELETE FROM kv WHERE k = ?',pageKey(i));
  };
  try{
    if(split||d.exchangePages)d.ctx.storage.transactionSync(write);
    else write();
  }catch{
    // The caller keeps the previous committed cursor and can retry the
    // operation with the same nonce. Never return an uncommitted receipt.
    return false;
  }
  d.exchangePages=pages;
  return true;
}
function checkpoint(d,s){
  // Only topology that backs a binding obligation is needed after eviction.
  // Latest capacity for observers stays solely in memory.
  const ids=new Set();
  for(const a of s.orders)ids.add(a.seller);
  for(const l of s.leases){ids.add(l.buyer);ids.add(l.seller);}
  for(const a of s.alliances)for(const m of a.members)ids.add(m.key);
  for(const j of s.jobs)if(j.until>s.at||!j.from&&j.deadline>s.at){
    for(const l of j.legs){ids.add(l.seller);if(l.backup)ids.add(l.backup);}
  }
  for(const a of s.assets)if(a.until>s.at||!a.from&&a.deadline>s.at){
    for(const m of a.parts)if(!m.exit)ids.add(m.key);
  }
  const users={};
  for(const [key,u] of Object.entries(s.users)){
    const requests=u.requests.filter(x=>x.t>=s.at-SLOT);
    const posted=Math.round(u.wallet);
    if(requests.length||posted||ids.has(key))users[key]={...u,requests,posted,p:ids.has(key)?u.p:null};
  }
  if(!persist(d,{...s,checkpoint:s.at,users}))return false;
  for(const [key,u] of Object.entries(s.users)){
    u.posted=users[key]?.posted||0;
    u.requests=users[key]?.requests||[];
  }
  s.checkpoint=s.at;
  return true;
}
// State frames already passed the relay's signature and identity checks.
// No SQL writes, even if this happens to be the first frame after midnight.
export function fxHeartbeat(d,key,raw,now){
  if(d.cfg.ranked||!raw)return;
  const p=profile(raw);if(!p)return;
  const slot=stamp(now),s=initial(d,slot);
  if(slot<s.at)return;
  advance(d,s,slot);
  const u=user(s,key);
  u.p=p;
}
function view(d,ctx){
  const {s,slot,key}=ctx,u=user(s,key),refs={},players=[],keys=new Set([key]);
  ctx.stock=stockIndex(ctx,slot);
  const group=fxGroupView(ctx);
  ctx.preload([...s.orders.map(x=>x.seller),...Object.keys(s.users).slice(0,80)]);
  const orders=s.orders.filter(x=>ctx.owner(x.seller));
  for(const x of orders){refs[x.k]=ref(x.k);keys.add(x.seller);}
  const leases=s.leases.filter(l=>l.seller===key||l.buyer===key).map(l=>{
    keys.add(l.seller);keys.add(l.buyer);
    const z=ctx.line(l.seller,l.k),delivered=delivery(ctx,l,slot);
    return {...l,delivered,ms:z?.ms||0,domains:z?.domains||[]};
  });
  for(const a of group.alliances)for(const m of a.members)keys.add(m.key);
  for(const k of Object.keys(s.users))if(keys.size<80)keys.add(k);
  ctx.preload(keys);
  for(const k of keys)if(ctx.owner(k))players.push({key:k,name:ctx.name(k)});
  return {server:d.cfg.serverId,v:1,slot,key,rev:s.rev,wallet:u.posted,pending:Math.round(u.wallet)-u.posted,
    records:u.records,players,refs,orders,leases,...group};
}
export function fxHandle(d,sess,f,now){
  if(f.v!==1)return {error:'version'};
  if(d.cfg.ranked)return {error:'ranked'};
  const {key,cmd:c}=f,slot=stamp(now);
  if(!sess.userId||!sess.proved?.includes(key)||!c||typeof c.op!=='string')return {error:'permission'};
  if(!d.sqlFirst('SELECT 1 FROM identities WHERE pub_key=? AND user_id=? AND active=1',key,sess.userId)||
    d.sqlFirst('SELECT 1 FROM excluded WHERE pub_key=?',key))return {error:'permission'};
  const s=initial(d,slot);
  if(slot<s.at)return {error:'stale'};
  advance(d,s,slot);
  const u=user(s,key),payload=JSON.stringify(c);
  if(c.op!=='list'){
    if(typeof f.nonce!=='string'||!/^[A-Za-z0-9_-]{8,80}$/.test(f.nonce))return {error:'invalid'};
    const replay=u.requests.find(x=>x.id===f.nonce);
    // The first receipt may have been lost. A retry carries the old cash
    // acknowledgement and must not overwrite current topology or pay again.
    if(replay)return replay.payload===payload?{view:view(d,context(d,s,key,slot))}:{error:'conflict'};
  }
  if(f.topology){
    const p=profile(f.topology);if(!p)return {error:'invalid'};
    u.p=p;
    if(p.ack!==u.posted&&c.op!=='list')return {error:'stale'};
  }
  if(c.op==='list'){
    if(Math.floor(slot/DAY)>Math.floor(s.checkpoint/DAY)&&!checkpoint(d,s))return {error:'market_full'};
    return {view:view(d,context(d,s,key,slot))};
  }
  if(!Number.isSafeInteger(f.slot)||f.slot%SLOT||f.slot>slot||slot-f.slot>SLOT)return {error:'stale'};
  // Limit each actor to 64 decisions per window. A nonce cannot be displaced
  // during its valid lifetime, even by a second tab or a forked local save.
  if(payload.length>4096||u.requests.filter(x=>x.t===slot).length>=64)return {error:'invalid'};
  const next=structuredClone(s),ctx=context(d,next,key,slot);
  const error=order(ctx,c);
  if(error)return {error};
  const who=next.users[key];
  who.requests=who.requests.filter(x=>x.t>=slot-SLOT);
  who.requests.push({id:f.nonce,t:slot,payload});
  next.rev++;
  if(!checkpoint(d,next))return {error:'market_full'};
  d.exchange=next;
  return {view:view(d,ctx)};
}
