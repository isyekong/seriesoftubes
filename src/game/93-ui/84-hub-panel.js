// The same forms are used from a side sheet as in Operations. Change only
// their return destination, never the quote, signature or confirmation.
const hubSheet=html=>`<div class="hub-sheet">${html.replace(/(data-(?:act|chg)=)"hubDo"/g,'$1"hubInline"')}</div>`;
const hubPanelTab=()=>UI.sel&&UI.hubDrawer?.sel===UI.sel?UI.hubDrawer.part:'';
function hubDrawPart(part){UI.hubDrawer={sel:UI.sel,part};renderPanel();}
function hubCityTools(c){
  if(!opsOn())return '';
  if(!hubUnlocked('tide'))return UI.tab==='cust'?hubAtlasInfo(c)+empireLedgerMenu(c):'';
  const here=hubPanelTab(),items=[];
  const add=(part,name)=>items.push(foldB(name,'hubPanel',{city:c,part},here===part));
  if(UI.tab==='links'&&landing(c)&&!cnCity(c)&&cabOpen()){
    items.push(btn(tr('ops.map.design_a_cable'),'sysPlan',{a:c},'sm',!!chFrozen()));
  }
  if(UI.tab==='cust'){
    add('ledger',tr('ops.accounts.title'));
    if(!isNoTransit(c)&&(hubUnlocked('division')||S.hub.industry.pacts.some(x=>x.a===c)))add('industry',tr('ops.industry.title'));
    if(hubUnlocked('clients'))add('clients',tr('ops.map.key_accounts'));
    if(hubUnlocked('china')&&OCN_AT.has(c)){
      add('china',tr('ops.map.local_handoffs'));
      add('cnPath',tr('ops.trade.directions'));
      if(!cnPark(CITY[c]))add('cnTrade',tr('ops.trade.local'));
    }
    if(maSelection(c).length||hubUnlocked('group')&&(hubG().job||hubDraft().layer==='rival'&&HUB_ATLAS))add('group',tr('ops.map.m_a'));
    items.push(btn(tr('ops.map.tide_map'),'hubInline',{action:'tideMap',d:{city:c}},'ghost sm'));
  }
  if(!items.length)return '';
  let form='';
  if(UI.tab==='cust'){
    if(here==='ledger')form=empireAssetPanel(c);
    if(here==='industry')form=industryPanel(c);
    if(here==='clients'&&hubUnlocked('clients'))form=opsMarketPanel('clients');
    if(OCN_AT.has(c)&&hubUnlocked('china')){
      if(here==='china')form=ocnAccessPanel(ocnView(),true);
      if(here==='cnPath')form=ocnPathPanel(ocnView());
      if(here==='cnTrade')form=ocnTradePanel(ocnView());
    }
    if(here==='group'&&(hubUnlocked('group')||maSelection(c).length))form=hubTakeoverPanel(c);
  }
  return hubAtlasInfo(c)+`<div class="btns hub-mini">${items.join('')}</div>`+(form?hubSheet(form):'');
}
const tideCompact=(l,a,capOverride)=>{const c=capOverride||capOf(l);return `<div class="tide-compact">${opsTideChart(a,a.indexOf(Math.max(...a)),c)}</div>`;};
function opsTideLink(l){
  if(!opsOn()||!R.tide?.series||!hubUnlocked('tide')){
    const links=lpAll().filter(x=>edgeKey(x)===edgeKey(l)&&!linkDown(x)&&capOf(x)>0);
    const total=links.reduce((g,x)=>g+capOf(x),0);
    const group=links.length>1?`<details class="dp-group"><summary>${tr('ux.tide_view_cor',{cap:fmtG(total)})}</summary>${duplexMeters(l,total,spanLoads(links,l.a))}</details>`:'';
    return duplexBasicLink(l)+group+empireLineMenu(l);
  }
  const k=edgeKey(l),part=hubPanelTab(),cor=opsCorridorTide(l,R.tide),multi=cor.count>1;
  const view=multi&&UI.tideLinkView==='link'?'link':multi?'corridor':'link';
  const singleCurve=R.tide.series.load[l.id]||opsTideHours(),singleCap=capOf(l);
  const curve=view==='corridor'?cor.curve:singleCurve,cap=view==='corridor'?cor.cap:singleCap;
  const hours=view==='corridor'?cor.hours:R.tide.series.loadDir[l.id];
  const dirs=view==='corridor'?cor.dirs:spanLoads([l],l.a);
  const peak=Math.max(...curve),pkIdx=curve.indexOf(peak),when=opsTideHH(pkIdx),market=hubUnlocked('market');
  const z=opsTideZone(l.a),locWhen=opsTideHH((pkIdx+z+24)%24),tzLbl=`UTC${z>=0?'+'+z:z}`;
  const pctTxt=cap>0?` (${pct(peak/cap)})`:'';
  const toggle=(v,label)=>foldB(label,'hubPanel',{id:l.id,part:v},part===v);
  let form='';
  if(part==='ledger')form=empireAssetPanel(null,l);
  if(part==='compare')form=opsTideChoices(l,true);
  if(part==='priority')form=opsPriorityControls(l)+opsDelegateBox(k,'priority');
  if(part==='trade'&&market){
    const v=omRoutes().get(k);
    form=v?`<div class="hub-row">${omRate(omQuote(v).spot)} · ${tr('ops.map.sellable')} ${fmtG(v.sale)}</div>${omTradeForm(v,omView())}`:omEmpty();
  }
  const viewBar=multi?`<div class="tide-sw" role="group" aria-label="${esc(tr('ux.tide_view_aria'))}">${opsBtn(tr('ux.tide_view_cor',{cap:fmtG(cor.cap)}),'tideView',{v:'corridor'},view==='corridor'?'sun sm':'ghost sm')}${opsBtn(tr('ux.tide_view_one',{cap:fmtG(singleCap)}),'tideView',{v:'link'},view==='link'?'sun sm':'ghost sm')}</div>`:'';
  const singlePeak=Math.max(...singleCurve);
  const l2Note=multi&&view==='link'&&singleCap>0&&singlePeak>=singleCap*0.98&&cor.u<0.85?`<p class="hub-meta">${tr('ux.tide_l2_headroom',{p:pct(cor.u),cap:fmtG(cor.cap)})}</p>`:'';
  const title=multi?(view==='corridor'?tr('ux.tide_peak_cor',{n:cor.count}):tr('ux.tide_peak_one')):tr('ops.map.today_s_peak');
  return `<div class="hub-span">
    <div class="hub-row"><strong>${title} · ${when} UTC (${locWhen} ${tzLbl})</strong><span>${fmtG(peak)}${cap>0?` / ${fmtG(cap)}${pctTxt}`:''}</span></div>
    ${viewBar}
    ${duplexMeters(l,cap,dirs,hours)}
    ${tideCompact(l,curve,cap)}
    ${l2Note}
    <div class="hub-actions">
      ${duplexActions(l,dirs,market)}
      ${toggle('ledger',tr('ops.accounts.title'))}
      ${toggle('compare',tr('ops.map.tomorrow_s_plan'))}
      ${market?toggle('trade',tr('ops.map.lease_sell')):''}
      ${toggle('priority',tr('ops.map.timed_qos'))}
      ${opsBtn(tr('ops.map.tide_map'),'tideMap',{id:l.id},'sm ghost')}
    </div>
    ${form?hubSheet(form):''}</div>`;
}
Object.assign(ACT,{
  hubPanel:({id,city,part,contract,reveal})=>{
    if(!opsOn()||!UI.started||S.lost)return;
    if(part!=='ledger'&&!hubUnlocked('tide'))return;
    const l=id&&S.links.find(l=>l.id===id),c=isCity(city)&&S.pops[city]?city:'';
    if(!l&&!c)return;
    if(!['ledger','compare','priority','trade','buy','build','clients','industry','china','cnPath','cnTrade','group'].includes(part))return;
    if(!$('modal').hidden){
      if(!$('modal').classList.contains('hub'))return;
      hubTravel('focus',{id,city:c});
    }else if(l&&(UI.sel?.type!=='link'||UI.sel.id!==id))ACT.selLink({id});
    else if(c&&(UI.sel?.type!=='city'||UI.sel.id!==c))ACT.focusCity({city:c});
    if(!reveal&&part===hubPanelTab()&&!contract){hubDrawPart('');return;}
    if(c){
      UI.tab='cust';
      if(['china','cnPath','cnTrade'].includes(part))hubTarget({tab:'china',city:c});
      if(part==='cnTrade'&&contract&&ocnTradeBuyer(c,contract)){
        Object.assign(ocnView(),{tradeNet:contract,tradeTo:null});
      }
      if(part==='group'&&!contract){
        const v=maView(),list=maSelection(c),p=list.find(x=>x.id===v.id)||list[0];
        if(p)Object.assign(v,{id:p.id,c,review:null});
      }
      if(part==='clients'){
        const rows=omLots(omRoutes(R,true)).filter(x=>x.v&&omClientCities(x).includes(c));
        const o=rows.find(x=>omClientKey(x)===contract)||rows.find(x=>!x.b)||rows[0];
        omView().clientTab='tender';
        if(o)omChooseLot(o);
      }
    }
    if(l&&part==='build'){
      hubDrawPart('');
      const el=$('panelBody').querySelector('[data-act="upLink"],[data-act="waveReview"],[data-act="addCh"],[data-act="upSys"],[data-act="openLink"]');
      if(el){el.scrollIntoView?.({block:'center'});el.focus({preventScroll:true});}
      else if(!chFrozen())openLinkModal(l.a,l.b);
      return;
    }
    if(l&&(part==='buy'||part==='trade')){
      const d=omView();d.k=edgeKey(l);
      if(part==='buy'){Object.assign(d,{side:'buy',prod:'burst',g:100,mark:100});part='trade';}
    }
    hubDrawPart(part);
    const sheet=$('panelBody').querySelector('.hub-sheet');
    if(sheet)sheet.scrollIntoView?.({block:'nearest'});
  }
});
