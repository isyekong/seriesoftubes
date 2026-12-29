// Each January is independently seekable. Delta rows use physical link ids:
// two parallel waves between the same cities must survive a round trip.
const JOURNAL_CACHE=new WeakMap();
const JOURNAL_MARKS=['first','border','terabit','cable','migrate','merge','award','bid','tech','unit','hub','defence','lead','crisis'];
const journalNew=d=>({v:1,from:d,frames:[],marks:[]});
const journalDay=(d,s)=>Number.isSafeInteger(d)&&d>=0&&d<=s.day;
const journalKey=k=>typeof k==='string'&&k.length>0&&k.length<=100&&!/[<>\u0000-\u001f]/.test(k)&&!own(Object.prototype,k);
const journalValue=n=>Number.isFinite(n)&&Math.abs(n)<1e18?n:0;
function journalClean(s){
  const raw=s.journal;
  if(raw?.v!==1||!journalDay(raw.from,s)||!hubEligible(s))return null;
  const j=journalNew(raw.from),list=a=>Array.isArray(a)?a:[];
  for(const x of list(raw.marks)){
    if(journalDay(x?.d,s)&&x.d>=j.from&&JOURNAL_MARKS.includes(x.k)&&(!x.c||isCity(x.c)))
      j.marks.push({d:x.d,k:x.k,c:x.c||null});
  }
  let previous=j.from;
  for(const f of list(raw.frames)){
    if(!journalDay(f?.d,s)||f.d<previous||!j.frames.length&&!f.base)continue;
    const cities=[],links=[];
    for(const row of list(f.cities)){
      if(!Array.isArray(row)||!isCity(row[0]))continue;
      cities.push(row.length===1?[row[0]]:[row[0],int(row[1],0,RG_TOP,0),int(row[2],0,128,1)]);
    }
    for(const row of list(f.links)){
      if(!Array.isArray(row)||!journalKey(row[0]))continue;
      if(row.length===1)links.push([row[0]]);
      else if(isCity(row[1])&&isCity(row[2])&&row[1]!==row[2])links.push([row[0],row[1],row[2],int(row[3],0,15,0),Math.max(0,journalValue(row[4]))]);
    }
    j.frames.push({d:f.d,base:!!f.base,cities,links,rev:journalValue(f.rev),cost:journalValue(f.cost),cash:journalValue(f.cash),served:journalValue(f.served)});
    previous=f.d;
  }
  return j;
}
function journalEvent(k,c=null){
  const j=S.journal;
  if(!j||!JOURNAL_MARKS.includes(k)||j.marks.some(x=>x.d===S.day&&x.k===k&&x.c===c))return;
  j.marks.push({d:S.day,k,c});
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
  let from=Math.max(0,i);
  while(from>0&&!j.frames[from].base)from--;
  for(let n=from;n<=i;n++)journalApply(state,j.frames[n]);
  return state;
}
function journalDelta(before,now,base){
  const changes=[];
  for(const [k,a] of now){
    const old=before.get(k);
    if(base||!old||a.some((x,i)=>old[i]!==x))changes.push(a);
  }
  if(!base)for(const k of before.keys())if(!now.has(k))changes.push([k]);
  return changes;
}
function journalScan(r){
  const j=S.journal;
  if(!j||!r)return;
  const prev=j.frames.at(-1),base=!prev||cal(prev.d).y!==cal(S.day).y;
  if(prev&&prev.d>S.day)return;
  const old=JOURNAL_CACHE.get(j)||journalAt(j,j.frames.length-1);
  const state={cities:new Map(),links:new Map()};
  for(const c in S.pops){
    const p=S.pops[c];
    state.cities.set(c,[c,p.rgen||0,p.routers||1]);
  }
  let cross=false;
  for(const l of S.links){
    const flags=(l.sub?1:0)|(l.own?2:0)|(l.kind==='df'?4:0)|(l.ready>S.day?8:0);
    state.links.set(l.id,[l.id,l.a,l.b,flags,Math.round(capOf(l))]);
    if(CITY[l.a]?.cc!==CITY[l.b]?.cc&&!(flags&8))cross=true;
  }
  // No retroactive milestones on imports whose construction date is unknown.
  if(!prev&&S.day===0&&S.pops[S.home])journalEvent('first',S.home);
  if((prev||S.day===0)&&cross&&!j.marks.some(m=>m.k==='border'))journalEvent('border');
  if((prev||S.day===0)&&r.served>=1000&&!j.marks.some(m=>m.k==='terabit'))journalEvent('terabit');
  const cities=journalDelta(old.cities,state.cities,base),links=journalDelta(old.links,state.links,base);
  if(!base&&!cities.length&&!links.length&&j.marks.at(-1)?.d!==S.day)return;
  JOURNAL_CACHE.set(j,state);
  const last={rev:Math.round(r.revMo||0),cost:Math.round(r.costMo||0),cash:Math.round(S.cash),served:Math.round(r.served||0)};
  if(!base&&!cities.length&&!links.length&&prev.d===S.day){Object.assign(prev,last);return;}
  j.frames.push({d:S.day,base,cities,links,...last});
}
