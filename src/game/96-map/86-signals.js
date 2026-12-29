// Group parallel spans and customer alerts at the same
// location and reuse markers on camera movement, so a tap stays on its button.
let HUB_SIGNALS=null;
function hubAlertList(){
  const market=S.hub.market,job=hubG().job,out=[],seen=new Set();
  const add=(city,part,label,l,contract)=>{
    const key=l?edgeKey(l):city;
    if(seen.has(key))return;
    seen.add(key);
    const {x,y}=CITY[city],p=l&&linkGeom(l);
    const pos=p?polyAt(p.pts,p.cum,.5):[x,y];
    out.push({pos,label,part,d:l?{part,id:l.id}:{part,city,contract}});
  };
  const trend=S.hub.world?.pending;
  if(trend)add(trend.a,'world',worldLabel(trend)+' · '+hubDate(trend.at),null,String(trend.n));
  const alert=hubPeakAlert();
  if(alert)add(alert.l.a,'compare',opsTideHH(alert.from%24)+' · '+pct(alert.peak),alert.l);
  if(job&&S.day>=job.next&&S.day-job.start<90){
    const target=job.rows.find(x=>x.at==null&&S.pops[x.c]);
    if(target)add(target.c,'group',tr('ops.map.migrate'));
  }
  const war=market.war;
  if(war&&war.end>S.day)for(const z of war.zones||[war]){
    const live=omWar(z.k);
    if(!live||live.choice)continue;
    const l=S.links.find(l=>edgeKey(l)===z.k&&!linkDown(l));
    if(l)add(l.a,'trade',tr('ops.map.price_cut')+' −'+pct(live.cut),l);
  }
  if(hubUnlocked('china')&&cnOk()){
    const n=S.hub.cnTrade,review=n.deals.find(x=>x.start+OCN_TERM-S.day<=7&&popUp(x.a));
    if(review)add(review.a,'cnTrade',netName(review.net)+' · '+fmtG(review.g),null,review.net);
    else if(S.day%30<7){
      const active=Object.keys(S.pops).filter(c=>OCN_AT.has(c)&&popUp(c));
      if(active.length>1)for(const c of active){
        if(seen.has(c)||ocnProvinceRoom(c)<10)continue;
        const buyers=ocnTradeList(c).filter(net=>net!=='mdv'&&net!=='cgb'&&
          !n.deals.some(x=>x.net===net&&ocnKey(x.a)===ocnKey(c)));
        if(!buyers.length)continue;
        const id=buyers[Math.floor(S.day/30)%buyers.length];
        add(c,'cnTrade',netName(id)+' · AS'+NET[id].asn,null,id);
        break;
      }
    }
  }
  // Local orders are tied to a specific buyer and city. A sale can also
  // open at any endpoint in the listing, leaving that handoff clickable.
  const sale=maOffers()[0];
  if(sale){
    const city=[sale.home,...sale.rows.map(x=>x.c)].find(c=>!seen.has(c));
    if(city)add(city,'group',tr('ops.ma.sale')+' · '+cityName(sale.home),null,sale.id);
  }
  if(hubUnlocked('clients')){
    const expanded=HUB_ATLAS?.layer==='clients',due=omStart(omTarget(S.day,market))-S.day<=7;
    const groups=new Map();
    for(const o of omLots(omRoutes(R,true))){
      if(o.locked||!o.v?.base||o.b||!o.pool||(!expanded&&!o.v.spare))continue;
      for(const [i,c] of omClientCities(o).entries()){
        if(!S.pops[c]||!popUp(c))continue;
        const demand=o.cityPool?.[i]||0;
        const rank=Math.min(o.v.spare,demand)*o.street*(o.old?2:1);
        if(demand&&(!groups.has(c)||groups.get(c).rank<rank))groups.set(c,{o,demand,rank});
      }
    }
    const clients=new Set();
    for(const [c,{o,demand}] of [...groups].sort((a,b)=>b[1].rank-a[1].rank)){
      const id=omClientKey(o);
      if((clients.has(id)&&!expanded)||seen.has(c))continue;
      clients.add(id);
      add(c,'clients',netName(o.net)+' · '+fmtG(demand),null,id);
      if(!expanded&&clients.size>=(due?2:1))break;
    }
  }
  return out;
}
function hubMapSignals(){
  const visible=opsOn()&&!maMapOn()&&UI.started&&!SPM&&!S.lost&&!TIDE_MAP&&!HUB_ATLAS?.h&&!pzOn();
  if(!visible){
    if(HUB_SIGNALS){HUB_SIGNALS.el.remove();HUB_SIGNALS=null;}
    return;
  }
  let m=HUB_SIGNALS;
  if(!m||m.s!==S){
    if(m)m.el.remove();
    const el=document.createElement('div');el.id='hubSignals';
    document.body.appendChild(el);m=HUB_SIGNALS={s:S,el};
  }
  if(m.r!==R||m.d!==S.day||m.layer!==HUB_ATLAS?.layer){
    m.layer=HUB_ATLAS?.layer;
    m.r=R;m.d=S.day;m.list=hubAlertList();m.last=null;
    const html=m.list.map(a=>btn(esc(a.label),'hubSignal',a.d,'sm signal-'+a.part,false,'',
      ` aria-label="${esc(a.label+' · '+(a.d.city?cityName(a.d.city):deskWaveRoute(S.links.find(l=>l.id===a.d.id))))}"`)).join('');
    if(m.html!==html){m.html=html;morph(m.el,html);}
  }
  if(!m.list.length)return;
  const key=[cam.x,cam.y,cam.z,CW,CH,!!UI.drag,UI.sel,UI.leftOpen];
  if(m.last&&key.every((k,i)=>k===m.last[i]))return;
  m.last=key;
  const phone=isPhone(),placed=[],max=phone?2:3;
  for(let i=0;i<m.list.length;i++){
    const {pos:[x,y]}=m.list[i],button=m.el.children[i],copy=Math.round((cam.x-x)/W);
    const [sx,sy]=toS(x,y,copy),py=sy-(m.list[i].d.city?46:31);
    const show=!UI.drag&&sx>=57&&sx<=CW-57&&py>92&&py<CH-90&&placed.length<max&&
      !placed.some(([px,y])=>Math.abs(px-sx)<117&&Math.abs(y-py)<48)&&!(phone&&(UI.leftOpen||UI.sel));
    button.hidden=!show;
    if(!show)continue;
    placed.push([sx,py]);
    button.style.left=Math.round(sx)+'px';button.style.top=Math.round(py)+'px';
  }
}
Object.assign(ACT,{
  hubSignal:d=>{
    if(!opsOn()||!HUB_SIGNALS||HUB_SIGNALS.s!==S||HUB_SIGNALS.r!==R)return;
    if(!HUB_SIGNALS.list.some(a=>a.d.part===d.part&&a.d.id===d.id&&a.d.city===d.city&&a.d.contract===d.contract))return;
    if(d.part==='world')return hubOpen({tab:'home'});
    if(d.part==='group'&&d.contract)return maOpen(d.contract,d.city);
    if(d.part==='trade'&&omView().side!=='sell')opsMarketAct('marketSide',{v:'sell'});
    ACT.hubPanel({...d,reveal:true});
  }
});
