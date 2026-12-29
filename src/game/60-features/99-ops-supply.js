// Protected wholesale is stricter than a customer's "different trench" clause.
// A marine span loses both landing stations with a shore failure. Joined land
// fiber inherits all its dig risks. Parallel wavelengths do not split a risk.
const omRisks=l=>l.sub||l.cable?[...linkUnits(l),'cls:'+l.a,'cls:'+l.b]:linkUnits(l);
const omProtectable=l=>['df','wave','spec'].includes(l.kind)&&omPermitted(l)&&!linkDown(l)&&popUp(l.a)&&popUp(l.b)&&
  (!hyper()||cnCity(l.a)===cnCity(l.b))&&(!(cnCity(l.a)||cnCity(l.b))||cnOk())&&omBase(l)>0;
const omGuardBook=x=>x.side!=='buy'&&(x.diverse||x.t==='diverse')&&omLive(x);
function omGuardClean(x){
  const valid=k=>typeof k==='string'&&k.length>0&&k.length<90;
  if(!valid(x?.main)||!Array.isArray(x.hops)||!x.hops.length||x.hops.length>40||!x.hops.every(valid))return null;
  return {main:x.main,hops:x.hops.slice()};
}
function omGuardGraph(r,exclude,quote=false){
  const adj=new Map(),reserved=new Map(),all=new Map();
  const add=(a,l)=>{if(!adj.has(a))adj.set(a,[]);adj.get(a).push(l);};
  // A reserved backup cannot back another sale on the same failure.
  for(const x of omBook())if(x!==exclude&&omGuardBook(x)&&x.guard){
    for(const id of x.guard.hops)reserved.set(id,(reserved.get(id)||0)+omCommit(x));
  }
  // A new quote must see accepted projects even during the construction
  // period. The delivery pass itself measures its own protection from the
  // remaining capacity, so must not deduct the same entitlement here.
  if(quote)for(const x of omMajorHeld().concat(omMajorClients())){
    const n=omCommit(x),used=omAllocation(r,x).used;
    for(const [i,path] of (x.paths||[]).entries()){
      if(i&&!x.diverse)continue;
      const held=i?n:Math.max(0,n-used);
      for(const id of path)reserved.set(id,(reserved.get(id)||0)+held);
    }
  }
  const hold=1-S.hub.market.reserve/100;
  for(const l of S.links){
    if(!omProtectable(l))continue;
    const room=Math.min(omBase(l)*hold-(r.load[l.id]||0)-(reserved.get(l.id)||0),
      ...[l.a,l.b].map(c=>(r.nodeCap[c]||0)*hold-(r.nodeLoad[c]||0)));
    if(room<=0)continue;
    const e={l,room,risks:omRisks(l)};
    all.set(l.id,e);add(l.a,e);add(l.b,e);
  }
  return {adj,all};
}
// Pick a primary direct span and a widest independent backup. The quote
// carries the actual ordered link IDs so an irreplaceable leg can't silently
// become a different circuit on reload or automatically offer protection again.
function omProtect(v,r=R,exclude){
  const {adj}=omGuardGraph(r,exclude,true);
  let best=0,guard=null;
  for(const e of adj.get(v.a)||[]){
    if(!samePair(e.l,v.a,v.b)||e.room<=best)continue;
    const risks=new Set(e.risks),width=new Map([[v.a,e.room]]),prev=new Map(),q=[v.a];
    for(let i=0;i<q.length;i++){
      const c=q[i];
      if(c===v.b||c!==v.a&&isNoTransit(c))continue;
      for(const edge of adj.get(c)||[]){
        if(edge.risks.some(k=>risks.has(k)))continue;
        const l=edge.l,to=l.a===c?l.b:l.a,n=Math.min(edge.room,width.get(c));
        if(n<=best||n<=(width.get(to)||0))continue;
        width.set(to,n);prev.set(to,{c,id:l.id});q.push(to);
      }
    }
    const g=width.get(v.b)||0;if(g<=best)continue;
    const hops=[];
    for(let c=v.b;c!==v.a;c=prev.get(c).c)hops.push(prev.get(c).id);
    if(hops.length>40)continue;
    guard={main:e.l.id,hops:hops.reverse()};best=g;
  }
  return {guard,room:best};
}
function omGuardShare(x,r,links){
  if(!x.guard)return 0;
  const main=links.get(x.guard.main),[a,b]=x.k.split('|');
  if(!main||!omProtectable(main)||!samePair(main,a,b))return 0;
  const risks=new Set(omRisks(main)),amount=omCommit(x);
  let last=a,g=omBase(main);
  for(const id of x.guard.hops){
    const l=links.get(id);
    if(!l||!omProtectable(l)||omRisks(l).some(k=>risks.has(k))||last!==l.a&&last!==l.b)return 0;
    last=last===l.a?l.b:l.a;
    g=Math.min(g,omBase(l)-(r.load[id]||0));
  }
  return last===b?clamp(g/amount,0,1):0;
}
const omFactor=t=>['video','short_video','game','live'].includes(t)?1.12:1;
const omCommit=x=>x.g*omFactor(omKind(x));
const omFlexible=x=>x.t==='flex'||x.t==='offpeak';
const omLong=t=>t==='iru'||t==='long';
const omTerm=(t,d=S.day)=>{
  if(t!=='iru')return OM_PRODUCTS[t].days;
  const c=cal(d+1);
  return dayOf(c.y+3,c.m,Math.min(c.d,monDays(c.y+3,c.m)))-d-1;
};
const omMultiplier=p=>OM_PRODUCTS[p.t].factor*(p.lowLat?1.25:1)*(p.diverse?1.35:1);
const omCostRate=(q,v)=>q.unit+(v.lineRate||0);
const omIruCredit=x=>36*x.g*x.rate;
const omIruEarned=x=>clamp(x.quality/Math.max(1,x.until-x.start-1),0,1);
const omIruReturn=x=>Math.round(omIruCredit(x)*(1-omIruEarned(x)));
// IRUs collect once. An unrepaired breach for 30 days terminates the
// obligation. A normal expiry also returns any undelivered service.
function omEndTerm(m,x,d){
  if(x.t==='iru'&&x.side==='sell'){
    const refund=omIruReturn(x);S.cash-=refund;
    m.period.cost+=refund;
    m.closed.unshift({k:x.k,d,refund,failed:x.until>d});m.closed.length=Math.min(m.closed.length,10);
  }
  if(x.side==='sell'&&!x.standby){
    m.last[x.k]={d,t:x.t,rate:x.rate,loss:Math.max(0,-(x.profit||0)/Math.max(1,x.g)*30/Math.max(1,x.days))};
  }
}
function omTradeClean(o,m,d){
  o.closed=[];
  for(const x of omArray(m.closed,10))if(x&&omRouteOk(x.k)&&Number.isInteger(x.d)&&x.d>=0&&x.d<=d)
    o.closed.push({k:x.k,d:x.d,refund:omNum(x.refund,1e13),failed:x.failed===true});
  o.last={};
  for(const [k,z] of Object.entries(txObj(m.last)).slice(-128))if(omRouteOk(k)&&z&&typeof z.t==='string'&&own(OM_PRODUCTS,z.t)&&Number.isInteger(z.d)&&z.d<=d&&z.d>d-90)
    o.last[k]={d:z.d,t:z.t,rate:omNum(z.rate,1e5),loss:omNum(z.loss,1e8)};
}
function omPlace(v,q){
  if(!opsOn()||!hubUnlocked('market')||chFrozen()||q.reason||omBook().length>=56||omTrade(q.k,q.side))return false;
  if(q.k!==v.k||!Number.isFinite(q.g)||q.g<=0||!Number.isInteger(q.rate)||q.rate<1||q.rate>1e5||!own(OM_PRODUCTS,q.t))return false;
  const x={side:q.side,id:(q.buy?'mktB':'mktS')+v.k,k:v.k,t:q.t,until:S.day+q.term+1,g:q.g,rate:q.rate,unit:q.unit,
    pool:q.pool,lat:q.lat,days:0,quality:0,hist:[],flex:1,...(q.buy?{link:v.wave.id}:{}),
    start:S.day,lowLat:q.lowLat,diverse:q.diverse,guard:q.guard,lineRate:v.lineRate||0,profit:0};
  if(x.t==='iru'){x.sick=0;S.cash+=omIruCredit(x);}
  omBook().push(x);
  return true;
}
