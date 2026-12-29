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
function fpCityPartners(c){
  if(!S?.fed?.on||!S.fed.key)return '';
  const list=fpPlaces()?.get(c)||[],here=!!S.pops[c],lens=mapLens()?.mode==='players';
  if(!list.length&&!lens)return '';
  const review=S.fedp?.rq||[],f=S.fed;
  const partners=list.map(n=>{
    const key=n.fed,rq=review.find(q=>q.rec.key===key&&fpAtCity(q.rec.body.deal,q.rec.body.terms,c));
    const deals=f.deals.filter(d=>d.key===key&&d.st!=='over'&&fpAtCity(d.deal,d.terms,c));
    return {n,key,rq,deals,g:R?.netEg?.[n.id]?.t||0};
  }).sort((a,b)=>!!b.rq-!!a.rq||b.deals.length-a.deals.length||b.g-a.g||fedByStr(a.key,b.key));
  const row=({n,key,rq,deals,g})=>{
    const b=FEDN.ann.get(key)?.rec?.body;
    const peer=b?.auto.peering,paid=b?.rates?.pni&&b.auto.pni!=='decline';
    const pni=deals.some(d=>d.deal==='pni'),free=deals.some(d=>d.deal==='peering');
    const go=(deal,txt)=>btn(txt,'fpNet',{key,at:c,deal,...(deal==='peering'?{via:'pni'}:{})},'ghost sm');
    const next=mode=>tr(mode==='auto'?N_('partners.instant'):N_('partners.their_review'));
    const actions=here&&b?[
      !free&&peer&&peer!=='decline'?go('peering',tr('partners.equal')+' · '+next(peer)):'',
      !pni&&paid?go('pni',tr('partners.paid')+' · '+next(b.auto.pni)):''
    ].join(''):'';
    return `<div class="partner-site">
      <b>${fedBot(n)}${esc(n.name)}</b> <span class="meta">AS${n.asn}${g>=.05?' · '+tr('pni_list.via_transit',{g:fmtG(g)}):''}</span>
      ${deals.map(d=>`<p class="meta">${d.deal==='pni'?tr('partners.paid'):tr('partners.equal')} · ${fedDealState(d)}${d.on?' · '+fmtG(fedExUse(d)):''}</p>`).join('')}
      <div class="btns">${rq?btn(tr('fedplay.review'),'fpQueue',{id:rq.id},'pink sm'):actions}
      ${deals.length||!actions&&!rq?btn(tr('fedplay.deals'),'fpNet',{key},'sm'):''}</div></div>`;
  };
  const open=UI.fpPlacesAll===c,rows=open?partners:partners.slice(0,3);
  return `<section class="partner-cities"><h3>${tr('partners.in_city',{n:list.length})}</h3>
    <p class="meta">${!here?tr('partners.need_pop'):!list.length?tr('partners.empty'):tr('partners.request_info')}</p>
    ${rows.map(row).join('')}
    <div class="btns">${partners.length>3?btn(open?tr('common.show_fewer'):tr('notifications.show_all_n',{n:partners.length}),'fpCityAll',{city:c},'ghost sm'):''}
      ${here?btn(tr('partners.invite'),'fpInvite',{city:c},'ghost sm'):''}
      ${btn(tr('partners.map'),'fpPartnerMap',{},'ghost sm')}</div>
    </section>`;
}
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
