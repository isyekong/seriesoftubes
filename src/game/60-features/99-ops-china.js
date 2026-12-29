/* Province-wide private backhaul tenders. The last mile belongs to the buyer, so these are
   private circuits only. Don't add a second set of home users or credit transit sold on top.
   One order per buying group. Successful delivery opens larger orders at the next renewal. */
const OCN_TERM=90,OCN_SIZES=[40,200,800,1600];
const ocnKey=a=>OCN_AT.get(a).id;
const ocnId=a=>'cn'+ocnKey(a);
const ocnSlotN=x=>(x.g<=200?1:x.g<=800?2:4)*(x.job==='train'?2:1);
const ocnScore=x=>x.days?x.score/x.days:0;
function opsChinaClean(raw,s){
  const n={track:null,deals:[],trust:{},history:[],events:[],last:s.day,run:0,best:0,gala:0,west:0},d=s.day;
  if(!raw||typeof raw!=='object')return n;
  const count=(x,max)=>Number.isSafeInteger(x)?clamp(x,0,max):0;
  const trk=raw.track,role=s.mode==='normal'?s.charter:'global';
  if(trk&&trk.role===role&&typeof role==='string'&&own(CHARTERS,role)){
    const level=count(trk.level,3);
    n.track={role,level,held:count(trk.held,[0,6,20,0][level]),finish:level===3?count(trk.finish,d):0};
  }
  for(const p of OCN_REGIONS)if(raw.trust?.[p.id])n.trust[p.id]=count(raw.trust[p.id],3);
  // The obligation survives a removed POP. ocnReady stops delivery until it is rebuilt.
  if(Array.isArray(raw.deals))for(const x of raw.deals.slice(0,31)){
    if(!x||!OCN_AT.has(x.a)||!OCN_AT.has(x.b)||x.a===x.b||cnPark(CITY[x.a])||
      !OCN_SIZES.includes(x.g)||
      !Number.isInteger(x.start)||x.start<0||x.start>d||x.start+OCN_TERM<=d||
      n.deals.some(v=>ocnKey(v.a)===ocnKey(x.a)))continue;
    if(x.west===true&&(!OCN_COMPUTE.has(x.b)||OCN_COMPUTE.has(x.a)))continue;
    const days=count(x.days,d-x.start);
    const job=ocnJobChoice(x.a,x.b,x.west===true,x.job);
    const via=x.via==='cgo'&&x.a!=='cgo'&&x.b!=='cgo'&&['cdn','backup','train'].includes(job)?'cgo':'';
    const booked=OCN_AT.has(x.booked)&&x.booked!==x.a&&(!x.west||OCN_COMPUTE.has(x.booked))?x.booked:x.b;
    n.deals.push({a:x.a,b:x.b,booked,g:x.g,start:x.start,west:x.west===true,job,via,renew:x.renew===true,
      days,score:Number.isFinite(x.score)?clamp(x.score,0,days):0});
  }
  if(Array.isArray(raw.history))for(const h of raw.history.slice(0,6)){
    if(!h||!OCN_AT.has(h.a)||!OCN_AT.has(h.b)||!Number.isFinite(h.q))continue;
    n.history.push({a:h.a,b:h.b,q:clamp(h.q,0,1),end:count(h.end,d),renew:h.renew===true});
  }
  if(Array.isArray(raw.events))for(const v of raw.events.slice(0,10)){
    if(!v||!Number.isSafeInteger(v.from)||v.from<0||v.from>d||n.events.some(e=>e.from===v.from))continue;
    const e=ocnEvent(v.from);
    if(!e||e.from!==v.from||v.key!==e.key)continue;
    const days=count(v.days,Math.min(d,e.through)-e.from+1);
    n.events.push({key:e.key,from:e.from,end:e.through,days,good:count(v.good,days),
      served:omNum(v.served,1e9),lost:omNum(v.lost,1e9),bonus:omNum(v.bonus,1e10)});
  }
  n.run=count(raw.run,d);n.best=Math.max(count(raw.best,d),n.run);
  n.gala=count(raw.gala,7);n.west=count(raw.west,1e6);
  return n;
}
function opsChinaSlots(c){
  if(!opsOn()||!S.hub.cn?.deals||!CITY[c]?.cn)return 0;
  let slots=0;for(const x of S.hub.cn.deals)if(ocnHostSite(x)===c)slots+=ocnSlotN(x);
  return slots+ocnTradeSlots(c);
}
function ocnMaxG(a){
  const p=OCN_AT.get(a),res=p.cities.reduce((n,c)=>n+(cityOn(c)?CITY[c].P:0),0);
  const tier=OCN_HUBS.has(a)?2:res>=1000?1:0;
  return OCN_SIZES[Math.min(3,tier+(S.hub.cn.trust[p.id]||0))];
}
function ocnKindOf(x){
  const kind=OCN_AT.get(x.a).kind;
  if(x.job==='train')return 'ai';
  // Interactive inference tracks working hours and cannot be shifted with batch training.
  if(x.job==='infer')return 'office';
  if(x.job==='transcode')return 'video';
  if(x.job==='cdn')return 'cache';
  if(['backup','game','finance'].includes(x.job))return x.job;
  if(x.west)return kind==='backup'||broker()?'backup':'ai';
  if(charter()==='boutique')return kind==='game'?'game':'finance';
  return kind;
}
const ocnJobName=x=>x.job==='train'?tr('ops.extra.ai_training'):
  x.job==='infer'?tr('ops.map.live_inference'):x.job==='transcode'?tr('ops.pro.transcode'):ocnKind(ocnKindOf(x));
