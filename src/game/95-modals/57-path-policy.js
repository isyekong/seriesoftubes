// Compare attributable monthly spend, spare capacity and measured queueing.
// Backhaul follows reachable domestic IP edges, excluding reserved and dark
// glass. The comparison never awards a remote handoff to the local city.
function ocnPathRemote(c,r){
  const adj=new Array(CITIES.length),ci=CIDX[c];
  for(const l of lpAll()){
    if(!cnCity(l.a)||!cnCity(l.b)||l.l2Only||linkDown(l)||!popUp(l.a)||!popUp(l.b))continue;
    const cap=capOf(l),room=cap-(r.load[l.id]||0);
    if(room<1)continue;
    const edge={ai:CIDX[l.a],bi:CIDX[l.b],room,ms:linkLat(l),mo:(l.mo||0)/cap};
    (adj[edge.ai]||=[]).push([edge.bi,edge]);(adj[edge.bi]||=[]).push([edge.ai,edge]);
  }
  const {D,P}=dijkstra(adj,ci,e=>e.ms,v=>(r.nodeCap[CITIES[v].id]||0)-(r.nodeLoad[CITIES[v].id]||0)<1);
  let best=null;
  for(const a in S.pops){
    if(!OCN_AT.has(a)||ocnKey(a)===ocnKey(c)||!Number.isFinite(D[CIDX[a]]))continue;
    const route=walkI(P,ci,CIDX[a]),haul=route.path.reduce((n,l)=>n+l.mo,0);
    const head=Math.min(...route.path.map(l=>l.room),...route.ni.map(i=>(r.nodeCap[CITIES[i].id]||0)-(r.nodeLoad[CITIES[i].id]||0)));
    for(const lane of ocnPathAccess(a,r).values()){
      const g=Math.min(head,lane.headroom);
      if(g<1)continue;
      const latency=lane.lat+D[CIDX[a]],price=haul+lane.fee/lane.cap;
      if(!best||latency<best.latency)best={a,g,latency,price};
    }
  }
  return best;
}
const ocnPathPct=f=>(100*f).toFixed(2)+'%';
function ocnPathDiagnostics(c){
  const lanes=ocnPathAccess(c,R),local=ocnPathLocal(c,lanes,R),remote=ocnPathRemote(c,R);
  const lease=S.hub.cn.deals.find(x=>x.a===c),g=lease?.g||0;
  const rating=ocnPathLines(lanes,g);
  const labels=[tr('common.no_path'),tr('ops.path.single'),tr('ops.path.dual'),tr('ops.path.triple'),tr('ops.path.multi')];
  const row=v=>v.quality?v.lat.toFixed(1)+' ms · '+ocnPathPct(v.loss)+' · '+pct(v.quality):tr('common.no_path');
  const main=Array.from(lanes.values()).map(v=>
    hubKv(esc(netName(v.id))+(ocnPathEnough(v,g)?' ✓':''),row(v))+
    (v.cap?hubKv(tr('ops.map.headroom'),fmtG(v.headroom)+' · '+hubMo(v.fee/Math.max(v.cap,1))+'/G'):'')).join('');
  const ids=local.map(v=>hubKv(esc(netName(v.id))+(v.via?' ← '+esc(NET[v.via]?netName(v.via):v.via):''),row(v))).join('');
  return `<section class="hub-card">
    <div class="hub-row"><h3>${esc(cityName(c))} · BGP</h3><strong>${labels[rating]} · ${rating}/4</strong></div>
    <div class="hub-meta">${tr('common.latency')} · ${tr('common.packet_loss')} · ${tr('ops.client.quality')}</div>
    ${main}
    ${hubKv(tr('ops.path.haul'),remote?esc(cityName(remote.a))+' · '+fmtG(remote.g)+' · '+remote.latency.toFixed(1)+' ms · '+hubMo(remote.price)+'/G':tr('common.no_path'))}
    ${ids?'<details><summary>'+tr('ops.path.local')+'</summary>'+ids+'</details>':''}
  </section>`;
}
function ocnPathResult(y,label){
  if(!y)return '';
  let at=-1,drop=-1;
  for(let h=0;h<24;h++)if(y.asked[h]>1e-6){
    const loss=1-y.moved[h]/y.asked[h];
    if(loss>drop){drop=loss;at=h;}
  }
  if(at<0)return hubKv(label,'—');
  const g=y.moved[at],delay=g>0?(y.delay[at]/g).toFixed(1)+' ms':'—';
  return hubKv(label+' · '+String((at+8)%24).padStart(2,'0')+':00',fmtG(g)+' / '+fmtG(y.asked[at]))+
    hubKv(tr('ops.client.loss'),ocnPathPct(drop)+' · '+delay)+
    (y.backup[at]>0?hubKv(tr('common.backup'),fmtG(y.backup[at])):'');
}
function ocnPathPanel(v){
  const a=v.a,q=ocnPathDraft(v),n=S.hub.cnPath;
  const ports=S.transit.filter(ocnPathPort),active=n.rules.find(y=>y.a===a&&y.kind===q.kind);
  const opts=ports.map(t=>[t.id,ocnPathProduct(t.net,premOn(t))+(premOn(t)&&t.net!=='cn2'?' +':'')+' · '+cityName(t.city)+' · '+
    fmtG(R.useT[t.id]||0)+' / '+fmtG(ocnPathCap(t))]);
  const select=(k,l,options,val)=>opsSelect(l,'cnPathDraft',{k,a},options,val);
  const kinds=[tr('common.home_broadband'),tr('ops.path.video'),tr('ops.path.game'),tr('ops.path.office'),tr('ops.map.compute_batch')];
  const periods=[tr('ops.map.all_day'),'19–23 UTC+8','23–19 UTC+8'];
  const outbound=tr('ops.path.out'),inbound=tr('ops.path.back'),backup=tr('common.backup');
  const snapshot=R.cnPath?.[ocnPathKey(q)];
  const port=(k,l,alt=false)=>{
    const choices=alt?[['',tr('common.none_304f')],...opts]:opts.slice();
    if(q[k]&&!opts.some(x=>x[0]===q[k]))choices.unshift([q[k],tr('common.no_path')]);
    return select(k,l,choices,q[k]);
  };
  let html=ocnPathDiagnostics(a)+`<section class="hub-card">
    <h3>${tr('ops.path.routes')}</h3>
    <p class="hub-meta">${tr('ops.path.hints')}</p>
    ${select('kind',tr('ops.map.applies_to'),OCN_PATH_CLASSES.map((k,i)=>[k,kinds[i]+(n.rules.some(y=>y.kind===k&&y.a===a)?' ✓':'')]),q.kind)}
    ${select('period','UTC+8',OCN_PATH_PERIODS.map((k,i)=>[k,periods[i]]),q.period)}`;
  if(ports.length||active){
    const data={a,kind:q.kind};
    html+=`<div class="hub-grid"><div>
      ${port('out',outbound)}${port('alt',outbound+' · '+backup,true)}
      ${ocnPathResult(snapshot?.out,outbound)}
    </div><div>
      ${port('back',inbound)}${port('ret',inbound+' · '+backup,true)}
      ${ocnPathResult(snapshot?.back,inbound)}
    </div></div><div class="hub-actions">
      ${opsBtn(tr('utilities.apply'),'cnPathSave',data,'sm pink',!ports.length)}
      ${active?opsBtn(tr('common.remove'),'cnPathClear',data,'ghost sm'):''}
    </div>`;
  }else{
    const liveGws=Object.keys(CN_IGW).filter(g=>popUp(g));
    const gws=liveGws.length?liveGws:Object.keys(CN_IGW).filter(g=>cityOn(g)).slice(0,4);
    html+=`<p class="why">${tr('ux.cn_path_no_port')}</p>
      <div class="hub-actions">${gws.map(g=>opsBtn('📍 '+esc(cityName(g)),'focus',{city:g},'ghost sm')).join('')}</div>`;
  }
  const chosen=[...new Set([q.out,q.alt,q.back,q.ret])].map(id=>ports.find(p=>p.id===id)).filter(Boolean);
  html+='<div class="hub-actions">'+chosen.filter(p=>p.city!==a).map(p=>{
    const label=tr('ops.map.see_upgrades')+' · '+ocnPathProduct(p.net,premOn(p))+' · '+esc(cityName(p.city));
    return cnCity(p.city)?opsBtn(label,'cnOrigin',{v:p.city},'ghost sm'):opsBtn(label,'focus',{city:p.city},'ghost sm');
  }).join('')+'</div></section>';
  if(hyper())return html;
  const x=n.leases.find(y=>y.a===a),g=x?.g||v.pathG||10,t=ocnPathTerms({g});
  const offer=x?null:ocnPathQuote(a,g);
  return html+`<section class="hub-card"><h3>IPLC / IEPL · ${esc(cityName(a))} ↔ ${esc(cityName('hkg'))}</h3>
    <p class="hub-meta">${tr('ops.path.private')}</p>
    ${x?hubKv(fmtG(g)+' · '+dateStr(x.start+90),pct(opsDelivered(R,ocnPathLeaseId(a)))):select('g',tr('ops.extra.capacity'),[10,40,100].map(v=>[v,fmtG(v)]),g)}
    ${hubKv(tr('ops.path.billing'),hubMo(t.gross)+' / '+hubMo(t.cost))}
    ${x?opsBtn(tr('common.cancel_circuit')+' · '+fmt$(t.cost),'cnPathEnd',{a,start:x.start},'ghost sm',t.cost>S.cash):
      offer?opsBtn(tr('ops.path.lease')+' · '+fmt$(t.setup),'cnPathLease',{a,ticket:ocnPathTicket(offer)},'sm',S.cash<t.setup):tr('common.no_path')}
  </section>`;
}
