/* A forward contract buys a wavelength on a specific submarine build. It is a
   managed optical product: the carrier's traffic is removed at mwG(), never
   routed through the IP network or paid a second time as an L2 customer. */
const HM_PLANS={
  iru:{name:N_('ops.ocean.iru'),days:30,rate:.93},
  prepaid:{name:N_('ops.terms.advance'),days:30,rate:1},
  fixed:{name:N_('ops.terms.fixed'),days:14,rate:1.05},
  buffer:{name:N_('ops.terms.buffer'),days:90,rate:.88}
};
const HM_G=[100,400,800,1600],HM_TERM=36;
const hmEnd=(d,plan)=>{const {y,m,d:dd}=cal(d),end=y+(plan==='iru'?10:3);return dayOf(end,m,Math.min(dd,monDays(end,m)));};
const hmLine=l=>layOwn(l)&&!l.seat;
const hmAllowed=l=>hmLine(l)&&!l.fwv&&(!hyper()||cnCity(l.a)===cnCity(l.b))&&(!(cnCity(l.a)||cnCity(l.b))||cnOk());
const hmActive=()=>S.hub.marine.active;
const hmFind=id=>hmActive().find(x=>x.id===id);
const hmById=x=>S.links.find(l=>l.id===x.id&&hmLine(l)&&edgeKey(l)===x.k);
// The first 365 invoice days retire the face value. The financing fee is
// withheld at signing. Neither the ETA nor a ship purchase can move this clock.
const hmFace=x=>x.plan==='iru'?x.rate*x.g*60:x.plan==='prepaid'?x.rate*x.g*6:0;
const hmCash=x=>x.plan==='iru'?hmFace(x):Math.round(hmFace(x)*.92);
const hmOwed=(x,d)=>x.plan==='iru'?Math.round(hmFace(x)*clamp(1-x.good/Math.max(1,x.end-x.due),0,1)):Math.round(hmFace(x)*clamp((x.due+364-d)/365,0,1));
const hmExit=(x,d)=>hmOwed(x,d)+(x.plan==='iru'?0:x.g*x.rate);
function hubCableClean(raw,s){
  const d=s?.day||0,o={active:[],closed:[],day:Math.trunc(omNum(raw?.day,d,-1))};
  for(const x of omArray(raw?.active,24)){
    if(!x||typeof x.id!=='string'||!x.id||x.id.length>96||!omRouteOk(x.k)||typeof x.plan!=='string'||!own(HM_PLANS,x.plan)||
      !HM_G.includes(x.g)||!Number.isInteger(x.rate)||x.rate<1||x.rate>1e5||!Number.isSafeInteger(x.due)||x.due<0||
      x.due>d+1e5||hmEnd(x.due,x.plan)<=d||o.active.some(y=>y.id===x.id))continue;
    const amount=n=>Number.isFinite(n)?clamp(n,-1e12,1e12):0;
    o.active.push({id:x.id,k:x.k,plan:x.plan,g:x.g,rate:x.rate,due:x.due,end:hmEnd(x.due,x.plan),since:omNum(x.since,d),
      received:amount(x.received),good:omNum(x.good,x.plan==='iru'?Math.min(omNum(x.days,3660),Math.max(0,d-x.due+1)):1100),days:omNum(x.days,x.plan==='iru'?3660:1100)});
  }
  for(const x of omArray(raw?.closed,6))if(x&&omRouteOk(x.k)&&['expiry','cancel','removed'].includes(x.reason))
    o.closed.push({k:x.k,d:omNum(x.d,d),reason:x.reason,fee:omNum(x.fee,1e12),net:Number.isFinite(x.net)?clamp(x.net,-1e12,1e12):0});
  return o;
}
// Hold from commissioning, even before the contracted handoff: player IP,
// managed-wave listings and other carriers all see the same residual capacity.
function hubCableReserved(l){
  if(!hmLine(l))return 0;
  const x=S?.hub?.marine?.active?.length&&hmFind(l.id);
  return oceanHeld(l)+(x&&x.end>S.day&&x.k===edgeKey(l)?x.g:0);
}
function hmQuote(l,plan,g){
  if(!l||!hmAllowed(l)||l.ready<=S.day||!Number.isInteger(l.ready)||!own(HM_PLANS,plan)||!HM_G.includes(g)||hmFind(l.id))return null;
  const k=edgeKey(l),due=l.ready+HM_PLANS[plan].days,future={...l,ready:0};
  // An upgrade scheduled beyond hand-off cannot back today's quote.
  for(const p of ['subterminal','subengineering'])if(Number.isFinite(l[p])&&l[p]<=due)future[p]=0;
  const lit=Math.max(0,Math.min(dfLit(future),cmTpG(future))-mwG(l)+oceanHeld(l)-oceanHeld(future));
  const carrier=plan==='iru'?cmTpG(future):cmOptG(future);
  const routes=omRoutes(),v=routes.get(k)||{a:l.a,b:l.b,sub:true,km:l.km,k,base:0,use:0,cut:0};
  const spot=omQuote(v);
  const presold=hmActive().filter(x=>x.k===k).reduce((n,x)=>n+x.g,0);
  const demand=Math.max(0,Math.floor(spot.pool*.6)-presold);
  const project=oceanFor(l);
  const floor=project?.strategic&&oceanPledged(project,l)?spot.ref*.85:0;
  const rate=Math.max(1,Math.round(Math.max(floor||0,spot.spot)*HM_PLANS[plan].rate));
  const max=Math.min(lit,carrier,demand),x={id:l.id,k,plan,g,rate,due,end:hmEnd(due,plan),since:S.day,good:0,days:0,received:0};
  return {x,spot,demand,lit,carrier,max,ok:g<=max&&hmActive().length<24,
    stamp:JSON.stringify([x.id,x.k,plan,g,rate,due,S.day])};
}
function hmStatement(x){
  const d=S.day;
  if(d<x.due||d>=x.end)return {income:0,cost:0,delivered:0};
  const l=hmById(x),full=x.g*x.rate;
  if(!l)return {income:0,cost:0,delivered:0};
  const available=hmAllowed(l)&&!linkDown(l)&&popUp(l.a)&&popUp(l.b)&&(x.plan==='iru'?cmTpG(l):cmOptG(l))>=x.g;
  const service=available&&Math.min(dfLit(l),cmTpG(l))>=mwG(l);
  if(x.plan==='iru')return {income:0,cost:service?0:full*(S.hub.strict?.75:.25),delivered:service?x.g:0};
  const repay=(hmOwed(x,d-1)-hmOwed(x,d))*monLen(d);
  return {income:service?full:0,cost:repay+(!service&&S.hub.strict?full*.5:0),delivered:service?x.g:0};
}
function hubCableFinance(){
  let income=0,cost=0,delivered=0;
  for(const x of hmActive()){const z=hmStatement(x);income+=z.income;cost+=z.cost;delivered+=z.delivered;}
  return {income,cost,delivered};
}
function hmFinish(x,reason){
  const o=S.hub.marine,i=o.active.indexOf(x);
  if(i<0)return;
  // A missing line was not billed today. Return the entire unpaid balance as
  // of yesterday. Voluntary exit follows today's already-completed day tick.
  const fee=reason==='expiry'&&x.plan!=='iru'?0:hmExit(x,S.day-(reason==='removed'?1:0));
  o.active.splice(i,1);S.cash-=fee;
  o.closed.unshift({k:x.k,d:S.day,reason,fee,net:Math.round(x.received-fee)});o.closed.length=Math.min(o.closed.length,6);
}
function hubCableDay(){
  const o=S.hub.marine;
  if(o.day===S.day)return;
  o.day=S.day;
  for(const x of o.active.slice()){
    if(S.day>=x.end){hmFinish(x,'expiry');continue;}
    if(!hmById(x)){hmFinish(x,'removed');continue;}
    if(S.day<x.due)continue;
    const y=hmStatement(x);
    x.received+=(y.income-y.cost)/monLen(S.day);x.days++;
    if(y.delivered===x.g)x.good++;
  }
}
