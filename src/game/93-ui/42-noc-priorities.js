// A root fault may hit many links and a contract may span several affected cities.
// Rank by measured loss when available, otherwise by local unmet demand. This is
// a triage estimate, never a promise that one upgrade will restore the full gap.
function deskPriorities({hot,slow,starve,ports,issues}){
  const causes=new Map(),byCity=new Map(),incidentLinks=new Map();
  function cause(key,title){
    if(!causes.has(key))causes.set(key,{key,title,cities:new Set(),links:new Set(),inc:[],ports:[],issues:[]});
    return causes.get(key);
  }
  function addLink(g,l){g.links.add(l);g.cities.add(l.a);g.cities.add(l.b);}
  for(const i of S.inc){
    if(!incBroke(i))continue;
    const cut=LINKCUT_TR.includes(i.type),ref=i.ref||i.id;
    const g=cause((cut?'cut':i.type)+':'+ref,incTitle(i.type));g.inc.push(i);
    if(isCity(ref))g.cities.add(ref);
    if(i.city&&isCity(i.city))g.cities.add(i.city);
    const t=S.transit.find(t=>t.id===i.ref)||S.pni.find(t=>t.id===i.ref);
    if(t)g.cities.add(t.city);
    for(const l of S.links)if(l.id===ref||(cut&&cutHits(l,ref))||i.links?.includes(l.id)){
      addLink(g,l);incidentLinks.set(edgeKey(l),g);
    }
  }
  for(const l of hot){
    const route=edgeKey(l),g=incidentLinks.get(route)||cause('route:'+route,deskWaveRoute(l));
    addLink(g,l);
  }
  function local(c){
    if(!byCity.has(c))byCity.set(c,cause('pop:'+c,cityName(c)));
    return byCity.get(c);
  }
  for(const p of ports){const g=local(p.city);g.ports.push(p);g.cities.add(p.city);}
  for(const x of issues){const g=local(x.city);g.issues.push(x);g.cities.add(x.city);}
  // A full exit can starve many remote POPs. Attribute each to one observed full exit.
  const waiting=new Set();
  for(const [c,exits] of starve){const g=local(exits[0]);g.cities.add(exits[0]);g.cities.add(c);waiting.add(c);}
  for(const c of slow)if(!waiting.has(c))local(c).cities.add(c);
  if(!causes.size)return [];
  const customers=new Map();
  for(const b of S.biz){
    if(BIZ_T[b.type].event)continue;
    for(const c of bCities(b)){if(!customers.has(c))customers.set(c,[]);customers.get(c).push(b);}
  }
  for(const g of causes.values()){
    const atRisk=new Set();
    g.gap=0;g.due=Infinity;
    for(const c of g.cities){
      const lost=Math.max(0,(R.cityDem[c]||0)-(R.citySrv[c]||0));g.gap+=lost;
      for(const b of customers.get(c)||[])if(lost>0.01||b.mood<60||g.inc.length){
        atRisk.add(b.id);if(b.te&&clOn(b))g.due=Math.min(g.due,b.te);
      }
    }
    g.count=atRisk.size;g.impact=Math.max(0,...g.inc.map(i=>i.impact||0));
    g.score=g.impact||g.gap;
  }
  return [...causes.values()].sort((a,b)=>Number(!!b.inc.length)-Number(!!a.inc.length)||
    b.score-a.score||b.count-a.count||a.due-b.due||b.links.size-a.links.size);
}
function deskCauseDetails(g){
  let h=g.inc.map(i=>`<div class="meta">${esc(i.msg)}</div>`+
    (i.cost?btn(esc(i.fix||tr('common.rush_repair'))+' '+fmt$(i.cost),'fixInc',{id:i.id},'red sm',S.cash<i.cost):'')).join('');
  if(g.links.size){
    h+=`<div class="meta">${tr('common.links')} · ${g.links.size}</div>`;
    for(const l of g.links)h+=btn(esc(deskWaveRoute(l))+' · '+capName(l),'selLink',{id:l.id},'ghost sm');
  }
  for(const p of g.ports)h+=btn(esc(p.lab),'inspectHot',{k:p.k,id:p.id,city:p.city},'ghost sm');
  for(const x of g.issues)h+=`<div class="meta">${esc(qoeIssueLine(x))}</div>`+deskExitButton(x.city,x.carrier);
  if(!g.links.size&&!g.ports.length||g.cities.size>2){
    for(const c of g.cities)h+=btn(esc(cityName(c)),'focusCity',{city:c},'ghost sm');
  }
  const tip=g.ports[0]?.tip||(g.inc.length?g.inc[0].fix:g.links.size?tr('link_panels.congested_upgrade_it_or_add_a'):tr('common.transit'));
  return `<div class="desk-cause-more"><div class="meta">${esc(tip||tr('common.inspect'))}</div><div class="btns">${h}</div></div>`;
}
function deskQueue(data){
  const top=deskPriorities(data).slice(0,3);if(!top.length)return '';
  return `<section class="desk-queue"><h3>${tr('desk.priority')}</h3>`+top.map((g,i)=>{
    const on=UI.deskCause===g.key,what=g.inc.length?[...g.cities].slice(0,2).map(c=>cityName(c)).join(' ⇄ '):
      g.links.size?tr('common.congested_links'):g.ports[0]?.lab||(g.issues.length?tr('ic.noc_title'):tr('common.slow_cities'));
    const impact=g.impact?tr('hud_and_panels.g_lost',{g:fmtG(g.impact)}):tr('desk.gap')+' '+fmtG(g.gap);
    const due=isFinite(g.due)?' · '+tr('lifecycle.contract_until',{date:dateStr(g.due)}):'';
    return `<button class="desk-cause" data-act="nocCause" data-args='${esc(JSON.stringify({key:g.key}))}' aria-expanded="${on}">
      <b>${i+1}. ${esc(g.title)} · ${esc(what)}</b>
      <span class="meta">${impact} · ${tr('desk.related')} ${g.count}${due}</span></button>${on?deskCauseDetails(g):''}`;
  }).join('')+'</section>';
}
// Target the actual transit contract, including the exit of a starved remote city.
function deskExitButton(city,carrier){
  const ratio=t=>(R.useT[t.id]||0)/Math.max(1,lagCap(PORT[t.tier].g,t.n));
  const t=S.transit.filter(x=>x.city===city&&(!carrier||x.net===carrier)).sort((a,b)=>ratio(b)-ratio(a))[0];
  return btn(tr('common.inspect'),'inspectHot',{city,k:'t',id:t?.id},'ghost sm');
}
