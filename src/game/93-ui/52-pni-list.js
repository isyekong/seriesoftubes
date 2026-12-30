/* ---------- The PNI list of a POP (#175, #172) ----------
   Every network here answers three questions: how you reach it today (one chip), whether a PNI here is worth it
   (a value line from live routing) and whether you can get one (the order buttons, policy and lead time). Sorted by
   monthly value and filtered. The PNIs you have lead the list; the networks you could ask follow, grouped by type, and a
   group with nothing to do stays folded. An open group shows a first page (48-panel-folds.js). */
const PNI_GRP=['t1','t2','eye','cdn','paid'],pniGrpOf=(n,c)=>netPolAt(n,c).pol==='paid'?'paid':n.type;
const pniGrpL=k=>k==='paid'?tr('ops.p_paid'):TYPE_L[k];
function pniValLine(n,c,v){
  if(v.g<1)return `<div class="meta pval">${tr('pni_list.little_to_gain_here',{g:fmtG(v.want)})}</div>`;
  const via=[v.t>=0.05?tr('pni_list.via_transit',{g:fmtG(v.t)}):'',v.ix>=0.05?tr('pni_list.via_ix',{g:fmtG(v.ix)}):'',v.p>=0.05?tr('pni_list.via_haul',{g:fmtG(v.p)}):'',v.u>=0.05?tr('pni_list.via_drop',{g:fmtG(v.u)}):''].filter(Boolean).join(' · ');
  const val=(v.val>0?'+':'')+tr('common.price_mo',{price:fmt$(Math.round(v.val))});
  return `<div class="meta pval" title="${esc(tr('pni_list.saves_minus_cost',{saved:fmt$(Math.round(v.saved)),cost:fmt$(Math.round(v.cost))}))}">${tr('pni_list.n_here',{g:fmtG(v.want)})}: ${via} → ${tr('pni_list.with_port',{port:PORT[v.tier].n,val})}</div>`;}
