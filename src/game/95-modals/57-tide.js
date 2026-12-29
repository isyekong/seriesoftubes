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
  const total=opsTideHours(),ratios={},cities={},pools=new Map(),spans=new Map();
  for(const [c,m] of Object.entries(R.tide.mix)){
    const curve=opsTideMix(c,m,day,band),today=opsTideMix(c,m),base=Math.max(...today);
    if(!base)continue;
    const factor=(R.cityDem[c]||0)/base;
    ratios[c]=curve.map(x=>x/base);
    cities[c]=opsTideAdd(opsTideHours(),curve,factor);
    opsTideAdd(total,cities[c],1);
  }
  for(const x of R.hubFlows||[]){
    const c=x.city,k=x.kind,scale=opsTideScale(c,k),a=opsTideCurve(c,k,day,band);
    const full=x.peak/scale;
    opsTideAdd(cities[c]||(cities[c]=opsTideHours()),a,full);
    opsTideAdd(total,a,full);
    const pool=pools.get(x.pool)||{scheduled:opsTideHours(),actual:opsTideHours()};
    opsTideAdd(pool.scheduled,a,x.used/scale);
    opsTideAdd(pool.actual,opsTideCurve(c,k),x.used/scale);
    pools.set(x.pool,pool);
  }
  // Legacy dedicated circuits reserve a full day. The carried volume of a
  // project pool has already been counted in its individual demand curves.
  let fixed=R.egT.l2||0;
  for(const pool of pools.values()){
    const peak=Math.max(...pool.actual);fixed-=peak;
    pool.ratio=pool.scheduled.map(n=>peak?n/peak:0);
  }
  for(let h=0;h<24;h++)total[h]+=Math.max(0,fixed);
  const span=l=>{
    const k=edgeKey(l),load=R.load[l.id]||0;
    if(!spans.has(k)){
      const rec=R.ef[k],u=opsTideHours();let all=0,ip=0;
      // Use the solver's measured egress volumes and source mix, including
      // all slots on a split path. A forecast does not reroute traffic.
      for(const [ek,g] of Object.entries(rec?.eg||{})){
        all+=g;
        if(ek.startsWith('l2:')){
          const pool=pools.get(ek.slice(3));
          if(pool)opsTideAdd(u,pool.ratio,g);
          else for(let h=0;h<24;h++)u[h]+=g;
        }else ip+=g;
      }
      let weights=0;
      for(const [c,g] of Object.entries(rec?.dst||{}))if(ratios[c])weights+=g;
      if(weights>0){
        for(const [c,g] of Object.entries(rec.dst))if(ratios[c])opsTideAdd(u,ratios[c],ip*g/weights);
      }else for(let h=0;h<24;h++)u[h]+=ip;
      spans.set(k,u.map(x=>all?x/all:1));
    }
    return spans.get(k).map(x=>x*load);
  };
  const port=t=>{
    let fixed=R.useT[t.id]||0;
    const a=opsTideHours();
    for(const [c,g] of Object.entries(R.tide.sources['$'+t.id]||{})){
      if(!ratios[c])continue;
      opsTideAdd(a,ratios[c],g);fixed-=g;
    }
    return a.map(x=>x+Math.max(0,fixed));
  };
  return {day,span,port,cities,total};
}
function opsTideLabels(){
  const t=opsT;
  return {home:t('家庭宽带','Homes'),video:t('视频','Video'),game:t('游戏','Gaming'),office:t('企业办公','Offices'),
    finance:t('金融','Finance'),live:t('直播','Live'),ai:t('AI 训练','AI training'),backup:t('备份','Backup'),
    cache:t('缓存填充','Cache fill'),update:t('软件更新','Updates'),fixed:t('保底','Reserved'),night:t('夜间带宽','Night')};
}
function opsTideChart(a,h,cap){
  const m=Math.max(1,cap,...a);
  return `<div class="tide-chart" role="img" aria-label="${esc(opsT('24 小时流量预测','24-hour traffic forecast'))}">
    ${a.map((x,i)=>`<i class="${h===i?'picked':''}${cap&&x>=cap*.9?' tight':''}" style="height:${Math.max(2,100*x/m)}%" title="${opsTideHH(i)} UTC · ${fmtG(x)}"></i>`).join('')}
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
  const a=series(plan),pk=Math.max(...a),low=Math.min(...a),zone=city?opsTideZone(city):0,cap=port?lagCap(PORT[port.tier].g,port.n):link?capOf(link):0;
  const ev=Object.keys(S.pops).some(c=>CITY[c].cn)&&opsChinaCalendar().find(e=>e.from>S.day);
  const times=[['today',t('今天','Today')],['next',t('明天','Tomorrow')],['weekend',t('周末','Weekend')]];
  if(ev)times.push(['event',ev.name]);
  v.read={a,zone,city};
  const chart=`<section class="hub-card"><div class="hub-actions">
    ${opsSelect(t('分析范围','Scope'),'tideScope',{},opts,v.scope)}
    ${opsSelect(t('预测日期','Horizon'),'tideDate',{},times,v.when)}
    </div><div class="hub-row"><strong>${dateStr(day)} · ${opsTideWeekend(day)?t('周末','Weekend'):t('工作日','Weekday')}</strong>
    <span>${t('时刻','Time')} <output id="tideRead">${opsTideRead(v)}</output></span></div>
    <div id="tideHours">${opsTideChart(a,h,cap)}${opsTideSeek(h)}</div>
    <div class="hub-stats">${hubStat(t('峰值','Peak')+' · '+opsTideHH(a.indexOf(pk)),fmtG(pk))}${hubStat(t('日均','Mean'),fmtG(opsTideMean(a)))}${hubStat(t('低谷','Low')+' · '+opsTideHH(a.indexOf(low)),fmtG(low))}</div>
    ${cap&&pk>=cap*.85?`<p class="why">${t('预测占用','Forecast load')} ${pct(pk/cap)} · ${t('检查错峰空间或采购容量。','Check the shift options or rent more capacity.')}</p>`:''}
    <div class="hub-actions">${opsBtn(t('查看潮汐地图','Explore the map'),'tideMap',{},'pink sm')}
    ${opsBtn((v.shade?'✓ ':'')+t('昼夜阴影','Day & night'),'tideShade',{},'ghost sm')}
    ${link||city||port?opsBtn(t('返回全网','All traffic'),'tideScope',{v:''},'ghost sm'):''}</div>
    <p class="hub-meta">${t('按现有路由预测，时间为 UTC。线路显示承载量估计，城市显示本地需求。拖动时间轴不会改变账单。','Based on current routes. Links show estimated load, cities show demand. Scrub UTC hours without changing your bill.')}</p></section>`;
  const alternate=band==='day'?'night':'day',other=Math.max(...series(opsTidePlot(day,alternate)));
  const schedule=`<section class="hub-card"><h3>${t('弹性任务调度','Flexible jobs')}</h3>
    <p class="hub-meta">${t('调整计算、备份、缓存填充和更新任务的当地时段。自动模式在有家庭或办公流量的站点错峰，任务总量不变。','Move compute, backups, cache fills and updates. Auto shifts at sites with home or office traffic. Daily volume is conserved.')}</p>
    <div class="hub-actions">${['day','night','auto'].map((b,i)=>opsBtn([t('常规','Day'),t('夜间','Night'),t('自动','Auto')][i],'tideBand',{v:b},b===band?'pink sm':'ghost sm')).join('')}</div>
    ${opsSelect(t('项目拥塞时优先交付','When projects compete'),'tidePriority',{},[
      ['equal',t('同比例分配','Equal share')],['realtime',t('游戏、直播与金融','Games, live, finance')],
      ['business',t('企业与保底业务','Business & firm')],['media',t('视频与缓存','Video & cache')],['compute',t('计算与批处理','Compute & batch')]
    ],S.hub.tide.priority)}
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
      return hubKv(labels[k],k==='fixed'?t('全天','All day'):opsTideHH((f+opsTideZone(c)+24)%24));
    }).join('')||t('等待业务接入','Waiting for traffic')}</section>`;

  return chart+`<div class="hub-grid">${schedule}${bill}</div>${classes}`;
}
function opsTideRead(v){
  const {a,zone,city}=v.read;
  return opsTideHH(v.hour)+' UTC'+(city?' / '+opsTideHH((v.hour+zone+24)%24)+opsT(' 当地',' local'):'')+' · '+fmtG(a[v.hour]);
}
function opsTideAct(action,d){
  if((action==='tideBand'||action==='tidePriority')&&chFrozen())return false;
  const v=opsTideInspector();
  if(action==='tidePriority'&&typeof d.v==='string'&&own(TIDE_SERVICE,d.v)){S.hub.tide.priority=d.v;return true;}
  if(action==='tideBand'&&['day','night','auto'].includes(d.v)){S.hub.tide.band=d.v;return true;}
  if(action==='tideScope'&&typeof d.v==='string')v.scope=d.v;
  if(action==='tideDate'&&['today','next','weekend','event'].includes(d.v))v.when=d.v;
  if(action==='tideShade')v.shade=!v.shade;
  if(action==='tideMap'){closeModal();opsTideMapStart();return 'map';}
}
document.addEventListener('input',e=>{
  if(!e.target.closest?.('#tideHours .tide-seek')||!opsOn())return;
  const v=opsTideInspector();v.hour=clamp(+e.target.value,0,23);
  $('tideRead').textContent=opsTideRead(v);
  $('tideHours').querySelectorAll('i').forEach((el,i)=>el.classList.toggle('picked',v.hour===i));
});
function opsTideLink(l){
  if(!R.tide||!opsOn())return '';
  return btn(opsT('24 小时流量预测','24-hour forecast'),'openTideSpan',{id:l.id},'ghost sm');
}
