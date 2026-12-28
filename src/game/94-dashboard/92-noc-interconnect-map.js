/* ---------- Standalone NOC: Carrier/IX Interconnect Board & Map Big Screen ----------
   Dedicated full-viewport operations screens inside the standalone NOC window (?noc=<slot>):
   1. Interconnect view (#nocIc): Transit carriers (regional grades & peering gaps), IX exchanges (load, sessions, DPI),
      PNIs (regional policies), and top interconnected ASNs with live egress mix bars.
   2. Map Big Screen (#nocBigMap): Full-viewport dark operations map with China-standard country borders, zoom/pan,
      region quick-focus presets, layer toggles (borders/links/IX/QoE/detours), floating KPI/alarm HUD, and POP drawer. */

// Compact Carriers & IX view embedded inside the Wallboard's Ports window when toggled to "Interconnect".
function nwPortsIcMini(city){
  const ts=S.transit.filter(t=>!city||t.city===city),ixs=Object.keys(S.ixp).filter(x=>!city||ixCity(x)===city),pnis=S.pni.filter(p=>pniOn(p)&&(!city||p.city===city));
  let h=`<div class="nic-mini-sum"><span>${esc(tr('common.ip_transit'))}: <b>${ts.length}</b></span><span>IX: <b>${ixs.length}</b> (${R.sessions||0} BGP)</span><span>PNI: <b>${pnis.length}</b></span></div>`;
  const iss=(R.icIssues||[]).filter(x=>!city||x.city===city);
  if(iss.length)h+=iss.slice(0,3).map(x=>`<div class="nw-al"><b>${esc(cityName(x.city))} · ${esc(netName(x.carrier))} ↔ ${esc(netName(x.peer))}</b><div class="nw-s">${esc(qoeIssueLine(x))}</div></div>`).join('');
  for(const x of ixs.slice(0,6)){
    const cap=ixCap(x),u=R.useIx[x]||0,f=cap>0?u/cap:0,ses=ixSessions(x).size,mine=!!S.myIx[x];
    h+=`<div class="nw-port"><span class="nw-k" style="background:${CONN_COL.ix}">IX</span><div class="nw-pm"><div class="nw-pt"><b>${esc(ixName(x))}</b> <span class="nw-s">${esc(cityName(ixCity(x)))} · ${ses} BGP${mine?' · ★':''}</span></div><div class="nw-bar"><i style="width:${Math.min(100,f*100).toFixed(1)}%;background:${nwCol(f)}"></i></div><div class="nw-s num">${esc(fmtG(u))} / ${esc(fmtG(cap))}</div></div><b class="nw-pc num" style="color:${nwCol(f)}">${pct(f)}</b></div>`;
  }
  for(const t of ts.slice(0,6)){
    const cap=lagCap(PORT[t.tier].g,t.n),u=R.useT[t.id]||0,f=cap>0?u/cap:0,q=carrierRegQuality(t.net,t.city),g=carrierRegGrade(q);
    h+=`<div class="nw-port"><span class="nw-k" style="background:${CONN_COL.t}">${esc(g)}</span><div class="nw-pm"><div class="nw-pt"><b>${esc(netName(t.net))}</b> <span class="nw-s">${esc(cityName(t.city))} · ${esc(lagName(t.tier,t.n))}</span></div><div class="nw-bar"><i style="width:${Math.min(100,f*100).toFixed(1)}%;background:${t.down>S.day?NW_COL.bad:nwCol(f)}"></i></div><div class="nw-s num">${esc(fmtG(u))} / ${esc(fmtG(cap))}</div></div><b class="nw-pc num" style="color:${t.down>S.day?NW_COL.bad:nwCol(f)}">${t.down>S.day?esc(tr('noc.legend_down')):pct(f)}</b></div>`;
  }
  return h+`<div class="nw-s" style="margin-top:6px"><button type="button" class="nw-mini-btn" data-nc="ic">${esc(tr('noc.open_full_ic'))} →</button></div>`;
}

