/* ---------- where to meet a network (#12, #111, #121) ---------- */
// Static: the cities where a network takes PNIs and the exchanges it sits on. Built once, on first use.
let PLACES=null;
function netPlaces(id){if(!PLACES){PLACES={};for(const n of NETS)PLACES[n.id]={p:n.pops.filter(c=>CITY[c]&&!CITY[c].off),x:[]};
  for(const c of CITIES)if(c.ix&&!c.off)for(const n of NETS)if(n.ix==='ALL'||(Array.isArray(n.ix)&&n.ix.includes(c.id)))PLACES[n.id].x.push(c.id);
  for(const X of XIX)for(const m of X.members)if(PLACES[m])PLACES[m].x.push(X.id);}return PLACES[id];}
// km from each city to your nearest POP, cached until the set of POPs changes.
let NEARK='',NEARM=null;
function popNear(){const ps=Object.keys(S.pops),k=ps.join();if(k!==NEARK||!NEARM){NEARK=k;NEARM={};for(const c of CITIES)NEARM[c.id]=ps.length?Math.min(...ps.map(q=>q===c.id?0:kmBetween(q,c.id))):0;}return NEARM;}
// One entry per city: can you PNI there, which of its exchanges have them. Your POPs first, then nearest.
let SPOTK='',SPOTM={};
function meetSpots(id){const near=popNear();if(SPOTK!==NEARK){SPOTK=NEARK;SPOTM={};}if(SPOTM[id])return SPOTM[id];const P=netPlaces(id),m={};if(!P)return [];
  for(const c of P.p)(m[c]||(m[c]={c,pni:false,ix:[]})).pni=true;
  for(const x of P.x){const c=ixCity(x);if(CITY[c])(m[c]||(m[c]={c,pni:false,ix:[]})).ix.push(x);}
  return SPOTM[id]=Object.values(m).sort((a,b)=>(!!S.pops[b.c]-!!S.pops[a.c])||(near[a.c]-near[b.c])||(a.c<b.c?-1:1));}
function meetLine(n,max){const sp=meetSpots(n.id);if(!sp.length)return '';
  const lab=x=>[x.pni?'PNI':'',...x.ix.map(ixName)].filter(Boolean).join(' · ');
  return `<div class="meta" style="margin-top:4px"><b>${tr('meet_a_network.where_to_meet_them')}</b></div><div class="btns">${sp.slice(0,max).map(x=>btn(`${esc(cityName(x.c))} <small>${esc(lab(x))}</small>`,'meetGo',{city:x.c},S.pops[x.c]?'sm':'ghost sm')).join('')}${sp.length>max?btn(tr('dashboard.n_more',{n:sp.length-max}),'netFocus',{id:n.id},'ghost sm'):''}</div>`;}
// The nearest place to meet a network you have no POP for, for one-line hints.
function nearestSpot(id){const x=meetSpots(id)[0];return x&&!S.pops[x.c]?x:null;}
// Same public routes as the certification meter. Temporary announcements cannot replace transit.
const ntMissing=n=>!n.fed&&(!R.nt[n.id]||R.graceOnly?.[n.id]===1);
const ntLost=()=>NETS.filter(ntMissing).sort((a,b)=>NSH[b.id]-NSH[a.id]);
function t1LegacyCard(){if(txOn())return taTier1();
  const cur=GOALS.find(g=>S.done[g.id]===undefined);if(!((cur&&cur.id==='t1')||S.won||broker()&&S.baronWon)||isTier1())return '';
  const need=t1Need(),miss=need.filter(n=>!S.pni.some(p=>p.net===n.id&&pniOn(p))),club=t1Club(),lost=ntLost(),nb=n=>btn(esc(netName(n)),'netFocus',{id:n.id},'ghost sm');
  let h=`<div class="pcard"><div class="eyebrow">${tr('common.goal')} · ${tr('common.go_transit_free_tier_1')}</div><div class="pt">${tr('meet_a_network.road_to_tier_1')}</div>`;
  h+=pRow({l:tr('meet_a_network.transit_ports_to_cancel'),v:S.transit.length?0:1,max:1,txt:S.transit.length?String(S.transit.length):'✓'});
  h+=pRow({l:tr('meet_a_network.pnis_with_every_tier_1'),v:need.length-miss.length,max:need.length,txt:`${need.length-miss.length} / ${need.length}`});
  if(miss.length){const tp=t1PeerPlan();h+=`<div class="btns">${tp.orders.length?btn(tr('qol.t1_peer_all_btn',{n:tp.orders.length,cost:fmt$(tp.totalCost)}),'t1PeerAll',{},'pink sm',S.cash<tp.totalCost):''}${miss.map(nb).join('')}</div>`+(club.ok?'':`<p class="why">${tr('meet_a_network.tier_1s_only_take_a_pni',{list:club.missing.join(', ')})}</p>`);}
  h+=pRow({l:tr('meet_a_network.reach_without_transit'),v:Math.min(R.reachNT,0.999),max:0.999,txt:`${reachPct(R.reachNT)} / 99.9%`});
  if(S.transit.length)h+=`<div class="btns">${btn(tr('qol.cancel_all_transit_btn',{n:S.transit.length}),'cancelAllTransit',{},R.reachNT>=0.999&&!miss.length?'pink sm':'ghost sm')}</div>`;
  // Their customers come along for free (#85): say how many, so the long tail does not look like homework.
  {const nc=Object.keys(R.cone||{}).filter(id=>!NET[id]?.fed).length;h+=`<p class="why">${nc?trn('meet_a_network.peer_with_the_tier_1_club_n',nc):tr('meet_a_network.peer_with_the_tier_1_club')}</p>`;}
  // The Tier 1s still missing have their buttons above: here come the biggest of the rest, on one line.
  if(lost.length)h+=`<div class="btns">${lost.filter(n=>!miss.includes(n)).slice(0,2).map(nb).join('')}${btn(trn('meet_a_network.all_n_out_of_reach',lost.length),'netFilter',{f:'out'},'pink sm')}</div>`;
  return h+'</div>';}

