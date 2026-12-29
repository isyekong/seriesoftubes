/* Regional supply is independent of the player's footprint. Province IDs are
   stable even on compact maps. Each market shares one ledger with ASN deals. */
const OCN_CLUSTERS={
  // Province-wide initial Gbps, annual growth %, local price index, handoffs at scale.
  pek:[4600,7,113,2],tsn:[1850,4,99,1],sjw:[1900,5,94,1],tyn:[1700,6,92,1],
  het:[1800,7,92,1],she:[1750,4,98,1],cgq:[1150,4,95,1],hrb:[1050,5,96,1],
  sha:[5000,7,117,2],nkg:[3300,6,106,2],hgh:[3600,8,108,2],hfe:[2000,9,103,1],
  foc:[2300,7,101,1],khn:[1350,6,97,1],jin:[2850,5,103,1],cgo:[3800,9,108,2],
  wuh:[2550,7,103,1],csx:[2100,7,101,1],gzh:[5600,8,111,2],nng:[1300,6,97,1],
  hak:[1200,7,101,1],ckg:[2050,7,103,1],ctu:[3500,8,108,2],kwe:[2100,9,95,1],
  kmg:[1350,6,99,1],lxa:[510,4,98,1],xiy:[2400,7,104,1],lhw:[970,5,94,1],
  xnn:[770,6,92,1],inc:[1940,9,95,1],urc:[1680,6,105,1]
};
const OCN_SPECIAL={pek:'office',sha:'finance',gzh:'live',szx:'game',ctu:'game',cgo:'cache',
  wuh:'cache',gya:'backup',zhy:'ai',urc:'office',hak:'video'};
const OCN_AT_NET=new Map();
function ocnProfile(c,d=S.day){
  const p=OCN_AT.get(c),[base,year,price,gate]=OCN_CLUSTERS[p.id],growth=1+year/100;
  const pool=Math.floor(base*Math.pow(growth,Math.min(30,Math.max(0,d)/365)));
  if(!OCN_AT_NET.has(p.id)){
    const local=NETS.find(n=>n.cn&&n.id.startsWith('idc')&&n.pops.some(city=>p.cities.includes(city)));
    OCN_AT_NET.set(p.id,local?.id||'ctc');
  }
  return {id:p.id,kind:p.kind,role:own(OCN_SPECIAL,c)?c:p.kind,net:OCN_AT_NET.get(p.id),
    growth,pool,gate,rate:price/100};
}
function ocnProvinceRoom(c){
  const p=ocnProfile(c);
  const held=S.hub.cn.deals.reduce((n,x)=>n+(ocnKey(x.a)===p.id?x.g:0),0);
  return Math.max(0,p.pool-held-ocnTradeHeld(c)-industryHeld(c));
}
// A local metro can serve inference from its own racks. The other POP
// is still the far endpoint of the SLA. Western workloads occupy western racks.
const ocnHostSite=x=>x.job==='infer'&&OCN_AI_METROS.has(x.a)&&!x.west&&!OCN_COMPUTE.has(x.b)?x.a:x.b;
const ocnViaOk=x=>x.a!=='cgo'&&x.b!=='cgo'&&cityOn('cgo')&&['cdn','backup','train'].includes(x.job);
const ocnSegments=x=>x.via?[[x.a,x.via,ocnId(x.a)],[x.via,x.b,ocnId(x.a)+'V']]:[[x.a,x.b,ocnId(x.a)]];
const ocnDistance=x=>x.via?kmBetween(x.a,x.via)+kmBetween(x.via,x.b):kmBetween(x.a,x.b);
// Per-Gbps monthly inputs. Transport here is buyer-side distribution, on
// top of shared plant expenses. Rack space and power follow the host site.
const OCN_INPUTS={
  // power, rooms, racks, haul/1000km, replication, sync/1000km, disaster recovery
  train:[91,20,24,9,5,3,5],infer:[34,18,20,44,9,24,10],
  game:[18,12,13,32,7,19,10],finance:[14,17,15,30,12,26,19],
  transcode:[66,17,14,15,6,5,6],backup:[10,15,20,6,16,3,12],
  cdn:[16,15,15,21,9,6,6],local:[12,12,10,14,5,5,6]
};
function ocnCost(x,site=ocnHostSite(x),km=ocnDistance(x)){
  const basis=OCN_INPUTS[x.job]||OCN_INPUTS.local;
  const [power,space,racks,haul,replica,sync,dr]=basis;
  const siteRate=ocnSiteIndex(site),unit=x.g*(1-ocnDiscount()),cloud=hyper()?1.16:1;
  // Zhengzhou can fan out a single CDN feed and stage a disaster copy.
  const center=x.via==='cgo'||site==='cgo'||x.a==='cgo';
  const transit=km/1000,fan=center&&x.job==='cdn'?.6:1;
  const item=v=>Math.round(unit*v);
  return {power:item(power*siteRate*cloud),space:item(space*siteRate),racks:item(racks*cloud),
    haul:item(haul*transit*fan),replica:item(replica*fan),sync:item(sync*transit),
    dr:item(dr*(center&&x.job==='backup'?.55:1))};
}
const ocnTotal=items=>Object.values(items).reduce((a,b)=>a+b,0);
function ocnJitter(ids,r){
  let jitter=0;
  for(const flow of r.hubFlows||[]){
    if(!ids.includes(flow.id))continue;
    for(const key of flow.strands||[]){
      const l=S.links.find(z=>z.id===key),cap=l?capOf(l):0;
      if(!cap)continue;
      const series=r.tide?.series?.load?.[key],used=r.load?.[key]||0;
      const busy=series?Math.max(...series):used,quiet=series?Math.min(...series):0;
      const queue=g=>Math.min(10,.24*g/Math.max(.02*cap,cap-g));
      jitter+=Math.max(0,queue(busy)-queue(quiet));
    }
  }
  return jitter;
}
// Only traffic that actually surges participates in a campaign. Capacity
// shortfalls lower delivered share. Bonuses were already booked by hubMoney.
function ocnEventDay(n,rows){
  const e=ocnEvent(S.day);
  if(!e||!rows.size)return;
  let good=true,h=null;
  for(const [x,q] of rows)if(q.surge>0){
    if(!h){
      h=n.events.find(x=>x.from===e.from);
      if(!h){
        h={key:e.key,from:e.from,end:e.through,days:0,good:0,served:0,lost:0,bonus:0};
        n.events.unshift(h);n.events.length=Math.min(10,n.events.length);
      }
    }
    const requested=x.g*opsTideScale(x.a,x.job==='infer'?'infer':ocnKindOf(x));
    h.served+=q.carried;h.lost+=Math.max(0,requested-q.carried);
    h.bonus+=q.extra/monLen(S.day);
    good=good&&q.quality>=.98;
  }
  if(!h)return;
  h.days++;if(good)h.good++;
  if(S.day!==e.through)return;
  const gain=h.good===e.through-e.from+1?1:h.good<h.days/2?-1:0;
  for(const [x,q] of rows)if(q.surge>0&&x.start<e.from){
    const id=ocnKey(x.a);
    n.trust[id]=clamp((n.trust[id]||0)+gain,0,3);
  }
}
