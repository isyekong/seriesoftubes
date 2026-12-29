// The optical team and the quote sheet walk the same eligible leases in the same order.
// Pricing stays lazy: a preceding purchase can change which wave sizes are available.
function* deskWaveOrders(ahead=1){
  if(modeOn('autarky'))return;
  const at=opsP('waveup','at')/100,glass=new Set(S.links.filter(l=>l.kind==='df').map(edgeKey));
  for(const l of S.links.slice()){
    if(l.kind!=='wave'||l.fwv||linkDown(l))continue;
    const cap=capOf(l);
    if(!(cap>0)||(R.load[l.id]||0)*ahead<cap*at||cktFull(l,at))continue;
    if(glass.has(edgeKey(l))){yield {l,why:tr('common.dark_fiber')};continue;}
    let i=l.tier+1;
    while(LT[i]&&(subWaveWhy(i,l.km,l.sub)||soldOut(l.a,l.b,i,l.cable,l.cnProv)||!waveOk(l.a,l.b,i)))i++;
    yield LT[i]?{l,q:waveQuote(l,i)}:{l,why:tr('common.capacity')};
  }
}
function deskOrderPlan(){
  const cap=opsCap('waveup'),spent=S.ops.mon===monthIdx(S.day+1)?S.ops.spent.waveup||0:0;
  let cost=0,delta=0;const jobs=[],skips=[];
  for(const {l,q,why} of deskWaveOrders()){
    let skip=why;
    if(!skip&&cap&&spent+cost+q.mo>cap)skip=tr('ops.budget');
    if(!skip&&S.cash-cost-q.mo<S.ops.floor)skip=tr('common.cash');
    if(!skip&&chFrozen())skip=tr('common.change_freeze');
    if(skip){skips.push({l,skip});continue;}
    cost+=q.mo;delta+=q.delta;jobs.push({l,q});
  }
  return {cap,spent,cost,delta,jobs,skips};
}
function deskWavePlanHtml(){
  const p=deskOrderPlan();
  return `<div class="desk-estimate"><b>${tr('desk.preview')} · ${p.jobs.length}</b>
    <div class="meta">${waveFees({mo:p.cost,delta:p.delta})} · ${tr('ops.budget')} ${opsCapName('waveup',p.cap)}</div>
    <details><summary>${tr('desk.skipped')} ${p.skips.length} · ${tr('common.links')}</summary><div class="desk-days">
      ${p.jobs.map(({l,q})=>`<div class="meta">${esc(deskWaveRoute(l))} · ${LT[q.i].n} · ${waveFees(q)}</div>`).join('')}
      ${p.skips.map(({l,skip})=>`<div class="meta">${esc(deskWaveRoute(l))} · ${tr('desk.skipped')} · ${esc(skip)}</div>`).join('')}
    </div></details></div>`;
}
function deskWaveLog(log){
  const lines=[];
  for(const e of log){
    for(const r of e.waves||[])lines.push(`${dateStr(e.d)} · ${esc(deskWaveRoute(r))} · ${LT[r.tier].n} · ${waveFees(r)}`);
    if(e.waveSkip)lines.push(`${dateStr(e.d)} · ${tr('desk.skipped')} ${e.waveSkip} · ${tr('ops.budget')} / ${tr('common.capacity')}`);
  }
  return lines.length?`<details class="desk-estimate"><summary>${tr('desk.delegate')} · ${tr('common.costs')}</summary><div class="desk-days">${lines.map(v=>`<div class="meta">${v}</div>`).join('')}</div></details>`:'';
}
