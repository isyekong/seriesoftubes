// Compare active links and candidate corridors against the same monthly close.
// A capital project only contributes supply once its fiber is actually lit.
const OM_WATCH=['hkg|sha','hkg|tok','lax|tok','bom|sin','lon|nyc','mrs|sin','fra|lon','pek|sha','per|syd'];
const omSurveyOk=k=>omRouteOk(k)&&k.split('|').every(cityOn)&&(!hyper()||cnCity(k.split('|')[0])===cnCity(k.split('|')[1]));
function omResearchRoute(k,routes){
  if(routes.has(k))return routes.get(k);
  const [a,b]=k.split('|');
  return {a,b,k,sub:isSub(a,b),km:linkKm(a,b),base:0,stock:0,use:0,cut:0};
}
function omExchangeClean(s,m){
  const monthly={},standby=[],pinned=[...new Set(omArray(m.pinned,8).filter(omRouteOk))];
  const routes=new Set([...OM_WATCH,...pinned,...s.links.map(edgeKey)]);
  for(const k of routes){
    const rows=m.monthly?.[k];
    if(!omRouteOk(k)||!Array.isArray(rows))continue;
    monthly[k]=rows.slice(-12).filter(a=>Array.isArray(a)&&a.length===3&&Number.isSafeInteger(a[0])&&a[0]>=0&&
      a[0]<=monthIdx(s.day)&&omNum(a[1])>0&&Number.isInteger(a[2])).map(a=>[a[0],Math.min(1e7,a[1]),a[2]&255]);
  }
  for(const x of omArray(m.standby,8)){
    if(!x||!omRouteOk(x.k)||standby.some(z=>z.k===x.k)||!(omNum(x.g)>0&&omNum(x.fee)>0)||
      !Number.isInteger(x.until)||x.until<=s.day||x.until>s.day+366)continue;
    standby.push({k:x.k,until:x.until,g:Math.min(x.g,1600),fee:Math.min(x.fee,1e4)});
  }
  return {pinned,monthly,standby};
}
function omExchangeClose(routes,d){
  const m=S.hub.market,month=monthIdx(d);
  for(const k of new Set([...OM_WATCH,...m.pinned,...routes.keys()])){
    if(!omSurveyOk(k))continue;
    const v=omResearchRoute(k,routes),z=omQuote(v,d);
    m.monthly[k]=(m.monthly[k]||[]).filter(x=>x[0]<month).slice(-11).concat([[month,z.spot,z.drivers]]);
  }
}
// Inputs remain inspectable. A rise in nearby access users affects this pair,
// not every corridor on the map. A supply shock affects both sides of a trade.
function omSpot(v,d){
  const {k,a,b,km,sub}=v,base=brMarket(a,b)*85+60,season=cmCycle(k,d)*cmNoise(k,d);
  const cloud=hyper()?[a,b].reduce((g,c)=>g+(S.hs?.rg?.[c]?hsRgG(c):0),0):0;
  const homes=(S.pops[a]?.bb?.d||0)+(S.pops[b]?.bb?.d||0);
  const shock=Array.isArray(S.cm?.sh)?cmShock(v,'w400',d):1;
  const growth=Math.sqrt(cmGrowth(d)),crisis=omCrisis(v);
  const organic=(base+Math.min(.25*base,homes*.15)+Math.min(.5*base,cloud*.25))*growth*season*shock;
  const trend=worldCorridor(a,b,d);
  const pool=Math.max(1,Math.round(organic*trend.demand*(S.hub?.group?hubPool(a,b):1)));
  const war=omWar(k,d),rivals=1/rvDemF(a,b);
  const listed=S.hub?.market?omTrade(k,'sell')?.g||0:0;
  const supply=base*rivals*trend.supply+v.base*.18+listed;
  const stress=1+Math.min(.55,v.cut*.22)+.19*clamp(v.use-.65,0,.8);
  const index=clamp((pool/supply)**.47*stress,.35,2.4)*(1+1.5*crisis);
  const ref=Math.max(6,waveMo(km,sub,2)/400*1.45),unit=Math.round(ref*.17*100)/100;
  const spot=Math.max(2,Math.round(ref*index*trend.price*(1-(war?.cut||0))*(1-oceanSupply(k,d))));
  const drivers=(v.base?1:0)|(cloud?2:0)|(v.cut||crisis?4:0)|(growth>1.05||homes>0?8:0)|
    (war||rivals>1?16:0)|(season>1?32:0)|(listed?64:0)|(shock!==1?128:0);
  const stock=Math.min(1600,Math.floor(Math.min(supply*.45*(1-crisis),v.wave?LT[v.wave.tier].g*.5:0)));
  return {spot,unit,pool,ref,war,trend,index,stock,crisis,drivers,supply,season,homes,cloud,listed};
}
const omStandbyLive=k=>S.hub.market.standby.find(x=>x.k===k&&omLive(x));
function omStandbyHold(k){
  const option=omStandbyLive(k);
  if(!option)return 0;
  const called=omBook().find(x=>x.k===k&&x.standby&&omLive(x));
  return Math.max(0,option.g-(called?.g||0));
}
function omRescueAvailable(v){
  const z=omQuote(v);
  let need=Math.floor(z.pool*z.crisis);
  for(const x of omBook())if(x.t==='rescue'&&x.k===v.k&&omLive(x))need-=Math.max(0,x.g-(R.hubFlows?.find(f=>f.id===x.id)?.used||0));
  return Math.max(0,need);
}
function omStandbyOffer(v){
  if(!v||!v.sale||omStandbyLive(v.k)||S.hub.market.standby.length>=8)return null;
  const z=omQuote(v);
  if(z.crisis)return null;
  const g=Math.min(1600,Math.floor(v.sale*.25),Math.floor(z.pool*.1));
  if(g<=0)return null;
  const fee=Math.max(.1,Math.round(z.spot*4)/100);
  return {k:v.k,until:S.day+366,g,fee};
}
function omStandbyFinance(r){
  let income=0,cost=0;
  if(!S.hub.market.standby.length)return {income,cost};
  const inventory=new Map();
  for(const l of S.links)if(omPermitted(l)&&['wave','df','spec'].includes(l.kind)&&!linkDown(l)&&popUp(l.a)&&popUp(l.b)){
    const k=edgeKey(l);
    inventory.set(k,(inventory.get(k)||0)+Math.max(0,omBase(l)-(r.load[l.id]||0)));
  }
  for(const x of S.hub.market.standby)if(omLive(x)){
    const held=omStandbyHold(x.k);
    if(held<=0)continue;
    const [a,b]=x.k.split('|');
    const actual=Math.min(held,inventory.get(x.k)||0,...[a,b].map(c=>Math.max(0,(r.nodeCap[c]||0)-(r.nodeLoad[c]||0))));
    income+=x.fee*actual;
    cost+=x.fee*(held-actual)*(S.hub.strict?3:1);
  }
  return {income,cost};
}
// Called before routing, only once a day. Exercise pre-existing options first.
// A reservation becomes a delivery, so it never draws capacity or pays twice.
function omStandbyMorning(d){
  const m=S.hub.market;
  for(const x of m.book)if(x.t==='rescue'&&x.until===d&&x.days){
    txDeliverySettle(OM_PARTNER.live,x.quality/x.days,x.rate,x.rate);
    if(x.quality>=.98*x.days)journalEvent('crisis',x.k.split('|')[0]);
  }
  m.standby=m.standby.filter(omLive);
  if(!m.standby.length||!m.crisis?.zone)return;
  const routes=omRoutes();
  for(const x of m.standby){
    if(m.book.length>=64||m.book.some(t=>t.k===x.k&&t.standby&&omLive(t)))continue;
    const v=routes.get(x.k);
    if(!v)continue;
    const g=Math.min(x.g,omRescueAvailable(v));
    if(!g)continue;
    const z=omQuote(v);
    m.book=m.book.filter(t=>!t.standby||t.k!==x.k||omLive(t));
    m.book.push({id:'mktR'+x.k,side:'sell',standby:true,k:x.k,t:'rescue',g,until:Math.min(d+7,x.until),
      rate:Math.max(1,Math.round(z.spot*.85)),unit:z.unit,pool:z.pool,days:0,quality:0,hist:[],flex:1,lat:0});
  }
}
