// Only executed orders belong in a save. Drafts and sort choices live with the open network.
const OM_VIEW=new WeakMap();
function omView(){
  if(!OM_VIEW.has(S))OM_VIEW.set(S,{k:'',sort:'room',side:'sell',prod:'firm',g:100,mark:100,bid:100,request:400,account:'video',report:-1,term:1,service:'standard',clientTab:'tender',review:'',lowLat:false,diverse:false,custom:0});
  return OM_VIEW.get(S);
}
const omQLabel=q=>tr('ops.empire.year',{y:Math.floor(q/4)+1})+' · Q'+(1+q%4);
const omRate=n=>fmt$(n)+tr('ops.extra.g_mo');
const omOpt=(key,label,list,ui)=>opsSelect(label,'marketDraft',{key},list,ui[key]);
const OM_SIZES=[5,10,25,50,100,200,400,800,1600,3200,6400,12800];
const omSizeOptions=()=>OM_SIZES.map(g=>[g,fmtG(g)]);
function omSizeOptionsFor(v,buy,cur){
  const cap=buy?Math.max(400,Math.ceil((v?.stock||v?.base||100)*2)):Math.max(100,Math.ceil(v?.base||100));
  const list=OM_SIZES.filter(g=>g<=cap);
  if(cur&&OM_SIZES.includes(cur)&&!list.includes(cur))list.push(cur);
  return (list.length?list:[5,10,25,50,100]).map(g=>[g,fmtG(g)]);
}
const omPolicy=()=>[[75,tr('ops.extra.undercut')+' −25%'],[85,'−15%'],[95,'−5%'],[100,tr('ops.extra.market')],[105,'+5%'],[115,tr('ops.extra.margin_4')+' +15%'],[125,'+25%'],[140,'+40%']];
const omFocus=v=>opsBtn('⌖ '+esc(cityName(v.a)),'focus',{city:v.a},'ghost sm')+' '+opsBtn('⌖ '+esc(cityName(v.b)),'focus',{city:v.b},'ghost sm');
const omFail=()=>({
  locked:hubUnlockNote('long'),crisis:tr('ops.sale.no_crisis'),
  active:tr('ops.extra.already_under_contract_quote_again_after'),
  down:tr('ops.extra.the_route_is_down'),
  wave:tr('ops.extra.temporary_capacity_requires_a_working_lea'),
  unavailable:tr('ops.extra.unavailable_in_this_mode'),
  owned:tr('ops.extra.cloud_operators_can_only_resell_owned_fib'),
  cash:tr('ops.extra.keep_one_month_of_rent_in_cash'),
  diverse:tr('ops.extra.requires_two_paths_with_separate_failure'),
  price:tr('ops.extra.over_budget_try_a_lower_quote'),
  room:tr('ops.extra.no_headroom_check_your_reserve_and_endpoi')
});
function omContracts(){
  const m=S.hub.market,book=m.book.filter(omLive);
  if(!m.lanes.length&&!book.length&&!opsPolicy().rules.length&&!m.closed.length)return '';
  return `<section class="hub-card"><h3>${tr('ops.extra.commitments')} · ${book.length+m.lanes.length}</h3>
   ${m.lanes.map(x=>hubKv(esc(omLaneName(x)),fmtG(x.g)+' · '+dateStr(x.until-1)+' · '+(omLaneLive(x)?pct(omLaneMoved(x,R)/x.g):dateStr(x.start)))).join('')}
   ${m.closed.map(x=>hubKv(dateStr(x.d)+' · '+esc(omCorridor(x.k))+' · '+(x.failed?tr('ops.sale.default'):tr('ops.sale.expired')),fmt$(-x.refund))).join('')}
   ${book.map(x=>hubKv((x.side==='client'?omName(x.t):x.side==='buy'?tr('ops.extra.lease'):omProd(x.t))+' · '+esc(omCorridor(x.k)),
      fmtG(x.g)+' · '+omRate(x.rate))+
        (x.lowLat?hubKv(tr('ops.sale.low'),x.lat+' ms'):'')+(x.diverse?hubKv(tr('ops.sale.dual'),pct(omGuardShare(x,R,new Map(S.links.map(l=>[l.id,l]))))):'')+
        (x.t==='iru'?hubKv(tr('ops.sale.owed'),fmt$(omIruReturn(x))):'')+`<small class="hub-meta">${tr('ops.extra.last_day')} ${dateStr(x.until-1)} · ${x.side==='buy'?hubMo(-x.g*x.rate):tr('ops.extra.delivery_2')+' '+pct(omDelivered(x,R))}${x.side==='sell'&&x.t==='meter'?' · P95 '+fmtG(omMeter(x,R).units):''}</small>`).join('')}
   ${opsPolicy().rules.filter(x=>x.side==='buy'||x.side==='sell').map(x=>hubKv((x.side==='buy'?tr('ops.extra.auto_buy'):tr('ops.extra.auto_sell'))+' · '+esc(omCorridor(x.k))+' · '+fmtG(x.g)+' · '+omRate(x.rate),opsBtn(tr('ops.extra.stop'),'marketRemove',{k:x.k,side:x.side}))).join('')}</section>`;
}
const omEmpty=()=>`<section class="hub-card"><h3>${tr('ops.extra.connect_two_cities')}</h3><p>${tr('ops.extra.light_a_wave_or_fiber_carrying_circuits_b')}</p></section>`;
function omExchange(ui){
  const m=S.hub.market,routes=omRoutes(),L=omLedger(R),research=omResearchPanel();
  if(!routes.size)return research+omEmpty()+omContracts();
  const list=Array.from(routes.values(),v=>({v,z:omQuote(v)})),keys=ui.sort==='load'?x=>x.v.use:ui.sort==='price'?x=>x.z.spot:x=>x.v.spare;
  list.sort((a,b)=>keys(b)-keys(a));
  const v=routes.get(ui.k)||list[0].v,z=omQuote(v),h=m.tape[v.k]||[],delta=h[0]?z.spot/h[0]-1:null;
  const sort=[['room',tr('ops.extra.most_spare')],['load',tr('ops.extra.busiest')],['price',tr('ops.extra.highest_rate')]];
  return `<div class="hub-stats">${hubStat(tr('ops.extra.revenue_2'),hubMo(L.income))}${hubStat(tr('ops.extra.expenses'),hubMo(L.cost))}${hubStat(tr('ops.extra.corridors'),list.length)}${hubStat(tr('ops.extra.rules'),opsPolicy().rules.length)}</div>
    ${research}
    <div class="hub-grid"><section class="hub-card">
      ${omOpt('sort',tr('ops.extra.sort'),sort,ui)}
      ${opsSelect(tr('ops.extra.route'),'marketDraft',{key:'k'},list.map(({v,z})=>[v.k,omCorridor(v.k)+' · '+(ui.sort==='price'?omRate(z.spot):ui.sort==='load'?pct(v.use):fmtG(v.spare))]),v.k)}
      ${S.links.filter(l=>edgeKey(l)===v.k).map(duplexOffer).join('')}
      ${hubKv(tr('ops.extra.street_price'),omRate(z.spot))}
      ${hubKv(tr('ops.extra.supply'),v.cut?tr('ops.extra.cut'):z.index>1.15?tr('ops.extra.tight'):z.index<.87?tr('ops.extra.surplus'):tr('ops.extra.balanced'))}
      ${h.length?`<small class="hub-meta">${tr('ops.extra.weekly_quotes')} · ${h.map(fmt$).join(' → ')} · ${delta>0?'+':''}${pct(delta)}</small>`:''}
      ${hubKv(tr('ops.extra.lit_load'),fmtG(v.cap)+' / '+fmtG(v.load))}
      ${hubKv(tr('ops.extra.sale_lease'),fmtG(v.sale)+' / '+fmtG(z.stock))}
      ${opsSelect(tr('ops.extra.reserve'),'marketReserve',{},[10,20,35].map(n=>[n,n+'%']),m.reserve)}
      <p class="hub-meta">${tr('ops.extra.sales_respect_endpoints_signed_peaks_and')}</p>
      <div class="hub-actions">${omFocus(v)}</div>
    </section>${omTradeForm(v,ui)}</div>${omContracts()}`;
}
function omReport(ui){
  const m=S.hub.market,q=omTarget(S.day,m)-1,past=m.history.find(x=>x.q===ui.report)||(ui.report<0?m.history[0]:null),h=past||m.period;
  const rows=past?.rows||[];
  return `<section class="hub-card">
    ${opsSelect(tr('ops.extra.quarter'),'marketDraft',{key:'report'},[[q,omQLabel(q)+' · '+tr('ops.extra.live')],...m.history.map(z=>[z.q,omQLabel(z.q)])],past?.q??q)}
    </section>${hubQuarter(past?.q??q)}<section class="hub-card"><h3>${tr('ops.extra.market_clients')}</h3>
    <p class="hub-meta">${tr('ops.extra.wholesale_and_key_accounts_only_accrued_o')} ${h.days} ${tr('ops.extra.days')}</p>
    <div class="hub-stats">${hubStat(tr('ops.extra.revenue_3'),fmt$(h.income))}${hubStat(tr('ops.extra.contribution'),fmt$(h.income-h.cost))}${hubStat(tr('ops.extra.delivery_2'),h.asked?pct(h.moved/h.asked):'—')}${hubStat(tr('ops.extra.auto_trades'),h.auto)}</div>
    ${hubKv(tr('ops.extra.missed_contract_days'),h.late)}
    ${h.key?hubKv(tr('ops.extra.lowest_sla'),esc(omCorridor(h.key))+' · '+pct(h.low)):''}
    ${!past?`<p>${tr('ops.extra.next_award')} · ${dateStr(omStart(q+1))}</p>`:''}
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

// The offer is always recomputed when confirming. It cannot be replayed,
// enlarged by editing the button, or placed twice on a single strand.
const omLaneName=x=>cityName(x.a)+' → '+cityName(x.b);
function duplexOffer(l){
  if(!opsOn()||!hubUnlocked('market')||!l.own||l.kind!=='df')return '';
  const x=S.hub.market.lanes.find(x=>x.link===l.id&&x.until>S.day);
  if(x)return hubKv(esc(omLaneName(x)),fmtG(x.g)+' · '+dateStr(x.until-1));
  if(!omLaneQuote(l,0)&&!omLaneQuote(l,1))return '';
  return btn(tr('lane.offer'),'omLane',{id:l.id},'ghost sm');
}
Object.assign(ACT,{
  omLane:({id,d,g,start})=>{
    if(!opsOn()||chFrozen()||S.lost)return;
    const l=S.links.find(l=>l.id===id);
    if(!l)return;
    const quotes=[omLaneQuote(l,0),omLaneQuote(l,1)];
    if((d===0||d===1)&&quotes[d]&&quotes[d].g===g&&quotes[d].start===start){
      S.hub.market.lanes.push(quotes[d]);closeModal();after();return;
    }
    const buttons=quotes.map((x,i)=>x?btn(esc(omLaneName(x))+' · '+fmtG(x.g)+' · '+hubMo(x.g*OM_LANE_RATE),
      'omLane',{id,d:i,g:x.g,start:x.start},'sm'):'').join('');
    openModal('<h2>'+tr('lane.offer')+'</h2><p>'+tr('lane.terms')+'</p><div class="btns">'+
      (buttons||tr('ops.extra.no_headroom_check_your_reserve_and_endpoi'))+btn(tr('common.cancel'),'closeModal',{},'ghost')+'</div>');
  }
});
