/* The forecast is deliberately read-only. Same topology, customers and routes,
   different demand hour / date. The simulation only changes on a policy click. */
const TIDE_INSPECT=new WeakMap();
function opsTideInspector(){
  let v=TIDE_INSPECT.get(S);if(!v){v={hour:13,when:'today',scope:'',shade:true};TIDE_INSPECT.set(S,v);}
  return v;
}
function opsTideDate(v){
  if(v.when==='next')return S.day+1;
  if(v.when==='weekend')return S.day+((5-S.day%7+7)%7||7);
  if(v.when==='event')return opsChinaCalendar().find(e=>e.from>S.day)?.from||S.day;
  return S.day;
}
const opsTideHH=h=>String(Math.floor(h)).padStart(2,'0')+':'+String(Math.round(60*(h%1))).padStart(2,'0');
const opsTideMean=a=>a.reduce((x,y)=>x+y,0)/24;
function opsTidePlot(day,band=S.hub.tide.band){
  // The same hourly vectors drive the invoice and the chart. In particular,
  // an hour already measured on a cut span must not be extrapolated from R.load.
  const data=day===S.day&&band===S.hub.tide.band?R.tide:opsTideForecast(day,band);
  const {series,total}=data;
  return {day,data,total,cities:series.cityDem,
    cor:k=>opsCorridorTide(k,data).curve,
    span:l=>series.load[l.id]||opsTideHours(),port:p=>series.useT[p.id]||opsTideHours()};
}
function opsTideLabels(){
  return {home:tr('ops.extra.homes_2'),video:tr('ops.extra.video'),short_video:tr('ops.map.short_video'),infer:tr('ops.map.live_inference'),game:tr('sales.cat_game'),office:tr('ops.extra.offices'),
    finance:tr('ops.extra.finance'),live:tr('ops.extra.live_2'),ai:tr('ops.extra.ai_training'),backup:tr('ops.extra.backup'),
    cache:tr('ops.extra.cache_fill'),update:tr('ops.extra.updates'),fixed:tr('ops.extra.reserved'),night:tr('ops.extra.night')};
}
function opsTideChart(a,h,cap){
  const m=Math.max(1,cap,...a);
  return `<div class="tide-chart" role="img" aria-label="${esc(tr('ops.extra.24_hour_traffic_forecast'))}">
    ${Array.from(a,(x,i)=>`<i class="${h===i?'picked':''}${cap&&x>=cap*.9?' tight':''}" style="height:${Math.max(2,100*x/m)}%" title="${opsTideHH(i)} UTC · ${fmtG(x)}"></i>`).join('')}
    ${cap?`<b style="bottom:${100*cap/m}%"></b>`:''}</div>
    <div class="tide-axis" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>`;
}
function opsTideSeek(h){
  return `<input type="range" min="0" max="23" step="1" value="${h}" aria-label="${tr('ops.extra.inspect_hour_utc')}" class="tide-seek">`;
}
function opsTidePanel(){
  if(!R?.tide)return '';
  const v=opsTideInspector(),day=opsTideDate(v),h=v.hour,plan=opsTidePlot(day),band=S.hub.tide.band;
  const cities=Object.keys(plan.cities).sort((a,b)=>Math.max(...plan.cities[b])-Math.max(...plan.cities[a]));
  const links=S.links.slice().sort((a,b)=>(R.load[b.id]||0)-(R.load[a.id]||0));
  const ports=S.transit.slice().sort((a,b)=>R.p95[b.id]-R.p95[a.id]);
  const corMap=new Map();
  for(const [k,ls] of opsTideGroups(plan.data)){
    if(ls.length<2)continue;
    const c=opsCorridorTide(k,plan.data);
    if(c.count>1)corMap.set(k,c);
  }
  const corList=[...corMap.values()].sort((a,b)=>b.peak-a.peak);
  const opts=[['',tr('ops.extra.network_demand')],...cities.map(c=>['c/'+c,cityName(c)]),
    ...ports.map((p,i)=>['p/'+p.id,'#'+(i+1)+' '+cityName(p.city)+' · '+netName(p.net)+' · '+fmtG(lagCap(PORT[p.tier].g,p.n))]),
    ...corList.map(c=>['k/'+c.k,omCorridor(c.k)+' · '+tr('ux.tide_cor_short',{n:c.count,cap:fmtG(c.cap)})]),
    ...links.map(l=>['l/'+l.id,cityName(l.a)+' ↔ '+cityName(l.b)+' · '+fmtG(capOf(l))])];
  const port=ports.find(p=>v.scope==='p/'+p.id);
  const corKey=v.scope.startsWith('k/')&&corMap.has(v.scope.slice(2))?v.scope.slice(2):'';
  const corObj=corKey?corMap.get(corKey):null;
  const link=corObj?corObj.links[0]:links.find(l=>v.scope==='l/'+l.id),city=cities.find(c=>v.scope==='c/'+c);
  const series=p=>port?p.port(port):corKey?p.cor(corKey):link?p.span(link):city?p.cities[city]:p.total;
  const a=series(plan),pk=Math.max(...a),low=Math.min(...a),cap=port?lagCap(PORT[port.tier].g,port.n):corObj?corObj.cap:link?capOf(link):0;
  const place=city||port?.city||link?.a||S.home;
  const ev=Object.keys(S.pops).some(c=>CITY[c].cn)&&opsChinaCalendar().find(e=>e.from>S.day);
  const times=[['today',tr('ops.map.today')],['next',tr('ops.map.tomorrow')],['weekend',tr('ops.map.weekend')]];
  if(ev)times.push(['event',ev.name]);
  const pair=port?plan.data.series.useTDir?.[port.id]:corObj?corObj.hours:link?plan.data.series.loadDir?.[link.id]:null;
  const ends=corKey?corKey.split('|'):null;
  v.read={a,zone:opsTideZone(place),city:place,pair,cap,span:ends?{a:ends[0],b:ends[1]}:link};
  const chart=`<section class="hub-card"><div class="hub-actions">
    ${opsSelect(tr('ops.extra.scope'),'tideScope',{},opts,v.scope)}
    ${opsSelect(tr('ops.extra.horizon'),'tideDate',{},times,v.when)}
    </div><div class="hub-row"><strong>${dateStr(day)} · ${opsTideWeekend(day)?tr('ops.map.weekend'):tr('ops.extra.weekday')}</strong>
    <span>${tr('ops.extra.time')} <output id="tideRead">${opsTideRead(v)}</output></span></div>
    <div class="hub-meta">${esc(hubForecastNote()||'')}</div><div id="tideHours">${opsTideChart(a,h,cap)}${opsTideSeek(h)}</div>
    ${pair?`<div id="tideDirections">${opsTideDirections(v)}</div>`:''}
    <div class="hub-stats">${hubStat(tr('common.peak')+' · '+opsTideHH(a.indexOf(pk)),fmtG(pk))}${hubStat(tr('ops.extra.mean'),fmtG(opsTideMean(a)))}${hubStat(tr('ops.extra.low')+' · '+opsTideHH(a.indexOf(low)),fmtG(low))}</div>
    ${cap&&pk>=cap*.85?`<p class="why">${tr('ops.extra.forecast_load')} ${pct(pk/cap)} · ${tr('ops.extra.check_the_shift_options_or_rent_more_capa')}</p>`:''}
    <div class="hub-actions">${opsBtn(tr('ops.extra.explore_the_map'),'tideMap',{},'pink sm')}
    ${opsBtn((v.shade?'✓ ':'')+tr('ops.extra.day_night'),'tideShade',{},'ghost sm')}
    ${link||city||port?opsBtn(tr('ops.extra.all_traffic'),'tideScope',{v:''},'ghost sm'):''}</div>
    <p class="hub-meta">${tr('ops.map.past_hours_keep_their_readings_futur')}</p></section>`;
  const alternate=band==='day'?'night':'day',other=Math.max(...series(opsTidePlot(day,alternate)));
  const schedule=`<section class="hub-card"><h3>${tr('ops.extra.flexible_jobs')}</h3>
    <p class="hub-meta">${tr('ops.extra.move_compute_backups_cache_fills_and_upda')}</p>
    <div class="hub-actions">${['day','night','auto'].map((b,i)=>opsBtn([tr('ops.extra.day'),tr('ops.extra.night_2'),tr('common.auto')][i],'tideBand',{v:b},b===band?'sun sm':'ghost sm')).join('')}</div>
    ${opsPriorityControls(link)}
    ${hubKv(alternate==='day'?tr('ops.extra.day_schedule_peak'):tr('ops.extra.night_schedule_peak'),fmtG(other))}
    ${hubKv(tr('ops.extra.potential_peak_reduction'),fmtG(Math.max(0,pk-other)))}
    <p class="hub-meta">${tr('ops.extra.projects_can_share_hourly_capacity_on_mat')}</p></section>`;
  const bill=`<section class="hub-card"><h3>${tr('ops.extra.transit_billing')}</h3>
    ${hubKv(tr('ops.extra.monthly_estimate'),fmt$(R.cost.transit||0))}
    <p class="hub-meta">${tr('ops.extra.eight_three_hour_means_per_port_per_day_t')}</p>
    ${port?hubKv(tr('ops.extra.port_p95'),fmtG(R.p95[port.id]||0))+hubKv(tr('ops.extra.port_cost'),fmt$(transitMo(port,R.p95[port.id]||0))):
      ports.slice(0,3).map(p=>hubKv(opsBtn(esc(cityName(p.city))+' · '+esc(netName(p.net)),'tideScope',{v:'p/'+p.id},'ghost sm'),fmtG(R.p95[p.id]||0))).join('')}
    ${hubGo('market')}</section>`;
  const labels=opsTideLabels(),weights={};
  for(const [c,m] of Object.entries(R.tide.mix))if(!city||c===city)for(const [k,g] of Object.entries(m))weights[k]=(weights[k]||0)+g;
  for(const x of R.hubFlows||[])if(!city||x.city===city)weights[x.kind]=(weights[x.kind]||0)+x.peak;
  const classes=link||port?'':`<section class="hub-card"><h3>${tr('ops.extra.service_mix')}</h3>
    <p class="hub-meta">${tr('ops.extra.peak_hours_in_local_time_peaks_occur_at_d')}</p>
    ${Object.keys(labels).filter(k=>weights[k]>0).map(k=>{
      const c=city||S.home,u=opsTideCurve(c,k,day),f=u.indexOf(Math.max(...u));
      return hubKv(labels[k],k==='fixed'?tr('ops.map.all_day'):opsTideHH((f+opsTideZone(c)+24)%24));
    }).join('')||tr('ops.extra.waiting_for_traffic')}</section>`;

  return chart+(link?opsTideChoices(link):'')+`<div class="hub-grid">${schedule}${bill}</div>${classes}`;
}
function opsTideDirections(v){
  const {span,pair,cap}=v.read;
  return duplexMeters(span,cap,[0,0],pair,v.hour);
}
function opsTideRead(v){
  const {a,zone,city}=v.read;
  return opsTideHH(v.hour)+' UTC'+(city?' / '+opsTideHH((v.hour+zone+24)%24)+tr('ops.extra.local'):'')+' · '+fmtG(a[v.hour]);
}
function opsTideAct(action,d){
  if((action==='tideBand'||action==='tidePriority')&&chFrozen())return false;
  const v=opsTideInspector();
  if(action==='tideView'){
    UI.tideLinkView=d.v==='link'?'link':'corridor';
    sfx('click');renderPanel();
    return 'handled';
  }
  if(action==='tideScopeRule'||action==='tideWindow'||action==='tideProtect'){
    if(chFrozen())return false;
    const tide=S.hub.tide;
    if(action==='tideWindow'){
      if(!['from','to'].includes(d.key)||!Number.isInteger(+d.v)||+d.v<0||+d.v>=24)return false;
      tide.busy={from:0,to:0,...tide.busy,[d.key]:+d.v};
      toast(tr('ux.tide_policy_saved',{what:`${opsTideHH(tide.busy.from)}–${opsTideHH(tide.busy.to)} UTC`}),'good');
      return true;
    }
    const l=d.v&&S.links.find(x=>x.id===d.v);
    if(!l&&(d.v!==''||action==='tideProtect'))return false;
    tide.scope=l?edgeKey(l):'';
    if(action==='tideProtect'){
      const u=opsBusyWindow(l);
      tide.priority='realtime';tide.busy={from:u.from,to:(u.from+u.hours)%24};
      toast(tr('ux.tide_policy_saved',{what:omCorridor(tide.scope)+' · '+tr('ops.map.protect_live_traffic')}),'good');
    }else{
      toast(tr('ux.tide_policy_saved',{what:l?omCorridor(tide.scope):tr('ops.map.network_wide')}),'good');
    }
    return true;
  }
  if(action==='tidePriority'&&typeof d.v==='string'&&own(TIDE_SERVICE,d.v)){
    S.hub.tide.priority=d.v;
    toast(tr('ux.tide_policy_saved',{what:tr('ops.map.timed_qos')}),'good');
    return true;
  }
  if(action==='tideBand'&&['day','night','auto'].includes(d.v)){
    S.hub.tide.band=d.v;
    const bandLbl={day:tr('ops.extra.day'),night:tr('ops.extra.night_2'),auto:tr('common.auto')}[d.v];
    toast(tr('ux.tide_policy_saved',{what:bandLbl}),'good');
    return true;
  }
  if(action==='tideScope'&&typeof d.v==='string')v.scope=d.v;
  if(action==='tideDate'&&['today','next','weekend','event'].includes(d.v))v.when=d.v;
  if(action==='tideShade')v.shade=!v.shade;
  if(action==='tideMap'){
    if(!hubUnlocked('tide'))return false;
    if(d.id&&S.links.some(l=>l.id===d.id))v.scope='l/'+d.id;
    if(d.city&&isCity(d.city))v.scope='c/'+d.city;
    closeModal();opsTideMapStart();return 'map';
  }
}
document.addEventListener('input',e=>{
  if(!e.target.closest?.('#tideHours .tide-seek')||!opsOn())return;
  const v=opsTideInspector();v.hour=clamp(+e.target.value,0,23);
  $('tideRead').textContent=opsTideRead(v);
  if($('tideDirections'))$('tideDirections').innerHTML=opsTideDirections(v);
  $('tideHours').querySelectorAll('i').forEach((el,i)=>el.classList.toggle('picked',v.hour===i));
});
