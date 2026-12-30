/* A carrier reviews the sum of traffic on its PNIs and exchange sessions.
   The monthly slot and the 31-day cure period are shared by classic and
   Wholesale games. Only the latter negotiates fees and minimum volume. */
// Downstream profile used by duplexShare for purchased transit.
const TX_CONT={cdn:900,t1:50,t2:50,eye:100};
const txCont=n=>TX_CONT[n.type]??100;
// Policy measurements are in Mbps. A restrictive carrier uses a 1 Gbps
// floor on the quieter direction and a 2 Gbps minimum sample.
const TX_NOTICE=31,TX_SAMPLE=2000,TX_RATIO_FLOOR=1000;
const txDisputesOn=()=>!!(S?.tx&&S.mode==='normal'&&!S.scn&&S.rules?.preset!=='soft');
const txDisW=w=>w==='ratio'||w==='vol'||w==='fee'||w==='push';
const txBalanced=n=>n.type==='t1'&&n.pol==='restrictive';
const txBigger=(n,r=R)=>Math.max(1,(r?.demand||0)/Math.max(1,(n.share||0)*TX_VOL));
// Ratios are expressed in hundredths. The settlement and the condition use
// the same limit, including the concession for outgrowing the other party.
function txCond(n,pni,r=R){
  const limit=txBalanced(n)?300:n.pol==='selective'||n.type==='eye'&&n.pol!=='open'?400:0;
  return {minMbps:Math.round(((pni?n.minPni:n.minIx)||0)*1000),
    maxRatio:limit?Math.min(1e5,Math.round(limit*txBigger(n,r))):1e5,minShared:pni?0:1};
}
// What conditions still miss: fedCondMiss without RPKI, Tier 1 and AI. o: {mbps, ratio, shared}.
function txMiss(cond,o){const m=[];if(!cond)return m;
  if(o.mbps<cond.minMbps)m.push({l:'mbps',n:cond.minMbps-o.mbps});
  if(o.ratio>cond.maxRatio)m.push({l:'ratio',n:Math.round(cond.maxRatio/100)});
  if(o.shared<cond.minShared)m.push({l:'shared',n:cond.minShared-o.shared});
  return m;}
// Only for a quote before peering. Weigh each pool once, excluding
// non-IP business, and split the projected demand without adding traffic.
function txPoolFrac(r){
  const eye=Object.values(r?.cityEye||{}).reduce((sum,g)=>sum+g,0);
  let total=eye,out=eye*duplexShare();
  for(const b of S.biz){
    const T=BIZ_T[b.type];
    if(!T||T.l2||T.fiber||T.cloud||T.event&&!eventLive(b)||!(b.bw>0))continue;
    out+=b.bw*duplexShare(b);total+=b.bw;
  }
  return total>0?out/total:duplexShare();
}
// peerDir is *delivered* Gbps, including customers reached via this peer.
// A connected but idle port has a measurement of zero, never a quote.
function txPair(n,r=R){
  const id=n.id,dir=r?.peerDir?.[id];
  const measured=!!dir||!txDark(id)&&(txPniLit(id)||Object.keys(S.ixp).some(x=>ixSesHas(x,id)));
  const dem=measured?0:r?.demTo?.[id]||0,out=measured?dir?.[1]||0:dem*txPoolFrac(r);
  const rx=(measured?dir?.[0]||0:dem-out)*1000,tx=out*1000,mbps=Math.max(rx,tx);
  const shared=Object.keys(S.ixp).filter(x=>ixMember(x,id)).length;
  return {in:rx,out:tx,mbps,measured,shared,
    ratio:Math.min(1e5,mbps*100/Math.max(TX_RATIO_FLOOR,Math.min(rx,tx))),
    snd:Math.min(1e5,tx*100/Math.max(1,rx))};
}
const txPolicyRatio=(n,p)=>txBalanced(n)?p.ratio:p.snd;
const txMe=(p,n)=>({mbps:p.in,ratio:p.mbps<TX_SAMPLE?0:n?txPolicyRatio(n,p):p.snd,shared:p.shared});
// Would it peer with you at all, by its own rules (no Wholesale filter)? Open always, selective when its conditions
// hold (traffic, ratio, a shared exchange); never while it is dark to you. (dem: the ledger's R.demTo, which txPair reads.)
const txPeerFits=n=>!txDark(n.id)&&(n.pol==='open'||n.pol==='selective'&&!txMiss(txCond(n),txMe(txPair(n),n)).length);

