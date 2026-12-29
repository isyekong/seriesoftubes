// A customer buys a private circuit, not another copy of the public demand
// attributed to its ASN. The province, router, fiber and cloud pools are shared.
const OCN_TRADE_KIND={cer:'ai',cgb:'live',cnt:'finance',dhm:'update',mdv:'game',mds:'backup',
  wjy:'office',pa7:'game',nyl:'video',lcy:'cache',snk:'office',lly:'backup'};
const OCN_TRADE_SIZES=[10,40,100,200,400],OCN_TRADE_PRICE=[90,100,110];
const ocnTradeId=x=>'cnx'+x.net+'-'+ocnKey(x.a);
const ocnTradeKind=x=>OCN_TRADE_KIND[x.net]||'backup';
const ocnTradeCoverage=(a,id)=>NET[id].pops.some(c=>OCN_AT.has(c)&&ocnKey(c)===ocnKey(a));
function ocnTradeBuyer(a,id){
  if(!OCN_AT.has(a)||cnPark(CITY[a])||!isNet(id)||NET[id].fed)return false;
  // The international ASN takes delivery abroad for its Shanghai partner.
  // It never receives an invented domestic POP or a domestic cache.
  if(id==='mdv')return NET.mds.pops.includes(a);
  if(id==='cgb')return NETS.some(n=>n.cn&&n.up?.includes('cgb')&&ocnTradeCoverage(a,n.id));
  return (own(OCN_TRADE_KIND,id)||id.startsWith('idc')&&NET[id].cn)&&ocnTradeCoverage(a,id);
}
function ocnTradeEndpoint(a,b,net){
  if(!ocnTradeBuyer(a,net)||!isCity(b)||a===b||!bizCity(b))return false;
  if(cnCity(b))return net!=='mdv'&&OCN_AT.has(b);
  return (net==='mdv'||NET[net].cnIntl===true)&&NET[net].pops.includes(b);
}
function ocnTradeClean(raw,s){
  const day=s.day,deals=[],history=[];
  for(const x of omArray(raw?.deals,32)){
    if(!x||!ocnTradeEndpoint(x.a,x.b,x.net)||!OCN_TRADE_SIZES.includes(x.g)||
      !Number.isSafeInteger(x.start)||x.start<0||x.start>day||x.start+OCN_TERM<=day||
      !Number.isSafeInteger(x.rate)||x.rate<1||x.rate>5000||!Number.isSafeInteger(x.street)||x.street<1||x.street>5000||
      !OCN_TRADE_PRICE.includes(x.mark)||x.rate!==Math.round(x.street*x.mark/100)||
      deals.some(z=>ocnTradeId(z)===ocnTradeId(x)))continue;
    const days=int(x.days,0,day-x.start,0);
    deals.push({net:x.net,a:x.a,b:x.b,g:x.g,rate:x.rate,street:x.street,mark:x.mark,start:x.start,
      days,quality:omNum(x.quality,days),profit:clamp(num(x.profit),-1e10,1e10)});
  }
  for(const x of omArray(raw?.history,8))if(x&&ocnTradeEndpoint(x.a,x.b,x.net)&&Number.isInteger(x.end)&&x.end<=day&&x.end>=0)
    history.push({net:x.net,a:x.a,b:x.b,end:x.end,quality:omNum(x.quality,1),profit:clamp(num(x.profit),-1e10,1e10)});
  return {deals,history,last:int(raw?.last,0,day,day)};
}
// Setup is paid on signing. Day tick increments the date before the daily
// ledger, so the 90th service day still owns capacity until that posting.
const ocnTradeOpen=x=>x.start+OCN_TERM>=S.day;
function ocnTradeHeld(c){
  if(!opsOn()||!OCN_AT.has(c))return 0;
  let sum=0;
  for(const x of S.hub.cnTrade?.deals||[])if(ocnTradeOpen(x)&&ocnKey(x.a)===ocnKey(c))sum+=x.g;
  return sum;
}
function ocnTradeSlots(c){
  if(!opsOn()||!hyper())return 0;
  let total=0;
  for(const x of S.hub.cnTrade?.deals||[])if(x.b===c&&ocnTradeOpen(x))total+=ocnSlotN(x);
  return total;
}
// Domestic routing itself is done by the residency-constrained shortest path.
// For an international handoff, pin an all-mainland lead-in followed by one
// legal private span to the named foreign POP. Never use an IP fallback.
function ocnTradeWay(a,b){
  if(!cnOk()||!popUp(a)||!popUp(b))return null;
  if(cnCity(b))return ocnReach(a).has(b)?[]:null;
  if(hyper()||!bizCity(b))return null;
  const adj=new Map(),todo=[a],prev=new Map([[a,null]]);
  const add=(x,y)=>{if(!adj.has(x))adj.set(x,[]);adj.get(x).push(y);};
  for(const l of S.links){
    if(l.noL2||linkDown(l)||!popUp(l.a)||!popUp(l.b)||!capOf(l))continue;
    if(cnCity(l.a)&&cnCity(l.b)){add(l.a,l.b);add(l.b,l.a);continue;}
    const c=l.a===b?l.b:l.b===b?l.a:'';
    if(!OCN_AT.has(c)||!cnGateOk(c,b)||(!l.l2Only&&!isCnIgw(c)))continue;
    add(c,b);
  }
  for(const c of todo)for(const next of adj.get(c)||[]){
    if(prev.has(next))continue;
    prev.set(next,c);
    if(next===b){
      const route=[b];for(let k=c;k;k=prev.get(k))route.unshift(k);
      return route;
    }
    todo.push(next);
  }
  return null;
}
function ocnTradeReady(x){
  return cnOk()&&popUp(x.a)&&popUp(x.b)&&(!hyper()||cnCity(x.b)&&ocnCloudReady(x));
}
function ocnTradeFlows(){
  const flows=[];
  if(!opsOn()||!cnOk())return flows;
  for(const x of S.hub.cnTrade?.deals||[]){
    if(!ocnTradeOpen(x)||!ocnTradeReady(x))continue;
    const pin=cnCity(x.b)?undefined:ocnTradeWay(x.a,x.b);
    if(pin===null)continue;
    flows.push({id:ocnTradeId(x),a:x.a,b:x.b,pin,bw:x.g,kind:ocnTradeKind(x),
      name:netName(x.net),fast:charter()==='boutique'||x.net==='cnt'});
  }
  return flows;
}
function ocnTradeTerms(x){
  const km=kmBetween(x.a,x.b),gross=x.rate*x.g;
  const ms=charter()==='boutique'||x.net==='cnt'?Math.round((3+.008*km)*10)/10:0;
  const cost=Math.round(x.g*(24+Math.min(180,km*.02)+(hyper()?79*ocnSiteIndex(x.b):0)));
  return {ms,gross,cost,setup:Math.ceil(gross*.22+cost*.4),share:hyper()?HS_CN.share:0};
}
function ocnTradeResult(x,r){
  const id=ocnTradeId(x),terms=ocnTradeTerms(x),ms=r.l2lat?.[id];
  let quality=ocnTradeReady(x)?opsDelivered(r,id):0;
  if(quality&&terms.ms)quality*=Number.isFinite(ms)?Math.min(1,terms.ms/Math.max(.1,ms)):0;
  if(quality&&(hyper()||charter()==='global'))quality*=ocnPathQoE(x.a,r,x.g);
  if(quality&&x.net==='cgb'){
    const port=ocnPathAccess(x.a,r).get('cgb');
    quality*=port?Math.min(1,Math.max(0,port.cap-port.load)/x.g):0;
  }
  if(quality&&hyper())quality*=Math.min(1,hsSlots(x.b)/Math.max(1,hsSlotsUsed(x.b)));
  const bonus=broker()?Math.min(quality,r.hubMedium?.[id]?.owned||0)*.3:0;
  const credit=S.hub.strict?Math.ceil(Math.max(0,.97-quality)*terms.gross*.45):0;
  return {quality,ms,credit,income:Math.round(terms.gross*(quality+bonus)*(1-terms.share)),cost:terms.cost+credit};
}
function ocnTradeFinance(r){
  let income=0,cost=0;
  for(const x of S.hub.cnTrade?.deals||[])if(ocnTradeOpen(x)){
    const row=ocnTradeResult(x,r);income+=row.income;cost+=row.cost;
  }
  return {income,cost};
}
function ocnTradeDay(r){
  const n=S.hub.cnTrade;
  if(!n||n.last>=S.day)return;
  n.last=S.day;
  const keep=[];
  for(const x of n.deals){
    if(ocnTradeOpen(x)){
      const row=ocnTradeResult(x,r);
      x.days++;x.quality+=row.quality;x.profit+=(row.income-row.cost)/monLen(S.day);
      if(x.start+OCN_TERM>S.day){keep.push(x);continue;}
    }
    const quality=x.quality/Math.max(1,x.days);
    txDeliverySettle(x.net,quality,x.rate,x.street);
    n.history.unshift({net:x.net,a:x.a,b:x.b,end:S.day,quality,profit:x.profit});
    n.history.length=Math.min(8,n.history.length);
  }
  n.deals=keep;
}
