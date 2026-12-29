// A failed order can lead directly to its market or origin settings.
function hsPeerAction(n){
  if(!hyper()||!S.hs)return '';
  if(hsOriginEligible(n))return btn(tr('hs_peer.origin'),'netFocus',{id:n.id},'ghost sm');
  const m=hsPeerMarket(n);
  return m?hsMarketButton(m):'';
}
const hsMarketButton=m=>btn(esc(cityName(m.main))+' · '+tr('common.open'),'hsNocGo',{city:m.main},'ghost sm');
function hsPeerSection(n){
  if(!hyper()||!S.hs||n.fed||n.pol!=='selective'||merged(n.id))return '';
  const isCdn=hsOriginEligible(n),m=isCdn?null:hsPeerMarket(n);
  if(!m&&!isCdn)return '';
  const dem=R.demTo[n.id]||0,P=netPolAt(n),ix=peerThreshold(n.id,'ix',P),pni=peerThreshold(n.id,'pni',P);
  const volume=g=>esc(peerVolume(g,[ix,pni]));
  const target=tr('hs_peer.target',{dem:volume(dem),ix:fmtG(ix),pni:fmtG(pni)});
  let title,body,action,detail='';
  if(isCdn){
    const active=!!S.hs.origins?.includes(n.id),base=R.hs?.originBase||0;
    title=tr('hs_peer.origin');
    body=tr('hs_peer.origin_body',{p:HS_ORIGIN_PCT})+
      (active?'':' <b>'+tr('hs_peer.forecast',{flow:volume(base*HS_ORIGIN_PCT/100)})+'</b>');
    const split=tr('hs_peer.origin_flow',{base:fmtG(base),flow:volume(dem)});
    detail=base<=0?`<div class="meta">${tr('hs_peer.scope')}</div>`:`<details class="meta"><summary>${tr('common.details_name',{name:title})}</summary>${split} ${tr('hs_peer.scope')}</details>`;
    action=btn(active?tr('hs_peer.disable'):tr('hs_peer.enable'),'hsOrigin',{net:n.id,on:!active},active?'ghost sm':'sm',
      !active&&(S.hs.origins?.length||0)>=HS_ORIGIN_MAX,'',` aria-pressed="${active}"`);
  }else{
    if(peerMeets(dem,Math.max(ix,pni)))return '';
    const cc=m.cc,live=!!S.hs.cc[cc],market=esc(ccName(cc)),o=R.hs?.cc[cc];
    title=tr('hyper.users_in',{country:market});
    body=hsWhy(cc)||(!live?tr('hs_peer.market_hint',{market}):'')||hsResWhy(cc)||(live&&o&&!o.v?tr('hyper.launched_no_door'):'')||
      (live&&o?.short&&!o.home&&hsLive(m.main)&&!hsDoor(m.main)?tr('hyper.next_door',{city:esc(cityName(m.main))}):'')||
      tr('hs_peer.market_live',{market});
    action=hsMarketButton(m);
  }
  return `<div class="hs-peer">
    <div class="hs-peer-head"><b>${title}</b>${action}</div>
    <p>${body}</p><div class="meta">${target}</div>${detail}</div>`;
}
