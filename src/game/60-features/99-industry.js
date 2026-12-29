// One cohort per place of origin. Moving it changes its ingress, never its
// identity or size. New capacity enters the ledger only as explicit growth.
function industryClean(raw,s){
  const n={sites:{},firms:[],log:[],pacts:[],last:s.day,from:int(raw?.from,0,s.day,s.day),posted:0};
  for(const [c,x] of Object.entries(txObj(raw?.sites)))if(isCity(c)&&x){
    n.sites[c]={score:omNum(x.score,1),days:int(x.days,0,s.day,0),moves:int(x.moves,0,1e5,0),
      quality:omNum(x.quality,1),target:omNum(x.target,1),links:omNum(x.links,1e8)};
  }
  const seen=new Set();
  for(const x of omArray(raw?.firms,CITIES.length)){
    if(!x||!isCity(x.a)||!isCity(x.c)||!industryZone(x.a,x.c,s)||seen.has(industryOrigin(x.a)))continue;
    const base=int(x.base,1,80,0),extra=int(x.extra,0,base*2,0);
    if(!base)continue;
    seen.add(industryOrigin(x.a));
    n.firms.push({a:x.a,c:x.c,base,extra,since:int(x.since,0,s.day,s.day),moves:int(x.moves,0,1e5,0)});
  }
  for(const x of omArray(raw?.log,20))if(x&&isCity(x.a)&&isCity(x.c)&&Number.isInteger(x.d)&&x.d<=s.day&&x.d>=0)
    n.log.push({d:x.d,a:x.a,c:x.c,g:int(x.g,1,240,1)});
  industryPactClean(n,raw,s);
  return n;
}
function industryOrigin(c){return OCN_AT.has(c)?ocnKey(c):c;}
function industryZone(a,b,s=S){
  // Data cannot migrate across the mainland boundary. Cloud tenants also
  // stay within their original service jurisdiction.
  return cnCity(a)===cnCity(b)&&(s.charter!=='hyper'||CITY[a].cc===CITY[b].cc)&&
    regCont(CITY[a].reg)===regCont(CITY[b].reg)&&!isNoTransit(b);
}
function industryLocation(c){return S.hub.industry.sites[c];}
function industryRank(c){
  const m=industryLocation(c)?.score||0;
  return m>=.8?3:m>=.49?2:m>=.19?1:0;
}
function industryHeld(c){
  if(!opsOn()||!S.hub.industry?.firms.length)return 0;
  const key=industryOrigin(c);
  let g=0;
  for(const x of S.hub.industry.firms)if(industryOrigin(x.c)===key)g+=x.base+x.extra;
  return g;
}
function industryTotals(){
  const n=S.hub.industry;
  let base=0,growth=0,moved=0;
  for(const x of n.firms){
    base+=x.base;growth+=x.extra;
    if(x.c!==x.a)moved+=x.base+x.extra;
  }
  return {base,growth,moved,total:base+growth};
}
// Collected once before flow construction. The city loop performs one
// numeric lookup; the packet-routing loop never touches portfolio objects.
function industryDemand(r){
  const firms=S.hub.industry?.firms;
  if(!firms?.length)return null;
  const work=new Float64Array(CITIES.length);
  for(const x of firms){
    if(!S.pops[x.c]||cnCity(x.c)&&!cnOk())continue;
    work[CIDX[x.c]]+=x.base+x.extra;
  }
  for(const c in S.pops){
    const g=work[CIDX[c]];if(!g)continue;
    const m=r.tide.mix[c]||(r.tide.mix[c]={});
    m.office=(m.office||0)+g;
  }
  return r.industry=work;
}
function industryCity(c,r,links){
  const online=popUp(c)&&(!cnCity(c)||cnOk()),routes=links||S.links.filter(l=>l.a===c||l.b===c);
  let sea=0,capacity=0,count=0;
  if(online)for(const l of routes)if(!l.fwv&&!linkDown(l)&&capOf(l)>0){
    const g=omBase(l);
    capacity+=g;count++;if(l.sub)sea+=g;
  }
  let ix=0;
  if(online)for(const key of ixIdsIn(c)){
    if(S.ixp[key]!==undefined&&!(S.ev.ixdown?.[key]>S.day)&&!isRemote(key)&&ixSessions(key).size)ix+=ixCap(key);
  }
  const room=hsGrid(c),cost=colo(c)*ocnSiteIndex(c);
  const congestion=(r.nodeLoad[c]||0)/Math.max(1,r.nodeCap[c]||0);
  const quality=online?sfOf(r,c):0;
  const edge=online&&S.caches.some(x=>x.city===c&&r.useCache[x.id]>0&&cacheOkAt(NET[x.net],c));
  const cloud=online&&!!S.hs&&hsLive(c);
  const units=S.hub.group.units;
  const active=k=>units.some(x=>x.k===k&&(x.a===c||x.b===c)&&opsDelivered(r,'division'+k)>=.98);
  const peering=online&&S.pni.some(x=>x.city===c&&r.usePni[x.id]>0&&pniOn(x));
  const traffic=(r.citySrv[c]||0)+(r.nodeLoad[c]||0);
  const busy=clamp((congestion-.72)*2.7,0,1);
  const target=!online||quality<.9||!capacity||traffic<1?0:clamp(
    .23*quality+.1*Math.min(1,room/350)+.05/Math.max(.8,cost)+
    .16*Math.min(1,capacity/3200)+.16*Math.min(1,count/5)+
    .14*Math.min(1,sea/800)+.13*Math.min(1,ix/400)+
    .10*Number(edge||active('edge'))+.12*Number(cloud||active('compute'))+
    .06*Number(peering)-busy*.54,0,1);
  return {target,quality,capacity,sea,ix,congestion,room,cost,count};
}
function industryWeek(n,r){
  const byCity=new Map();
  for(const l of S.links)for(const c of [l.a,l.b]){
    if(!byCity.has(c))byCity.set(c,[]);
    byCity.get(c).push(l);
  }
  for(const c of new Set([...Object.keys(n.sites),...Object.keys(S.pops)])){
    const site=n.sites[c]||(n.sites[c]={score:0,days:0,moves:0});
    const before=industryRank(c),v=industryCity(c,r,byCity.get(c)||[]);
    site.quality=v.quality;site.target=v.target;site.links=v.capacity;
    site.days=v.target>=.5?site.days+7:0;
    const step=v.target>site.score?.001+.00125*v.target:.0045;
    site.score+=clamp(v.target-site.score,-step,step);
    if(industryRank(c)>before)hubEvent('hub',c);
  }
}
// Organic additions and transfers are separate passes, so a migration-only
// quarter can be compared byte for byte even when a POP has been retired.
function industryAdd(n,r,annual){
  const occupied=new Set(n.firms.map(x=>industryOrigin(x.a)));
  for(const c in n.sites){
    const z=n.sites[c],origin=industryOrigin(c);
    if(occupied.has(origin)||!popUp(c)||z.days<84||z.quality<.95||cnCity(c)&&cnPark(CITY[c])||!industryZone(c,c))continue;
    const base=Math.max(2,Math.min(80,Math.round(CITY[c].P*.018)));
    if(cnCity(c)&&ocnProvinceRoom(c)<base)continue;
    n.firms.push({a:c,c,base,extra:0,since:S.day,moves:0});
    occupied.add(origin);
  }
  if(annual)for(const x of n.firms){
    const z=n.sites[x.c];
    if(!z||z.days<365||z.target<.65||x.since>S.day-365)continue;
    const g=Math.min(Math.ceil(x.base*.07),2*x.base-x.extra);
    if(g>0&&(!cnCity(x.c)||ocnProvinceRoom(x.c)>=g))x.extra+=g;
  }
}
function industryMigrate(n){
  const cities=Object.keys(n.sites).filter(c=>popUp(c)&&(!cnCity(c)||cnOk()&&!cnPark(CITY[c])));
  const occupied=new Float64Array(CITIES.length);
  for(const x of n.firms)occupied[CIDX[x.c]]+=x.base+x.extra;
  const magnets=new Set(cities.filter(c=>worldPull(c)>0));
  const appeal=c=>{
    const q=n.sites[c];if(!q||!popUp(c))return -1;
    return q.score*.6+q.target*.4+(magnets.has(c)?.32:0)-occupied[CIDX[c]]/Math.max(40,hsGrid(c)*.85);
  };
  for(const x of n.firms){
    if(x.since>S.day-180&&popUp(x.c))continue;
    let best=x.c,value=appeal(x.c)+.14;
    const g=x.base+x.extra;
    for(const c of cities){
      const z=n.sites[c];
      if(c===x.c||z.target<.52||z.quality<.97||!industryZone(x.a,c)||noTalk(x.a,c))continue;
      const score=appeal(c)-g/Math.max(40,hsGrid(c)*.85);
      if(score<=value||cnCity(c)&&industryOrigin(c)!==industryOrigin(x.c)&&ocnProvinceRoom(c)<g)continue;
      best=c;value=score;
    }
    if(best===x.c)continue;
    n.log.unshift({a:x.c,c:best,d:S.day,g});n.log.length=Math.min(n.log.length,20);
    occupied[CIDX[x.c]]-=g;occupied[CIDX[best]]+=g;
    x.c=best;x.since=S.day;x.moves++;n.sites[best].moves++;
  }
}
function industryFinance(r){
  let income=0,cost=0;
  for(const x of S.hub.industry.firms){
    const c=x.c,g=x.base+x.extra;
    if(!r.industry?.[CIDX[c]]||!popUp(c))continue;
    const quality=sfBiz(r,c);
    income+=Math.round(g*121*quality);
    cost+=Math.round(g*(31*colo(c)*ocnSiteIndex(c)+(S.hub.strict?Math.max(0,.98-quality)*55:0)));
  }
  for(const x of S.hub.industry.pacts)if(x.until>S.day){
    const bill=industryBill(x,r);income+=bill.income;cost+=bill.cost;
  }
  return {income,cost};
}
function industryDay(r){
  const n=S.hub.industry;
  if(n.last>=S.day)return;
  n.last=S.day;
  if(hubUnlocked('division')){
    if(S.day%7===0)industryWeek(n,r);
    if(S.day%90===0){
      industryAdd(n,r,cal(S.day).y!==cal(Math.max(0,S.day-90)).y);
      industryMigrate(n);
    }
  }
  industryAgreements(n,r);
}
