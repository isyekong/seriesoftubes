// One form for the map inspector and the desk. Changing a draft never signs,
// spends, or advances the market. Only marketSign validates a fresh quote.
const OM_SELL=['firm','meter','offpeak','iru','rescue'],OM_BUY=['burst','meter','firm'];
const omStamp=q=>JSON.stringify([q.k,q.side,q.t,q.rate,q.g,S.day,q.lowLat,q.diverse,q.guard?.main,q.guard?.hops,q.host]);
// A deep link may switch from a seven-day lease to the sell desk. Keep
// the selected option and the actual product identical even on draft restore.
function omDeskProduct(ui){
  const products=ui.side==='buy'?OM_BUY:OM_SELL;
  return products.includes(ui.prod)?ui.prod:'firm';
}
function omPreview(v,ui){
  const p={t:omDeskProduct(ui),g:ui.g,lowLat:ui.side==='sell'&&ui.lowLat===true,diverse:ui.side==='sell'&&ui.diverse===true};
  const rate=ui.mark===0?ui.custom:Math.max(1,Math.round(omQuote(v).spot*omMultiplier(p)*(ui.mark??100)/100));
  const q=omFill(v,{...p,rate},ui.side);
  // A replacement wave on a parallel corridor requires a fresh confirmation.
  if(q.buy)q.host=v.wave?.id;
  return q;
}
function omStockCard(v){
  const row=(label,n)=>hubKv(label,fmtG(Math.max(0,n)));
  return `<details class="hub-meta"><summary>${tr('ops.sale.inventory')} · ${fmtG(v.sale)}</summary>
    ${row(tr('ops.sale.physical'),v.base)}
    ${row('− '+tr('ops.sale.own'),v.own)}
    ${row('− '+tr('ops.sale.sold'),v.sold)}
    ${row('− '+tr('ops.sale.reserve'),v.security+v.backup)}
    ${row('= '+tr('ops.sale.left'),v.physical)}
    ${row(tr('ops.sale.node'),v.node)}
    ${row(tr('ops.sale.eligible'),v.stock)}
    ${row(tr('ops.sale.borrowed'),v.lease)}
    ${row(tr('ops.map.sellable'),v.sale)}</details>`;
}
function omQuoteOutput(v,ui){
  const q=omPreview(v,ui),buy=q.buy,g=q.g,why=omFail()[q.reason];
  const rule=opsPolicy().rules.find(x=>x.side===ui.side&&x.k===v.k),sign={k:v.k,stamp:omStamp(q)};
  const gross=buy?hubKv(tr('ops.sale.rent'),hubMo(-q.revenue)):
    hubKv(tr('ops.sale.gross'),hubMo(q.revenue))+hubKv(tr('ops.sale.net'),hubMo(Math.round(q.margin)))+
    (q.credit?hubKv(tr('ops.sale.advance'),fmt$(q.credit)):'');
  return `${buy&&v.wave?hubKv(tr('common.route'),esc(deskWaveRoute(v.wave))+' · '+esc(LT[v.wave.tier].n)):''}
    ${hubKv(tr('ops.sale.price'),omRate(q.rate))}
    ${why?`<p class="hub-meta">${esc(why)}</p>`:hubKv(tr('ops.sale.fill'),fmtG(g))+gross}
    ${!buy&&q.lowLat&&Number.isFinite(q.lat)?hubKv(tr('ops.sale.low'),q.lat+' ms'):''}
    ${!buy&&q.diverse&&q.guard?hubKv(tr('ops.sale.path'),q.guard.hops.length):''}
    ${rule?'':`<label class="hub-meta"><input type="checkbox" data-act="hubDo" data-args="${esc(JSON.stringify({action:'marketAuto',d:{k:v.k,side:ui.side}}))}"${ui.delegate===v.k+'/'+ui.side?' checked':''}${chFrozen()||opsPolicy().rules.length>=20?' disabled':''}> ${tr('ops.policy.auto')}</label>`}
    <div class="hub-actions">
      ${opsBtn(buy?tr('ops.sale.confirm_buy'):tr('ops.sale.confirm_sell'),'marketSign',sign,'pink sm',!!why||omBook().length>=56)}
      ${rule?opsBtn(tr('ops.policy.remove'),'marketRemove',{k:v.k,side:ui.side}):opsBtn(buy?tr('ops.sale.cap'):tr('ops.sale.floor'),'marketRule',sign,'sm',opsPolicy().rules.length>=20||q.reason==='locked'||!v.base||buy&&!v.wave||!(q.rate>0))}</div>
    <p class="hub-meta">${rule?fmtG(rule.g)+' · '+omRate(rule.rate)+' · ':''}${buy?tr('ops.policy.load')+' '+opsPolicy().load+'% · '+tr('ops.policy.percentage')+' '+opsPolicy().share+'%':tr('ops.policy.ask_floor')+' '+opsPolicy().margin+'%'}</p>`;
}
function omTradeForm(v,ui){
  ui.prod=omDeskProduct(ui);
  const buy=ui.side==='buy',list=buy?OM_BUY:OM_SELL;
  const maxFit=buy?Math.max(400,Math.ceil((v.stock||v.base||100)*2)):Math.max(100,Math.ceil(v.base||100));
  if(ui.g>maxFit){const fit=OM_SIZES.filter(g=>g<=maxFit);if(fit.length)ui.g=fit.at(-1);}
  const addon=(key,label)=>opsBtn((ui[key]?'✓ ':'')+label,'marketDraft',{key,v:!ui[key]},ui[key]?'sun sm':'ghost sm');
  const note={meter:tr('ops.sale.meter_note'),iru:tr('ops.sale.iru_note'),offpeak:tr('ops.sale.off_note'),rescue:tr('ops.sale.rescue_note')};
  const label=tr('ops.sale.custom');
  return omWarPanel(v.k)+`<section class="hub-card">
    ${omStockCard(v)}
    <div class="hub-actions">${[['sell',tr('ops.sale.sell')],['buy',tr('ops.sale.lease')]].map(([v,l])=>opsBtn(l,'marketSide',{v},'sm '+(ui.side===v?'sun':'ghost'))).join('')}</div>
    ${omOpt('prod',tr('ops.sale.product'),list.map(k=>[k,omProd(k)+' · '+(k==='iru'?tr('ops.sale.years'):OM_PRODUCTS[k].days+tr('ops.map.days'))]),ui)}
    ${omOpt('g',tr('ops.sale.limit'),omSizeOptionsFor(v,buy,ui.g),ui)}
    ${buy?'':`<div class="hub-actions">${addon('lowLat',tr('ops.sale.low'))}${addon('diverse',tr('ops.sale.dual'))}</div>
      ${omOpt('mark',tr('ops.sale.pricing'),omPolicy().concat([[0,label]]),ui)}
      ${ui.mark===0?`<label class="hub-select"><span>${label} · USD/Gbps</span><input inputmode="numeric" type="number" min="1" max="100000" step="1" data-om-rate="${esc(v.k)}" value="${ui.custom||''}"></label>`:''}`}
    <p class="hub-meta">${buy?tr('ops.sale.rent_note'):note[ui.prod]||tr('ops.sale.fixed_note')} ${!buy&&hyper()?tr('ops.sale.cloud_note'):''}</p>
    <div data-om-output aria-live="polite">${omQuoteOutput(v,ui)}</div>
  </section>`+omStandbyPanel(v);
}
// Keep the caret while the quote moves. This input is local to the open form.
document.addEventListener('input',e=>{
  const input=e.target,k=input.dataset?.omRate;
  if(!k||!opsOn()||!omRouteOk(k))return;
  const v=omRoutes().get(k),ui=omView(),out=input.closest('.hub-card')?.querySelector('[data-om-output]');
  if(!out||!v||ui.mark!==0)return;
  const value=Number(input.value);
  ui.custom=Number.isInteger(value)&&value>0&&value<=1e5?value:0;
  let html=omQuoteOutput(v,ui);
  if(input.closest('.hub-sheet'))html=html.replace(/data-act="hubDo"/g,'data-act="hubInline"');
  out.innerHTML=html;
});
