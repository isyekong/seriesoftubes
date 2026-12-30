const hubEscCity=c=>esc(cityName(c));
const hubPath=p=>p.map(hubEscCity).join(' → ');
const hubMaturity=()=>hubReady()?'':`<p class="note">${tr('ops.extra.capital_projects_open_at_level_8_or_ten_s')}</p>`;
const hubGB=(v=hubSizes)=>v.map(x=>[x,fmtG(x)]);
const hubDate=d=>esc(dateStr(d));
function hubGroupPanel(tab){
  if(tab==='atlas')return hubAtlas();
  if(tab==='plant')return hubEngineering();
  if(tab==='alliance')return hubJointPanel();
  const g=hubG(),q=hubTerms(),u=hubDraft(),b=R.hubMoney?.group;
  const tips={
    core:tr('ops.unit.international'),
    access:tr('ops.extra.home_traffic_peaks_in_the_evening_and_nee'),
    edge:tr('ops.unit.cache'),
    glass:tr('ops.extra.requires_lit_fibre_on_the_span_cloud_prov'),
    compute:tr('ops.unit.resident'),
    fast:tr('ops.extra.traffic_over_the_latency_target_earns_onl')
  };
  const options=Object.keys(HUB_UNITS).filter(k=>k===hubMainUnit()||hubUnlocked('division')).map(k=>[k,hubUnit(k)+(k===hubMainUnit()?' ★':'')]);
  return `<div class="hub-stats">${hubStat(tr('ops.extra.group_margin'),hubMo((b?.income||0)-(b?.cost||0)))}
    ${hubStat(tr('ops.map.divisions'),g.units.length+'/6')} ${hubStat(tr('ops.extra.integrations'),g.wins)}</div>
    ${hubMaturity()}
    ${hubTakeoverPanel()}
    ${divisionBudget()||'<p class=hub-meta>'+esc(hubUnlockNote('division'))+'</p>'}
    <section class="hub-card"><h3>${tr('ops.map.open_a_division')}</h3>
    <p class="hub-meta">${tr('ops.map.one_division_per_sector_your_special')}</p>
    <div class="hub-actions">${opsSelect(tr('ops.extra.sector'),'unitKind',{},options,u.unit)}
      ${q.v?opsSelect(tr('ops.extra.span'),'unitPair',{},q.eligible.map(v=>[v.k,omCorridor(v.k)]),q.v.k):''}
      ${opsSelect(tr('ops.extra.commit'),'unitG',{},hubGB(),u.g)}</div>
    <p>${tips[u.unit]}</p>
    ${q.v?`${hubKv(tr('ops.extra.headroom'),fmtG(q.v.spare))} ${hubKv(tr('ops.extra.full_income_operating_cost'),hubMo(q.price)+' / '+hubMo(q.cost))}
      ${q.k==='fast'?hubKv(tr('ops.extra.latency_budget'),latMaxOf(q.a,q.b)+' ms'):''}
      ${opsBtn(tr('ops.extra.invest')+fmt$(q.setup),'openUnit',{pair:q.v.k,k:q.k,g:q.g},'pink',!q.ok)}
      ${q.ok?'':`<small>${q.existing?tr('ops.extra.already_established'):q.g>q.v.spare?tr('ops.extra.reduce_the_commitment_or_expand_first'):S.cash<q.setup?tr('ops.extra.insufficient_cash'):''}</small>`}`:
        `<p>${tr('ops.extra.connect_two_sites_with_an_eligible_span_f')}</p>`}</section>
    <div class="hub-grid">${g.units.map(x=>{const l=hubUnitLedger(x,R);return `<section class="hub-card"><h3>${hubUnit(x.k)} · ${fmtG(x.g)}</h3>${hubPath([x.a,x.b])}
      ${hubKv(tr('ops.extra.delivery'),pct(l.service))} ${hubKv(tr('ops.extra.margin_3'),fmt$(l.income-l.cost))}
      ${hubKv(tr('ops.extra.cash_flow_to_date'),fmt$(x.cash))}
      ${S.day-x.since<90?`<small>${tr('ops.extra.exit_available')} ${hubDate(x.since+90)}</small>`:opsBtn(tr('ops.extra.wind_down'),'closeUnit',{k:x.k})}</section>`;}).join('')}</div>`;
}
function hubTakeoverPanel(c){
  const g=hubG(),j=g.job,n=g.last;
  let h=n?`<p>${tr('ops.extra.latest_integration')} · ${hubDate(n.d)} · ${tr('ops.extra.retained')} ${n.kept}/${n.n} · ${fmt$(n.cash)}</p>`:'';
  const fresh=maPanel(c);
  if(j){
    const l=hubJobLedger(j,R),age=S.day-j.start;
    h+=`<h3>${hubEscCity(j.home)} · ${age>=90?tr('ops.extra.operating'):tr('ops.extra.migration_2')}</h3>
      ${hubKv(age>=90?tr('ops.extra.term_ends'):tr('ops.extra.review'),hubDate(j.start+(age>=90?455:90)))}
      ${hubKv(tr('ops.extra.margin_3'),fmt$(l.income-l.cost))}
      ${age<90?`<p class="hub-meta">${tr('ops.extra.one_site_per_7_days_release_overlap_lease')}</p>`:''}
      ${l.rows.map(({x,supplied,lease})=>{
        const ready=j.next<=S.day&&hubCanRun(j.home,x.c,j.k);
        const cut=keep=>opsBtn(keep?tr('ops.extra.dual_run'):tr('ops.extra.cut_over'),'cutover',{c:x.c,keep},'sm',!ready);
        return `<div class="hub-item">${hubKv(hubEscCity(x.c)+' · '+fmtG(x.g),x.at==null?tr('ops.extra.pending'):pct(supplied))}
          ${hubKv(tr('ops.extra.term_quality'),x.days?pct(x.score/x.days):'—')}
          <div class="hub-actions">${x.at===null?cut(false)+(lease?cut(true):'')+(j.next>S.day?hubDate(j.next):''):lease?opsBtn(tr('ops.extra.release_lease'),'release',{c:x.c}):''}
          ${opsBtn(tr('ops.extra.inspect'),'focus',{city:x.c},'ghost sm')}</div></div>`;
      }).join('')}`;
  }
  return fresh+(!h?'':`<section class="hub-banner"><small>${tr('ops.extra.90_day_network_takeover')}</small>${h}</section>`);
}
function hubJointPanel(){
  const g=hubG(),q=hubJointDraft(),u=hubDraft(),j=g.bid;
  const pick=(label,i,L)=>opsSelect(label,'bidCity',{i},L.map(c=>[c,cityName(c)]),q.p[i]);
  let h='';
  if(j){
    const l=hubBidLedger(j,R);
    h=`<h3>${hubPath(j.p)}</h3>
      ${hubKv(tr('ops.extra.days_delivered'),j.days+'/90')} ${hubKv(tr('ops.extra.sla'),j.days?pct(j.score/j.days):'—')}
      ${hubKv(tr('ops.extra.latency_target'),(Number.isFinite(l.ms)?l.ms.toFixed(1):'—')+' / '+l.lat.toFixed(1)+' ms')}
      ${hubKv(tr('ops.extra.margin_3'),hubMo(l.income-l.cost))}
      ${[0,1].map(i=>hubKv(hubPath(j.p.slice(i,i+2)),fmtG(R.l2['joint'+i]||0)+' / '+fmtG(j.g))).join('')}
      ${hubKv(tr('ops.extra.partner_waves_rescues'),l.partners+' / '+l.npc)}`;
  }else if(q){
    h=`<h3>${tr('ops.extra.inter_regional_trading_circuit_90_days')}</h3>
      <div class="hub-actions">${pick(tr('ops.p_g'),0,q.outer)} ${pick(tr('ops.extra.via'),1,q.nodes)} ${pick(tr('optical_grid.to'),2,q.outer.filter(c=>c!==q.p[0]))}
      ${opsSelect(tr('ops.extra.capacity'),'bidG',{},hubGB(),u.bw)}</div>
      ${hubKv(tr('ops.extra.combined_latency_budget'),q.lat.toFixed(1)+' ms')}
      ${hubKv(tr('ops.extra.after_reserves'),fmtG(Math.max(0,q.limit)))}
      ${hubKv(tr('ops.extra.full_monthly_revenue'),fmt$(q.price))}
      <p>${tr('ops.extra.base_cost_37_of_revenue_standby_cover_cos')}</p>
      <div class="hub-actions">${opsBtn((u.rescue?'✓ ':'')+tr('ops.extra.backup_carrier'),'bidBackup')}
      ${opsBtn(tr('ops.extra.accept_circuit'),'joint',{p:q.p.join('|'),g:q.g},'pink',!hubReady()||!(q.limit>=q.g)||!!chFrozen())}</div>`;
  }else h=tr('ops.extra.connect_three_sites_over_two_spans');
  const mpOn=!!(S.fed&&S.fed.on);
  return `${hubMaturity()}<section class="hub-banner">${h}</section>
    <section class="hub-card"><h3>${tr('ops.extra.partner_networks')}</h3>
    <p>${tr('ops.extra.lease_a_leg_from_a_player_or_build_both_t')}</p>
    ${hubKv(tr('ops.extra.passed'),g.bids)}
    ${g.lastBid?hubKv(hubDate(g.lastBid.d),pct(g.lastBid.q)+' · '+g.lastBid.partners+tr('ops.extra.partner_days')):''}
    ${mpOn?`<div class="hub-actions">${opsBtn(tr('ops.extra.lobby'),'lobby',{},'ghost sm')} ${opsBtn(tr('world.alliances'),'league',{},'ghost sm')}</div>`:`<p class="hub-meta">${tr('ux.joint_solo_note')}</p>`}</section>`;
}
