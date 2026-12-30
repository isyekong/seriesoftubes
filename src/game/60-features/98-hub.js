// The operations desk is opt-in, per network. Scenarios, puzzles and ranked records
// keep their original economy. Simulations, the routing worker and UI read the same gate.
const hubEligible=s=>!!s&&(s.mode==='normal'||s.mode==='sandbox')&&!s.scn&&!s.fed?.ranked;
const opsOn=()=>!!S?.hub&&hubEligible(S);
const opsDelivered=(r,id)=>r?.hubBw?.[id]>0?clamp((r.l2[id]||0)/r.hubBw[id],0,1):0;
const hubLabel=()=>tr('ops.extra.operations');
function hubClean(raw,s){
  return {v:1,start:int(raw.start,0,s.day,s.day),last:int(raw.last,0,s.day,s.day),strict:raw.strict===true,
    until:int(raw.until,0,int(raw.start,0,s.day,s.day)+90,0),modeAt:int(raw.modeAt,0,s.day+90,0),
    posted:hubPosted(s,raw.posted),legacy:hubLegacy(s,raw.legacy),observed:hubObservationClean(s,raw.observed),forecast:hubForecastClean(s,raw.forecast),
    world:worldTrendClean(raw.world,s),empire:empireClean(raw.empire,s),
    tide:opsTideClean(raw.tide,s),
    major:omMajorClean(raw.major,s),
    market:opsMarketClean(raw.market,s),
    cn:opsChinaClean(raw.cn,s),cnPath:ocnPathClean(raw.cnPath,s),
    cnAwards:ocnAwardClean(raw.cnAwards,s),cnTrade:ocnTradeClean(raw.cnTrade,s),
    marine:hubCableClean(raw.marine,s),
    ocean:oceanClean(raw.ocean,s),industry:industryClean(raw.industry,s),tech:techClean(raw.tech,s),
    ma:maClean(raw.ma,s),group:hubGroupClean(raw.group,s)};
}
function opsStart(strict=false){
  if(!hubEligible(S)||S.lost||S.hub||chFrozen())return false;
  S.hub=hubClean({strict},S);
  if(!S.econEdition)hubActivateLegacy();
  S.econEdition=1;
  maRefresh();
  if(!S.journal){S.journal=journalNew(S.day);journalScan(R);}
  return true;
}
// Wholesale commitments share the circuit allocator, including the ordered customer
// queue, router capacity, outages and the optical/IP split. Never append to S.biz:
// doing so would sign duplicate contracts and earn normal circuit revenue as well.
function hubCircuits(r,clients){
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
      list.push({type:'l2vpn',id:f.id,name:f.name,bw,city:f.a,city2:f.b,hubLocal:local,hubJob:f.kind,pin:f.pin,strands:f.strands,route:f.fast?'fast':'normal'});
    }
  }
  add(opsChinaFlows(),true);
  add(ocnPathFlows());
  add(ocnTradeFlows());
  add(hubGroupFlows());
  add(maFlows());
  add(industryFlows());
  add(worldTrendFlows());
  add(opsMarketFlows());
  if(clients)add(omRoutedCircuits(clients));
  return list;
}
function hubMoney(r,V,C){
  const ledgers=r.hubMoney={};
  function book(key,account){
    const income=Math.max(0,num(account.income)),cost=Math.max(0,num(account.cost));
    ledgers[key]={income,cost};V.hub+=income;C.hub+=cost;
  }
  V.hub=C.hub=0;
  book('major',omMajorFinance(r));
  book('market',opsMarketFinance(r));
  book('china',opsChinaFinance(r));
  book('cnTrade',ocnTradeFinance(r));
  book('cnPath',ocnPathFinance(r));
  book('plant',hubCableFinance(r));
  book('group',hubGroupFinance(r));
  book('merger',maFinance(r));
  book('ocean',oceanFinance(r));
  book('industry',industryFinance(r));
  book('world',worldTrendFinance(r));
  book('tech',techFinance(r));
  hubTransition(r,C);
}
function hubDay(r){
  if(!opsOn()||S.hub.last>=S.day)return;
  S.hub.last=S.day;
  S.hub.posted={d:S.day,peers:hubMeteredPeers(r),ports:Object.fromEntries(S.transit.map(t=>[t.id,[t.tier,t.n||1,txKey(t),r.p95[t.id]||0]]))};
  empireDay(r);
  opsTideDay(r);
  worldTrendDay(r);
  omMajorDay(r);
  opsMarketDay(r);
  opsChinaDay(r);
  ocnTradeDay(r);
  ocnPathDay(r);
  hubCableDay(r);
  hubGroupDay(r);
  maDay(r);
  oceanDay(r);
  industryDay(r);
  techDay(r);
}
