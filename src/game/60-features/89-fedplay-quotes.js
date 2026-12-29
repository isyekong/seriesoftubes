/* A counterproposal amends a pending PNI request, never an active deal. The provider may suggest another port
   on their rate card and a term. A buyer who agrees still reviews the current price and makes a fresh request. */
const FED_REPLY_LIFE=FED_DAY;
function fedCounterTerms(q,counter){
  if(!q||!counter||FdCounter(counter))return null;
  const b=q.rec.body,P=S?.fedp,r=P?.rates?.pni;
  if(b.deal!=='pni'||b.renews||!r||P.auto.pni==='decline'||!S.pops[b.terms.at])return null;
  const port=r.ports.find(p=>p.mbps===counter.mbps);
  if(!port||counter.term<r.term)return null;
  if(counter.mbps===b.terms.mbps&&counter.term===b.terms.term)return null;
  return {at:b.terms.at,term:counter.term,mbps:port.mbps,setup:r.setup,monthly:port.monthly};
}
function fedCounterSaved(d){
  const c=d.counter;
  if(d.deal!=='pni'||d.role!=='buy'||d.st!=='over'||!c||FdCounter({mbps:c.mbps,term:c.term}))return {};
  if(!Number.isSafeInteger(c.until)||c.until!==d.closedAt+FED_REPLY_LIFE)return {};
  return {counter:{mbps:c.mbps,term:c.term,until:c.until,seen:c.seen===true}};
}
// A regular decline accompanies the suggestion so that older players also see the request close.
// Either record can arrive first. Only an outgoing, still-waiting purchase is eligible.
function fedCounterIn(f,r){
  const b=r.body,c=b.counter;
  if(!c||b.reason!=='conditions'||FdCounter(c))return false;
  const d=f.deals.find(x=>x.id===b.offer&&x.key===r.key&&x.deal==='pni'&&x.role==='buy');
  if(!d||d.counter||d.renews||d.st!=='wait'&&!(d.st==='over'&&d.why==='conditions'&&Math.abs(d.closedAt-r.t)<60))return false;
  d.st='over';d.closedAt=r.t;d.on=false;d.why='conditions';
  d.counter={mbps:c.mbps,term:c.term,until:r.t+FED_REPLY_LIFE,seen:false};
  if(d.counter.until>fedNow())toast(tr('partners.counter_from',{name:esc(d.name)}),'goal',[{l:tr('partners.contracts'),act:'fuOpen',args:{v:'contracts'}}]);
  after();fedEmit('review',{});return true;
}
function fedQuoteMatch(key,deal,o){
  const x=fedOffer(key,deal,o);
  if(x.miss.length||!x.terms)return '';
  return fedCanon({terms:x.terms,mode:x.a.rec.body.auto[deal]||'review'});
}