// Wholesale: a PNI a network asked for, which pays its share of it (46-net-asks.js), and the fee it pays you or the day
// it stops using it (49-paid-peering.js); a paid PNI says that in one line instead.
const pniShLine=(n,pn)=>(pn&&pn.sh&&!pn.fee&&txOn()?`<div class="meta">${pn.sh<1?tr('pni_list.shared_half',{net:esc(netName(n))}):tr('pni_list.shared_all',{net:esc(netName(n))})}</div>`:'')+txPniFeeL(n,pn);
// A quote belongs to the current POP panel. Its fold and speed survive daily redraws and
// search changes, while the purchase list itself remains shared across POPs.
const procPniFold=id=>'quote:'+id;
const procPniMatchSpec=(a,b)=>!!a&&a.op===b.op&&(!['buy','down'].includes(a.op)||a.tier===b.tier);
// Reductions stay in the same quote and cart as upgrades. Name the resulting port
// or member count here, where an arrow alone can look like a sorting affordance.
function procPniSpecLabel(b,pn){
  if(b.op==='down')return tr('link_panels.downgrade_port_price',{port:PORT[b.tier].n,
    price:portMo(pniPortUnitMo(b.tier,b.c)*(pn.n||1))})+etfSfx(etfDiff(etfP,pn,{tier:b.tier}));
  if(b.op==='less')return tr('common.member')+' <small>'+pn.n+' → '+(pn.n-1)+'</small>'+etfSfx(etfDiff(etfP,pn,{n:pn.n-1}));
  return procAction(b);
}
function procPniInline(a,chk){
  const p=procState(),selected=p.cart.get(procKey(a)),options=procAvailable(a),
    preferred=pnState().pniSpec?.[a.id]||selected,
    choice=options.find(b=>procPniMatchSpec(preferred,b))||a,q=procQuote(choice);
  if(!q)return '';
  const c=a.c,r=S.pops[c],name=esc(netName(a.id)),item=procIntent(choice),net=NET[a.id],pol=netPolAt(net,c).pol;
  const stale=selected&&selected.basis!==procPniBasis(q.old),allowed=chk?.ok!==false,
    same=!stale&&procPniMatchSpec(selected,item);
  const held=same?procPlan([...p.cart.values()],procBudget(p)).rows.find(row=>procKey(row)===procKey(a)):null;
  const shown=held?.ok?held:q;
  const sizes=allowed?options.map(b=>segB(procPniSpecLabel(b,q.old),'procSelect',
    {a:procIntent(b),op:'citySpec'},procPniMatchSpec(item,b))).join(''):'';
  const spec=allowed?`<div class="pc-sub">${esc(RG[r.rgen||0].n)} · ${tr('proc.ports',{free:fmtPorts(Math.max(0,shown.free)),held:fmtPorts(pniResv(c))})}</div>
    <div class="btns pc-pni-sizes">${sizes}</div>`:'';
  const why=!allowed?esc(chk.why):stale?tr('proc.changed'):held?.why||shown.why;
  const eta=q.lead?`<div class="pc-sub">${esc(pniEta(a.id))} · ${tr('proc.typical',{d:q.lead})}</div>`:'';
  const mark=' data-pni-choice="'+esc(a.id)+'"',buyMark=' data-pni-buy="'+esc(a.id)+'"',quoteArg=JSON.stringify(procQuoteKey(q));
  const buyNow=allowed?btn(tr(q.old?N_('proc.apply_now'):N_('proc.order_now'))+' · '+procAction(item)+(q.cost?' ('+procMoney(q.cost)+')':''),
    'procSelect',{a:item,op:'cityBuy',quote:quoteArg},'pink sm',!q.ok,name,buyMark):'';
  const toggle=same?btn(tr('proc.drop'),'procSelect',{a:item,op:'cityDrop'},'ghost sm',false,name,mark):
    allowed?btn(tr(selected?N_('proc.replace'):N_('proc.add')),'procSelect',
      {a:item,op:'cityAdd',quote:quoteArg},'ghost sm',!q.ok&&q.code!=='ports',name,mark):'';
  const review=selected?btn(tr('proc.cart')+' · '+p.cart.size,'procOpen',{tab:'cart'},'sm'):
    allowed?btn(tr('proc.title'),'procOpen',{a:item},'ghost sm'):chk.need?hsPeerAction(net):'';
  return `<div class="pc-pni-body" id="pni-spec-${c}-${a.id}">
    <div class="pc-sub">AS${net.asn} · ${pol==='paid'&&paidFree(net,c)&&!q.paid?tr('proc.allowed'):npolL(pol)} · ${esc(siteName(c,'a'))}</div>
    ${why?`<div class="why">${why}</div>`:''}
    ${spec}${q.v?procSources(q.v):''}${eta}
    ${q.cap?procLabel(tr('proc.capacity'),(q.prev?fmtG(q.prev)+' → ':'')+fmtG(q.cap)):''}
    ${procPrice(shown)}
    ${buyNow||toggle||review?`<div class="btns">${buyNow}${toggle}${review}</div>`:''}</div>`;
}
function procPniShort(c,n,v,chk){
  const a=procPniCandidate(c,{n,v}),q=procQuote(a);
  if(!q)return '';
  const key=procPniFold(n.id),open=pnOpen(key),selected=procState().cart.get(procKey(a)),
    group='pni-offer-'+c+'-'+n.id;
  const status=selected?'✓ '+tr('proc.cart')+' · '+procAction(selected):
    !q.ok?tr('proc.blocked'):q.paid?tr('proc.paid'):tr('proc.available');
  const note=v.worth?procExplain(v):'';
  const quick=!open&&chk?.ok!==false&&q.ok?btn(procAction(a)+' · '+procMoney(q.cost),'pni',{city:c,net:n.id,tier:a.tier},'pink sm pc-pni-quick',false,netName(n)+' '+procAction(a)):'';
  return `<div class="row prow pc-pni">
    <div class="pc-pni-head"><button type="button" class="pc-pni-summary" data-act="panelFold" data-args="${esc(JSON.stringify({k:key}))}"
      aria-expanded="${open}" aria-controls="${group}">
      <span class="pc-pni-title"><strong>${esc(netName(n))}</strong><b>${fmtG(v.want)}</b></span>
      <span class="pc-pni-meta"><span class="pc-pni-state${selected?' picked':''}">${status}</span>
        ${note?`<span class="pc-reason">${note}</span>`:''}</span>
      <span class="pc-pni-arrow" aria-hidden="true"></span>
    </button>${quick}</div>
    <div id="${group}"${open?'':' hidden'}>${open?pniChip(n.id,c)+t1PeerLine(n)+procPniInline(a,chk):''}</div>
  </div>`;
}

