/* Read-only construction plans. No spending, clock changes, or writes to the current quote.
   Offer a first leg only. The second is repriced after the first has actually been built. */
function planSite(c){
  if(S.pops[c]||osOn(c))return {up:0,mo:0};
  return {up:newPopCost(c),mo:popMo(c)+(popStdQuote()?.mo||0)};
}
function planLegs(a,b,tier,first,exact=false){
  if(noTalk(a,b)||osOnly(a)||osOnly(b)||first&&!S.pops[a]||(!S.pops[b]&&!cityOn(b))||
     !cnGateOk(a,b)||(cnCity(a)||cnCity(b))&&!cnOk())return [];
  const sea=isSub(a,b),ways=cablesOk(a,b).map(c=>c.cid);
  if(!sea)ways.unshift('land');
  if(!ways.length)return [];
  const site=planSite(b),opts=exact?UI:{cnWaveProv:UI.cnWaveProv,cnL2Only:cnCity(a)!==cnCity(b)&&!isCnIgw(cnEnd(a,b))};
  const mult=pairLinks(a,b).some(l=>l.kind!=='vxc')?DIVERSE:1;
  const legs=[];
  for(const via of ways){
    const r=waveRoute(a,b,mult,{...opts,via});
    if(!r)continue;
    const price=Math.round(waveMo(r.km,r.sub,tier)*r.wm);
    const blocked=subWaveWhy(tier,r.km,r.sub)||soldOut(a,b,tier,r.cab,r.cnProv)||!waveOk(a,b,tier);
    legs.push({a,b,via,ms:linkLat({a,b,kind:'wave',cable:r.cab,sub:r.sub,km:r.km}),up:price+site.up,mo:price+site.mo,blocked:!!blocked,l2:r.l2Only,premium:r.premium});
  }
  return legs.sort((x,y)=>x.blocked-y.blocked||x.mo-y.mo||x.ms-y.ms);
}
function planPorts(c,n){return !S.pops[c]?RG[0].ports>=n:portsUsed(c)+n<=portsMax(c)+1e-9;}
function planRoutes(a,b,tier=0,relay=true){
  if(!LT[tier]||!waveShown(tier)||modeOn('autarky'))return [];
  const ready=planPorts(a,1)&&planPorts(b,1),out=[];
  function add(x,y){
    const up=x.up+(y?.up||0),mo=x.mo+(y?.mo||0),ms=x.ms+(y?.ms||0);
    const blocked=x.blocked||!!y&&(y.blocked||!planPorts(x.b,2))||!ready;
    out.push({a,b,tier,mid:y?x.b:'',x,y,up,mo,ms,days:0,live:!blocked&&up<=S.cash,blocked,l2:x.l2||!!y?.l2});
  }
  if(!relay){
    const x=planLegs(a,b,tier,true,true)[0];if(x)add(x);
    return out;
  }
  for(const {id:c} of CITIES){
    if(c===a||c===b||!S.pops[c]&&!cityOn(c)||isSub(c,b)&&!cablesOk(c,b).length)continue;
    const x=planLegs(a,c,tier,true)[0];if(!x)continue;
    const y=planLegs(c,b,tier,false)[0];if(y)add(x,y);
  }
  out.sort((x,y)=>y.live-x.live||x.blocked-y.blocked||x.l2-y.l2||x.mo-y.mo||x.ms-y.ms);
  // A domestic border station may currently offer L2 only, until its
  // domestic leg reaches an IGW. Reserve one option for that physical exit
  // when it passes both leg checks. Retain the best foreign alternatives.
  if(cnCity(a)!==cnCity(b)&&!cnGateOk(a,b)){
    const border=out.filter(q=>cnCity(q.mid)).sort((x,y)=>y.live-x.live||x.blocked-y.blocked||
      Number(!!S.pops[y.mid])-Number(!!S.pops[x.mid])||x.ms-y.ms)[0];
    if(border&&(border.live||!out[2]?.live)&&out.indexOf(border)>2)out.splice(2,0,border);
  }
  return out.slice(0,3);
}
function planOwn(a,b){
  if(!cnGateOk(a,b)||!S.pops[b]&&!cityOn(b)||(cnCity(a)||cnCity(b))&&!cnOk())return null;
  const site=planSite(b);
  if(isSub(a,b)){
    if(ownCabWhy(a,b))return null;
    const design='standard',up=seaUps(seaQuote(a,b,design).km),q=sysQuote({lands:[a,b],routes:[[a,b,SUB_PAIRS_MAX]],design,up});
    if(q.why)return null;
    return {up:q.cost+site.up,mo:q.mo+site.mo,ms:seaQuote(a,b,design,up).ms,days:q.days,kind:'cable'};
  }
  const km=landKm(a,b),sys=tplSys();
  if(!dfAllowed(a,b)||glassLvl()<3||!sysSpanOk(sys,km)||glassNoWhy(km,false,true))return null;
  return {up:digCost(km)+sysCost(sys)+ampCount(km)*ampUp(true)*sysHx(sys)+site.up,
    mo:Math.round(km*.15)+ampCount(km)*(optRw()?HUT_MO:AMP_MO)*sysHx(sys)+site.mo,
    ms:linkLat({kind:'df',a,b,km,own:true,sub:false}),days:dfBuildDays(km,false),kind:'build'};
}
function planAll(a,b,tier){
  const own=planOwn(a,b),wave=planRoutes(a,b,tier,false)[0],relay=planRoutes(a,b,tier);
  return {own,wave,relay};
}
function planPrice(q){
  return `<span>${tr('common.due_now')} <b>$${Math.round(q.up).toLocaleString()}</b></span>
    <span>${tr('common.monthly')} <b>$${Math.round(q.mo).toLocaleString()}</b></span>
    <span>${q.days?tr('own_cable.n_days',{n:q.days}):tr('common.today')} · ${q.ms.toFixed(1)} ms${q.l2?' · L2':''}</span>`;
}
function planCard(a,b,tier,q,kind){
  const mid=q?.mid,name=mid?cityName(mid):kind==='wave'?tr('link_modal.lease_a_wave'):kind==='relay'?tr('common.no_path'):tr('plan.own');
  if(!q)return `<section><strong>${name}</strong><span>${tr('plan.unavailable')}</span></section>`;
  const live=q.kind?q.up<=S.cash:q.live;
  const via=x=>x.via==='land'?tr('common.terrestrial'):esc(CAB[x.via]?.name||x.via);
  return `<section class="${live?'can':''}"><strong>${name}</strong><span>${live?'✓ '+tr('plan.live'):'△ '+tr('plan.topology')}</span>
    ${q.x?`<span>${LT[tier].n} · ${via(q.x)}${q.y?' → '+via(q.y):''}</span>`:''}
    ${planPrice(q)}
    ${btn(mid?tr('plan.leg',{city:cityName(mid)}):tr('common.open'),'planPick',{a,b,tier,mid:mid||'',kind,up:q.up,mo:q.mo},'sm '+(live?'pink':'ghost'),!live)}</section>`;
}
function planCompare(a,b,tier=0){
  const {own,wave,relay}=planAll(a,b,tier);
  UI.pending={a,b};
  openModal(`<div class="plan-heading"><h2>${cityName(a)} → ${cityName(b)}</h2>${btn('×','closeModal',{},'ghost',false,tr('common.close'))}</div>
    <div class="seg">${LT.map((t,i)=>waveShown(i)?btn(t.n,'planCompare',{a,b,tier:i},i===tier?'pink':'ghost'):'').join('')}</div>
    <h3>${tr('plan.compare')}</h3><div class="route-plans">${planCard(a,b,tier,wave,'wave')}${planCard(a,b,tier,own,'own')}${relay.length?planCard(a,b,tier,relay[0],'relay'):planCard(a,b,tier,null,'relay')}</div>
    ${relay.length>1?`<div class="route-plans">${relay.slice(1).map(q=>planCard(a,b,tier,q,'relay')).join('')}</div>`:''}
    ${relay.length?'':`<p class="why">${tr('plan.none')}</p>`}<p class="note">${tr('plan.scope')}</p>
    <div class="btns">${btn(tr('common.back'),'linkTo',{a,b},'ghost')}${btn(tr('common.back_to_the_map'),'closeModal',{},'ghost')}</div>`,'plan-modal');
}
function planAllowed(a,b,tier){return S&&!pzOn()&&isCity(a)&&isCity(b)&&a!==b&&!!LT[tier]&&waveShown(tier)&&S.pops[a]&&!noTalk(a,b);}
function planPeek(a,b,prepared){
  if(!planAllowed(a,b,0))return '';
  const relay=prepared||planRoutes(a,b);
  return relay.length?`<div class="route-plans">${relay.map(q=>planCard(a,b,0,q,'relay')).join('')}</div><p class="note">${tr('plan.scope')}</p>`:`<p class="why">${tr('plan.none')}</p>`;
}
function planResume(){
  const p=UI.workRoute;
  return p&&p.game===S&&planAllowed(p.a,p.b,p.tier)?p:null;
}
function planAdvance(a,b,tier){
  const p=planResume();
  if(!p||p.a!==a)return;
  if(p.b===b){UI.workRoute=null;return;}
  if(p.mid!==b)return;
  const end=p.b;
  UI.workRoute={a:b,b:end,game:S,tier};
  toast(tr('plan.leg',{city:cityName(end)}),'goal',[{l:tr('common.open'),act:'planCompare',args:{a:b,b:end,tier}}]);
}
Object.assign(ACT,{
 planCompare:({a,b,tier=0})=>{if(planAllowed(a,b,tier))planCompare(a,b,+tier);},
 planPick:({a,b,tier,mid,kind,up,mo})=>{
   if(!planAllowed(a,b,tier))return;
   const q=kind==='own'?planOwn(a,b):planRoutes(a,b,tier,kind==='relay').find(x=>x.mid===mid);
   if(!q||q.up!==up||q.mo!==mo||q.up>S.cash||!q.kind&&!q.live){toast(tr('desk.changed'),'bad');planCompare(a,b,+tier);return;}
   UI.workRoute={game:S,a,b,tier,mid};UI.route='diverse';UI.cnPrem=!!q.x?.premium;UI.pending={a,b:mid||b};UI.cnL2Only=!!q.x?.l2;
   if(kind==='own'){UI.lmode='df';UI.dfSrc=q.kind;UI.dfSys=tplSys();UI.seaDesign='standard';UI.dfStr=UI.dfHc=false;}
   else{UI.lmode='wave';UI.via=q.x.via;}
   openLinkModal(a,mid||b);
 },
 planDismiss:()=>{UI.workRoute=null;renderAll();}
});
// The game can advance in another window. Discard a stale visible offer, including
// changes of landing, route premium or POP equipment, before entering a purchase.
function planFingerprint(a,b){
  const ts=landTrenches(a,b),jn=routeJoin(a,b),sib=pairLinks(a,b).some(l=>l.kind!=='vxc');
  const wr=waveRoute(a,b,sib&&!(jn&&jn.k===ts[0]?.k)?DIVERSE:1);
  const df=UI.lmode==='df',sub=isSub(a,b),km=sub?subDfCable(a,b)?.km:landKm(a,b);
  const own=df&&UI.dfSrc==='build',sys=DF_SYS[UI.dfSys]?UI.dfSys:tplSys();
  const fiber=df&&km?[km,sys,sysCost(sys),ampUp(own),dfLeaseAB(a,b,km),digCost(km),dfBuildDays(km,!!UI.dfStr)]:null;
  const sea=df&&UI.dfSrc==='cable'&&seaCab(a,b)?seaQuote(a,b,ownDesign(),seaUps(seaQuote(a,b,ownDesign()).km)):null;
  return JSON.stringify([a,b,planSite(b),UI.lmode,UI.dfSrc,UI.dfStr,UI.dfHc,UI.route,wr?.via,wr?.wm,wr?.km,fiber,sea?.cost,sea?.days,sea?.km]);
}
function ownDesign(){return own(SEA_DESIGNS,UI.seaDesign)?UI.seaDesign:'standard';}
// Keep the public pending pair {a,b} stable for the map, the finder and the
// command interface. Only the open offer owns this transient quote.
const PLAN_QUOTES=new WeakMap();
function planFresh(p){
  if(!PLAN_QUOTES.has(p)||PLAN_QUOTES.get(p)===planFingerprint(p.a,p.b))return true;
  toast(tr('desk.changed'),'bad');openLinkModal(p.a,p.b);return false;
}
