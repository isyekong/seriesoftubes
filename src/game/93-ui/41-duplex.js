// Every direction is named from the player's point of view. The same link
// can be drawn in the opposite order in a bundle or in the selected drawer.
function duplexMeters(l,cap,dirs,hours,at){
  const ends=l?[esc(cityName(l.a)),esc(cityName(l.b))]:null;
  const labels=ends?ends.map((c,i)=>c+' → '+ends[1-i]):[tr('duplex.rx'),tr('duplex.tx')];
  return '<div class="dp-meters">'+dirs.map((g,i)=>{
    const a=hours?.[i],peak=a?Math.max(...a):g,value=a&&at!=null?a[at]:peak,u=cap>0?value/cap:0;
    let note='';
    if(peak>0){
      if(a){
        const slot=opsBusyWindow(l,a,peak,.9);
        const from=slot.hours===24?'':opsTideHH(slot.from)+' UTC · ';
        note=`<small title="${esc(tr('duplex.peak_note'))}">${from}${tr('duplex.peak',{n:slot.hours})}</small>`;
      }else note=`<small>${tr('duplex.steady')}</small>`;
    }
    return `<div class="dp-lane">
      <div><b>${labels[i]}</b><strong>${fmtG(value)} · ${cap?pct(u):'—'}</strong></div>
      <div class="bar ${barCls(u)}" aria-hidden="true"><i style="width:${Math.min(100,u*100)}%"></i></div>
      ${note}</div>`;
  }).join('')+'</div>';
}
function duplexActions(l,dirs,market){
  if(pzOn())return '';
  if(chFrozen()||linkDown(l)||!capOf(l))return duplexOffer(l);
  const target=dirs[0]>=dirs[1]?l.b:l.a,city=S.pops[target]?target:l.a,at={city:esc(cityName(city))};
  const out=[];
  if(S.pops[city]&&!l.l2Only&&!S.ar){
    if(!hyper()&&NETS.some(n=>n.cache&&cacheOkAt(n,city)))out.push(btn(tr('duplex.cache_at',at),'procOpen',{city,kind:'c'},'ghost sm'));
    if(NETS.some(n=>!n.fed&&n.pops.includes(city)))out.push(btn(tr('duplex.peer_at',at),'procOpen',{city,kind:'p'},'ghost sm'));
  }
  if(opsOn()&&hubUnlocked('tide')&&(l.kind==='wave'||l.kind==='df')){
    out.push(btn(tr('ops.map.see_upgrades'),'hubPanel',{id:l.id,part:'build'},'sm'));
    if(market&&omRoutes().get(edgeKey(l))?.wave)out.push(btn(tr('ops.map.short_lease'),'hubPanel',{id:l.id,part:'buy'},'sm'));
  }
  out.push(duplexOffer(l));
  return out.join('');
}
function duplexBasicLink(l,cap=capOf(l),actions=true){
  const d=spanLoads([l],l.a);
  return duplexMeters(l,cap,d,R.tide?.series?.loadDir?.[l.id])+
    (actions?`<div class="hub-actions dp-quick">${duplexActions(l,d,false)}</div>`:'');
}

// Peak heat and the invoice are daily values. In tide mode the RX/TX
// readout follows the current UTC hour while the same port stays open.
const DP_PORTS={t:'useTDir',ix:'useIxDir',p:'usePniDir',c:'useCacheDir'};
const duplexHour=()=>clamp(NOC.win?NOC.hour||0:Math.floor(acc*24/DAY_MS),0,23);
function duplexRead(key,ids,h=duplexHour()){
  let rx=0,tx=0;
  for(const id of ids){
    const pair=R.tide?.series?.[key]?.[id];
    const dir=R[key]?.[id];
    rx+=pair?.[0][h]??dir?.[0]??0;
    tx+=pair?.[1][h]??dir?.[1]??0;
  }
  return [rx,tx];
}
function duplexPort(kind,id){
  const key=DP_PORTS[kind];
  if(!key)return '';
  const ids=Array.isArray(id)?id:[id],h=duplexHour(),[rx,tx]=duplexRead(key,ids,h).map(g=>fmtG(g));
  const ref=kind==='p'?R.p95Pni:kind==='ix'?R.p95Ix:null;
  const live=R.tide?.series?.[key];
  return `<div class="dp-port"${live?` data-dp="${esc(JSON.stringify([key,ids]))}"`:''}>
    ${live?`<time>${opsTideHH(h)} UTC</time>`:''}<span>${tr('duplex.rx')} <b>${rx}</b></span><span>${tr('duplex.tx')} <b>${tx}</b></span>
    ${ref?`<span>${tr('duplex.ref',{g:fmtG(ref[id]||0)})}</span>`:''}</div>`;
}
let DP_LAST=0,DP_HOUR=-1;
function duplexClock(now){
  if(UI.speed&&now-DP_LAST<500)return;
  const h=duplexHour();
  if(h===DP_HOUR)return;
  DP_LAST=now;DP_HOUR=h;
  for(const root of [$('panel'),$('dash')]){
    if(root.hidden)continue;
    for(const el of root.querySelectorAll('[data-dp]')){
      const [key,ids]=JSON.parse(el.dataset.dp),values=duplexRead(key,ids,h);
      el.querySelector('time').textContent=opsTideHH(h)+' UTC';
      el.querySelectorAll('b').forEach((v,i)=>{const txt=fmtG(values[i]);if(v.textContent!==txt)v.textContent=txt;});
    }
  }
}

