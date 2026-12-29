const HUB_UNIT_NAMES={
  access:N_('ops.unit.access'),
  compute:N_('ops.unit.compute'),
  core:N_('ops.unit.core'),
  edge:N_('ops.unit.edge'),
  fast:N_('ops.unit.fast'),
  glass:N_('ops.unit.glass'),
};
/* A holding company can run a smaller line of business outside its original
   charter. Each operating unit signs a separate job on an actual span. Upfront
   investment never counts twice as a monthly expense. */
const HUB_UNITS={
  core:['国际骨干','International backbone','office',1.24],
  access:['区域宽带','Regional access','home',1.1],
  edge:['边缘分发','Edge delivery','video',1.3],
  glass:['光网批发','Optical wholesale','office',1.05],
  compute:['算力调度','Batch compute','ai',1.45],
  fast:['金融专线','Trading links','finance',1.95]
};
const hubUnit=k=>tr(HUB_UNIT_NAMES[k]);
const hubMainUnit=()=>({broker:'glass',boutique:'fast',hyper:'compute',global:'access'}[charter()]);
const hubSizes=[10,40,100,400,800,1600];
const hubReady=()=>S.lvl>=8||Object.keys(S.pops).length>=10||S.mode==='sandbox';
const hubList=(x,n)=>Array.isArray(x)?x.slice(0,n):[];
const hubCities=(a,n)=>[...new Set(hubList(a,n).filter(isCity))];
const hubPair=(a,b)=>isCity(a)&&isCity(b)&&a!==b;
function hubGroupClean(raw,s){
  const g=raw||{},d=s.day,day=x=>int(x,0,d,0),o={plan:divisionClean(g,s),units:[],job:null,bid:null,
    history:[],last:null,clout:{},renew:{},wins:int(g.wins,0,1e5,0),bids:int(g.bids,0,1e5,0),
    auto:g.auto===true,limit:[1e5,5e5,2e6].includes(g.limit)?g.limit:1e5,spent:Math.max(0,num(g.spent)),mon:int(g.mon,0,monthIdx(d),0),
    tech:{},events:[],lastBid:null};
  const lot=x=>({local:x.local===true,a:x.a,b:x.b,g:x.g,k:x.k,since:day(x.since),cash:clamp(num(x.cash),-1e12,1e12),run:int(x.run,0,365,0)});
  for(const x of hubList(g.units,6))if(x&&hubPair(x.a,x.b)&&own(HUB_UNITS,x.k)&&hubSizes.includes(x.g)&&!o.units.some(y=>y.k===x.k))o.units.push(lot(x));
  const j=g.job;
  if(j&&typeof j==='object'&&d-day(j.start)<455&&isCity(j.home)&&own(HUB_UNITS,j.k)){
    const rows=[];
    for(const x of hubList(j.rows,4))if(x&&isCity(x.c)&&x.c!==j.home&&hubSizes.includes(x.g)&&!rows.some(z=>z.c===x.c))
      rows.push({c:x.c,g:x.g,at:x.at==null?null:day(x.at),score:clamp(num(x.score),0,90),days:int(x.days,0,90,0),keep:x.keep===true});
    if(rows.length)o.job={rows,home:j.home,k:j.k,start:day(j.start),next:int(j.next,0,d+7,d),full:j.full===true,cash:clamp(num(j.cash),-1e12,1e12)};
  }
  if(g.last)o.last={d:day(g.last.d),kept:int(g.last.kept,0,4,0),n:int(g.last.n,1,4,1),cash:clamp(num(g.last.cash),-1e12,1e12)};
  const b=g.bid;
  if(b&&hubCities(b.p,3).length===3&&hubSizes.includes(b.g)&&d-day(b.start)<=90)
    o.bid={p:hubCities(b.p,3),start:day(b.start),g:b.g,rescue:b.rescue===true,days:int(b.days,0,90,0),score:clamp(num(b.score),0,90),partners:int(b.partners,0,90,0)};
  if(g.lastBid)o.lastBid={d:day(g.lastBid.d),q:clamp(num(g.lastBid.q),0,1),partners:int(g.lastBid.partners,0,90,0)};
  for(const c of Object.keys(s.pops)){
    if(g.clout?.[c])o.clout[c]=clamp(num(g.clout[c]),0,1);
    if(g.renew?.[c])o.renew[c]=day(g.renew[c]);
  }
  for(const k of ['cool','optics','relay'])if(g.tech?.[k])o.tech[k]=int(g.tech[k],1,d+120,d+120);
  for(const h of hubList(g.history,Math.floor(d/365)+2))if(h&&Number.isInteger(h.d)&&h.d>=0&&h.d<=d)o.history.push({
    d:h.d,c:hubCities(h.c,CITIES.length),pairs:Array.isArray(h.pairs)?h.pairs.filter(omRouteOk):[],
    net:num(h.net),cash:num(h.cash),served:Math.max(0,num(h.served)),loss:int(h.loss,0,1e6,0)});
  for(const e of hubList(g.events,24))if(['migrate','merge','unit','award','bid','tech','cable','hub'].includes(e?.k))o.events.push({d:day(e.d),k:e.k,c:isCity(e.c)?e.c:null});
  return o;
}
const hubG=()=>S.hub.group;
function hubEvent(k,c=null){journalEvent(k,c);const a=hubG().events;a.unshift({k,c,d:S.day});a.length=Math.min(a.length,24);}
const hubActive=k=>hubG().tech[k]&&hubG().tech[k]<=S.day;
const hubAttract=c=>hubG().clout[c]||0;
const hubPool=(a,b)=>1+.25*(hubAttract(a)+hubAttract(b))+
  .12*((S.hub.industry?.sites[a]?.score||0)+(S.hub.industry?.sites[b]?.score||0));
