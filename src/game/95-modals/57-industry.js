const INDUSTRY_HINTS={
  backup:N_('ops.industry.hint_backup'),
  colo:N_('ops.industry.hint_colo'),
  exchange:N_('ops.industry.hint_exchange'),
  exclusive:N_('ops.industry.hint_exclusive'),
  sea:N_('ops.industry.hint_sea'),
  strategic:N_('ops.industry.hint_strategic'),
  term:N_('ops.industry.hint_term'),
};
function industryTitle(k){
  return {strategic:tr('ops.industry.strategic'),exclusive:tr('ops.industry.exclusive'),
    exchange:tr('ops.industry.exchange'),colo:tr('ops.industry.colo'),term:tr('ops.industry.term'),
    backup:tr('ops.industry.backup'),sea:tr('ops.industry.sea')}[k];
}
function industryTier(c){
  return [tr('ops.industry.local_tier'),tr('ops.industry.regional'),
    tr('ops.industry.international'),tr('ops.industry.global')][industryRank(c)];
}
function industryCard(c){
  const n=S.hub.industry,z=industryLocation(c),v=industryCity(c,R),total=industryTotals();
  const local=n.firms.filter(x=>x.c===c).reduce((s,x)=>s+x.base+x.extra,0);
  const past=n.log.filter(x=>x.a===c||x.c===c).slice(0,4);
  return `<div class="hub-row"><h3>${hubEscCity(c)} · ${industryTier(c)}</h3>
    <b>${pct(z?.score||0)} → ${pct(v.target)}</b></div>
    ${hubKv(tr('ops.industry.enterprise'),fmtG(local))}
    ${hubKv(tr('ops.industry.factors'),fmtG(v.capacity)+' · '+fmtG(v.ix)+' · '+fmtG(v.sea))}
    ${hubKv(tr('ops.industry.power'),v.room+' · ×'+v.cost.toFixed(2))}
    ${hubKv(tr('ops.industry.service'),pct(v.congestion)+' · '+pct(v.quality))}
    <p class="hub-meta">${tr('ops.industry.build')}</p>
    ${hubKv(tr('ops.industry.sources'),fmtG(total.base)+' + '+fmtG(total.growth))}
    ${past.map(x=>hubKv(hubEscCity(x.a)+' → '+hubEscCity(x.c),fmtG(x.g)+' · '+dateStr(x.d))).join('')}`;
}
function industryOffer(v){
  const o=industryOptions(v),q=industryQuote(v,o),pick=(k,label,list,value)=>opsSelect(label,'industryPick',{k},list,value);
  const names=o.nets.map(net=>[net,netName(net)+' · '+pct(txDeliveryTrust(net))]);
  const routes=paths=>paths.map(x=>[x.to,cityName(x.to)+' · '+fmtG(x.sale)]);
  return `<div class="hub-actions">
    ${names.length?pick('net',tr('ops.industry.partner'),names,o.net):''}
    ${pick('kind',tr('ops.industry.agreement'),INDUSTRY_KINDS.map(k=>[k,industryTitle(k)]),v.kind)}
    ${industryCircuit(v.kind)&&o.b?pick('b',tr('ops.industry.give'),routes(o.paths),o.b.to):''}
    ${industryReturn(v.kind)&&o.via?pick('via',tr('ops.industry.receive'),routes(o.back),o.via.to):''}
    ${pick('g',tr('ops.sale.firm'),[10,40,100].map(g=>[g,fmtG(g)]),v.g)}</div>
    <p class="hub-meta">${tr(INDUSTRY_HINTS[v.kind])}</p>
    ${q.x?hubKv(tr('ops.industry.agreement'),industryPeriod(v.kind)+' '+tr('ops.map.days')+' · '+industryPrice(q.x)):''}
    ${q.reason?`<p class="why">${q.reason}</p>`:''}
    ${q.x?opsBtn(tr('ops.industry.sign')+' · '+fmt$(q.fee),'industrySign',{ticket:q.ticket},'sm pink',!!q.reason):''}`;
}
function industryPrice(x){
  const base=x.rate*x.g;
  const cap=x.kind==='sea'||x.kind==='exchange'?0:x.kind==='colo'?Math.min(base,popMo(x.a)*.4):base;
  const fixed=x.kind==='sea'?.13:x.kind==='exchange'?.08:x.kind==='backup'?.1:.23;
  return '≤ '+hubMo(cap)+' − '+hubMo(Math.round(base*fixed));
}
function industryActivePanel(x){
  const q=industryBill(x,R),fee=industryPenalty(x);
  return `<div class="hub-row"><b>${esc(netName(x.net))} · ${industryTitle(x.kind)}</b><span>${dateStr(x.until-1)}</span></div>
    ${hubKv([x.a,x.b].filter(Boolean).map(hubEscCity).join(' → '),fmtG(x.g)+' · '+pct(q.service))}
    ${x.via?hubKv(tr('ops.industry.receive')+' · '+hubEscCity(x.via),fmtG(x.support&&(x.kind==='exchange'||x.surge)?x.g:0)):''}
    ${hubKv(tr('ops.ma.margin'),hubMo(q.income-q.cost))}
    ${opsBtn(tr('ops.industry.exit')+' · '+fmt$(fee),'industryExit',{net:x.net,start:x.start,fee},'sm ghost',S.cash<fee)}`;
}
function industryPanel(c=''){
  if(!opsOn())return '';
  const n=S.hub.industry,v=industryView(),allowed=hubUnlocked('division');
  if(!allowed&&!n.pacts.length)return '';
  const cities=Object.keys(S.pops).filter(a=>!isNoTransit(a)).sort((a,b)=>(industryLocation(b)?.score||0)-(industryLocation(a)?.score||0));
  if(c&&cities.includes(c))v.a=c;
  if(!cities.includes(v.a))v.a=cities[0];
  const list=n.pacts.filter(x=>industryActive(x)&&(!c||x.a===c));
  return `<section class="hub-card">
    <h3>${tr('ops.industry.title')}</h3>
    ${!c&&v.a?opsSelect(tr('ops.industry.enterprise'),'industryPick',{k:'a'},cities.map(a=>[a,cityName(a)+' · '+industryTier(a)]),v.a):''}
    ${v.a?industryCard(v.a):''}
    ${allowed&&v.a?industryOffer(v):''}
    ${list.map(industryActivePanel).join('')}</section>`;
}