// The summary, full panel and transit cancellation preview share the daily
// checks. Only their presentation rounds, always down for delivery scores.
const t1Pct=v=>v>=1-1e-12?'100%':(Math.floor(10000*v)/100)+'%';
const t1QualityLabel=q=>tr('cert.service',{all:t1Pct(q.sf),low:t1Pct(q.regional),peak:t1Pct(q.peak),
  region:q.weak?REG[q.weak]+' ':'',busy:q.busy?REG[q.busy]+' ':''});
const t1ScaleLabel=q=>tr('cert.size',{r:q.regions,p:q.pops,g:fmtG(q.g)});
function t1DrillLabel(rate){
  if(rate===null)return S.tx.t1.n1?tr('cert.stale'):tr('cert.first');
  return tr('cert.result',{p:t1Pct(rate),count:S.tx.t1.n1.count});
}
function t1PeerLine(n,withDesk=false){
  if(!n||n.fed)return '';
  const s=n.type==='t1'?t1PeerStatus(n):null,e=S.tx.m[n.id],notice=e?.gw==='ratio'&&e.gu>S.day;
  if(!s&&!notice&&!txSettled(n.id))return '';
  const p=txPair(n),c=txCond(n),over=txOverRatio(n,p,c),dark=txDark(n.id);
  let h=s?'<b>'+tr('cert.network',s)+'</b>':'';
  const settled=!!txSettled(n.id),ratio=txRat(txPolicyRatio(n,p)),limit=txRat(c.maxRatio);
  const side=txBalanced(n)?tr('cert.both'):tr('cert.out');
  if(dark&&notice)h+='<div class="why">'+tr('cert.dark',{date:dateStr(e.gu)})+'</div>';
  else if(!txDisputesOn()||c.maxRatio>=1e5){
    const split=p.mbps>0?tr('cert.out')+' · '+txRat(p.snd)+' : 1 · ':'';
    h+='<div>'+split+tr('cert.exempt')+(p.measured?'':' · '+tr('cert.projection'))+'</div>';
  }else if(p.measured&&p.mbps<TX_SAMPLE){
    h+='<div>'+(p.mbps>0?side+' · '+ratio+' : 1 · ':'')+tr('cert.low')+'</div>';
  }else{
    const label=p.measured?over?tr('cert.over'):tr('cert.ok'):tr('cert.projection');
    h+='<div>'+tr('cert.capped',{side,ratio,limit})+(settled?'':' · <b>'+label+'</b>')+'</div>';
  }
  if(notice&&!dark)h+='<div class="why">'+tr('cert.warning',{date:dateStr(e.ga)})+'</div>';
  if(settled)h+='<div>'+txSettleL(n.id)+'</div>';
  else if(over||notice)h+='<div>'+((dark?e.rx:p.in>p.out)?tr('cert.download'):tr('cert.upload'))+'</div>';
  if((notice||settled)&&!(withDesk&&txOn()))h+=txSettleB(n);
  return '<div class="meta t1-peer">'+h+'</div>';
}
function t1CardRows(){
  const need=t1Need(),met=need.filter(t1PniOk).length,q=t1Service(),rate=t1Resilience(true),t=S.tx.t1;
  const row=(ok,label,detail)=>'<div class="t1-check'+(ok?' passed':'')+'"><b>'+(ok?'✓':'○')+' '+label+'</b><div>'+detail+'</div></div>';
  let h=row(met===need.length,tr('cert.global'),tr('cert.peers',{ok:met,n:need.length}));
  const share=txOn()?tr('cert.share',{p:t1Pc(txTShare())}):tr('cert.zero',{n:S.transit.length});
  h+=row(t1Independent(),tr('cert.routing'),tr('cert.reach',{p:t1Pct(t1Reach())})+' · '+share);
  h+=row(q.quality,tr('cert.quality'),t1QualityLabel(q));
  h+=row(q.scale,tr('cert.scale'),t1ScaleLabel(q));
  h+=row(rate>=T1_N1&&t1Held(),tr('cert.resilient'),t1DrillLabel(rate)+'<br>'+tr('cert.held',t));
  return '<div class="t1-checks">'+h+'</div>';
}
function t1Card(){
  if(!t1Global())return t1LegacyCard();
  const cur=GOALS.find(g=>S.done[g.id]===undefined),t=S.tx.t1;
  if(!(cur?.id==='t1'||S.won||t.r||t.n1||t.invited))return '';
  let h='<div class="pcard"><div class="eyebrow">'+tr('common.goal')+'</div><div class="pt">'+tr('meet_a_network.road_to_tier_1')+'</div>';
  h+=t1CardRows()+'<div class="btns">'+btn(tr('cert.details'),'t1Open',{},'pink sm');
  const miss=t1Need().filter(n=>!t1PniOk(n));
  if(miss.length){
    const tp=t1PeerPlan();
    if(tp.orders.length)h+=btn(tr('qol.t1_peer_all_btn',{n:tp.orders.length,cost:fmt$(tp.totalCost)}),'t1PeerAll',{},'sm',S.cash<tp.totalCost);
    h+=miss.map(n=>btn(esc(netName(n)),'netFocus',{id:n.id},'ghost sm')).join('');
  }
  if(S.transit.length)h+=btn(tr('qol.cancel_all_transit_btn',{n:S.transit.length}),'cancelAllTransit',{},'ghost sm');
  const lost=ntLost();
  if(lost.length)h+=btn(trn('meet_a_network.all_n_out_of_reach',lost.length),'netFilter',{f:'out'},'ghost sm');
  const club=t1Club();
  if(miss.length&&!club.ok)h+='</div><p class="why">'+tr('meet_a_network.tier_1s_only_take_a_pni',{list:club.missing.join(', ')})+'</p>';
  else h+='</div>';
  return h+'</div>';
}
function t1Panel(){
  const job=T1_JOB?.owner===S?T1_JOB:null,rate=t1Resilience(true),n=S.tx.t1.n1;
  const ready=R.served>0&&S.links.length>0;
  let h='<div class="t1-heading"><h2>'+tr('cert.title')+'</h2>'+
    '<button class="x" data-act="closeModal" aria-label="'+tr('common.close')+'">×</button></div><div id="t1Cert">';
  if(S.won)h+='<div class="eyebrow">🏆 '+tr('cert.record')+'</div>';
  h+='<p class="meta">'+tr('cert.summary')+'</p>'+t1CardRows();
  if(rate!==null&&rate<T1_N1){
    const c=n.unit.startsWith('port:')?n.unit.slice(5):'';
    const line=S.links.find(l=>l.trench===n.unit||srlgsOf(l).includes(n.unit)||l.cable&&'cab:'+l.cable===n.unit);
    const unit=c&&isCity(c)?tr('cert.shore',{city:esc(cityName(c))}):line?esc(cityName(line.a))+' ↔ '+esc(cityName(line.b)):esc(n.unit);
    h+='<p class="why">'+tr('cert.worst',{unit,n:n.n})+'</p>';
    if(line||isCity(c))h+=btn(unit,'t1Open',line?{link:line.id}:{city:c},'ghost sm');
  }
  h+='<div class="btns">'+btn(tr('cert.drill'),'t1Test',{},'pink',!!job||!ready)+'</div>';
  h+='<p class="meta" role="status" id="t1Progress">'+(job?tr('cert.progress',{n:job.done,total:job.total}):!ready?tr('cert.ready'):tr('cert.test_after'))+'</p>';
  h+='<h3>'+tr('cert.global')+'</h3><div class="t1-carriers">';
  const peers=t1Need().sort((a,b)=>Number(t1PniOk(a))-Number(t1PniOk(b)));
  for(const peer of peers){
    h+='<div class="t1-carrier">'+btn(esc(netName(peer)),'t1Open',{net:peer.id},'ghost sm')+t1PeerLine(peer)+'</div>';
  }
  return h+'</div></div>';
}
