/* ---------- The Peering tab, in sections ----------
   A big POP has several exchanges, a dozen or two PNIs and a shelf of caches: pages of scrolling on a phone. So the tab
   is three sections (48-panel-folds.js), each a heading with a one-line summary: how much you have there, how much it
   carries, and a flag for what needs you (a port running hot, peers that would say yes, a PNI worth ordering, a cache
   to ask for). Inside, every exchange, PNI and cache you have is one short row with its controls behind "Change". */
const ixBare=h=>h.replace(/^<section><h3>.*?<\/h3>/,'').replace(/<\/section>$/,'');
// Outcast (#555): public exchanges are never yours to join, so only the ones you founded are counted.
function peerIx(c){const all=ixIdsIn(c),out=modeOn('outcast'),ids=out?all.filter(x=>S.myIx[x]):all,v=pnVet(),multi=ids.length>1;
  if(!ids.length||!ixName(ids[0]))return {sum:out&&all.length?tr('peer_sections.outcast_off_limits'):tr('common.none'),tot:0,body:()=>ixBare(ixBlock(c,false))};
  const X=ids.map(x=>{const on=S.ixp[x]!==undefined,mine=!!S.myIx[x],u=on?R.useIx[x]||0:0,cap=on?ixCap(x):0,set=on?ixSessions(x):null,ms=ixMembers(x),down=!!(on&&S.ev.ixdown&&S.ev.ixdown[x]>S.day),
    dpiNeed=on&&mine&&myIxCn(x)&&myIxDpiTier(x)<(S.myIx[x].fab|0),dpiOff=on&&mine&&myIxCn(x)&&myIxDpiTier(x)<0,
    ask=on&&!mine?ms.filter(id=>netKeep(NET[id],false,c)&&!set.has(id)&&peerOk(id,'ix',x).ok).length:0,hot=on&&cap>0&&u/cap>=0.9;
    return {x,on,mine,u,cap,set,ms,down,dpiNeed,dpiOff,ask,hot,flag:hot||down||dpiNeed||ask>0,match:!netFiltered()||ms.some(id=>netKeep(NET[id],!!set&&set.has(id),c))};});
  const J=X.filter(i=>i.on),hot=J.filter(i=>i.hot).length,ask=J.reduce((a,i)=>a+i.ask,0),flags=[];
  if(J.some(i=>i.down))flags.push(['restrictive',tr('common.outage')]);
  if(J.some(i=>i.dpiNeed))flags.push(['restrictive',tr('china.dpi_flag')]);
  if(hot)flags.push(['restrictive',tr('peer_sections.n_running_hot',{n:hot})]);
  if(ask)flags.push(['worth',trn('peer_sections.n_peer_to_ask',ask)]);
  const tag=x=>multi?` <span class="tag st">${ixRole(x)}</span>`:'';
  const row=i=>{const x=i.x,o=pnOpen('x:'+x)||(netFiltered()&&i.on),nm=`<div class="nm">${esc(ixName(x))}${tag(x)}`;
    if(!i.on)return `<div class="row crow"><div class="grow">${nm}</div><div class="meta">${trn('peer_sections.n_member',i.ms.length)}</div></div>${foldB(tr('fedplay.ix_get_port'),'panelFold',{k:'x:'+x},o,o?'ghost sm':'sm')}</div>${o?`<div class="xbody">${ixBare(ixBlock(x,true))}</div>`:''}`;
    const n=(S.ixn||{})[x]||1;
    return `<div class="row crow" data-port="x:${esc(x)}"><div class="grow">${nm} <small>${i.mine?esc(myFab(x).n):(n>1?n+'×':'')+PORT[S.ixp[x]].n}</small>${i.down?` <span class="tag restrictive">${tr('common.outage')}</span>`:''}${i.dpiOff?` <span class="tag restrictive">${tr('china.dpi_offline_tag')}</span>`:i.dpiNeed?` <span class="tag paid">${tr('china.dpi_capped_tag')}</span>`:''}</div>${o?'':pnUse(i.u,i.cap)+duplexPort('ix',x)+`<div class="meta">${trn('connections.n_peering_session',i.set.size)}</div>${i.ask?`<div class="btns">${btn(tr('link_panels.request_all_n_willing_peers',{n:i.ask}),'peerAll',{city:x},'pink sm')}</div>`:''}`}</div>${pnChg('x:'+x,o,ixName(x))}</div>${o?`<div class="xbody">${ixBare(ixBlock(x,true))}</div>`:''}`;};
  return {sum:tr('peer_sections.a_of_b_joined',{a:J.length,b:X.length})+(J.length?' · '+fmtG(J.reduce((a,i)=>a+i.u,0)):''),flags,tot:X.length,hit:X.filter(i=>i.match&&(!UI.netOnly||i.on)).length,
    lead:multi?`<p class="lead">${tr('link_panels.n_exchanges_compete_in_city_members',{n:ids.length,city:esc(cityName(c))})}</p>`:'',
    body:m=>{const riv=netFiltered()?'':rivIxOffer(c);if(!v)return (multi?ids.map(x=>ixBlock(x,true)).join(''):ixBare(ixBlock(c,false)))+riv;
      const sh=X.filter(i=>i.match&&(m>1||i.flag)&&(!UI.netOnly||i.on));return (sh.length?sh.map(row).join(''):netNone())+riv;}};}
