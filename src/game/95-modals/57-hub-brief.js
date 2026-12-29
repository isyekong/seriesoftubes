// No daily interruptions. Surface a handful of actionable deadlines in the desk.
function hubDeadlines(){
  const t=opsT,h=S.hub,g=h.group,m=h.market,d=S.day,out=[];
  const push=(at,tab,label)=>out.push({at,tab,label});
  const q=omTarget(d,m),bids=Object.keys(m.bids).length;
  push(omStart(q)-1,'clients',t('季度投标截止','Bids close')+' · '+bids+t(' 份报价',' bids'));
  if(m.war&&m.war.end>d)push(m.war.end-1,'market',esc(omCorridor(m.war.k))+' · '+t('降价','Discount')+' '+pct(m.war.cut));
  if(g.job){
    const j=g.job,waiting=j.rows.filter(x=>x.at===null).length;
    if(waiting)push(Math.max(d,j.next),'group',t('待割接站点','Sites to migrate')+' · '+waiting);
    if(j.full&&d<=j.start+45&&j.rows.some(x=>x.keep||x.at===null))push(j.start+45,'group',t('旧网双跑结束','Overlap ends'));
    if(d<j.start+90)push(j.start+90,'group',t('接管验收','Integration review'));
  }
  if(g.bid)push(g.bid.start+90,'alliance',t('联合交付验收','Joint SLA review'));
  if(cnOk()&&Object.keys(S.pops).some(c=>cnCity(c))){
    const e=opsChinaCalendar()[0];if(e)push(e.from,'china',e.name);
    const deal=h.cn.deals.reduce((x,y)=>!x||x.start>y.start?y:x,null);
    if(deal)push(deal.start+OCN_TERM,'china',hubEscCity(deal.a)+' · '+t('区域续约','Regional renewal'));
  }
  for(const x of h.marine.active)if(x.due>=d)push(x.due,'plant',esc(omCorridor(x.k))+' · '+t('海缆交付','Cable due'));
  return `<section class="hub-card"><h3>${t('经营日历','Deadlines')}</h3>${out.sort((a,b)=>a.at-b.at).slice(0,4).map(x=>`<div class="hub-row"><span><small>${x.at<=d?tr('ops.map.today'):hubDate(x.at)}</small><br>${x.label}</span>${hubGo(x.tab,hubSections()[x.tab],'ghost sm')}</div>`).join('')}</section>`;
}
// The whole-network result comes from the posted daily financial history.
// No re-rating past service at the price on the screen today.
function hubQuarter(q){
  const t=opsT,days=(S.hist||[]).filter(x=>omQ(x.d)===q&&x.d>S.hub.start);
  if(!days.length)return '';
  let revenue=0,cost=0,cloudy=0,peak=0;
  const balances=[];
  for(const h of days){
    revenue+=num(h.rev)/monLen(h.d);cost+=num(h.cost)/monLen(h.d);
    if(h.inc>0)cloudy++;
    peak=Math.max(peak,num(h.srv));
    balances.push(num(h.cash));
  }
  const min=Math.min(...balances),spread=Math.max(1,Math.max(...balances)-min);
  const points=balances.map((x,i)=>[Math.round(600*i/Math.max(1,balances.length-1)),76-Math.round(68*(x-min)/spread)].join(',')).join(' ');
  return `<section class="hub-card"><h3>${t('全网经营结果','Network results')}</h3>
    <p class="hub-meta">${hubDate(days[0].d)} → ${hubDate(days.at(-1).d)} · ${t('按天计入经常性收支。设备投资和预付款只影响现金。','Daily recurring P&L. Capital spending and advances affect cash separately.')}</p>
    <div class="hub-stats">${hubStat(t('营业收入','Revenue'),fmt$(revenue))}${hubStat(t('经营结余','Margin'),fmt$(revenue-cost))}${hubStat(t('故障天数','Incident days'),cloudy+'/'+days.length)}${hubStat(t('交付峰值','Peak served'),fmtG(peak))}</div>
    ${hubKv(t('现金走势','Cash balance'),fmt$(balances[0])+' → '+fmt$(balances.at(-1)))}
    ${days.length>1?`<svg width="100%" viewBox="0 0 600 85" aria-hidden="true"><path d="M0 76H600M0 42H600M0 8H600" stroke="var(--line)"/><polyline points="${points}" stroke="var(--eye)" stroke-width="3" fill="none" stroke-linejoin="round"/></svg>`:''}</section>`;
}
function hubStatusLine(){
  if(!opsOn())return '';
  const h=S.hub,t=opsT,m=h.market,d=S.day,g=h.group;
  let tab='',label='';
  if(g.job?.rows.some(x=>x.at===null)&&d>=g.job.next){tab='group';label=t('旧网可割接','Migration ready');}
  else if(m.history[0]&&d-omStart(m.history[0].q+1)<6){tab='report';label=t('查看季度报告','Quarterly report');}
  else if(m.war&&m.war.end>d){tab='market';label=t('市场降价 ','Price cut ')+pct(m.war.cut);}
  else if(omStart(omTarget(d,m))-d<=10){tab='clients';label=t('季度投标即将截止','Bids closing soon');}
  else if(h.cn.deals.length&&ocnEvent(d)){tab='china';label=t('区域活动进行中','Regional event live');}
  return tab?btn(label,'hubOpen',{tab},'ghost sm'):'';
}
