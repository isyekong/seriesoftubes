// Named, time-bound procurement. The awarded paths are pinned to the bid,
// so building another POP cannot move a customer behind their back.
const OM_MAJOR={
  gaming:{t:'game',pairs:15,regions:3,g:3000,lat:42,jitter:5,days:730,lead:45,sla:985,fine:30},
  clearing:{t:'finance',pairs:1,regions:2,g:200,lat:105,jitter:2,days:1826,lead:120,sla:999,fine:95,dual:true},
  training:{t:'ai',pairs:4,regions:2,g:40000,lat:155,jitter:32,days:2191,lead:180,sla:950,fine:35},
  streaming:{t:'video',pairs:3,regions:3,g:4800,lat:65,jitter:15,days:1095,lead:90,sla:980,fine:40},
  finals:{t:'live',pairs:2,regions:2,g:1600,lat:50,jitter:7,days:90,lead:30,sla:990,fine:70},
  recovery:{t:'backup',pairs:1,regions:2,g:800,lat:185,jitter:35,days:1461,lead:60,sla:975,fine:60,dual:true}
};
const omMajorTitle=k=>({gaming:tr('ops.major.gaming'),clearing:tr('ops.major.clearing'),
  training:tr('ops.major.training'),streaming:tr('ops.major.streaming'),
  finals:tr('ops.major.finals'),recovery:tr('ops.major.recovery')})[k];