function peerPni(c){const rows=pniRows(c),own=rows.filter(r=>r.pn),hot=own.filter(r=>r.hot),ord=own.filter(r=>r.ord),w=rows.filter(r=>r.v&&r.v.worth),flags=[];
  if(hot.length)flags.push(['restrictive',tr('peer_sections.n_running_hot',{n:hot.length})]);
  if(ord.length)flags.push(['st',tr('peer_sections.n_on_order',{n:ord.length})]);
  if(w.length)flags.push(['worth','⭐ '+tr('peer_sections.n_worth_it',{n:w.length})]);
  return {rows,sum:own.length?`${own.length} · ${fmtG(own.reduce((a,r)=>a+(R.usePni[r.pn.id]||0),0))}`:tr('common.none'),flags,tot:rows.length,hit:rows.length,
    lead:`<p class="lead">${tr('city_panel.a_dedicated_cross_connect_to_one',{dc:esc(siteName(c,'a'))})}</p>`,
    // What needs you: the hot ones, the ones on order, and the three candidates that pay best.
    body:m=>m>1?pniListHtml(c,rows):own.filter(r=>r.hot||r.ord).concat(w.slice().sort((a,b)=>b.v.val-a.v.val).slice(0,3)).map(r=>pniRow(c,r.n,r.pn,r.v,r.chk,true)).join('')};}
function cacheRow(c,n){const have=S.caches.filter(x=>x.city===c&&x.net===n.id),dem=R.demTo[n.id]||0,ok=dem>=n.cache.min;
  return `<div class="row" data-port="c:${esc(n.id)}">${logo(n)}<div class="grow"><div class="nm">${esc(cacheName(n))}</div><div class="meta">${tr('common.from_net',{net:esc(netName(n))})} · ${have.length?`${trn('common.n_box',have.length)} · ${tr('city_panel.serving_v',{v:fmtG(have.reduce((a,x)=>a+(R.useCache[x.id]||0),0))})}`:(cacheG(cacheBox(c))===100?tr('city_panel.100g_per_box'):tr('proc.per_box',{g:cacheG(cacheBox(c))}))+' · '+tr('common.price_mo',{price:fmt$(cacheMo(cacheBox(c)))})}</div>${have.length?duplexPort('c',have.map(x=>x.id)):''}${!ok?`<div class="why">${tr('city_panel.needs_min_gbps_of_traffic_to',{min:n.cache.min,net:esc(netName(n)),now:dem.toFixed(1)})}</div>`:''}</div>
      ${(()=>{const sm=have.filter(cacheSmall);return sm.length?btn(tr('cache_up.upgrade',{mo:fmt$(cacheUpMo(sm))}),'cacheUp',{city:c,net:n.id},'sm',false,tr('cache_up.upgrade_title',{g:fmtG(CACHE_BIG)})):'';})()}${have.length?btn(tr('common.remove'),'rmCache',{id:have.reduce((m,x)=>(x.site||'a')>(m.site||'a')?x:m).id},'ghost sm'):''}${btn(have.length?tr('common.box'):tr('common.request'),'cache',{city:c,net:n.id},'sm',!ok)}</div>${S.pops[c].site2&&have.length?`<div class="seg site"><span class="meta">${tr('common.site')}</span>${siteBoxes(c,n.id)}</div>`:''}`;}
