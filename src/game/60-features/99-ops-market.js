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
  offpeak:[null,null,'night',30,.74],iru:[null,null,'fixed',1095,.79],rescue:[null,null,'fixed',7,1.55],
  // Active beta contracts retain their original terms. Burst is a leased wave.
  night:['夜间','Night','night',30,.74],burst:[null,null,'live',7,1.58],
  flex:['可中断','Interruptible','backup',30,.61],premium:['低延迟','Premium','game',90,1.43],
  diverse:['双路由','Diverse','finance',90,1.62],long:['年度保量','Annual','fixed',365,.86]
};
const omQ=d=>Math.floor(monthIdx(d)/3),omStart=q=>dayOf(1+Math.floor(q/4),q%4*3,1);
const omTarget=(d,m)=>omQ(d)+1+(omQ(d+1)!==omQ(d)&&m.history?.[0]?.q===omQ(d)?1:0);
const omRouteOk=k=>{if(typeof k!=='string'||k.length>32)return false;const [a,b,...tail]=k.split('|');return !tail.length&&isCity(a)&&isCity(b)&&a<b;};
const omNum=(n,hi=1e9,def=0)=>Number.isFinite(n)&&n>=0?Math.min(n,hi):def;
const omArray=(a,n)=>Array.isArray(a)?a.slice(0,n):[];
const omStats=()=>({income:0,cost:0,days:0,asked:0,moved:0,late:0,auto:0,low:1,key:''});
const omSafeStats=x=>Object.fromEntries(Object.entries(omStats()).map(([k,v])=>[k,k==='key'?(omRouteOk(x?.key)?x.key:''):omNum(x?.[k],k==='low'?1:1e15,v)]));
const omWeights=x=>omArray(x,5).map(n=>omNum(n,1));
function opsMarketClean(raw,s){
  const m=raw&&typeof raw==='object'?raw:{},d=s?.day||0,q=omQ(d);
  const o={reserve:[10,20,35].includes(m.reserve)?m.reserve:20,book:[],bids:{},tape:{},
    ...opsCompetitorClean(s,m),funded:[...new Set(omArray(m.funded,32).filter(k=>typeof k==='string'&&own(RV_ROSTER,k)))],
    period:omSafeStats(m.period),history:[],fatigue:omWeights(m.fatigue),war:null,day:Math.trunc(omNum(m.day,d,-1))};
  omTradeClean(o,m,d);
  const seen=new Set();
  for(const x of omArray(m.book,80)){
    if(!x||!omRouteOk(x.k)||!Number.isSafeInteger(x.until)||x.until<=d||x.until>d+(x.t==='iru'?1097:366)||!(omNum(x.g,1e5)>0&&omNum(x.rate)>0))continue;
    if(typeof x.t!=='string')continue;
    const side=x.side,t=x.t,k=x.k,standby=t==='rescue'&&x.standby===true&&side==='sell';
    const id=side==='client'?'mktC'+t:(side==='buy'?'mktB':standby?'mktR':'mktS')+k;
    if(seen.has(id)||!['client','buy','sell'].includes(side)||!(side==='client'?own(OM_SITES,t):own(OM_PRODUCTS,t)))continue;
    if(side==='buy'&&(!(typeof x.link==='string'&&x.link.length<90)||!['burst','firm','meter'].includes(t)))continue;
    if(t==='iru'&&(side!=='sell'||!Number.isInteger(x.start)||x.start<0||x.start>d||x.until!==x.start+omTerm(t,x.start)+1))continue;
    seen.add(id);
    const p={side,k,id,t,until:x.until,g:omNum(x.g,1e5),rate:omNum(x.rate,1e5),unit:omNum(x.unit,1e5),
      lat:omNum(x.lat,2e3),pool:omNum(x.pool,1e6),hist:[],
      days:omNum(x.days,1096),quality:omNum(x.quality,1096),flex:omNum(x.flex,1,1)};
    if(side==='sell'){
      p.start=int(x.start,0,d,d);p.lineRate=omNum(x.lineRate,1e8);
      p.profit=clamp(num(x.profit),-1e14,1e14);
      p.lowLat=x.lowLat===true||t==='premium';p.diverse=x.diverse===true||t==='diverse';
      if(p.diverse)p.guard=omGuardClean(x.guard);
      if(standby)p.standby=true;
      if(t==='iru'){p.days=Math.min(p.days,d-p.start);p.quality=Math.min(p.quality,p.days);p.sick=int(x.sick,0,30,0);}
    }
    if(side==='buy')p.link=x.link;
    if(side==='sell'&&t==='meter'){
      p.hist=Array.isArray(x.hist)?x.hist.slice(-30).map(n=>omNum(n,p.g)):[];
      // Legacy contracts have one peak per day. Never guess an hourly shape for
      // them, or let a truncated sample array shift one day's traffic into another.
      const a=x.samples;
      p.samples=Array.isArray(a)&&a.length===p.hist.length*8&&a.every(n=>Number.isFinite(n)&&n>=0&&n<=p.g)?
        a.slice():p.hist.flatMap(n=>new Array(8).fill(n));
      const mark=x.pending;
      if(mark?.d===d&&p.samples.length&&o.day===d){
        p.pending={d,rate:p.rate,asked:omNum(mark.asked,p.g*10),moved:omNum(mark.moved,p.g*10),
          sla:omNum(mark.sla,1),share:omNum(mark.share,1),owned:omNum(mark.owned,1),
          income:omNum(mark.income,p.rate*p.g),cost:omNum(mark.cost,(p.unit+p.rate)*p.g)};
        if(Array.isArray(mark.ownership))p.pending.ownership=mark.ownership.slice(0,24).map(v=>omNum(v,1));
      }
    }
    o.book.push(p);
  }
  for(const [t] of OM_CLIENTS){
    const b=m.bids?.[t];
    if(b&&b.q===omTarget(d,m)&&omRouteOk(b.k)&&omNum(b.rate)>0&&omNum(b.g)>0)o.bids[t]={k:b.k,q:b.q,g:omNum(b.g,1e5),rate:omNum(b.rate,1e5),auto:b.auto===true};
  }
  // Expose old scripted market controls without saving a second set of orders.
  Object.defineProperty(o,'rules',{get:()=>s.ops.policy.rules,set:x=>{s.ops.policy.rules=omArray(x,20).map(opsPolicyRule).filter(Boolean);}});
  Object.assign(o,omExchangeClean(s,m));
  o.war=omWarClean(s,m);
  o.crisis=omCrisisClean(s,m.crisis);
  const f=m.divest;
  if(f&&(o.regional.includes(f.id)||opsRivalKey(f.id))&&f.until>d&&f.until<=d+60)o.divest={id:f.id,from:int(f.from,0,d,d),until:int(f.until,d,d+60,d)};
  for(const z of omArray(m.history,8)){
    if(!Number.isInteger(z?.q)||z.q<0||z.q>q)continue;
    const rows=omArray(z.rows,8).filter(x=>x&&typeof x.t==='string'&&omRouteOk(x.k)&&own(OM_SITES,x.t)).map(x=>({k:x.k,t:x.t,g:omNum(x.g,1e5),prev:omNum(x.prev,1e5),pool:omNum(x.pool,1e6),quality:omNum(x.quality,1),others:omWeights(x.others),ids:omArray(x.ids,5).map(id=>opsRivalKey(id)?id:'')}));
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
const omTrade=(k,side)=>omBook().find(x=>x.side===side&&x.k===k&&!x.standby&&omLive(x));
const omName=t=>opsT(OM_SITES[t][1],OM_SITES[t][2]);
const omProd=t=>({
  firm:tr('ops.sale.firm'),meter:tr('ops.sale.meter'),offpeak:tr('ops.sale.offpeak'),iru:tr('ops.sale.iru'),
  rescue:tr('ops.sale.rescue'),burst:tr('ops.sale.burst')
})[t]||opsT(...OM_PRODUCTS[t].slice(0,2));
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
    const [a,b]=x.k.split('|'),g=x.g*(omFlexible(x)?x.flex:1);
    if(!S.pops[a]||!S.pops[b]||!(g>0))continue;
    L.push({a,b,id:x.id,kind:omKind(x),fast:!!x.lat||x.t==='rescue',bw:g,name:x.side==='client'?omName(x.t):omProd(x.t)+' · '+omCorridor(x.k)});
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
const omOwnShare=(r,id)=>hyper()?Math.min(1,(r.hubMedium?.[id]?.owned||0)/Math.max(1e-9,opsDelivered(r,id))):1;
// One route can move between owned and leased glass more than once in a
// day. Keep the ownership at the time of delivery, not just at closing.
function omObserveHours(h){
  if(!hyper())return;
  for(const x of omBook()){
    const old=x.pending;
    if(old?.d!==S.day)continue;
    const a=old.ownership||(old.ownership=[]),owned=omOwnShare(R,x.id);
    while(a.length<h)a.push(owned);
  }
}
function omMeter(x,r){
  const curve=opsTideCurve(x.k.split('|')[0],omKind(x)),peak=Math.max(...curve);
  const delivered=omDelivered(x,r)*(r.hubBw?.[x.id]||0);
  const scale=peak>0?Math.max(0,delivered)/peak:0;
  const actual=r.tide?.series?.hub?.[x.id];
  const owned=omOwnShare(r,x.id);
  const frozen=S.hub.observed?.d===S.day?S.hub.observed.h:0;
  const at=h=>actual?actual[h]*(h<frozen&&x.pending?.d===S.day?x.pending.ownership?.[h]??x.pending.owned:owned):curve[h]*scale;
  const past=x.samples||[],end=Math.max(0,past.length-(S.hub.market.day===S.day?8:0));
  const samples=past.slice(Math.max(0,end-29*8),end);
  let active=0;
  for(let i=0;i<24;i+=3){
    const g=(at(i)+at(i+1)+at(i+2))/3;
    active+=g;
    samples.push(Math.min(x.g,actual?x.g:delivered,Math.round(g*1000)/1000));
  }
  const requested=curve.reduce((a,g)=>a+g,0)*x.g/3;
  const sf=actual&&frozen&&requested>0?clamp(active/requested,0,1):omDelivered(x,r);
  return {samples,units:opsTideP95(samples),sf,owned};
}
function omService(x,r,links=()=>new Map(S.links.map(l=>[l.id,l])),stock){
  const meter=x.t==='meter'?omMeter(x,r):null;
  const lat=r.l2lat?.[x.id],g=r.hubBw?.[x.id]||x.pending?.asked||0,sf=meter?meter.sf:g>0?omDelivered(x,r):0;
  let sla=x.side==='sell'&&!meter?Math.min(sf,(stock().get(x.k)||0)/x.g):sf;
  if(x.lat&&(!Number.isFinite(lat)||lat>x.lat))sla*=.5;
  if(x.diverse||x.t==='diverse')sla*=.5+.5*omGuardShare(x,r,links());
  const w=omFlexible(x)?x.flex:1;
  const units=meter?meter.units:x.g*w;
  const full=units*x.rate,penalty=S.hub.strict&&!omFlexible(x)?Math.max(0,.98-sla)*.45:0;
  // The measured quantity already reflects partial service. Charge no revenue
  // during an outage, even if there are still peak samples from earlier days.
  const income=x.t==='iru'?0:meter?(sf>0?full*(sla/sf):0):full*sla;
  return {sf,sla,meter,asked:g,moved:g*sf,income,cost:full*penalty+x.g*x.unit*w};
}
function omLedger(r){
  const rows=[];let {income,cost}=omStandbyFinance(r),links,inventory;
  const shared=()=>links||(links=new Map(S.links.map(l=>[l.id,l])));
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
  const reserve=(c,g)=>nodes.set(c,(nodes.get(c)||0)+g);
  let byId;
  for(const l of S.links){
    if(l.fwv||l.noL2||!popUp(l.a)||!popUp(l.b)||(cnCity(l.a)||cnCity(l.b))&&!cnOk()||hyper()&&cnCity(l.a)!==cnCity(l.b)||!['wave','df','spec'].includes(l.kind))continue;
    const k=edgeKey(l);let v=routes.get(k);
    if(!v){const [a,b]=k.split('|');v={k,a,b,cap:0,base:0,stock:0,load:0,km:l.km,sub:l.sub,lat:Infinity,wave:null,lease:0,held:0,cut:0,sold:0,onEdge:0,backup:0,rent:0};routes.set(k,v);}
    if(linkDown(l)){v.cut++;continue;}
    const c=capOf(l);if(!(c>0))continue;
    const extra=opsMarketSupply(l)*spanFactor(l),unit=omBase(l);if(omPermitted(l))v.stock+=unit;
    v.rent+=Math.max(0,l.mo||0);v.base+=Math.max(0,unit);v.cap+=c;v.load+=r.load[l.id]||0;v.lease+=extra;v.lat=Math.min(v.lat,linkLat(l));
    if(l.kind==='wave'&&!(l.deg>S.day)&&!(l.loss?.until>S.day)&&(!v.wave||LT[l.tier].g>LT[v.wave.tier].g))v.wave=l;
  }
  for(const x of m.book){
    if(x.side==='buy'||!omLive(x))continue;
    const [a,b]=x.k.split('|'),v=routes.get(x.k),out=closing&&(x.side==='client'||x.until===S.day+1);
    const {used,onEdge}=omAllocation(r,x),n=out?0:omCommit(x);
    if(v){v.onEdge+=onEdge;v.sold+=n;}
    for(const c of [a,b])reserve(c,n-used);
    if(n>0&&x.guard){
      byId??=new Map(S.links.map(l=>[l.id,l]));
      const via=new Set();
      for(const id of x.guard.hops){
        const l=byId.get(id);if(!l)continue;
        const alt=routes.get(edgeKey(l));if(alt)alt.backup+=n;
        via.add(l.a);via.add(l.b);
      }
      for(const c of via)reserve(c,n);
    }
  }
  for(const v of routes.values()){
    const reserved=omStandbyHold(v.k);
    if(reserved>0){v.backup+=reserved;reserve(v.a,reserved);reserve(v.b,reserved);}
  }
  const room=c=>Math.max(0,(r.nodeCap[c]||0)*hold-(r.nodeLoad[c]||0)-(nodes.get(c)||0));
  for(const v of routes.values()){
    v.lineRate=v.base>0?v.rent/v.base:0;
    v.security=v.base*(1-hold);
    v.own=Math.max(0,v.load-v.onEdge);
    v.held=v.sold+v.backup-v.onEdge;
    v.physical=Math.max(0,v.base-v.own-v.sold-v.security-v.backup);
    v.node=Math.floor(Math.min(room(v.a),room(v.b)));
    v.spare=Math.floor(Math.min(v.physical,v.node));
    v.sale=Math.max(0,Math.min(v.spare,Math.floor(v.stock*hold-v.sold-v.backup)));
    v.use=(v.load+Math.max(0,v.held))/Math.max(v.cap,1);
  }
  return routes;
}
// Demand follows population, enterprise cycles, new compute sites, rivalry, shocks and
// long-run growth. Lit supply, broken cables and published inventory move the clearing price.
function omQuote(v,d=S.day){return omSpot(v,d);}
function omFill(v,p,side='sell'){
  const z=omQuote(v),{spot,unit,pool,stock}=z,buy=side==='buy',t=p.t,kind=OM_PRODUCTS[t][2],term=omTerm(t);
  const lowLat=!buy&&(p.lowLat===true||t==='premium'),diverse=!buy&&(p.diverse===true||t==='diverse');
  const rate=buy?Math.ceil(spot*(term===7?1.48:term===90?1.04:1.17)):p.rate;
  const ratio=clamp(.4+(1-rate/(spot*omMultiplier(p)))*1.5,0,.72);
  // Spare peak inventory and night-only headroom are distinct. A day
  // reservation remains in the book when a night job borrows its trough.
  const extra=t==='night'||t==='offpeak',idle=extra?opsTideSpare(v.a,v.b,kind,v.sale):v.sale;
  const protection=diverse?omProtect(v):null;
  const room=Math.floor(Math.min(idle,v.stock*(1-S.hub.market.reserve/100),protection?.room??Infinity)/omFactor(kind));
  const crisis=t==='rescue'?omRescueAvailable(v):Infinity;
  const available=buy?stock:Math.min(room,Math.floor(Math.min(pool,crisis)*ratio));
  const g=Math.max(0,Math.min(p.g,available)),lat=lowLat?Math.ceil(v.lat*1.1+1):0;
  const reason=omTrade(v.k,side)?'active':!v.base?'down':buy&&!v.wave?'wave':omLong(t)&&!hubUnlocked('long')?'locked':
    buy&&(modeOn('autarky')&&v.sub||!['burst','meter','firm'].includes(t))?'unavailable':
    buy&&S.cash<rate*g?'cash':!buy&&hyper()&&v.stock<=0?'owned':diverse&&!protection?.guard?'diverse':
    t==='rescue'&&(!(z.crisis>0)||!(crisis>0))?'crisis':
    !Number.isInteger(rate)||rate<1||rate>1e5||!buy&&!ratio?'price':!(g>0)?'room':'';
  const revenue=g*rate,margin=revenue-g*(unit+v.lineRate),credit=t==='iru'?revenue*36:0;
  return {rate,g,unit,buy,term,reason,lat,side,t,k:v.k,pool,lowLat,diverse,guard:protection?.guard,revenue,margin,credit,ratio};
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
  const m=S.hub.market,trust=txDeliveryTrust(OM_PARTNER[t]),ratio=b.rate/street;
  const quality=o.old&&o.old.days?clamp(o.old.quality/o.old.days,0,1):trust;
  const cache=['video','live','update'].includes(t)&&S.caches.some(c=>c.city===v.a||c.city===v.b);
  const reach=Math.min(1,Object.keys(S.pops).length/20);
  const speed=clamp((kmBetween(v.a,v.b)/200+2)/Math.max(1,v.lat),0,1);
  const safe=['finance','game'].includes(t)&&diversePaths(v.a,v.b);
  const score=clamp(.22+.32*quality+.15*trust+.1*reach+.12*cache+.1*safe+.14*sensitivity*speed+(1-ratio)*value,0,1.75);
  const rivals=opsCompetitors(v.a,v.b);
  const other=rivals.map(c=>c.down?0:Math.max(.01,c.fit*(.8+.4*cmU(v.k,t+c.id+omQ(S.day)))-.23*(m.fatigue[c.i]||0)+c.cut+(z.war?.i===c.i?.4:0)));
  const share=ratio>1.5||score<.3?0:score/(score+other.reduce((a,n)=>a+n,0));
  const floor=['video','live','game'].includes(t)?1.12:1;
  const g=Math.max(0,Math.floor(Math.min(pool*share,b.g,Math.min(headroom,v.spare)/floor)));
  return {g,score,other,quality,floor,ids:rivals.map(c=>c.id)};
}
function omClose(r){
  const m=S.hub.market,q=omQ(S.day),routes=omRoutes(r,true),rows=[],bids={},next=[],remaining=new Map();
  const held=c=>remaining.get(c)||0;
  for(const o of omLots(routes)){
    const {t,b,old,v,k}=o,prev=old?.g||0,pool=o.pool||old?.pool||0;
    const quality=old?.days?old.quality/old.days:txDeliveryTrust(OM_PARTNER[t]);
    if(old?.days)txDeliverySettle(OM_PARTNER[t],quality,old.rate,o.street);
    const room=v?Math.min(v.spare,v.node-Math.max(held(v.a),held(v.b))):0;
    const a=omAward(o,b,room),g=a.g;
    if(g){
      next.push({side:'client',t,k,id:'mktC'+t,until:omStart(q+2),g,rate:b.rate,lat:['finance','game','live'].includes(t)?o.cap:0,
        pool,days:0,quality:0,hist:[],flex:1,unit:o.z.unit});
      v.spare-=g*a.floor;
      for(const c of [v.a,v.b])remaining.set(c,held(c)+g*a.floor);
    }
    const renewal=opsPolicyRenew(o,b,room);
    if(renewal)bids[t]=renewal;
    if(old||b){
      const rivals=a.ids?null:opsCompetitors(...k.split('|'));
      const w=a.ids?a.other:rivals.map(c=>c.down?0:c.fit),sum=w.reduce((x,y)=>x+y,0);
      rows.push({t,k,prev,g,pool,quality,ids:a.ids||rivals.map(c=>c.id),others:w.map(n=>sum?(1-g/Math.max(pool,1))*n/sum:0)});
    }
  }
  m.history.unshift({...m.period,q,rows});m.history.length=Math.min(m.history.length,8);
  m.book=m.book.filter(x=>x.side!=='client').concat(next);m.bids=bids;m.period=omStats();
}
function omOrders(routes){opsPolicyOrders(routes);}
function opsMarketDay(r){
  const m=S.hub.market,d=S.day;
  if(m.day===d)return;
  opsCompetitorDay(m,d);
  omCrisisDay(r,d);
  const h=m.period,L=omLedger(r),days=monLen(d);
  m.day=d;
  h.days++;h.income+=L.income/days;h.cost+=L.cost/days;
  for(const l of L.rows){
    const x=l.x;
    if(l.asked>0||!omFlexible(x)){x.quality+=l.sla;x.days++;}h.asked+=l.asked;h.moved+=l.moved;
    if(x.side==='sell'){
      const earned=x.t==='iru'?omIruCredit(x)*l.sla/(x.until-x.start-1):l.income/days;
      x.profit=(x.profit||0)+earned-(l.cost+x.g*(x.lineRate||0))/days;
      if(x.t==='iru')x.sick=l.sla<.5?x.sick+1:0;
    }
    if(l.sla<.98&&l.asked>0)h.late++;
    if(l.sla<h.low&&l.asked>0){h.low=l.sla;h.key=x.k;}
    if(l.meter){
      x.samples=l.meter.samples;x.hist.push(Math.min(x.g,l.moved));if(x.hist.length>30)x.hist.shift();
      const share=(S.loans||[]).reduce((a,v)=>a+(BANKS[v.bank].equity||v.bal>0?v.share||0:0),0);
      x.pending={d,rate:x.rate,asked:l.asked,moved:l.moved,sla:l.sla,share,owned:l.meter.owned,income:l.income,cost:l.cost};
    }
  }
  const reset=omQ(d)!==omQ(d+1),challenge=omStart(omQ(d)+1)-d===30;
  for(const k of Object.keys(m.last))if(d-m.last[k].d>=90)delete m.last[k];
  m.book=m.book.filter(x=>{
    if(omLive(x)&&!(x.t==='iru'&&x.sick>=30))return true;
    omEndTerm(m,x,d);return false;
  });
  if(m.war&&d>=m.war.end)m.war=null;
  const flex=m.book.filter(omFlexible);
  if(monthIdx(d)!==monthIdx(d+1)||d%7===0||challenge||opsPolicyOn(opsPolicy())||flex.length){
    const routes=omRoutes(r);
    if(challenge)omCampaign(routes,d);
    if(monthIdx(d)!==monthIdx(d+1))omExchangeClose(routes,d);
    if(d%7===0){
      const tape={};
      for(const v of routes.values())if(v.cap>0)tape[v.k]=(m.tape[v.k]||[]).slice(-4).concat([omQuote(v).spot]);
      m.tape=tape;
    }
    for(const x of flex){
      const v=routes.get(x.k),other=v?v.load-omAllocation(r,x).onEdge:0;
      x.flex=v?clamp((v.stock*(1-m.reserve/100)-v.backup-other)/x.g,0,1):0;
    }
    if(!reset)omOrders(routes);
  }
  if(reset)omClose(r);
}

// Daily settlement is provisional until the last hour. Correct only that day's
// existing invoices, never a new order signed after the daily cash posting.
function omCloseHours(r){
  const d=S.day,m=S.hub.market,days=monLen(d);
  const h=m.history[0]?.q===omQ(d)?m.history[0]:m.period;
  let rev=0,cost=0;
  for(const x of m.book){
    const old=x.pending;
    if(!old||old.d!==d||x.t!=='meter'||x.side!=='sell')continue;
    if(!r?.tide?.series||!x.hist.length){delete x.pending;continue;}
    const l=omService(x,r);
    delete x.pending;
    const dr=l.income-old.income,dc=l.cost-old.cost;
    x.profit=(x.profit||0)+(dr-dc)/days;
    x.samples=l.meter.samples;x.hist[x.hist.length-1]=Math.min(x.g,l.moved);
    x.quality=clamp(x.quality+l.sla-old.sla,0,x.days);
    h.income+=dr/days;h.cost+=dc/days;h.moved+=l.moved-old.moved;h.asked+=l.asked-old.asked;
    h.late+=Number(l.sla<.98&&l.asked>0)-Number(old.sla<.98&&old.asked>0);
    if(l.sla<h.low&&l.asked>0){h.low=l.sla;h.key=x.k;}
    rev+=dr;cost+=dc+dr*old.share;
  }
  if(histToday()&&(rev||cost)){
    const row=S.hist.at(-1),delta=(rev-cost)/days;
    S.cash+=delta;row.rev=Math.round(row.rev+rev);row.cost=Math.round(row.cost+cost);row.cash=Math.round(row.cash+delta);
  }
}