// A live PNI shows its load and status. Open it for preferences and a link to the same quote as the catalog.
function pniRow(c,n,pn,v,chk,fold){const shut=fold&&pn&&pniOn(pn)&&!pnOpen('p:'+pn.id),P=netPolAt(n,c);
  if(!pn&&!n.fed&&!pzOn())return procPniShort(c,n,v,chk);
  if(shut){const u=R.usePni[pn.id]||0,cap=lagCap(pniG(pn),pn.n),hotGrow=cap>0&&u/cap>=0.8&&!pn.up&&!msfNope(n.id,c)?procQuote(procGrowth({k:'p',c,id:n.id})):null;
    const growBtn=hotGrow?.ok?(hotGrow.op==='lag'?btn('+1 LAG · '+procMoney(hotGrow.cost),'lagP',{id:pn.id,d:1},'pink sm'):btn('↑ '+procAction(hotGrow)+' · '+procMoney(hotGrow.cost),'pni',{city:c,net:n.id,tier:hotGrow.tier},'pink sm')):'';
    return `<div class="row prow crow">${logo(n)}<div class="grow"><div class="nm">${esc(netName(n))} <small>${(pn.n||1)>1?pn.n+'×':''}${pniPN(pn)}</small>${txPniTag(n.id)}</div>${pniShLine(n,pn)}${pnUse(u,cap)}${duplexPort('p',pn.id)}${t1PeerLine(n)}${pn.up?`<div class="meta">${tr('city_panel.augment_on_order_port_about_n',{port:(pn.up.n>1?pn.up.n+'×':'')+(pn.up.g1?'1G':PORT[pn.up.tier].n),n:Math.max(0,pn.up.ready-S.day)})}</div>`:''}</div>${growBtn}${pnChg('p:'+pn.id,false,netName(n))}</div>`;}
  let h=`<div class="row prow"${pn?` data-port="p:${esc(pn.id)}"`:''}>${logo(n)}<div class="grow"><div class="nm">${esc(netName(n))} <span class="tag ${P.pol}">${npolL(P.pol)}</span>${pn?txPniTag(n.id):''}${v&&v.worth?` <span class="tag worth">⭐ ${tr('pni_list.worth_it')}</span>`:''}</div>${pniShLine(n,pn)}<div class="pchips">${pniChip(n.id,c)}</div>${v?pniValLine(n,c,v):''}`;
  if(pn&&!pniOn(pn))h+=pniWait(pn,c);
  else if(pn){const u=R.usePni[pn.id]||0,cap=lagCap(pniG(pn),pn.n);h+=`<div class="kv"><span>${(pn.n||1)>1?`${pn.n}×${pniPN(pn)} LAG`:pniPN(pn)} PNI</span><b>${fmtG(u)}</b></div>${pn.up?`<div class="meta">${tr('city_panel.augment_on_order_port_about_n',{port:(pn.up.n>1?pn.up.n+'×':'')+(pn.up.g1?'1G':PORT[pn.up.tier].n),n:Math.max(0,pn.up.ready-S.day)})} ${btn(tr('common.chase_it'),'pniChase',{id:pn.id},'ghost sm')}</div>`:''}<div class="bar ${barCls(u/cap)}"><i style="width:${u/cap*100}%"></i></div>${duplexPort('p',pn.id)}${t1PeerLine(n)}${shut?'':prefCtl('p',pn.id,pn.pref)}${shut?'':siteCtl('p',pn.id,c)}${shut?'':(pn.n||1)>=pniLagMax(c)&&(pn.n||1)<PNI_LAG_MAX*2&&!pn.up?`<div class="meta">${(pn.n||1)>=pniLagTop(S.pops[c])?tr('pni_list.lag_full_second_site',{n:pn.n||1,max:PNI_LAG_MAX*2}):tr('pni_list.lag_full_add_a_router',{n:pn.n||1,more:PNI_LAG_RT,max:pniLagTop(S.pops[c])})}</div>`:''}${shut?'':`<div class="btns">${!pzOn()&&!S.ar&&!n.fed?pn.up?'':procPniInline({k:'p',id:n.id,c,op:'lag'}):`${PORT.map((P2,i)=>!pn.up&&!msfNope(n.id,c)&&(i>pn.tier||(pn.g1&&i===0))?btn((a=>(pn.n||1)>1?tr('common.upgrade_all_to_port_cost_mo',a):tr('common.upgrade_port_cost_mo_mo',a))({port:P2.n,cost:fmt$((1500+P2.setup/2)*(pn.n||1)),mo:fmt$(pniPortUnitMo(i,c)*(pn.n||1))}),'pni',{city:c,net:n.id,tier:i},'sm',!portOk(c,i)||S.cash<(1500+P2.setup/2)*(pn.n||1)):'').join('')}${!pn.up&&!pn.g1&&pn.tier>pniMin(n.id)&&!msfNope(n.id,c)?btn(tr('link_panels.downgrade_port_price',{port:PORT[pn.tier-1].n,price:portMo(pniPortUnitMo(pn.tier-1,c)*(pn.n||1))})+etfSfx(etfDiff(etfP,pn,{tier:pn.tier-1})),'downP',{id:pn.id},'ghost sm'):''}${(pn.n||1)<pniLagMax(c)&&!pn.up&&!msfNope(n.id,c)?btn(tr('common.lag_member_cost_mo_mo',{cost:fmt$(1500+PORT[pn.tier].setup/2),mo:fmt$(pniPortUnitMo(pn.tier,c,pn.g1))}),'lagP',{id:pn.id,d:1},'sm',S.cash<1500+PORT[pn.tier].setup/2):''}${(pn.n||1)>1?btn(tr('common.member')+etfSfx(etfDiff(etfP,pn,{n:(pn.n||1)-1})),'lagP',{id:pn.id,d:-1},'ghost sm'):''}`}${(NET[n.id].cn||NET[n.id].cnGw)?btn(pn.sacrif?tr('common.sacrificial_choke'):tr('city_panel.make_sacrificial_contains_floods_1_2'),'sacrif',{id:pn.id},pn.sacrif?'green sm':'sm'):''}${btn(UI.confirm===pn.id?etfSure(etfP(pn),tr('common.really_remove')):tr('common.remove'),'cancelPni',{id:pn.id},'ghost sm')}</div>${etfLine(etfP(pn),pn)}`}`;}
  else{h+=chk.ok?`<div class="btns">${pniG1(n.id)?btn(tr('city_panel.port_cost_mo_mo',{port:'1G',cost:fmt$(PNI_G1_COST),mo:fmt$(pniPortUnitMo(0,c,true))}),'pni',{city:c,net:n.id,tier:-1},'sm',S.cash<PNI_G1_COST||!portOk(c,0)):''}${PORT.map((P2,i)=>portShown(i)&&i>=pniMin(n.id)?btn(tr('city_panel.port_cost_mo_mo',{port:P2.n,cost:fmt$(1500+P2.setup/2),mo:fmt$(pniPortUnitMo(i,c))}),'pni',{city:c,net:n.id,tier:i},'sm',S.cash<1500+P2.setup/2||!portOk(c,i)):'').join('')}</div><div class="meta">${pniEta(n.id)}${pniMin(n.id)?' · '+tr('city_panel.no_10g_net_starts_at_100g',{net:esc(netName(n))}):pniG1(n.id)?' · '+tr('city_panel.sells_pnis_down_to_1g'):''}</div>${chk.fee?`<div class="meta">${tr('city_panel.paid_peering_price_mo_on_top',{price:fmt$(chk.fee)})}${chk.perG?` + ${tr('peering_reg.per_g_fee',{g:fmt$(chk.perG)})}`:''}</div>`:''}`:`<div class="why">${esc(chk.why)}</div>`;}
  return h+`</div>${fold&&pn&&pniOn(pn)?pnChg('p:'+pn.id,!shut,netName(n)):''}</div>`;}
