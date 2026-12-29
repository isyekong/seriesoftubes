// Only executed orders belong in a save. Drafts and sort choices live with the open network.
const OM_VIEW=new WeakMap();
function omView(){
  if(!OM_VIEW.has(S))OM_VIEW.set(S,{k:'',sort:'room',side:'sell',prod:'firm',g:100,mark:100,bid:100,request:400,account:'video',report:-1,term:1,service:'standard',clientTab:'tender',review:'',lowLat:false,diverse:false,custom:0});
  return OM_VIEW.get(S);
}
const omQLabel=q=>opsT('第 '+(Math.floor(q/4)+1)+' 年','Y'+(Math.floor(q/4)+1))+' · Q'+(1+q%4);
const omRate=n=>fmt$(n)+opsT('/G/月','/G/mo');
const omOpt=(key,label,list,ui)=>opsSelect(label,'marketDraft',{key},list,ui[key]);
const OM_SIZES=[5,10,25,50,100,200,400,800,1600,3200,6400,12800];
const omSizeOptions=()=>OM_SIZES.map(g=>[g,fmtG(g)]);
const omPolicy=()=>[[75,opsT('抢份额','Undercut')+' −25%'],[85,'−15%'],[95,'−5%'],[100,opsT('跟随市价','Market')],[105,'+5%'],[115,opsT('利润优先','Margin')+' +15%'],[125,'+25%'],[140,'+40%']];
const omFocus=v=>opsBtn('⌖ '+esc(cityName(v.a)),'focus',{city:v.a},'ghost sm')+' '+opsBtn('⌖ '+esc(cityName(v.b)),'focus',{city:v.b},'ghost sm');
const omFail=t=>({
  locked:hubUnlockNote('long'),crisis:tr('ops.sale.no_crisis'),
  active:t('本方向已有合同。到期后可重新报价。','Already under contract. Quote again after expiry.'),
  down:t('这条线路当前中断。','The route is down.'),
  wave:t('短租仅支持已开通的正常波长。','Temporary capacity requires a working leased wave.'),
  unavailable:t('当前模式不提供此租约。','Unavailable in this mode.'),
  owned:t('云服务商只能转售自有光纤容量。','Cloud operators can only resell owned fiber.'),
  cash:t('需要足够支付一个月租金的现金。','Keep one month of rent in cash.'),
  diverse:t('需要两条不共用同一故障点的路径。','Requires two paths with separate failure domains.'),
  price:t('报价超过买方预算，尝试降价。','Over budget. Try a lower quote.'),
  room:t('当前没有可用余量，请检查预留比例和端点路由器。','No headroom. Check your reserve and endpoint routers.')
});
function omContracts(){
  const t=opsT,m=S.hub.market,book=m.book.filter(omLive);
  if(!book.length&&!opsPolicy().rules.length&&!m.closed.length)return '';
  return `<section class="hub-card"><h3>${t('在手合约','Commitments')} · ${book.length}</h3>
   ${m.closed.map(x=>hubKv(dateStr(x.d)+' · '+esc(omCorridor(x.k))+' · '+(x.failed?tr('ops.sale.default'):tr('ops.sale.expired')),fmt$(-x.refund))).join('')}
   ${book.map(x=>hubKv((x.side==='client'?omName(x.t):x.side==='buy'?t('租入','Lease'):omProd(x.t))+' · '+esc(omCorridor(x.k)),
      fmtG(x.g)+' · '+omRate(x.rate))+
        (x.lowLat?hubKv(tr('ops.sale.low'),x.lat+' ms'):'')+(x.diverse?hubKv(tr('ops.sale.dual'),pct(omGuardShare(x,R,new Map(S.links.map(l=>[l.id,l]))))):'')+
        (x.t==='iru'?hubKv(tr('ops.sale.owed'),fmt$(omIruReturn(x))):'')+`<small class="hub-meta">${t('最后服务日','Last day')} ${dateStr(x.until-1)} · ${x.side==='buy'?hubMo(-x.g*x.rate):t('交付率','Delivery')+' '+pct(omDelivered(x,R))}${x.side==='sell'&&x.t==='meter'?' · P95 '+fmtG(omMeter(x,R).units):''}</small>`).join('')}
   ${opsPolicy().rules.filter(x=>x.side==='buy'||x.side==='sell').map(x=>hubKv((x.side==='buy'?t('自动采购','Auto buy'):t('自动出售','Auto sell'))+' · '+esc(omCorridor(x.k))+' · '+fmtG(x.g)+' · '+omRate(x.rate),opsBtn(t('停用','Stop'),'marketRemove',{k:x.k,side:x.side}))).join('')}</section>`;
}
const omEmpty=()=>`<section class="hub-card"><h3>${opsT('连接两座城市','Connect two cities')}</h3><p>${opsT('在两个运营中的节点之间开通可承载专线的波长或光纤，随后即可交易。','Light a wave or fiber carrying circuits between two live POPs to trade.')}</p></section>`;
function omExchange(ui){
  const t=opsT,m=S.hub.market,routes=omRoutes(),L=omLedger(R),research=omResearchPanel();
  if(!routes.size)return research+omEmpty()+omContracts();
  const list=Array.from(routes.values(),v=>({v,z:omQuote(v)})),keys=ui.sort==='load'?x=>x.v.use:ui.sort==='price'?x=>x.z.spot:x=>x.v.spare;
  list.sort((a,b)=>keys(b)-keys(a));
  const v=routes.get(ui.k)||list[0].v,z=omQuote(v),h=m.tape[v.k]||[],delta=h[0]?z.spot/h[0]-1:null;
  const sort=[['room',t('空闲最多','Most spare')],['load',t('负载最高','Busiest')],['price',t('单价最高','Highest rate')]];
  return `<div class="hub-stats">${hubStat(t('市场收入','Revenue'),hubMo(L.income))}${hubStat(t('合约成本','Expenses'),hubMo(L.cost))}${hubStat(t('交易线路','Corridors'),list.length)}${hubStat(t('自动交易','Rules'),opsPolicy().rules.length)}</div>
    ${research}
    <div class="hub-grid"><section class="hub-card">
      ${omOpt('sort',t('排序','Sort'),sort,ui)}
      ${opsSelect(t('线路','Route'),'marketDraft',{key:'k'},list.map(({v,z})=>[v.k,omCorridor(v.k)+' · '+(ui.sort==='price'?omRate(z.spot):ui.sort==='load'?pct(v.use):fmtG(v.spare))]),v.k)}
      ${hubKv(t('市场参考价','Street price'),omRate(z.spot))}
      ${hubKv(t('供需','Supply'),v.cut?t('中断','Cut'):z.index>1.15?t('紧张','Tight'):z.index<.87?t('充足','Surplus'):t('均衡','Balanced'))}
      ${h.length?`<small class="hub-meta">${t('每周行情','Weekly quotes')} · ${h.map(fmt$).join(' → ')} · ${delta>0?'+':''}${pct(delta)}</small>`:''}
      ${hubKv(t('容量 / 已用','Lit / load'),fmtG(v.cap)+' / '+fmtG(v.load))}
      ${hubKv(t('可售 / 可租','Sale / lease'),fmtG(v.sale)+' / '+fmtG(z.stock))}
      ${opsSelect(t('全网安全预留','Reserve'),'marketReserve',{},[10,20,35].map(n=>[n,n+'%']),m.reserve)}
      <p class="hub-meta">${t('按端点、已签峰值和自有余量限售。现有合同不会被取消。','Sales respect endpoints, signed peaks and own capacity. Existing orders stand.')}</p>
      <div class="hub-actions">${omFocus(v)}</div>
    </section>${omTradeForm(v,ui)}</div>${omContracts()}`;
}
function omReport(ui){
  const t=opsT,m=S.hub.market,q=omTarget(S.day,m)-1,past=m.history.find(x=>x.q===ui.report)||(ui.report<0?m.history[0]:null),h=past||m.period;
  const rows=past?.rows||[];
  return `<section class="hub-card">
    ${opsSelect(t('报告期','Quarter'),'marketDraft',{key:'report'},[[q,omQLabel(q)+' · '+t('进行中','Live')],...m.history.map(z=>[z.q,omQLabel(z.q)])],past?.q??q)}
    </section>${hubQuarter(past?.q??q)}<section class="hub-card"><h3>${t('市场与客户','Market & clients')}</h3>
    <p class="hub-meta">${t('带宽交易与超级客户，按实际服务日累计。成本含临时租约、履约费和违约金。','Wholesale and key accounts only. Accrued over days served, including leases, operations and penalties.')} ${h.days} ${t('天','days')}</p>
    <div class="hub-stats">${hubStat(t('收入','Revenue'),fmt$(h.income))}${hubStat(t('净贡献','Contribution'),fmt$(h.income-h.cost))}${hubStat(t('交付率','Delivery'),h.asked?pct(h.moved/h.asked):'—')}${hubStat(t('自动成交','Auto trades'),h.auto)}</div>
    ${hubKv(t('未达标合同日','Missed contract days'),h.late)}
    ${h.key?hubKv(t('最弱线路','Lowest SLA'),esc(omCorridor(h.key))+' · '+pct(h.low)):''}
    ${!past?`<p>${t('下一次分配','Next award')} · ${dateStr(omStart(q+1))}</p>`:''}
    <div class="hub-actions">${omClientView('clientTab','tender',tr('ops.client.bid'))}</div></section>
    ${rows.length?omClientReport(rows,ui):''}`;

}
function opsMarketPanel(tab){
  const ui=omView();
  return tab==='clients'?omClientDesk(ui):tab==='report'?omReport(ui):omExchange(ui);
}
function opsMarketAct(action,d={}){
  if(!opsOn())return false;
  const ui=omView(),m=S.hub.market;
  if(action==='marketDraft'){
    const v=d.v,k=d.key;
    if(k==='k'&&omRouteOk(v))ui.k=v;
    if(k==='sort'&&['room','load','price'].includes(v)){ui.sort=v;ui.k='';}
    if(k==='clientTab'&&['tender','major','report'].includes(v)){
      ui.clientTab=v;
      if(UI.hubSection==='report'&&!$('modal').hidden)UI.hubSection='clients';
    }
    if(k==='review'&&typeof v==='string')ui.review=ui.review===v?'':v;
    if(k==='service'&&['standard','premium','protected'].includes(v))ui.service=v;
    if(k==='term'&&(+v===1||hubUnlocked('long')&&[4,8].includes(+v)))ui.term=+v;
    if(k==='account'){
      const o=omLots(omRoutes(R,true)).find(o=>omClientKey(o)===v);if(!o)return false;
      omChooseLot(o,d.offer);
      if(UI.hubSection==='report'&&!$('modal').hidden)UI.hubSection='clients';
    }
    if(k==='prod'&&(ui.side==='sell'?OM_SELL:OM_BUY).includes(v))ui.prod=v;
    if(k==='lowLat'||k==='diverse')ui[k]=v===true;
    if(k==='mark'&&Number(v)===0&&ui.side==='sell')ui.mark=0;
    if(k==='renew')ui.renew=+v===1;
    if(['request','g'].includes(k)&&OM_SIZES.includes(+v))ui[k]=+v;
    if(['mark','bid'].includes(k)&&omPolicy().some(x=>x[0]===+v))ui[k]=+v;
    if(k==='report'&&Number.isInteger(+v)){ui.report=+v;ui.review='';}
    return false;
  }
  if(action==='marketSide'&&['buy','sell'].includes(d.v)){ui.side=d.v;ui.prod='firm';ui.mark=100;return false;}
  if(chFrozen())return false;
  if(action==='marketPolicy')return opsPolicySet(d.key,d.v);
  if(action==='marketPause')return opsPolicySet('paused');
  if(action==='marketDelegate')return opsDelegate({k:d.k,side:d.side});
  if(action==='marketReserve')return opsPolicySet('reserve',d.v);
  if(action==='marketAuto'){
    if(omRouteOk(d.k)&&ui.side===d.side){const key=d.k+'/'+d.side;ui.delegate=ui.delegate===key?'':key;}
    return false;
  }
  if(action==='marketRemove'){opsPolicy().rules=opsPolicy().rules.filter(p=>p.side!==d.side||p.k!==d.k);return true;}
  if(action==='marketBid'||action==='marketWithdraw')return omClientAct(action,d);
  if(!hubUnlocked('market')||action!=='marketSign'&&action!=='marketRule')return false;
  const v=omRoutes().get(d.k);if(!v?.base)return false;
  const q=omPreview(v,ui);
  if(omStamp(q)!==d.stamp)return false;
  const delegate=()=>opsDelegate({k:v.k,side:q.side,t:q.t,g:ui.g,rate:q.rate,lowLat:q.lowLat,diverse:q.diverse});
  if(action==='marketSign'){
    if(!omPlace(v,q))return false;
    ui.k=v.k;
    if(ui.delegate===v.k+'/'+q.side){delegate();ui.delegate='';}
    return true;
  }
  return delegate();
}
