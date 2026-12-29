// The PNI list's filter, sort and folded groups (#175, #172): view state only, never saved.
// The game buttons open an itemised review. Existing direct commands keep their
// one-step behaviour, with the same plan, port reservations and billing as the UI.
function procBatch(items,pni=false){
  const plan=procPlan(items),out=procExecute(items,{},plan.key),n=out.done?.length||0;
  if(n){sfx('build');toast(pni?tr('proc.done',{n,cost:procMoney(out.cost)}):tr('batch.grown_n',{n}),'good');}
  else{toast(plan.rows.find(q=>q.why)?.why||tr('proc.changed'),'bad');sfx('err');}
}
function procConnections(filter){
  return connRows(filter).filter(r=>!r.mine&&S.pops[r.city]&&['t','p','ix'].includes(r.k)&&r.cap>0&&r.use/r.cap>=0.8)
    .map(r=>({k:r.k,c:r.city,id:r.net||r.id})).filter(procValid).map(procGrowth);
}
Object.assign(ACT,{
  pniFilter:({f})=>{UI.pniF=['all','t','worth','pni'].includes(f)?f:'all';listReset('pni');renderPanel();},
  pniGrp:({g,o})=>{if(!PNI_GRP.includes(g))return;UI.pniOpen=UI.pniOpen||{};UI.pniOpen[g]=!!o;renderPanel();},
  pniSort:()=>{UI.pniSort=UI.pniSort==='az'?'worth':'az';renderPanel();},
  batchPniGroups:({o})=>{UI.pniOpen=UI.pniOpen||{};for(const g of PNI_GRP)UI.pniOpen[g]=!!o;renderPanel();},
  batchCityTPref:({city,v})=>{if(!S||!S.pops[city]||!own(PREF,v))return;let n=0;for(const t of procTransitAt(city)){t.pref=v;delete t.tp;n++;}if(n){sfx('click');after();toast(tr('batch.done_n',{n}),'good');}},
  batchCityTCarry:({city,on})=>{if(!S||!S.pops[city])return;let n=0;for(const t of procTransitAt(city)){if(on)t.carry=true;else delete t.carry;n++;}if(n){sfx('click');after();toast(tr('batch.done_n',{n}),'good');}},
  batchCityTFold:({city,o})=>{if(!S||!S.pops[city])return;for(const t of procTransitAt(city))pnState().open['t:'+t.id]=!!o;renderPanel();},
  batchCityTHot:({city})=>{if(S?.pops[city])procBatch(procHotItems(city,'transit'));},
  batchCityPniPref:({city,v})=>{if(!S||!S.pops[city]||!own(PREF,v))return;let n=0;for(const p of procPniAt(city)){p.pref=v;n++;}if(n){sfx('click');after();toast(tr('batch.done_n',{n}),'good');}},
  batchCityPniFold:({city,o})=>{if(!S||!S.pops[city])return;for(const p of procPniAt(city))if(pniOn(p))pnState().open['p:'+p.id]=!!o;renderPanel();},
  batchCityIx:({city,quote})=>{if(!S||!S.pops[city])return;const changes=procIxChanges(city),n=changes.length;
    if(quote!==undefined&&quote!==JSON.stringify(changes)){toast(tr('proc.changed'),'bad');renderPanel();return;}
    for(const {x,id} of changes)if(id)S.peers[id+'@'+x]=true;else S.rs[x]=true;
    if(n){sfx('build');after();toast(tr('batch.done_n',{n}),'good');}},
  batchCityPni:({city})=>{if(!S||!S.pops[city])return;procBatch(procCityPni(city),true);},
  batchCityCache:({city,quote})=>{if(!S||!S.pops[city]||hyper())return;const add=procCacheAt(city);if(quote!==undefined&&quote!==procCacheKey(add)){toast(tr('proc.changed'),'bad');renderPanel();return;}
    if(!add.length){toast(tr('utilities.caches_none_fit'),'bad');sfx('err');return;}
    for(const c of add)S.caches.push({id:uid(),city,net:c.net,site:c.site,...(c.g?{g:c.g}:{})});
    sfx('build');after();toast(tr('utilities.caches_requested',{n:add.length,city:cityName(city)}),'good');},
  batchCityPeerHot:({city})=>{if(S?.pops[city])procBatch(procHotItems(city,'peer'));},
  connBatchPref:({v,filter})=>{if(!S||!own(PREF,v))return;const rows=connRows(filter);let n=0;
    for(const r of rows){if(r.k==='t'){const t=S.transit.find(x=>x.id===r.id);if(t){t.pref=v;delete t.tp;n++;}}else if(r.k==='p'){const p=S.pni.find(x=>x.id===r.id);if(p){p.pref=v;n++;}}else if(r.k==='ix'&&S.ixp[r.id]!==undefined){S.ixPref=S.ixPref||{};S.ixPref[r.id]=v;n++;}}
    if(n){sfx('click');after();renderDash();toast(tr('batch.done_n',{n}),'good');}},
  connBatchCarry:({on,filter})=>{if(!S)return;const rows=connRows(filter).filter(r=>r.k==='t');let n=0;
    for(const r of rows){const t=S.transit.find(x=>x.id===r.id);if(t){if(on)t.carry=true;else delete t.carry;n++;}}
    if(n){sfx('click');after();renderDash();toast(tr('batch.done_n',{n}),'good');}},
  connBatchHot:({review,filter}={})=>{if(!S)return;
    if(review&&!pzOn())return ACT.procOpen({scope:'connections',filter});
    procBatch(procConnections(filter));renderDash();},
});
