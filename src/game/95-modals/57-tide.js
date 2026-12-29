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
  return {day,total,cities:series.cityDem,
    span:l=>series.load[l.id]||opsTideHours(),port:p=>series.useT[p.id]||opsTideHours()};
}
function opsTideLabels(){
  const t=opsT;
  return {home:t('家庭宽带','Homes'),video:t('视频','Video'),short_video:tr('ops.map.short_video'),infer:tr('ops.map.live_inference'),game:t('游戏','Gaming'),office:t('企业办公','Offices'),
    finance:t('金融','Finance'),live:t('直播','Live'),ai:t('AI 训练','AI training'),backup:t('备份','Backup'),
    cache:t('缓存填充','Cache fill'),update:t('软件更新','Updates'),fixed:t('保底','Reserved'),night:t('夜间带宽','Night')};
}
function opsTideChart(a,h,cap){
  const m=Math.max(1,cap,...a);
  return `<div class="tide-chart" role="img" aria-label="${esc(opsT('24 小时流量预测','24-hour traffic forecast'))}">
    ${Array.from(a,(x,i)=>`<i class="${h===i?'picked':''}${cap&&x>=cap*.9?' tight':''}" style="height:${Math.max(2,100*x/m)}%" title="${opsTideHH(i)} UTC · ${fmtG(x)}"></i>`).join('')}
    ${cap?`<b style="bottom:${100*cap/m}%"></b>`:''}</div>
    <div class="tide-axis" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>`;
}
function opsTideSeek(h){
  return `<input type="range" min="0" max="23" step="1" value="${h}" aria-label="${opsT('查看时刻（UTC）','Inspect hour (UTC)')}" class="tide-seek">`;
}
function opsTidePanel(){
  if(!R?.tide)return '';
  const v=opsTideInspector(),t=opsT,day=opsTideDate(v),h=v.hour,plan=opsTidePlot(day),band=S.hub.tide.band;
  const cities=Object.keys(plan.cities).sort((a,b)=>Math.max(...plan.cities[b])-Math.max(...plan.cities[a]));
  const links=S.links.slice().sort((a,b)=>(R.load[b.id]||0)-(R.load[a.id]||0));
  const ports=S.transit.slice().sort((a,b)=>R.p95[b.id]-R.p95[a.id]);
  const opts=[['',t('全网需求','Network demand')],...cities.map(c=>['c/'+c,cityName(c)]),
    ...ports.map((p,i)=>['p/'+p.id,'#'+(i+1)+' '+cityName(p.city)+' · '+netName(p.net)+' · '+fmtG(lagCap(PORT[p.tier].g,p.n))]),
    ...links.map(l=>['l/'+l.id,cityName(l.a)+' ↔ '+cityName(l.b)+' · '+fmtG(capOf(l))])];
  const port=ports.find(p=>v.scope==='p/'+p.id);
  const link=links.find(l=>v.scope==='l/'+l.id),city=cities.find(c=>v.scope==='c/'+c);
  const series=p=>port?p.port(port):link?p.span(link):city?p.cities[city]:p.total;
  const a=series(plan),pk=Math.max(...a),low=Math.min(...a),cap=port?lagCap(PORT[port.tier].g,port.n):link?capOf(link):0;
  const place=city||port?.city||link?.a||S.home;
  const ev=Object.keys(S.pops).some(c=>CITY[c].cn)&&opsChinaCalendar().find(e=>e.from>S.day);
  const times=[['today',tr('ops.map.today')],['next',tr('ops.map.tomorrow')],['weekend',tr('ops.map.weekend')]];
  if(ev)times.push(['event',ev.name]);
  v.read={a,zone:opsTideZone(place),city:place};
  const chart=`<section class="hub-card"><div class="hub-actions">
    ${opsSelect(t('分析范围','Scope'),'tideScope',{},opts,v.scope)}
    ${opsSelect(t('预测日期','Horizon'),'tideDate',{},times,v.when)}
    </div><div class="hub-row"><strong>${dateStr(day)} · ${opsTideWeekend(day)?tr('ops.map.weekend'):t('工作日','Weekday')}</strong>
    <span>${t('时刻','Time')} <output id="tideRead">${opsTideRead(v)}</output></span></div>
    <div class="hub-meta">${esc(hubForecastNote()||'')}</div><div id="tideHours">${opsTideChart(a,h,cap)}${opsTideSeek(h)}</div>
    <div class="hub-stats">${hubStat(t('峰值','Peak')+' · '+opsTideHH(a.indexOf(pk)),fmtG(pk))}${hubStat(t('日均','Mean'),fmtG(opsTideMean(a)))}${hubStat(t('低谷','Low')+' · '+opsTideHH(a.indexOf(low)),fmtG(low))}</div>
    ${cap&&pk>=cap*.85?`<p class="why">${t('峰值占用','Forecast load')} ${pct(pk/cap)} · ${t('检查错峰空间或采购容量。','Check the shift options or rent more capacity.')}</p>`:''}
    <div class="hub-actions">${opsBtn(t('查看潮汐地图','Explore the map'),'tideMap',{},'pink sm')}
    ${opsBtn((v.shade?'✓ ':'')+t('昼夜阴影','Day & night'),'tideShade',{},'ghost sm')}
    ${link||city||port?opsBtn(t('返回全网','All traffic'),'tideScope',{v:''},'ghost sm'):''}</div>
    <p class="hub-meta">${tr('ops.map.past_hours_keep_their_readings_futur')}</p></section>`;
  const alternate=band==='day'?'night':'day',other=Math.max(...series(opsTidePlot(day,alternate)));
  const schedule=`<section class="hub-card"><h3>${t('弹性任务调度','Flexible jobs')}</h3>
    <p class="hub-meta">${t('调整计算、备份、缓存填充和更新任务的当地时段。自动模式在有家庭或办公流量的站点错峰，任务总量不变。','Move compute, backups, cache fills and updates. Auto shifts at sites with home or office traffic. Daily volume is conserved.')}</p>
    <div class="hub-actions">${['day','night','auto'].map((b,i)=>opsBtn([t('常规','Day'),t('夜间','Night'),t('自动','Auto')][i],'tideBand',{v:b},b===band?'pink sm':'ghost sm')).join('')}</div>
    ${opsPriorityControls(link)}
    ${hubKv(alternate==='day'?t('常规峰值','Day schedule peak'):t('夜间方案峰值','Night schedule peak'),fmtG(other))}
    ${hubKv(t('可削减峰值','Potential peak reduction'),fmtG(Math.max(0,pk-other)))}
    <p class="hub-meta">${t('同方向且路由条件相同的项目共享各时段容量。专线仍全天预留。','Projects can share hourly capacity on matching paths. Dedicated circuits reserve capacity all day.')}</p></section>`;
  const bill=`<section class="hub-card"><h3>${t('转接计费','Transit billing')}</h3>
    ${hubKv(t('预计月账单','Monthly estimate'),fmt$(R.cost.transit||0))}
    <p class="hub-meta">${t('每个端口每天采集 8 个三小时均值。滚动 30 天，按第 95 百分位计费。历史每日样本逐步替换。','Eight three-hour means per port per day. The 95th percentile over 30 days gradually replaces older daily samples.')}</p>
    ${port?hubKv(t('端口计费带宽','Port P95'),fmtG(R.p95[port.id]||0))+hubKv(t('端口月费用','Port cost'),fmt$(transitMo(port,R.p95[port.id]||0))):
      ports.slice(0,3).map(p=>hubKv(opsBtn(esc(cityName(p.city))+' · '+esc(netName(p.net)),'tideScope',{v:'p/'+p.id},'ghost sm'),fmtG(R.p95[p.id]||0))).join('')}
    ${hubGo('market')}</section>`;
  const labels=opsTideLabels(),weights={};
  for(const [c,m] of Object.entries(R.tide.mix))if(!city||c===city)for(const [k,g] of Object.entries(m))weights[k]=(weights[k]||0)+g;
  for(const x of R.hubFlows||[])if(!city||x.city===city)weights[x.kind]=(weights[x.kind]||0)+x.peak;
  const classes=link||port?'':`<section class="hub-card"><h3>${t('业务与高峰','Service mix')}</h3>
    <p class="hub-meta">${t('各业务峰值在当地时间的分布。不同业务的峰值不能直接相加。','Peak hours in local time. Peaks occur at different hours and cannot simply be added.')}</p>
    ${Object.keys(labels).filter(k=>weights[k]>0).map(k=>{
      const c=city||S.home,u=opsTideCurve(c,k,day),f=u.indexOf(Math.max(...u));
      return hubKv(labels[k],k==='fixed'?tr('ops.map.all_day'):opsTideHH((f+opsTideZone(c)+24)%24));
    }).join('')||t('等待业务接入','Waiting for traffic')}</section>`;

  return chart+(link?opsTideChoices(link):'')+`<div class="hub-grid">${schedule}${bill}</div>${classes}`;
}
function opsTideRead(v){
  const {a,zone,city}=v.read;
  return opsTideHH(v.hour)+' UTC'+(city?' / '+opsTideHH((v.hour+zone+24)%24)+opsT(' 当地',' local'):'')+' · '+fmtG(a[v.hour]);
}
function opsTideAct(action,d){
  if((action==='tideBand'||action==='tidePriority')&&chFrozen())return false;
  const v=opsTideInspector();
  if(action==='tideScopeRule'||action==='tideWindow'||action==='tideProtect'){
    if(chFrozen())return false;
    const tide=S.hub.tide;
    if(action==='tideWindow'){
      if(!['from','to'].includes(d.key)||!Number.isInteger(+d.v)||+d.v<0||+d.v>=24)return false;
      tide.busy={from:0,to:0,...tide.busy,[d.key]:+d.v};return true;
    }
    const l=d.v&&S.links.find(x=>x.id===d.v);
    if(!l&&(d.v!==''||action==='tideProtect'))return false;
    tide.scope=l?edgeKey(l):'';
    if(action==='tideProtect'){
      const u=opsBusyWindow(l);
      tide.priority='realtime';tide.busy={from:u.from,to:(u.from+u.hours)%24};
    }
    return true;
  }
  if(action==='tidePriority'&&typeof d.v==='string'&&own(TIDE_SERVICE,d.v)){S.hub.tide.priority=d.v;return true;}
  if(action==='tideBand'&&['day','night','auto'].includes(d.v)){S.hub.tide.band=d.v;return true;}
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
  $('tideHours').querySelectorAll('i').forEach((el,i)=>el.classList.toggle('picked',v.hour===i));
});