// Caches you host first, then the ones you could ask for now, then the rest; a short page of those you do not have.
function peerCache(c){const bx=S.caches.filter(x=>x.city===c&&cacheOkAt(NET[x.net],c)),cHas=n=>bx.some(x=>x.net===n.id),all=NETS.filter(n=>cacheOkAt(n,c)&&netKeep(n,cHas(n))),cOk=n=>(R.demTo[n.id]||0)>=n.cache.min,rest=all.filter(n=>!cHas(n)),req=rest.filter(cOk),off=req.concat(rest.filter(n=>!cOk(n)));
  return {sum:bx.length?`${trn('common.n_box',bx.length)} · ${fmtG(bx.reduce((a,x)=>a+(R.useCache[x.id]||0),0))}`:tr('common.none'),flags:req.length?[['worth',tr('peer_sections.n_to_request',{n:req.length})]]:[],tot:all.length,hit:all.length,
    lead:`<p class="lead">${cnCity(c)?tr('china.domestic_cache_only'):tr('city_panel.cdns_put_free_cache_servers_inside')}</p>`,
    body:m=>m>1?(all.length?all.filter(cHas).concat(off.slice(0,pnN('cache',off.length,4))).map(n=>cacheRow(c,n)).join('')+pnMore('cache',off.length,n=>trn('hud_and_panels.n_more_networks',n),4):netNone()):req.slice(0,3).map(n=>cacheRow(c,n)).join('')};}
// Short titles once the summaries say the rest.
// A search that finds nothing in any section says so above them.
// A Hyperscaler is the content: other networks' cache boxes have nothing to cache for it, so it never sees them.
function batchPeerBar(c,rows=pniRows(c)){const ixs=procIxAt(c),changes=procIxChanges(c),ixAct=changes.length;
  const pr=rows.filter(procPniMatch),orders=procCityPni(c,rows),plan=procPlan(orders),cReq=hyper()?[]:procCacheAt(c);
  const hotIx=ixs.filter(x=>{const cap=ixCap(x);return cap>0&&(R.useIx[x]||0)/cap>=0.8;}).length,
    hotPni=pr.filter(r=>r.pn&&pniOn(r.pn)&&!r.pn.up&&r.use>=0.8).length,hotN=hotIx+hotPni;
  const bs=[ixAct?btn('⚡ '+tr('batch.city_ix_n',{n:ixAct}),'batchCityIx',{city:c,quote:JSON.stringify(changes)},'pink sm'):'',
    orders.length?btn('⭐ '+tr('batch.city_pni_n',{n:plan.approved.length,cost:procMoney(plan.cost)}),'batchCityPni',{city:c},'sm',!plan.approved.length):'',
    cReq.length?btn('📦 '+tr('batch.city_cache_n',{n:cReq.length})+' · '+tr('common.price_mo',{price:fmt$(cReq.reduce((m,x)=>m+cacheMo(x),0))}),'batchCityCache',{city:c,quote:procCacheKey(cReq)},'sm'):'',
    hotN?btn('🔥 '+tr('batch.grow_hot_n',{n:hotN}),'batchCityPeerHot',{city:c},'pink sm'):''].filter(Boolean);
  return bs.length?`<div class="bbar"><span class="blab">${tr(netFiltered()||UI.pniF&&UI.pniF!=='all'?N_('proc.filtered'):N_('proc.city'))}</span>${bs.join('')}</div>`:'';}
function peerTabHtml(c){const one=ixIdsIn(c).length<2,v=pnVet(),hc=!hyper(),fp=fpCityPartnerSec(c),S3=[peerIx(c),peerPni(c)].concat(hc?[peerCache(c)]:[]);
  return netFilterHtml()+batchPeerBar(c,S3[1].rows)+(netFiltered()&&S3.every(s=>!s.hit)&&!(fp?.hit)?netNone():'')+portNote(c)+(fp?fp.html:'')+pnSec('ix',one?tr('common.internet_exchange'):tr('common.internet_exchanges'),S3[0])+pnSec('pni',v?tr('common.pnis'):tr('city_panel.private_interconnects_pni'),S3[1])+(hc?pnSec('cache',v?tr('common.caches'):tr('common.embedded_caches'),S3[2]):'');}
