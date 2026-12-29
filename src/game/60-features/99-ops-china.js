/* Province-wide private backhaul tenders. The last mile belongs to the buyer, so these are
   private circuits only. Don't add a second set of home users or credit transit sold on top.
   One order per buying group. Successful delivery opens larger orders at the next renewal. */
const OCN_TERM=90,OCN_SIZES=[40,200,800,1600];
const ocnKey=a=>OCN_AT.get(a).id;
const ocnId=a=>'cn'+ocnKey(a);
const ocnSlotN=x=>(x.g<=200?1:x.g<=800?2:4)*(x.job==='train'?2:1);
const ocnScore=x=>x.days?x.score/x.days:0;
function opsChinaClean(raw,s){
  const n={track:null,deals:[],trust:{},history:[],run:0,best:0,gala:0,west:0},d=s.day;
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
    n.deals.push({a:x.a,b:x.b,g:x.g,start:x.start,west:x.west===true,job:ocnJobChoice(x.a,x.b,x.west===true,x.job),renew:x.renew===true,
      days,score:Number.isFinite(x.score)?clamp(x.score,0,days):0});
  }
  if(Array.isArray(raw.history))for(const h of raw.history.slice(0,6)){
    if(!h||!OCN_AT.has(h.a)||!OCN_AT.has(h.b)||!Number.isFinite(h.q))continue;
    n.history.push({a:h.a,b:h.b,q:clamp(h.q,0,1),end:count(h.end,d),renew:h.renew===true});
  }
  n.run=count(raw.run,d);n.best=Math.max(count(raw.best,d),n.run);
  n.gala=count(raw.gala,7);n.west=count(raw.west,1e6);
  return n;
}
function opsChinaSlots(c){
  if(!opsOn()||!S.hub.cn?.deals||!CITY[c]?.cn)return 0;
  let slots=0;for(const x of S.hub.cn.deals)if(x.b===c)slots+=ocnSlotN(x);
  return slots;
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
  if(x.west)return kind==='backup'||broker()?'backup':'ai';
  if(charter()==='boutique')return kind==='game'?'game':'finance';
  return kind;
}
const ocnJobName=x=>x.job==='train'?opsT('AI 训练','AI training'):
  x.job==='infer'?opsT('实时推理','Live inference'):ocnKind(ocnKindOf(x));
