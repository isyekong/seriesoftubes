// The order book and the map inspector share the same signed quote.
function omStandbyStamp(q){
  return q?[q.k,q.until,q.g,q.fee].join('/'):'';
}
function omStandbyAct(action,d){
  const ui=omView(),m=S.hub.market;
  if(action==='marketPick'){
    if((d.key==='source'||d.key==='target')&&isCity(d.v)&&cityOn(d.v))ui[d.key]=d.v;
    return false;
  }
  if(!hubUnlocked('market')||chFrozen()||!omSurveyOk(d.k))return false;
  if(action==='marketPin'){
    if(m.pinned.includes(d.k))m.pinned=m.pinned.filter(k=>k!==d.k);
    else if(m.pinned.length<8)m.pinned.unshift(d.k);else return false;
    return true;
  }
  const q=omStandbyOffer(omRoutes().get(d.k));
  if(action!=='marketStandby'||!q||omStandbyStamp(q)!==d.stamp)return false;
  m.standby.push(q);
  return true;
}
function omStandbyPanel(v){
  const x=omStandbyLive(v.k),offer=omStandbyOffer(v),q=x||offer,crisis=omCrisisInfo(v);
  const called=omBook().find(o=>o.k===v.k&&o.standby&&omLive(o));
  const info=crisis?hubKv(esc(omSeaName(crisis.zone))+' · '+tr('ops.exchange.repairs',{n:crisis.repairs}),
    tr('ops.exchange.need')+' '+fmtG(omRescueAvailable(v))+' · '+pct(crisis.gap)):'';
  if(!q)return info;
  return info+`<details class="hub-card"${x?' open':''}><summary>${tr('ops.exchange.reserve')} · ${fmtG(q.g)}</summary>
    <p class="hub-meta">${tr('ops.exchange.terms')}</p>
    ${hubKv(esc(dateStr(q.until)),called?tr('ops.exchange.call')+' '+fmtG(called.g):hubMo(q.fee*q.g))}
    ${offer?opsBtn(tr('ops.exchange.accept'),'marketStandby',{k:v.k,stamp:omStandbyStamp(offer)},'sm yellow'):''}</details>`;
}
function omMarketStory(v,z){
  const m=S.hub.market,history=m.monthly[v.k]||[],last=history.at(-1)?.[1];
  const delta=last?(z.spot>last?'+':'')+((z.spot/last-1)*100).toFixed(1)+'%':'—';
  const drivers=[];
  if(z.trend?.mask)for(const [i,k] of WORLD_KINDS.entries()){
    if(z.trend.mask&(1<<i))drivers.push(esc(tr(WORLD_LABEL[k])));
  }
  if(z.drivers&4)drivers.push(tr('ops.exchange.fault'));
  if(z.drivers&2)drivers.push(tr('ops.exchange.cloud'));
  if(z.drivers&16)drivers.push(tr('ops.exchange.rival'));
  if(z.drivers&1)drivers.push(tr('ops.exchange.lit')+' '+fmtG(v.base));
  if(z.drivers&64)drivers.push(tr('ops.exchange.listed')+' '+fmtG(z.listed));
  if(z.drivers&128)drivers.push(tr('ops.exchange.event'));
  if(z.drivers&8)drivers.push(tr('ops.exchange.users'));
  drivers.push(tr('ops.exchange.season')+' ×'+z.season.toFixed(2));
  const pressure=z.index>1.12?tr('ops.exchange.short'):z.index<.88?tr('ops.exchange.long'):tr('ops.exchange.even');
  return `<details><summary>${esc(omCorridor(v.k))} · ${omRate(z.spot)} · ${delta} · ${pressure}</summary>
    <p>${tr('ops.exchange.balance',{d:fmtG(z.pool),s:fmtG(z.supply)})} · ${drivers.join(' · ')}</p>
    ${last?hubKv(tr('ops.exchange.history'),history.map(x=>x[1]).join(' → ')):''}
    <div class="hub-actions">${v.cap?opsBtn(tr('ops.exchange.trade'),'marketDraft',{key:'k',v:v.k}):omFocus(v)}
    ${m.pinned.includes(v.k)?opsBtn(tr('ops.exchange.unpin'),'marketPin',{k:v.k}):''}</div></details>`;
}
function omResearchPanel(){
  const ui=omView(),m=S.hub.market,routes=omRoutes();
  const a=ui.source||S.home,b=ui.target||'tok',k=edgeKey({a,b});
  const cities=CITIES.filter(c=>cityOn(c.id)).map(c=>[c.id,cityName(c.id)]).sort((a,b)=>a[1].localeCompare(b[1]));
  const pick=(key,label,c)=>opsSelect(label,'marketPick',{key},cities,c);
  const show=new Set([k,...m.pinned,...OM_WATCH].filter(omSurveyOk));
  const active=m.crisis?.zone;
  return `<details class="hub-card"${ui.source||ui.target||active?' open':''}><summary>${tr('ops.exchange.watch')}${active?' · '+esc(omSeaName(active)):''}</summary>
    <div class="hub-actions">${pick('source',tr('ops.exchange.from'),a)}${pick('target',tr('ops.exchange.to'),b)}
    ${opsBtn(tr('ops.exchange.pin'),'marketPin',{k},'sm',!show.has(k)||m.pinned.includes(k)||m.pinned.length>=8)}</div>
    <p class="hub-meta">${tr('ops.exchange.unit')}</p>
    ${Array.from(show,key=>{const v=omResearchRoute(key,routes);return omMarketStory(v,omQuote(v));}).join('')}</details>`;
}
