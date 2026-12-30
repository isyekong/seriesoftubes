// One regional bid editor, reused by a customer marker, the inspector and the
// market page. An order key includes its region. The ASN never carries a price.
const omStageLabel=k=>({
  trial:tr('ops.client.trial'),renew:tr('ops.client.renew'),shrink:tr('ops.client.shrink'),
  lost:tr('ops.client.lost'),return:tr('ops.client.return'),locked:tr('ops.client.locked')
})[k]||tr('ops.client.trial');
const omScoreTerms=()=>({
  price:tr('ops.sale.price'),quality:tr('ops.client.quality'),trust:tr('ops.client.trust'),
  loss:tr('ops.client.loss'),coverage:tr('ops.client.coverage'),cache:tr('common.caches'),
  lat:tr('ops.client.lat'),jitter:tr('ops.client.jitter'),diverse:tr('ops.sale.dual'),pni:'PNI',
  capacity:tr('common.capacity'),withdraw:tr('ops.client.missed'),ok:tr('ops.client.awarded')
});
const omClientArea=o=>REG[o.area]||o.area||'';
const omClientKey=o=>o.key||o.t;
function omChooseLot(o,offer){
  const ui=omView(),b=o.b;
  ui.account=omClientKey(o);ui.clientTab='tender';
  if(b){
    ui.request=OM_SIZES.find(n=>n>=b.g)||OM_SIZES.at(-1);
    ui.service=omClientLevel(b);ui.term=omClientTerm(b);ui.renew=!!b.auto;
    const delta=n=>Math.abs(omBidDraft(o,{...ui,bid:n}).rate-b.rate);
    ui.bid=omPolicy().map(([n])=>n).sort((x,y)=>delta(x)-delta(y))[0];
  }
  if(offer&&omPolicy().some(([n])=>n===offer.bid)){
    if(OM_SIZES.includes(offer.request))ui.request=offer.request;
    ui.bid=offer.bid;ui.service=omClientLevel(offer);ui.term=omClientTerm(offer);
  }
}
function omClientCities(o){
  if(o.cities?.length)return o.cities;
  return o.k.split('|');
}
function omClientLabel(o){
  const id=o.net||OM_PARTNER[o.t],net=NET[id];
  const actor=net?netName(id)+' · AS'+net.asn:omName(o.t);
  return esc(actor)+' · '+esc(omClientArea(o));
}
function omClientView(key,value,label,cls='sm',extra={}){
  return opsBtn(label,'marketDraft',{key,v:value,...extra},cls);
}
function omClientDesk(ui){
  const views={tender:tr('ops.client.bid'),report:tr('ops.client.results'),major:tr('ops.client.major')};
  const tab=own(views,ui.clientTab)?ui.clientTab:'tender';
  return `<div class="hub-actions hub-sections">${Object.entries(views).map(([k,n])=>omClientView('clientTab',k,n,tab===k?'sm sun':'sm ghost')).join('')}
    ${opsBtn(tr('ops.client.map'),'atlasMap',{layer:'clients'},'sm ghost')}</div>`+
    (tab==='major'?omMajorPanel():tab==='report'?omReport(ui):omTender(ui));
}
function omClientSplit(o){
  return `<div class="hub-actions">${omClientCities(o).map((c,i)=>opsBtn('📍 '+esc(cityName(c))+
    (o.cityPool?' · '+fmtG(o.cityPool[i]||0):''),'focus',{city:c},'sm ghost')).join('')}</div>`;
}
function omClientScore(a){
  const labels=omScoreTerms(),parts=a.parts||{};
  const rows=Object.entries(parts).filter(([k,v])=>own(labels,k)&&Number.isFinite(v)).sort((l,r)=>l[1]-r[1]);
  if(!rows.length)return '';
  return `<details><summary>${tr('ops.client.score')} · ${(a.score??rows.reduce((s,[,v])=>s+v,0)).toFixed(2)}</summary>
    ${rows.map(([k,v])=>hubKv(labels[k],(v>0?'+':'')+v.toFixed(2))).join('')}</details>`;
}
function omTender(ui){
  const m=S.hub.market,q=omTarget(S.day,m),lots=omLots(omRoutes(R,true));
  if(!lots.length)return omEmpty()+omContracts();
  const o=lots.find(x=>omClientKey(x)===ui.account)||lots[0],v=o.v,key=omClientKey(o),id=o.net||OM_PARTNER[o.t];
  const termsByIndustry={
    short_video:['cache','loss'],video:['cache','coverage'],live:['pni','jitter'],game:['lat','jitter'],
    ai:['capacity','price'],finance:['diverse','jitter'],office:['coverage','trust'],cloud:['diverse','coverage'],
    update:['cache','price'],backup:['quality','price']
  };
  const score=omScoreTerms(),goals=(termsByIndustry[o.t]||[]).map(k=>score[k]).join(' · ');
  const selected=lots.map(x=>[omClientKey(x),omName(x.t)+(x.b?' ✓':'')+' · '+omClientArea(x)+' · '+omCorridor(x.k)]);
  const pending=o.b?hubKv(tr('ops.client.pending'),fmtG(o.b.g)+' · '+omRate(o.b.rate))+
    `<div class="hub-actions">${opsBtn(tr('ops.client.withdraw'),'marketWithdraw',{t:key,stamp:omBidStamp(key,o.b)},'sm ghost')}</div>`:'';
  const profile=`<section class="hub-card">
    ${opsSelect(tr('ops.map.key_accounts'),'marketDraft',{key:'account'},selected,key)}
    <h3>${esc(omName(o.t))} · ${omStageLabel(o.stage)}</h3>
    <div class="hub-meta">${omClientLabel(o)}</div>
    <b>${goals}</b>
    ${hubKv(tr('ops.client.due'),omQLabel(q)+' · '+dateStr(omStart(q)-1))}
    ${hubKv(tr('ops.client.trust'),pct(txDeliveryTrust(id)))}
    ${hubKv(tr('ops.client.pool'),fmtG(o.pool||0))}
    ${o.major?hubKv(tr('ops.client.locked'),fmtG(o.major)):''}
    ${o.old?hubKv(tr('ops.client.holding'),fmtG(o.old.g)):''}
    ${omClientSplit(o)}${pending}
  </section>`;
  if(!v?.base)return profile+omEmpty()+omContracts();
  const b=omBidDraft(o,ui),a=omAward(o,b);
  const locked=o.locked;
  const why=omScoreTerms()[a.why];
  const terms=hubUnlocked('long')?OM_TERMS:[1];
  const blocked=ui.service==='protected'&&!omProtect(v).guard;
  const services=[['standard',tr('ops.client.standard')],['premium',tr('ops.sale.low')],['protected',tr('ops.sale.dual')]];
  return `<div class="hub-grid">${profile}<section class="hub-card">
    ${hubKv(esc(omCorridor(o.k)),fmtG(v.spare))}
    ${hubKv(tr('ops.sale.price'),omRate(o.street))}
    ${locked?hubKv(tr('ops.client.locked'),dateStr(o.old.until-1)):`
      <div class="hub-actions">
        ${omOpt('request',tr('ops.client.limit'),omSizeOptions(),ui)}
        ${omOpt('bid',tr('ops.client.price'),omPolicy(),ui)}
        ${omOpt('service','SLA',services,ui)}
        ${omOpt('term',tr('ops.client.term'),terms.map(n=>[n,(LANG==='zh'?n+' 个季度':n+' Q')+(n===4?' −6%':n===8?' −12%':'')]),ui)}
      </div>
      ${omOpt('renew',tr('ops.client.renew'),[['0',tr('ops.client.manual')],['1',tr('ops.policy.renew')]],{renew:+!!ui.renew})}
      ${ui.renew?hubKv(tr('ops.policy.rules'),opsPolicy().margin+'% · '+S.hub.market.reserve+'%'):''}
      ${hubKv(tr('ux.client_est_award',{rate:omRate(b.rate)}),tr('ux.client_est_val',{g:fmtG(a.g),share:pct(a.g/Math.max(1,o.pool))}))}
      ${hubKv(tr('ops.sale.net'),hubMo(a.g*(b.rate-o.z.unit-(v.lineRate||0))))}
      ${why&&a.why!=='ok'?`<div class="hub-meta">${tr('ops.client.driver')} · ${why}</div>`:''}
      ${omClientScore(a)}
      ${blocked?'<small class="hub-meta">'+omFail().diverse+'</small>':''}
      <div class="hub-actions">${opsBtn(o.b?tr('ops.client.revise'):tr('ops.client.submit'),'marketBid',{t:key,stamp:omBidStamp(key,b)},'pink sm',blocked||!o.pool||b.term>1&&!hubUnlocked('long'))}</div>`}
    </section></div>${omContracts()}`;
}
