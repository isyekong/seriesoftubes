// The order screen remains the one place for path, pair, permit and landing decisions.
// Here carriers buy a forward on one of the resulting routes, using the same ships.
const HM_UI=new WeakMap();
function hmDraft(){
  if(!HM_UI.has(S))HM_UI.set(S,{link:'',plan:'fixed',g:100,review:''});
  return HM_UI.get(S);
}
const hmLinks=()=>S.links.filter(l=>hmLine(l)&&(l.ready>S.day||hmFind(l.id)||oceanFor(l)));
const hmSelection=()=>{const lines=hmLinks(),u=hmDraft();return {lines,u,l:lines.find(l=>l.id===u.link)||lines[0]};};
const hmLabel=l=>(l.cname||opsT('自有海缆','Private cable'))+' · '+omCorridor(edgeKey(l));
const hmTerm=k=>k==='iru'?tr('ops.ocean.iru'):opsT(...HM_PLANS[k].slice(0,2));
function hmClosePanel(x,l,u){
  const t=opsT,s=hmStatement(x),fee=hmExit(x,S.day),warn=x.due<l.ready;
  const status=S.day<x.due?(warn?t('预计延期','Late delivery expected'):t('待交付','Pending')):s.delivered?t('交付中','In service'):t('交付中断','Not delivered');
  const review=u.review==='cancel'+x.id+fee;
  return `<section class="hub-card"><h3>${hmTerm(x.plan)} · ${status}</h3>
    ${hubKv(t('锁定容量','Reserved'),fmtG(x.g)+' · '+omRate(x.rate))}
    ${hubKv(t('交付日','Handover'),dateStr(x.due))}
    ${warn?hubKv(t('预计超期','Delay'),(l.ready-x.due)+tr('ops.map.days')):''}
    ${hubKv(t('到期日','Expires'),dateStr(x.end))}
    ${hubKv(t('履约率','Daily SLA'),x.days?pct(x.good/x.days):'—')}
    ${hubKv(t('待抵扣预付款','Advance balance'),fmt$(hmOwed(x,S.day)))}
    ${hubKv(t('当前净回款','Net receipts'),hubMo(s.income-s.cost))}
    ${hubKv(t('累计现金流','Cash to date'),fmt$(x.received))}
    <p class="hub-meta">${x.plan==='iru'?tr('ops.ocean.settle'):t('交付日固定。延期、断缆、缺少光模块都会停付，预付款仍按期抵扣。提前解约或拆除需偿还余额并支付一个月违约金。','Handover is fixed. Delays, cuts and missing optics stop payment. Advance deductions continue. Early exit or removal costs the balance plus one month.')}</p>
    <div class="hub-actions">${opsBtn((review?t('确认解约','Confirm exit'):t('提前解约','Exit early'))+' · '+fmt$(fee),'cableExit',{id:x.id,fee,review},review?'sm red':'sm ghost',S.cash<fee||!!chFrozen())}
    ${review?opsBtn(t('保留','Keep'),'cableKeep'):''}</div>
   </section>`;
}
function hmOfferPanel(l,u){
  const t=opsT,q=hmQuote(l,u.plan,u.g);
  if(!q)return `<section class="hub-card"><p>${t('此线路不满足预售条件，请检查本地经营许可与跨区域限制。','Check local permits and regional restrictions before pre-selling this route.')}</p></section>`;
  const {x,stamp}=q,cash=hmCash(x),fee=hmFace(x)-cash,review=u.review===stamp;
  const message=q.max<u.g?(q.demand<u.g?t('需求不足，尝试降低容量。','Not enough demand. Try a smaller lot.'):
    t('在链路面板预装可达两端的光模块。每单需要一条足够快的光波。','Pre-install optics with sufficient reach in the link panel. Each reservation needs a single carrier of that speed.')):'';
  return `<section class="hub-card"><h3>${x.plan==='iru'?hmTerm('iru'):t('预售未来 36 个月的容量','Pre-sell 36 months of capacity')}</h3>
    ${opsSelect(t('交付方案','Terms'),'cableTerms',{},Object.keys(HM_PLANS).map(k=>[k,hmTerm(k)+' · '+HM_PLANS[k][2]+t(' 天缓冲',' days slack')]),u.plan)}
    ${opsSelect(t('锁定容量','Reservation'),'cableG',{},HM_G.map(g=>[g,fmtG(g)]),u.g)}
    ${hubKv(t('交付日','Handover'),dateStr(x.due))}
    ${hubKv(t('买方需求','Demand'),fmtG(q.demand))}
    ${hubKv(x.plan==='iru'?tr('ops.ocean.staged'):t('预装 / 单波上限','Staged / carrier'),fmtG(q.lit)+' / '+fmtG(q.carrier))}
    ${hubKv(t('合同单价','Locked price'),omRate(x.rate))}
    ${hubKv(t('立即收款','Cash now'),fmt$(cash))}
    ${hubKv(t('正常月收入','Full monthly rent'),hubMo(x.plan==='iru'?0:x.g*x.rate))}
    ${hubKv(t('预计合同回款','Expected receipts'),fmt$(x.plan==='iru'?cash:x.g*x.rate*HM_TERM-fee))}
    <p class="hub-meta">${x.plan==='iru'?tr('ops.ocean.settle'):cash?t('签约预付 6 个月，扣除 8% 融资费。自交付日起分 365 天抵扣，延期也会扣款。','Six months up front less an 8% fee. Repaid over 365 days starting on the agreed date, even if late.'):t('市价锁定。缓冲越多，单价越低。交付前不收租金。','Price locked. More slack earns less. Rent starts on the agreed date.')}</p>
    ${message?`<p class="why">${message}</p>`:''}
    ${review&&x.plan!=='iru'?`<p>${t('预售将从投产起占用这条海缆的带宽。中断停付，拆除或提前解约需退还未抵扣预付款并支付一个月违约金。','Reserves this cable’s capacity from commissioning. No pay during outages. Removal or early exit costs the outstanding advance plus one month.')}${S.hub.strict?t('严格履约下，未交付期间另赔偿 50% 租金。',' Strict terms also charge 50% of rent during outages.'):''}</p>`:''}
    <div class="hub-actions">${opsBtn(review?t('确认预售','Confirm reservation'):t('检查合同','Review terms'),'cableOrder',{id:l.id,stamp,review},'sm pink',!q.ok||!!chFrozen())}${review?opsBtn(t('取消','Cancel'),'cableKeep'):''}</div>
    </section>`;
}
function hubCablePanel(){return oceanDesk(hmSelection().l)+hmPanel();}
function hmPanel(){
  const t=opsT,{lines,u,l}=hmSelection(),closed=S.hub.marine.closed;
  const receipts=closed.length?`<section class="hub-card"><h3>${t('近期结算','Settlements')}</h3>${closed.map(x=>hubKv(esc(omCorridor(x.k))+' · '+dateStr(x.d),
    (x.reason==='expiry'?t('到期','Completed'):x.reason==='removed'?t('已拆除','Removed'):t('已解约','Terminated'))+' · '+fmt$(x.net))).join('')}</section>`:'';
  if(!l)return receipts||`<p class="hub-meta">${t('自建海缆开工后，可预装光模块、预售波长或用预付款融资。','After ordering your own cable, stage optics, pre-sell capacity or finance the build with a buyer’s advance.')}</p>`;
  const x=hmFind(l.id),d=S.day,building=l.ready>d,ship=building&&layQuote(l),prep=building&&prepSteps(l),frozen=!!chFrozen();
  const progress=building?clamp((d-(l.day||0))/Math.max(1,l.ready-(l.day||0)),0,1):1;
  const phase=!building?t('投产','Commissioned'):d<layStart(l)?t('勘测与生产','Survey and manufacture'):layName(l)+(l.ship2?' + '+layName(l,1):'');
  return `<div class="hub-grid"><section class="hub-card">
    ${opsSelect(t('在建与预售线路','Builds and commitments'),'cablePick',{},lines.map(v=>[v.id,hmLabel(v)]),l.id)}
    <h3>${esc(phase)} · ${pct(progress)}</h3>
    <div class="bar me"><i style="width:${progress*100}%"></i></div>
    ${hubKv(t('铺设里程','Laid at sea'),Math.round(layDone(l,d)*layKm(l))+' / '+Math.round(layKm(l))+' km')}
    ${hubKv(t('预计投产','Ready'),dateStr(l.ready))}
    <div class="hub-actions">
    ${opsBtn(t('链路与光模块','Link & optics'),'cableInspect',{id:l.id},'sm')}
    ${prep?opsBtn(t('加快生产','Rush factory')+' −'+Math.min(PREP_STEP,l.ready-prepFloor(l))+t(' 天',' d')+' · '+fmt$(prepCost(l)),'cableRush',{id:l.id,ready:l.ready,cost:prepCost(l)},'sm',frozen||S.cash<prepCost(l)):''}
    ${ship?opsBtn(t('增派铺缆船','Second ship')+' −'+ship.save+t(' 天',' d')+' · '+fmt$(ship.cost),'cableShip',{id:l.id,ready:l.ready,cost:ship.cost},'sm',frozen||S.cash<ship.cost):''}</div>
    <p class="hub-meta">${t('同一批次的分支共享施工进度。加急不会改变已签交付日。','Branches in the same build share the schedule. Expedites never move a signed deadline.')}</p>
    </section>${x?hmClosePanel(x,l,u):building?hmOfferPanel(l,u):''}</div>${receipts}`;
}
function hubCableAct(action,d={}){
  if(!opsOn()||chFrozen())return false;
  const {lines,u,l}=hmSelection(),review=u.review;
  u.review='';
  if(action==='cablePick'&&lines.some(x=>x.id===d.v))u.link=d.v;
  if(action==='cableTerms'&&typeof d.v==='string'&&own(HM_PLANS,d.v))u.plan=d.v;
  if(action==='cableG'&&HM_G.includes(+d.v))u.g=+d.v;
  if(!l||l.id!==d.id)return false;
  const id=l.id;
  if(action==='cableInspect'){closeModal();ACT.selLink({id});return 'map';}
  if(action==='cableShip'||action==='cableRush'){
    const ship=action==='cableShip',cost=ship?layQuote(l)?.cost:prepSteps(l)&&prepCost(l);
    if(!cost||d.ready!==l.ready||d.cost!==cost||S.cash<cost)return false;
    if(ship)ACT.layShip({id});else ACT.seaRush({id});
    return false; // native actions already called after()
  }
  if(action==='cableOrder'){
    const q=hmQuote(l,u.plan,u.g);
    if(!q?.ok||d.stamp!==q.stamp)return false;
    if(!d.review){u.review=q.stamp;return false;}
    if(review!==q.stamp)return false;
    const x=q.x;x.received=hmCash(x);S.cash+=x.received;hmActive().push(x);u.link=id;
    return true;
  }
  if(action==='cableExit'){
    const x=hmFind(id);if(!x||hmExit(x,S.day)!==d.fee||S.cash<d.fee)return false;
    const stamp='cancel'+id+d.fee;
    if(!d.review){u.review=stamp;return false;}
    if(review!==stamp)return false;
    hmFinish(x,'cancel');return true;
  }
  return false;
}
