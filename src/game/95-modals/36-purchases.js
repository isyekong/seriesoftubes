/* One catalogue, bill of materials and order history for the player's NPC contracts.
   The selection is independent of the current page, filters and scroll position. */
const procLabel=(key,value)=>`<div class="pc-kv"><span>${key}</span><b>${value}</b></div>`;
const procTabBtn=(p,k)=>segB(tr(PROC_TABS[k])+(k==='cart'?' · '+p.cart.size:''),'procView',{tab:k},p.tab===k);
function procChoose(p,key,label,opts){
  return `<label>${label}<select data-chg="procFilter" data-args="${esc(JSON.stringify({key}))}">${opts.map(([v,t])=>`<option value="${esc(v)}"${p[key]===v?' selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
}
function procCityOptions(p){
  const cs=Object.keys(S.pops).sort((a,b)=>cityName(a).localeCompare(cityName(b)));
  return procChoose(p,'city',tr('proc.city'),[['',tr('proc.global')],...cs.map(c=>[c,cityName(c)])]);
}
function procGoals(p){
  return procChoose(p,'goal',tr('proc.goal'),[['',tr('proc.all')],...Object.entries(PROC_GOALS).map(([k,t])=>[k,tr(t)])]);
}
function procSizes(p){
  const opts=procSizeChoices(p.kind,p.tab==='orders');
  return opts.length?procChoose(p,'size',tr('common.bandwidth'),opts):'';
}
function procLimits(p){
  const field=(key,t)=>`<label>${t} $<input type="text" maxlength="15" inputmode="numeric" pattern="[0-9]*" id="proc-${key}" data-proc-limit="${key}" placeholder="${tr('proc.no_limit')}" value="${p[key]??''}"></label>`;
  return `<div class="pc-controls pc-limits">${field('upfront',tr('proc.max_upfront'))}${field('monthly',tr('proc.max_monthly'))}</div>`;
}
function procFilters(p){
  const city=procCityOptions(p),all=[['',tr('proc.all')]],
    kind=procChoose(p,'kind',tr('proc.service'),all.concat(Object.keys(PROC_KINDS).filter(k=>p.tab!=='orders'||k!=='r').map(k=>[k,procKind(k)]))),
    state=procChoose(p,'state',tr('proc.status'),all.concat(Object.entries(PROC_STATUS).filter(([k])=>p.tab!=='orders'||!['offer','blocked'].includes(k)).map(([k,v])=>[k,tr(v)]))),
    type=procChoose(p,'type',tr('proc.type'),all.concat(['t1','t2','cdn','eye'].map(k=>[k,TYPE_L[k]])));
  return `<div class="pc-controls"><label class="pc-search">${tr('proc.find')}<input type="search" id="procQuery" maxlength="70" autocomplete="off" value="${esc(p.query)}" placeholder="${tr('proc.search')}"></label>
    ${city}${kind}${procSizes(p)}${state}${type}${procGoals(p)}${btn(tr('net_filter.clear'),'procView',{op:'clear'},'ghost sm')}</div>`;
}
function procPick(a,p,label){
  const cur=p.cart.get(procKey(a)),same=!!cur&&(!p.size||procSamePick(cur,a));
  return btn(same?'✓':cur?'↻':'＋','procSelect',{a:procIntent(a)},same?'green pc-check':'ghost pc-check',false,label,
    ` role="checkbox" aria-checked="${same}" aria-label="${esc(label)}"`);
}
function procExplain(v){
  if(!v)return '';
  return [v.val>0?tr('proc.saving'):'',v.drop>=1?tr('proc.recover')+' '+fmtG(v.drop):'',v.hot>=1?tr('proc.relief')+' '+fmtG(v.hot):''].filter(Boolean).join(' · ');
}
function procBadge(q,fact){
  const st=q.code==='approval'?'approval':q.code&&!fact?.x?'blocked':fact?.state||q.state;
  return `<span class="pc-tag pc-${st}">${tr(PROC_STATUS[st])}</span>`;
}
function procRow(p,row){
  const {a,fact,state,v}=row,chosen=procKey(a)===procKey(p.detail||{}),name=esc(procName(a)),q=procQuote(a);
  if(!q)return '';
  procOffer(p,q);
  const act=state==='waiting'?'':procAction(a),
    off=fact.x?fmtG(fact.g)+' / '+fmtG(fact.cap)+(act?' · '+act:''):v?(act?act+' · ':'')+fmtG(v.want):act||(q.cap?fmtG(q.cap):''),
    note=state==='waiting'?dateStr(fact.x.up?.ready||fact.x.ready):v?.worth?procExplain(v):!fact.x&&q.why?q.why:'';
  const hint=`<span class="pc-sub">${esc(cityName(a.c))} · ${procKind(a.k)}${a.k!=='ix'&&a.k!=='r'?' · AS'+NET[a.id].asn:''}</span>`;
  return `<div class="pc-row${chosen?' focused':''}" data-proc-choice="${esc(JSON.stringify(procIntent(a)))}">
    ${fact.state==='waiting'?'':procPick(a,p,cityName(a.c)+' '+procName(a))}
    <button type="button" class="pc-main" data-act="procView" data-args="${esc(JSON.stringify({a:procIntent(a)}))}">
      ${hint}<strong>${name}</strong>${note?`<span class="pc-sub">${note}</span>`:''}</button>
    <div class="pc-right">${procBadge(q,{...fact,state})}<b>${off}</b>${!fact.x&&q.ok?`<span>${procMoney(q.cost)}</span>`:''}</div></div>`;
}
function procPrice(q){
  if(q.mo===undefined)return '';
  const breakEven=q.mo<0?procLabel(tr('proc.payback'),tr('proc.months',{n:(q.cost/-q.mo).toFixed(1)})):'';
  return `<section class="pc-cost">
   ${procLabel(tr('proc.setup'),procMoney(q.cost))}
   ${procLabel(tr('proc.base'),procFmt(q.base))}
   ${q.fee||q.perG?procLabel(tr('proc.tariff'),procMoney(q.fee||0)+' + '+fmt$(q.perG||0)+'/Gbps'):''}
   ${procLabel(tr('proc.usage'),procFmt(q.usage))}
   ${procLabel(tr('proc.commit'),(q.commitG?fmtG(q.commitG)+' · ':'')+procFmt(q.commit))}
   ${q.k==='p'?procLabel(tr('proc.avoided'),procMoney(q.saved)):''}
   ${procLabel(tr(q.mo<0?N_('proc.net_save'):N_('proc.net_add')),procMoney(Math.abs(q.mo)))}${breakEven}</section>`;
}
function procAction(a){
  if(a.k==='r')return tr('proc.router');
  if(a.op==='remove')return tr('common.remove');
  if(a.k==='c')return '+ '+fmtG(cacheG(cacheBox(a.c)));
  if(a.op==='lag'||a.op==='less')return a.op==='lag'?'+1 LAG':'−1 LAG';
  return (a.op==='down'?'↓ ':'')+(a.tier===-1?'1G':PORT[a.tier]?.n||'');
}
function procTerms(a,x){
  if(!x)return '';
  const end=x.tEnd>S.day?dateStr(x.tEnd):'—',etf=a.k==='p'?etfP(x):a.k==='t'?etfT(x):0;
  return (a.k==='p'||a.k==='t'?procLabel(tr('proc.expires'),end)+procLabel(tr('proc.termination'),procMoney(etf)):'')+
    (x.up||x.ready>S.day?procLabel(tr('proc.delivery'),dateStr(x.up?.ready||x.ready))+btn(tr('common.chase_it'),'procView',{op:'chase',a},'sm'):'');
}
const procSources=v=>`<div class="pc-source">${tr('proc.flow',{g:fmtG(v.want)})} · ${tr('pni_list.via_transit',{g:fmtG(v.t)})} · ${tr('pni_list.via_ix',{g:fmtG(v.ix)})} · ${tr('pni_list.via_haul',{g:fmtG(v.p)})} · ${tr('pni_list.via_drop',{g:fmtG(v.u)})}</div>`;
function procLocationsHtml(a){
  if(a.k!=='p')return '';
  const sites=procLocations(a.id);if(sites.length<2)return '';
  return `<details><summary>${tr('proc.compare_sites')}</summary><p class="note">${tr('proc.site_note')}</p>${sites.map(x=>
    `<div class="pc-site"><b>${esc(cityName(x.c))} · ${fmtG(x.v.want)}</b><br>${tr('proc.sites',{n:x.sites})} · ${tr(x.land?N_('proc.landing'):N_('proc.inland'))} · ${tr(x.risk?N_('proc.risk'):N_('proc.protected'))}
      ${procSources(x.v)}<div>${esc(x.allow.ok?tr('proc.allowed'):x.allow.why||'')}</div>${x.c===a.c?'':btn(tr('proc.details'),'procView',{a:x.a},'ghost sm')}</div>`).join('')}</details>`;
}
function procDetails(p,a){
  const raw=procQuote(a);if(!raw)return `<p class="why">${tr('proc.changed')}</p>`+btn(tr('common.back'),'procView',{op:'back'},'ghost sm');
  procOffer(p,raw);
  // An earlier change can supply ports or have already absorbed some transit savings.
  // Use the basket's own estimate when inspecting the exact PNI already selected.
  const selected=p.cart.get(procKey(a)),held=a.k==='p'&&selected
    ?p.basket.rows.find(row=>procKey(row)===procKey(a)):null;
  const q=held?.ok&&procPniMatchSpec(selected,raw)?held:raw,f=procFact(a),x=f.x,r=S.pops[a.c],v=q.v;
  const list=procAvailable(a),choices=f.state==='waiting'?'':list.map(b=>segB(procAction(b),'procView',{a:procIntent(b)},b.op===a.op&&(b.op!=='buy'||a.k==='c'||a.tier===b.tier))).join('');
  const fix=q.code==='ports'||q.code==='device'||q.code==='limit';
  const header=`<div class="pc-detail-head">${btn('‹ '+tr('common.back'),'procView',{op:'back'},'ghost sm')}${procBadge(q,f)}</div>
    <h3>${esc(procName(a))}</h3><b>${esc(cityName(a.c))} · ${procKind(a.k)} · ${esc(siteName(a.c,'a'))}</b>`;
  const next=q.cap?fmtG(q.cap):'—',now=f.x?fmtG(f.cap):'—';
  const flows=v?`<p class="pc-sub">${procExplain(v)}</p>${procSources(v)}`:'';
  const term=a.k==='t'&&!x&&termsOn()?procChoose({term:q.term},'term',tr('proc.term'),TERM_T.map(k=>[k,tr('proc.months',{n:k})])):'';
  return `${header}${procTerms(a,x)}${flows}
    <div class="pc-sub">${esc(RG[r.rgen||0].n)} · ${tr('proc.ports',{free:fmtPorts(Math.max(0,q.free)),held:fmtPorts(pniResv(a.c))})}</div>
    <div class="pc-controls">${term}${choices}</div>
    ${q.state==='waiting'?'':procLabel(tr('proc.capacity'),now+' → '+next)}
    ${a.k==='p'&&q.lead?`<p class="note">${esc(pniEta(a.id))} · ${tr('proc.typical',{d:q.lead})}</p>`:''}
    ${a.k==='ix'&&!x?`<p class="note">${tr('proc.ix_route')}</p>`:''}
    ${procPrice(q)}
    ${held?.code==='stale'&&!q.why?`<p class="why">${held.why}</p>`:''}
    ${q.why?`<p class="why">${q.why}</p>`:''}
    <div class="btns">${q.code==='approval'?btn(tr('proc.ask_quote'),'procView',{op:'negotiate',a},'pink'):q.code==='waiting'?'':
      btn(tr(f.x?N_('proc.apply_now'):N_('proc.order_now')),'procBuy',{nonce:p.nonce,a:procIntent(q)},'pink',!q.ok)+
      btn(tr(selected?N_('proc.replace'):N_('proc.add')),'procSelect',{a:procIntent(q),op:'add'},q.ok?'ghost sm':'sm',!q.ok&&!fix)}
    ${fix?btn(tr('proc.fix'),'procView',{op:'fix',a},'sm'):''}
    ${q.code==='ports'?btn(tr('proc.router'),'procView',{a:{k:'r',c:a.c,id:a.c,op:'router'}},'ghost sm'):''}
    ${selected?btn(tr('proc.drop'),'procSelect',{op:'drop',a},'ghost sm'):''}</div>
    ${opsOn()&&hubUnlocked('tide')?btn(hubTabs().tide,'hubJump',{to:'hub',tab:'tide',city:a.c},'sm ghost'):''}
    ${procLocationsHtml(a)}`;
}
function procScope(p){
  return p.query||p.type||p.goal||p.kind||p.state||p.size?tr('proc.filtered'):p.city?tr('proc.city'):tr('proc.global');
}
function procList(p){
  const orders=p.tab==='orders',rows=procCatalog(p,orders),show=rows.slice(0,p.limit);
  const text=orders?tr('proc.orders_note'):tr('proc.tip');
  const contracts=orders&&S.fed?.on?btn(tr('partners.contracts'),'fuOpen',{v:'contracts'},'ghost sm'):'';
  return `${procFilters(p)}<div class="pc-tools"><span>${tr('proc.matches',{n:rows.length})} · ${procScope(p)}</span>
    ${btn(tr('proc.select_scope',{n:Math.min(rows.length,PROC_LIMIT)}),'procSelect',{op:'all'},'ghost sm',!rows.length)}</div>
    <p class="note">${text}</p>${contracts}
    ${show.map(r=>procRow(p,r)).join('')||netNone()}
    ${show.length<rows.length?btn(tr('proc.more',{n:rows.length-show.length}),'procView',{op:'more'},'ghost sm'):''}`;
}
function procCartBatchSize(b){
  const ports=b.rows.filter(q=>['p','t','ix'].includes(q.k)&&procValid(q)&&q.code!=='waiting'&&q.code!=='stale');
  if(!ports.length)return '';
  const hasLag=ports.some(q=>!!procService(q)),hasG1=ports.some(q=>q.k==='p'&&!procService(q));
  const isAuto=ports.every(q=>procSamePick(q,procApplySize(q,null)));
  const sameBuy=ports.every(q=>q.op==='buy'&&q.tier===ports[0].tier)?String(ports[0].tier):'';
  const sameLag=hasLag&&ports.every(q=>q.op==='lag')?'lag':'';
  const cur=sameBuy||sameLag||(isAuto?'auto':'');
  const opts=[...(cur===''?[['','—']]:[]),['auto',tr('common.auto')],...(hasLag?[['lag','+1 LAG']]:[]),...(hasG1?[['-1','1G']]:[])];
  for(let i=0;i<PORT.length;i++)if(portShown(i))opts.push([String(i),PORT[i].n]);
  return `<label class="pc-inline-size"><span>${tr('common.bandwidth')}</span><select data-chg="procFilter" data-args="${esc(JSON.stringify({key:'cartSize'}))}">${opts.map(([v,t])=>`<option value="${esc(v)}"${cur===v?' selected':''}${v===''?' disabled':''}>${esc(t)}</option>`).join('')}</select></label>`;
}
function procCartRowSize(q){
  if(!['p','t','ix'].includes(q.k)||!procValid(q)||q.code==='waiting'||q.code==='stale')return '';
  const avail=procAvailable(q);if(!avail.length)return '';
  const val=b=>b.op+':'+(['buy','down'].includes(b.op)?b.tier:''),cur=val(q);
  const opts=avail.map(b=>[val(b),procAction(b)]);
  const extra=opts.some(([v])=>v===cur)?'':`<option value="${esc(cur)}" selected disabled>${esc(procAction(q))}</option>`;
  return `<select class="pc-cart-size" aria-label="${esc(cityName(q.c)+' '+procName(q)+' '+tr('common.bandwidth'))}" data-chg="procFilter" data-args="${esc(JSON.stringify({key:'item:'+procKey(q)}))}">${extra}${opts.map(([v,t])=>`<option value="${esc(v)}"${v===cur?' selected':''}>${esc(t)}</option>`).join('')}</select>`;
}
function procBasket(p,b){
  const trl=p.trial?.key===b.key?p.trial.m:null;
  return `${procLimits(p)}<p class="note">${tr('proc.limit_note')}</p>
    <div class="pc-tools"><b>${tr('proc.selected',{n:b.rows.length})}</b>${procCartBatchSize(b)}
      ${btn(tr('proc.empty'),'procSelect',{op:'empty'},'ghost sm',!b.rows.length)}
      ${btn(tr('proc.simulate'),'procView',{op:'simulate'},'sm',!b.approved.length)}</div>
    ${trl?procDelta(procMetrics(),trl):''}
    ${b.rows.map(q=>`<div class="pc-cart-row"><div><b>${esc(cityName(q.c))} · ${esc(procValid(q)?procName(q):q.id)}</b>
      <div class="pc-sub">${procKind(q.k)} · ${procAction(q)} · ${q.mo===undefined?'—':procMoney(q.cost)+' · '+tr('common.price_mo',{price:procFmt(q.mo)})}</div>
      ${q.why?`<div class="why">${q.why}</div>`:''}</div><div class="btns">
      ${procCartRowSize(q)}${btn(tr('proc.details'),'procView',{a:procIntent(q)},'ghost sm',!procValid(q))}${btn(tr('proc.drop'),'procSelect',{a:procIntent(q),op:'drop'},'ghost sm')}</div></div>`).join('')||
    btn(tr('proc.continue'),'procView',{op:'new'},'pink sm')}
    ${p.notice&&S.proc?.log?.length?btn(tr('proc.review'),'procView',{tab:'review'},'ghost sm'):''}`;
}
function procDelta(before,m){
  const kv=(t,k,f)=>procLabel(t,f(before[k])+' → '+f(m[k]));
  return `<div class="pc-cost">
    ${kv(tr('proc.delivered'),'local',fmtG)}${kv(tr('proc.bill'),'bill',fmt$)}
    ${kv(tr('proc.delay'),'delay',x=>Math.round(x)+' ms')}${kv(tr('proc.hot'),'hot',String)}
    ${m.first?procLabel(tr('proc.next'),esc(m.first)):''}</div>`;
}
function procSuggestions(p){
  const city=p.city||'',goal=p.goal||'hot',filter={city,goal,size:p.size};
  const muted=new Set((S.proc?.mute||[]).filter(x=>x.until>S.day).map(x=>x.key));
  return procCatalog(filter).filter(r=>!muted.has(procKey(r.a))&&procQuote(r.a)?.ok).slice(0,3);
}
function procImpact(r){
  if(r.fact.x)return tr('proc.inaction',{traffic:fmtG(r.fact.g),load:pct(r.fact.u)});
  if(r.v)return procSources(r.v);
  const c=r.a.c,demand=R.cityDem[c]||0,delivered=R.citySrv[c]||0;
  return tr('proc.demand')+' '+fmtG(demand)+' · '+tr('proc.delivered')+' '+fmtG(delivered);
}
function procPlanHtml(p,b){
  const rows=procSuggestions(p),c=p.city||S.home,now=procMetrics(c);
  return `<div class="pc-controls">${procCityOptions(p)}${procGoals(p)}${procSizes(p)}</div>${procLimits(p)}
    <div class="pc-tools"><h3>${tr('proc.picks')}</h3>${btn(tr('proc.add_top'),'procSelect',{op:'top'},'sm',!rows.length)}</div>
    ${rows.map(r=>`<section class="pc-advice">${procRow(p,r)}
      <div class="pc-sub">${procImpact(r)}</div>
      <div class="btns">${btn(tr('proc.later'),'procSnooze',{a:r.a,days:30},'ghost sm')}${btn(tr('proc.ignore'),'procSnooze',{a:r.a},'ghost sm')}</div></section>`).join('')||`<p class="note">${tr('proc.no_picks')}</p>`}
    ${S.proc?.mute?.length?btn(tr('proc.unhide'),'procSnooze',{reset:true},'ghost sm'):''}
    <h3>${tr('proc.compare')} · ${esc(cityName(c))}</h3><p class="note">${tr('proc.sim_note')}</p>
    ${p.problem?.lab?`<b>${esc(p.problem.lab)}</b>`:''}
    <div class="btns">${btn(tr('proc.run'),'procView',{op:'compare'},'pink sm')}</div>
    ${p.comp?`<div class="pc-options">${p.comp.map(({item,q,m})=>`<section class="pc-advice">
      <strong>${procKind(q.k)} · ${esc(procName(q))} · ${procAction(q)}</strong>
      <div class="pc-sub">${tr('proc.setup')} ${procMoney(q.cost)} · ${q.lead?tr('proc.typical',{d:q.lead}):tr('proc.now')}</div>
      ${m?procDelta(now,m):`<p class="why">${q.why}</p>`}
      <div class="btns">${btn(tr(q.old?N_('proc.apply_now'):N_('proc.order_now')),'procBuy',{nonce:p.nonce,a:procIntent(q)},'pink sm',!m||!q.ok)}${btn(tr('proc.add'),'procSelect',{a:item,op:'add'},'ghost sm',!m)}${btn(tr('proc.details'),'procView',{a:item},'ghost sm')}</div></section>`).join('')}</div>`:''}`;
}
function procHistory(){
  const log=S.proc?.log||[];
  return `<p class="note">${tr('proc.sample_note')}</p>${log.map(x=>{
    const mean=k=>x.sum[k]/x.n,step=(t,k,f)=>procLabel(t,f(x.before[k])+' → '+f(mean(k)));
    return `<section class="pc-advice"><h3>${dateStr(x.d)} · ${tr('proc.selected',{n:x.items.length})}</h3>
      <div class="pc-sub">${x.items.slice(0,4).map(a=>esc(cityName(a.c))+' · '+esc(procValid(a)?procName(a):a.id)).join(' / ')}</div>
      ${procLabel(tr('proc.setup'),procMoney(x.cost))}${procLabel(tr('proc.expected'),procFmt(x.mo))}
      <b>${x.cancelled?tr('proc.cancelled'):x.start===undefined?tr('proc.waiting'):tr('proc.sample',{date:dateStr(x.start),n:x.n})}</b>
      ${x.n?step(tr('proc.demand'),'demand',fmtG)+step(tr('proc.delivered'),'served',fmtG)+step(tr('proc.bill'),'bill',fmt$)+step(tr('proc.hot'),'hot',v=>v.toFixed(1))+procLabel(tr('proc.actual'),procFmt(mean('bill')-x.before.bill)):''}
    </section>`;}).join('')||`<p class="note">${tr('proc.no_history')}</p>`}`;
}
function procPolicyHtml(p){
  const policies=S.proc?.policies||[];
  return `<p class="note">${tr('proc.policy_note',{network:esc(S.name)})}</p>
    <div class="pc-controls"><label>${tr('proc.name')}<input maxlength="40" value="${esc(p.name||'')}" id="procName"></label>
    ${procCityOptions(p)}${procGoals(p)}${procSizes(p)}</div>${procLimits(p)}
    ${btn(tr('proc.save_policy'),'procPolicy',{op:'save'},'pink sm',!p.goal||policies.length>=8)}
    ${policies.map((x,i)=>{const w=procWantTier(x.size),sz=w==null?'':(w===-1?'1G':PORT[w]?.n||'')+' · ';return `<section class="pc-advice"><h3>${esc(x.name)} · ${tr(PROC_GOALS[x.goal])}</h3>
      ${x.city?esc(cityName(x.city)):tr('proc.global')} · ${sz}${tr('proc.max_upfront')} ${x.upfront==null?'∞':procMoney(x.upfront)} · ${tr('proc.max_monthly')} ${x.monthly==null?'∞':procMoney(x.monthly)}
      ${x.runs.map(r=>`<p class="meta">${dateStr(r.day)} · ${tr('proc.done',{n:r.n,cost:procMoney(r.cost)})}</p>`).join('')}
      <div class="btns">${btn(tr('proc.apply_policy'),'procPolicy',{op:'apply',i},'sm')}
      ${btn(tr('common.remove'),'procPolicy',{op:'delete',i},'ghost sm')}</div></section>`;}).join('')}`;
}
function procDraw(first=false){
  const p=procState(),box=$('modalCard'),el=document.activeElement,
    sel=!first&&el&&box.contains(el)?[el.id,el.dataset.act||el.dataset.chg,el.dataset.args,el.selectionStart]:null;
  if(!first){
    const list=box.querySelector('.pc-list');if(list)p.scroll[list.dataset.tab]=list.scrollTop;
  }
  const prior=first?null:box.querySelector('.pc-detail'),key=p.detail?procKey(p.detail):'',
    same=!!prior&&prior.dataset.key===key,top=same?prior.scrollTop:0,
    tabLeft=first?0:box.querySelector('.pc-nav')?.scrollLeft||0;
  const b=procPlan([...p.cart.values()],procBudget(p));
  p.offers=new Map();p.cash=S.cash;p.route=R;
  if(p.comp)for(const row of p.comp)if(row.m)procOffer(p,row.q);
  p.basket=b;p.nonce=++procSerial;
  const main=p.tab==='cart'?procBasket(p,b):p.tab==='review'?procHistory():p.tab==='plan'?procPlanHtml(p,b):p.tab==='policy'?procPolicyHtml(p):procList(p);
  const last=p.tab==='cart';
  const h=`<div class="pc-body">
    <header class="pc-head">${hubBackButton('purchase')}<h2>${tr('proc.title')}</h2><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></header>
    <nav class="pc-nav">${Object.keys(PROC_TABS).map(k=>procTabBtn(p,k)).join('')}</nav>
    ${p.policy!==null?`<div class="pc-tools">${tr('proc.policy_on')}${btn(tr('proc.stop'),'procPolicy',{op:'stop'},'ghost sm')}</div>`:''}
    <div class="pc-notice" role="status"${p.notice?'':' hidden'}>${p.notice}</div>
    <div class="pc-content${p.detail?' has-detail':''}"><div class="pc-list" data-tab="${p.tab}">${main}</div>
      ${p.detail?`<aside class="pc-detail" data-key="${esc(key)}">${procDetails(p,p.detail)}</aside>`:''}</div>
    <footer class="pc-footer"><div><b>${tr('proc.executable',{n:b.approved.length,total:b.rows.length})} · ${procMoney(b.cost)}</b>
       <div>${tr('proc.monthly')} ${procFmt(b.mo)} · ${tr('proc.remaining')} ${procMoney(b.left)}</div></div>
       <div class="pc-footer-acts">${!last?btn(tr('proc.cart')+' · '+b.rows.length,'procView',{tab:'cart'},b.approved.length?'ghost':'pink'):''}
       ${last||b.approved.length?btn(tr('proc.confirm'),'procBuy',{nonce:p.nonce},'pink',!b.approved.length):''}</div></footer></div>`;
  // A number field recreated for every keystroke moves the caret to its start in Chromium.
  // Reuse the focused field and the mobile keyboard while updating the totals and result rows.
  if(sel&&(el.dataset.procLimit||el.id==='procQuery')){
    el.defaultValue=el.value;
    morph(box,h);
  }else openModal(h,'proc-modal');
  const list=box.querySelector('.pc-list');list.scrollTop=p.scroll[p.tab]||0;
  const detail=box.querySelector('.pc-detail'),nav=box.querySelector('.pc-nav');
  nav.scrollLeft=tabLeft;
  const current=nav.querySelector('[aria-pressed="true"]');
  if(current&&(current.offsetLeft<tabLeft||current.offsetLeft+current.offsetWidth>nav.clientWidth+tabLeft))
    nav.scrollLeft=current.offsetLeft-12;
  if(detail)detail.scrollTop=top;
  const find=s=>s&&(s[0]?$(s[0]):[...box.querySelectorAll('button,select,input')].find(b=>(b.dataset.act||b.dataset.chg)===s[1]&&b.dataset.args===s[2]));
  let node=find(sel);
  if(detail&&!prior){p.origin=sel;node=detail.querySelector('button');}
  else if(prior&&!detail){node=find(p.origin)||node;p.origin=null;}
  if(node){
    node.focus({preventScroll:true});
    if(sel?.[3]!=null&&(node.type==='search'||node.dataset.procLimit))node.setSelectionRange(sel[3],sel[3]);
  }
}
function procCityLaunch(c,peer){
  if(!S?.pops[c]||pzOn())return '';
  const p=procState(),kind=peer?'p':'t';
  return `<div class="pc-launch">${btn(tr('proc.title'),'procOpen',{city:c,kind},'sm')}
    ${p.cart.size?btn(tr('proc.cart')+' · '+p.cart.size,'procOpen',{tab:'cart'},'ghost sm'):''}
    ${p.returnTo?btn(tr('proc.resume'),'procOpen',{resume:1},'pink sm'):''}</div>`;
}
function procCityReview(c,rows){
  const q=procPniSummary(c,rows);
  return `<div class="pc-stats">${[[tr('proc.worth'),q.valuable],[tr('proc.allowed'),q.allowed],[tr('proc.ready'),q.fit],[tr('proc.buyable'),q.buy]]
    .map(([label,n])=>`<span><b>${n}</b>${label}</span>`).join('')}</div><p class="note">${tr('proc.no_fee_note',{cost:procMoney(q.cost)})}</p>`;
}