// Reach, quality and resilience answer different questions. Pending N−1
// runs are never displayed as a failed test or evaluated while rendering.
const DP_ROUTES={missing:N_('duplex.missing'),ipt:N_('duplex.ipt'),cone:N_('duplex.cone'),direct:N_('duplex.direct')};
const dpPct=x=>x==null?'—':Math.floor(clamp(x,0,1)*10000+1e-8)/100+'%';
function duplexReach(){
  const tile=(name,value)=>`<div><span>${name}</span><b>${value}</b></div>`;
  const n=t1Resilience(true),rate=n==null?tr('duplex.run'):dpPct(n);
  return `<div class="dp-reach">
    ${tile(tr('duplex.public'),dpPct(reachSolo()))}
    ${tile(tr('duplex.independent'),dpPct(R.reachIndependent??R.reachNT))}
    ${tile(tr('duplex.delivered'),dpPct(R.demand>0?R.served/R.demand:null))}
    ${t1Global()?`<button data-act="t1Open"><span>${tr('duplex.retained')}</span><b>${rate}</b></button>`:tile(tr('duplex.retained'),dpPct(n))}
  </div>`;
}
function duplexRoute(id,cached){
  if(!R.reachable[id]||R.graceOnly?.[id])return 'missing';
  if(cached.has(id))return 'direct';
  if(!R.nt[id])return 'ipt';
  return R.cone[id]?'cone':'direct';
}
function duplexVia(n,open,cached){
  const id=n.id,x=R.coneCost?.[id];
  if(R.graceOnly?.[id])return `<span class="pchip">${tr('duplex.grace')}</span>`;
  // A session on an unavailable port is not an active route.
  const route=duplexRoute(id,cached);
  if(route==='missing')return `<span class="pchip pk-none">${PNI_ICON.none} ${tr('duplex.missing')}</span>`;
  if(route==='ipt')return `<span class="pchip pk-t">${PNI_ICON.t} ${tr('duplex.ipt')}</span>`;
  const by=route==='cone'&&coneCarrier(id),cone=by?tr('pni_list.chip_via_cone',{net:netName(by)}):tr('pni_list.chip_via_a_cone');
  const chip=route==='cone'?`<span class="pchip pk-cone">${PNI_ICON.cone} ${by?.type==='t1'?TYPE_L.t1+' · ':''}${esc(cone)}</span>`:
    cached.has(id)?`<span class="pchip">${tr('duplex.cached')}</span>`:pniChip(id,null);
  if(!x&&!(open&&route==='cone'))return chip;
  const loss=x?(route==='cone'?'':tr('duplex.cone')+' · ')+tr('duplex.cone_cost',{ms:x.ms.toFixed(1),p:dpPct(x.eve)}):tr('duplex.cone_idle');
  return chip+`<span class="meta dp-loss">${loss}</span>`;
}
function duplexAtCity(l,c){
  const [tx,rx]=spanLoads([l],c);
  return `<div class="dp-port"><span>${tr('duplex.rx')} <b>${fmtG(rx)}</b></span><span>${tr('duplex.tx')} <b>${fmtG(tx)}</b></span></div>`;
}
