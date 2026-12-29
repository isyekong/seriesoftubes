// Only executed orders belong in a save. Drafts and sort choices live with the open network.
const OM_VIEW=new WeakMap();
function omView(){
  if(!OM_VIEW.has(S))OM_VIEW.set(S,{k:'',sort:'room',side:'sell',prod:'firm',g:100,mark:100,bid:100,request:400,account:'video',report:-1});
  return OM_VIEW.get(S);
}
const omQLabel=q=>opsT('第 '+(Math.floor(q/4)+1)+' 年','Y'+(Math.floor(q/4)+1))+' · Q'+(1+q%4);
const omRate=n=>fmt$(n)+opsT('/G/月','/G/mo');
const omOpt=(key,label,list,ui)=>opsSelect(label,'marketDraft',{key},list,ui[key]);
const OM_SIZES=[5,10,25,50,100,200,400,800,1600,3200,6400,12800];
const omSizeOptions=()=>OM_SIZES.map(g=>[g,fmtG(g)]);
const omPolicy=()=>[[75,opsT('抢份额','Undercut')+' −25%'],[85,'−15%'],[95,'−5%'],[100,opsT('跟随市价','Market')],[105,'+5%'],[115,opsT('利润优先','Margin')+' +15%'],[125,'+25%'],[140,'+40%']];
const omFocus=v=>opsBtn('⌖ '+esc(cityName(v.a)),'focus',{city:v.a},'ghost sm')+' '+opsBtn('⌖ '+esc(cityName(v.b)),'focus',{city:v.b},'ghost sm');
function omPreview(v,ui){
  const rate=Math.max(1,Math.round(omQuote(v).spot*OM_PRODUCTS[ui.prod][4]*ui.mark/100));
  return omFill(v,{rate,g:ui.g,t:ui.prod},ui.side);
}
const omStamp=q=>[q.k,q.side,q.t,q.rate,q.g,S.day].join('/');
const omFail=t=>({
  locked:hubUnlockNote('long'),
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
function omTradeForm(v,ui){
  const t=opsT,q=omPreview(v,ui),buy=q.buy,m=S.hub.market,g=q.g,why=omFail(t)[q.reason];
  const rule=opsPolicy().rules.find(x=>x.side===ui.side&&x.k===v.k),list=buy?['burst','meter','firm']:Object.keys(OM_PRODUCTS);
  const desc=buy?t('叠加到现有波长。中断、拆除或闲置时仍需付费，租入容量不能转售。','Adds capacity to a wave. Cuts, removal and idling do not cancel rent. Leases cannot be resold.'):
    hyper()?t('转售只按自有光纤直达的流量结算。请检查线路优先级，备用光纤未承载的部分没有收入。','Only delivery over your own direct fiber earns resale revenue. Check route priority, especially on standby spans.'):
    t('报价锁定至到期，按交付结算。网络扩容和线路租金另计。','Fixed until expiry. Paid on delivery. Build costs and existing line rent are separate.');
  const detail={diverse:t('失去独立备用路径时收入减半。','Half pay without independent backup.'),
    meter:t('每 3 小时采样一次，按近 30 天交付带宽的第 95 百分位计费。','Billed at the 95th percentile of three-hour delivery samples over the last 30 days.'),
    flex:t('可根据前一日的空闲容量回收带宽。','Recall capacity based on yesterday’s headroom.'),
    night:t('夜间备份可复用日间空闲时段。','Night batches can share capacity with daytime work.'),
    premium:t('超出单程延迟上限时收入减半。','Half pay above the one-way latency budget.')};
  return `<section class="hub-card"><div class="hub-actions">${[['sell',t('出售带宽','Sell')],['buy',t('临时增容','Lease')]].map(([v,l])=>opsBtn(l,'marketSide',{v},'sm '+(ui.side===v?'pink':'ghost'))).join('')}</div>
    ${omOpt('prod',t('合约','Product'),list.map(k=>[k,(buy?'':omProd(k)+' · ')+OM_PRODUCTS[k][3]+tr('ops.map.days')]),ui)}
    ${omOpt('g',t('上限','Limit'),omSizeOptions(),ui)}
    ${buy?'':omOpt('mark',t('报价策略','Ask'),omPolicy(),ui)}
    ${hubKv(t('单价','Price'),omRate(q.rate))}
    ${why?`<p class="hub-meta">${why}</p>`:hubKv(t('成交量','Fill'),fmtG(g))+hubKv(buy?t('租金','Rent'):t('满额月毛利','At full delivery'),hubMo(Math.round(g*(buy?q.rate:q.rate-q.unit))))}
    <p class="hub-meta">${desc} ${!buy&&detail[q.t]?detail[q.t]:''} ${q.lat&&Number.isFinite(q.lat)?q.lat+' ms':''}</p>
    ${rule?'':`<label class="hub-meta"><input type="checkbox" data-act="hubDo" data-args="${esc(JSON.stringify({action:'marketAuto',d:{k:v.k,side:ui.side}}))}"${ui.delegate===v.k+'/'+ui.side?' checked':''}${chFrozen()||opsPolicy().rules.length>=20?' disabled':''}> ${tr('ops.policy.auto')}</label>`}
    <div class="hub-actions">${opsBtn(buy?t('确认租用','Confirm lease'):t('确认出售','Confirm sale'),'marketSign',{k:v.k,stamp:omStamp(q)},'pink sm',!!why||m.book.length>=56)}
    ${rule?opsBtn(t('停用自动交易','Stop rule'),'marketRemove',{k:v.k,side:ui.side}):opsBtn(buy?t('按此上限自动采购','Set auto-buy cap'):t('按此底价自动出售','Set auto-sale floor'),'marketRule',{k:v.k,stamp:omStamp(q)},'sm',opsPolicy().rules.length>=20||q.reason==='locked'||!v.base||buy&&!v.wave)}</div>
    <p class="hub-meta">${rule?fmtG(rule.g)+' · '+omRate(rule.rate)+' · ':''}${buy?tr('ops.policy.load')+' '+opsPolicy().load+'% · '+tr('ops.policy.percentage')+' '+opsPolicy().share+'%':tr('ops.policy.ask_floor')+' '+opsPolicy().margin+'%'}</p>
  </section>`;
}
function omContracts(){
  const t=opsT,m=S.hub.market,book=m.book.filter(omLive);
  if(!book.length&&!opsPolicy().rules.length)return '';
  return `<section class="hub-card"><h3>${t('在手合约','Commitments')} · ${book.length}</h3>
   ${book.map(x=>hubKv((x.side==='client'?omName(x.t):x.side==='buy'?t('租入','Lease'):omProd(x.t))+' · '+esc(omCorridor(x.k)),
      fmtG(x.g)+' · '+omRate(x.rate))+`<small class="hub-meta">${t('最后服务日','Last day')} ${dateStr(x.until-1)} · ${x.side==='buy'?hubMo(-x.g*x.rate):t('交付率','Delivery')+' '+pct(omDelivered(x,R))}${x.side==='sell'&&x.t==='meter'?' · P95 '+fmtG(omMeter(x,R).units):''}</small>`).join('')}
   ${opsPolicy().rules.filter(x=>x.side==='buy'||x.side==='sell').map(x=>hubKv((x.side==='buy'?t('自动采购','Auto buy'):t('自动出售','Auto sell'))+' · '+esc(omCorridor(x.k))+' · '+fmtG(x.g)+' · '+omRate(x.rate),opsBtn(t('停用','Stop'),'marketRemove',{k:x.k,side:x.side}))).join('')}</section>`;
}
const omEmpty=()=>`<section class="hub-card"><h3>${opsT('连接两座城市','Connect two cities')}</h3><p>${opsT('在两个运营中的节点之间开通可承载专线的波长或光纤，随后即可交易。','Light a wave or fiber carrying circuits between two live POPs to trade.')}</p></section>`;
function omWatch(routes){
  const t=opsT,offers=[];
  const pairs=[['sha','hkg'],['tok','lax'],['sin','bom'],['fra','lon'],['mrs','sin'],['hkg','tok'],['nyc','lon'],['pek','sha'],['syd','per']];
  for(const [a,b] of pairs){
    if(!isCity(a)||!isCity(b)||!cityOn(a)||!cityOn(b)||hyper()&&cnCity(a)!==cnCity(b))continue;
    const k=edgeKey({a,b}),v=routes.get(k)||{a,b,k,km:linkKm(a,b),sub:isSub(a,b),base:0,use:0,cut:0};
    const z=omQuote(v);
    offers.push({v,z});
  }
  if(!offers.length)return '';
  const head=t('全球行情','Global watchlist');
  return `<section class="hub-card"><h3>${head}</h3><p class="hub-meta">${t('按需求强度排序。连接两地后可按实际可用容量交易。','By demand pressure. Connect both ends to trade against live capacity.')}</p>
    ${offers.sort((a,b)=>b.z.index-a.z.index).map(({v,z})=>hubKv(esc(omCorridor(v.k))+' · '+omRate(z.spot),routes.has(v.k)?opsBtn(t('报价','Quote'),'marketDraft',{key:'k',v:v.k}):opsBtn(t('定位','Locate'),'focus',{city:v.a},'ghost sm'))).join('')}</section>`;
}
function omExchange(ui){
  const t=opsT,m=S.hub.market,routes=omRoutes(),L=omLedger(R),war=m.war;
  if(!routes.size)return omEmpty()+omWatch(routes)+omContracts();
  const list=Array.from(routes.values(),v=>({v,z:omQuote(v)})),keys=ui.sort==='load'?x=>x.v.use:ui.sort==='price'?x=>x.z.spot:x=>x.v.spare;
  list.sort((a,b)=>keys(b)-keys(a));
  const v=routes.get(ui.k)||list[0].v,z=omQuote(v),h=m.tape[v.k]||[],delta=h[0]?z.spot/h[0]-1:null;
  const sort=[['room',t('空闲最多','Most spare')],['load',t('负载最高','Busiest')],['price',t('单价最高','Highest rate')]];
  const lead=war&&war.end>S.day?`<section class="hub-card"><h3>${t('价格战','Price war')} · ${esc(opsRivalName(war.id||opsCompetitors()[war.i]?.id))}</h3>
    <p>${esc(omCorridor(war.k))} · −${pct(war.cut)} · ${t('截至','through')} ${dateStr(war.end-1)}</p>
    <p class="hub-meta">${t('现有合同价格不变。新订单与季度投标按折后行情竞争。','Existing rates stay fixed. Spot orders and tenders compete against the discount.')}</p>
    ${routes.has(war.k)?opsBtn(t('查看战区','See offer'),'marketDraft',{key:'k',v:war.k}):''}</section>`:'';
  return `<div class="hub-stats">${hubStat(t('市场收入','Revenue'),hubMo(L.income))}${hubStat(t('合约成本','Expenses'),hubMo(L.cost))}${hubStat(t('交易线路','Corridors'),list.length)}${hubStat(t('自动交易','Rules'),opsPolicy().rules.length)}</div>
    ${lead}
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
    </section>${omTradeForm(v,ui)}</div>${omContracts()}${omWatch(routes)}`;
}
function omBidDraft(o,ui){
  return {q:omTarget(S.day,S.hub.market),k:o.k,g:ui.request,rate:Math.max(1,Math.round(o.street*ui.bid/100)),auto:!!ui.renew};
}
const omBidStamp=(t,b)=>[t,b.k,b.g,b.rate,b.q,+b.auto].join('/');
function omTender(ui){
  const t=opsT,m=S.hub.market,q=omTarget(S.day,m),lots=omLots(omRoutes(R,true));
  if(!lots.length)return omEmpty()+omContracts();
  const active=m.book.filter(x=>x.side==='client'&&omLive(x)),o=lots.find(x=>x.t===ui.account)||lots[0],v=o.v;
  const pending=o.b?hubKv(t('已投标','Submitted'),fmtG(o.b.g)+' · '+omRate(o.b.rate))+`<div class="hub-actions">${opsBtn(t('撤回','Withdraw'),'marketWithdraw',{t:o.t,stamp:omBidStamp(o.t,o.b)})}</div>`:'';
  const profiles={video:t('边缘缓存 · 高峰容量','Edge caches, peak capacity'),live:t('缓存 · 赛事低延迟','Caches, live latency'),
    ai:t('大带宽 · 低价格','Scale, low price'),game:t('备用路径 · 低延迟','Diversity, latency'),
    office:t('覆盖 · 服务历史','Reach, quality record'),finance:t('双路由 · 极低延迟','Diversity, very low latency'),
    backup:t('错峰 · 低价格','Off-peak, low price'),update:t('本地缓存 · 价格','Local caches, price')};
  const intro=`<div class="hub-stats">${hubStat(t('目标季度','Bidding for'),omQLabel(q))}${hubStat(t('截止日','Closes'),dateStr(omStart(q)-1))}${hubStat(t('已投标','Submitted'),Object.keys(m.bids).length)}${hubStat(t('服务中','Live'),active.length)}</div>
  <div class="hub-grid"><section class="hub-card">
    ${omOpt('account',t('超级客户','Client'),lots.map(x=>[x.t,omName(x.t)+(x.b?' ✓':'')+' · '+omCorridor(x.k)]),ui)}
    <h3>${omName(o.t)} · ${esc(omCorridor(o.k))}</h3>
    <p class="hub-meta">${profiles[o.t]} · ${t('合作信任度','Trust')} ${pct(txDeliveryTrust(OM_PARTNER[o.t]))}</p>`;
  if(!v||!v.base)return intro+`<p>${t('原线路不可用，可先撤回再选择新标。','Route unavailable. Withdraw to find another lot.')}</p>${pending}</section></div>`+omContracts();
  const b=omBidDraft(o,ui),a=omAward(o,b);
  return intro+`
    ${hubKv(t('全市场需求','Customer pool'),fmtG(o.pool))}
    ${hubKv(t('市场参考价','Market'),omRate(o.street))}
    ${hubKv(t('预计余量','Headroom'),fmtG(v.spare))}
    ${['finance','live','game'].includes(o.t)?hubKv(t('单程上限','One-way limit'),o.cap+' ms'):''}
    ${o.old?hubKv(t('现有份额','Current share'),pct(o.old.g/o.old.pool)):''}
    ${pending}<div class="hub-actions">${omFocus(v)}</div>
    <p class="hub-meta">${t('支持多家承运。市场价格、履约历史、时延和网络覆盖会改变获配份额。','Multiple carriers share the order. Price, delivery history, latency and coverage affect your award.')}</p>
    </section><section class="hub-card">
    ${omOpt('request',t('承接上限','Bid limit'),omSizeOptions(),ui)}
    ${omOpt('bid',t('投标策略','Strategy'),omPolicy(),ui)}
    ${hubKv(t('锁定单价','Fixed bid'),omRate(b.rate))}
    ${hubKv(t('预计获配','Indicative award'),fmtG(a.g)+' · '+pct(a.g/o.pool))}
    ${hubKv(t('满额月毛利','At full delivery'),hubMo(a.g*(b.rate-o.z.unit)))}
    ${opsSelect(t('下次投标','Next bid'),'marketDraft',{key:'renew'},[['0',t('手动','Manual')],['1',t('按市价续投','Rebid at market')]],+!!ui.renew)}
    <p class="hub-meta">${t('季末按实时市价与剩余容量分配，多个标会争用同一端点。未续投将不再分配。','Awarded at quarter end based on live prices and available capacity. Shared endpoints can limit awards. Rebid to keep service.')}</p>
    ${opsBtn(o.b?t('更新报价','Revise bid'):t('提交投标','Submit bid'),'marketBid',{t:o.t,stamp:omBidStamp(o.t,b)},'pink sm')}
    </section></div>${omContracts()}`;
}
function omReport(ui){
  const t=opsT,m=S.hub.market,q=omTarget(S.day,m)-1,past=m.history.find(x=>x.q===ui.report)||(ui.report<0?m.history[0]:null),h=past||m.period;
  const rows=past?.rows||[],total=rows.reduce((s,x)=>s+x.pool,0),now=rows.reduce((s,x)=>s+x.g,0),prev=rows.reduce((s,x)=>s+x.prev,0);
  return `<section class="hub-card">
    ${opsSelect(t('报告期','Quarter'),'marketDraft',{key:'report'},[[q,omQLabel(q)+' · '+t('进行中','Live')],...m.history.map(z=>[z.q,omQLabel(z.q)])],past?.q??q)}
    </section>${hubQuarter(past?.q??q)}<section class="hub-card"><h3>${t('市场与客户','Market & clients')}</h3>
    <p class="hub-meta">${t('带宽交易与超级客户，按实际服务日累计。成本含临时租约、履约费和违约金。','Wholesale and key accounts only. Accrued over days served, including leases, operations and penalties.')} ${h.days} ${t('天','days')}</p>
    <div class="hub-stats">${hubStat(t('收入','Revenue'),fmt$(h.income))}${hubStat(t('净贡献','Contribution'),fmt$(h.income-h.cost))}${hubStat(t('交付率','Delivery'),h.asked?pct(h.moved/h.asked):'—')}${hubStat(t('自动成交','Auto trades'),h.auto)}</div>
    ${hubKv(t('未达标合同日','Missed contract days'),h.late)}
    ${h.key?hubKv(t('最弱线路','Lowest SLA'),esc(omCorridor(h.key))+' · '+pct(h.low)):''}
    ${!past?`<p>${t('下一次分配','Next award')} · ${dateStr(omStart(q+1))}</p>`:''}
    <div class="hub-actions">${hubGo('clients')}${hubGo('market')}</div></section>
    ${!rows.length?`<p class="hub-meta">${t('季度结束后，在这里复盘投标、流量变化和竞争对手份额。','Review bids, traffic changes and rival shares here after quarter close.')}</p>`:
    `<section class="hub-card"><h3>${t('下季度获配','Next quarter')} · ${fmtG(now)} · ${pct(now/Math.max(1,total))}</h3>
    ${hubKv(t('净流量变化','Net change'),(now>prev?'+':'')+fmtG(now-prev))}
    <div class="hub-grid">${rows.map(x=>`<div><b>${omName(x.t)}</b> · ${esc(omCorridor(x.k))}
      ${hubKv(t('我方','Yours'),fmtG(x.prev)+' → '+fmtG(x.g)+' · '+pct(x.g/Math.max(1,x.pool)))}
      <small class="hub-meta">${x.others.map((n,i)=>esc(opsRivalName(x.ids?.[i]))+' '+pct(n)).join(' · ')}</small></div>`).join('')}</div></section>`}`;
}
function opsMarketPanel(tab){
  const ui=omView();
  return tab==='clients'?omTender(ui):tab==='report'?omReport(ui):omExchange(ui);
}
function opsMarketAct(action,d={}){
  if(!opsOn())return false;
  const ui=omView(),m=S.hub.market;
  if(action==='marketDraft'){
    const v=d.v,k=d.key;
    if(k==='k'&&omRouteOk(v))ui.k=v;
    if(k==='sort'&&['room','load','price'].includes(v)){ui.sort=v;ui.k='';}
    if(k==='account'&&own(OM_SITES,v))ui.account=v;
    if(k==='prod'&&own(OM_PRODUCTS,v)&&(ui.side==='sell'||['meter','burst','firm'].includes(v)))ui.prod=v;
    if(k==='renew')ui.renew=+v===1;
    if(['request','g'].includes(k)&&OM_SIZES.includes(+v))ui[k]=+v;
    if(['mark','bid'].includes(k)&&omPolicy().some(x=>x[0]===+v))ui[k]=+v;
    if(k==='report'&&Number.isInteger(+v))ui.report=+v;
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
  if(action==='marketWithdraw'&&own(m.bids,d.t)&&d.stamp===omBidStamp(d.t,m.bids[d.t])){delete m.bids[d.t];return true;}
  if(action==='marketBid'){
    if(!hubUnlocked('clients'))return false;
    const o=omLots(omRoutes(R,true)).find(x=>x.t===d.t);
    if(!o?.v?.base)return false;
    const b=omBidDraft(o,ui);
    if(omBidStamp(o.t,b)!==d.stamp)return false;
    m.bids[o.t]=b;return true;
  }
  if(!hubUnlocked('market')||action!=='marketSign'&&action!=='marketRule')return false;
  const v=omRoutes().get(d.k);if(!v?.base)return false;
  const q=omPreview(v,ui);
  if(omStamp(q)!==d.stamp)return false;
  const delegate=()=>opsDelegate({k:v.k,side:q.side,t:q.t,g:ui.g,rate:q.rate});
  if(action==='marketSign'){
    if(!omPlace(v,q))return false;
    ui.k=v.k;
    if(ui.delegate===v.k+'/'+q.side){delegate();ui.delegate='';}
    return true;
  }
  return delegate();
}
