// A market outage is measured in broken cable systems. Each cut has its own
// completion time. For links the player runs, the NOC and the ship dispatcher
// own that time, including charters, queues, permits and shared segments.
const OM_SEAS={
  red:{box:[32,12,43.6,30],route:'mrs|sin',via:['cpt','jnb','lax']},
  luzon:{box:[118.5,18.3,124.5,21.9],route:'hkg|tok',via:['sin','gum','syd']},
  taiwan:{box:[117.2,22.5,120.8,25.6],route:'hkg|tpe',via:['mnl','tok','gum']}
};
const omSeaName=z=>z==='red'?tr('ops.sea.red'):z==='luzon'?tr('ops.sea.luzon'):tr('ops.sea.taiwan');
const OM_SEA_CATALOG=new Map();
// Clip a segment against the water box. Fold longitudes first: a Pacific
// segment from -179 to +179 never passes through the Red Sea.
function omSeaCross(pts,[w,s,e,n]){
  if(!pts)return false;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],x=(a[0]+540)%360-180,y=a[1];
    const dx=(b[0]-a[0]+540)%360-180,dy=b[1]-y;
    if(dx===0&&(x<w||x>e)||dy===0&&(y<s||y>n))continue;
    let lo=0,hi=1;
    if(dx){lo=Math.max(lo,((dx>0?w:e)-x)/dx);hi=Math.min(hi,((dx>0?e:w)-x)/dx);}
    if(dy){lo=Math.max(lo,((dy>0?s:n)-y)/dy);hi=Math.min(hi,((dy>0?n:s)-y)/dy);}
    if(lo<=hi)return true;
  }
  return false;
}
function omSeaCatalog(zone){
  if(OM_SEA_CATALOG.has(zone))return OM_SEA_CATALOG.get(zone);
  const {box}=OM_SEAS[zone],units=new Set(),pairs=new Map();
  for(const p of CABLE_PAIRS){
    if(!omSeaCross(p.ll,box))continue;
    for(const u of p.units){
      const seg=CSEG.get(u);
      if(seg&&!omSeaCross(seg.ll,box))continue;
      units.add(u);
      const k=edgeKey(p);
      if(!pairs.has(k))pairs.set(k,new Set());
      pairs.get(k).add(u);
    }
  }
  const catalog={units,pairs};
  OM_SEA_CATALOG.set(zone,catalog);
  return catalog;
}
// Use the built route, including any branching units. A geographically
// nearby system laid outside the strait stays available for diversion.
function omSeaUnits(l,zone,catalog){
  if(l.cable)return linkUnits(l).filter(u=>catalog.units.has(u));
  if(!l.sub||l.kind==='vxc')return [];
  const {box}=OM_SEAS[zone];
  if(l.cs&&sysUnits(l))return geoSegsOr(l,g=>omSeaCross(g.ll,box));
  return omSeaCross(geoLinkPath(l),box)?[l.trench||l.id]:[];
}
function omCrisisClean(s,raw){
  if(!raw||typeof raw!=='object')return null;
  const d=s.day,zone=typeof raw.zone==='string'&&own(OM_SEAS,raw.zone)?raw.zone:'',backups=[];
  const valid=x=>x&&opsRivalKey(x.id)&&omRouteOk(x.k);
  for(const x of omArray(raw.backups,48)){
    if(!valid(x)||typeof x.zone!=='string'||!own(OM_SEAS,x.zone)||!isCity(x.via)||isNoTransit(x.via)||x.k.split('|').includes(x.via))continue;
    if(backups.some(y=>y.id===x.id&&y.zone===x.zone&&y.k===x.k))continue;
    backups.push({id:x.id,k:x.k,via:x.via,zone:x.zone,ready:int(x.ready,0,d+730,d+730)});
  }
  const empty=()=>backups.length?{zone:'',from:0,until:0,cuts:[],impacts:[],backups}:null;
  if(!zone||!Number.isInteger(raw.from)||raw.from<0||raw.from>d||d-raw.from>730)return empty();
  const cuts=[],impacts=[],refs=omSeaCatalog(zone).units;
  for(const x of omArray(raw.cuts,256)){
    if(!x||typeof x.ref!=='string'||x.ref.length>160||cuts.some(y=>y.ref===x.ref))continue;
    const mine=x.mine===true;
    if(!refs.has(x.ref)&&!(mine&&Array.isArray(s.inc)&&s.inc.some(i=>i?.type==='cut'&&i.ref===x.ref)))continue;
    cuts.push({ref:x.ref,mine,until:int(x.until,raw.from,raw.from+730,raw.from)});
  }
  for(const x of omArray(raw.impacts,80))if(valid(x)&&!impacts.some(y=>y.id===x.id&&y.k===x.k)){
    impacts.push({id:x.id,k:x.k,until:int(x.until,raw.from,raw.from+730,raw.from)});
  }
  const until=Math.max(0,...cuts.map(x=>x.until),...impacts.map(x=>x.until));
  return until>d?{zone,from:raw.from,until,cuts,impacts,backups}:empty();
}
function omSeaProtected(c,id,k,d){
  const plan=c.backups.find(b=>b.id===id&&b.zone===c.zone&&b.k===k&&b.ready<=d);
  if(!plan)return false;
  if(!id.startsWith('isp:'))return true;
  const x=S.rv?.r.find(r=>'isp:'+r.k===id&&!r.out);
  return !!x&&x.cities.includes(plan.via)&&k.split('|').every(a=>x.l.some(l=>l.d<=d&&samePair(l,a,plan.via)));
}
function omSeaRivals(c,d,catalog){
  const [a,b]=OM_SEAS[c.zone].route.split('|');
  function lose(f,k,until){
    // Emergency transit or repair mobilisation consumes this operator's
    // actual funds. Don't charge for a second failure in one corridor.
    if(c.impacts.some(x=>x.id===f.id&&x.k===k))return;
    const [u,v]=k.split('|');
    const cost=Math.ceil(waveMo(kmBetween(u,v),true,1)*(until-d)/monLen(d));
    f.balance.cash=Math.max(0,f.balance.cash-cost);
    c.impacts.push({id:f.id,k,until});
  }
  const rivals=opsCompetitors(a,b);
  for(const f of rivals){
    if(f.down)continue;
    if(f.id.startsWith('isp:')){
      // Rival leased routes use the same corridor catalogue. A disabled
      // strand stops appearing in rvEdges(), the map and market supply.
      for(const l of f.balance.l){
        const k=edgeKey(l),units=catalog.pairs.get(k);
        if(!units||l.d>d)continue;
        const until=Math.max(d,...c.cuts.filter(x=>units.has(x.ref)).map(x=>x.until));
        if(until<=d)continue;
        l.d=until;
        if(!omSeaProtected(c,f.id,k,d))lose(f,k,until);
      }
      RVE.n=-1;
      continue;
    }
    // Regional benchmarks do not have drawable links. Only operators
    // present at a landing have to pay to move their traffic.
    const cloud=f.id.startsWith('cloud:'),k=OM_SEAS[c.zone].route;
    if(!cloud&&!NET[f.id.slice(4)].pops.some(p=>p===a||p===b))continue;
    if(omSeaProtected(c,f.id,k,d))continue;
    const until=Math.min(c.until,d+4+hstr(f.id+c.zone+d)%12);
    lose(f,k,until);
    if(cloud){
      const v=S.hs.rv;
      if(!v.dn||v.dn.until<=d)v.dn={w:f.i,reg:CITY[b].reg,until};
    }
  }
}
// Called only by the morning simulation, before routing and billing. One
// incident per cut unit, even if ten different customers share the fault.
function omCrisisStart(zone,d=S.day){
  if(!opsOn()||d!==S.day||!own(OM_SEAS,zone))return false;
  const m=S.hub.market;
  if(m.crisis?.zone&&m.crisis.until>d)return false;
  const catalog=omSeaCatalog(zone),units=new Map();
  for(const u of catalog.units)units.set(u,null);
  for(const l of S.links)if(!(l.ready>d)&&!(l.cut>d)){
    for(const u of omSeaUnits(l,zone,catalog))if(!units.get(u))units.set(u,l);
  }
  const cuts=[];
  for(const [ref,l] of units){
    let until=d+9+hstr(S.asn+'|'+ref+'|'+d)%23;
    if(l){
      const hit=S.links.filter(x=>cutHits(x,ref));
      for(const x of hit)x.cut=Math.max(x.cut||0,until);
      const i={type:'cut',ref,until,cost:Math.max(4000,Math.round(hit.reduce((n,x)=>n+(x.mo||0),0)/2)),
        msg:tr('ops.sea.damage',{zone:omSeaName(zone)})+cutNote(ref)};
      addInc(i);
      if(shipsOn()&&l.sub)shipCut(i,l);
      until=i.until;
    }
    cuts.push({ref,mine:!!l,until});
  }
  const c=m.crisis={zone,from:d,until:Math.max(d,...cuts.map(x=>x.until)),cuts,impacts:[],backups:m.crisis?.backups||[]};
  omSeaRivals(c,d,catalog);
  return true;
}
// Re-read actual NOC repair times, including an expedited charter. The last
// remaining cut, not an event timer, determines when scarcity disappears.
function omCrisisMorning(d){
  const m=S.hub.market,c=m.crisis;
  if(c?.zone){
    for(const x of c.cuts)if(x.mine){
      const i=S.inc.find(i=>i.type==='cut'&&i.ref===x.ref&&i.start===c.from);
      x.until=i?i.until:Math.min(x.until,d);
    }
    // A leased rival wave returns with its system unless the operator has
    // already rescheduled it independently (e.g. during a price war).
    for(const x of c.impacts)if(x.id.startsWith('isp:')){
      const units=omSeaCatalog(c.zone).pairs.get(x.k);
      const at=Math.max(c.from,...c.cuts.filter(y=>units?.has(y.ref)).map(y=>y.until));
      if(at===x.until)continue;
      const f=S.rv?.r.find(y=>'isp:'+y.k===x.id),l=f?.l.find(y=>edgeKey(y)===x.k);
      if(l&&l.d===x.until){l.d=at;RVE.n=-1;}
      x.until=at;
    }
    c.until=Math.max(0,...c.cuts.map(x=>x.until),...c.impacts.map(x=>x.until));
    if(c.until>d)return;
    c.zone='';
  }
  // Skip the transition and quiet worlds. No additional RNG draw on normal
  // days, and reloading an hour does not reroll the calendar.
  const scale=chaosMul();
  if(!scale||!rule('market')||d<180||d-S.hub.start<90||mkOn()||chFrozen())return;
  const interval=Math.round((S.hub.strict?220:365)/scale),cycle=Math.floor(d/interval);
  if(d%interval!==hstr(S.asn+'|sea|'+cycle)%interval)return;
  const zones=Object.keys(OM_SEAS);
  omCrisisStart(zones[(hstr('sea|'+S.asn)+cycle)%zones.length],d);
}
// Buy one physically separate path after a prolonged outage. ISPs prefer
// existing POPs, then try the regional alternatives. Opening a missing POP
// still obeys their cash, construction and competition limits.
function omSeaLearn(c,x,rival,d){
  if(c.backups.some(p=>p.id===x.id&&p.zone===c.zone&&p.k===x.k))return;
  const [a,b]=x.k.split('|'),bank=rival.balance,isp=x.id.startsWith('isp:');
  if(isp&&(bank.out||rvNet0(bank).sat))return;
  const catalog=omSeaCatalog(c.zone),key=via=>[edgeKey({a,b:via}),edgeKey({a:via,b})];
  const choices=new Set([...(isp?bank.cities:[]),...OM_SEAS[c.zone].via]);
  const km=v=>kmBetween(a,v)+kmBetween(v,b);
  for(const via of [...choices].sort((p,q)=>km(p)-km(q))){
    if(!isCity(via)||isNoTransit(via)||via===a||via===b||cnCity(via)!==cnCity(a)&&cnCity(a)===cnCity(b))continue;
    if(geoNoTalk(a,via)||geoNoTalk(via,b)||key(via).some(k=>catalog.pairs.has(k)))continue;
    const pop=isp&&!bank.cities.includes(via);
    if(pop&&(!rvCan(bank,d,[via])||bank.bd.some(y=>y.c===via)))continue;
    const missing=[a,b].filter(u=>!isp||!bank.l.some(l=>samePair(l,u,via)));
    if(isp&&bank.l.length+missing.length>RV_LMAX)continue;
    const fee=missing.reduce((n,u)=>n+Math.ceil(waveMo(kmBetween(u,via),isSub(u,via),1)*3),0);
    if(bank.cash<fee+(pop?rvCost(bank,via):0))continue;
    let ready=d+Math.max(2,leadDays(IRU_DAYS));
    if(isp){
      if(pop){
        const build=rvStart(d,rival.i,via,'c');
        if(!build)continue;
        if(!RV_ROSTER[bank.k].bust)bank.cash-=rvCost(bank,via);
        ready=Math.max(ready,build.d);
      }
      for(const u of missing)rvLinkAdd(bank,u,via,'lit',ready,0);
      for(const u of [a,b])ready=Math.max(ready,bank.l.find(l=>samePair(l,u,via)).d);
      RVE.n=-1;
    }
    bank.cash-=fee;
    c.backups.unshift({id:x.id,zone:c.zone,k:x.k,via,ready});
    c.backups.length=Math.min(48,c.backups.length);
    break;
  }
}
function omCrisisDay(r,d=S.day){
  const c=S.hub?.market.crisis;
  if(!c?.zone||d<c.from+2||d>=c.until||chFrozen())return;
  const rivals=opsCompetitors(...OM_SEAS[c.zone].route.split('|'));
  for(const x of c.impacts){
    const f=rivals.find(y=>y.id===x.id);
    if(f&&x.until>d&&f.balance.cash>0)omSeaLearn(c,x,f,d);
  }
}
// Build a residual graph once per routing. Keep physical standby capacity
// separate from already delivered rescue work. Parallel members add, two
// hops are limited by both routers and their weakest span.
const OM_SEA_ROOM=new WeakMap();
function omSeaRoom(c,r){
  const old=OM_SEA_ROOM.get(r);
  if(old?.c===c&&old.day===S.day&&old.reserve===S.hub.market.reserve)return old;
  const room=new Map(),lost=new Map(),routes=new Map(),active=new Set();
  const net=S.hub.market,hold=1-net.reserve/100;
  for(const x of c.cuts)if(x.until>S.day)active.add(x.ref);
  const add=(m,k,g)=>m.set(k,(m.get(k)||0)+g);
  const edge=(u,v,g)=>{
    if(!room.has(u))room.set(u,new Map());
    add(room.get(u),v,g);
  };
  for(const l of S.links){
    if(!['wave','df','spec'].includes(l.kind)||l.ready>S.day||!omPermitted(l))continue;
    const k=edgeKey(l);
    if(linkDown(l)){
      if(linkUnits(l).some(u=>active.has(u))||active.has(l.trench||l.id))add(lost,k,omBase(l));
      continue;
    }
    if(!popUp(l.a)||!popUp(l.b))continue;
    const g=Math.max(0,omBase(l)*hold-(r.load[l.id]||0));
    if(g>0){edge(l.a,l.b,g);edge(l.b,l.a,g);}

  }
  for(const x of net.book){
    if(x.side==='buy'||!omLive(x))continue;
    const f=r.hubFlows?.find(y=>y.id===x.id);
    if(f&&(x.t==='rescue'||f.route.length>2))add(routes,x.k,f.used);
  }
  const get=c=>Math.max(0,(r.nodeCap[c]||0)*hold-(r.nodeLoad[c]||0));
  const spare=(a,b)=>{
    const A=room.get(a),B=room.get(b);
    if(!A||!B)return 0;
    let g=0;
    for(const [mid,q] of A){
      if(!B.has(mid)||isNoTransit(mid)||cnCity(a)===cnCity(b)&&cnCity(a)!==cnCity(mid))continue;
      g+=Math.min(q,B.get(mid),get(mid));
    }
    return Math.min(g,get(a),get(b));
  };
  const result={c,day:S.day,reserve:net.reserve,active,lost,routes,spare};
  OM_SEA_ROOM.set(r,result);
  return result;
}
function omCrisisInfo(v,r=R){
  const c=S.hub?.market?.crisis;
  if(!c?.zone||S.day>=c.until||!r)return null;
  const k=typeof v==='string'?v:v?.k;
  if(!omRouteOk(k))return null;
  const {zone,from,until}=c,units=omSeaCatalog(zone).pairs.get(k);
  const room=omSeaRoom(c,r),broken=room.lost.get(k)||0;
  const impacts=c.impacts.filter(x=>x.k===k&&x.until>S.day&&!omSeaProtected(c,x.id,k,S.day));
  if(!units&&!broken&&!impacts.length)return null;
  const [a,b]=k.split('|');
  const systems=new Set(cablesFor(a,b).map(x=>x.cid)),offline=new Set();
  for(const u of units||[]){
    const name=u.split(':')[1];systems.add(name);
    if(room.active.has(u))offline.add(name);
  }
  // Market reference supply is shared over the carrier systems on this
  // corridor. One cut on a branch never counts as three failed cables.
  const market=brMarket(a,b)*85+60;
  const outside=market*offline.size/Math.max(1,systems.size);
  const base=market+broken+100*impacts.length;
  const missing=outside+broken+100*impacts.length;
  const backups=c.backups.filter(x=>x.zone===c.zone&&x.k===k&&omSeaProtected(c,x.id,k,S.day));
  const alternate=room.spare(a,b)+(room.routes.get(k)||0)+100*backups.length;
  const loss=missing/base,detour=Math.min(missing,alternate)/base;
  return {zone,from,until,loss,detour,gap:Math.max(0,loss-detour),repairs:room.active.size};
}
const omCrisis=v=>omCrisisInfo(v)?.gap||0;
