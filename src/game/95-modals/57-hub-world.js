const WORLD_STORY={
  ai:N_('ops.world.ai_text'), cloud:N_('ops.world.cloud_text'), exit:N_('ops.world.exit_text'),
  cable:N_('ops.world.cable_text'), games:N_('ops.world.games_text'), private:N_('ops.world.private_text'),
  optics:N_('ops.world.optics_text'), exchange:N_('ops.world.exchange_text'),
  cup:N_('ops.world.cup_text'), merger:N_('ops.world.merger_text')
};
const worldTab=e=>({ai:'clients',cloud:'industry',exit:'group',cable:'market',
  games:'clients',private:'market',optics:'tech',exchange:'industry',cup:'tide',merger:'clients'})[e.kind];
function worldDestination(e){
  const link=e.a!==e.b&&S.links.find(l=>samePair(l,e.a,e.b));
  return {tab:worldTab(e),city:e.a,id:link?.id};
}
function worldHeadline(e){
  if(e.kind==='merger')return opsRivalName(e.target)+' → '+opsRivalName(e.buyer);
  if(e.kind==='exit')return opsRivalName(e.target)+' · '+REG[CITY[e.a].reg];
  if(e.kind==='cup'||e.kind==='optics')return tr('ops.world.global');
  if(e.b!==e.a)return cityName(e.a)+' ↔ '+cityName(e.b);
  return cityName(e.a);
}
function worldTrendPanel(){
  const w=S.hub.world;
  if(!w||!w.pending&&!w.live.length&&!w.history.length)return '';
  const next=w.pending,all=[next,...w.live].filter(Boolean);
  const label=e=>esc(worldLabel(e))+' · '+esc(worldHeadline(e));
  const line=e=>`<div class="hub-row"><span><small>${e===next?tr('ops.world.signal'):tr('proc.live')} · ${hubDate(e.at)} → ${hubDate(e.until-1)}</small><br>
    <b>${label(e)}</b><br>${esc(tr(WORLD_STORY[e.kind]))}${e.moved?' · '+tr('ops.world.shift')+' '+fmtG(e.moved):''}</span>
    ${opsBtn(hubSections()[worldTab(e)],'go',worldDestination(e))}</div>`;
  const more=all.slice(1).map(line).join(''),n=industryTotals();
  const current=(R.worldDemand||[]).reduce((g,x)=>g+x.g,0)+worldTrendFlows().reduce((g,x)=>g+x.bw,0);
  return `<section class="hub-card"><h3>${tr('ops.world.title')}</h3>
    ${all[0]?line(all[0]):''}
    <details><summary>${tr('ops.world.timeline')} · ${w.live.length}</summary>
    ${more}
    <div class="hub-stats">${hubStat(tr('ops.world.shift'),fmtG(n.moved))}${hubStat(tr('ops.world.organic'),fmtG(n.growth))}${hubStat(tr('ops.world.new'),fmtG(current))}</div>
    ${w.history.slice(0,4).map(e=>hubKv(hubDate(e.at)+' → '+hubDate(e.until-1),label(e))).join('')}
    </details></section>`;
}
