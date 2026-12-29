const TECH_LABELS={
  budget:N_('ops.tech.budget'),
  cancel:N_('ops.tech.cancel'),
  empty:N_('ops.tech.empty'),
  extend:N_('ops.tech.extend'),
  extend_hint:N_('ops.tech.extend_hint'),
  limit:N_('ops.tech.limit'),
  liquid:N_('ops.tech.liquid'),
  liquid_hint:N_('ops.tech.liquid_hint'),
  net:N_('ops.tech.net'),
  optic:N_('ops.tech.optic'),
  optic_hint:N_('ops.tech.optic_hint'),
  payback:N_('ops.tech.payback'),
  renew:N_('ops.tech.renew'),
  renew_hint:N_('ops.tech.renew_hint'),
  replace:N_('ops.tech.replace'),
  replace_hint:N_('ops.tech.replace_hint'),
  rollback:N_('ops.tech.rollback'),
  router:N_('ops.tech.router'),
  router_hint:N_('ops.tech.router_hint'),
  sdm:N_('ops.tech.sdm'),
  sdm_hint:N_('ops.tech.sdm_hint'),
  smart:N_('ops.tech.smart'),
  smart_hint:N_('ops.tech.smart_hint'),
  stage0:N_('ops.tech.stage0'),
  stage1:N_('ops.tech.stage1'),
  stage2:N_('ops.tech.stage2'),
  stage3:N_('ops.tech.stage3'),
  stage4:N_('ops.tech.stage4'),
};
// One rollout card: select a technology and a region, then act on all eligible
// equipment or on a single row. The preview token binds the click to that quote.
const techText=k=>tr(TECH_LABELS[k]);
function techName(k,id){
  if(!techLine(k))return own(CITY,id)?hubEscCity(id):'—';
  const l=S.links.find(l=>String(l.id)===id);
  return l?hubEscCity(l.a)+' → '+hubEscCity(l.b):'—';
}
function techPayback(price,save){
  return techText('payback')+' '+(save>0?tr('ops.tech.months',{n:Math.ceil(price/save)}):'—');
}
function techPlanView(a,b){
  const k=b?.k||a.k,reg=b?.region||a.region;
  if(b){
    const head=b.queue[0],q=techPreview(k,reg,head.id)[0];
    const running=b.start>=0;
    const detail=b.reason?techText(b.reason):running&&q?dateStr(b.start+q.days):'';
    return `<h4>${techText(k)} · ${REG[reg]||tr('common.all_cities')} · ${b.count}/${b.count+b.queue.length}</h4>
      ${hubKv(techName(k,head.id),fmt$(head.price)+' '+(b.paid?'✓':''))}
      <p role="status">${b.paused?'⏸ ':running?'⚙️ ':''}${detail}</p>
      <div class="hub-actions">${opsBtn(tr(b.paused?'common.resume':'common.pause'),'techPause')}
      ${b.reason==='rollback'?opsBtn(tr('architect.skip'),'techSkip'):''}
      ${opsBtn(tr('common.cancel'),'techAbort',{},'ghost sm')}</div><small>${techText('cancel')}</small>`;
  }
  const rows=techPreview(k,reg),n=rows.length;
  const filters=`<div class="hub-actions">${opsSelect(tr('common.type'),'techSelect',{key:'k'},TECH_WAYS.map(x=>[x,techText(x)]),k)}
    ${opsSelect(tr('fedui.region'),'techSelect',{key:'region'},[['*',tr('common.all_cities')],...Object.entries(REG)],reg)}</div>`;
  const notes='<p>'+techText(k+'_hint')+'</p>';
  if(!n)return filters+notes+'<small>'+techText('empty')+'</small>';
  const total=rows.reduce((v,q)=>v+q.price,0),save=rows.reduce((v,q)=>v+q.save,0);
  const page=Math.min(a.page,Math.ceil(n/5)-1),days=rows.reduce((v,q)=>v+q.days+1,0);
  const action=(list,id)=>opsBtn(tr('ops.map.upgrade')+(id==null?' × '+n:''),'techStart',
    {k,id,region:reg,token:techManifest(list)},id==null?'pink sm':'sm');
  const stat=hubStat(tr('common.cost'),fmt$(total))+hubStat(techText('net'),hubMo(save))+hubStat(tr('common.time'),trn('fedplay.n_days',days,{n:days}));
  const hint=rows.some(q=>q.price>S.hub.tech.budget)?techText('limit'):'';
  return filters+notes+`<div class="hub-stats">${stat}</div>
    ${hubKv(techPayback(total,save),action(rows))}
    ${hint?'<p class="why">'+hint+'</p>':''}
    ${rows.slice(page*5,page*5+5).map(q=>{
      const detail=q.model!=null?esc(RG[q.model].n):'';
      const from=q.from&&q.from!==q.to?q.from+' → '+q.to:'';
      const life=q.fee==null?'':techText('stage'+q.stage)+' '+hubMo(q.fee);
      const tags=[life,from,detail,trn('fedplay.n_days',q.days,{n:q.days})].filter(Boolean).join(' · ');
      return `<div class="hub-row"><span><b>${techName(k,q.id)}</b><br>${tags}
        <br>${fmt$(q.price)} · ${techText('net')} ${hubMo(q.save)} · ${techPayback(q.price,q.save)}
        </span>${action([q],q.id)}</div>`;
    }).join('')}
    ${n>5?'<div class="hub-actions">'+opsBtn('←','techPage',{page:page-1},'sm',!page)+(page+1)+' / '+Math.ceil(n/5)+
      opsBtn('→','techPage',{page:page+1},'sm',page*5+5>=n)+'</div>':''}`;
}
function techPanel(){
  const t=S.hub.tech,spent=t.month===monthIdx(S.day)?t.spent:0;
  return `<section class="hub-card"><h3>${tr('ops.tech.title')}</h3>
    ${hubKv(tr('ops.major.complete')+' × '+t.done,fmt$(spent)+' / '+fmt$(t.budget))}
    ${opsSelect(tr('ops.policy.limit'),'techBudget',{},TECH_LIMITS.map(n=>[n,fmt$(n)]),t.budget)}
    ${techPlanView(techDraft(),t.batch)}</section>`;
}
