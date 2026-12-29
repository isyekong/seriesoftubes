/* The spot market trades managed capacity between POPs. Signed rates are fixed for the
   term. Extra wholesale and anchor traffic is its own L2 demand, never an IP transit exit
   or a copy of a home user's last mile. Time is the saved calendar, including leap days. */
const OM_CLIENTS=[
  // stable id and tide, name, pool size, price factor, latency sensitivity and price sensitivity
  ['video','放映厅','ReelTime',2.4,1.12,.3,1.3],
  ['game','像素竞技场','Pixel Arena',.75,1.85,1.5,.6],
  ['ai','云梯智能','Cloud Ladder',3,.95,.1,1.5],
  ['finance','秒针清算','Tick Clearing',.35,2.8,2,.4],
  ['live','星光直播','Starlive',1.7,1.32,.75,1],
  ['office','集市电商','Market Square',1.15,1.55,.6,.9],
  ['backup','深海归档','Abyss Vault',1.8,.85,0,1.65],
  ['update','补丁工厂','Patch Works',1.4,1.08,.3,1.1]
];
const OM_SITES=Object.fromEntries(OM_CLIENTS.map(c=>[c[0],c]));
const OM_PRODUCTS={
  firm:['保底','Firm','fixed',90,1],meter:['95 计费','95th','video',30,1.2],
  night:['夜间','Night','night',30,.74],burst:['临时救援','Rescue','live',7,1.58],
  flex:['可中断','Interruptible','backup',30,.61],premium:['低延迟','Premium','game',90,1.43],
  diverse:['双路由','Diverse','finance',90,1.62],long:['年度保量','Annual','fixed',365,.86]
};
const OM_RIVALS=[['极光通信','AuroraTel'],['山岭互联','RidgeLink'],['蓝湾网络','Bluebay']];
const omQ=d=>Math.floor(monthIdx(d)/3),omStart=q=>dayOf(1+Math.floor(q/4),q%4*3,1);
const omTarget=(d,m)=>omQ(d)+1+(omQ(d+1)!==omQ(d)&&m.history?.[0]?.q===omQ(d)?1:0);
const omRouteOk=k=>{if(typeof k!=='string'||k.length>32)return false;const [a,b,...tail]=k.split('|');return !tail.length&&isCity(a)&&isCity(b)&&a<b;};
const omNum=(n,hi=1e9,def=0)=>Number.isFinite(n)&&n>=0?Math.min(n,hi):def;
const omArray=(a,n)=>Array.isArray(a)?a.slice(0,n):[];
const omStats=()=>({income:0,cost:0,days:0,asked:0,moved:0,late:0,auto:0,low:1,key:''});
const omSafeStats=x=>Object.fromEntries(Object.entries(omStats()).map(([k,v])=>[k,k==='key'?(omRouteOk(x?.key)?x.key:''):omNum(x?.[k],k==='low'?1:1e15,v)]));
const omWeights=x=>OM_RIVALS.map((_,i)=>omNum(x?.[i],1));
function opsMarketClean(raw,s){
  const m=raw&&typeof raw==='object'?raw:{},d=s?.day||0,q=omQ(d);
  const o={reserve:[10,20,35].includes(m.reserve)?m.reserve:20,book:[],bids:{},rules:[],trust:{},tape:{},
    period:omSafeStats(m.period),history:[],fatigue:omWeights(m.fatigue),war:null,day:Math.trunc(omNum(m.day,d,-1))};
  const seen=new Set();
  for(const x of omArray(m.book,64)){
    if(!x||!omRouteOk(x.k)||!Number.isSafeInteger(x.until)||x.until<=d||x.until>d+366||!(omNum(x.g,1e5)>0&&omNum(x.rate)>0))continue;
    if(typeof x.t!=='string')continue;
    const side=x.side,t=x.t,k=x.k,id=side==='client'?'mktC'+t:(side==='buy'?'mktB':'mktS')+k;
    if(seen.has(id)||!['client','buy','sell'].includes(side)||!(side==='client'?own(OM_SITES,t):own(OM_PRODUCTS,t)))continue;
    if(side==='buy'&&!(typeof x.link==='string'&&x.link.length<90))continue;
    seen.add(id);
    const p={side,k,id,t,until:x.until,g:omNum(x.g,1e5),rate:omNum(x.rate,1e5),unit:omNum(x.unit,1e5),
      lat:omNum(x.lat,2e3),pool:omNum(x.pool,1e6),hist:[],
      days:omNum(x.days,366),quality:omNum(x.quality,366),flex:omNum(x.flex,1,1)};
    if(side==='buy')p.link=x.link;
    if(side==='sell'&&t==='meter'){
      p.hist=Array.isArray(x.hist)?x.hist.slice(-30).map(n=>omNum(n,p.g)):[];
      // Legacy contracts have one peak per day. Never guess an hourly shape for
      // them, or let a truncated sample array shift one day's traffic into another.
      const a=x.samples;
      p.samples=Array.isArray(a)&&a.length===p.hist.length*8&&a.every(n=>Number.isFinite(n)&&n>=0&&n<=p.g)?
        a.slice():p.hist.flatMap(n=>new Array(8).fill(n));
    }
    o.book.push(p);
  }
  for(const [t] of OM_CLIENTS){
    const b=m.bids?.[t];
    if(b&&b.q===omTarget(d,m)&&omRouteOk(b.k)&&omNum(b.rate)>0&&omNum(b.g)>0)o.bids[t]={k:b.k,q:b.q,g:omNum(b.g,1e5),rate:omNum(b.rate,1e5),auto:b.auto===true};
    o.trust[t]=omNum(m.trust?.[t],1,.75);
  }
  for(const r of omArray(m.rules,20)){
    if(!r||!omRouteOk(r.k)||typeof r.t!=='string'||!own(OM_PRODUCTS,r.t)||!['buy','sell'].includes(r.side)||!omNum(r.g)||!omNum(r.rate)||o.rules.some(z=>r.side===z.side&&z.k===r.k))continue;
    o.rules.push({k:r.k,side:r.side,t:r.t,g:omNum(r.g,1e5),rate:omNum(r.rate,1e5)});
  }
  const w=m.war;
  if(w&&omRouteOk(w.k)&&Number.isInteger(w.i)&&OM_RIVALS[w.i]&&Number.isInteger(w.end)&&w.end>d&&w.end<=d+60)
    o.war={k:w.k,i:w.i,end:w.end,cut:omNum(w.cut,.35)};
  for(const z of omArray(m.history,8)){
    if(!Number.isInteger(z?.q)||z.q<0||z.q>q)continue;
    const rows=omArray(z.rows,8).filter(x=>x&&typeof x.t==='string'&&omRouteOk(x.k)&&own(OM_SITES,x.t)).map(x=>({k:x.k,t:x.t,g:omNum(x.g,1e5),prev:omNum(x.prev,1e5),pool:omNum(x.pool,1e6),quality:omNum(x.quality,1),others:omWeights(x.others)}));
    o.history.push({...omSafeStats(z),q:z.q,rows});
  }
  // Bound history by the saved network instead of dropping quotes for large networks.
  for(const link of s.links||[]){
    const k=edgeKey(link);
    if(Array.isArray(m.tape?.[k])&&omRouteOk(k))o.tape[k]=omArray(m.tape[k],5).map(n=>omNum(n,1e5));
  }
  return o;
}
const omBook=()=>S.hub.market.book;
const omLive=x=>x.until>S.day;
const omTrade=(k,side)=>omBook().find(x=>x.side===side&&x.k===k&&omLive(x));
const omName=t=>opsT(OM_SITES[t][1],OM_SITES[t][2]);
const omProd=t=>opsT(...OM_PRODUCTS[t].slice(0,2));
const omCorridor=k=>k.split('|').map(cityName).join(' ↔ ');
const omKind=x=>x.side==='client'?x.t:OM_PRODUCTS[x.t][2];
// Capacity is leased on an existing carrier, so its router, cut, plane and premium rules
// still apply. Never attach a removed circuit's lease to its replacement.
function opsMarketSupply(l){
  const book=S?.hub?.market?.book;
  if(!book||l.kind!=='wave'||l.noL2||l.fwv)return 0;
  for(const x of book)if(x.side==='buy'&&x.link===l.id&&omLive(x)&&x.k===edgeKey(l))return x.g;
  return 0;
}
function opsMarketFlows(){
  const L=[];
  for(const x of omBook()){
    if(!omLive(x)||x.side==='buy')continue;
    const [a,b]=x.k.split('|'),g=x.g*(x.t==='flex'?x.flex:1);
    if(!S.pops[a]||!S.pops[b]||!(g>0))continue;
    L.push({a,b,id:x.id,kind:omKind(x),fast:!!x.lat,bw:g,name:x.side==='client'?omName(x.t):omProd(x.t)+' · '+omCorridor(x.k)});
  }
  return L;
}
// Hyper resale is limited to owned fiber, and player-supplied private waves and
// emergency leases never create tradable inventory, even after a link is sold.
const omPermitted=l=>!l.fwv&&!l.noL2&&(!hyper()||ownGlassL(l));
const omBase=l=>Math.max(0,installedGbps(l)*spanFactor(l));
function omInventory(){
  const inventory=new Map();
  for(const l of S.links)if(omPermitted(l)&&['wave','df','spec'].includes(l.kind)&&!linkDown(l)&&popUp(l.a)&&popUp(l.b)){
    const k=edgeKey(l);inventory.set(k,(inventory.get(k)||0)+omBase(l));
  }
  return inventory;
}
// Price the same eight UTC blocks as transit, using only the delivered share
// of this contract's curve. Never bill above its limit, even during an event.
// After settlement, recomputing today replaces today's row only in the preview.
function omDelivered(x,r){
  const sf=opsDelivered(r,x.id);
  // Cloud customers may use leased capacity. Only a resale on the operator's
  // own lit span earns wholesale revenue, including on a mixed parallel path.
  return hyper()&&x.side==='sell'?Math.min(sf,r.hubMedium?.[x.id]?.owned||0):sf;
}
function omMeter(x,r){
  const curve=opsTideCurve(x.k.split('|')[0],omKind(x)),peak=Math.max(...curve);
  const delivered=omDelivered(x,r)*(r.hubBw?.[x.id]||0);
  const scale=peak>0?Math.max(0,delivered)/peak:0;
  const past=x.samples||[],end=Math.max(0,past.length-(S.hub.market.day===S.day?8:0));
  const samples=past.slice(Math.max(0,end-29*8),end);
  for(let i=0;i<24;i+=3){
    const g=scale*(curve[i]+curve[i+1]+curve[i+2])/3;
    samples.push(Math.min(x.g,delivered,Math.round(g*1000)/1000));
  }
  return {samples,units:opsTideP95(samples)};
}
function omService(x,r,graph,stock){
  const lat=r.l2lat?.[x.id],g=r.hubBw?.[x.id]||0,sf=g>0?omDelivered(x,r):0;
  let sla=x.side==='sell'?Math.min(sf,(stock().get(x.k)||0)/x.g):sf;
  if(x.lat&&(!Number.isFinite(lat)||lat>x.lat))sla*=.5;
  if(x.t==='diverse'&&!divOn(graph(),...x.k.split('|')))sla*=.5;
  const w=x.t==='flex'?x.flex:1;
  const meter=x.t==='meter'?omMeter(x,r):null,units=meter?meter.units:x.g*w;
  const full=units*x.rate,penalty=S.hub.strict&&x.t!=='flex'?Math.max(0,.98-sla)*.45:0;
  // The measured quantity already reflects partial service. Charge no revenue
  // during an outage, even if there are still peak samples from earlier days.
  const income=meter?(sf>0?full:0):full*sla;
  return {sf,sla,meter,asked:g,moved:g*sf,income,cost:full*penalty+x.g*x.unit*w};
}
function omLedger(r){
  const rows=[];let income=0,cost=0,graph,inventory;
  const shared=()=>graph||(graph=divGraph(null,true));
  const stock=()=>inventory||(inventory=omInventory());
  for(const x of omBook()){
    if(!omLive(x))continue;
    if(x.side==='buy'){cost+=x.rate*x.g;continue;}
    const l=omService(x,r,shared,stock);income+=l.income;cost+=l.cost;rows.push({x,...l});
  }
  return {income,cost,rows};
}
function opsMarketFinance(r){const {income,cost}=omLedger(r);return {income,cost};}
// Reserve only the unmet part: the last routing has already counted what was delivered.
// At the quarterly auction release the outgoing reservations before assigning any new ones.
function omAllocation(r,x){
  const flow=r.hubFlows?.find(v=>v.id===x.id);
  if(!flow)return {used:r.l2?.[x.id]||0,onEdge:r.efg?.[x.k]?.get('l2:'+x.id)||0};
  const pooled=r.efg?.[x.k]?.get('l2:'+flow.pool)||0;
  return {used:flow.physical,onEdge:flow.allocated>0?pooled*flow.physical/flow.allocated:0};
}
function omRoutes(r=R,closing=false){
  const routes=new Map(),nodes=new Map(),m=S.hub.market,hold=1-m.reserve/100;
  for(const l of S.links){
    if(l.fwv||l.noL2||!popUp(l.a)||!popUp(l.b)||(cnCity(l.a)||cnCity(l.b))&&!cnOk()||hyper()&&cnCity(l.a)!==cnCity(l.b)||!['wave','df','spec'].includes(l.kind))continue;
    const k=edgeKey(l);let v=routes.get(k);
    if(!v){const [a,b]=k.split('|');v={k,a,b,cap:0,base:0,stock:0,load:0,km:l.km,sub:l.sub,lat:Infinity,wave:null,lease:0,held:0,cut:0};routes.set(k,v);}
    if(linkDown(l)){v.cut++;continue;}
    const c=capOf(l);if(!(c>0))continue;
    const extra=opsMarketSupply(l)*spanFactor(l),unit=omBase(l);if(omPermitted(l))v.stock+=unit;
    v.base+=Math.max(0,unit);v.cap+=c;v.load+=r.load[l.id]||0;v.lease+=extra;v.lat=Math.min(v.lat,linkLat(l));
    if(l.kind==='wave'&&!(l.deg>S.day)&&!(l.loss?.until>S.day)&&(!v.wave||LT[l.tier].g>LT[v.wave.tier].g))v.wave=l;
  }
  for(const x of m.book){
    if(x.side==='buy'||!omLive(x))continue;
    const [a,b]=x.k.split('|'),v=routes.get(x.k),out=closing&&(x.side==='client'||x.until===S.day+1);
    const {used,onEdge}=omAllocation(r,x),n=out?0:x.g*(['video','game','live'].includes(omKind(x))?1.12:1);
    if(v)v.held+=n-onEdge;
    for(const c of [a,b])nodes.set(c,(nodes.get(c)||0)+n-used);
  }
  const room=c=>Math.max(0,(r.nodeCap[c]||0)*hold-(r.nodeLoad[c]||0)-(nodes.get(c)||0));
  for(const v of routes.values()){
    v.spare=Math.max(0,Math.floor(Math.min(v.base*hold-v.load-v.held,room(v.a),room(v.b))));
    v.sale=Math.min(v.spare,Math.floor(v.stock*hold));
    v.node=Math.floor(Math.min(room(v.a),room(v.b)));
    v.use=(v.load+Math.max(0,v.held))/Math.max(v.cap,1);
  }
  return routes;
}
// Demand follows population, enterprise cycles, new compute sites, rivalry, shocks and
// long-run growth. Lit supply, broken cables and published inventory move the clearing price.
function omQuote(v,d=S.day){
  const m=S.hub?.market||{},{k,a,b,km,sub}=v,base=brMarket(a,b)*85+60,season=cmCycle(k,d)*cmNoise(k,d);
  const cloud=hyper()&&[a,b].some(c=>S.hs?.rg?.[c])?1.18:1;
  const shock=S.cm&&Array.isArray(S.cm.sh)?cmShock(v,'w400',d):1;
  const pool=Math.round(base*Math.sqrt(cmGrowth(d))*season*cloud*shock*(S.hub?.group?hubPool(a,b):1));
  const war=m.war?.k===k&&d<m.war.end?m.war:null;
  const supply=base/rvDemF(a,b)+v.base*.18+(S.hub?.market?omTrade(k,'sell')?.g||0:0);
  const index=clamp((pool/supply)**.47*(1+Math.min(.5,v.cut*.22))*(1+.19*clamp(v.use-.65,0,.8)),.5,2);
  const ref=Math.max(6,waveMo(km,sub,2)/400*1.45),unit=Math.round(ref*.17*100)/100;
  const spot=Math.max(2,Math.round(ref*index*(1-(war?.cut||0))));
  return {spot,unit,pool,ref,war,index,stock:Math.min(1600,Math.floor(Math.min(supply*.45,v.wave?LT[v.wave.tier].g*.5:0)))};
}
function omFill(v,p,side= 'sell'){
  const {spot,unit,pool,stock}=omQuote(v),[,,kind,term,mul]=OM_PRODUCTS[p.t],buy=side==='buy';
  const rate=buy?Math.ceil(spot*(term===7?1.48:term===90?1.04:1.17)):p.rate;
  const ratio=clamp(.4+(1-rate/(spot*mul))*1.5,0,.72);
  // Off-peak blocks may use room freed by a complementary tide on the same path.
  const idle=p.t==='night'?opsTideSpare(v.a,v.b,kind,v.sale):v.sale;
  const room=Math.floor(Math.min(idle,v.stock*(1-S.hub.market.reserve/100))/(['video','game','live'].includes(kind)?1.12:1));
  const available=buy?stock:Math.min(room,Math.floor(pool*ratio));
  const g=Math.max(0,Math.min(p.g,available)),lat=p.t==='premium'?Math.ceil(v.lat*1.1+1):0;
  const reason=omTrade(v.k,side)?'active':!v.base?'down':buy&&!v.wave?'wave':
    buy&&(modeOn('autarky')&&v.sub||!['burst','meter','firm'].includes(p.t))?'unavailable':
    buy&&S.cash<rate*g?'cash':!buy&&hyper()&&v.stock<=0?'owned':!buy&&p.t==='diverse'&&!diversePaths(v.a,v.b)?'diverse':
    !buy&&!ratio?'price':!(g>0)?'room':'';
  return {rate,g,unit,buy,term,reason,lat,side,t:p.t,k:v.k,pool};
}
function omPlace(v,q){
  if(q.reason||omBook().length>=56||omTrade(q.k,q.side))return false;
  omBook().push({side:q.side,id:(q.buy?'mktB':'mktS')+v.k,k:v.k,t:q.t,until:S.day+q.term+1,g:q.g,rate:q.rate,unit:q.unit,
    pool:q.pool,lat:q.lat,days:0,quality:0,hist:[],flex:1,...(q.buy?{link:v.wave.id}:{})});
  return true;
}
// Each anchor controls one external pool. Incumbents keep their territory until they
// withdraw, even when another corridor is built. Proposals compete at a fixed price.
function omLots(routes,q=omTarget(S.day,S.hub.market)){
  const m=S.hub.market,rs=[...routes.values()].filter(v=>v.cap>0).sort((x,y)=>x.k<y.k?-1:x.k>y.k?1:0);
  const rows=[];
  for(const [i,c] of OM_CLIENTS.entries()){
    const [t,,,size,mul]=c,b=m.bids[t],old=m.book.find(x=>x.side==='client'&&x.t===t);
    const pick=rs[(hstr(S.asn+'|lots|'+q)+i)%rs.length];
    const v=b?routes.get(b.k):old&&routes.get(old.k)||pick;
    if(!v){if(b||old)rows.push({t,b,old,v:null,k:b?.k||old.k});continue;}
    const z=omQuote(v),pool=Math.max(10,Math.round(z.pool*size)),street=Math.ceil(z.spot*mul),cap=Math.ceil(v.lat*1.2+2);
    rows.push({t,v,k:v.k,b,old,pool,street,cap,z});
  }
  return rows;
}
function omAward(o,b,headroom=Infinity){
  if(!o.v||!o.v.base||!b)return {g:0,score:0,other:[],quality:0};
  const {v,t,pool,street,z}=o,[,,,,,sensitivity,value]=OM_SITES[t];
  const m=S.hub.market,trust=m.trust[t]??.75,ratio=b.rate/street;
  const quality=o.old&&o.old.days?clamp(o.old.quality/o.old.days,0,1):trust;
  const cache=['video','live','update'].includes(t)&&S.caches.some(c=>c.city===v.a||c.city===v.b);
  const reach=Math.min(1,Object.keys(S.pops).length/20);
  const speed=clamp((kmBetween(v.a,v.b)/200+2)/Math.max(1,v.lat),0,1);
  const safe=['finance','game'].includes(t)&&diversePaths(v.a,v.b);
  const score=clamp(.22+.32*quality+.15*trust+.1*reach+.12*cache+.1*safe+.14*sensitivity*speed+(1-ratio)*value,0,1.75);
  const other=OM_RIVALS.map((_,i)=>.55+.38*cmU(v.k,t+i+omQ(S.day))-.23*m.fatigue[i]+(z.war?.i===i?.4:0));
  const share=ratio>1.5||score<.3?0:score/(score+other.reduce((a,n)=>a+n,0));
  const floor=['video','live','game'].includes(t)?1.12:1;
  const g=Math.max(0,Math.floor(Math.min(pool*share,b.g,Math.min(headroom,v.spare)/floor)));
  return {g,score,other,quality,floor};
}
function omClose(r){
  const m=S.hub.market,q=omQ(S.day),routes=omRoutes(r,true),rows=[],bids={},next=[],remaining=new Map();
  const held=c=>remaining.get(c)||0;
  for(const o of omLots(routes)){
    const {t,b,old,v,k}=o,prev=old?.g||0,pool=o.pool||old?.pool||0;
    const quality=old?.days?old.quality/old.days:m.trust[t]??.75;
    if(old)m.trust[t]=clamp(.4*m.trust[t]+.6*quality,0,1);
    const a=omAward(o,b,v?v.node-Math.max(held(v.a),held(v.b)):0),g=a.g;
    if(g){
      next.push({side:'client',t,k,id:'mktC'+t,until:omStart(q+2),g,rate:b.rate,lat:['finance','game','live'].includes(t)?o.cap:0,
        pool,days:0,quality:0,hist:[],flex:1,unit:o.z.unit});
      v.spare-=g*a.floor;
      for(const c of [v.a,v.b])remaining.set(c,held(c)+g*a.floor);
    }
    if(b?.auto&&v&&v.base&&o.street>=o.z.unit*1.2)bids[t]={k,g:b.g,q:q+2,rate:o.street,auto:true};
    if(old||b){
      const w=a.other.length?a.other:[1,1,1],sum=w.reduce((x,y)=>x+y,0);
      rows.push({t,k,prev,g,pool,quality,others:w.map(n=>(1-g/Math.max(pool,1))*n/sum)});
    }
  }
  m.history.unshift({...m.period,q,rows});m.history.length=Math.min(m.history.length,8);
  m.book=m.book.filter(x=>x.side!=='client').concat(next);m.bids=bids;m.period=omStats();
}
// The challenger targets a busy route in the last month. Repeated undercutting eats its
// budget and moves customers to other carriers. A locked invoice cannot be repriced.
function omChallenge(routes,d){
  const m=S.hub.market,q=omQ(d),end=omStart(q+1);
  if(m.war&&m.war.end<=d)m.war=null;
  if(end-d!==30||m.war||!routes.size)return;
  const ranked=[...routes.values()].filter(v=>v.base>0);
  if(!ranked.length)return;
  const held=new Set(m.book.map(x=>x.k).concat(Object.values(m.bids).map(x=>x.k)));
  const value=v=>(held.has(v.k)?3:0)+v.use+cmU(v.k,'war'+q);
  ranked.sort((a,b)=>value(b)-value(a));
  m.fatigue=m.fatigue.map(x=>x*.65);
  const i=(q+hstr(S.asn+'|war'))%3;
  const cut=.14+.15*cmU(ranked[0].k,'cut'+q)-.08*m.fatigue[i];
  m.war={k:ranked[0].k,i,end,cut};
  m.fatigue[i]=Math.min(1,m.fatigue[i]+cut*1.5);
}
function omOrders(routes){
  if(chFrozen())return;
  const m=S.hub.market;
  for(const p of m.rules){
    const v=routes.get(p.k);
    if(!v||!v.base||omTrade(p.k,p.side))continue;
    const buy=p.side==='buy';
    if(buy&&v.use<.85)continue;
    const market=omQuote(v),rate=Math.round(market.spot*OM_PRODUCTS[p.t][4]);
    const q=omFill(v,{...p,rate},p.side);
    if(buy?q.rate>p.rate||q.rate*q.g>S.cash*.05:rate<p.rate||rate<q.unit*1.2)continue;
    if(omPlace(v,q)){m.period.auto++;if(!buy)break;} // next daily route before another sale
  }
}
function opsMarketDay(r){
  const m=S.hub.market,d=S.day;
  if(m.day===d)return;
  const h=m.period,L=omLedger(r),days=monLen(d);
  m.day=d;
  h.days++;h.income+=L.income/days;h.cost+=L.cost/days;
  for(const l of L.rows){
    const x=l.x;
    if(l.asked>0||x.t!=='flex'){x.quality+=l.sla;x.days++;}h.asked+=l.asked;h.moved+=l.moved;
    if(l.sla<.98&&l.asked>0)h.late++;
    if(l.sla<h.low&&l.asked>0){h.low=l.sla;h.key=x.k;}
    if(l.meter){x.samples=l.meter.samples;x.hist.push(Math.min(x.g,l.moved));if(x.hist.length>30)x.hist.shift();}
  }
  const reset=omQ(d)!==omQ(d+1),challenge=omStart(omQ(d)+1)-d===30;
  m.book=m.book.filter(omLive);
  if(m.war&&d>=m.war.end)m.war=null;
  const flex=m.book.filter(x=>x.t==='flex');
  if(d%7===0||challenge||m.rules.length||flex.length){
    const routes=omRoutes(r);
    if(challenge)omChallenge(routes,d);
    if(d%7===0){
      const tape={};
      for(const v of routes.values())if(v.cap>0)tape[v.k]=(m.tape[v.k]||[]).slice(-4).concat([omQuote(v).spot]);
      m.tape=tape;
    }
    for(const x of flex){
      const v=routes.get(x.k),other=v?v.load-omAllocation(r,x).onEdge:0;
      x.flex=v?clamp((v.cap*(1-m.reserve/100)-other)/x.g,0,1):0;
    }
    if(!reset)omOrders(routes);
  }
  if(reset)omClose(r);
}
