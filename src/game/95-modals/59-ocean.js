// The route editor stays on the main map. Procurement uses that exact editor
// draft on submission, including its branches and per-segment pair limits.
function oceanPlanner(P,o){
  if(!oceanActive())return '';
  const d=P.ocean;
  if(!d)return `<section class="ocean-plan">${btn(tr('ops.ocean.title'),'oceanDraft',{key:'on'},'sun sm')}</section>`;
  const toggle=(key,label,on)=>segB(label,'oceanDraft',{key},on);
  const select=(key,label,rows,v)=>`<label class="hub-select"><span>${label}</span>
    <select data-chg="oceanDraft" data-args="${esc(JSON.stringify({key}))}">${rows.map(([k,name])=>
      `<option value="${esc(k)}"${k===v?' selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
  const names=(key,rows,v)=>select(key,tr('ops.ocean.alternate'),rows.map(c=>[c,(S.pops[c]?'● ':'')+cityName(c)]),v);
  let h=`<section class="ocean-plan"><div class="hub-row"><h3>${tr('ops.ocean.title')}</h3>
    ${btn('×','oceanDraft',{key:'off'},'ghost sm',false,'',` aria-label="${tr('common.close')}"`)}</div>
    <label class="hub-select">${tr('ops.ocean.name')}
      <input type="text" id="oceanNameInput" maxlength="60" autocomplete="off" data-chg="oceanDraft" data-args='{"key":"name"}' value="${esc(d.name)}"></label>
    <div class="ocean-colors">${OCEAN_COLORS.map((v,i)=>btn(`<i style="background:${v}"></i>`,'oceanDraft',{key:'color',v},
      (d.color===v?'sun':'ghost')+' sm',false,'',` aria-label="${tr('ops.ocean.color')} ${i+1}" aria-pressed="${d.color===v}"`)).join('')}</div>
    <div class="ocean-colors">${OCEAN_MARKS.map(v=>segB(v,'oceanDraft',{key:'emblem',v},v===d.emblem)).join('')}</div>
    ${select('reserve',tr('ops.ocean.reserve'),[0,1,2,4].map(k=>[k,'+'+k]),d.reserve)}`;
  if(!o?.direct)return h+(o?.why?`<p class="why">${esc(o.why)}</p>`:'')+'</section>';
  const alt=o.paths,summary=x=>fmt$(x.cost)+' · '+x.days+tr('ops.map.days')+' · '+fmtG(x.cap);
  const pick=(v,label)=>segB(label,'oceanDraft',{key:'shield',v},d.shield===v);
  h+=`<div class="ocean-option">${pick(false,tr('ops.ocean.direct'))}<b>${summary(o.direct)}</b></div>
    <div class="ocean-option">${pick(true,tr('ops.ocean.protect'))}
      ${o.pair?`<b>${summary(o.pair)}</b>`:''}</div>
    <small>${tr('ops.ocean.lit')}</small>
    ${d.shield?names('a',alt.A,alt.a)+names('b',alt.B,alt.b)+
      (o.pair?`<p class="${o.overlap||!o.access?'why':'hub-meta'}">${o.overlap?tr('ops.ocean.shared'):tr('ops.ocean.separate')}
        ${!o.access?tr('ops.ocean.backhaul'):''}</p>`:''):''}
    <div class="hub-actions">${toggle('staged',tr('ops.ocean.stages'),d.staged)}
      ${o.co?toggle('joint',esc(netName(o.co.id))+' · '+pct(o.co.share),d.joint):''}</div>
    ${o.credit?hubKv(tr('ops.ocean.consortium'),fmt$(o.credit))+`<small>${tr('ops.ocean.share')}</small>`:''}
    ${d.staged?hubKv(tr('ops.ocean.next'),fmt$(Math.ceil(o.total*.75)-Math.ceil(o.total*.4))+' / '+fmt$(o.total-Math.ceil(o.total*.75)))+
      `<small>${tr('ops.ocean.defer')}</small>`:''}
    ${hubKv(tr('common.due_now'),fmt$(o.due))}
    ${o.why?`<p class="why">${esc(o.why)}</p>`:''}
  </section>`;
  return h;
}
function oceanStageOffer(l){
  if(!hmAllowed(l)||!popUp(l.a)||!popUp(l.b)||!own(OPT,'tp16'))return null;
  const future={...l,ready:0};
  for(const k of Object.keys(SUB_UPGRADES))if(l['sub'+k]<=l.ready)future['sub'+k]=0;
  let reason='';
  for(const o of ['tp16','tp32']){
    const g=optG(o,future);if(!g)continue;
    const why=chWhy(l,o);
    if(why){reason=reason||why;continue;}
    if([l.a,l.b].some(c=>portsUsed(c)+pniResv(c)+chPorts(o,c,undefined,l)>portsMax(c)+1e-9))
      return {why:tr('ops.trade.router')};
    return {g,o,cost:chCost(l,o)};
  }
  return {why:reason||tr('ops.trade.router')};
}
function oceanDesk(l){
  const active=oceanActive(),projList=oceanProjects();
  const p=oceanFor(l),bases=Object.keys(S.pops).filter(spOk),u=hmDraft();
  if(!bases.includes(u.origin))u.origin=bases[0];
  let body=`<p class="hub-meta">${tr('ops.extra.plan_landings_branches_fibre_pairs_and_li')}</p>`;
  if(active&&bases.length&&cabOpen()){
    body+=`<div class="hub-actions">
      ${opsSelect(tr('ops.ocean.landing'),'oceanBase',{},bases.map(c=>[c,cityName(c)]),u.origin)}
      ${opsBtn(tr('ops.ocean.plan'),'oceanPlan',{a:u.origin},'pink sm',!!chFrozen())}</div>`;
  }else{
    body+=`<div class="hub-actions">${opsBtn(tr('ops.map.design_a_cable'),'cablePlan',{},'pink sm',!cabOpen()||!!chFrozen())}</div>`;
  }
  if(p){
    const lines=oceanLinks(p),next=oceanDue(p),due=oceanPaymentDate(p,lines),q=oceanStageOffer(l);
    const live=lines.filter(z=>dfLit(z)>0&&!linkDown(z));
    const open=live.reduce((n,z)=>n+Math.max(0,dfLit(z)-mwG(z)),0);
    body+=`<h3><span class="ocean-emblem" style="background:${p.color}">${p.emblem}</span> ${esc(p.name)}</h3>
      ${hubKv(tr('ops.ocean.paid'),fmt$(p.paid)+' / '+fmt$(p.total))}
      ${hubKv(tr('ops.ocean.reserve'),'+'+p.reserve)}
      ${p.partner?hubKv(esc(netName(p.partner))+' · '+pct(p.share),fmt$(p.credit)):''}
      ${p.strategic?`<p class="hub-meta">${tr('ops.ocean.floor')}</p>`:''}
      ${p.delay?hubKv(tr('ops.ocean.storm'),'+'+p.delay+tr('ops.map.days')):''}
      ${p.waiting?`<p class="why">${tr('ops.ocean.defer')} · ${p.hold}${tr('ops.map.days')}</p>`:''}
      ${next?`<div class="hub-actions">${opsBtn(tr('ops.ocean.pay')+' · '+fmt$(next),'oceanPay',
        {id:p.id,stage:p.stage,pay:next},'sm pink',S.cash<next||!!chFrozen())}
        <span>${hubDate(due)}</span></div>`:''}
      ${hubKv(tr('ops.extra.commissioned'),p.rfs===null?live.length+' / '+lines.length:hubDate(p.rfs))}
      ${hubKv(tr('ops.ocean.open'),fmtG(open))}
      ${p.rfs!==null?hubKv(tr('ops.ocean.market'),'−'+pct(oceanSupply(edgeKey(l)))):''}
      ${p.counter&&oceanResponse(edgeKey(l))===p?hubKv(esc(opsRivalName(p.counter))+' · '+hubDate(p.rfs+90),'−12%'):''}
      ${p.systems.length===2?`<small>${p.shared?tr('ops.ocean.shared'):tr('ops.ocean.separate')}</small>`:''}
      ${q&&!q.why?opsBtn(tr('ops.ocean.stage')+' · '+fmtG(q.g)+' · '+fmt$(q.cost),'oceanStage',
        {id:l.id,o:q.o,cost:q.cost},'sm',q.cost>S.cash||!!chFrozen()):
        q?.why?`<p class="why">${esc(q.why)}</p>`:''}
      <div class="hub-actions">${opsBtn('📍 '+esc(cityName(l.a)),'focus',{city:l.a},'ghost sm')}
        ${opsBtn('📍 '+esc(cityName(l.b)),'focus',{city:l.b},'ghost sm')}
        ${opsBtn(tr('ops.map.inspect_span'),'cableInspect',{id:l.id},'ghost sm')}</div>`;
  }
  const h=S.hub.ocean.history;
  if(h.length)body+=`<details><summary>${tr('ops.ocean.closed')}</summary>
    ${h.map(y=>hubKv(esc(y.name)+' · '+hubDate(y.day),fmt$(y.fee))).join('')}</details>`;
  return `<section id="oceanDesk" class="hub-card"><h3>${active||projList.length?tr('ops.ocean.title'):tr('ops.extra.subsea_systems')}</h3>${body}</section>`;
}
function oceanAct(action,d){
  if(!opsOn()||S.lost||!d)return false;
  if(action==='oceanBase'&&S.pops[d.v]&&spOk(d.v)){hmDraft().origin=d.v;return false;}
  if(action==='oceanPlan'&&oceanActive()&&S.pops[d.a]&&spOk(d.a)&&cabOpen()){
    ACT.sysPlan({a:d.a});ACT.oceanDraft({key:'on'});return 'map';
  }
  if(chFrozen())return false;
  if(action==='oceanPay'){
    const p=oceanFind(d.id);
    return !!p&&p.stage===d.stage&&oceanDue(p)===d.pay&&oceanPay(p,oceanLinks(p));
  }
  if(action==='oceanStage'){
    const l=hmSelection().l;
    if(!l||l.id!==d.id||!oceanFor(l))return false;
    const q=oceanStageOffer(l);
    if(!q||q.why||q.o!==d.o||q.cost!==d.cost||q.cost>S.cash)return false;
    ACT.addCh({id:l.id,o:q.o});oceanCommission(oceanFor(l));
  }
  return false;
}
Object.assign(ACT,{
  oceanOpen:({id})=>{
    const p=oceanFind(id);
    if(!p||!UI.started||S.lost)return;
    const lines=oceanLinks(p);
    if(!lines.length)return;
    hmDraft().link=(lines.find(l=>!dfLit(l))||lines[0]).id;
    hubOpen({tab:'plant'});
    $('oceanDesk')?.scrollIntoView?.({block:'start'});
  },
  oceanDraft:({key,v})=>{
    if(!oceanActive()||!spDraft()||UI.sel?.type!=='plan')return;
    const P=UI.sp,d=P.ocean;
    if(key==='on')P.ocean={name:'',reserve:0,shield:false,joint:false,staged:true,color:OCEAN_COLORS[0],emblem:OCEAN_MARKS[0]};
    else if(!d)return;
    else if(key==='off')delete P.ocean;
    else if(key==='name'){d.name=oceanName(v);return;}
    else if(key==='color')d.color=oceanColor(v);
    else if(key==='emblem')d.emblem=oceanMark(v);
    else if(key==='reserve'&&[0,1,2,4].includes(+v))d.reserve=+v;
    else if(key==='shield')d.shield=v===true;
    else if(key==='joint'||key==='staged')d[key]=!d[key];
    else if((key==='a'||key==='b')&&isCity(v))d[key]=v;
    renderPanel();
  }
});
