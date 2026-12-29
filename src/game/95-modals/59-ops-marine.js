// The order screen remains the one place for path, pair, permit and landing decisions.
// Here carriers buy a forward on one of the resulting routes, using the same ships.
const HM_UI=new WeakMap();
function hmDraft(){
  if(!HM_UI.has(S))HM_UI.set(S,{link:'',plan:'fixed',g:100,review:''});
  return HM_UI.get(S);
}
const hmLinks=()=>S.links.filter(l=>hmLine(l)&&(l.ready>S.day||hmFind(l.id)||oceanFor(l)));
const hmSelection=()=>{const lines=hmLinks(),u=hmDraft();return {lines,u,l:lines.find(l=>l.id===u.link)||lines[0]};};
const hmLabel=l=>(l.cname||tr('ops.extra.private_cable'))+' · '+omCorridor(edgeKey(l));
const hmTerm=k=>tr(HM_PLANS[k].name);
function hmClosePanel(x,l,u){
  const s=hmStatement(x),fee=hmExit(x,S.day),warn=x.due<l.ready;
  const status=S.day<x.due?(warn?tr('ops.extra.late_delivery_expected'):tr('ops.extra.pending_2')):s.delivered?tr('ops.extra.in_service'):tr('ops.extra.not_delivered');
  const review=u.review==='cancel'+x.id+fee;
  return `<section class="hub-card"><h3>${hmTerm(x.plan)} · ${status}</h3>
    ${hubKv(tr('ops.extra.reserved_2'),fmtG(x.g)+' · '+omRate(x.rate))}
    ${hubKv(tr('ops.extra.handover'),dateStr(x.due))}
    ${warn?hubKv(tr('ops.extra.delay'),(l.ready-x.due)+tr('ops.map.days')):''}
    ${hubKv(tr('ops.extra.expires'),dateStr(x.end))}
    ${hubKv(tr('ops.extra.daily_sla'),x.days?pct(x.good/x.days):'—')}
    ${hubKv(tr('ops.extra.advance_balance'),fmt$(hmOwed(x,S.day)))}
    ${hubKv(tr('ops.extra.net_receipts'),hubMo(s.income-s.cost))}
    ${hubKv(tr('ops.extra.cash_to_date'),fmt$(x.received))}
    <p class="hub-meta">${x.plan==='iru'?tr('ops.ocean.settle'):tr('ops.extra.handover_is_fixed_delays_cuts_and_missing')}</p>
    <div class="hub-actions">${opsBtn((review?tr('ops.extra.confirm_exit'):tr('ops.extra.exit_early'))+' · '+fmt$(fee),'cableExit',{id:x.id,fee,review},review?'sm red':'sm ghost',S.cash<fee||!!chFrozen())}
    ${review?opsBtn(tr('ops.extra.keep'),'cableKeep'):''}</div>
   </section>`;
}
function hmOfferPanel(l,u){
  const q=hmQuote(l,u.plan,u.g);
  if(!q)return `<section class="hub-card"><p>${tr('ops.extra.check_local_permits_and_regional_restrict')}</p></section>`;
  const {x,stamp}=q,cash=hmCash(x),fee=hmFace(x)-cash,review=u.review===stamp;
  const message=q.max<u.g?(q.demand<u.g?tr('ops.extra.not_enough_demand_try_a_smaller_lot'):
    tr('ops.extra.pre_install_optics_with_sufficient_reach')):'';
  return `<section class="hub-card"><h3>${x.plan==='iru'?hmTerm('iru'):tr('ops.extra.pre_sell_36_months_of_capacity')}</h3>
    ${opsSelect(tr('ops.extra.terms_2'),'cableTerms',{},Object.keys(HM_PLANS).map(k=>[k,hmTerm(k)+' · '+HM_PLANS[k].days+tr('ops.extra.days_slack')]),u.plan)}
    ${opsSelect(tr('ops.extra.reservation'),'cableG',{},HM_G.map(g=>[g,fmtG(g)]),u.g)}
    ${hubKv(tr('ops.extra.handover'),dateStr(x.due))}
    ${hubKv(tr('ops.extra.demand'),fmtG(q.demand))}
    ${hubKv(x.plan==='iru'?tr('ops.ocean.staged'):tr('ops.extra.staged_carrier'),fmtG(q.lit)+' / '+fmtG(q.carrier))}
    ${hubKv(tr('ops.extra.locked_price'),omRate(x.rate))}
    ${hubKv(tr('ops.extra.cash_now'),fmt$(cash))}
    ${hubKv(tr('ops.extra.full_monthly_rent'),hubMo(x.plan==='iru'?0:x.g*x.rate))}
    ${hubKv(tr('ops.extra.expected_receipts'),fmt$(x.plan==='iru'?cash:x.g*x.rate*HM_TERM-fee))}
    <p class="hub-meta">${x.plan==='iru'?tr('ops.ocean.settle'):cash?tr('ops.extra.six_months_up_front_less_an_8_fee_repaid'):tr('ops.extra.price_locked_more_slack_earns_less_rent_s')}</p>
    ${message?`<p class="why">${message}</p>`:''}
    ${review&&x.plan!=='iru'?`<p>${tr('ops.extra.reserves_this_cables_capacity_from_commis')}${S.hub.strict?tr('ops.extra.strict_terms_also_charge_50_of_rent_durin'):''}</p>`:''}
    <div class="hub-actions">${opsBtn(review?tr('ops.extra.confirm_reservation'):tr('ops.extra.review_terms'),'cableOrder',{id:l.id,stamp,review},'sm pink',!q.ok||!!chFrozen())}${review?opsBtn(tr('common.cancel'),'cableKeep'):''}</div>
    </section>`;
}
function hubCablePanel(){return oceanDesk(hmSelection().l)+hmPanel();}
function hmPanel(){
  const {lines,u,l}=hmSelection(),closed=S.hub.marine.closed;
  const receipts=closed.length?`<section class="hub-card"><h3>${tr('ops.extra.settlements')}</h3>${closed.map(x=>hubKv(esc(omCorridor(x.k))+' · '+dateStr(x.d),
    (x.reason==='expiry'?tr('ops.extra.completed_2'):x.reason==='removed'?tr('ops.extra.removed'):tr('ops.extra.terminated'))+' · '+fmt$(x.net))).join('')}</section>`:'';
  if(!l)return receipts||`<p class="hub-meta">${tr('ops.extra.after_ordering_your_own_cable_stage_optic')}</p>`;
  const x=hmFind(l.id),d=S.day,building=l.ready>d,ship=building&&layQuote(l),prep=building&&prepSteps(l),frozen=!!chFrozen();
  const progress=building?clamp((d-(l.day||0))/Math.max(1,l.ready-(l.day||0)),0,1):1;
  const phase=!building?tr('ops.extra.commissioned'):d<layStart(l)?tr('ops.extra.survey_and_manufacture'):layName(l)+(l.ship2?' + '+layName(l,1):'');
  return `<div class="hub-grid"><section class="hub-card">
    ${opsSelect(tr('ops.extra.builds_and_commitments'),'cablePick',{},lines.map(v=>[v.id,hmLabel(v)]),l.id)}
    <h3>${esc(phase)} · ${pct(progress)}</h3>
    <div class="bar me"><i style="width:${progress*100}%"></i></div>
    ${hubKv(tr('ops.extra.laid_at_sea'),Math.round(layDone(l,d)*layKm(l))+' / '+Math.round(layKm(l))+' km')}
    ${hubKv(tr('ops.extra.ready'),dateStr(l.ready))}
    <div class="hub-actions">
    ${opsBtn(tr('ops.extra.link_optics'),'cableInspect',{id:l.id},'sm')}
    ${prep?opsBtn(tr('ops.extra.rush_factory')+' −'+Math.min(PREP_STEP,l.ready-prepFloor(l))+tr('ops.extra.d')+' · '+fmt$(prepCost(l)),'cableRush',{id:l.id,ready:l.ready,cost:prepCost(l)},'sm',frozen||S.cash<prepCost(l)):''}
    ${ship?opsBtn(tr('ops.extra.second_ship')+' −'+ship.save+tr('ops.extra.d')+' · '+fmt$(ship.cost),'cableShip',{id:l.id,ready:l.ready,cost:ship.cost},'sm',frozen||S.cash<ship.cost):''}</div>
    <p class="hub-meta">${tr('ops.extra.branches_in_the_same_build_share_the_sche')}</p>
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
