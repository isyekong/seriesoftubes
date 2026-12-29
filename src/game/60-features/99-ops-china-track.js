/* Voluntary regional career. Badges stay with this network and apply only to the overhead of
   regional orders. No global level, difficulty, career win, badge or ranked result is changed. */
function ocnTrackTitle(){
  const t=opsT;
  if(hyper())return t('双域云调度','Cloud dispatcher');
  if(broker())return t('光纤走廊','Glass corridors');
  if(charter()==='boutique')return t('毫秒交易所','The millisecond exchange');
  return t('三网互联','Three-carrier backbone');
}
const ocnPoolOpen=()=>!hyper()||Array.from(OCN_COMPUTE.keys()).some(c=>cityOn(c)&&own(HS_SITES,c));
const ocnTrackStart=()=>({role:charter(),level:0,held:0,finish:0});
const ocnDiscount=()=>S.hub.cn.track?.role===charter()?S.hub.cn.track.level*.05:0;
function ocnStages(r,rows){
  const t=opsT,orders=S.hub.cn.deals.filter(x=>(rows?.get(x)||ocnSettle(x,r)).quality>=.98);
  // Each objective is [name, current, target, consecutive days]. A compact map includes
  // Beijing and Shanghai but can omit all three cloud campuses, so it has a viable metro track.
  if(hyper()){
    const regions=hsRgs().filter(c=>OCN_AT.has(c)),west=ocnPoolOpen();
    return [
      [t('中国大陆已上线且有运行中的云区域','Live mainland service and region'),S.hs?.cc?.CN?Math.min(1,regions.length):0,1,1],
      [west?t('达标的东数西算项目','Remote compute at SLA'):t('达标的云项目','Cloud projects at SLA'),orders.filter(x=>!west||x.west).length,1,7],
      [t('交付达标的不同云区域','Distinct regions delivering at SLA'),new Set(orders.map(ocnHostSite)).size,2,21]
    ];
  }
  if(broker()){
    const lit=orders.filter(x=>ocnOwnShare(x,r)>=.98);
    return [
      [t('达标的区域回传合同','Backhaul orders at SLA'),orders.length,1,1],
      [t('自建直达光纤承接达标项目','Direct owned fibre at SLA'),lit.length,1,7],
      [t('自建光纤合同带宽达标 · Gbps','Owned fibre at SLA, contracted Gbps'),lit.reduce((a,x)=>a+x.g,0),400,21]
    ];
  }
  if(charter()==='boutique'){
    const fast=orders.filter(x=>!x.west);
    return [
      [t('达到时延承诺的合同','Contracts within latency target'),fast.length,1,1],
      [t('不同交付城市均达到时延承诺','Destinations within latency target'),new Set(fast.map(x=>x.b)).size,2,7],
      [t('同时达标的低延迟市场','Concurrent low-latency markets at SLA'),fast.length,3,21]
    ];
  }
  const carriers=orders.map(x=>ocnAccess(x.a,r));
  return [
    [t('本地接入达标的市场','Markets at SLA with local handoff'),carriers.filter((k,i)=>ocnLines(k,orders[i].g)>=1).length,1,1],
    [t('双线或三线达标的市场','Markets at SLA with 2+ carriers'),carriers.filter((k,i)=>ocnLines(k,orders[i].g)>=2).length,2,7],
    [t('三线达标的市场','Markets at SLA with 3 carriers'),carriers.filter((k,i)=>ocnPathTriple(k,orders[i].g)).length,3,21]
  ];
}
function ocnTrackDay(r,rows){
  const a=S.hub.cn.track;
  if(!a||a.level>=3||a.role!==charter()||!cnOk())return;
  const [,v,target,days]=ocnStages(r,rows)[a.level];
  a.held=v>=target?a.held+1:0;
  if(a.held>=days){a.held=0;a.level++;if(a.level===3)a.finish=S.day;}
}
