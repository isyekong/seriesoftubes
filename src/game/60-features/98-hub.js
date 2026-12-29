// The operations desk is opt-in, per network. Scenarios, puzzles and ranked records
// keep their original economy. Simulations, the routing worker and UI read the same gate.
const opsT=(zh,en)=>LANG==='zh'?zh:en;
const hubEligible=s=>!!s&&(s.mode==='normal'||s.mode==='sandbox')&&!s.scn&&!s.fed?.ranked;
const opsOn=()=>!!S?.hub&&hubEligible(S);
const opsDelivered=(r,id)=>r?.hubBw?.[id]>0?clamp((r.l2[id]||0)/r.hubBw[id],0,1):0;
const hubLabel=()=>opsT('运营中心','Operations');
function hubClean(raw,s){
  return {v:1,start:int(raw.start,0,s.day,s.day),last:int(raw.last,0,s.day,s.day),strict:raw.strict===true,
    tide:opsTideClean(raw.tide,s),
    market:opsMarketClean(raw.market,s),
    cn:opsChinaClean(raw.cn,s),
    marine:hubCableClean(raw.marine,s),
    group:hubGroupClean(raw.group,s)};
}
function opsStart(strict=false){
  if(!hubEligible(S)||S.lost||S.hub||chFrozen())return false;
  S.hub=hubClean({strict},S);
  return true;
}
// Wholesale commitments share the circuit allocator, including the ordered customer
// queue, router capacity, outages and the optical/IP split. Never append to S.biz:
// doing so would sign duplicate contracts and earn normal circuit revenue as well.
function hubCircuits(r){
  const list=S.biz.slice();r.hubBw={};r.hubFlows=[];r.hubMedium={};
  function add(flows,domestic=false){
    for(const f of flows){
      if(!f||!isCity(f.a)||!isCity(f.b)||f.a===f.b||!Number.isFinite(f.bw)||f.bw<=0||own(r.hubBw,f.id))continue;
      const scale=opsTideScale(f.a,f.kind||'office');
      const bw=f.bw*scale;
      if(!(bw>0)||!Number.isFinite(bw))continue;
      r.hubBw[f.id]=bw;
      const local=domestic||(cnCity(f.a)&&cnCity(f.b))||hyper();
      if(domestic&&(!cnCity(f.a)||!cnCity(f.b))||hyper()&&cnCity(f.a)!==cnCity(f.b))continue;
      list.push({type:'l2vpn',id:f.id,name:f.name,bw,city:f.a,city2:f.b,hubLocal:local,hubJob:f.kind,route:f.fast?'fast':'normal'});
    }
  }
  add(opsChinaFlows(),true);
  add(hubGroupFlows());
  add(opsMarketFlows());
  return list;
}
function hubMoney(r,V,C){
  const ledgers=r.hubMoney={};
  function book(key,account){
    const income=Math.max(0,num(account.income)),cost=Math.max(0,num(account.cost));
    ledgers[key]={income,cost};V.hub+=income;C.hub+=cost;
  }
  V.hub=C.hub=0;
  book('market',opsMarketFinance(r));
  book('china',opsChinaFinance(r));
  book('plant',hubCableFinance(r));
  book('group',hubGroupFinance(r));
}
function hubDay(r){
  if(!opsOn()||S.hub.last>=S.day)return;
  S.hub.last=S.day;
  opsTideDay(r);
  opsMarketDay(r);
  opsChinaDay(r);
  hubCableDay(r);
  hubGroupDay(r);
}
