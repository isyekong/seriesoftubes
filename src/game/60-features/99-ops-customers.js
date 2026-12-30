// One lot per industry and region. The home lot keeps its historic key so
// pending quotes and live beta contracts never change industry on import.
const OM_SERVICE=['standard','premium','protected'],OM_TERMS=[1,4,8];
const OM_STAGES=['trial','renew','shrink','lost','return','locked'];
const OM_PARTS=['price','quality','trust','loss','coverage','cache','lat','jitter','diverse','pni'];
const OM_CAUSE=OM_PARTS.concat('capacity','withdraw','ok');
const OM_METRICS=['lat','jitter','loss','cache','pni'];
const omTenderArea=(x,k=x.k)=>typeof x.area==='string'&&own(REG,x.area)&&k.split('|').some(c=>CITY[c].reg===x.area)?
  x.area:CITY[k.split('|')[0]].reg;
const omTenderKey=(key,t,area)=>key===t+'~'+area?key:t;
const omClientNet=(t,area)=>(area==='CN'&&OM_PARTNER_CN[t])||OM_PARTNER[t];
// The primary pair already has its router reservation. Other sites consume
// their own fraction of the customer's city or private spoke traffic.
function omClientSpokes(x){
  if(!x.cities||x.cities.length<=2)return [];
  const ip=omRoutedIP(x),out=[];
  for(let i=2;i<x.cities.length;i++){
    const share=ip?(x.cityPool?.[i]||0)/Math.max(1,x.pool):1/(x.cities.length-1);
    if(share>0)out.push([x.cities[i],share]);
  }
  return out;
}
const omTenderKeys=()=>OM_CLIENTS.flatMap(([t])=>[t,...Object.keys(REG).map(k=>t+'~'+k)]);
const omClientTerm=x=>OM_TERMS.includes(x.term)?x.term:1;
const omClientLevel=x=>OM_SERVICE.includes(x.service)?x.service:'standard';
const omClientLocked=(x,q)=>!!x&&x.until>omStart(q);
const omClients=()=>opsOn()?omBook().filter(x=>x.side==='client'&&omLive(x)).concat(omMajorClients()):[];
const omHotId=k=>typeof k==='string'&&k.length<=80&&/^[a-zA-Z0-9_.~|-]+$/.test(k)?k:'';
function omClientLabels(t){
  return {video:tr('ops.account.video'),game:tr('ops.account.game'),ai:tr('ops.account.ai'),finance:tr('ops.account.finance'),
    live:tr('ops.account.live'),office:tr('ops.account.office'),backup:tr('ops.account.backup'),update:tr('ops.account.update'),
    short_video:tr('ops.account.short_video'),cloud:tr('ops.account.cloud')}[t];
}
// Integer largest-remainder allocation makes the amount shown in the report
// the amount the networks actually carry, even for a one-gigabit remainder.
function omSplit(total,weights){
  const sum=weights.reduce((a,b)=>a+b,0),out=weights.map(()=>0);
  if(!sum||!total)return out;
  const left=weights.map((n,i)=>{
    const share=total*n/sum;
    out[i]=Math.floor(share);return {i,f:share-out[i]};
  }).sort((a,b)=>b.f-a.f);
  const count=total-out.reduce((a,b)=>a+b,0);
  for(let j=0;j<count;j++)out[left[j].i]++;
  return out;
}
const OM_MARKET_SIZE=Object.fromEntries(Object.keys(REG).map(k=>[k,Math.max(400,...CITIES.filter(c=>c.reg===k).map(c=>c.P||0))]));
const omCitySplit=(cities,pool,area)=>omSplit(pool,cities.map(c=>CITY[c].reg===area?Math.max(1,CITY[c].P||1):0));
function omClientDetails(x){
  const t=x.t,area=omTenderArea(x),key=omTenderKey(x.key,t,area),pair=x.k.split('|');
  const cities=[...new Set(omArray(x.cities,5).filter(isCity).concat(pair))].slice(0,5);
  for(const c of pair)if(!cities.includes(c))return omClientDetails({...x,cities:pair});
  const cityPool=omCitySplit(cities,Math.round(omNum(x.pool,1e6)),area);
  return {key,area,net:omClientNet(t,area),cities,cityPool,service:omClientLevel(x),term:omClientTerm(x),auto:x.auto===true};
}
function omClientStats(x){
  const avg={};
  for(const k of OM_METRICS)avg[k]=omNum(x?.avg?.[k],k==='lat'||k==='jitter'?5000:1);
  return {avg,hot:omHotId(x?.hot),peakHour:int(x?.peakHour,0,23,0),stress:omNum(x?.stress,1e10),
    income:omNum(x?.income,1e15),cost:omNum(x?.cost,1e15)};
}
function omClientBids(m,d){
  const out={};
  for(const key of omTenderKeys()){
    const b=m.bids?.[key];
    if(!b||b.q!==omTarget(d,m)||!omRouteOk(b.k)||!omNum(b.g)||!omNum(b.rate))continue;
    const t=key.split('~')[0],area=omTenderArea(b);
    if(key!==omTenderKey(key,t,area))continue;
    out[key]={k:b.k,q:b.q,g:omNum(b.g,1e5),rate:omNum(b.rate,1e5),auto:b.auto===true,
      area,service:omClientLevel(b),term:omClientTerm(b),managed:b.managed===true};
  }
  return out;
}
function omClientHistory(z){
  const rows=[];
  for(const x of omArray(z.rows,OM_CLIENTS.length*Object.keys(REG).length)){
    if(!x||typeof x.t!=='string'||!omRouteOk(x.k)||!own(OM_SITES,x.t))continue;
    const ids=omArray(x.ids,5).map(id=>opsRivalKey(id)?id:''),others=omWeights(x.others);
    const pool=Math.round(omNum(x.pool,1e6)),g=Math.round(omNum(x.g,pool)),major=Math.round(omNum(x.major,1e6));
    const parts=Object.fromEntries(OM_PARTS.map(k=>[k,clamp(num(x.parts?.[k]),-10,10)]));
    const stats=omClientStats({...x,avg:x});
    const row={t:x.t,k:x.k,...omClientDetails(x),pool,g,prev:omNum(x.prev,1e5),major,total:pool+major,
      quality:omNum(x.quality,1),rate:omNum(x.rate,1e5),score:omNum(x.score,2),rank:int(x.rank,1,6,1),parts,
      why:OM_CAUSE.includes(x.why)?x.why:'ok',stage:OM_STAGES.includes(x.stage)?x.stage:g?'renew':'lost',
      hot:stats.hot,peakHour:stats.peakHour,...stats.avg,profit:clamp(num(x.profit),-1e15,1e15)};
    const units=omArray(x.units,5).map(v=>Math.round(omNum(v,pool)));
    const sum=units.reduce((a,b)=>a+b,0);
    row.units=units.length&&sum<=pool-g?units:omSplit(pool-g,others);
    row.unmet=pool-g-row.units.reduce((a,b)=>a+b,0);
    row.others=row.units.map(v=>pool?v/pool:0);row.ids=ids;
    rows.push(row);
  }
  return rows;
}
function omClientInvoice(x,r){
  const s=omClientService(x,r),sla=clamp(num(s.sla),0,1);
  const full=x.g*x.rate;
  const penalty=Math.max(0,(x.service==='premium'?.995:.98)-sla)*(S.hub.strict?.45:0);
  return {...s,sla,income:full*sla,cost:x.g*x.unit+full*penalty};
}
function omClientDay(x,l,r,days){
  if(!x.avg)Object.assign(x,omClientStats(x));
  for(const k of OM_METRICS){
    const max=k==='lat'||k==='jitter'?5000:1,value=omNum(l[k],max,k==='lat'||k==='jitter'?max:0);
    x.avg[k]+=(value-x.avg[k])/x.days;
  }
  x.income+=l.income/days;x.cost+=l.cost/days;
  const curve=l.hot&&r.tide?.series?.load?.[l.hot];
  if(curve){
    const peak=Math.max(...curve);
    if(peak>=x.stress){x.hot=omHotId(l.hot);x.stress=peak;x.peakHour=curve.indexOf(peak);}
  }
}
// New cities change where demand is served. They cannot multiply a regional
// pool by opening a second POP in that same region.
function omLots(routes,q=omTarget(S.day,S.hub.market)){
  const m=S.hub.market,groups=new Map(),rows=[],major=new Map();
  const group=area=>{
    if(!groups.has(area))groups.set(area,{sites:new Set(),routes:[]});
    return groups.get(area);
  };
  for(const v of routes.values())if(v.cap>0){
    for(const c of [v.a,v.b]){
      const g=group(CITY[c].reg);g.sites.add(c);
      if(g.routes.at(-1)!==v)g.routes.push(v);
    }
  }
  const incumbents=new Map();
  for(const x of m.book)if(x.side==='client'){
    incumbents.set(x.key||x.t,x);group(omTenderArea(x));
  }
  for(const b of Object.values(m.bids))group(omTenderArea(b));
  for(const x of omMajorHeld().concat(omMajorClients())){
    if(x.until<=omStart(q))continue;
    const area=CITY[x.cities[0]].reg,k=x.net+'|'+area;major.set(k,(major.get(k)||0)+x.g);
  }
  const home=CITY[S.home].reg;
  for(const [,g] of groups){
    g.routes.sort((a,b)=>a.k<b.k?-1:a.k>b.k?1:0);
    g.hubs=[...g.sites].sort((a,b)=>(CITY[b].P||0)-(CITY[a].P||0));
  }
  for(const [i,c] of OM_CLIENTS.entries()){
    const [t,,,size,mul]=c,legacy=m.bids[t]||incumbents.get(t);
    const main=legacy?omTenderArea(legacy):groups.has(home)?home:groups.keys().next().value;
    for(const [area,g] of groups){
      const net=omClientNet(t,area);
      const key=area===main?t:t+'~'+area,b=m.bids[key],old=incumbents.get(key);
      const k=b?.k||old?.k||g.routes[(hstr(S.asn+'|lots|'+q)+i)%g.routes.length]?.k;
      if(!k)continue;
      const pair=k.split('|'),v=routes.get(k),z=v?.base?omQuote(v):null;
      const cities=[...new Set([...pair.filter(c=>CITY[c].reg===area),...pair,...g.hubs])].slice(0,5);
      const total=Math.round((410+Math.min(2600,(OM_MARKET_SIZE[area]||400)*.8))*size*
        Math.sqrt(cmGrowth(omStart(q)))*worldSector(t,area,k)*(.9+cmU(area,t+'|'+q)*.2));
      const held=Math.ceil(major.get(net+'|'+area)||0),pool=Math.max(omClientLocked(old,q)?old.g:0,total-held);
      const locked=omClientLocked(old,q),quality=old?.days?old.quality/old.days:txDeliveryTrust(net);
      const stage=locked?'locked':old?(quality<.9?'shrink':'renew'):S.tx.m[net]?.service?.periods?'return':'trial';
      const street=z?Math.max(1,Math.ceil(z.spot*mul)):old?.rate||b?.rate||0;
      const cap=z?Math.ceil(v.lat*1.2+2):0;
      rows.push({t,key,v,k,b,old,area,net,cities,cityPool:omCitySplit(cities,pool,area),total:pool+held,major:held,
        pool,street,cap,z,stage,locked,quality});
    }
  }
  return rows;
}
function omAward(o,b,headroom=Infinity,assume={}){
  const {v,t,net,pool,old,street,z,cities}=o,[,,,,,sensitivity,value]=OM_SITES[t];
  const m=S.hub.market,trust=txDeliveryTrust(net),quality=o.quality;
  const fast=['game','finance'].includes(t),media=['video','short_video','live','update'].includes(t);
  const ratio=b&&street?b.rate/street:1,prev=old?.avg;
  const hit=c=>cities.includes(c.city)&&c.net===net&&popUp(c.city);
  const cache=assume.cache??Math.max(prev?.cache||0,S.caches.some(hit)?1:0);
  const pni=assume.pni??Math.max(prev?.pni||0,S.pni.some(p=>hit(p)&&pniOn(p)&&txPniUse(p))?1:0);
  const coverage=cities.filter(c=>popUp(c)).length/Math.max(3,cities.length);
  const use=v?.use||0,loss=assume.loss??Math.max(prev?.loss||0,clamp(use-.82,0,1));
  const lat=prev?.lat||v?.lat||2000,jitter=assume.jitter??prev?.jitter??Math.max(0,use-.5)*10;
  const safe=b?.service==='protected'?v?.base&&!!omProtect(v,R,old).guard:!!old?.diverse&&v?.base&&diversePaths(v.a,v.b);
  const sensitive=worldSensitive(t,o.area);
  const parts={price:clamp(1-ratio,-1,.6)*value,quality:(quality-.8)*.48,trust:(trust-.6)*.35,
    loss:-loss*.62,coverage:coverage*.13,cache:cache*(media?.28:.04),
    lat:clamp(1-lat/Math.max(o.cap,1),-1,1)*sensitivity*(sensitive?.2:.12),
    jitter:-(sensitive?.44:fast?.32:.09)*clamp(jitter/(sensitive?5:fast?8:30),0,1),
    diverse:safe?(fast?.18:.06):0,pni:pni*(media?.17:.12)};
  const score=clamp(.72+Object.values(parts).reduce((a,v)=>a+v,0),0,2);
  const rivals=opsCompetitors(...o.k.split('|'));
  const other=rivals.map(c=>c.down?0:Math.max(.01,c.fit*(.8+.4*cmU(o.k,t+c.id+omQ(S.day)))-.23*(m.fatigue[c.i]||0)+c.cut+(z?.war?.i===c.i?.4:0)));
  const share=score/Math.max(1e-9,score+other.reduce((a,n)=>a+n,0));
  const floor=omFactor(t),room=Math.max(0,Math.min(headroom,(v?.spare||0)+(assume.capacity||0))/floor);
  const trial=o.stage==='trial'?pool*.33:o.stage==='shrink'?old.g*.7:pool;
  const eligible=!!b&&v?.base&&ratio<=1.5&&score>=.3&&!(old?.days&&quality<.35)&&(b.service!=='protected'||safe);
  const g=eligible?Math.floor(Math.min(pool*share,trial,b.g,room)):0;
  const rank=1+other.filter(n=>n>score).length;
  let why=!b?'withdraw':!v?.base||room<1?'capacity':ratio>1.5?'price':b.service==='protected'&&!safe?'diverse':
    old?.days&&quality<.35?'quality':g>=Math.min(b.g,pool)||rank===1?'ok':null;
  if(!why){
    const diff={...parts,coverage:(coverage-1)*.13,cache:(cache-1)*(media?.28:.04),pni:(pni-1)*.12,
      diverse:safe?0:fast?-.18:-.06};
    why=Object.keys(diff).sort((a,b)=>diff[a]-diff[b])[0];
  }
  return {g,score,other,quality,floor,ids:rivals.map(c=>c.id),parts,rank,why,cache,pni,loss,jitter,lat};
}
// Aggregate one ASN's regions before adjusting its ledger. A good quarter in
// three regions cannot earn three separate loyalty bonuses.
function omSettleClients(lots){
  const seen=new Map();
  for(const o of lots){
    const x=o.old;
    if(!x?.days)continue;
    const w=x.days*x.g,n=seen.get(o.net)||{g:0,q:0,rate:0,street:0};
    n.g+=w;n.q+=x.quality*x.g;n.rate+=x.rate*w;n.street+=o.street*w;
    seen.set(o.net,n);
  }
  for(const [net,n] of seen)if(n.g>0)txDeliverySettle(net,n.q/n.g,n.rate/n.g,n.street/n.g);
}
function omClose(r){
  const m=S.hub.market,q=omQ(S.day),routes=omRoutes(r,true),rows=[],bids={},next=[],remaining=new Map();
  const held=c=>remaining.get(c)||0,lots=omLots(routes,q+1),lockedBackups=new Set(),siteRoom=new Map();
  for(const v of routes.values()){siteRoom.set(v.a,v.roomA);siteRoom.set(v.b,v.roomB);}
  let authorized=0;
  omSettleClients(lots);
  for(const o of lots){
    const {t,key,b,old,v,k,area,net,cities,cityPool,locked}=o,prev=old?.g||0,pool=o.pool;
    if(!old&&!b)continue;
    const sites=v?[[v.a,1],[v.b,1],...omClientSpokes(o)]:[];
    const room=v?Math.min(v.spare,...sites.map(([id,share])=>((siteRoom.get(id)||0)-held(id))/share)):0;
    let blocked='';
    if(b?.managed){
      const p=opsPolicy(),cost=omCostRate(o.z||{unit:0},v||{});
      if(p.paused||chFrozen()||omWarExit(k))blocked='freeze';
      else if(!v?.base||room<omFactor(t))blocked='room';
      else if(b.rate<cost*(1+p.margin/100)||old?.cost>old?.income)blocked='margin';
      else if(opsPolicyRoom(0,authorized+b.g*o.z.unit)<0)blocked='budget';
      if(blocked)opsPolicyLog('renew',k,blocked);
    }
    const award=omAward(o,blocked?null:b,room);
    if(blocked)award.why=blocked==='margin'?'price':'capacity';
    const service=locked?old.service:omClientLevel(b||{}),term=locked?old.term:omClientTerm(b||{});
    let g=locked?old.g:award.g,guard=locked?old.guard:null;
    if(!locked&&g&&service==='protected'){
      const plan=omProtect(v,r,old);guard=plan.guard;
      g=Math.min(g,Math.floor(plan.room/award.floor));
      if(!guard||guard.hops.some(id=>lockedBackups.has(id)))g=0;
      if(!g)award.why='diverse';
      else for(const id of guard.hops)lockedBackups.add(id);
    }
    if(locked){
      next.push({...old,days:0,quality:0,...omClientStats()});
    }else if(g){
      const lat=service!=='standard'||['finance','game','live'].includes(t)?o.cap:0;
      next.push({side:'client',t,key,id:'mktC'+key,k,g,until:omStart(q+1+term),rate:b.rate,lat,service,term,auto:b.auto,
        net,cities,cityPool,area,jitter:service==='standard'?0:['finance','game'].includes(t)?4:12,diverse:service==='protected',guard,pool,days:0,quality:0,hist:[],flex:1,unit:o.z.unit,...omClientStats()});
      if(b.managed)authorized+=g*o.z.unit;
      v.spare-=g*award.floor;
      for(const [c,share] of sites)remaining.set(c,held(c)+g*award.floor*share);
      if(guard){
        const via=new Set();
        for(const id of guard.hops){
          const l=S.links.find(l=>l.id===id),alt=l&&routes.get(edgeKey(l));
          if(!alt)continue;
          alt.spare=Math.max(0,alt.spare-g*award.floor);via.add(l.a);via.add(l.b);
        }
        for(const c of via)remaining.set(c,held(c)+g*award.floor);
      }
    }
    const due=locked?old.until===omStart(q+2):term===1||!g;
    if(due&&!blocked){
      const basis=locked?{...old,auto:!!old.auto}:b;
      const renewal=opsPolicyRenew(o,basis,room);
      if(renewal)bids[key]={...renewal,area,term,service,managed:true};
    }
    const units=omSplit(pool-g,award.other),unmet=pool-g-units.reduce((a,b)=>a+b,0);
    const stage=locked?'locked':!g?'lost':prev&&g<prev?'shrink':o.stage;
    rows.push({t,key,k,net,area,cities,cityPool,g,prev,pool,major:o.major,total:o.total,quality:o.quality,
      score:award.score,ids:award.ids,others:units.map(n=>pool?n/pool:0),units,unmet,rate:locked?old.rate:b?.rate||0,
      rank:1+units.filter(n=>n>g).length,profit:(old?.income||0)-(old?.cost||0),service,term,stage,
      parts:award.parts,why:locked?'ok':award.why,hot:old?.hot||'',peakHour:old?.peakHour||0,...(old?.avg||omClientStats().avg)});
  }
  m.history.unshift({...m.period,q,rows});m.history.length=Math.min(m.history.length,8);
  m.book=m.book.filter(x=>x.side!=='client').concat(next);m.bids=bids;m.period=omStats();
}