// Every network at this POP that the search keeps, with the PNI you have to it or what one would be worth.
function pniRows(c){return NETS.filter(n=>n.pops.includes(c)||S.pni.some(x=>x.city===c&&x.net===n.id)).map(n=>[n,S.pni.find(x=>x.city===c&&x.net===n.id)||null]).filter(([n,pn])=>netKeep(n,pn,c)).map(([n,pn])=>{const chk=pn?null:peerOk(n.id,'pni',c),v=pn?null:pniVal(n.id,c),on=pn&&pniOn(pn),cap=on?lagCap(pniG(pn),pn.n):0,use=on&&cap?(R.usePni[pn.id]||0)/cap:0;
  return {n,pn,v,chk,s:pniStat(n.id,c).k,go:!!pn||(chk.ok&&v.g>=1),use,hot:use>=0.9,ord:!!pn&&(!on||!!pn.up)};});}
function pniListHtml(c,rows){const f=UI.pniF||'all',az=UI.pniSort==='az',open=UI.pniOpen||{},vet=pnVet();
  // The search (#199) first: a network it hides needs no value worked out.
  rows=rows||pniRows(c);
  const review=pzOn()?'':procCityReview(c,rows);
  const keep=r=>f==='all'||(f==='t'&&(r.s==='t'||r.s==='none'))||(f==='worth'&&r.v&&r.v.worth)||(f==='pni'&&(r.pn||r.s==='else'));
  const val=r=>r.v?r.v.val:-Infinity;
  rows.sort((a,b)=>az?netName(a.n).localeCompare(netName(b.n)):(b.v&&b.v.worth)-(a.v&&a.v.worth)||val(b)-val(a)||netName(a.n).localeCompare(netName(b.n)));
  const candGrps=PNI_GRP.filter(g=>rows.some(r=>!r.pn&&pniGrpOf(r.n,c)===g)),allGrpOpen=candGrps.length>1&&candGrps.every(g=>open[g]);
  let h=`<div class="btns pnif">${[['all',tr('pni_list.f_all')],['t',tr('pni_list.f_transit')],['worth',tr('pni_list.f_worth')],['pni',tr('pni_list.f_pni')]].map(([k,l])=>btn(l,'pniFilter',{f:k},f===k?'sm':'ghost sm')).join('')}${btn(az?tr('pni_list.sort_az'):tr('pni_list.sort_worth'),'pniSort',{},'ghost sm')}${candGrps.length>1?btn(allGrpOpen?tr('batch.close_groups'):tr('batch.open_groups'),'batchPniGroups',{o:allGrpOpen?0:1},'ghost sm'):''}</div>${pnNote('pni',`<p class="note">${tr('pni_list.worth_rule')}</p>`)}`;
  h+=review;
  const shown=rows.filter(keep);if(!shown.length)return h+`<p class="empty">${tr('pni_list.nothing_matches')}</p>`;
  // The PNIs you have come first, busiest on top, one short row each once there are several; then the networks you
  // could ask, by type. A group opens by itself when something in it is worth ordering (early on: can be ordered at all).
  const own=shown.filter(r=>r.pn),fold=!pzOn()&&!S.ar||vet||own.length>4;
  if(own.length>1){const live=own.filter(r=>pniOn(r.pn)),allOpen=fold&&live.length>1&&live.every(r=>pnOpen('p:'+r.pn.id));
    h+=`<div class="bbar"><span class="blab">${tr('batch.pref_label')}</span>${Object.keys(PREF).map(v=>btn(PREF[v],'batchCityPniPref',{city:c,v},own.every(r=>(r.pn.pref||'normal')===v)?'sm':'ghost sm')).join('')}${fold&&live.length>1?btn(allOpen?tr('batch.collapse_all'):tr('batch.expand_all'),'batchCityPniFold',{city:c,o:allOpen?0:1},'ghost sm'):''}</div>`;}
  if(!az)own.sort((a,b)=>b.ord-a.ord||b.use-a.use);
  for(const r of own)h+=pniRow(c,r.n,r.pn,r.v,r.chk,fold);
  for(const g of PNI_GRP){const gr=shown.filter(r=>!r.pn&&pniGrpOf(r.n,c)===g);if(!gr.length)continue;
    const w=gr.filter(r=>r.v&&r.v.worth).length,act=w||(!vet&&gr.some(r=>r.go)),isOpen=f!=='all'||netFiltered()||(open[g]??!!act);
    h+=`<div class="pgrp">${foldB(`${esc(pniGrpL(g))} <small>${trn('pni_list.n_networks_w_worth_it',gr.length,{w})}</small>`,'pniGrp',{g,o:isOpen?0:1},isOpen)}</div>`;
    if(!isOpen)continue;
    // Where something is worth it, only those are on the first page.
    const first=w?Math.min(3,w):3;
    for(const r of gr.slice(0,pnN('pni:'+g,gr.length,first)))h+=pniRow(c,r.n,r.pn,r.v,r.chk,fold);
    h+=pnMore('pni:'+g,gr.length,n=>trn('hud_and_panels.n_more_networks',n),first);}
  return h;}
