// The first payment is one month at the new rate. The budget only grows by the difference.
function waveQuote(l,i){
  const mo=Math.round(waveMo(l.km,l.sub,i)*(l.mult||1)),prior=l.mo||0;
  return {i,mo,prior,delta:mo-prior};
}
const deskSigned=n=>(n>0?'+':'')+fmt$(n);
const waveFees=q=>`${tr('desk.now')} ${fmt$(q.mo)} · ${tr('desk.rent')} ${deskSigned(q.delta)}`;
const deskWaveRoute=l=>cityName(l.a)+' ⇄ '+cityName(l.b);
const waveKey=(id,i)=>id+'|'+i;
function waveButton(l,q){
  const id=l.id,tier=q.i,key=waveKey(id,tier),large=q.mo>=S.cash*0.15,review=large&&UI.waveCheck===key;
  const label=`↑ ${LT[tier].n} <small>${waveFees(q)}</small>`;
  if(large&&!review)return btn(label+' ›','waveReview',{id,tier},'sm',S.cash<q.mo,tr('desk.verify'));
  const buy=btn(label,'upLink',{id,tier,quoted:q.mo,prior:q.prior},'sm',S.cash<q.mo);
  if(!review)return buy;
  return `<div class="wave-review"><b>${tr('desk.verify')}</b> · ${tr('common.cash')} ${fmt$(S.cash)} → ${fmt$(S.cash-q.mo)}
    <div class="btns">${btn(tr('common.cancel'),'waveReview',{id,tier},'ghost sm')}${buy}</div></div>`;
}
// Keep receipts out of the simulation and away from automatic orders. A purchase pins its row
// briefly even if it drops out of the filter. On reflow guard against a second tap in the same spot.
let WAVE_LAST=null,WAVE_TIMER=null;
const waveLast=()=>WAVE_LAST&&WAVE_LAST.s===S?WAVE_LAST:null;
function waveBefore(l){
  const d=$('dash'),rows=d.hidden?[]:[...d.querySelectorAll('#linksSec .ihit')];
  return {s:S,id:l.id,name:deskWaveRoute(l),cap:capOf(l),load:R.load[l.id]||0,served:R.served,
    index:rows.findIndex(x=>x.dataset.link===l.id),hot:new Set(S.links.filter(nocCongested).map(x=>x.id))};
}
function waveBought(l,q,r){
  const f=(u,c)=>c>0?pct(u/c):'—',near=S.links.filter(x=>x!==l&&!r.hot.has(x.id)&&
    (x.a===l.a||x.b===l.a||x.a===l.b||x.b===l.b)&&nocCongested(x));
  const spill=near.sort((a,b)=>R.load[b.id]/capOf(b)-R.load[a.id]/capOf(a))[0];
  const flow=R.served-r.served;
  const summary=`${esc(r.name)} · ${capName(l)} · ${f(r.load,r.cap)} → ${f(R.load[l.id]||0,capOf(l))}<br>${tr('common.cash')} −${fmt$(q.mo)} · ${tr('desk.rent')} ${deskSigned(q.delta)} · ${tr('common.traffic_now')} ${flow<0?'−':'+'}${fmtG(Math.abs(flow))}`+
    (spill?`<br>${tr('desk.nearby')} · ${esc(deskWaveRoute(spill))} (${pct(R.load[spill.id]/capOf(spill))})`:'');
  clearTimeout(WAVE_TIMER);
  const count=(waveLast()?.count||0)+1;
  const receipt=WAVE_LAST={s:S,id:l.id,summary,index:r.index,count,until:performance.now()+700};
  toast(`<b>${tr('desk.receipt')}</b><br>${summary}`,'good',count>=2?[{l:tr('desk.delegate'),act:'optxOpen',args:{wave:1}}]:[],{a:'link',v:l.id});
  if(r.index>=0)renderDash();
  // A dense dashboard can take longer than the entire guard to redraw.
  // Start the protected interval after the price buttons have moved.
  receipt.until=performance.now()+700;
  if(r.index<0)return;
  function release(){
    if(waveLast()!==receipt)return;
    if(pressing){WAVE_TIMER=setTimeout(release,120);return;}
    receipt.index=-1;
    if(!$('dash').hidden&&UI.dtab==='links')renderDash();
    receipt.until=performance.now()+650;
  }
  WAVE_TIMER=setTimeout(release,2800);
}
function wavePage(rows){
  const page=deskPage('links',rows,x=>x.id),r=waveLast();
  if(!r||r.index<0)return page;
  const i=page.findIndex(x=>x.id===r.id);
  if(i>=0)page.splice(i,1);
  page.splice(Math.min(page.length,r.index),0,{receipt:r});
  return page;
}
function waveReceipt(r){
  return `<div role="status" class="wave-receipt"><div class="grow"><b>${tr('desk.receipt')}</b><br>${r.summary}${r.count>=2?`<div class="btns">${btn(tr('desk.delegate'),'optxOpen',{wave:1},'sm')}</div>`:''}</div>${btn(tr('common.open'),'dashLink',{id:r.id},'ghost sm')}</div>`;
}
