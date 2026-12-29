// New delegations are opt-in. Every crew reserves from the same envelope, even
// when there is no intern. A lease reserves one month's cash without pre-billing it.
const OPS_PLANS={
  steady:{reserve:20,load:85,margin:20,shift:true,buy:true,renew:true},
  margin:{reserve:20,load:90,margin:40,sell:true,renew:true},
  growth:{reserve:10,load:90,margin:10,sell:true,renew:true},
  quality:{reserve:35,load:75,margin:20,buy:true,priority:true,renew:true},
  economy:{reserve:10,load:90,margin:30,shift:true,buy:true},
  custom:{reserve:20,load:85,margin:20}
};
const OPS_SWITCHES=['shift','priority','buy','sell','renew'];
const OPS_DIALS={load:[75,80,85,90,95],margin:[10,20,30,40,60],max:[1000,5000,25000,1e5,5e5,2e6],
  share:[1,2,3,5],budget:[1e4,5e4,25e4,1e6,5e6,25e6,100e6,500e6],reserve:[10,20,35],floor:OPS_FLOORS};
const OPS_CAUSES=['ok','budget','cash','offline','freeze','price','margin','full','active','room','idle','held','invalid'];
const opsPolicyNew=()=>({mode:'custom',paused:false,load:85,margin:20,max:1e5,share:5,budget:1e6,
  buy:false,sell:false,shift:false,priority:false,renew:false,mon:-1,spent:0,rent:0,rules:[],log:[]});
