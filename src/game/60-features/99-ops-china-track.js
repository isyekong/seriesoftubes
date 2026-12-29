/* Voluntary regional career. Badges stay with this network and apply only to the overhead of
   regional orders. No global level, difficulty, career win, badge or ranked result is changed. */
function ocnTrackTitle(){
  if(hyper())return tr('ops.extra.cloud_dispatcher');
  if(broker())return tr('ops.extra.glass_corridors');
  if(charter()==='boutique')return tr('ops.extra.the_millisecond_exchange');
  return tr('ops.extra.three_carrier_backbone');
}
const ocnPoolOpen=()=>!hyper()||Array.from(OCN_COMPUTE.keys()).some(c=>cityOn(c)&&own(HS_SITES,c));
const ocnTrackStart=()=>({role:charter(),level:0,held:0,finish:0});
const ocnDiscount=()=>S.hub.cn.track?.role===charter()?S.hub.cn.track.level*.05:0;
function ocnStages(r,rows){
  const orders=S.hub.cn.deals.filter(x=>(rows?.get(x)||ocnSettle(x,r)).quality>=.98);
  // Each objective is [name, current, target, consecutive days]. A compact map includes
  // Beijing and Shanghai but can omit all three cloud campuses, so it has a viable metro track.
  if(hyper()){
    const regions=hsRgs().filter(c=>OCN_AT.has(c)),west=ocnPoolOpen();
    return [
      [tr('ops.extra.live_mainland_service_and_region'),S.hs?.cc?.CN?Math.min(1,regions.length):0,1,1],
      [west?tr('ops.extra.remote_compute_at_sla'):tr('ops.extra.cloud_projects_at_sla'),orders.filter(x=>!west||x.west).length,1,7],
      [tr('ops.extra.distinct_regions_delivering_at_sla'),new Set(orders.map(ocnHostSite)).size,2,21]
    ];
  }
  if(broker()){
    const lit=orders.filter(x=>ocnOwnShare(x,r)>=.98);
    return [
      [tr('ops.extra.backhaul_orders_at_sla'),orders.length,1,1],
      [tr('ops.extra.direct_owned_fibre_at_sla'),lit.length,1,7],
      [tr('ops.extra.owned_fibre_at_sla_contracted_gbps'),lit.reduce((a,x)=>a+x.g,0),400,21]
    ];
  }
  if(charter()==='boutique'){
    const fast=orders.filter(x=>!x.west);
    return [
      [tr('ops.extra.contracts_within_latency_target'),fast.length,1,1],
      [tr('ops.extra.destinations_within_latency_target'),new Set(fast.map(x=>x.b)).size,2,7],
      [tr('ops.extra.concurrent_low_latency_markets_at_sla'),fast.length,3,21]
    ];
  }
  const carriers=orders.map(x=>ocnAccess(x.a,r));
  return [
    [tr('ops.extra.markets_at_sla_with_local_handoff'),carriers.filter((k,i)=>ocnLines(k,orders[i].g)>=1).length,1,1],
    [tr('ops.extra.markets_at_sla_with_2_carriers'),carriers.filter((k,i)=>ocnLines(k,orders[i].g)>=2).length,2,7],
    [tr('ops.extra.markets_at_sla_with_3_carriers'),carriers.filter((k,i)=>ocnPathTriple(k,orders[i].g)).length,3,21]
  ];
}
function ocnTrackDay(r,rows){
  const a=S.hub.cn.track;
  if(!a||a.level>=3||a.role!==charter()||!cnOk())return;
  const [,v,target,days]=ocnStages(r,rows)[a.level];
  a.held=v>=target?a.held+1:0;
  if(a.held>=days){a.held=0;a.level++;if(a.level===3)a.finish=S.day;}
}
