// Local buyers share the same quote from a map marker and the regional desk.
const OCN_TRADE_LIST=new Map();
function ocnTradeList(a){
  if(!OCN_AT.has(a))return [];
  if(!OCN_TRADE_LIST.has(a)){
    const ids=Object.keys(OCN_TRADE_KIND).concat(NETS.filter(n=>n.cn&&n.id.startsWith('idc')).map(n=>n.id));
    OCN_TRADE_LIST.set(a,ids.filter(id=>ocnTradeBuyer(a,id)));
  }
  return OCN_TRADE_LIST.get(a).filter(id=>!merged(id));
}
const ocnTradeName=id=>netName(id)+' · AS'+NET[id].asn;
const ocnTradeChoices=(a,id)=>{
  const sites=ocnSites().concat(NET[id].pops.filter(c=>!cnCity(c)&&cityOn(c)));
  const score=c=>(popUp(c)?0:1e6)+(hyper()&&!hsLive(c)?1e5:0)+kmBetween(a,c);
  return sites.filter(b=>ocnTradeEndpoint(a,b,id)&&(!hyper()||cnCity(b)&&own(HS_SITES,b)))
    .sort((x,y)=>score(x)-score(y));
};
function ocnTradeOffer({a,b,net,g,mark}){
  if(!opsOn()||!hubUnlocked('china')||!ocnTradeEndpoint(a,b,net)||merged(net)||
    !OCN_TRADE_SIZES.includes(g)||!OCN_TRADE_PRICE.includes(mark))return null;
  const p=ocnProfile(a),km=kmBetween(a,b),role=charter(),trust=txDeliveryTrust(net);
  const tariffs={global:128,boutique:205,broker:92,hyper:318},cycle=omQ(S.day);
  const seasonal=opsChinaDemand(a,ocnTradeKind({net}),S.day);
  const cap=Math.max(10,Math.floor(p.pool*(.03+.08*cmU(p.id,net+cycle))*seasonal));
  const street=Math.round((tariffs[role]+Math.min(km,9e3)*.032)*p.rate*Math.sqrt(seasonal));
  const rate=Math.round(street*mark/100),x={net,a,b,g,mark,rate,street,start:S.day,days:0,quality:0,profit:0};
  const rivals=opsCompetitors(a,b).filter(y=>!y.down&&y.balance.cash>0).sort((l,r)=>r.fit-l.fit);
  const rival=rivals[0],cut=omWar(rvEk(a,b))?.cut||rival?.cut||0;
  const ceiling=Math.round(street*clamp(1.06+(trust-.75)*.28-(rival?.fit||0)*.04-cut*.3,.9,1.16));
  const quote=ocnTradeTerms(x),room=ocnProvinceRoom(a),pin=ocnTradeWay(a,b);
  const node=c=>(R.nodeCap[c]||0)-(R.nodeLoad[c]||0);
  const slots=hyper()?ocnSlotN(x):0,port=net==='cgb'&&ocnPathAccess(a,R).get('cgb');
  const why=S.hub.cnTrade.deals.some(z=>ocnTradeId(z)===ocnTradeId(x))?tr('ops.trade.signed'):
    S.hub.cnTrade.deals.length>=32?tr('ops.war.full'):
    !ocnTradeReady(x)?hyper()?tr('ops.trade.cloud'):tr('ops.trade.endpoints'):
    slots&&hsSlotsUsed(b)+slots>hsSlots(b)?tr('ops.trade.slots'):
    !pin?tr('ops.trade.reach'):
    g>Math.min(cap,room)?tr('ops.trade.volume'):
    net==='cgb'&&(!port||port.cap-port.load<g)?tr('ops.trade.handoff'):
    Math.min(node(a),node(b))<g?tr('ops.trade.router'):
    rate>ceiling?tr('ops.trade.undercut'):
    quote.setup>S.cash?tr('ops.policy.cash'):'';
  const stamp=JSON.stringify([a,b,net,g,rate,mark,S.day,quote.setup,ceiling,pin]);
  return {x,quote,cap,room,rival,ceiling,slots,pin,stamp,why};
}
function ocnTradeDraft(v){
  const a=v.a,buyers=ocnTradeList(a);
  const net=buyers.includes(v.tradeNet)?v.tradeNet:buyers[0];
  if(!net)return null;
  const sites=ocnTradeChoices(a,net);
  const b=sites.includes(v.tradeTo)?v.tradeTo:sites[0];
  const g=OCN_TRADE_SIZES.includes(v.tradeG)?v.tradeG:40;
  const mark=OCN_TRADE_PRICE.includes(v.tradeMark)?v.tradeMark:100;
  return {net,buyers,sites,b,g,mark,offer:ocnTradeOffer({a,net,b,g,mark})};
}
function ocnTradeAct(action,d){
  if(!opsOn()||!hubUnlocked('china')||S.lost||!d)return false;
  const v=ocnView(),a=v.a;
  if(action==='cnTradeSelect'){
    const t=ocnTradeDraft(v);
    if(!t)return false;
    if(d.key==='net'&&t.buyers.includes(d.v)){v.tradeNet=d.v;v.tradeTo=null;}
    if(d.key==='to'&&t.sites.includes(d.v))v.tradeTo=d.v;
    if(d.key==='g'&&OCN_TRADE_SIZES.includes(+d.v))v.tradeG=+d.v;
    if(d.key==='mark'&&OCN_TRADE_PRICE.includes(+d.v))v.tradeMark=+d.v;
    return false;
  }
  if(action==='cnTradeRoute'){
    const q=ocnTradeDraft(v)?.offer;
    if(!q||d.stamp!==q.stamp||!popUp(a)||!cnOk()||chFrozen())return false;
    openLinkModal(a,q.x.b);
    return 'map';
  }
  if(action!=='cnTradeSign'||chFrozen()||!OCN_AT.has(a))return false;
  const q=ocnTradeDraft(v)?.offer;
  if(!q||q.why||d.stamp!==q.stamp||!spend(q.quote.setup))return false;
  q.x.profit=-q.quote.setup;S.hub.cnTrade.deals.push(q.x);
  return true;
}
function ocnTradeBook(c){
  const rows=S.hub.cnTrade.deals.filter(x=>ocnKey(x.a)===ocnKey(c));
  const active=rows.map(x=>{
    const q=ocnTradeResult(x,R);
    return `<article class="hub-item">
      <b>${esc(ocnTradeName(x.net))}</b>
      ${hubKv(esc(ocnRouteLabel(x)),fmtG(x.g)+' · '+pct(q.quality))}
      ${hubKv(dateStr(x.start+OCN_TERM),hubMo(q.income-q.cost))}
      <div class="hub-actions">${opsBtn('📍 '+esc(cityName(x.b)),'focus',{city:x.b},'ghost sm')}
        ${opsBtn(tr('ops.map.tide_map'),'tideMap',{city:x.a},'ghost sm')}</div></article>`;
  }).join('');
  const closed=S.hub.cnTrade.history.filter(x=>ocnKey(x.a)===ocnKey(c));
  return active+(closed.length?`<details><summary>${tr('ops.trade.closed')}</summary>
    ${closed.map(x=>hubKv(esc(netName(x.net))+' · '+dateStr(x.end),pct(x.quality)+' · '+fmt$(x.profit))).join('')}</details>`:'');
}
function ocnTradePanel(v){
  const a=v.a,t=ocnTradeDraft(v);
  if(!t)return '';
  const {net,buyers,sites,b,g,mark,offer:o}=t;
  const select=(k,label,rows,val)=>opsSelect(label,'cnTradeSelect',{key:k},rows,val);
  const territory=OCN_AT.get(a);
  const prov=net==='cgb'&&NETS.find(n=>n.cn&&n.up?.includes('cgb')&&territory.cities.includes(n.pops[0]));
  const label=net==='mdv'?ocnTradeName('mds'):prov?ocnTradeName(prov.id):cityName(a);
  const card=`<h3>${tr('ops.trade.local')}</h3>
    ${select('net',tr('ops.trade.buyer'),buyers.map(n=>[n,ocnTradeName(n)]),net)}
    <div class="hub-meta">${esc(label)} → ${esc(netName(net))} · ${tr('ops.client.trust')} ${pct(txDeliveryTrust(net))}</div>`;
  if(!o)return `<section class="hub-card">${card}<p>${tr('ops.trade.endpoints')}</p>${ocnTradeBook(a)}</section>`;
  const {quote:q}=o,port={k:'p',id:net,c:a};
  return `<section class="hub-card trade-cn">${card}
    ${select('to',tr('ops.trade.delivery'),sites.map(c=>[c,(S.pops[c]?'● ':'')+cityName(c)]),b)}
    <div class="hub-meta">${cnCity(b)?tr('ops.trade.domestic'):tr('ops.trade.private')} · ${OCN_TERM}${tr('ops.map.days')}</div>
    ${o.pin?.length?hubKv('L2',hubPath(o.pin)):''}
    ${hubKv(tr('ops.trade.left'),fmtG(o.cap)+' / '+fmtG(o.room))}
    ${hubKv(o.rival?esc(o.rival.name):tr('ops.sale.price'),omRate(o.ceiling))}
    <div class="hub-actions">${select('g',tr('common.capacity'),OCN_TRADE_SIZES.map(g=>[g,fmtG(g)]),g)}
      ${select('mark',tr('ops.client.price'),OCN_TRADE_PRICE.map(n=>[n,n+'%']),mark)}</div>
    ${hubKv(omRate(o.x.rate),hubMo(Math.round(q.gross*(1-q.share)-q.cost)))}
    ${q.ms?hubKv(tr('ops.client.lat'),q.ms+' ms'):''}
    ${o.slots?hubKv(tr('ops.trade.share'),pct(q.share)+' · '+o.slots):''}
    ${o.why?`<p class="hub-meta">${esc(o.why)}</p>`:''}
    <div class="hub-actions">${opsBtn(tr('ops.trade.sign')+' '+fmt$(q.setup),'cnTradeSign',{stamp:o.stamp},'pink sm',!!o.why)}
      ${opsBtn('📍 '+esc(cityName(b)),'focus',{city:b},'ghost sm')}
      ${!o.pin&&cnOk()&&popUp(a)?opsBtn(tr('find.link_from_city',{city:esc(cityName(a))}),'cnTradeRoute',{stamp:o.stamp},'sm',!!chFrozen()):''}
      ${net==='cgb'&&procValid(port)?opsBtn(tr('proc.title')+' · PNI','purchase',{city:a,kind:'p',a:port},'ghost sm'):''}</div>
    ${ocnTradeBook(a)}</section>`;
}