function opsPolicyRule(x){
  if(!x||!omRouteOk(x.k)||!['buy','sell','shift','priority'].includes(x.side))return null;
  const {side,k}=x;
  if(side==='shift'||side==='priority')return {k,side};
  if(typeof x.t!=='string'||!own(OM_PRODUCTS,x.t)||!(omNum(x.g)&&omNum(x.rate)))return null;
  return {k,side,t:x.t,g:omNum(x.g,1e5),rate:omNum(x.rate,1e5),
    lowLat:x.lowLat===true,diverse:x.diverse===true};
}
function opsPolicyClean(s,raw){
  const p=opsPolicyNew(),a=txObj(raw);
  if(!s.hub)return p;
  if(typeof a.mode==='string'&&own(OPS_PLANS,a.mode))p.mode=a.mode;
  for(const k of OPS_SWITCHES.concat('paused'))p[k]=a[k]===true;
  for(const k of ['load','margin','max','share','budget'])if(OPS_DIALS[k].includes(a[k]))p[k]=a[k];
  p.mon=int(a.mon,-1,monthIdx(s.day),-1);
  p.spent=omNum(a.spent,1e12);p.rent=omNum(a.rent,p.spent);
  for(const x of omArray(a.rules??s.hub.market?.rules,20)){
    const q=opsPolicyRule(x);
    if(q&&!p.rules.some(y=>y.k===q.k&&y.side===q.side))p.rules.push(q);
  }
  for(const e of omArray(a.log,40)){
    if(!e||!OPS_CAUSES.includes(e.why)||!OPS_SWITCHES.concat('plant').includes(e.side)||e.k&&!omRouteOk(e.k))continue;
    p.log.push({d:int(e.d,0,s.day,0),side:e.side,k:e.k||'',why:e.why,g:omNum(e.g),cost:omNum(e.cost,1e12),n:int(e.n,1,1e6,1)});
  }
  return p;
}
const opsPolicy=()=>S.ops.policy;
const opsPolicyOn=p=>p.rules.length>0||OPS_SWITCHES.some(k=>p[k]);
const opsPolicyUsed=p=>p.mon===monthIdx(S.day)?p.spent:0;
function opsPolicyRoom(up=0,mo=0){
  if(!opsOn())return Infinity;
  const p=opsPolicy(),liability=p.mon===monthIdx(S.day)?p.rent:0;
  const room=Math.min(p.budget-opsPolicyUsed(p),S.cash-S.ops.floor-liability);
  return room-Math.max(0,up)-Math.max(0,mo);
}
function opsPolicySpend(up=0,mo=0){
  if(!opsOn())return;
  const p=opsPolicy(),m=monthIdx(S.day);
  if(m!==p.mon){p.mon=m;p.spent=p.rent=0;}
  p.rent+=Math.max(0,mo);p.spent+=Math.max(0,up)+Math.max(0,mo);
}
function opsPolicyLog(side,k,why,g=0,cost=0){
  const log=opsPolicy().log,d=S.day;
  const old=log.find(x=>x.side===side&&x.k===k);
  if(why!=='ok'&&old?.why===why&&old.d>=d-1){if(old.d!==d){old.d=d;old.n++;}return;}
  log.unshift({d,side,k,why,g,cost,n:1});log.length=Math.min(log.length,40);
}
function opsPolicySet(k,v){
  if(!opsOn()||chFrozen()||!hubUnlocked('market')||typeof k!=='string')return false;
  const p=opsPolicy(),m=S.hub.market;
  if(k==='mode'){
    if(typeof v!=='string'||!own(OPS_PLANS,v))return false;
    p.mode=v;
    if(v!=='custom'){
      const profile=OPS_PLANS[v];
      for(const f of OPS_SWITCHES)p[f]=!!profile[f];
      m.reserve=profile.reserve;p.load=profile.load;p.margin=profile.margin;
      // Existing manual orders and hard capacity reservations always take priority.
      if(p.priority){S.hub.tide.priority='realtime';S.hub.tide.scope='';S.hub.tide.busy=null;}
      if(v==='economy')S.hub.tide.band='night';
      else if(p.shift)S.hub.tide.band='auto';
    }
  }else if(OPS_SWITCHES.includes(k)) {p[k]=!p[k];p.mode='custom';}
  else if(k==='paused')p.paused=!p.paused;
  else if(own(OPS_DIALS,k)&&OPS_DIALS[k].includes(+v)){
    if(k==='floor')S.ops.floor=+v;
    else if(k==='reserve')m.reserve=+v;
    else p[k]=+v;
    if(['load','margin','reserve'].includes(k))p.mode='custom';
  }else return false;
  return true;
}
// Capture the player's price at delegation, never a moving market price.
function opsDelegate({k,side,t,g=100,rate,lowLat=false,diverse=false}={}){
  if(!opsOn()||chFrozen()||!hubUnlocked('market')||!omRouteOk(k))return false;
  const p=opsPolicy(),v=omRoutes().get(k);
  if(!v?.base||p.rules.length>=20||p.rules.some(x=>x.k===k&&x.side===side))return false;
  if(side==='buy'||side==='sell'){
    if(side==='buy'&&!v.wave)return false;
    t=t??(side==='buy'?'burst':'firm');
    if(typeof t!=='string'||!own(OM_PRODUCTS,t)||omLong(t)&&!hubUnlocked('long'))return false;
    if(rate==null){
      const z=omQuote(v);rate=side==='buy'?omFill(v,{t,g},side).rate:Math.round(z.spot*omMultiplier({t,lowLat,diverse}));
    }
  }
  const rule=opsPolicyRule({k,side,t,g,rate,lowLat,diverse});
  if(!rule)return false;
  p.rules.push(rule);return true;
}
function opsPolicyRenew(o,b,room){
  const p=opsPolicy(),v=o.v;
  // Withdrawal wins over a network-wide renewal instruction.
  if(!b||!hubUnlocked('clients')||!b.auto&&!p.renew)return null;
  const skip=why=>{opsPolicyLog('renew',o.k,why);return null;};
  if(p.paused||chFrozen())return skip('freeze');
  if(!v?.base)return skip('offline');
  if(omWarExit(o.k))return skip('held');
  if(o.old?.cost>o.old?.income)return skip('margin');
  const rate=Math.round(o.street*(p.mode==='growth'?.95:p.mode==='margin'?1.15:1));
  if(rate<omCostRate(o.z,v)*(1+p.margin/100))return skip('margin');
  const factor=['video','game','live'].includes(o.t)?1.12:1;
  const space=Math.floor(Math.min(b.g,(room??v.spare)/factor));
  if(!(space>0))return skip('room');
  const g=Math.min(space,Math.floor(Math.min(p.max,opsPolicyRoom())/o.z.unit));
  if(!(g>0))return skip(S.cash<=S.ops.floor?'cash':'budget');
  const cost=g*o.z.unit;
  opsPolicySpend(0,cost);opsPolicyLog('renew',o.k,'ok',g,cost);
  return {k:o.k,g,q:omQ(S.day)+2,rate,auto:!!b?.auto};
}
// Run explicit corridor rules first. At most one network-wide sale per routing,
// since the next routing incorporates that sale's reservation on both routers.
function opsPolicyOrders(routes){
  const p=opsPolicy();
  if(p.paused||!opsPolicyOn(p)||!hubUnlocked('market'))return;
  if(chFrozen()){
    for(const r of p.rules)opsPolicyLog(r.side,r.k,'freeze');
    for(const k of OPS_SWITCHES)if(p[k])opsPolicyLog(k,'','freeze');
    return;
  }
  const m=S.hub.market,seen=new Set();
  let sold=false,shifted=false,prioritized=false;
  const attempt=rule=>{
    const {k,side,t}=rule,v=routes.get(k),tag=k+'/'+side;
    if(seen.has(tag))return;
    seen.add(tag);
    const skip=why=>opsPolicyLog(side,k,why);
    if(!v?.base)return skip('offline');
    if(side!=='sell'&&v.use*100<p.load)return skip('idle');
    if(side==='shift'||side==='priority'){
      const tide=S.hub.tide;
      if(side==='shift'){
        if(shifted||tide.band==='night'||tide.band==='auto')return skip('active');
        tide.band='auto';shifted=true;
      }else{
        if(prioritized||tide.priority==='realtime'&&(!tide.scope||tide.scope===k))return skip('active');
        tide.priority='realtime';tide.scope=k;prioritized=true;
      }
      return skip('ok');
    }
    const buy=side==='buy';
    if(omTrade(k,side))return skip('active');
    if(!buy&&(sold||omWarExit(k)))return skip('held');
    if(buy&&shifted)return skip('held');
    const z=omQuote(v),rate=Math.round(z.spot*omMultiplier(rule)*(rule.mark||1));
    const q=omFill(v,{...rule,rate},side);
    // For an automatic purchase the manual all-or-nothing cash check can
    // fail. Reduce the order to the affordable part before submitting it.
    if(q.reason&&q.reason!=='cash')return skip(q.reason==='price'?q.reason:'room');
    if(buy?q.rate>rule.rate:rate<rule.rate)return skip('price');
    const old=m.last[k],loss=old?.t===t&&old.loss>0&&rate<=old.rate+old.loss;
    if(!buy&&(loss||rate<omCostRate(q,v)*(1+p.margin/100)))return skip('margin');
    const unit=buy?q.rate:q.unit;
    const budget=Math.min(opsPolicyRoom(),p.max,buy?S.cash*p.share/100:Infinity);
    if(unit>0)q.g=Math.min(q.g,Math.floor(budget/unit));
    if(!(q.g>0))return skip(S.cash<=S.ops.floor?'cash':'budget');
    q.reason='';
    if(!omPlace(v,q))return skip('full');
    const cost=q.g*unit;opsPolicySpend(0,cost);opsPolicyLog(side,k,'ok',q.g,cost);
    m.period.auto++;if(!buy)sold=true;
  };
  for(const r of p.rules)attempt(r);
  let hot,spare;
  for(const v of routes.values()){
    if(v.base&&v.use*100>=p.load&&(!hot||hot.use<v.use))hot=v;
    if(p.sell&&v.sale>=5&&(!spare||v.sale>spare.sale)&&!omTrade(v.k,'sell')&&!omWarExit(v.k))spare=v;
  }
  if(hot){
    const {k}=hot;
    if(p.shift)attempt({k,side:'shift'});
    if(p.priority)attempt({k,side:'priority'});
    if(p.buy){
      const z=omQuote(hot),rate=Math.ceil(z.ref*(p.mode==='economy'?1.25:2));
      attempt({k,side:'buy',t:'burst',rate,g:Math.ceil(Math.max(1,hot.load/(1-m.reserve/100)-hot.cap))});
    }
  }
  if(p.sell&&spare){
    const {k}=spare;
    attempt({k,side:'sell',t:p.mode==='margin'?'offpeak':'firm',g:Math.min(400,spare.sale),
      rate:omQuote(spare).unit*(1+p.margin/100),mark:p.mode==='growth'?.95:1.1});
  }
}