const omMajorNext=d=>d+(90-(d%90));
const omMajorKey=k=>typeof k==='string'&&own(OM_MAJOR,k);
function omMajorClean(raw,s){
  const o={deals:[],offers:{},past:[]};
  if(!raw||typeof raw!=='object')return o;
  function read(x,k){
    const a=OM_MAJOR[k];
    if(!x||!Number.isInteger(x.due)||x.due<1||x.due%90||x.due>s.day+90||!Array.isArray(x.routes)||
       x.routes.length!==a.pairs||new Set(x.routes).size!==a.pairs||!x.routes.every(omRouteOk)||
       k==='clearing'&&x.routes[0]!=='lon|tok'||(k==='gaming'&&new Set(x.routes.flatMap(r=>r.split('|'))).size!==30)||
       !(Number.isInteger(x.rate)&&x.rate>=1&&x.rate<=100000))return null;
    const opts=omMajorChoices(k,x);
    const from=x.due+a.lead+opts.extra;
    const paths=x.routes.map((_,i)=>[0,1].map(j=>omArray(x.paths?.[i]?.[j],40).filter(journalKey)));
    return {k,...opts,due:x.due,from,until:from+a.days,rate:x.rate,routes:x.routes.slice(),paths,
      days:int(x.days,0,a.days,0),ok:omNum(x.ok,a.days),bad:int(x.bad,0,30,0),
      income:omNum(x.income,1e14),cost:omNum(x.cost,1e14)};
  }
  for(const k of Object.keys(OM_MAJOR)){
    const x=read(raw.offers?.[k],k);
    if(x&&x.due>s.day)o.offers[k]=x;
  }
  for(const x of omArray(raw.deals,6)){
    if(!omMajorKey(x?.k)||o.deals.some(z=>z.k===x.k))continue;
    const y=read(x,x.k);
    if(y&&y.due<=s.day&&y.until>s.day){o.deals.push(y);delete o.offers[y.k];}
  }
  for(const x of omArray(raw.past,18)){
    if(!omMajorKey(x?.k)||!journalDay(x.d,s)||!['won','lost','late','complete'].includes(x.result))continue;
    o.past.push({k:x.k,d:x.d,result:x.result,net:journalValue(x.net),quality:omNum(x.quality,1)});
  }
  return o;
}
function omMajorChoices(k,p){
  const a=OM_MAJOR[k];
  return {mark:[80,90,100,110,125].includes(+p.mark)?+p.mark:100,
    share:[50,75,100].includes(+p.share)?+p.share:100,extra:[0,30,60].includes(+p.extra)?+p.extra:0,
    dual:!!a.dual||p.dual===true||p.dual==='1',sla:p.sla===999||p.sla==='999'?999:a.sla,
    fine:p.fine===100||p.fine==='100'?100:a.fine};
}
const omMajorG=x=>OM_MAJOR[x.k].g*x.share/100;
function omMajorParts(x){
  const a=OM_MAJOR[x.k],t=a.t,net=OM_PARTNER[t],g=omMajorG(x)/a.pairs;
  return x.routes.map((k,i)=>({id:'main'+x.k+'-'+i,side:'client',major:true,k,t,net,cities:k.split('|'),g,
    paths:x.paths?.[i],lat:a.lat,jitter:a.jitter,diverse:x.dual,until:x.until,rate:x.rate,unit:0,flex:1}));
}
const omMajorClients=()=>S.hub?.major?.deals.filter(x=>x.from<=S.day&&omLive(x)).flatMap(omMajorParts)||[];
const omMajorHeld=()=>S.hub?.major?.deals.filter(x=>x.from>S.day&&omLive(x)).flatMap(omMajorParts)||[];
// Recheck the actual bid at closing. New paths cannot stand in for the
// signed paths, and two legs cannot both spend the last room on a common
// span, corridor or router. This is scratch for the quote only.
function omMajorFits(x,routes,r){
  if(!x.dual)return true;
  const {all}=omGuardGraph(r,null,true),links=new Map(S.links.map(l=>[l.id,l]));
  const room=new Map(),nodes=new Map(),g=omMajorG(x)*omFactor(OM_MAJOR[x.k].t)/x.routes.length;
  for(const v of routes.values()){
    room.set(v.k,v.physical);
    nodes.set(v.a,v.roomA);nodes.set(v.b,v.roomB);
  }
  const spend=(map,key)=>{
    const left=map.get(key)-g;
    if(!(left>=-1e-7))return false;
    map.set(key,left);return true;
  };
  for(let i=0;i<x.routes.length;i++){
    const [a,b]=x.routes[i].split('|'),paths=x.paths?.[i],avoid=new Set();
    if(paths?.length!==2)return false;
    for(const [j,path] of paths.entries()){
      if(!path.length||path.length>40)return false;
      const pin=omRoutedWalk(a,b,path,links);
      if(!pin||!pin.every(c=>spend(nodes,c)))return false;
      let ms=0;
      for(const id of path){
        const e=all.get(id);
        if(!e||e.room<g||!spend(room,edgeKey(e.l)))return false;
        if(j&&e.risks.some(k=>avoid.has(k)))return false;
        if(!j)for(const k of e.risks)avoid.add(k);
        e.room-=g;ms+=linkLat(e.l)+.05;
      }
      if(ms>OM_MAJOR[x.k].lat)return false;
    }
  }
  return true;
}
// Prefer a new region and a new endpoint over a second sale at the same
// router. The city pairs in a winning quote consume disjoint primary ports.
function omMajorPlan(k,input,routes=omRoutes(),r=R){
  const a=OM_MAJOR[k],p=omMajorChoices(k,input);
  const need=omMajorG({k,...p})/a.pairs,chosen=[],seen=new Set(),areas=new Set();
  const candidates=[],g=need*omFactor(a.t);
  if(k==='clearing'){
    const v=omClientCorridor('lon|tok',r);
    if(v){
      const direct=routes.get(v.k);
      v.spare=Math.min(direct?.spare??Infinity,v.spare);
      candidates.push(v);
    }
  }
  for(const v of routes.values()){
    if(k==='clearing'||k==='recovery'&&CITY[v.a].reg===CITY[v.b].reg||
       v.spare<g||v.lat>a.lat||!v.base)continue;
    if(input.routes&&!input.routes.includes(v.k))continue;
    candidates.push(v);
  }
  const blocked=new Set();
  while(chosen.length<a.pairs){
    let pick=null,top=-Infinity;
    for(const v of candidates){
      if(blocked.has(v.k)||seen.has(v.a)||seen.has(v.b))continue;
      const area=+!areas.has(CITY[v.a].reg)+ +(CITY[v.a].reg!==CITY[v.b].reg&&!areas.has(CITY[v.b].reg));
      const score=area*10-v.lat/a.lat+Math.min(1,v.spare/(g*2));
      if(score>top){top=score;pick=v;}
    }
    if(!pick)break;
    if(pick.spare<g||pick.lat>a.lat){blocked.add(pick.k);continue;}
    if(p.dual){
      const path=pick.paths?pick:omClientCorridor(pick.k,r);
      if(!path||path.protected<g||path.lat>a.lat){blocked.add(pick.k);continue;}
      pick={...pick,paths:path.paths};
    }
    chosen.push(pick);
    for(const c of [pick.a,pick.b]){seen.add(c);areas.add(CITY[c].reg);}
  }
  let street=0,cached=0,load=0,direct=0;
  for(const v of chosen){
    street+=omQuote(v).spot;
    load+=Math.min(1,v.use);
    for(const c of [v.a,v.b]){
      if(S.caches.some(b=>b.net===OM_PARTNER[a.t]&&b.city===c&&cacheOkAt(NET[b.net],c)))cached++;
      if(S.pni.some(b=>b.net===OM_PARTNER[a.t]&&b.city===c&&pniOn(b)))direct++;
    }
  }
  const n=chosen.length||1;
  street=Math.max(1,Math.round(street/n*(a.dual?2:a.lat<60?1.6:1.1)));
  const rate=input.rate||Math.max(1,Math.round(street*p.mark/100));
  const due=input.due||omMajorNext(S.day),from=due+a.lead+p.extra;
  const bid={k,...p,due,from,until:from+a.days,rate,routes:chosen.map(v=>v.k),paths:chosen.map(v=>v.paths||[[],[]]),days:0,ok:0,bad:0,income:0,cost:0};
  const trust=txDeliveryTrust(OM_PARTNER[a.t]);
  const score=.41*trust+.24*(1-load/n)+.2*(2-rate/street)+.12*p.dual+.08*(p.sla===999)+
    .07*p.fine/100+.08*direct/(2*n)+.12*cached/(2*n)-.0015*p.extra+.06*p.share/100;
  const qualified=hubUnlocked('long')&&chosen.length===a.pairs&&areas.size>=a.regions&&rate<=1e5&&
    omMajorFits(input.due?input:bid,routes,r);
  return {bid,qualified,score,street,n:chosen.length,regions:areas.size,need};
}
function omMajorLedger(x,r){
  const a=OM_MAJOR[x.k],parts=omMajorParts(x);
  let quality=0,late=0;
  for(const p of parts){
    const m=omClientService(p,r);
    const pass=m.lat<=a.lat&&m.jitter<=a.jitter;
    const performance=Number.isFinite(m.sla)?m.sla:0;
    quality+=pass?clamp(performance,0,1):0;
    if(!pass||performance<x.sla/1000)late++;
  }
  quality/=parts.length;
  const g=omMajorG(x),fee=x.rate*g;
  // Refusal applies to a failing site. Poor delivery elsewhere reduces the
  // rest pro rata and attracts the agreed service credits.
  const paid=Math.min(quality,1-late/parts.length);
  const income=fee*paid,cost=fee*(1-paid)*x.fine/100+fee*(x.dual?.14:.08);
  return {quality,income,cost,paid,late};
}
function omMajorFinance(r){
  let income=0,cost=0;
  for(const x of S.hub.major.deals){
    if(!omLive(x)||x.from>S.day)continue;
    const l=omMajorLedger(x,r);
    income+=l.income;cost+=l.cost;
  }
  return {income,cost};
}
function omMajorDay(r){
  const m=S.hub.major,d=S.day;
  function report(x,result){
    m.past.unshift({k:x.k,d,result,net:Math.round(x.income-x.cost),quality:x.days?x.ok/x.days:0});
    m.past.length=Math.min(18,m.past.length);
  }
  m.deals=m.deals.filter(x=>{
    if(x.from>d)return true;
    if(x.until>d){
      const z=omMajorLedger(x,r);
      x.days++;x.ok+=z.quality;x.income+=z.income/monLen(d);x.cost+=z.cost/monLen(d);
      x.bad=z.quality<.8||!z.paid?x.bad+1:0;
      if(x.bad<30)return true;
    }
    if(x.days)txDeliverySettle(OM_PARTNER[OM_MAJOR[x.k].t],x.ok/x.days,x.rate,x.rate);
    report(x,x.bad>=30?'late':'complete');return false;
  });
  for(const [k,x] of Object.entries(m.offers)){
    if(x.due>d)continue;
    delete m.offers[k];
    const plan=omMajorPlan(k,x,omRoutes(r),r);
    const rival=opsCompetitors(...x.routes[0].split('|')).reduce((n,v)=>Math.max(n,v.down?0:v.fit),0);
    const won=plan.qualified&&plan.score>=.49+Math.min(1.5,rival)*.14+cmU(k,'flagship'+d)*.08;
    if(won){
      m.deals.push(x);journalEvent('award',x.routes[0].split('|')[0]);
    }
    report(x,won?'won':'lost');
  }
}