/* ---------- drift: notice, withdrawal, dispute ---------- */
// Dark to you: in a dispute in effect (it depeered you) or depeered by you: sessions are really down. Any other grudge
// only raises your price (thrIn()). One flag check in a classic game.
const txDark=id=>{
  const e=S.tx?.m[id],o=S.tx?.ovr[id];
  if(o?.k==='cut'&&txOn())return true;
  return !!(e&&e.gu>S.day&&!(e.ga>S.day)&&txDisW(e.gw)&&(e.gw==='ratio'?txDisputesOn():txOn()));
};
const txBigSel=n=>n.pol==='restrictive'||n.pol==='selective'&&n.share>=TX_BIG||n.type==='eye'&&n.pol==='paid'&&n.share>=TX_BIG;
const txPniLit=id=>S.pni.some(p=>p.net===id&&pniOn(p));
function txOverRatio(n,p,c=txCond(n)){
  return txDisputesOn()&&p.measured&&p.mbps>=TX_SAMPLE&&txPolicyRatio(n,p)>c.maxRatio;
}
function txOff(n,strict){
  if(txDark(n.id)&&S.tx.m[n.id]?.gw==='ratio'){
    // Once suspended the last observed imbalance is the sample. Growing
    // past the policy threshold can still resolve it at the next review.
    const recorded=S.tx.m[n.id].ratio;
    return recorded&&recorded<=txCond(n).maxRatio?null:'ratio';
  }
  const p=txPair(n),c=txCond(n,txPniLit(n.id));
  if(txOverRatio(n,p,c))return 'ratio';
  // The Wholesale minimum refers to traffic the network can sell, even
  // when a cache or another port is currently handling part of it.
  return txOn()&&(R?.demTo[n.id]||0)*1000*(strict?1:2)<c.minMbps?'vol':null;
}
// Classic games share only the ratio check. Do not start a Wholesale
// market, create prospects or consume RNG. Skip networks without a session.
function txClassicDay(d){
  if(!txDisputesOn()||txOn()||!S.pni.length&&!Object.keys(S.ixp).length&&!Object.keys(S.tx.m).length)return;
  for(const n of txCands()[d%TX_SLOT]){
    if(!txBigSel(n)||merged(n.id))continue;
    if(txNotice(n.id))txWithdraw(n,null,d);
    else if(txGrudge(n.id))txMakeUp(n);else txDrift(n,null,d);
  }
  txDisputeDay(d);
}
// Step 3 of txDecide(): a big network that peers with you and finds the traffic off gives notice. One you pay for the
// ratio does not mind it; once the traffic fits without, that ends.
function txDrift(n,L,d){const id=n.id;if(txSettled(id)&&txOff(n,true)!=='ratio')txMSet(id,e=>{delete e.sr;});
  if(!txBigSel(n)||txDark(id)||txCust(id)||!txFreeOf(id))return;const w=txOff(n,false);if(w&&!(w==='ratio'&&txSettled(id)))txNotify(n,w,d);}
function txRecordRatio(n,e,over){
  const p=txPair(n);
  e.over=over;e.ratio=txPolicyRatio(n,p);e.rx=p.in>p.out;
}
function txNotify(n,w,d){const id=n.id;if(!txGrudgeStart(id,w,d+TX_NOTICE))return;if(w==='ratio')txRecordRatio(n,S.tx.m[id],txOverG(n));
  const q=txSettleQ(n);
  toast(tr('peering_disputes.notice',{net:esc(netName(n)),date:dateStr(d+TX_NOTICE),want:txWant(n,w)}),'bad',[...(q?[{l:tr('peering_disputes.settle',{price:fmt$(q.mo)}),act:'txSettle',args:{net:id}}]:[]),{l:tr('common.network_6974'),act:'netFocus',args:{id}}]);}
