const hubLayers=()=>({
  ...(hubUnlocked('clients')?{clients:tr('ops.map.key_accounts')}:{}),
  traffic:opsT('流量','Traffic'),market:opsT('市场需求','Demand'),margin:opsT('商业收益','Earnings'),
  risk:opsT('网络风险','Risk'),rival:opsT('价格竞争','Competition'),works:opsT('工程建设','Works'),
  assets:opsT('设备老化','Equipment'),influence:opsT('区域影响力','Influence')
});
const hubEventLabels=()=>({
  migrate:opsT('开始接管','Takeover started'),merge:opsT('整合验收','Integration audited'),
  unit:tr('ops.map.division_opened'),award:opsT('联合投标签约','Joint bid signed'),
  bid:opsT('联合项目验收','Joint project audited'),tech:opsT('技术投产','Technology online'),
  cable:opsT('海缆投产','Subsea launch'),hub:opsT('区域枢纽形成','Regional hub established')
});
// Read-only atlas attributes. One walk over active corridors for all cities.
function hubAtlasData(layer,region='all',period=-1){
  const t=opsT,g=hubG(),h=g.history[period],snap=h||hubSnapshot(R);
  const regions=[...new Set(snap.c.map(c=>CITY[c].reg))].sort();
  if(!regions.includes(region))region='all';
  const sites=snap.c.filter(c=>region==='all'||CITY[c].reg===region),score={},detail={};
  for(const c of sites)score[c]=0;
  const add=(c,n)=>{if(own(score,c))score[c]+=n;};
  if(!h){
    if(layer==='market'||layer==='rival'||layer==='risk'){
      const links={};
      for(const v of omRoutes().values()){
        const p=layer==='risk'?null:omQuote(v);
        for(const c of [v.a,v.b]){
          if(!own(score,c))continue;
          if(p)add(c,layer==='market'?p.pool:p.war?p.war.cut:Math.max(0,1-p.index));
          else{
            if(v.cap>0)links[c]=(links[c]||0)+1;
            score[c]=Math.max(score[c],v.use);
          }
        }
      }
      if(layer==='risk')for(const c of sites)if(!(links[c]>=2))score[c]=1;
    }
    if(layer==='clients')for(const o of omLots(omRoutes(R,true))){
      if(o.locked||!o.v?.base||o.b)continue;
      for(const [i,c] of omClientCities(o).entries())add(c,o.cityPool?.[i]||0);
    }
    if(layer==='margin'){
      for(const z of omLedger(R).rows)for(const c of z.x.k.split('|'))add(c,(z.income-z.cost)/2);
      for(const x of g.units){const a=hubUnitLedger(x,R);for(const c of [x.a,x.b])add(c,(a.income-a.cost)/2);}
      for(const l of S.links)for(const c of [l.a,l.b])add(c,-(l.mo||0)/2);
    }
    if(layer==='works')for(const l of S.links)if(l.ready>S.day){add(l.a,1);add(l.b,1);}
    for(const c of sites){
      if(layer==='traffic')score[c]=R.nodeLoad[c]||0;
      if(layer==='assets')score[c]=hubPlant(c).age;
      if(layer==='influence')score[c]=hubAttract(c);
      const n=score[c];
      detail[c]=layer==='traffic'||layer==='clients'||layer==='market'?fmtG(n):layer==='margin'?hubMo(n):
        layer==='risk'&&n>=1?t('单点或满载','Single path or full'):layer==='works'?String(n):
        layer==='assets'?(n/365).toFixed(1)+t(' 年',' yr'):pct(Math.min(1,n));
    }
  }
  return {snap,h,region,regions,sites,score,detail,peak:Math.max(1,...Object.values(score).map(Math.abs))};
}
function hubAtlas(){
  const t=opsT,g=hubG(),u=hubDraft(),{snap,h,sites,regions,region,score,detail}=hubAtlasData(u.layer,u.region,u.period);
  const layer=u.layer,legend=hubLayers(),ev=hubEventLabels();
  const archive=[[-1,t('当前','Live')],...g.history.map((x,i)=>[i,dateStr(x.d)])];
  return `<section class="hub-card">
    <div class="hub-actions">${opsSelect(t('年度回放','Archive'),'period',{},archive,h?u.period:-1)}
    ${opsSelect(t('全球与区域','Region'),'region',{},[['all',t('全球','World')],...regions.map(k=>[k,REG[k]||k])],region)}
    ${h?'':opsSelect(tr('ops.map.layer'),'atlas',{},Object.entries(legend),layer)}</div>
    <div class="hub-row"><b>${hubDate(snap.d)} · ${sites.length} POP</b>
    ${opsBtn(tr('ops.map.view_on_map'),'atlasMap',{layer,region,period:h?u.period:-1},'pink sm')}</div>
    ${!h&&layer==='margin'?`<p class="hub-meta">${tr('ops.map.market_and_division_margin_less_span')}</p>`:''}
    ${!h&&layer==='influence'?`<p class="hub-meta">${tr('ops.map.reliable_service_attracts_more_busin')}</p>`:''}
    <div class="hub-stats">${hubStat(t('现金','Cash'),fmt$(snap.cash))}${hubStat(t('全网月结余','Network margin'),fmt$(snap.net))}${hubStat(t('交付流量','Served'),fmtG(snap.served))}</div>
    ${h?'':`<div class="hub-actions">${sites.sort((a,b)=>score[b]-score[a]).slice(0,6).map(c=>opsBtn(hubEscCity(c)+' · '+detail[c],'focus',{city:c})).join('')}</div>`}
  </section>
  <section class="hub-card"><h3>${t('网络年鉴','Network journal')}</h3>
    ${g.events.map(e=>hubKv(hubDate(e.d),ev[e.k]+(e.c?' · '+hubEscCity(e.c):''))).join('')}
    ${btn(tr('common.share'),'share',{},'sm')}</section>`;
}
