// A dated record is permanent. The current streak and a completed trophy
// are separate: missing a winter event must not erase last year's win.
const OCN_BADGES=['triple','reach','compute','evening','gala','gateway','cdn','cloud'];
const ocnBadges=()=>[tr('ops.badge.triple'),tr('ops.badge.reach'),tr('ops.badge.compute'),tr('ops.badge.evening'),
  tr('ops.badge.gala'),tr('ops.badge.gateway'),tr('ops.badge.cdn'),tr('ops.badge.cloud')];
function ocnAwardClean(raw,s){
  const won={},day=raw?.day;
  for(const k of OCN_BADGES)if(journalDay(raw?.won?.[k],s))won[k]=raw.won[k];
  return {won,day:journalDay(day,s)?day:-1,gala:int(raw?.gala,0,7,0),evening:int(raw?.evening,0,30,0)};
}
// 19:00–23:00 UTC+8. Evaluate each hour of each city with demand. Using
// daily averages here could hide an entire failed hour in a small city.
function ocnEvening(r,sites){
  const series=r.tide?.series;
  if(!series)return false;
  for(let h=11;h<15;h++){
    let demand=0;
    for(const c of sites){
      const g=series.cityDem[c]?.[h]||0;
      if(g<=0)continue;
      if((series.citySrv[c]?.[h]||0)<.98*g)return false;
      demand+=g;
    }
    if(!(demand>0))return false;
  }
  return true;
}
function ocnAwardFacts(r){
  const sites=ocnSites(),network=sites.filter(c=>cnOk()&&popUp(c)),active=network.filter(c=>r.citySrv[c]>0);
  const markets=new Set(sites.map(ocnKey)),small=markets.size<4,delivered=new Set(active);
  // Compact mode can retain every province while omitting the licensed
  // western campuses. That changes only the compute objective.
  const metro=small||!ocnPoolOpen();
  const good=S.hub.cn.deals.filter(x=>ocnSettle(x,r).quality>=.98);
  let west=0;
  for(const x of good){
    delivered.add(x.a);delivered.add(x.b);
    if(x.west||metro&&['infer','train','backup','cdn'].includes(x.job))west+=x.g;
  }
  const servedMarkets=new Set();
  for(const c of network)if(delivered.has(c))servedMarkets.add(ocnKey(c));
  const gateways=new Set(S.transit.filter(t=>network.includes(t.city)&&isCnIgw(t.city)&&
    OCN_PREM.includes(t.net)&&r.useT[t.id]>0).map(t=>t.city));
  const caches=new Set(S.caches.filter(x=>network.includes(x.city)&&r.useCache[x.id]>0&&cacheOkAt(NET[x.net],x.city)).map(x=>x.city));
  const triple=network.filter(c=>delivered.has(c)&&ocnPathTriple(ocnAccess(c,r),0)).length;
  const clouds=hyper()&&S.hs?.cc?.CN?network.filter(c=>hsLive(c)&&delivered.has(c)).length:0;
  const a=S.hub.cnAwards;
  return {sites,small,metro,good,network,rows:[
    [triple,Math.max(1,Math.min(3,markets.size))],[servedMarkets.size,Math.max(1,markets.size)],
    [west,metro?40:800],[a.evening,30],[a.gala,7],[gateways.size,small?1:2],[caches.size,small?1:3],[clouds,small?1:3]
  ]};
}
function ocnAwardDay(r){
  const a=S.hub.cnAwards,d=S.day;
  if(a.day===d)return;
  if(a.day!==d-1)a.gala=a.evening=0;
  a.day=d;
  if(!cnOk()){a.evening=a.gala=0;return;}
  const f=ocnAwardFacts(r),ok=ocnEvening(r,f.sites);
  a.evening=ok?Math.min(30,a.evening+1):0;
  a.gala=ocnEvent(d)?.key==='gala'&&ok&&f.good.length===S.hub.cn.deals.length?Math.min(7,a.gala+1):0;
  f.rows[3][0]=a.evening;f.rows[4][0]=a.gala;
  let achieved=false;
  for(const [i,[value,target]] of f.rows.entries()){
    const k=OCN_BADGES[i];
    if(value>=target&&!own(a.won,k)){a.won[k]=d;achieved=true;}
  }
  if(achieved)journalEvent('award',f.network[0]||null);
}
