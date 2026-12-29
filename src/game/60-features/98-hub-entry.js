// New networks can opt into progressive operations on the title screen. No
// saved contract depends on a gate remaining open after downsizing.
const HUB_LEVELS={tide:[4,4],market:[4,4],china:[4,4],clients:[8,10],group:[8,10],
  alliance:[8,10],capital:[8,10],plant:[8,10],long:[13,20],marine:[13,20],division:[19,40]};
function hubUnlocked(k){
  if(!hubEligible(S))return false;
  const gate=own(HUB_LEVELS,k)&&HUB_LEVELS[k];
  return S.mode==='sandbox'||!gate||S.lvl>=gate[0]||Object.keys(S.pops).length>=gate[1];
}
function hubUnlockNote(k){
  if(hubUnlocked(k)||!own(HUB_LEVELS,k))return '';
  const [level,n]=HUB_LEVELS[k];
  return tr('ops.unlock',{level,n});
}
function hubProgress(){
  if(!S.dynamic||S.hub||!hubUnlocked('tide')||chFrozen())return;
  if(opsStart(S.dynamic==='strict'))ntc('goal',tr('ops.first_peak'),'goal',[{l:hubLabel(),act:'hubOpen'}]);
}
const hubGrace=(s=S)=>s.hub?Math.max(0,s.hub.until-s.day):0;
function hubTransition(r,C){
  if(!hubGrace())return;
  // A legacy customer gets the cheaper of the old and new tariff for
  // their existing ports only. New ports, upgrades and new deals cost full price.
  const h=S.hub,prices=h.legacy,old=S.transit.filter(t=>own(prices,t.id)&&prices[t.id].tier===t.tier&&prices[t.id].n===(t.n||1));
  let credit=0;
  for(const t of old){
    const fee=transitMo(t,r.p95[t.id],r.txc?.[txKey(t)]||null);
    credit+=Math.max(0,fee-prices[t.id].fee);
  }
  r.graceCredit=Math.min(C.transit,credit);
  C.transit-=r.graceCredit;
}
function hubLegacy(s,raw){
  const legacy={};
  for(const t of s.transit){
    const q=raw?.[t.id];
    if(q&&typeof q==='object'&&Number.isFinite(q.fee)&&q.fee>=0&&q.tier===t.tier&&q.n===(t.n||1))
      legacy[t.id]={tier:t.tier,n:q.n,fee:q.fee};
  }
  return legacy;
}
function hubActivateLegacy(){
  const h=S.hub;
  h.until=S.day+90;
  for(const t of S.transit){
    h.legacy[t.id]={tier:t.tier,n:t.n||1,fee:transitMo(t,R.p95[t.id]||0,R.txc?.[txKey(t)]||null)};
  }
}