// ---------- Full Interconnect View (#nocIc) ----------
function nocIcRender(){
  const el=$('nocIc');if(!el||!S)return;
  const A=nwAlarms();NOCW.sum={bad:A.filter(a=>a.k==='bad').length,warn:A.filter(a=>a.k==='warn').length};
  const q=R.qoe||{score:100,grade:'A+',reach:100,peer:100,lat:100,stab:100};
  const egT=R.egT||{},egSum=(egT.c||0)+(egT.p||0)+(egT.ix||0)+(egT.t||0)||1;
  const egSegs=['c','p','ix','t'].map(k=>({k,v:egT[k]||0,p:(egT[k]||0)/egSum,col:EGC[k][1],lbl:EGC[k][0]}));
  // 1. Transit Carriers grouped by carrier id
  const tMap=new Map();
  for(const t of S.transit){
    let o=tMap.get(t.net);
    if(!o)tMap.set(t.net,o={id:t.net,ports:[],use:0,cap:0,p95:0,down:0,minQ:1,warns:[]});
    const cap=lagCap(PORT[t.tier].g,t.n),u=R.useT[t.id]||0,rq=carrierRegQuality(t.net,t.city);
    o.ports.push(t);o.use+=u;o.cap+=cap;o.p95+=R.p95[t.id]||0;if(t.down>S.day)o.down++;if(rq<o.minQ)o.minQ=rq;
    for(const w of carrierCityWarnings(t.net,t.city))if(!o.warns.some(x=>x.key===w.key&&x.city===t.city))o.warns.push({...w,city:t.city});
  }
  const tList=[...tMap.values()].sort((a,b)=>b.use-a.use||b.cap-a.cap);
  const tHtml=tList.length?tList.map(o=>{
    const f=o.cap>0?o.use/o.cap:0,g=carrierRegGrade(o.minQ),gCls=o.minQ>=0.84?'ok':o.minQ>=0.72?'warn':'bad';
    const cities=[...new Set(o.ports.map(p=>cityName(p.city)))].slice(0,5).join(', ')+(o.ports.length>5?` +${o.ports.length-5}`:'');
    const warnLines=o.warns.slice(0,2).map(w=>`<div class="nic-warn">⚠️ ${esc(cityName(w.city))}: ${esc(w.kind==='detour'?tr('ic.warn_detour',{peers:w.peers.slice(0,2).map(netName).join('/'),via:cityName(w.via),ms:w.ms*2}):tr('ic.warn_congested',{peers:w.peers.slice(0,2).map(netName).join('/'),p:Math.round(w.loss*100)}))}</div>`).join('');
    return `<div class="nic-row"><div class="nic-top"><b>${esc(netName(o.id))} <span class="nw-s">AS${NET[o.id].asn}</span></b><span class="nic-badge ${gCls}">${esc(tr('ic.reg_grade',{g}))}</span></div>
      <div class="nw-s">${esc(cities)} · ${o.ports.length}× · P95 ${esc(fmtG(o.p95))}</div>
      <div class="nw-bar"><i style="width:${Math.min(100,f*100).toFixed(1)}%;background:${o.down?NW_COL.bad:nwCol(f)}"></i></div>
      <div class="nic-foot num"><span>${esc(fmtG(o.use))} / ${esc(fmtG(o.cap))}</span><b style="color:${o.down?NW_COL.bad:nwCol(f)}">${o.down?esc(tr('noc.legend_down')):pct(f)}</b></div>${warnLines}</div>`;
  }).join(''):`<p class="nw-empty">${esc(tr('noc.no_transit_yet'))}</p>`;

  // 2. IX Exchanges
  const ixList=Object.keys(S.ixp).map(x=>{
    const cap=ixCap(x),u=R.useIx[x]||0,ses=ixSessions(x),mine=!!S.myIx[x],c=ixCity(x);
    const dpi=mine&&myIxCn(x)?myIxDpiTier(x):null;
    const topM=[...ses].sort((a,b)=>(R.demTo[b]||0)-(R.demTo[a]||0)).slice(0,4).map(netName).join(', ');
    return {x,c,cap,u,f:cap>0?u/cap:0,ses:ses.size,rs:!!S.rs[x],mine,mem:mine?S.myIx[x].members.length:ixMembers(x).length,dpi,topM};
  }).sort((a,b)=>b.u-a.u||b.ses-a.ses);
  const ixHtml=ixList.length?ixList.map(o=>{
    const tag=o.mine?(o.dpi!==null?(o.dpi>=0?`★ ${CN_DPI_TIERS[o.dpi].n}`:'★ DPI OFF'):'★ Self IX'):(o.rs?'RS ON':'Bilateral');
    return `<div class="nic-row"><div class="nic-top"><b>${esc(ixName(o.x))} <span class="nw-s">${esc(cityName(o.c))}</span></b><span class="nic-badge ${o.mine?'ok':o.rs?'info':'warn'}">${esc(tag)}</span></div>
      <div class="nw-s">${o.ses} BGP · ${o.mem} ${esc(tr('noc.members'))}${o.topM?` · ${esc(o.topM)}`:''}</div>
      <div class="nw-bar"><i style="width:${Math.min(100,o.f*100).toFixed(1)}%;background:${nwCol(o.f)}"></i></div>
      <div class="nic-foot num"><span>${esc(fmtG(o.u))} / ${esc(fmtG(o.cap))}</span><b style="color:${nwCol(o.f)}">${pct(o.f)}</b></div></div>`;
  }).join(''):`<p class="nw-empty">${esc(tr('noc.no_ix_yet'))}</p>`;

  // 3. PNIs & Top Interconnected ASNs
  const pniList=S.pni.filter(pniOn).map(p=>{
    const cap=lagCap(pniG(p),p.n),u=R.usePni[p.id]||0,P=netPolAt(p.net,p.city);
    return {p,cap,u,f:cap>0?u/cap:0,pol:P.pol,fee:P.pol==='paid'&&!paidFree(NET[p.net],p.city)?P.paidFee:0};
  }).sort((a,b)=>b.u-a.u);
  const pniHtml=pniList.length?pniList.slice(0,12).map(o=>`<div class="nic-row"><div class="nic-top"><b>${esc(netName(o.p.net))} <span class="nw-s">${esc(cityName(o.p.city))}</span></b><span class="nic-badge ${o.pol==='paid'?'warn':'ok'}">${esc(npolL(o.pol))}${o.fee?` ${fmt$(o.fee)}`:''}</span></div>
    <div class="nw-bar"><i style="width:${Math.min(100,o.f*100).toFixed(1)}%;background:${nwCol(o.f)}"></i></div>
    <div class="nic-foot num"><span>${esc(fmtG(o.u))} / ${esc(fmtG(o.cap))} (${(o.p.n||1)>1?o.p.n+'×':''}${esc(pniPN(o.p))})</span><b style="color:${nwCol(o.f)}">${pct(o.f)}</b></div></div>`).join(''):`<p class="nw-empty">${esc(tr('noc.no_pni_yet'))}</p>`;

  // Top 18 interconnected ASNs by live traffic
  const asnRows=Object.entries(R.netEg||{}).map(([id,eg])=>{
    const tot=(eg.c||0)+(eg.p||0)+(eg.ix||0)+(eg.t||0);
    return {id,n:NET[id],eg,tot,st:pniStat(id,null)};
  }).filter(x=>x.n&&x.tot>0.01).sort((a,b)=>b.tot-a.tot).slice(0,18);
  const asnHtml=asnRows.length?`<div class="nic-asns">${asnRows.map(x=>{
    const segs=['c','p','ix','t'].map(k=>x.eg[k]>0?`<i style="width:${(x.eg[k]/x.tot*100).toFixed(1)}%;background:${EGC[k][1]}" title="${esc(EGC[k][0])}: ${esc(fmtG(x.eg[k]))}"></i>`:'').join('');
    const mode=x.st.k==='else'||x.st.k==='here'?'PNI':x.st.k==='ix'?'IX':x.st.k==='cone'?'Cone':'Transit';
    const cls=mode==='PNI'||mode==='IX'?'ok':mode==='Cone'?'info':'warn';
    return `<div class="nic-asn"><div class="nic-top"><b>${esc(netName(x.n))} <span class="nw-s">AS${x.n.asn}</span></b><span class="num">${esc(fmtG(x.tot))} <span class="nic-badge ${cls}">${mode}</span></span></div><div class="nic-mix">${segs}</div></div>`;
  }).join('')}</div>`:`<p class="nw-empty">${esc(tr('common.nothing_yet'))}</p>`;

  // Active regional carrier interconnect alerts
  const issHtml=(R.icIssues||[]).length?`<div class="nw-panel nic-issues"><div class="nw-h"><h3>🔀 ${esc(tr('ic.noc_title'))}</h3><span class="nw-s">${R.icIssues.length}</span></div><div class="nic-iss-list">${R.icIssues.map(x=>`<div class="nw-al"><b>${esc(cityName(x.city))} · ${esc(netName(x.carrier))} ↔ ${esc(netName(x.peer))}</b><div class="nw-s">${esc(qoeIssueLine(x))}</div></div>`).join('')}</div></div>`:'';

  const h=`<div class="nic-top-strip">
    <div class="nw-panel nic-kpi"><div class="nw-l">${esc(tr('qoe.title'))}</div><div class="nw-v num" style="color:${q.score>=80?NW_COL.ok:q.score>=62?NW_COL.warn:NW_COL.bad}">${q.score} <small>${q.grade}</small></div>
      <div class="nic-qsub"><span>${esc(tr('qoe.reach'))} <b>${q.reach}</b></span><span>${esc(tr('qoe.peer'))} <b>${q.peer}</b></span><span>${esc(tr('qoe.lat'))} <b>${q.lat}</b></span><span>${esc(tr('qoe.stab'))} <b>${q.stab}</b></span></div></div>
    <div class="nw-panel nic-kpi nic-kpi-mix"><div class="nw-l">${esc(tr('noc.egress_mix'))} · ${esc(fmtG(R.served))}</div>
      <div class="nic-mix big">${egSegs.map(s=>s.v>0?`<i style="width:${(s.p*100).toFixed(1)}%;background:${s.col}" title="${esc(s.lbl)}: ${esc(fmtG(s.v))}"></i>`:'').join('')}</div>
      <div class="nw-legend">${egSegs.map(s=>`<span><i style="background:${s.col}"></i>${esc(s.lbl)} <b class="num">${esc(fmtG(s.v))}</b> (${pct(s.p)})</span>`).join('')}</div></div>
    <div class="nw-panel nic-kpi"><div class="nw-l">${esc(tr('noc.interconnect'))}</div><div class="nw-v num">${tList.length} / ${ixList.length} / ${pniList.length}</div>
      <div class="nw-s">${esc(tr('noc.ic_counts_sub',{bgp:R.sessions||0,warn:(R.icIssues||[]).length}))}</div></div>
  </div>
  ${issHtml}
  <div class="nic-grid">
    <section class="nw-panel"><div class="nw-h"><h3>🌐 ${esc(tr('noc.ic_transit'))}</h3><span class="nw-s">${tList.length}</span></div>${tHtml}</section>
    <section class="nw-panel"><div class="nw-h"><h3>🏛️ ${esc(tr('noc.ic_ix'))}</h3><span class="nw-s">${ixList.length} · ${R.sessions||0} BGP</span></div>${ixHtml}</section>
    <section class="nw-panel"><div class="nw-h"><h3>🔗 ${esc(tr('noc.ic_pni'))}</h3><span class="nw-s">${pniList.length}</span></div>${pniHtml}</section>
  </div>
  <section class="nw-panel" style="margin-top:10px"><div class="nw-h"><h3>📊 ${esc(tr('noc.ic_top_asns'))}</h3><span class="nw-s">${asnRows.length}</span></div>${asnHtml}</section>`;
  if(el._h!==h){el._h=h;morph(el,h);}
}

