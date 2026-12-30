const hubLayers=()=>({
  topology:tr('ops.atlas.topology'),market:tr('ops.atlas.demand'),margin:tr('ops.atlas.margin'),
  traffic:tr('ops.atlas.traffic'),risk:tr('ops.atlas.risk'),rival:tr('ops.atlas.rival'),
  works:tr('ops.atlas.works'),assets:tr('ops.atlas.assets'),influence:tr('ops.atlas.influence'),
  history:tr('ops.atlas.history'),...(hubUnlocked('clients')?{clients:tr('ops.map.key_accounts')}:{})
});
const hubEventLabels=()=>({
  migrate:tr('ops.atlas.migrate'),merge:tr('ops.atlas.merge'),
  unit:tr('ops.map.division_opened'),award:tr('ops.atlas.award'),bid:tr('ops.atlas.bid'),
  tech:tr('ops.atlas.tech'),cable:tr('ops.atlas.cable'),hub:tr('ops.atlas.hub'),
  first:tr('ops.atlas.first'),border:tr('ops.atlas.border'),continent:tr('ops.atlas.continent'),
  terabit:tr('ops.atlas.terabit'),crisis:tr('ops.atlas.crisis'),defence:tr('ops.atlas.defence'),
  lead:tr('ops.atlas.lead'),expand:tr('ops.atlas.expand'),remove:tr('ops.atlas.remove'),
  record:tr('ops.atlas.record'),outage:tr('ops.atlas.outage'),market:tr('ops.atlas.market')
});
function hubJournalPeriods(){
  const frames=S.journal?.frames||[],out=[];
  for(let i=frames.length-1;i>=0;i--)if(i===frames.length-1||frames[i].base)out.push(i);
  return out;
}
function hubHistoric(i,net,region){
  const f=S.journal.frames[i],c=[...net.cities.keys()];
  const h={...f,c,net:f.rev-f.cost,pairs:[...net.links.values()].map(([,a,b])=>a<b?a+'|'+b:b+'|'+a)};
  const sites=c.filter(id=>region==='all'||CITY[id].reg===region);
  return {h,snap:h,index:i,net,sites,region,regions:[...new Set(c.map(id=>CITY[id].reg))].sort(),score:{},detail:{}};
}
function hubAtlasRisk(sites,score,detail){
  const links=S.links.filter(l=>!linkDown(l)&&capOf(l)>0),counts={},worst={};
  for(const l of links)for(const c of [l.a,l.b])counts[c]=(counts[c]||0)+1;
  // Losing one landing knocks out every cable there, not just the busiest.
  for(const [,group] of labDomains(links)){
    const at={};
    for(const l of group)for(const c of [l.a,l.b])at[c]=(at[c]||0)+1;
    for(const [c,n] of Object.entries(at))worst[c]=Math.max(worst[c]||0,n);
  }
  for(const c of sites){
    const n=counts[c]||0,w=worst[c]||0;
    score[c]=n?Math.max(1,w)/n:1;
    detail[c]=n?Math.max(1,w)+' / '+n+' · '+pct(score[c]):'—';
  }
}
function hubImpactText(q){
  if(!q?.d)return '—';
  return empirePercent(q.share)+' · '+fmtG(q.n)+' / '+fmtG(q.d)+(q.rank?' · #'+q.rank:'');
}
function hubAtlasData(layer,region='all',period=-1,index){
  if(!own(REG,region))region='all';
  const i=Number.isInteger(index)?index:period>=0?hubJournalPeriods()[period]:undefined;
  if(S.journal?.frames[i])return hubHistoric(i,journalAt(S.journal,i),region);
  const snap=hubSnapshot(R),regions=[...new Set(snap.c.map(c=>CITY[c].reg))].sort();
  const sites=snap.c.filter(c=>region==='all'||CITY[c].reg===region),score={},detail={},lines={};
  for(const c of sites)score[c]=0;
  const add=(c,n)=>{if(own(score,c))score[c]+=n;};
  const trend=new Set(layer==='market'?worldTrendCities():[]);
  const impact=layer==='influence'?empireImpact():null;
  const books=layer==='margin'?empireAccounting():null;
  if(layer==='market'||layer==='rival'){
    for(const v of omRoutes().values()){
      const p=omQuote(v),n=layer==='market'?p.pool:p.war?p.war.cut:Math.max(0,1-p.index);
      add(v.a,n);add(v.b,n);
    }
  }
  if(layer==='clients')for(const o of omLots(omRoutes(R,true))){
    if(o.locked||!o.v?.base||o.b)continue;
    for(const [j,c] of omClientCities(o).entries())add(c,o.cityPool?.[j]||0);
  }
  if(layer==='risk')hubAtlasRisk(sites,score,detail);
  if(layer==='works')for(const p of S.hub.ma.deals)for(const x of p.rows)if(!x.removed&&!x.accept)add(x.c,1);
  for(const l of S.links){
    const cap=capOf(l),ready=!linkDown(l)&&l.ready<=S.day;
    if(layer==='works'&&!ready&&l.ready>S.day){add(l.a,1);add(l.b,1);lines[l.id]=1;}
    if(layer==='topology'&&ready){add(l.a,1);add(l.b,1);}
    if(layer==='margin')lines[l.id]=books.lines[l.id]?.net||0;
    if(layer==='traffic')lines[l.id]=cap?(R.load[l.id]||0)/cap:0;
  }
  for(const c of sites){
    if(layer==='traffic')score[c]=R.nodeLoad[c]||0;
    if(layer==='margin')score[c]=books.cities[c]?.net||0;
    if(layer==='assets'){
      const life=hubPlant(c);score[c]=life.stage;detail[c]=(life.age/365).toFixed(1)+' '+tr('ops.atlas.yr')+' · '+life.stage+'/4';
    }
    if(layer==='influence'){
      const q=impact.cities[c];score[c]=q?.share||0;detail[c]=hubImpactText(q);
    }
    const n=score[c];
    if(!own(detail,c))detail[c]=['traffic','clients','market'].includes(layer)?fmtG(n)+(trend.has(c)?' ↑':''):
      layer==='margin'?hubMo(n):layer==='rival'?pct(Math.min(1,n)):String(n);
  }
  const peak=Math.max(1e-6,...Object.values(score).map(Math.abs));
  return {snap,h:null,region,regions,sites,score,detail,peak,trend,lines,impact};
}
const hubMarkText=(m,ev)=>ev[m.k]+(m.c?' · '+cityName(m.c):'')+(m.g?' · '+fmtG(m.g):'');
function hubAtlas(){
  const u=hubDraft(),j=S.journal,periods=hubJournalPeriods();
  const {snap,h,sites,regions,region,score,detail,impact}=hubAtlasData(u.layer,u.region,u.period);
  const layer=u.layer,legend=hubLayers(),ev=hubEventLabels();
  const archive=[[-1,tr('fedui.now')],...periods.map((n,i)=>[i,dateStr(j.frames[n].d)])];
  const marks=j?.marks||[];
  return `<section class="hub-card">
    <div class="hub-row"><h3>🗺️ ${tr('ops.extra.atlas')}</h3>
    ${opsBtn('🗺️ '+tr('ops.map.view_on_map'),'atlasMap',{layer,region,period:h?u.period:-1},'pink sm')}</div>
    <p class="hub-meta">${tr('ux.atlas_lead')}</p>
    <div class="hub-actions">${opsSelect(tr('ops.atlas.history'),'period',{},archive,h?u.period:-1)}
    ${opsSelect(tr('ops.atlas.region'),'region',{},[['all',tr('ops.atlas.world')],...regions.map(k=>[k,REG[k]||k])],region)}
    ${h?'':opsSelect(tr('ops.map.layer'),'atlas',{},Object.entries(legend),layer)}</div>
    <div class="hub-row"><b>${hubDate(snap.d)} · ${sites.length} ${tr('common.pops')}</b></div>
    ${impact?hubKv(tr('ops.atlas.influence'),hubImpactText(region==='all'?impact.global:impact.regions[region])):''}
    <div class="hub-stats">${hubStat(tr('ops.atlas.cash'),fmt$(snap.cash))}${hubStat(tr('ops.atlas.margin'),fmt$(snap.net))}${hubStat(tr('ops.atlas.served'),fmtG(snap.served))}</div>
    ${h?'':`<div class="hub-meta">${tr('ux.atlas_top_cities')}</div><div class="hub-actions">${sites.sort((a,b)=>score[b]-score[a]).slice(0,6).map(c=>opsBtn('📍 '+hubEscCity(c)+' · '+detail[c],'focus',{city:c},'ghost sm')).join('')}</div>`}
  </section>
  <section class="hub-card"><h3>${tr('ops.map.journal')}</h3>
    ${j?.frames.length?hubKv(dateStr(j.frames[0].d)+' → '+dateStr(j.frames.at(-1).d),j.frames.length+' ◈'):''}
    ${marks.slice(-12).reverse().map(m=>hubKv(hubDate(m.d),btn(esc(hubMarkText(m,ev)),'hubAtlasView',{op:'mark',day:m.d},'sm ghost'))).join('')}
    ${btn(tr('common.share'),'share',{},'ghost sm')}</section>`;
}
