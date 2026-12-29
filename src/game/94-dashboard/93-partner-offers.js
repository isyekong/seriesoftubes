// Player offers are in real days and monthly operating prices are in game months.
const fpUntil=t=>Number.isFinite(t)&&t>0&&t<8e12?new Date(t*1000).toISOString().slice(0,16).replace('T',' ')+' UTC':'—';
const fpDurations=(min,extra)=>[...new Set([min,...FEDP_TERMS,extra])].filter(t=>Number.isSafeInteger(t)&&t>=min&&t<=3650).sort((a,b)=>a-b);
function fpPniFields(key,p,r,sel,ask){
  const at=p.pops.includes(sel['pni.at'])?sel['pni.at']:p.pops[0];
  const mbps=r.ports.find(x=>x.mbps===+sel['pni.mbps'])?.mbps||r.ports[0].mbps;
  const days=fpDurations(r.term,+sel['pni.term']),term=days.includes(+sel['pni.term'])?+sel['pni.term']:r.term;
  const o={at,mbps,term};
  return ask('pni',o,(p.pops.length?fpSel(tr('fedplay.where'),'pni.at',p.pops.map(c=>[c,fpCity(c)]),at):'')+
    fpSel(tr('fedplay.port'),'pni.mbps',r.ports.map(x=>[x.mbps,fpSpeed(x.mbps)]),mbps)+
    fpSel(tr('partners.real_term'),'pni.term',days.map(t=>[t,trn('fedplay.n_days',t)]),term),
    at?fpCompareOffers(key,o):'');
}
// Only compare offers for the same city and speed. Quote through the game to include newcomer discounts.
function fpCompareOffers(key,o){
  const rows=[];
  for(const n of fpPlaces()?.get(o.at)||[]){
    const r=FEDN.ann.get(n.fed)?.rec.body.rates?.pni;
    if(!r||!r.ports.some(p=>p.mbps===o.mbps))continue;
    const x=fedOffer(n.fed,'pni',o);
    if(x.miss.length||x.terms.at!==o.at)continue;
    const t=x.terms;
    rows.push({n,t,matched:n.fed===key,auto:x.a.rec.body.auto.pni==='auto'});
  }
  if(rows.length<2)return '';
  rows.sort((a,b)=>a.t.monthly-b.t.monthly||a.t.setup-b.t.setup||a.t.term-b.t.term||fedByStr(a.n.fed,b.n.fed));
  return `<details class="partner-compare"><summary>${tr('partners.compare',{n:rows.length,g:fpSpeed(o.mbps),city:esc(fpCity(o.at))})}</summary>
    <p class="meta">${tr('partners.duration_note')}</p>
    ${rows.map(({n,t,matched,auto})=>`<div class="row"><div class="grow"><b>${esc(n.name)}</b> · AS${n.asn}
      <p class="meta">${tr('partners.price',{once:fmt$(t.setup),mo:fmt$(t.monthly),days:t.term})} · ${auto?tr('partners.instant'):tr('partners.their_review')}</p></div>
      ${matched?`<span class="meta">${tr('partners.current')}</span>`:btn(tr('partners.view'),'fpNet',{key:n.fed,deal:'pni',at:t.at,mbps:o.mbps,term:t.term},'ghost sm')}</div>`).join('')}</details>`;
}
function fpPniPicker(n,p,b){
  if(!p.pops.length||!b)return '';
  const first=UI.fpSel?.['pni.at']||UI.fpSel?.['peering.at'];
  const at=p.pops.includes(first)?first:p.pops[0],r=b.rates?.pni;
  const pick=(deal,title,info)=>{
    const a=deal==='peering'?{key:n.fed,at,deal,via:'pni'}:{key:n.fed,at,deal};
    return `<div><b>${title}</b><p class="meta">${info}</p>${btn(tr('partners.view'),'fpFocus',a,'ghost sm')}</div>`;
  };
  const free=b.auto.peering!=='decline',paid=!!r&&b.auto.pni!=='decline';
  if(!free&&!paid)return '';
  return `<section class="partner-next"><b>${tr('partners.compare_at',{city:esc(fpCity(at))})}</b>
    <div class="partner-offers">
      ${free?pick('peering',tr('partners.equal'),tr('partners.mutual_note')):''}
      ${paid?pick('pni',tr('partners.paid'),tr('partners.paid_note',{g:r.ports.map(x=>fpSpeed(x.mbps)).join(' / '),days:r.term})):''}
    </div></section>`;
}
function fpDealUpdates(d){
  const c=d.counter;
  if(!c||c.seen)return '';
  const over=c.until<=fedNow();
  return `<div class="partner-next"><b>${tr('partners.counter_from',{name:esc(d.name)})}</b>
    <p>${tr('partners.counter_summary',{city:esc(fpCity(d.terms.at)),g:fpSpeed(c.mbps),days:c.term})}</p>
    <p class="meta">${tr(over?N_('partners.expired'):N_('partners.valid'),{time:fpUntil(c.until)})}</p>
    <div class="btns">${over?'':btn(tr('partners.latest'),'fpCounterReview',{id:d.id},'pink sm')}
      ${btn(tr('partners.dismiss'),'fpCounterDismiss',{id:d.id},'ghost sm')}</div></div>`;
}
function fpContractsSheet(){
  const f=S?.fed,head=fuHead(fuIcon()+' '+tr('title.lobby'),tr('partners.contracts'),{v:'home'});
  if(!f?.on)return head;
  const sorted=f.deals.slice().reverse(),rq=S.fedp?.rq||[],running=sorted.filter(d=>d.st==='run');
  const waiting=sorted.filter(d=>d.st==='wait'),ended=sorted.filter(d=>d.st==='over');
  const replies=ended.filter(d=>d.counter&&!d.counter.seen);
  const groups={live:running,pending:waiting,history:ended};
  const k=own(groups,UI.fu.contractTab)?UI.fu.contractTab:rq.length||waiting.length?'pending':'live';
  const labels={live:tr('partners.live'),pending:tr('partners.waiting'),history:tr('partners.history')};
  const rows=groups[k],top=UI.fu.contractsN||12;
  if(k==='live')rows.sort((a,b)=>(a.end??Infinity)-(b.end??Infinity));
  return head+`<p class="meta">${fpBillLine(f)}</p><p class="meta">${tr('partners.duration_note')}</p>
    ${replies.map(fpDealUpdates).join('')}
    <div class="partner-tabs">${Object.keys(groups).map(t=>btn(labels[t]+' · '+(groups[t].length+(t==='pending'?rq.length:0)),'fpContractTab',{k:t},k===t?'pink sm':'ghost sm',false,'',` aria-pressed="${k===t}"`)).join('')}</div>
    ${k==='pending'&&rq.length?`<section class="fp-wait"><h3>${tr('pie.req_title')}</h3>${rq.map(q=>fpRqRow(q)).join('')}</section>`:''}
    ${rows.slice(0,top).map(d=>`<section class="partner-contract"><b>${esc(d.name)}</b> · AS${d.asn}
      ${fedDealRow(d)}
      <p class="meta">${fpDealParty(d)}${d.on?' · '+tr('partners.carried',{g:fmtG(fedExUse(d))}):''}</p>
      <div class="btns">${btn(tr('partners.view'),'fpNet',{key:d.key},'ghost sm')}</div></section>`).join('')}
    ${rows.length>top?btn(tr('notifications.show_all_n',{n:rows.length}),'fpContractTab',{k,all:true},'ghost sm'):''}
    ${!rows.length&&!(k==='pending'&&rq.length)?`<p class="empty">${tr('partners.no_contracts')}</p>`:''}`;
}
function fpDealParty(d){
  return tr(d.role==='buy'?N_('partners.pay'):d.role==='sell'?N_('partners.receive'):N_('partners.exchange'));
}
function fpQuoteCard(title,description,buttons){
  openModal(`<div data-fp="proposal" class="plan-heading"><h2>${title}</h2><button class="x" data-act="fpProposalBack" aria-label="${tr('common.close')}">×</button></div>
    <section class="partner-quote">${description}</section><div class="btns">${buttons}
    ${btn(tr('common.cancel'),'fpProposalBack',{},'ghost')}</div>`);
  $('modalCard').scrollTop=0;
}
function fpProposalStart(props){
  return UI.fpProposal={game:S,f:S.fed,top:$('modalCard').scrollTop,from:fpShown(),v:fuShown()?UI.fu?.v:null,...props};
}
function fpProposalCurrent(p){
  return p&&UI.fpProposal===p&&S===p.game&&S.fed===p.f&&S.fed.on&&fpShown()==='proposal';
}
function fpProposalBack(){
  const p=UI.fpProposal;UI.fpProposal=null;
  if(!p||p.game!==S||p.f!==S.fed||!p.f.on)return closeModal();
  if(p.from?.startsWith('net:'))fedNetModal(p.from.slice(4));
  else if(p.v)ACT.fuOpen({v:p.v});
  else closeModal();
  if(!$('modal').hidden)$('modalCard').scrollTop=p.top;
}
function fpRequestReview(key,deal,o,renews=null,revision=null){
  if(!S?.fed?.on)return;
  const n=fedNetOf(key),x=fedOffer(key,deal,o);
  if(!n||x.miss.length)return fpSay({miss:x.miss});
  if(!renews&&fedDuplicateRequest(S.fed,key,deal,x.terms))return fpSay('dup');
  if(o.at&&deal==='pni'&&(x.terms.at!==o.at||x.terms.mbps!==o.mbps))return fpSay('stale');
  if(o.at&&deal==='peering'&&!x.terms.at.includes(o.at))return fpSay('stale');
  const auto=x.a.rec.body.auto[deal]==='auto',until=Math.min(fedNow()+300,revision?.counter?.until??Infinity);
  fpProposalStart({kind:'request',key,deal,o,renews,revision,until,signature:fedQuoteMatch(key,deal,o)});
  const party=fpDealParty({role:fedRoleOf(deal,true)}),activation=auto?tr('partners.auto_note'):tr('partners.review_note');
  const once=deal==='pni'?x.terms.setup||0:0;
  fpQuoteCard(tr('partners.review_quote'),`<b>${esc(S.name)} ↔ ${esc(n.name)} · AS${n.asn}</b>
    <p>${fedDealName(deal)} · ${esc(fedTermsText(deal,x.terms))}</p>
    ${deal==='peering'&&x.terms.via==='pni'?`<p>${tr('partners.mutual_note')}</p>`:''}
    <p>${party} · ${activation}</p>
    ${renews?`<p>${tr('partners.renew_start',{time:fpUntil(renews.end)})}</p>`:''}
    ${deal==='pni'?`<p>${tr('partners.duration_note')}</p>`:''}
    ${once>S.cash?`<p class="why">${tr('partners.insufficient')}</p>`:''}
    <p class="meta">${tr('partners.quote_life',{time:fpUntil(until)})}</p>`,
    btn(auto?tr('partners.confirm'):tr('partners.send'),'fpProposalConfirm',{},'pink',once>S.cash));
}
function fpEndReview(id){
  const d=S?.fed?.deals.find(x=>x.id===id&&x.st!=='over');if(!d)return;
  fpProposalStart({kind:'end',d,st:d.st});
  const g=fmtG(fedExUse(d)),title=d.st==='wait'?tr('partners.withdraw'):tr('partners.terminate');
  fpQuoteCard(title,`<b>${esc(d.name)} · AS${d.asn}</b><p>${esc(fedTermsText(d.deal,d.terms))}</p>
    ${fpContractTime(d)}<p>${d.st==='wait'?tr('partners.withdraw_note'):tr('partners.loss',{g})}</p>`,
    btn(title,'fpProposalConfirm',{},'red'));
}
function fpCounterOpen(id){
  const q=S?.fedp?.rq.find(q=>q.id===id),b=q?.rec.body,r=S?.fedp?.rates?.pni;
  if(!S?.fed?.on||!q||b.deal!=='pni'||b.renews||!r)return;
  const alternatives=[];
  for(const port of r.ports)for(const term of fpDurations(r.term,b.terms.term)){
    const counter={mbps:port.mbps,term},t=fedCounterTerms(q,counter);
    if(t)alternatives.push({counter,t});
  }
  if(!alternatives.length)return fpSay('stale');
  fpProposalStart({kind:'counter',q,alternatives});
  fpQuoteCard(tr('partners.counter'),`<b>${fuName(q.rec.key)}</b>
    <p>${esc(fedTermsText('pni',b.terms))}</p>
    <label for="fpCounterSel">${tr('partners.alternative')}</label>
    <select id="fpCounterSel">${alternatives.map(({t},i)=>`<option value="${i}">${fpSpeed(t.mbps)} · ${tr('partners.price',{once:fmt$(t.setup),mo:fmt$(t.monthly),days:t.term})}</option>`).join('')}</select>
    <p class="meta">${tr('partners.counter_note')}</p>`,btn(tr('partners.send_counter'),'fpProposalConfirm',{},'pink'));
}
async function fpProposalConfirm(){
  const p=UI.fpProposal;if(!fpProposalCurrent(p)||p.pending)return;
  let action;
  if(p.kind==='end'){
    action=()=>fedEndRequested(p.d,p.st);
  }else if(p.kind==='counter'){
    const selected=p.alternatives[+$('fpCounterSel').value];
    if(!selected||!S.fedp.rq.includes(p.q)||JSON.stringify(fedCounterTerms(p.q,selected.counter))!==JSON.stringify(selected.t)){
      fpSay('stale');return fpProposalBack();
    }
    action=()=>fedReviewDecision(p.q.id,false,selected.counter);
  }else if(p.kind==='request'){
    if(p.renews&&(!p.f.deals.includes(p.renews)||p.renews.st!=='run')){fpSay('stale');return fpProposalBack();}
    if(p.deal==='pni'&&fedOffer(p.key,p.deal,p.o).terms?.setup>S.cash){fpSay('cash');return fpProposalBack();}
    action=()=>fedRequest(p.key,p.deal,p.o,p.renews,p);
  }else return;
  p.pending=true;
  for(const b of $('modalCard').querySelectorAll('button,select'))b.disabled=true;
  let r;
  try{r=await action();}catch(e){r='off';}
  if(!r&&p.revision&&p.game===S&&p.f===S.fed&&p.f.deals.includes(p.revision)){
    p.revision.counter.seen=true;fedSaved();
  }
  if(!fpProposalCurrent(p))return;
  if(!r&&p.kind==='counter')toast(tr('partners.counter_sent'),'good');
  fpSay(r);fpProposalBack();
}
Object.assign(ACT,{
  fpProposalBack,fpProposalConfirm,
  fpEndReview:({id})=>fpEndReview(id),
  fpCounter:({id})=>fpCounterOpen(id),
  fpCounterDismiss:({id})=>{
    const d=S?.fed?.deals.find(d=>d.id===id);if(!d?.counter)return;
    d.counter.seen=true;fedSaved();if(fuShown())fuRender();
  },
  fpCounterReview:({id})=>{
    const d=S?.fed?.deals.find(d=>d.id===id),c=d?.counter;
    if(!c||c.until<=fedNow()||c.seen||!S.fed.on)return fpSay('stale');
    const o={at:d.terms.at,mbps:c.mbps,term:c.term};
    return fpRequestReview(d.key,'pni',o,null,d);
  },
  fpContractTab:({k,all}={})=>{
    if(!fuShown()||UI.fu?.v!=='contracts'||!['live','pending','history'].includes(k))return;
    UI.fu.contractTab=k;UI.fu.contractsN=all?FED_DEALS_MAX:12;fuRender();
  },
  fpFocus:({key,deal,at})=>{
    if(fpShown()!=='net:'+key||!['peering','pni'].includes(deal)||!isCity(at))return;
    UI.fpFocus=deal;UI.fpSel[deal+'.at']=at;if(deal==='peering')UI.fpSel['peering.via']='pni';
    fedNetModal(key);$('modalCard').querySelector('.fp-focus')?.scrollIntoView?.({block:'center'});
  }
});