// Step 2: a notice running and the traffic fits again: it is withdrawn.
function txWithdraw(n,L,d){const e=S.tx.m[n.id];if(e&&(e.gw==='fee'||e.gw==='push'))return txPpBack(n,L,e,d);if(!e||!['ratio','vol'].includes(e.gw)||txOff(n,true))return;
  txGrudgeEnd(n.id);toast(tr('peering_disputes.withdrawn',{net:esc(netName(n))}),'good');}
// And a dispute over the ratio or the volume in effect: the traffic fits again, so it is over before its day.
function txMakeUp(n){const e=txGrudge(n.id);if(!e||!['ratio','vol'].includes(e.gw)||txOff(n,true))return;
  txGrudgeEnd(n.id);toast(tr('peering_disputes.peace',{net:esc(netName(n))}),'good');}
/* ---------- paying for the ratio ----------
   Money ends a dispute over the ratio: you pay for the traffic you send over the network's limit as if it were transit,
   at the street price for that much (sr, $ per Gbps a month, fixed when you agree), and it peers on. The bill follows
   the traffic, and is nothing while the two of you do not peer. */
const txSettled=id=>{const e=txDisputesOn()&&S.tx.m[id];return e&&e.sr>0?e:null;};
// A restrictive backbone bills imbalance in either direction. Retain the
// notice's quote while dark, when the suspended port has no readings.
function txOverG(n,r=R){
  if(txDark(n.id))return S.tx.m[n.id]?.over||0;
  const p=txPair(n,r),c=txCond(n,false,r);
  if(!txOverRatio(n,p,c))return 0;
  const both=txBalanced(n),high=both?p.mbps:p.out,low=both?Math.min(p.in,p.out):p.in;
  return Math.max(0,high-c.maxRatio/100*Math.max(both?TX_RATIO_FLOOR:1,low))/1000;
}
// What ending its notice or dispute over the ratio costs today: {r: $ per Gbps, mo}, or null.
function txSettleQ(n){const e=txDisputesOn()&&S.tx.m[n.id],g=e&&e.gw==='ratio'&&e.gu>S.day?txOverG(n):0;if(!(g>0))return null;
  const c=txCity(n)||n.pops[0],r=c?txC(txStreet(c,g,n.id)):0;return r>0?{r,mo:Math.round(r*g)}:null;}
const txSettleMo=(id,r=R)=>{const e=txSettled(id);return e&&!txCust(id)&&!merged(id)&&txFreeOf(id)?Math.round(e.sr*txOverG(NET[id],r)):0;};
// Every such bill, for compute().
function txSettleAll(r){if(!txDisputesOn())return 0;let v=0;for(const id in S.tx.m)if(S.tx.m[id].sr&&NET[id])v+=txSettleMo(id,r);return v;}
function txSettle(n){const q=txSettleQ(n);if(!q)return;txMSet(n.id,e=>{e.sr=q.r;});txGrudgeEnd(n.id);
  toast(tr('peering_disputes.settled',{net:esc(netName(n)),price:fmt$(q.mo)}),'good');}
// You stop paying: it is a month's notice again, if the traffic is still off.
function txSettleEnd(n){if(!txSettled(n.id))return;txMSet(n.id,e=>{delete e.sr;});if(txOff(n,true)==='ratio'&&txFreeOf(n.id))txNotify(n,'ratio',S.day);}
// Its line and its button, in the network's panel and in Transit Authority.
const txSettleL=id=>tr('peering_disputes.settle_line',{price:fmt$(txSettleMo(id))});
function txSettleB(n){if(txSettled(n.id))return btn(tr('peering_disputes.settle_stop'),'txSettle',{net:n.id,stop:1},'ghost sm');
  const q=txSettleQ(n);return q?btn(tr('peering_disputes.settle',{price:fmt$(q.mo)}),'txSettle',{net:n.id},'sm'):'';}