const ocnRouteLabel=x=>cityName(x.a)+' → '+cityName(x.b);
function ocnTerms(x){
  const p=OCN_AT.get(x.a),role=charter(),km=kmBetween(x.a,x.b),trust=S.hub.cn.trust[p.id]||0;
  const cycle=Math.floor(monthIdx(x.start)/3),demand=(90+hstr(p.id+'|cn|'+cycle)%23)/100;
  const r=role==='boutique'?250:role==='broker'?113:role==='hyper'?340:158;
  const product=x.west?1.13:x.job==='train'?1.1:x.job==='infer'?1.24:1;
  const gross=Math.round(x.g*(r+Math.min(km,4000)*.029)*demand*(1+.05*trust)*product);
  const slots=role==='hyper'?ocnSlotN(x):0;
  const cost=Math.round((gross*.17+x.g*(role==='hyper'?95:38)*ocnSiteIndex(x.b))*(1-ocnDiscount()));
  const ms=x.job==='infer'?12:role==='boutique'&&!x.west?Math.round((2.2+km*.0098)*10)/10:0;
  return {gross,cost,ms,slots,setup:Math.round(.55*gross),share:role==='hyper'?HS_CN.share:0,demand};
}
function ocnLiveGlass(x){
  return S.links.some(l=>((l.a===x.a&&l.b===x.b)||(l.a===x.b&&l.b===x.a))&&!l.noL2&&ownGlassL(l)&&
    !linkDown(l)&&dfCap(l)>=x.g);
}
const ocnOwnShare=(x,r)=>ocnLiveGlass(x)?clamp(r.hubMedium?.[ocnId(x.a)]?.owned||0,0,1):0;
function ocnCloudReady(x){
  return !!S.hs?.cc?.CN&&hsDoor(x.a)&&hsLive(x.b);
}
function ocnReady(x){
  return cnOk()&&popUp(x.a)&&popUp(x.b)&&(!hyper()||ocnCloudReady(x));
}
function opsChinaFlows(){
  if(!cnOk())return [];
  return S.hub.cn.deals.filter(ocnReady).map(x=>({
    id:ocnId(x.a),a:x.a,b:x.b,bw:x.g,kind:ocnKindOf(x),fast:charter()==='boutique'||x.job==='infer',
    name:ocnRegionName(OCN_AT.get(x.a))+' · '+ocnJobName(x)
  }));
}
function ocnSettle(x,r){
  const id=ocnId(x.a),t=ocnTerms(x),ms=r.l2lat?.[id],del=opsDelivered(r,id);
  // Internet-facing contracts care about access quality too. A leased path still earns the
  // broker's base tariff. Own lit fibre earns the premium only while available end to end.
  const role=charter(),access=role==='global'||role==='hyper';
  let quality=ocnReady(x)?del:0,bonus=1;
  if(quality&&t.ms&&(!Number.isFinite(ms)||ms>t.ms))quality*=Number.isFinite(ms)?Math.max(.25,t.ms/ms*.85):0;
  if(quality&&access){
    const lines=ocnLines(ocnAccess(x.a,r),x.g);
    bonus=1+.08*Math.max(0,lines-1);
    quality*=Math.min(1,sfOf(r,x.a)/.95);
    if(hyper()&&hsSlotsUsed(x.b)>hsSlots(x.b))quality*=hsSlots(x.b)/hsSlotsUsed(x.b);
  }
  // The direct glass premium is earned only by the portion carried on the owned span.
  // A parallel leased wave or a detour must never earn the full premium for the corridor.
  if(quality&&broker())bonus+=.3*Math.min(1,ocnOwnShare(x,r)/del);
  const credit=S.hub.strict?Math.round(t.gross*.4*Math.max(0,.98-quality)):0;
  const income=Math.round(t.gross*bonus*quality*(1-t.share));
  return {income,cost:t.cost+credit,quality,credit,del,ms};
}
function opsChinaFinance(r){
  let income=0,cost=0;
  for(const x of S.hub.cn.deals){const row=ocnSettle(x,r);income+=row.income;cost+=row.cost;}
  return {income,cost};
}
function opsChinaDay(r){
  const n=S.hub.cn,renew=[],keep=[],rows=new Map();let good=n.deals.length>0,west=0;
  for(const x of n.deals){
    const q=ocnSettle(x,r),ok=q.quality>=.98;
    rows.set(x,q);good=good&&ok;
    if(x.west&&ok)west+=Math.floor(r.l2[ocnId(x.a)]||0);
    x.days++;x.score+=q.quality;
    if(S.day<x.start+OCN_TERM){keep.push(x);continue;}
    const id=ocnKey(x.a),score=ocnScore(x),pass=score>=.97;
    n.trust[id]=clamp((n.trust[id]||0)+(pass?1:-1),0,3);
    // The automatic policy only renews delivered, currently solvent projects. No new setup
    // payment is taken, capacity and the cloud slots simply carry over into the next term.
    const next={...x,start:S.day,score:0,days:0},t=ocnTerms(next);
    const again=x.renew&&pass&&ok&&t.gross*(1-t.share)>t.cost&&ocnReady(x);
    if(again)renew.push(next);
    n.history.unshift({a:x.a,b:x.b,q:score,end:S.day,renew:again});n.history.length=Math.min(6,n.history.length);
  }
  ocnTrackDay(r,rows);
  n.deals=keep.concat(renew);n.west=Math.max(n.west,west);
  n.run=good?n.run+1:0;n.best=Math.max(n.best,n.run);
  if(good&&ocnEvent(S.day)?.key==='gala')n.gala=Math.min(7,n.gala+1);
}
