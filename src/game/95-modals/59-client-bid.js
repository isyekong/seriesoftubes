// Only draft controls live in the UI. Monetary choices, deadline and area
// all participate in the confirmation stamp, including the locked-rate term.
function omBidDraft(o,ui){
  const term=omClientTerm(ui),service=omClientLevel(ui);
  const premium=service==='protected'?1.2:service==='premium'?1.1:1;
  const discount=term===8?.88:term===4?.94:1;
  const rate=Math.max(1,Math.round(o.street*(ui.bid||100)*premium*discount/100));
  return {q:omTarget(S.day,S.hub.market),k:o.k,area:o.area,g:ui.request,rate,auto:!!ui.renew,service,term};
}
function omBidStamp(t,b){
  return [t,b.k,b.g,b.rate,b.q,+b.auto,b.area,b.service,b.term].join('/');
}
function omClientAct(action,d){
  if(!opsOn()||chFrozen()||typeof d?.t!=='string')return false;
  const m=S.hub.market;
  if(action==='marketWithdraw'&&own(m.bids,d.t)&&d.stamp===omBidStamp(d.t,m.bids[d.t])){
    delete m.bids[d.t];return true;
  }
  if(action!=='marketBid'||!hubUnlocked('clients'))return false;
  const o=omLots(omRoutes(R,true)).find(x=>x.key===d.t);
  if(!o?.v?.base||!o.pool||o.locked)return false;
  const b=omBidDraft(o,omView());
  if(!OM_SIZES.includes(b.g)||!Number.isSafeInteger(b.rate)||b.rate<1||b.rate>1e5||b.term>1&&!hubUnlocked('long'))return false;
  if(b.service==='protected'&&!omProtect(o.v,R,o.old).guard)return false;
  if(omBidStamp(o.key,b)!==d.stamp)return false;
  m.bids[d.t]=b;return true;
}