const hubMature=c=>hubAttract(c)>=.65;
const hubTier=(n,ceiling=1600)=>hubSizes.filter(x=>x<=Math.min(ceiling,n)).at(-1)||0;
const hubUnitPrice=(a,b,k)=>Math.max(60,Math.round((85+Math.sqrt(kmBetween(a,b))*6)*HUB_UNITS[k][3]));
// Preserve the specialisation of each charter. A local cloud office cannot sell
// a cross-border region, nor can it redistribute leased fibre as its own.
function hubGlass(a,b,free=false){
  let sum=0;
  for(const l of S.links)if(l.kind==='df'&&(!hyper()||ownGlassL(l))&&!l.noL2&&samePair(l,a,b)&&!linkDown(l))
    sum+=Math.max(0,capOf(l)-(free?R.load[l.id]||0:0));
  return sum;
}
function hubProductDelivery(k,r,id){
  const delivered=opsDelivered(r,id);
  if(k!=='glass')return delivered;
  return Math.min(delivered,r.hubMedium?.[id]?.[hyper()?'owned':'glass']||0);
}
function hubCanRun(a,b,k){
  if(!hubPair(a,b)||!S.pops[a]||!S.pops[b]||!popUp(a)||!popUp(b))return false;
  if((cnCity(a)||cnCity(b))&&!cnOk())return false;
  if(hyper()&&cnCity(a)!==cnCity(b))return false;
  if(k==='glass'&&!(hubGlass(a,b)>0))return false;
  return true;
}
function hubUnitQuote(k,a,b,g){
  const rate=hubUnitPrice(a,b,k),home=k===hubMainUnit(),price=g*rate,setup=price*(home?3:5);
  return {price,setup,cost:Math.round(price*(home?.32:.43))};
}
function hubUnitLedger(x,r){
  const {price,setup,cost}=hubUnitQuote(x.k,x.a,x.b,x.g),id='division'+x.k;
  const sf=divisionService(x)&&hubCanRun(x.a,x.b,x.k)?hubProductDelivery(x.k,r,id):0;
  const service=x.k==='fast'&&!latOk(r.l2lat[id]??Infinity,latMaxOf(x.a,x.b))?sf*.4:sf;
  const bonus=x.k==='edge'&&S.caches.some(c=>c.city===x.a||c.city===x.b)?.18:
    x.k==='compute'&&opsTideDeferred(x.a,'ai')?.1:0;
  const premium=1+bonus+Math.min(.12,x.run/1500);
  return {income:Math.round(price*premium*service),cost:cost+Math.round(S.hub.strict?price*Math.max(0,.98-service)*.3:0),setup,service};
}
function hubJobQuote(){
  if(!hubReady())return null;
  const k=hubMainUnit(),q=omQ(S.day),all=[...omRoutes().values()].filter(v=>v.base>=20&&(k!=='glass'||hubGlass(v.a,v.b)>=20)&&hubCanRun(v.a,v.b,k));
  if(!all.length)return null;
  const sites=new Map();
  for(const v of all)for(const c of [v.a,v.b]){
    if(!sites.has(c))sites.set(c,[]);
    sites.get(c).push({c:v.a===c?v.b:v.a,g:hubTier((k==='glass'?hubGlass(v.a,v.b):v.base)*.5,400),at:null,keep:false,score:0,days:0});
  }
  const top=[...sites].sort((a,b)=>b[1].length-a[1].length).slice(0,4);
  const [home,rows]=top[q%top.length];
  rows.length=Math.min(4,rows.length);
  const price=rows.reduce((s,x)=>s+x.g*hubUnitPrice(home,x.c,k),0);
  return {k,home,rows,price};
}
const hubJobPrice=(j,full)=>j.price*(full?2:3);
function hubJobLedger(j,r){
  let income=0,cost=0;
  const rows=j.rows.map(x=>{
    const price=x.g*hubUnitPrice(j.home,x.c,j.k),delivered=hubProductDelivery(j.k,r,'take'+x.c);
    const supplied=x.at!==null&&hubCanRun(j.home,x.c,j.k)?delivered:0;
    // A temporary predecessor lease guarantees continuity in the first month.
    // After cutover, keep it at a premium or release it and carry the risk.
    const dual=x.at===null||x.keep,lease=j.full&&dual&&S.day-j.start<=45;
    const sf=lease?Math.max(supplied,.995):supplied;
    income+=price*sf;
    cost+=price*((lease?1.15:0)+(x.at!==null?.28:0)+(S.hub.strict&&(j.full||x.at!==null||S.day-j.start>30)?Math.max(0,.98-sf)*.4:0));
    return {x,sf,supplied,lease};
  });
  return {income,cost,rows};
}
// Two contracted legs share one end-to-end SLA. The relay's signed, active wave
// is the only player leg. NPC cover has a cost even if that player goes offline.
function hubBidTerms(p,g){
  const lat=latMaxOf(p[0],p[1])+latMaxOf(p[1],p[2]);
  const price=g*(hubUnitPrice(p[0],p[1],'fast')+hubUnitPrice(p[1],p[2],'fast'));
  return {lat,price};
}
function hubBidLedger(j,r){
  const {p,g}=j,{lat,price}=hubBidTerms(p,g),partners=new Set();
  let q=1,ms=0,npc=0;
  for(let i=0;i<2;i++){
    const id='joint'+i,a=p[i],b=p[i+1],sf=opsDelivered(r,id);
    for(const key of r.hubMedium?.[id]?.partners||[]){
      const l=S.links.find(l=>l.fwv===key&&samePair(l,a,b));
      if(l&&fedWaveDeal(l)?.on&&!linkDown(l))partners.add(key);
    }
    const backup=j.rescue&&sf<.995&&popUp(a)&&popUp(b);
    if(backup)npc++;
    const quality=backup?Math.max(.98,sf):sf;
    q=Math.min(q,quality);
    ms+=backup?latMaxOf(a,b)*1.09:r.l2lat[id]??Infinity;
  }
  if(ms>lat)q*=.75;
  return {income:price*q,cost:price*(.37+(j.rescue?.09:0)+.25*npc-(hubActive('relay')?.08:0)+(S.hub.strict?.55*(1-q):0)),ms,q,partners:partners.size,npc,lat,price};
}
function hubGroupFlows(){
  const g=hubG(),out=[];
  function add(id,k,a,b,bw,name){
    if(hubCanRun(a,b,k))out.push({id,kind:HUB_UNITS[k][2],a,b,bw,name,fast:k==='fast'});
  }
  for(const x of g.units)if(divisionService(x))add('division'+x.k,x.k,x.a,x.b,x.g,hubUnit(x.k));
  if(g.job)for(const x of g.job.rows)if(x.at!==null)add('take'+x.c,g.job.k,g.job.home,x.c,x.g,tr('ops.extra.migration'));
  if(g.bid)for(let i=0;i<2;i++)add('joint'+i,'fast',g.bid.p[i],g.bid.p[i+1],g.bid.g,tr('ops.extra.joint_bid'));
  return out;
}
const HUB_TECH={cool:[2800000,60],optics:[6400000,90],relay:[3200000,45]};
function hubPlant(c){
  const p=S.pops[c],age=Math.max(0,S.day-Math.max(rBorn(p),hubG().renew[c]??-Infinity));
  const value=Math.max(10000,RG[p.rgen||0].cost)*(p.routers||1),stage=techStage(c,age);
  return {c,age,value,stage,fee:techPlantFee(value,stage,techSupport(c)),price:Math.round(value*.19)};
}
function hubGroupFinance(r){
  const g=hubG(),all=g.units.map(x=>hubUnitLedger(x,r));
  if(g.job)all.push(hubJobLedger(g.job,r));
  if(g.bid)all.push(hubBidLedger(g.bid,r));
  const fees=Object.keys(S.pops).reduce((s,c)=>s+hubPlant(c).fee,0);
  const cost=all.reduce((s,v)=>s+v.cost,0)+fees;
  const save=(hubActive('cool')?(r.cost.pops||0)*.07:0)+(hubActive('optics')?(r.cost.optical||0)*.15:0);
  // Savings reduce the source cost, never become invented income.
  if(hubActive('cool'))r.cost.pops*=.93;
  if(hubActive('optics'))r.cost.optical*=.85;
  r.hubPlant={fees,save};
  return {income:all.reduce((s,v)=>s+v.income,0),cost};
}
function hubSnapshot(r){
  return {d:S.day,c:Object.keys(S.pops),pairs:S.links.map(edgeKey),
    net:Math.round(r.revMo-r.costMo),cash:Math.round(S.cash),served:Math.round(r.served),loss:S.inc.length};
}
function hubGroupDay(r){
  const g=hubG(),d=S.day;
  if(monthIdx(d)!==g.mon){g.spent=0;g.mon=monthIdx(d);}
  if(!g.history.length||cal(d).y!==cal(g.history[0].d).y){
    // Legacy callers need year starts only. The full topology belongs to
    // S.journal, never duplicate it or collapse parallel ids here.
    g.history.unshift({d,c:[],pairs:[]});
  }
  for(const [k,at] of Object.entries(g.tech))if(at===d)hubEvent('tech');
  for(const l of S.links)if(l.own&&l.sub&&l.ready===d)hubEvent('cable',l.a);
  for(const x of g.units){
    const a=hubUnitLedger(x,r);x.cash+=(a.income-a.cost)/monLen(d);
    x.run=a.service>=.985?Math.min(365,x.run+1):0;
  }
  divisionDay(r);
  if(g.job){
    const j=g.job,book=hubJobLedger(j,r);
    j.cash+=(book.income-book.cost)/monLen(d);
    if(d-j.start<=90)for(const {x,sf} of book.rows){if(!j.full&&x.at===null&&d-j.start<=30)continue;x.days++;x.score+=sf;}
    if(d-j.start===90){
      const n=j.rows.length;
      j.rows=j.rows.filter(x=>x.at!=null&&x.score/x.days>=.95);
      g.last={d,kept:j.rows.length,n,cash:j.cash};
      if(j.rows.length)g.wins++;
      hubEvent('merge',j.home);
      // Only retained accounts enter the one-year operating term.
      if(!j.rows.length)g.job=null;
      else for(const x of j.rows)x.keep=false;
    }else if(d-j.start>=455){
      g.job=null;
    }
  }
  if(g.bid){
    const j=g.bid,a=hubBidLedger(j,r);j.days++;j.score+=a.q;if(a.partners)j.partners++;
    if(j.days>=90){
      g.lastBid={d,q:j.score/j.days,partners:j.partners};
      if(g.lastBid.q>=.95)g.bids++;
      hubEvent('bid',j.p[1]);g.bid=null;
    }
  }
  if(d%7===0){
    const linked=new Set();
    for(const f of r.hubFlows||[])if(f.used>=f.peak*.985)for(const c of f.route)linked.add(c);
    for(const c of Object.keys(S.pops)){
      const old=hubAttract(c),good=popUp(c)&&linked.has(c)&&sfOf(r,c)>=.97;
      g.clout[c]=clamp(old+(good?.035:-.013),0,1);
      if(old<.65&&hubMature(c))hubEvent('hub',c);
    }
    if(g.auto&&!chFrozen()&&!S.hub.tech?.batch)for(const c of Object.keys(S.pops)){
      const a=hubPlant(c);if(a.age<5*365||g.spent+a.price>g.limit||S.cash-a.price<Math.max(100000,S.ops?.floor||0))continue;
      if(opsPolicyRoom(a.price)<0){opsPolicyLog('plant','','budget');break;}
      S.cash-=a.price;g.spent+=a.price;g.renew[c]=d;opsPolicySpend(a.price);opsPolicyLog('plant','','ok',0,a.price);
    }
  }
}