// ---------- Full-Viewport Map Big Screen (#nocBigMap) ----------
const BM_REGS=[
  {id:'global',k:N_('noc.reg_global'),box:null},
  {id:'cn',k:N_('common.china'),cities:['urc','pek','hrb','sha','gzh','hak','tpe','hkg']},
  {id:'as',k:N_('common.asia'),cities:['bom','sin','hkg','tok','icn','tpe','jkt','syd']},
  {id:'eu',k:N_('common.europe'),cities:['lis','lon','fra','ams','sto','ath','ist','mos']},
  {id:'am',k:N_('common.americas'),cities:['sea','sjc','lax','nyc','mia','mex','sao','scl']},
  {id:'meaf',k:N_('noc.reg_meaf'),cities:['cai','dxb','ruh','lag','nbo','jnb']}
];
function bmFullBox(){if(!NOCW.box)NOCW.box=nwMapBox();return NOCW.box;}
function bmClampBox(b){
  const F=bmFullBox(),minW=F[2]*0.12,maxW=F[2];
  let [x,y,w,h]=b;
  w=clamp(w,minW,maxW);h=w*F[3]/F[2];
  x=clamp(x,F[0],F[0]+F[2]-w);y=clamp(y,F[1],F[1]+F[3]-h);
  return [Math.round(x),Math.round(y),Math.round(w),Math.round(h)];
}
function bmFocusRegion(id){
  const F=bmFullBox(),r=BM_REGS.find(x=>x.id===id);
  NOCW.bm.reg=r?r.id:'global';
  if(!r||!r.cities){NOCW.bm.box=F.slice();return;}
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const cid of r.cities){const C=CITY[cid];if(!C)continue;x0=Math.min(x0,C.x);x1=Math.max(x1,C.x);y0=Math.min(y0,C.y);y1=Math.max(y1,C.y);}
  if(!Number.isFinite(x0)){NOCW.bm.box=F.slice();return;}
  const padX=Math.max(90,(x1-x0)*0.22),padY=Math.max(55,(y1-y0)*0.25);
  let w=(x1-x0)+padX*2,h=(y1-y0)+padY*2;
  const ar=F[2]/F[3];
  if(w/h<ar)w=h*ar;else h=w/ar;
  const cx=(x0+x1)/2,cy=(y0+y1)/2;
  NOCW.bm.box=bmClampBox([cx-w/2,cy-h/2,w,h]);
}
function bmZoom(dir){
  const F=bmFullBox();
  if(dir==='reset'){NOCW.bm.reg='global';NOCW.bm.box=F.slice();return;}
  const cur=NOCW.bm.box||F.slice(),f=dir==='in'?0.72:1.38;
  const cx=cur[0]+cur[2]/2,cy=cur[1]+cur[3]/2,nw=cur[2]*f,nh=cur[3]*f;
  NOCW.bm.reg='';NOCW.bm.box=bmClampBox([cx-nw/2,cy-nh/2,nw,nh]);
}
function bmBind(el){
  if(!el||el._bmBound)return;el._bmBound=true;
  let drag=null;
  el.addEventListener('wheel',e=>{
    if(NOCW.view!=='map'||!e.target.closest('.bm-canvas'))return;
    e.preventDefault();
    const F=bmFullBox(),cur=NOCW.bm.box||F.slice(),svg=el.querySelector('.bm-svg');
    const r=svg&&svg.getBoundingClientRect();
    const fx=r&&r.width?(e.clientX-r.left)/r.width:0.5,fy=r&&r.height?(e.clientY-r.top)/r.height:0.5;
    const f=e.deltaY<0?0.8:1.25,nw=cur[2]*f,nh=cur[3]*f;
    const ax=cur[0]+cur[2]*fx,ay=cur[1]+cur[3]*fy;
    NOCW.bm.reg='';NOCW.bm.box=bmClampBox([ax-nw*fx,ay-nh*fy,nw,nh]);
    nocBigMapRender();
  },{passive:false});
  el.addEventListener('pointerdown',e=>{
    if(NOCW.view!=='map'||e.button||!e.target.closest('.bm-canvas')||e.target.closest('[data-nc],button'))return;
    const svg=el.querySelector('.bm-svg'),r=svg&&svg.getBoundingClientRect();if(!r||!r.width)return;
    const cur=NOCW.bm.box||bmFullBox().slice();
    drag={x:e.clientX,y:e.clientY,b:cur.slice(),sx:cur[2]/r.width,sy:cur[3]/r.height,moved:false};
  });
  addEventListener('pointermove',e=>{
    if(!drag)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.abs(dx)>3||Math.abs(dy)>3)drag.moved=true;
    if(!drag.moved)return;
    NOCW.bm.reg='';
    NOCW.bm.box=bmClampBox([drag.b[0]-dx*drag.sx,drag.b[1]-dy*drag.sy,drag.b[2],drag.b[3]]);
    const svg=el.querySelector('.bm-svg');if(svg)svg.setAttribute('viewBox',NOCW.bm.box.join(' '));
  });
  const end=()=>{if(drag){const m=drag.moved;drag=null;if(m)nocBigMapRender();}};
  addEventListener('pointerup',end);addEventListener('pointercancel',end);
}
function bmInspectorHtml(c){
  if(!c||!S.pops[c])return '';
  const C=CITY[c],p=S.pops[c],q=R.qoeCity&&R.qoeCity[c];
  const nl=R.nodeLoad[c]||0,nc=R.nodeCap[c]||1,ru=nl/nc;
  const ts=S.transit.filter(t=>t.city===c),ixs=Object.keys(S.ixp).filter(x=>ixCity(x)===c),pnis=S.pni.filter(x=>x.city===c&&pniOn(x));
  const ls=S.links.filter(l=>l.a===c||l.b===c);
  const sub=(l,v)=>`<div class="bm-qrow"><span>${esc(l)}</span><div class="nw-bar"><i style="width:${v}%;background:${v>=80?NW_COL.ok:v>=62?NW_COL.warn:NW_COL.bad}"></i></div><b class="num">${v}</b></div>`;
  return `<aside class="bm-insp"><div class="bm-insp-h"><div><div class="nw-l">${esc(REG[C.reg]||C.reg)} · ${esc(c.toUpperCase())}</div><h3>${esc(cityName(c))}</h3></div><button type="button" data-nc="bmClose" class="bm-x" aria-label="${esc(tr('common.close'))}">×</button></div>
    <div class="bm-insp-b">
      ${q?`<div class="bm-qbox"><div class="nic-top"><span>${esc(tr('qoe.title'))}</span><b class="num" style="color:${q.score>=80?NW_COL.ok:q.score>=62?NW_COL.warn:NW_COL.bad}">${q.score}/100 (${q.grade})</b></div>${sub(tr('qoe.reach'),q.reach)}${sub(tr('qoe.peer'),q.peer)}${sub(tr('qoe.lat'),q.lat)}${sub(tr('qoe.stab'),q.stab)}</div>`:''}
      <div class="bm-sec"><div class="nw-l">${esc(tr('common.router_load'))}</div><div class="nw-s">${p.routers||1} × ${esc(RG[p.rgen||0].n)} · ${esc(fmtG(nl))} / ${esc(fmtG(nc))} (${pct(ru)})</div><div class="nw-bar"><i style="width:${Math.min(100,ru*100).toFixed(1)}%;background:${nwCol(ru)}"></i></div></div>
      <div class="bm-sec"><div class="nw-l">${esc(tr('common.ip_transit'))} (${ts.length})</div>${ts.length?ts.map(t=>{const cap=lagCap(PORT[t.tier].g,t.n),u=R.useT[t.id]||0,f=cap>0?u/cap:0,g=carrierRegGrade(carrierRegQuality(t.net,c));return `<div class="bm-item"><span>${esc(netName(t.net))} <small class="nic-badge ${g==='A+'||g==='A'?'ok':g==='B'?'warn':'bad'}">${g}</small></span><b class="num" style="color:${t.down>S.day?NW_COL.bad:nwCol(f)}">${esc(fmtG(u))}</b></div>`;}).join(''):`<div class="nw-s">—</div>`}</div>
      <div class="bm-sec"><div class="nw-l">IX (${ixs.length})</div>${ixs.length?ixs.map(x=>{const cap=ixCap(x),u=R.useIx[x]||0,ses=ixSessions(x).size;return `<div class="bm-item"><span>${esc(ixName(x))} (${ses} BGP)</span><b class="num">${esc(fmtG(u))} / ${esc(fmtG(cap))}</b></div>`;}).join(''):`<div class="nw-s">—</div>`}</div>
      <div class="bm-sec"><div class="nw-l">PNI (${pnis.length})</div>${pnis.length?pnis.slice(0,8).map(x=>`<div class="bm-item"><span>${esc(netName(x.net))}</span><b class="num">${esc(fmtG(R.usePni[x.id]||0))}</b></div>`).join(''):`<div class="nw-s">—</div>`}</div>
      <div class="bm-sec"><div class="nw-l">${esc(tr('common.links'))} (${ls.length})</div>${ls.slice(0,6).map(l=>{const o=l.a===c?l.b:l.a,cap=capOf(l),u=cap>0?(R.load[l.id]||0)/cap:0,dn=linkDown(l);return `<div class="bm-item"><span>⇄ ${esc(cityName(o))}</span><b class="num" style="color:${dn?NW_COL.bad:nwCol(u)}">${dn?esc(tr('noc.legend_down')):pct(u)}</b></div>`;}).join('')}</div>
      <div class="bm-acts">${btn(tr('common.open'),'popGo',{city:c},'pink sm')}</div>
    </div></aside>`;
}
function nocBigMapRender(){
  const el=$('nocBigMap');if(!el||!S)return;
  const F=bmFullBox();
  if(!NOCW.bm.box)NOCW.bm.box=F.slice();
  const box=NOCW.bm.box,L=NOCW.bm.layers,scale=box[2]/F[2]; // 1 = global, smaller = zoomed in
  const A=nwAlarms();NOCW.sum={bad:A.filter(a=>a.k==='bad').length,warn:A.filter(a=>a.k==='warn').length};
  // Links
  let gLinks='',gDetours='',gIx='',gPops='',gLabs='';
  if(L.links){
    const by=new Map();
    for(const l of S.links){const k=edgeKey(l);let e=by.get(k);if(!e)by.set(k,e={k,a:l.a,b:l.b,load:0,cap:0,up:0});if(!linkDown(l)&&!l.standby){e.up++;e.load+=(R.load&&R.load[l.id])||0;e.cap+=capOf(l)||0;}}
    const E=[...by.values()],fl=new Set(E.filter(e=>e.load>0&&e.up).sort((a,b)=>b.load-a.load).slice(0,60).map(e=>e.k));
    for(const e of E){
      const A0=CITY[e.a],B0=CITY[e.b],dx=wrapDx(A0.x,B0.x),bx=A0.x+dx,u=e.cap>0?e.load/e.cap:0,len=Math.hypot(dx,B0.y-A0.y);
      const arc=o=>`M${Math.round(A0.x+o)} ${Math.round(A0.y)}Q${Math.round(A0.x+o+dx/2)} ${Math.round((A0.y+B0.y)/2-len*0.09)} ${Math.round(bx+o)} ${Math.round(B0.y)}`;
      const d=arc(0)+(bx<0?arc(W):bx>W?arc(-W):''),col=e.up?nwCol(u):NW_COL.bad,wd=((e.up?1.6+Math.min(3.8,Math.log10(1+e.cap)*0.85):2.5)*Math.max(0.45,scale)).toFixed(2);
      gLinks+=`<path class="nw-link${e.up?'':' down'}" d="${d}" stroke="${col}" stroke-width="${wd}"/>`;
      if(fl.has(e.k))gLinks+=`<path class="nw-flow" d="${d}" stroke-width="${wd}"/>`;
    }
  }
  // Active carrier peering detour arcs
  if(L.detour&&(R.icIssues||[]).length){
    const seen=new Set();
    for(const x of R.icIssues){
      if(x.kind!=='detour'||!CITY[x.city]||!CITY[x.via])continue;
      const k=x.city+'>'+x.via;if(seen.has(k))continue;seen.add(k);
      const A0=CITY[x.city],B0=CITY[x.via],dx=wrapDx(A0.x,B0.x),bx=A0.x+dx,len=Math.hypot(dx,B0.y-A0.y);
      const d=`M${Math.round(A0.x)} ${Math.round(A0.y)}Q${Math.round(A0.x+dx/2)} ${Math.round((A0.y+B0.y)/2-len*0.14)} ${Math.round(bx)} ${Math.round(B0.y)}`;
      gDetours+=`<path class="bm-detour" d="${d}" stroke-width="${(2.2*Math.max(0.45,scale)).toFixed(2)}"><title>${esc(qoeIssueLine(x))}</title></path>`;
    }
  }
  // IX Hubs overlay
  const ixByCity={};
  for(const x of Object.keys(S.ixp)){const c=ixCity(x);if(!CITY[c])continue;const o=ixByCity[c]||(ixByCity[c]={ses:0,u:0,n:0});o.ses+=ixSessions(x).size;o.u+=R.useIx[x]||0;o.n++;}
  if(L.ix){
    for(const [c,o] of Object.entries(ixByCity)){
      const C=CITY[c],r=(12+Math.min(10,Math.sqrt(o.ses)))*Math.max(0.42,scale);
      gIx+=`<circle class="bm-ix-ring" cx="${Math.round(C.x)}" cy="${Math.round(C.y)}" r="${r.toFixed(1)}" stroke-width="${(2*Math.max(0.45,scale)).toFixed(2)}"/>`;
    }
  }
  // POPs
  const inc=new Set();for(const i of S.inc)if(i.until>S.day&&isCity(i.ref))inc.add(i.ref);for(const a of ddosAll())inc.add(a.city);
  const popKeys=Object.keys(S.pops),dotR=Math.max(3.6,8.2*Math.max(0.45,scale)),fs=Math.max(9.5,20*Math.max(0.45,scale));
  for(const c of popKeys){
    const C=CITY[c],up=popUp(c),u=(R.nodeLoad[c]||0)/(R.nodeCap[c]||1),q=R.qoeCity&&R.qoeCity[c];
    const alarm=!up||inc.has(c),on=NOCW.bm.pop===c;
    const col=!up?NW_COL.bad:L.qoe&&q?(q.score>=80?NW_COL.ok:q.score>=62?NW_COL.warn:NW_COL.bad):nwCol(u);
    gPops+=`<g class="nw-pop${alarm?' alarm':''}${on?' on':''}" data-nc="bmPop:${c}"><title>${esc(cityName(c))}${q?` · QoE ${q.score} (${q.grade})`:''} · ${pct(u)}</title>
      <circle class="nw-hit" cx="${Math.round(C.x)}" cy="${Math.round(C.y)}" r="${(dotR*2.4).toFixed(1)}"/>
      ${alarm?`<circle class="nw-ring" cx="${Math.round(C.x)}" cy="${Math.round(C.y)}" r="${(dotR*1.8).toFixed(1)}" stroke="${NW_COL.bad}" stroke-width="${(3*Math.max(0.45,scale)).toFixed(2)}"/>`:''}
      ${on?`<circle class="nw-sel" cx="${Math.round(C.x)}" cy="${Math.round(C.y)}" r="${(dotR*2).toFixed(1)}" stroke-width="${(2.6*Math.max(0.45,scale)).toFixed(2)}"/>`:''}
      <circle class="nw-dot" cx="${Math.round(C.x)}" cy="${Math.round(C.y)}" r="${(on?dotR*1.25:dotR).toFixed(1)}" fill="${col}" stroke-width="${(2.2*Math.max(0.45,scale)).toFixed(2)}"/></g>`;
    const showLab=on||alarm||scale<0.55||popKeys.length<=18||u>=0.75||!!ixByCity[c];
    if(showLab){
      const tag=L.qoe&&q&&scale<0.7?` ${q.score}`:L.ix&&ixByCity[c]&&scale<0.7?` IX:${ixByCity[c].ses}`:'';
      gLabs+=`<text class="bm-lab" x="${Math.round(C.x+dotR*1.5)}" y="${Math.round(C.y+fs*0.34)}" font-size="${fs.toFixed(1)}" stroke-width="${(fs*0.26).toFixed(1)}">${esc(cityName(c)+tag)}</text>`;
    }
  }
  const q=R.qoe||{score:100,grade:'A+'};
  const layerBtn=(k,lbl)=>`<button type="button" data-nc="bmLayer:${k}" class="${L[k]?'on':''}" aria-pressed="${L[k]}">${esc(lbl)}</button>`;
  const tickItems=[...A.filter(a=>a.k==='bad').slice(0,2).map(a=>`<div class="bm-trow bad">● ${a.t}</div>`),...(R.icIssues||[]).slice(0,2).map(x=>`<button type="button" class="bm-trow warn" data-nc="bmPop:${x.city}">🔀 ${esc(cityName(x.city))} · ${esc(netName(x.carrier))} ↔ ${esc(netName(x.peer))} (${x.kind==='detour'?`+${Math.round(x.ms)}ms`:`${Math.round(x.loss*100)}%`})</button>`)];
  const h=`<div class="bm-wrap">
    <div class="bm-hud">
      <div class="bm-stat"><span>${esc(tr('common.traffic_now'))}</span><b class="num">${esc(fmtG(R.served))}</b></div>
      <div class="bm-stat"><span>QoE</span><b class="num" style="color:${q.score>=80?NW_COL.ok:q.score>=62?NW_COL.warn:NW_COL.bad}">${q.score} (${q.grade})</b></div>
      <div class="bm-stat"><span>${esc(tr('common.peering_ratio'))}</span><b class="num">${pct(R.peerShare||0)}</b></div>
      <div class="bm-stat"><span>BGP / IX</span><b class="num">${R.sessions||0} / ${Object.keys(S.ixp).length}</b></div>
      <div class="bm-stat ${NOCW.sum.bad?'bad':NOCW.sum.warn?'warn':''}"><span>${esc(tr('noc.alarms'))}</span><b class="num">${NOCW.sum.bad+NOCW.sum.warn}</b></div>
    </div>
    <div class="bm-ctl">
      <div class="bm-grp">${BM_REGS.map(r=>`<button type="button" data-nc="bmReg:${r.id}" class="${NOCW.bm.reg===r.id?'on':''}">${esc(tr(r.k))}</button>`).join('')}</div>
      <div class="bm-grp">${layerBtn('borders',tr('noc.layer_borders'))}${layerBtn('links',tr('noc.layer_links'))}${layerBtn('ix',tr('noc.layer_ix'))}${layerBtn('qoe',tr('noc.layer_qoe'))}${layerBtn('detour',tr('noc.layer_detour'))}</div>
      <div class="bm-grp bm-z"><button type="button" data-nc="bmZoom:in" title="Zoom in">+</button><button type="button" data-nc="bmZoom:out" title="Zoom out">−</button><button type="button" data-nc="bmZoom:reset">⟲</button></div>
    </div>
    <div class="bm-canvas"><svg class="bm-svg" viewBox="${box.join(' ')}" role="img" aria-label="${esc(tr('noc.big_map'))}">
      <g class="nw-land"><path d="${nwLand()}"/>${L.borders?`<path class="nw-bdr" d="${nwBorders()}" style="stroke-width:${(1.1*Math.max(0.45,scale)).toFixed(2)}"/><path class="nw-bdr-sar" d="${nwBordersSar()}" style="stroke-width:${(1.1*Math.max(0.45,scale)).toFixed(2)}"/>`:''}</g>
      ${gLinks}${gDetours}${gIx}${gPops}${gLabs}
    </svg></div>
    ${tickItems.length?`<div class="bm-tick">${tickItems.join('')}</div>`:''}
    ${bmInspectorHtml(NOCW.bm.pop)}
  </div>`;
  if(el._h!==h){el._h=h;morph(el,h);}
}
