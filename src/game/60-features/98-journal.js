// A checkpoint each year, a financial reading each month and a delta for
// physical changes. No customer names, offers or account information here.
// Cities: id, router gen/count, IX and PNI counts, outage.
// Links: id, endpoints, flags, capacity, path index, chassis, channels, pairs.
// The path table is shared across years, parallel waves and status changes.
const JOURNAL_CACHE=new WeakMap(),JOURNAL_GEOM=new WeakMap();
const JOURNAL_MARKS=['first','border','terabit','cable','migrate','merge','award','bid','tech','unit','hub','defence','lead','crisis',
  'continent','expand','remove','outage','record','market'];
const journalNew=d=>({v:1,from:d,frames:[],marks:[],paths:[],record:0});
const journalDay=(d,s)=>Number.isSafeInteger(d)&&d>=0&&d<=s.day;
const journalKey=k=>typeof k==='string'&&k.length>0&&k.length<=100&&!/[<>\u0000-\u001f]/.test(k)&&!own(Object.prototype,k);
const journalValue=n=>Number.isFinite(n)&&Math.abs(n)<1e18?n:0;
function journalClean(s){
  const raw=s.journal;
  if(raw?.v!==1||!journalDay(raw.from,s)||!hubEligible(s))return null;
  const j=journalNew(raw.from),list=a=>Array.isArray(a)?a:[];
  j.record=Math.max(0,journalValue(raw.record));
  for(const p of list(raw.paths)){
    const ok=Array.isArray(p)&&p.length>=4&&p.length%2===0&&p.length<=8192&&
      p.every(x=>Number.isSafeInteger(x)&&Math.abs(x)<1e7);
    j.paths.push(ok?p.slice():[]);
  }
  for(const x of list(raw.marks)){
    if(journalDay(x?.d,s)&&x.d>=j.from&&JOURNAL_MARKS.includes(x.k)&&(!x.c||isCity(x.c)))
      j.marks.push({d:x.d,k:x.k,c:x.c||null,...(x.g>0?{g:journalValue(x.g)}:{})});
  }
  let previous=j.from;
  for(const f of list(raw.frames)){
    if(!journalDay(f?.d,s)||f.d<previous||!j.frames.length&&!f.base)continue;
    const cities=[],links=[];
    for(const row of list(f.cities)){
      if(!Array.isArray(row)||!isCity(row[0]))continue;
      const a=[row[0]];
      if(row.length>1)a.push(int(row[1],0,RG_TOP,0),int(row[2],0,128,1));
      if(row.length>=6)a.push(int(row[3],0,1e5,0),int(row[4],0,1e5,0),row[5]===1?1:0);
      cities.push(a);
    }
    for(const row of list(f.links)){
      if(!Array.isArray(row)||!journalKey(row[0]))continue;
      if(row.length===1){links.push([row[0]]);continue;}
      if(!isCity(row[1])||!isCity(row[2])||row[1]===row[2])continue;
      const a=[row[0],row[1],row[2],int(row[3],0,255,0),Math.max(0,journalValue(row[4]))];
      if(row.length>=9)a.push(int(row[5],-1,j.paths.length-1,-1),journalKey(row[6])?row[6]:'',
        int(row[7],0,1e6,0),int(row[8],0,1e5,0));
      links.push(a);
    }
    j.frames.push({d:f.d,base:!!f.base,cities,links,rev:journalValue(f.rev),cost:journalValue(f.cost),
      cash:journalValue(f.cash),served:journalValue(f.served)});
    previous=f.d;
  }
  return j;
}
function journalEvent(k,c=null,g=0){
  const j=S.journal;
  if(!j||!JOURNAL_MARKS.includes(k)||c&&!isCity(c))return;
  for(let i=j.marks.length-1;i>=0&&j.marks[i].d===S.day;i--){
    const m=j.marks[i];
    if(m.k===k&&m.c===c){if(g>0)m.g=Math.max(g,m.g||0);return;}
  }
  j.marks.push({d:S.day,k,c,...(g>0?{g}:{})});
}
function journalApply(state,f){
  for(const key of ['cities','links']){
    const m=state[key];
    if(f.base)m.clear();
    for(const a of f[key])if(a.length===1)m.delete(a[0]);else m.set(a[0],a);
  }
}
function journalAt(j,i){
  const state={cities:new Map(),links:new Map()};
  if(!j?.frames?.[i])return state;
  let from=i;
  while(from>0&&!j.frames[from].base)from--;
  for(let n=from;n<=i;n++)journalApply(state,j.frames[n]);
  return state;
}
function journalDelta(before,now,base){
  const changes=[];
  for(const [k,a] of now){
    const old=before.get(k);
    if(base||!old||a.length!==old.length||a.some((x,i)=>old[i]!==x))changes.push(a);
  }
  if(!base)for(const k of before.keys())if(!now.has(k))changes.push([k]);
  return changes;
}
// Freeze the rendered path, including joined spans, engineered sea paths
// and dateline wrapping. Quantize to 1/64 map unit (<0.25 px at max zoom).
// Do not rebuild the polylines every day on a thousand-line backbone.
function journalShapes(j){
  if(typeof linkGeom!=='function')return null;
  let cache=JOURNAL_GEOM.get(j);
  if(!cache){
    cache={ids:new Map(j.paths.map((p,i)=>[p.join(','),i]))};
    JOURNAL_GEOM.set(j,cache);
  }
  const rows=cache.rows;
  if(rows?.length===S.links.length&&rows.every((a,i)=>{
    const l=S.links[i];
    return a.l===l&&a.a===l.a&&a.b===l.b&&a.key===gKey(l)&&a.cable===l.cable&&a.spans===l.spans&&a.path===l.seaPath;
  }))return rows;
  const pairs=pairIdx(),idx=new Map();
  cache.rows=S.links.map(l=>{
    const key=gKey(l);
    if(!idx.has(key)){
      const pts=linkGeom(l,pairs.get(edgeKey(l))).pts,packed=[];
      for(const [x,y] of pts)packed.push(Math.round(x*64),Math.round(y*64));
      const token=packed.join(',');
      if(!cache.ids.has(token)){cache.ids.set(token,j.paths.length);j.paths.push(packed);}
      idx.set(key,cache.ids.get(token));
    }
    return {l,a:l.a,b:l.b,key,path:l.seaPath,cable:l.cable,spans:l.spans,id:idx.get(key)};
  });
  return cache.rows;
}
function journalRecords(j,old,allowed){
  let g=0,c=null;
  const check=(n,a)=>{if(n>g&&isCity(a)){g=n;c=a;}};
  for(const b of S.biz)check(b.bw,b.city);
  for(const b of S.hub?.major?.deals||[])check(omMajorG(b),b.routes[0]?.split('|')[0]);
  for(const b of S.hub?.market?.book||[])if(b.side==='sell')check(b.g,b.k.split('|')[0]);
  if(g>j.record){j.record=g;if(allowed)journalEvent('record',c,g);}
  if(!allowed)return;
  if(old.cities.size>Object.keys(S.pops).length)journalEvent('remove');
  if(!old.cities.size&&S.pops[S.home])journalEvent('first',S.home);
}
function journalScan(r){
  const j=S.journal;
  if(!j||!r)return;
  const prev=j.frames.at(-1),base=!prev||cal(prev.d).y!==cal(S.day).y;
  if(prev&&prev.d>S.day)return;
  const old=JOURNAL_CACHE.get(j)||journalAt(j,j.frames.length-1);
  const state={cities:new Map(),links:new Map()},pni={};
  const allowed=!!prev||S.day===0;
  journalRecords(j,old,allowed);
  for(const x of S.pni)pni[x.city]=(pni[x.city]||0)+1;
  for(const c in S.pops){
    const p=S.pops[c],was=old.cities.get(c),down=p.down>S.day?1:0;
    const ix=ixIdsIn(c).filter(x=>S.ixp[x]!=null).length;
    state.cities.set(c,[c,p.rgen||0,p.routers||1,ix,pni[c]||0,down]);
    if(allowed&&was&&down&&was[5]===0)journalEvent('outage',c);
  }
  const shapes=journalShapes(j);
  const continent=x=>x.reg==='CN'?'AS':x.reg;
  let border,across,cable,upgraded,failure;
  for(const [i,l] of S.links.entries()){
    const was=old.links.get(l.id),building=l.ready>S.day;
    const cut=!building&&linkDown(l),cap=Math.round(capOf(l));
    const flags=(l.sub?1:0)|(l.own?2:0)|(l.kind==='df'?4:0)|(building?8:0)|
      (cut?16:0)|(l.standby?32:0)|(l.ma?64:0);
    state.links.set(l.id,[l.id,l.a,l.b,flags,cap,shapes?.[i].id??-1,l.sys||l.kind||'',l.ch?.length||0,l.pairs||0]);
    if(!building&&!cut){
      const a=CITY[l.a],b=CITY[l.b];
      if(a.cc!==b.cc)border=l.b;
      if(continent(a)!==continent(b))across=l.b;
      if(l.sub&&l.own&&(!was||(was[3]&8)))cable=l.a;
      if(was&&!(was[3]&24)&&cap>was[4]&&l.ch?.length>was[7])upgraded=l.a;
    }
    if(cut&&was&&!(was[3]&24)&&was[4]>0)failure=l.a;
  }
  if(allowed){
    if(border&&!j.marks.some(m=>m.k==='border'))journalEvent('border',border);
    if(across&&!j.marks.some(m=>m.k==='continent'))journalEvent('continent',across);
    if(r.served>=1000&&!j.marks.some(m=>m.k==='terabit'))journalEvent('terabit');
    if(cable)journalEvent('cable',cable);
    if(failure)journalEvent('outage',failure);
    if(upgraded)journalEvent('expand',upgraded);
    if(old.links.size>state.links.size)journalEvent('remove');
  }
  const cities=journalDelta(old.cities,state.cities,base),links=journalDelta(old.links,state.links,base);
  const changed=cities.length||links.length;
  if(!base&&!changed&&j.marks.at(-1)?.d!==S.day&&monthIdx(prev.d)===monthIdx(S.day))return;
  JOURNAL_CACHE.set(j,state);
  const last={rev:Math.round(r.revMo||0),cost:Math.round(r.costMo||0),cash:Math.round(S.cash),served:Math.round(r.served||0)};
  if(!base&&!changed&&prev.d===S.day){Object.assign(prev,last);return;}
  j.frames.push({d:S.day,base,cities,links,...last});
}
