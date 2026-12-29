const CAREER_LABELS={uptime:N_('career.uptime'),profit:N_('career.profit'),fast:N_('career.fast'),hot:N_('career.hot'),term:N_('career.term'),grow:N_('career.grow')};
const CAREER_DESC={uptime:N_('career.uptime_rule'),profit:N_('career.profit_rule'),fast:N_('career.fast_rule')};
const careerTitle=k=>tr(CAREER_LABELS[k]);
const careerPct=v=>(100*v).toFixed(1)+'%';
const careerLine=(label,value)=>`<div class="kv"><span>${label}</span><b>${value}</b></div>`;
const careerNav=(v,l,cls='ghost')=>btn(l,'careerOpen',{v},cls);
function careerDialog(title,body){
  openModal(`<div class="career-page"><div class="row"><h2 class="grow">${title}</h2><button class="x" data-act="closeModal" aria-label="${esc(tr('common.close'))}">×</button></div>${body}</div>`);
  $('modalCard').scrollTop=0;
}
function careerBadge(done,total){
  const a=careerLate()&&S.career?.track;
  return a&&done===total&&!a.done?Math.min(27,careerGood(a))+'/27':done+'/'+total;
}
function careerCard(){
  if(!careerOn())return '';
  const c=S.career||{},a=c.track,late=careerLate(),report=!c.hide&&!(c.defer>S.day);
  if(!late&&!S.day&&!(R.revMo>0))return '';
  if(!late&&!(R.revMo>0))return `<section class="career compact">${btn(tr('career.earn'),'careerOpen',{v:'earn'},'ghost')}</section>`;
  const phase=late?a?careerTitle(a.k)+' · '+(a.done?'✓':Math.min(27,careerGood(a))+'/27'):tr('career.pick'):tr('career.expand');
  return `<section class="career compact" id="careerCard"><h3>${phase}</h3>
    ${c.plan?`<p>${tr('career.focus')} · ${careerTitle(c.plan.k)}</p>`:''}
    ${hubStatusLine()}
    <div class="btns">${hubEligible(S)&&(late||opsOn())?btn(hubLabel(),'hubOpen',{},'sun'):''}${late?careerNav('track',tr('career.track')):''}
    ${report?careerNav('report',tr('career.month'),'pink'):!late?careerNav('track',tr('common.settings')):''}
    ${late?careerNav('season',c.sea?careerSeaLabel(c.sea):tr('career.season')):''}</div></section>`;
}
function careerTracks(){
  const c=S.career||{},a=c.track;
  const data=(S.hist||[]).slice(-30),n=data.reduce((t,x)=>t+x.dem,0),srv=data.reduce((t,x)=>t+x.srv,0);
  const base=data.length?`<section class="career">${tr('career.recent',{n:data.length})}
    ${careerLine(tr('common.traffic_served'),careerPct(careerRatio(srv,n)))}
    ${careerLine(tr('career.incidents'),data.filter(x=>x.inc>0).length)}</section>`:'';
  const rows=careerLate()?`<p class="lead">${tr('career.scoring')}</p>`+CAREER_TRACKS.map(k=>{
    const m=careerMeasure(k),active=a&&a.k===k;
    return `<section class="career ${active?'selected':''}"><h3>${careerTitle(k)} ${c.wins?.[k]?'✓ '+dateStr(c.wins[k]):''}</h3>
    <p>${tr(CAREER_DESC[k])}</p>${careerLine(tr('common.today'),(m.ok?'✓ ':'')+careerPct(m.v))}
    ${active?`<strong>${a.done?tr('common.done_8dd3'):tr('career.progress',{n:Math.min(27,careerGood(a)),days:a.log.length})}</strong>`:
      btn(tr('career.choose'),'careerFocus',{k},'pink')}</section>`;
  }).join(''):'';
  careerDialog(tr('career.track'),rows+base+`<div class="btns">${careerNav('report',tr('career.month'))}${careerNav('score',tr('career.score'))}</div>`);
}
function careerHot(){
  const choices=caiThings().filter(x=>x.u>=.8);
  for(const x of choices){
    const f=caiFix(x);let cost=null;
    if(f&&x.k==='l'){const l=S.links.find(q=>q.id===x.id);if(!l.fwv&&!modeOn('autarky'))cost=waveQuote(l,l.tier+1).mo;}
    if(f&&x.k==='t')cost=PORT[S.transit.find(q=>q.id===x.id).tier].setup;
    if(f&&x.k==='p')cost=1500+PORT[S.pni.find(q=>q.id===x.id).tier].setup/2;
    if(f&&x.k==='ix')cost=ixPortMo(x.id,S.ixp[x.id]);
    if(f&&x.k==='r'){const p=S.pops[x.id],g=p.rgen||0;cost=routerCost(g,p.routers||1,addSrc(g,0));}
    x.cost=cost;x.what=f&&cost!==null?f.w:'';
  }
  const x=choices.sort((a,b)=>(b.cost??-1)-(a.cost??-1)||b.u-a.u)[0];
  return x&&{k:'hot',id:x.k+':'+x.id,cost:x.cost,label:x.lab,info:[careerPct(x.u),x.what].filter(Boolean).join(' · '),x};
}
function careerChoices(){
  const term=S.biz.filter(b=>clOn(b)&&b.te>S.day&&b.te<=S.day+30).sort((a,b)=>a.te-b.te||bizMo(b)-bizMo(a))[0];
  const o=S.offers.filter(b=>b.exp>S.day).sort((a,b)=>bizMo(b)-bizMo(a))[0];
  const grow=o&&{k:'grow',id:o.id,label:bizName(o),info:fmt$(bizMo(o))+' / '+tr('common.monthly')+' · '+dateStr(o.exp),
    cost:reqFix(o)?.cost??bCities(o).filter(c=>!S.pops[c]).reduce((sum,c)=>sum+popCost(c),0)};
  const due=term&&{k:'term',id:term.id,label:bizName(term),cost:0,info:dateStr(term.te)+' · '+fmt$(bizMo(term))+
    (term.hag?' → '+fmt$(bizMo({...term,rate:term.hag.rate})):'')};
  return [careerHot(),due,grow].filter(Boolean);
}
function careerReport(k){
  const c=S.career||{},choices=careerChoices(),last=c.last,plan=c.plan;
  const view=CAREER_KINDS.map(kind=>{
    const v=choices.find(q=>q.k===kind),active=v&&k===kind;
    const head=`<h3>${careerTitle(kind)}</h3>`;
    if(!v)return `<section class="career">${head}<p>${tr('career.clear')}</p></section>`;
    return `<section class="career ${active?'selected':''}">${head}<b>${esc(v.label)}</b><p>${esc(v.info)}</p>
    ${active?`<p>${tr('career.estimate',{cost:v.cost===null?tr('career.inspect_cost'):fmt$(v.cost)})}</p><p>${tr('career.plan_note')}</p>
      ${btn(tr('career.confirm'),'careerPlan',{k,id:v.id,cost:v.cost},'pink')}`:
      btn(tr('career.focus'),'careerOpen',{v:'report',k:kind},'ghost')}</section>`;
  }).join('');
  const prev=last?`<section class="career"><h3>${tr('career.comparison')} · ${careerTitle(last.k)} · ${dateStr(last.d)}</h3>
    ${careerLine(tr('common.cash'),careerDelta(last.cash))}${careerLine(tr('career.net'),careerDelta(last.net))}
    ${careerLine(tr('common.traffic'),(last.g<0?'−':'+')+fmtG(Math.abs(last.g)))}</section>`:'';
  const focus=plan?`<section class="career selected"><b>${tr('career.focus')} · ${careerTitle(plan.k)} · ${dateStr(plan.d)}</b><p>${tr('career.estimate',{cost:plan.cost<0?tr('career.inspect_cost'):fmt$(plan.cost)})}</p>
    ${btn(tr('common.open'),'careerPlan',{go:1},'pink')}</section>`:'';
  careerDialog(tr('career.month'),`<p class="lead">${dateStr(S.day)} · ${tr('career.net')} ${fmt$(R.revMo-R.costMo)}</p>
    ${focus}${prev}${view}
    <div class="btns">${careerLate()?careerNav('season',tr('career.season'),'pink'):''}
    ${careerNav('track',tr('career.track'))}
    ${c.hide||c.defer>S.day?btn(tr('career.enable'),'careerPlan',{mode:'show'},'ghost'):
      btn(tr('career.defer'),'careerPlan',{mode:'defer'},'ghost')+btn(tr('career.hide'),'careerPlan',{mode:'hide'},'ghost')}</div>`);
}
const CAREER_SEA={none:N_('career.none'),lease:N_('career.lease'),route:N_('career.route')};
function careerSeaLabel(p){
  return S.day<p.start?tr('career.warning',{n:p.start-S.day}):S.day<p.start+7?tr('career.window',{n:S.day-p.start+1}):tr('career.result');
}
const CAREER_RESULTS=new WeakMap();
function careerEstimate(v,baseline){
  const d=v?.served-baseline,blank='—';
  return careerLine('SLA',v?careerPct(v.sla):tr('fedui.loading'))+
    careerLine(tr('career.served_change'),Number.isFinite(d)?(d>0?'+':d<0?'−':'')+fmtG(Math.abs(d)):blank)+
    careerLine(tr('career.bypass_peak'),v?.peak!=null?careerPct(v.peak):blank)+
    careerLine(tr('career.net'),v?fmt$(v.net):blank);
}
async function careerForecasts(p,modes){
  const game=S,route=R,cache=CAREER_RESULTS.get(route)||new Map();
  CAREER_RESULTS.set(route,cache);
  const rows=modes.map(k=>[k,$('seaSim-'+k)]);
  let baseline;
  for(const [k,el] of rows){
    const visible=()=>el?.isConnected&&!$('modal').hidden&&game===S;
    if(!visible())return;
    if(route!==R){careerSeaModal();return;}
    const key=JSON.stringify([p.u,p.path,k,S.day]);
    let pending=cache.get(key);
    if(!pending){pending=rwPreview(p,k);if(pending)cache.set(key,pending);}
    const answer=pending?.then?await pending:pending;
    if(!visible())return;
    if(route!==R){careerSeaModal();return;}
    const v=answer||careerPreview(p,k);
    cache.set(key,v);
    if(k==='none')baseline=v.served;
    el.innerHTML=careerEstimate(v,baseline);el.removeAttribute('aria-busy');
  }
}
function careerSeaModal(){
  const current=S.career?.sea,p=current||careerSeaOffer(),title=tr('career.season');
  if(!p){careerDialog(title,`<p>${tr('career.no_sea')}</p>${careerNav('report',tr('common.back'))}`);return;}
  const simulations=[],done=S.day>=p.start+7,active=S.day>=p.start&&!done;
  const a=esc(cityName(p.a)),b=esc(cityName(p.b)),unit=esc(qxUnitName(p.u));
  let h=`<section class="career selected"><h3>${current?careerSeaLabel(p):title}</h3><b>${a} ↔ ${b}</b>
    <p>${unit} · ${dateStr(p.start)} → ${dateStr(p.start+6)}</p>
    <p>${tr('career.sea_note')}</p>
    ${current?careerLine(tr('career.response'),tr(CAREER_SEA[p.mode])):''}</section>`;
  if(!active&&!done){
    const fee=careerQuote(p),unpaid=p.mode!=='lease';
    const links=p.path.map(id=>S.links.find(l=>l.id===id)).filter(Boolean);
    let from=p.a;const via=links.map(l=>esc(cityName(from=l.a===from?l.b:l.a)));
    h+=`<p>${tr('career.sim_note')}</p>
      <p>${tr('career.route')} · ${via.length?[a,...via].join(' → '):tr('career.no_route')}</p>`;
    for(const k of ['none','route','lease']){
      const ok=k==='none'||(k==='lease'?!!fee:links.length>0),cost=k==='lease'?fee:0;
      if(!ok)continue;
      simulations.push(k);
      h+=`<section class="career ${current&&p.mode===k?'selected':''}"><h3>${tr(CAREER_SEA[k])}</h3>
        <div id="seaSim-${k}" aria-live="polite" aria-busy="true">${careerEstimate()}</div>
        ${careerLine(tr('common.due_now'),fmt$(cost))}
        ${current&&unpaid&&p.mode!==k?btn(tr('career.choose'),'careerSeason',{k,cost},'pink',S.cash<cost):''}</section>`;
    }
    if(!current)h+=btn(tr('career.book'),'careerSeason',{k:'book',u:p.u},'pink big');
    else if(unpaid)h+=btn(tr('career.recheck'),'careerSeason',{k:'recheck'},'ghost');
    h+=`<section class="career"><h3>${tr('career.partner')}</h3>
      <p>${tr('career.coop_note')}</p>
      ${careerLine(tr('common.traffic'),fmtG(S.links.filter(l=>l.fwv).reduce((v,l)=>v+(R.load[l.id]||0),0)))}
      ${fedEligible()?btn(tr('title.lobby'),'fuOpen',{v:S.fed?.on?'glass':'join'},'ghost'):tr('title.solo_note')}</section>`;
  }else{
    const sla=careerRatio(p.srv,p.dem);
    h+=`<section class="career"><h3>${p.n}/7 · SLA ${careerPct(sla)} ${sla>=.95?'✓':''}</h3>
      ${careerLine(tr('career.lease'),fmt$(p.fee))}
      ${careerLine(tr('career.credits'),fmt$(p.loss))}
      ${careerLine(tr('career.partner'),fmtG(p.partner/(p.n||1)))}
      ${careerLine(tr('career.result_net'),careerDelta(p.net-p.loss-p.fee))}
      ${done?`<p>${tr('career.restored')}</p>${btn(tr('career.again'),'careerSeason',{k:'again'},'pink')}`:''}</section>`;
  }
  careerDialog(title,h+`<div class="btns">${careerNav('report',tr('career.month'))}${btn(tr('common.back_to_the_map'),'closeModal',{},'ghost')}</div>`);
  if(simulations.length)careerForecasts(p,simulations).catch(tickErr);
}
