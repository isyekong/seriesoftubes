const OCN_ROLES={
  cgo:N_('ops.pro.cgo'),
  ctu:N_('ops.pro.ctu'),
  gya:N_('ops.pro.gya'),
  gzh:N_('ops.pro.gzh'),
  hak:N_('ops.pro.hak'),
  pek:N_('ops.pro.pek'),
  sha:N_('ops.pro.sha'),
  szx:N_('ops.pro.szx'),
  urc:N_('ops.pro.urc'),
  wuh:N_('ops.pro.wuh'),
  zhy:N_('ops.pro.zhy'),
};
// Shared between the city inspector and the regional desk. The draft and
// action ticket belong to the same state object at either entry point.
function ocnCampusPanel(c){
  const v=ocnView();
  if(!OCN_AT.has(c)||v.a!==c)return '';
  const active=S.hub.cn.deals.some(x=>ocnKey(x.a)===ocnKey(c)),show=v.campus;
  const label=(show?'▾ ':'▸ ')+tr('ops.pro.projects')+' · '+cityName(c);
  return `<div class="hub-actions">${opsBtn(esc(label),'cnCampus',{city:c},show?'sm sun':'sm')}</div>
    ${show?active?ocnBook(v,ocnKey(c)):ocnOffer(v):''}`;
}
function ocnStrategy(c){
  const p=ocnProfile(c);
  const role=own(OCN_SPECIAL,c)?tr(OCN_ROLES[p.role]):ocnKind(p.kind);
  return `<p>${role} · ${esc(netName(p.net))}</p>
    ${hubKv(tr('ops.pro.supply'),fmtG(ocnProvinceRoom(c))+' / '+fmtG(p.pool))}
    <p class="hub-meta">${tr('ops.pro.growth')} +${pct(p.growth-1)} · ${tr('ops.pro.price')} ×${p.rate}
    ${(charter()==='global'||hyper())?' · 1.6T ≥ '+p.gate+' '+tr('ops.pro.lanes'):''}</p>`;
}
function ocnCosts(x,m){
  const local=cityName(x.a),remote=cityName(x.b),dest=cityName(ocnHostSite(x));
  const names={power:tr('ops.pro.power'),space:tr('ops.pro.space'),racks:tr('ops.pro.racks'),
    haul:tr('ops.pro.haul'),replica:tr('ops.pro.replica'),sync:tr('ops.pro.sync'),dr:tr('ops.pro.dr')};
  const items=Object.entries(m.items).map(([k,n])=>hubKv(names[k],fmt$(n))).join('');
  const table=OCN_JOBS.map(job=>{
    const z={...x,job,via:''};
    const a=ocnTotal(ocnCost(z,x.a,0)),b=ocnTotal(ocnCost(z,x.b,kmBetween(x.a,x.b)));
    return hubKv(ocnJobName(z),fmt$(a)+' / '+fmt$(b));
  }).join('');
  return `<details><summary>${tr('ops.pro.costs')} · ${esc(dest)}</summary>${items}
    <p class="hub-meta">${tr('ops.pro.compare')} · ${esc(local)} / ${esc(remote)}</p>${table}
    </details>`;
}
function ocnRecovery(x,row){
  const moves=ocnMoveOptions(x).slice(0,4);
  return `${row.jitter>ocnTerms(x).jitter?`<p class="why">${tr('ops.pro.jitter')}</p>`:''}
    <details${row.quality<.98&&moves.length?' open':''}><summary>${tr('ops.pro.recover')}</summary>
    <p class="hub-meta">${tr('ops.pro.carry_over')}</p>
    <div class="hub-actions">${opsBtn('📍 '+esc(cityName(x.b)),'focus',{city:x.b},'ghost sm')}
    ${x.via?opsBtn('📍 '+esc(cityName(x.via)),'focus',{city:x.via},'ghost sm'):''}
    ${moves.map(y=>opsBtn(esc(ocnRouteLabel(y))+' · '+fmt$(ocnMoveFee(y))+' · '+hubMo(ocnTerms(y).cost),
      'cnMove',{a:x.a,start:x.start,ticket:ocnMoveTicket(x,y)},'sm')).join('')}</div></details>`;
}
function ocnRecord(){
  const rows=S.hub.cn.events.map(h=>{
    const e=ocnEvent(h.from),share=h.served/Math.max(1,h.served+h.lost);
    return hubKv(tr(e.label)+' · '+dateStr(h.from),h.good+'/'+h.days+' · '+pct(share)+' · +'+fmt$(h.bonus));
  }).join('');
  return rows?`<section class="hub-card"><h3>${tr('ops.pro.record')}</h3>${rows}</section>`:'';
}
