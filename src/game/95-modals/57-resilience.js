const LAB_NAMES={
  cores:N_('ops.lab.cores'),
  ix:N_('ops.lab.ix'),
  landing:N_('ops.lab.landing'),
  metro:N_('ops.lab.metro'),
  pair:N_('ops.lab.pair'),
  power:N_('ops.lab.power'),
  red:N_('ops.lab.red'),
  region:N_('ops.lab.region'),
  single:N_('ops.lab.single'),
  transit:N_('ops.lab.transit'),
  video:N_('ops.lab.video'),
};
function labPanel(d){
  const buttons=LAB_KINDS.map(k=>opsBtn(tr(LAB_NAMES[k]),'stress',{k},d.trial?.k===k?'sun sm':'ghost sm')).join('');
  const a=d.trial,prior=d.previous;
  let html='';
  if(a){
    const delta=prior&&prior.exposure&&a.exposure?
      hubKv(tr('ops.lab.previous'),pct(prior.retained)+' → '+pct(a.retained))+
      hubKv(tr('ops.lab.loss'),fmt$(prior.dayLoss)+' → '+fmt$(a.dayLoss))+
      hubKv(tr('ops.lab.spend'),hubMo(a.cost-prior.cost)):'';
    const landing=a.shared.slice(0,5).map(([c,n])=>opsBtn(hubEscCity(c)+' × '+n,'stress',{k:'landing',target:c},'ghost sm')).join('');
    const options=a.scores.map(([c,g])=>opsBtn('📍 '+hubEscCity(c)+' −'+fmtG(g),'focus',{city:c},'ghost sm')).join('');
    const span=a.weak;
    html='<div role="status"><h4>'+tr(LAB_NAMES[a.k])+' · '+hubDate(a.d)+'</h4>'+
      (a.exposure?hubKv(tr('ops.lab.retain'),a.grade+' · '+pct(a.retained))+
       hubKv(tr('ops.lab.loss'),fmt$(a.dayLoss))+
       hubKv(tr('ops.lab.gap'),fmtG(a.missing))+
       hubKv(tr('ops.lab.contracts'),String(a.affected.length))+
       (span?hubKv(esc(omCorridor(span.k)),pct(span.before)+' → '+pct(span.u)):'')+
       '<p class="hub-meta">'+esc(tr(MK_FIX[a.fix]))+'</p>'+delta:
       '<p>'+tr('ops.lab.clear')+'</p>')+
      (landing?'<p>'+tr('ops.lab.shared')+'</p><div class="hub-actions">'+landing+'</div>':'')+
      '<div class="hub-actions">'+options+
      (a.exposure?opsBtn(tr('ops.lab.map'),'labMap',{},'pink sm'):'')+
      opsBtn(tr('ops.lab.again'),'stress',{k:a.k,target:a.target},'ghost sm')+'</div></div>';
  }
  return '<details class="hub-card lab-drawer"'+(a?' open':'')+'><summary>🧪 '+tr('ops.lab.title')+' · <span class="hub-meta">'+tr('ux.lab_sandbox_tag')+'</span></summary><p class="hub-meta">'+tr('ops.lab.intro')+
    '</p><div class="hub-actions">'+buttons+'</div>'+html+'</details>';
}
