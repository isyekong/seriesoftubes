// All entry points share one orders sheet and one mutation path.
function opsDelegateBox(k,side){
  if(!opsOn()||!hubUnlocked('market')||!omRouteOk(k))return '';
  const p=opsPolicy(),on=p.rules.some(x=>x.k===k&&x.side===side);
  const args={action:on?'marketRemove':'marketDelegate',d:{k,side}};
  return `<label class="hub-meta"><input type="checkbox" data-act="hubDo" data-args="${esc(JSON.stringify(args))}"${on?' checked':''}${chFrozen()||!on&&p.rules.length>=20?' disabled':''}> ${tr('ops.policy.delegate')}</label>`;
}
const opsPolicyLabels=()=>({
  shift:tr('ops.policy.shift'),priority:tr('ops.policy.priority'),
  buy:tr('ops.policy.buy'),sell:tr('ops.policy.sell'),
  renew:tr('ops.policy.renew'),plant:tr('ops.policy.plant')
});
function opsPolicyControls(){
  if(!opsOn()||!hubUnlocked('market'))return '';
  const p=opsPolicy(),s=opsPolicyLabels(),m=S.hub.market;
  const mode={steady:tr('ops.policy.steady'),margin:tr('ops.policy.margin'),growth:tr('ops.policy.growth'),
    quality:tr('ops.policy.quality'),economy:tr('ops.policy.economy'),custom:tr('ops.policy.custom')};
  const reason={ok:tr('ops.policy.ok'),budget:tr('ops.policy.budget'),cash:tr('ops.policy.cash'),
    freeze:tr('ops.policy.freeze'),price:tr('ops.policy.price'),active:tr('ops.policy.active'),
    offline:tr('ops.policy.down'),full:tr('ops.policy.full'),room:tr('ops.policy.room'),
    held:tr('ops.policy.held'),idle:tr('ops.policy.idle'),
    margin:tr('ops.policy.low'),invalid:tr('ops.policy.invalid')};
  const select=(key,l,current=p[key])=>opsSelect(l,'marketPolicy',{key},OPS_DIALS[key].map(v=>[v,
    ['load','margin','share','reserve'].includes(key)?v+'%':fmt$(v)]),current);
  const item=(e)=>`${s[e.side]}${e.k?' · '+esc(omCorridor(e.k)):''}`;
  return `<section class="hub-card">
    <div class="hub-actions">${opsSelect(tr('ops.policy.title'),'marketPolicy',{key:'mode'},Object.entries(mode),p.mode)}
    ${opsBtn(p.paused?tr('ops.policy.resume'):tr('ops.policy.pause'),'marketPause',{},'ghost sm')}</div>
    <p class="hub-meta">${p.paused?tr('ops.policy.paused'):
      OPS_SWITCHES.filter(k=>p[k]).map(k=>s[k]).join(' · ')||tr('ops.policy.route')}</p>
    ${hubKv(tr('ops.policy.used'),fmt$(opsPolicyUsed(p))+' / '+fmt$(p.budget))}
    <details data-ops-plan><summary>${tr('ops.policy.rules')} · ${p.rules.length}</summary>
      <p class="hub-meta">${tr('ops.policy.hint')}</p>
      <div class="hub-actions">${OPS_SWITCHES.map(key=>opsBtn((p[key]?'✓ ':'')+s[key],'marketPolicy',{key},p[key]?'pink sm':'ghost sm')).join('')}</div>
      <div class="hub-grid">${select('budget',tr('ops.policy.limit'))}${select('floor',tr('ops.floor'),S.ops.floor)}
        ${select('max',tr('ops.policy.one'))}${select('share',tr('ops.policy.share'))}
        ${select('reserve',tr('ops.policy.reserve'),m.reserve)}${select('load',tr('ops.policy.load'))}
        ${select('margin',tr('ops.policy.markup'))}</div>
      ${p.rules.map(x=>hubKv(item(x),opsBtn(tr('ops.policy.remove'),'marketRemove',{k:x.k,side:x.side},'ghost sm'))).join('')}
    </details>
    ${p.log.length?`<details data-ops-log><summary>${tr('ops.policy.log')}</summary>
      ${p.log.map(e=>hubKv(dateStr(e.d)+' · '+item(e),reason[e.why]+(e.n>1?' ×'+e.n:'')+(e.g?' · '+fmtG(e.g):'')+(e.cost?' · '+fmt$(e.cost):''))).join('')}</details>`:''}
  </section>`;
}