const ocnRouteLabel=x=>[x.a,x.via,x.b].filter(Boolean).map(c=>cityName(c)).join(' → ');
function ocnTerms(x){
  const p=ocnProfile(x.a,x.start),role=charter(),km=kmBetween(x.a,x.booked||x.b),trust=S.hub.cn.trust[p.id]||0;
  const cycle=Math.floor(monthIdx(x.start)/3),match=(OCN_SPECIAL[x.a]||p.kind)===ocnKindOf(x);
  const demand=(90+hstr(p.id+'|cn|'+cycle)%23)/100*p.rate*(match?1.08:1);
  const r=role==='boutique'?250:role==='broker'?113:role==='hyper'?340:158;
  const product=(x.west?1.13:1)*(x.job==='train'?1.1:x.job==='infer'?1.24:1);
  const gross=Math.round(x.g*(r+Math.min(km,4000)*.029)*demand*(1+.05*trust)*product);
  const slots=role==='hyper'?ocnSlotN(x):0,items=ocnCost(x),cost=ocnTotal(items);
  const fast=role==='boutique'&&!x.west||['game','finance'].includes(x.job);
  const ms=x.job==='infer'?12:fast?Math.round((2.2+km*.0098)*10)/10:0;
  const jitter=ms?ocnKindOf(x)==='finance'?1:2:0;
  return {gross,cost,items,ms,jitter,slots,setup:Math.round(.55*gross),share:role==='hyper'?HS_CN.share:0,demand};
}
function ocnLiveGlass(x){
  return ocnSegments(x).every(([a,b])=>S.links.some(l=>((l.a===a&&l.b===b)||(l.a===b&&l.b===a))&&
    !l.noL2&&ownGlassL(l)&&!linkDown(l)&&dfCap(l)>=x.g));
}
const ocnOwnShare=(x,r)=>ocnLiveGlass(x)?Math.min(...ocnSegments(x).map(([a,b,id])=>clamp(r.hubMedium?.[id]?.owned||0,0,1))):0;
function ocnCloudReady(x){
  return !!S.hs?.cc?.CN&&hsDoor(x.a)&&hsLive(ocnHostSite(x));
}
function ocnReady(x){
  return cnOk()&&popUp(x.a)&&popUp(x.b)&&(!x.via||ocnViaOk(x)&&popUp(x.via))&&(!hyper()||ocnCloudReady(x));
}
function opsChinaFlows(){
  if(!cnOk())return [];
  const out=[];
  for(const x of S.hub.cn.deals)if(ocnReady(x)){
    if(x.via){
      const reachable=ocnReach(x.via);
      if(!reachable.has(x.a)||!reachable.has(x.b))continue;
    }
    const kind=x.job==='infer'?'infer':ocnKindOf(x),fast=charter()==='boutique'||['infer','game','finance'].includes(x.job);
    const name=ocnRegionName(OCN_AT.get(x.a))+' · '+ocnJobName(x);
    for(const [a,b,id] of ocnSegments(x)){
      // The second leg carries the same order, even on days when the relay's
      // local event multiplier differs from the customer's.
      const bw=a===x.a?x.g:x.g*opsTideScale(x.a,kind)/opsTideScale(a,kind);
      out.push({id,a,b,bw,kind,fast,name});
    }
  }
  return out;
}
function ocnSettle(x,r){
  const ids=ocnSegments(x).map(z=>z[2]),t=ocnTerms(x),site=ocnHostSite(x);
  const del=Math.min(...ids.map(id=>opsDelivered(r,id)));
  const carried=Math.min(...ids.map(id=>r.l2[id]||0));
  const ms=ids.reduce((n,id)=>n+r.l2lat?.[id],0),jitter=t.jitter?ocnJitter(ids,r):0;
  let quality=ocnReady(x)?del:0,bonus=1;
  if(quality&&t.ms&&(!Number.isFinite(ms)||ms>t.ms))quality*=Number.isFinite(ms)?Math.max(.25,t.ms/ms*.85):0;
  if(quality&&t.jitter&&jitter>t.jitter)quality*=Math.max(.25,t.jitter/jitter);
  if(quality&&(charter()==='global'||hyper())){
    const lines=ocnLines(ocnAccess(x.a,r),x.g);
    bonus=1+.08*Math.max(0,lines-1);
    // This is reserved private backhaul. Public queues affect the local
    // handoff once the order no longer has its contracted 10% headroom.
    quality*=lines?clamp(sfOf(r,x.a)/.95,0,1):ocnPathQoE(x.a,r,x.g);
    if(hyper()&&hsSlotsUsed(site)>hsSlots(site))quality*=hsSlots(site)/hsSlotsUsed(site);
  }
  if(quality&&broker())bonus+=.3*Math.min(1,ocnOwnShare(x,r)/del);
  const credit=S.hub.strict?Math.round(t.gross*.4*Math.max(0,.98-quality)):0;
  const base=Math.round(t.gross*bonus*quality*(1-t.share));
  const surge=Math.max(0,opsChinaDemand(x.a,ocnKindOf(x),S.day)-1);
  const extra=quality>=.98?Math.round(base*surge*.25):0;
  return {income:base+extra,cost:t.cost+credit,quality,credit,del,ms,jitter,carried,surge,extra};
}
function opsChinaFinance(r){
  let income=0,cost=0;
  for(const x of S.hub.cn.deals){const row=ocnSettle(x,r);income+=row.income;cost+=row.cost;}
  return {income,cost};
}
function opsChinaDay(r){
  const n=S.hub.cn,renew=[],keep=[],rows=new Map();let good=n.deals.length>0,west=0;
  if(n.last>=S.day)return;
  n.last=S.day;
  for(const x of n.deals){
    const q=ocnSettle(x,r),ok=q.quality>=.98;
    rows.set(x,q);good=good&&ok;
    if(x.west&&ok)west+=Math.floor(q.carried);
    x.days++;x.score+=q.quality;
    if(S.day<x.start+OCN_TERM){keep.push(x);continue;}
    const id=ocnKey(x.a),score=ocnScore(x),pass=score>=.97;
    n.trust[id]=clamp((n.trust[id]||0)+(pass?1:-1),0,3);
    // The automatic policy only renews delivered, currently solvent projects. No new setup
    // payment is taken, capacity and the cloud slots simply carry over into the next term.
    const next={...x,booked:x.b,start:S.day,score:0,days:0},t=ocnTerms(next);
    const again=x.renew&&pass&&ok&&t.gross*(1-t.share)>t.cost&&ocnReady(x)&&
      !chFrozen()&&!opsPolicy().paused&&opsPolicyRoom(0,t.cost)>=0;
    if(again){opsPolicySpend(0,t.cost);renew.push(next);}
    n.history.unshift({a:x.a,b:x.b,q:score,end:S.day,renew:again});n.history.length=Math.min(6,n.history.length);
  }
  ocnEventDay(n,rows);
  ocnTrackDay(r,rows);
  n.deals=keep.concat(renew);n.west=Math.max(n.west,west);
  n.run=good?n.run+1:0;n.best=Math.max(n.best,n.run);
  if(good&&ocnEvent(S.day)?.key==='gala')n.gala=Math.min(7,n.gala+1);
}
