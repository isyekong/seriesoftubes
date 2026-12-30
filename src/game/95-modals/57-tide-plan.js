// Plain estimates on tomorrow's traffic, never a commit or a speculative compute().
function opsPriorityControls(l){
  const a=S.hub.tide,b=a.busy||{from:0,to:0};
  const hours=Array.from({length:24},(_,h)=>[h,opsTideHH(h)]);
  const scope=a.scope?
    hubKv(tr('ops.map.applies_to'),esc(omCorridor(a.scope))):hubKv(tr('ops.map.applies_to'),tr('ops.map.network'));
  return `<div class="hub-actions">
    ${opsSelect(tr('ops.map.when_projects_compete'),'tidePriority',{},[
      ['equal',tr('ops.map.equal_share')],['realtime',tr('ops.map.games_live_finance')],
      ['business',tr('ops.map.business_firm')],['media',tr('ops.map.video_cache')],['compute',tr('ops.map.compute_batch')]
    ],a.priority)}</div>${scope}
    <div class="hub-actions">
    ${l?opsBtn(tr('ops.map.this_corridor'),'tideScopeRule',{v:l.id},a.scope===edgeKey(l)?'sun sm':'ghost sm'):''}
    ${opsBtn(tr('ops.map.network_wide'),'tideScopeRule',{v:''},a.scope?'ghost sm':'sun sm')}</div>
    <div class="hub-actions">
    ${opsSelect(tr('ops.map.from_utc'),'tideWindow',{key:'from'},hours,b.from)}
    ${opsSelect(tr('ops.map.until_utc'),'tideWindow',{key:'to'},hours,b.to)}</div>
    <small class="hub-meta">${b.from===b.to?tr('ops.map.all_day'):b.from>b.to?tr('ops.map.ends_next_day'):''}</small>`;
}
function opsBusyWindow(l,a,capOverride,threshold=.85){
  const cor=!a?opsCorridorTide(l,opsTideForecast(S.day+1)):null;
  const curve=a||(cor&&cor.count>1?cor.curve:opsTidePlot(S.day+1).span(l));
  const cap=capOverride||(cor&&cor.count>1?cor.cap:capOf(l));
  const peak=Math.max(...curve),at=curve.indexOf(peak),high=h=>curve[(h+24)%24]>threshold*cap;
  let from=at,hours=1;
  while(hours<24&&high(from-1)){hours++;from=(from+23)%24;}
  while(hours<24&&high(from+hours))hours++;
  return {from,hours,peak};
}
function opsNextTier(l){
  if(linkDown(l))return null;
  if(l.kind==='df'){
    const choices=Object.keys(OPT).filter(k=>optOk(k)&&!chWhy(l,k)).map(k=>({
      k,price:chCost(l,k),g:optMode(k,l,optRw()?sysFor(l,k):undefined)?.g||0
    })).filter(x=>x.g>0);
    const best=choices.sort((a,b)=>a.price-b.price||b.g-a.g)[0];
    return best?{name:OPT[best.k].n,mo:best.price,delta:0,g:best.g}:null;
  }
  if(l.kind!=='wave'||modeOn('autarky')||l.fwv)return null;
  const i=LT.findIndex((t,i)=>i>l.tier&&waveShown(i)&&waveOk(l.a,l.b,i)&&!subWaveWhy(i,l.km,l.sub)&&!soldOut(l.a,l.b,i,l.cable,l.cnProv));
  return i>0?{...waveQuote(l,i),name:LT[i].n,g:LT[i].g-LT[l.tier].g}:null;
}
function opsTideChoices(l,inline=false){
  const k=edgeKey(l),route=hubUnlocked('market')&&omRoutes().get(k),tomorrow=S.day+1;
  const corNow=opsCorridorTide(l,opsTideForecast(tomorrow)),corShift=opsCorridorTide(l,opsTideForecast(tomorrow,'night'));
  const multi=corNow.count>1;
  const a=multi?corNow.curve:opsTidePlot(tomorrow).span(l),shift=multi?corShift.curve:opsTidePlot(tomorrow,'night').span(l);
  const cap=multi?corNow.cap:capOf(l),u=opsBusyWindow(l,a,cap),q=opsNextTier(l),cost=n=>hubMo(n);
  const lease=route&&omPreview(route,{...omView(),side:'buy',prod:'burst',mark:100,g:100});
  const leased=lease&&!lease.reason&&(multi?route.wave&&edgeKey(route.wave)===k:route.wave?.id===l.id);
  const row=(name,curve,c,fee,time,action,extra='')=>{
    const hours=curve.filter(n=>n>c*.85).length,peak=Math.max(...curve)/Math.max(c,1);
    const risk=peak>=.995?tr('ops.map.high_risk'):hours?tr('ops.map.watch_load'):tr('ops.map.headroom');
    return `<article><strong>${name}</strong>
      <small>${fee} · ${time}</small>
      <div>${c>0?pct(peak)+' · '+hours+' h · '+risk:'—'}</div>
      ${extra?`<small>${extra}</small>`:''}
      <div class="hub-actions">${action}</div></article>`;
  };
  const now=tr('ops.map.now'),free=cost(0),no=tr('ops.map.unavailable');
  const shiftBtn=opsBtn(tr('ops.map.shift_all_to_night'),'tideBand',{v:'night'},'sm',S.hub.tide.band==='night')+opsDelegateBox(k,'shift');
  const protect=opsBtn(tr('ops.map.protect_live_traffic'),'tideProtect',{v:l.id})+opsDelegateBox(k,'priority');
  const inspect=btn(tr('ops.map.see_upgrades'),'hubPanel',{id:l.id,part:'build'},'sm');
  const rent=btn(tr('ops.map.review_lease'),'hubPanel',{id:l.id,part:'buy'},'sm',!leased);
  const z=opsTideZone(l.a),locH=opsTideHH((u.from+z+24)%24),tzLbl=`UTC${z>=0?'+'+z:z}`;
  return `<section class="hub-card tide-options"><h3>${tr('ops.map.tomorrow_s_plan')} · ${opsTideHH(u.from)} UTC (${locH} ${tzLbl})${multi?` <small class="meta">(${tr('ux.tide_cor_short',{n:corNow.count,cap:fmtG(cap)})})</small>`:''}</h3>
    ${inline?'':tideCompact(l,a,cap)}
    <p class="hub-meta">${tr('ops.map.peak_load_hours_above_85_delivery_ri')}</p>
    <div class="tide-alternatives">
    ${row(tr('ops.map.shift_batch_jobs'),shift,cap,free,now,shiftBtn)}
    ${row(tr('ops.map.short_lease'),a,leased?cap+lease.g:0,leased?cost(lease.g*lease.rate):no,leased?lease.term+tr('ops.map.days'):'—',rent,
      leased?'+'+fmtG(lease.g):lease?.reason?omFail()[lease.reason]:tr('ops.map.requires_an_available_wave'))}
    ${row(tr('ops.map.timed_qos'),a,cap,free,now,protect,tr('ops.map.peak_priority_with_no_new_capacity'))}
    ${row(tr('ops.map.upgrade'),a,q?cap+q.g*spanFactor(l):0,q?cost(q.delta):no,q?now:'—',inspect,q?q.name+' · '+tr('desk.now')+' '+fmt$(q.mo):'')}
    </div></section>`;
}
