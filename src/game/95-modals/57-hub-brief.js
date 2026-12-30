// No daily interruptions. Surface a handful of actionable deadlines in the desk.
function hubDeadlines(){
  const h=S.hub,g=h.group,m=h.market,d=S.day,out=[];
  const push=(at,tab,label,d={tab})=>out.push({at,tab,label,d});
  const q=omTarget(d,m),bids=Object.keys(m.bids).length;
  push(omStart(q)-1,'clients',tr('ops.extra.bids_close')+' · '+bids+tr('ops.extra.bids'));
  if(m.war&&m.war.end>d)push(m.war.end-1,'market',esc(omCorridor(m.war.k))+' · '+tr('ops.extra.discount')+' '+pct(m.war.cut),{tab:'market',id:S.links.find(l=>edgeKey(l)===m.war.k)?.id});
  if(g.job){
    const j=g.job,waiting=j.rows.filter(x=>x.at===null).length;
    if(waiting)push(Math.max(d,j.next),'group',tr('ops.extra.sites_to_migrate')+' · '+waiting);
    if(j.full&&d<=j.start+45&&j.rows.some(x=>x.keep||x.at===null))push(j.start+45,'group',tr('ops.extra.overlap_ends'));
    if(d<j.start+90)push(j.start+90,'group',tr('ops.extra.integration_review'));
  }
  if(g.bid)push(g.bid.start+90,'alliance',tr('ops.extra.joint_sla_review'));
  if(cnOk()&&Object.keys(S.pops).some(c=>cnCity(c))){
    const e=opsChinaCalendar()[0];if(e)push(e.from,'china',e.name);
    const deal=h.cn.deals.reduce((x,y)=>!x||x.start>y.start?y:x,null);
    if(deal)push(deal.start+OCN_TERM,'china',hubEscCity(deal.a)+' · '+tr('ops.extra.regional_renewal'),{tab:'china',city:deal.a});
  }
  for(const x of h.marine.active)if(x.due>=d)push(x.due,'plant',esc(omCorridor(x.k))+' · '+tr('ops.extra.cable_due'));
  out.sort((a,b)=>a.at-b.at);
  const trend=h.world?.pending;
  // Reserve a visible forecast slot even when several contracts expire first.
  if(trend){
    out.length=Math.min(out.length,3);
    push(trend.at,worldTab(trend),esc(worldLabel(trend))+' · '+esc(worldHeadline(trend)),worldDestination(trend));
  }
  return `<section class="hub-card"><h3>${tr('ops.extra.deadlines')}</h3>${out.sort((a,b)=>a.at-b.at).slice(0,4).map(x=>`<div class="hub-row"><span><small>${x.at<=d?tr('ops.map.today'):hubDate(x.at)}</small><br>${x.label}</span>${opsBtn(hubSections()[x.tab],'go',x.d,'ghost sm')}</div>`).join('')}</section>`;
}
// The whole-network result comes from the posted daily financial history.
// No re-rating past service at the price on the screen today.
function hubQuarter(q){
  const days=(S.hist||[]).filter(x=>omQ(x.d)===q&&x.d>S.hub.start);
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
  return `<section class="hub-card"><h3>${tr('ops.extra.network_results')}</h3>
    <p class="hub-meta">${hubDate(days[0].d)} → ${hubDate(days.at(-1).d)} · ${tr('ops.extra.daily_recurring_p_l_capital_spending_and')}</p>
    <div class="hub-stats">${hubStat(tr('ops.extra.revenue'),fmt$(revenue))}${hubStat(tr('ops.extra.margin'),fmt$(revenue-cost))}${hubStat(tr('ops.empire.faults'),cloudy+'/'+days.length)}${hubStat(tr('ops.extra.peak_served'),fmtG(peak))}</div>
    ${hubKv(tr('ops.extra.cash_balance'),fmt$(balances[0])+' → '+fmt$(balances.at(-1)))}
    ${days.length>1?`<svg width="100%" viewBox="0 0 600 85" aria-hidden="true"><path d="M0 76H600M0 42H600M0 8H600" stroke="var(--line)"/><polyline points="${points}" stroke="var(--eye)" stroke-width="3" fill="none" stroke-linejoin="round"/></svg>`:''}</section>`;
}
function hubStatusLine(){
  if(!opsOn())return '';
  const h=S.hub,m=h.market,d=S.day,g=h.group;
  let tab='',label='';
  if(g.job?.rows.some(x=>x.at===null)&&d>=g.job.next){tab='group';label=tr('ops.extra.migration_ready');}
  else if(m.history[0]&&d-omStart(m.history[0].q+1)<6){tab='report';label=tr('ops.extra.quarterly_report');}
  else if(m.war&&m.war.end>d){tab='market';label=tr('ops.extra.price_cut')+pct(m.war.cut);}
  else if(omStart(omTarget(d,m))-d<=10){tab='clients';label=tr('ops.extra.bids_closing_soon');}
  else if(h.cn.deals.length&&ocnEvent(d)){tab='china';label=tr('ops.extra.regional_event_live');}
  return tab?btn(label,'hubOpen',{tab},'ghost sm'):'';
}
function hubHudSummary(){
  if(!S||pzOn()||!hubEligible(S))return {show:false,val:'',badge:0,cls:'',tip:''};
  const unlocked=hubUnlocked('tide');
  if(!opsOn()){
    if(S.dynamic&&!unlocked)return {show:true,val:tr('guide.hub_lv4'),badge:0,cls:'wait',tip:tr('ops.unlock',{level:4,n:4})};
    return {show:true,val:tr('guide.hub_enable'),badge:S.day>0&&!guideTourSeen()?1:0,cls:'ready',tip:tr('guide.hub_enable_tip')};
  }
  const h=S.hub,m=h.market,d=S.day,g=h.group;
  const mig=!!(g.job?.rows.some(x=>x.at===null)&&d>=g.job.next);
  const war=!!(m.war&&m.war.end>d);
  const bid=unlocked&&omStart(omTarget(d,m))-d<=7;
  const rumor=!!h.world?.pending;
  const cnEv=!!(h.cn.deals.length&&ocnEvent(d));
  const badge=(mig?1:0)+(war?1:0)+(bid?1:0)+(rumor?1:0)+(cnEv?1:0);
  const stage=hubUnlocked('division')?tr('guide.stage_4_short'):hubUnlocked('marine')?tr('guide.stage_3_short'):hubUnlocked('clients')?tr('guide.stage_2_short'):unlocked?tr('guide.stage_1_short'):tr('guide.hub_lv4');
  const val=mig?tr('ops.extra.migration_ready'):war?tr('ops.extra.discount')+' '+pct(m.war.cut):rumor?tr('guide.hub_rumor'):bid?tr('ops.extra.bids_close'):stage;
  return {show:true,val,badge,cls:mig||war?'warn':'on',tip:hubLabel()+' · '+val};
}