// What it wants, for the notice: the ratio (out:in) under its limit, or the traffic over its minimum.
function txWant(n,w){if(w==='fee'||w==='push')return w==='fee'?tr('paid_peering.want_fee'):tr('paid_peering.want_push');const c=txCond(n,txPniLit(n.id)),p=txPair(n);
  if(w==='ratio'&&txBalanced(n))return tr('cert.capped',{side:tr('cert.both'),ratio:txRat(p.ratio),limit:txRat(c.maxRatio)});
  return w==='ratio'?tr('peering_disputes.want_ratio',{r:txRat(c.maxRatio),now:txRat(txPolicyRatio(n,p))}):tr('peering_disputes.want_vol',{g:fmtG(c.minMbps/1000),now:fmtG(R?.demTo[n.id]||0)});}
// From txDay(): a dispute that starts or ends today says so (they fall between decision days, so nothing else has
// touched the entry yet), and a notice over the ratio or the volume that ends tomorrow is looked at once more: it said
// "unless". Sparse: only networks with an entry.
function txDisputeDay(d){for(const id in S.tx.m){const e=S.tx.m[id],n=NET[id];if(!n||!txDisW(e.gw))continue;
  if(e.gw==='ratio'&&e.ga>d){
    const over=txOverG(n);if(over>0)txRecordRatio(n,e,over);else txWithdraw(n,null,d);
  }else if(e.ga===d+1&&e.gw==='vol')txWithdraw(n,null,d);
  else if(e.ga===d)toast(tr('peering_disputes.depeered_you',{net:esc(netName(n)),date:dateStr(e.gu)}),'bad',[{l:tr('common.network_6974'),act:'netFocus',args:{id}}]);
  else if(e.gu===d&&!txDark(id)){txGrudgeEnd(id);toast(tr('peering_disputes.peace',{net:esc(netName(n))}),'good');}}}

// Why it will not peer (peerOk()): your depeer, or its dispute with the reason.
function txDarkWhy(id){const o=S.tx.ovr[id],e=txGrudge(id);
  return o&&o.k==='cut'?tr('peering_disputes.why_cut'):e?tr('net_ledger.grudge_until',{date:dateStr(e.gu),why:tr(TX_GWL[e.gw])}):'';}

/* ---------- your depeer and your exceptions ---------- */
// Networks you may depeer: they buy transit from someone (never a Tier 1, content or paid network), are not your
// customer, not already depeered, and reach you for free today (a session or a PNI).
const txDepKind=n=>!!(n&&!n.fed&&!txWall(n)&&n.up&&n.up.length&&n.type!=='t1'&&n.type!=='cdn'&&n.pol!=='paid'&&!merged(n.id));
const txDepCan=n=>txOn()&&txDepKind(n)&&!txCust(n.id)&&!txDark(n.id)&&txFreeOf(n.id);
// What a depeer would do, worked out as the policy preview does (txPrev()), plus its PNIs that go dark and whether it
// would hold a grudge (by txGrudgeStart()'s rule, after the mood falls).
function txDepPreview(id){const o=S.tx.ovr,had=o[id],v=txPrev(()=>{o[id]={k:'cut',d:S.day};},()=>{if(had)o[id]=had;else delete o[id];});
  v.pni=S.pni.filter(p=>p.net===id).length;v.grudge=txPers(id).k==='touchy'||txMd(id)+TX_MOOD.dep<-50;return v;}
