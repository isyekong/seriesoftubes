/* Quotes are rebuilt on submit. Only a validated service, not UI selection state, goes into
   the save. Carrier actions delegate to the normal port, term, spending and freeze gates. */
const OCN_VIEWS=new WeakMap();
function ocnView(){
  let v=OCN_VIEWS.get(S);
  if(!v){
    const a=Object.keys(S.pops).find(c=>OCN_AT.has(c)&&!cnPark(CITY[c]))||'sha';
    v={tab:'offer',a,b:null,g:40,tier:1,west:false,job:'local',confirm:''};
    OCN_VIEWS.set(S,v);
  }
  return v;
}
const ocnSites=()=>Array.from(OCN_AT.keys()).filter(cityOn);
function ocnTargets(a,west){
  return ocnSites().filter(c=>c!==a&&(!west||OCN_COMPUTE.has(c))&&(!hyper()||own(HS_SITES,c)))
    .sort((b,c)=>{
      const rank=x=>hyper()&&hsLive(x)?0:S.pops[x]?1:2;
      return rank(b)-rank(c)||(west?OCN_COMPUTE.get(b)-OCN_COMPUTE.get(c):kmBetween(a,b)-kmBetween(a,c));
    });
}
function ocnReason(x){
  const t=opsT;
  if(!cnOk())return t('先取得本地运营许可。','Secure the local licence first.');
  if(!OCN_AT.has(x.a)||!OCN_AT.has(x.b)||x.a===x.b||!cityOn(x.a)||!cityOn(x.b)||cnPark(CITY[x.a]))
    return t('选择业务城市和另一处交付节点。','Choose a market and a different delivery site.');
  if(x.west&&(OCN_COMPUTE.has(x.a)||!OCN_COMPUTE.has(x.b)))return t('选择东部或中部业务城市和可用的算力园区。','Select an origin outside the compute pool and a site in the pool.');
  if(S.hub.cn.deals.some(y=>ocnKey(x.a)===ocnKey(y.a)))return t('该市场已有合同。','There is already a contract for this market.');
  if(!OCN_SIZES.includes(x.g)||x.g>ocnMaxG(x.a))return t('完成现有规模的订单以解锁更大的合同。','Deliver the current volume to unlock a larger order.');
  if(!popUp(x.a)||!popUp(x.b))return t('两端均需有运行中的节点。','Both sites must be online.');
  if(hyper()){
    if(!S.hs?.cc?.CN)return t('在云服务页上线中国大陆业务。','Launch mainland service from the Cloud tab.');
    if(!hsDoor(x.a))return t('业务城市需要可用的云接入点。','Provide a live cloud front door at the origin.');
    if(!hsLive(x.b))return t('在交付城市建成可用的云区域。','Open a live cloud region at the destination.');
    if(hsSlotsUsed(x.b)+ocnSlotN(x)>hsSlots(x.b))return t('交付区域的空闲计算槽位不足。','Free more compute slots in this region.');
  }
  if(!ocnReach(x.a).has(x.b))return t('先连通大陆内的二层路径，跨境绕行不能承载这单业务。','Connect these sites within the mainland. International detours cannot carry this circuit.');
  if(chFrozen())return t('当前处于变更冻结期。','A change freeze is active.');
  if(S.cash<ocnTerms(x).setup)return t('资金不足以支付开通费。','Not enough cash for setup.');
  return '';
}
const ocnDraft=v=>({a:v.a,b:v.b,g:v.g,west:v.west,job:ocnJobChoice(v.a,v.b,v.west,v.job),start:S.day,days:0,score:0,renew:false});
const ocnStamp=x=>[x.a,x.b,x.g,+x.west,x.job,x.start,ocnTerms(x).setup].join('-');
function ocnPortOffer(c,net,tier){
  if(!OCN_AT.has(c)||!popUp(c)||!cnOk()||!OCN_ACCESS.concat(OCN_PREM).includes(net)||
    !sellsAt(NET[net],c)||!Number.isInteger(tier)||!PORT[tier])return null;
  const prev=S.transit.find(t=>t.city===c&&t.net===net);
  const next=prev?{...prev,tier}:{city:c,tier,net,id:'~cnTrial',tm:12};
  if(prev&&prev.tier>=tier)return null;
  const q=R.p95||{},before=prev?transitMo(prev,q[prev.id]||0):0;
  const delta=realEco()?txBill(S.transit.filter(t=>t!==prev).concat(next),q)-txBill(S.transit,q)
    :transitMo(next,q[next.id]||0,null)-before;
  const unit=prev?.n||1,slots=(PORT_SLOT(tier)-(prev?PORT_SLOT(prev.tier):0))*unit,setup=PORT[tier].setup*unit;
  const blocked=!portOk(c,tier)||portsUsed(c)+pniResv(c)+slots>portsMax(c)+1e-9;
  return {setup,delta,blocked,prev:!!prev};
}
function opsChinaAct(action,d={}){
  if(!opsOn()||!d||S.lost)return false;
  const v=ocnView(),n=S.hub.cn,confirm=v.confirm;
  v.confirm='';
  if(action==='cnTrack'&&!n.track){n.track=ocnTrackStart();return true;}
  if(action==='cnPage'&&['offer','access','book','dates','goals'].includes(d.tab||d.v)){v.tab=d.tab||d.v;return false;}
  if(action==='cnOrigin'&&OCN_AT.has(d.v)&&cityOn(d.v)){
    v.a=d.v;v.b=null;v.g=40;v.job='local';if(OCN_COMPUTE.has(d.v))v.west=false;
    return false;
  }
  if(action==='cnHost'&&ocnTargets(v.a,v.west).includes(d.v)){v.b=d.v;v.job=ocnJobChoice(v.a,v.b,v.west,v.job);return false;}
  if(action==='cnJob'){v.job=ocnJobChoice(v.a,v.b,v.west,d.v);return false;}
  if(action==='cnSize'&&OCN_SIZES.includes(+d.v)&&+d.v<=ocnMaxG(v.a)){v.g=+d.v;return false;}
  if(action==='cnTier'&&[0,1,2,3,4,5].includes(+d.v)){v.tier=+d.v;return false;}
  if(action==='cnWest'&&ocnPoolOpen()&&!OCN_COMPUTE.has(v.a)&&!cnPark(CITY[v.a])){v.west=!v.west;v.b=null;v.job='local';return false;}
  if(action==='cnLicence'&&S.cnLic?.state==='none'&&!chFrozen()){
    if(hyper())ACT.hsCnApply({});else ACT.applyCn({});
    return false;
  }
  if(!cnOk()||chFrozen())return false;
  if(action==='cnBuild'&&d.city===v.a&&cityOn(v.a)&&!S.pops[v.a]&&d.cost===newPopCost(v.a)&&S.cash>=d.cost){
    ACT.buildPop({city:v.a});return false;
  }
  if(action==='cnLaunch'&&hyper()&&d.cost===hsLic('CN')&&!S.hs.cc.CN){ACT.hsLaunch({cc:'CN'});return false;}
  if(action==='cnRoute'&&d.a===v.a&&d.b===v.b&&popUp(v.a)&&OCN_AT.has(v.b)&&cityOn(v.b)&&v.a!==v.b){
    openLinkModal(v.a,v.b);return 'map';
  }
  if(action==='cnSign'){
    const x=ocnDraft(v);
    if(ocnReason(x)||d.ticket!==ocnStamp(x)||!spend(ocnTerms(x).setup))return false;
    n.deals.unshift(x);v.tab='book';return true;
  }
  if(action==='cnRenew'||action==='cnEnd'){
    const x=n.deals.find(o=>o.a===d.a&&d.start===o.start);if(!x)return false;
    if(action==='cnRenew'){x.renew=!x.renew;return true;}
    const key=x.a+'-'+x.start;
    if(confirm!==key){v.confirm=key;return false;}
    n.deals=n.deals.filter(o=>o!==x);
    n.trust[ocnKey(x.a)]=Math.max(0,(n.trust[ocnKey(x.a)]||0)-1);n.run=0;
    return true;
  }
  if(d.city!==v.a||!OCN_AT.has(v.a)||!popUp(v.a)||!OCN_ACCESS.concat(OCN_PREM).includes(d.net))return false;
  if(action==='cnTransit'){
    const q=ocnPortOffer(v.a,d.net,v.tier);
    if(!q||q.blocked||q.setup!==d.setup||v.tier!==d.tier)return false;
    ACT.buyTransit({city:v.a,net:d.net,tier:v.tier,term:12});return false;
  }
  const p=S.transit.find(o=>o.city===v.a&&o.net===d.net);if(!p)return false;
  if(action==='cnPrefer'&&typeof d.v==='string'&&own(PREF,d.v)){ACT.setPref({kind:'t',id:p.id,v:d.v});return false;}
  if(action==='cnPremium'&&premCity(NET[p.net],p.city)&&!premOnlyAt(NET[p.net],p.city)&&d.next===!premOn(p)){
    const fee=etfPrem(p),key='port-'+p.id+'-'+fee;
    if(d.fee!==fee)return false;
    if(fee>0&&confirm!==key){v.confirm=key;return false;}
    ACT.togglePrem({id:p.id,ok:true});
  }
  return false;
}
