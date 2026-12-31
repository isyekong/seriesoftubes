// Public player POPs are not computer-run PNI inventory. The map and city list share this index.
const FP_PLACES=new WeakMap();
function fpPlaces(){
  if(!S?.fed?.on||!S.fedn)return null;
  const old=FP_PLACES.get(S),muted=S.fed.muted;
  if(old?.roster===S.fedn&&old.hash===S.fedn.h&&old.ex===FEDN.ex&&old.muted===muted&&old.size===muted.length)return old.by;
  const by=new Map();
  for(const n of fpPartnerNets())for(const city of n.fpops||[]){
    if(!own(CITY,city))continue;
    if(!by.has(city))by.set(city,[]);
    by.get(city).push(n);
  }
  FP_PLACES.set(S,{roster:S.fedn,hash:S.fedn.h,muted,size:muted.length,ex:FEDN.ex,by});
  return by;
}
function fpAtCity(deal,t,c){
  return deal==='peering'&&t.via==='pni'&&t.at.includes(c)||deal==='pni'&&t.at===c;
}
function fpCityPartnerSec(c){
  if(!S?.fed?.on||!S.fed.key)return null;
  const list=fpPlaces()?.get(c)||[],here=!!S.pops[c],lens=mapLens()?.mode==='players';
  if(!list.length&&!lens)return null;
  const review=S.fedp?.rq||[],f=S.fed,filtering=here&&UI.tab==='peer'&&netFiltered();
  const partners=list.map(n=>{
    const key=n.fed,rq=review.find(q=>q.rec.key===key&&fpAtCity(q.rec.body.deal,q.rec.body.terms,c));
    const deals=f.deals.filter(d=>d.key===key&&d.st!=='over'&&fpAtCity(d.deal,d.terms,c));
    const hasLive=deals.some(d=>d.on);
    return {n,key,rq,deals,hasLive,g:R?.netEg?.[n.id]?.t||0,match:!filtering||netKeep(n,hasLive,c)};
  }).sort((a,b)=>!!b.rq-!!a.rq||Number(b.hasLive)-Number(a.hasLive)||b.deals.length-a.deals.length||b.g-a.g||fedByStr(a.key,b.key));
  const matched=filtering?partners.filter(p=>p.match):partners;
  const liveN=partners.filter(p=>p.hasLive).length,rqN=partners.filter(p=>!!p.rq).length;
  const waitN=partners.filter(p=>!p.rq&&p.deals.length&&!p.hasLive).length;
  const flowG=partners.reduce((a,p)=>a+p.deals.reduce((s,d)=>s+(d.on?fedExUse(d):0),0),0);
  const sum=!list.length?tr('common.none'):
    liveN>0?`${liveN}/${list.length} ${tr('partners.live')}${flowG>=.01?' · '+fmtG(flowG):''}`:
    waitN>0?`${waitN} ${tr('partners.waiting')}`:'';
  const flags=rqN>0?[['worth',`${rqN} ${tr('fedplay.review')}`]]:[];
  const row=({n,key,rq,deals,hasLive,g})=>{
    const b=FEDN.ann.get(key)?.rec?.body;
    const peer=b?.auto.peering,paid=b?.rates?.pni&&b.auto.pni!=='decline';
    const hasPni=deals.some(d=>d.deal==='pni'),hasFree=deals.some(d=>d.deal==='peering');
    const canFree=here&&b&&!hasFree&&peer&&peer!=='decline';
    const canPaid=here&&b&&!hasPni&&paid;
    const go=(deal,txt,tip)=>btn(txt,'fpNet',{key,at:c,deal,...(deal==='peering'?{via:'pni'}:{})},'ghost sm',false,tip||'');
    const next=mode=>tr(mode==='auto'?N_('partners.instant'):N_('partners.their_review'));
    const badge=rq?` <span class="tag worth">${tr('fedplay.review')}</span>`:
      hasLive?` <span class="tag open">${tr('partners.live')}</span>`:
      deals.length?` <span class="tag selective">${tr('partners.waiting')}</span>`:'';
    const lines=deals.map(d=>`${d.deal==='pni'?tr('partners.paid'):tr('partners.equal')} · ${fedDealState(d)}${d.on?' · '+tr('partners.carried',{g:fmtG(fedExUse(d))}):''}`);
    if(!deals.length){
      if(canFree)lines.push(`${tr('partners.equal')} (${next(peer)})`);
      if(canPaid)lines.push(`${tr('partners.paid')} (${next(b.auto.pni)})`);
    }
    if(g>=.05)lines.push(tr('pni_list.via_transit',{g:fmtG(g)}));
    const actions=[
      rq?btn(tr('fedplay.review'),'fpQueue',{id:rq.id},'pink sm'):'',
      !rq&&canFree?go('peering',tr('partners.equal'),next(peer)):'',
      !rq&&canPaid?go('pni',tr('partners.paid'),next(b.auto.pni)):'',
      deals.length?btn(tr('partners.contracts'),'fpNet',{key},'ghost sm'):
        (!rq&&!canFree&&!canPaid?btn(tr('partners.view'),'fpNet',{key},'ghost sm'):'')
    ].filter(Boolean).join('');
    return `<div class="row crow partner-site"><div class="grow">
      <div class="nm">${fedBot(n)}<b>${esc(n.name)}</b> <small class="num">AS${n.asn}</small>${badge}</div>
      ${lines.length?`<div class="meta">${esc(lines.join(' · '))}</div>`:''}</div>
      ${actions?`<div class="btns partner-acts">${actions}</div>`:''}</div>`;
  };
  const leadText=!here?tr('partners.need_pop'):!list.length?tr('partners.empty'):tr('partners.request_info');
  const lead=`<p class="lead">${leadText}</p>`;
  const explicit=pnState().open['s:partners'];
  const m=explicit!==undefined?(explicit?2:0):
    lens||!here?2:
    filtering?(matched.length?2:0):
    !pnVet()||pnStuck('s:partners')?2:
    rqN>0?1:0;
  const v=pnVet()&&here;
  const body=()=>{
    if(!list.length)return `<p class="meta">${tr('partners.empty')}</p><div class="btns partner-foot">${here?btn(tr('partners.invite'),'fpInvite',{city:c},'ghost sm'):''}${btn(tr('partners.map'),'fpPartnerMap',{},'ghost sm')}</div>`;
    const open=UI.fpPlacesAll===c||filtering;
    const pool=m===1?matched.filter(p=>p.rq):matched;
    const rows=open||m===1?pool:pool.slice(0,3);
    const foot=[
      m>1&&!filtering&&pool.length>3?btn(open?tr('common.show_fewer'):tr('notifications.show_all_n',{n:pool.length}),'fpCityAll',{city:c},'ghost sm'):'',
      m===1&&matched.length>rows.length?btn(tr('notifications.show_all_n',{n:matched.length}),'panelFold',{k:'s:partners',o:1},'ghost sm',false,'',' aria-expanded="false"'):'',
      here?btn(tr('partners.invite'),'fpInvite',{city:c},'ghost sm'):'',
      btn(tr('partners.map'),'fpPartnerMap',{},'ghost sm')
    ].filter(Boolean).join('');
    return (!here?`<p class="meta">${tr('partners.need_pop')}</p>`:'')+
      (rows.length?rows.map(row).join(''):netNone())+
      (foot?`<div class="btns partner-foot">${foot}</div>`:'');
  };
  const html=`<section class="psec partner-cities${m?' on':''}" data-sec="partners"><div class="psh"><button class="psb" data-act="panelFold" data-args='{"k":"s:partners","o":${m?0:1}}' aria-expanded="${!!m}"><span class="psa">${m?'▾':'▸'}</span><span class="pst">👥 ${tr('partners.in_city',{n:list.length})}</span>${sum?`<span class="pss">${esc(sum)}</span>`:''}${flags.map(([cl,t])=>`<span class="tag psf ${cl}">${esc(t)}</span>`).join('')}</button>${m&&v&&here&&list.length?pnQ('partners'):''}</div>${m?((!v||pnOpen('h:partners'))&&here&&list.length?lead:'')+body():''}</section>`;
  return {html,hit:matched.length};
}
function fpCityPartners(c){return fpCityPartnerSec(c)?.html||'';}
Object.assign(ACT,{
  fpCityAll:({city})=>{if(S?.fed?.on&&isCity(city)){UI.fpPlacesAll=UI.fpPlacesAll===city?null:city;renderPanel();}},
  fpPartnerMap:({city}={})=>{
    if(!S?.fed?.on||!UI.started||pzOn()||SPM)return;
    if(!$('modal').hidden)closeModal();
    $('dash').hidden=true;
    if(UI.sel){UI.sel=null;UI.confirm=null;renderPanel();}
    lensSet('players');
    if(city&&isCity(city)&&cityOn(city)){
      if(S.pops[city])UI.tab='peer';
      ACT.focusCity({city});
    }else toast(tr('partners.legend'),'', [{l:tr('partners.city_list'),act:'fpCities'}]);
  },
  fpCities:()=>{
    if(!S?.fed?.on)return;
    const places=[...(fpPlaces()||[])].filter(([c])=>cityOn(c)).sort(([a,p],[b,q])=>!!S.pops[b]-!!S.pops[a]||q.length-p.length||fedByStr(a,b));
    openModal(`<div class="plan-heading"><h2>${tr('partners.city_list')}</h2><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div>
      <p class="meta">${tr('partners.legend')}</p>
      ${places.length?`<div class="partner-grid">${places.map(([city,list])=>btn(esc(cityName(city))+' · '+list.length+(S.pops[city]?' ✓':''),'fpPartnerMap',{city},'ghost sm')).join('')}</div>`:
        `<p>${tr('partners.empty')}</p>${btn(tr('partners.invite'),'fpInvite',{},'pink')}`}`);
  }
});