function txDepModal(n,v){const nm=esc(netName(n));
  return `<div class="eyebrow">${tr('common.peering_policy')}</div><h2 style="font-size:26px">${tr('peering_disputes.depeer_net',{net:nm})}</h2>
  <div class="kv"><span>${tr('peering_desk.sessions_that_end')}</span><b>${v.end}</b></div>${v.pni?`<div class="kv"><span>${tr('peering_disputes.pnis_dark')}</span><b>${v.pni}</b></div>`:''}
  <div class="kv"><span>${tr('peering_disputes.to_transit')}</span><b>${fmtG(v.g)}</b></div>${v.mo!==null?`<div class="kv"><span>${tr('peering_desk.extra_transit_estimate')}</span><b>+${tr('common.price_mo',{price:fmt$(v.mo)})}</b></div>`:''}
  <p class="note">${v.grudge?tr('peering_disputes.dep_grudge_price',{net:nm}):tr('peering_disputes.dep_may_buy',{net:nm})}</p>
  <div class="btns">${btn(tr('peering_disputes.depeer'),'txDepeer',{net:n.id,ok:1},'pink')}${btn(tr('common.cancel'),'closeModal',{},'ghost')}</div>`;}
// The depeer itself: an exception, the mood and maybe a grudge, then it decides at once (a price hunter whose gain wins
// asks to buy the same day).
function txDepGo(n){const id=n.id;S.tx.ovr[id]={k:'cut',d:S.day};const g=txHurt(id,'dep');txDecide(n,S.day);
  const v={net:esc(netName(n))};toast(g?tr('peering_disputes.you_depeered_grudge',v):tr('peering_disputes.you_depeered',v),'');}
// Taking an exception back: a network let in goes back to what the policy says (and minds it), one you depeered peers
// again as the policy allows.
function txExceptOff(id){const o=S.tx.ovr[id];if(!o)return;delete S.tx.ovr[id];const nm=esc(netName(id));
  if(o.k==='peer'){txMood(id,'back');toast(tr('peering_disputes.let_in_back',{net:nm}),'');}else toast(tr('peering_disputes.cut_back',{net:nm}),'good');}
// Letting one network in that your policy turns away (requests do it when you say yes; the panel does it by hand, and
// not while its request to peer waits there with the same answer).
const txLetCan=n=>{if(!txOn()||!n||n.fed||txCust(n.id)||txDark(n.id)||S.tx.ovr[n.id]||!txLetNeed(n))return false;const a=txAskOf(n.id);return !(a&&a.k==='peer');};

/* ---------- what the panels show ---------- */
// The notice line in its panel (txSees()).
function txNoticeL(n){const e=txNotice(n.id);return txSettled(n.id)?`<br><b>${txSettleL(n.id)}</b>`:e?`<br><b>${tr('peering_disputes.notice_line',{date:dateStr(e.ga),want:txWant(n,e.gw)})}</b>`:'';}
// Your exception, with its day.
const txOvrL=o=>{const v={date:dateStr(o.d)};return o.k==='cut'?tr('peering_disputes.ovr_cut',v):tr('peering_disputes.ovr_peer',v);};
// Under its panel's "how they see you": your exception with its undo, or the depeer / let-in buttons. Room below, so
// the buttons stand clear of its request or the lines that follow.
function txDepB(n){if(!txOn()||!n||n.fed)return '';const o=S.tx.ovr[n.id],sp=' style="margin:0 0 8px"';
  if(o)return `<div class="meta"${sp}>${txOvrL(o)} ${btn(tr('peering_disputes.undo'),'txExcept',{net:n.id,clear:1},'ghost sm')}</div>`;
  const b=(txDepCan(n)?btn(tr('peering_disputes.depeer'),'txDepeer',{net:n.id},'ghost sm'):'')+(txLetCan(n)?btn(tr('peering_disputes.let_in'),'txExcept',{net:n.id},'ghost sm'):'')+txSettleB(n);
  return b?`<div class="btns"${sp}>${b}</div>`:'';}
// The mark on a PNI row: depeered by you, or in a dispute until a day.
function txPniTag(id){if(!txDark(id))return '';const e=txGrudge(id),o=S.tx.ovr[id];
  return ` <span class="tag restrictive">${o&&o.k==='cut'?tr('peering_disputes.tag_cut'):tr('peering_disputes.tag_until',{date:dateStr(e.gu)})}</span>`;}
