/* ---------- the Networks tab of the left panel ----------
   Three hundred networks late in a game: a search box and type chips find one, rows are one compact header each, and
   the blurb, the price and the buttons that jump to your connections show for the one row you opened (or the one
   network in focus). View state only (UI.nlQ, UI.nlT, UI.nlOpen), never saved. */
// A network's peering policy as a tag, in the player's language (the id itself is English).
const NPOL_L={open:N_('fedplay.pol_open'),selective:N_('fedplay.pol_selective'),restrictive:N_('fedplay.pol_restrictive'),paid:N_('common.paid_policy')},npolL=p=>NPOL_L[p]?tr(NPOL_L[p]):p;
const netQuery=q=>(q||'').trim().toLowerCase().replace(/^as\s*(?=\d)/,'');
const nlQ=()=>netQuery(UI.nlQ);
// Premium and international ASNs share a carrier row with the domestic backbone.
const NL_ALIASES={
  abc:'阿里云 中国 淘宝',ali:'阿里云 国际',axv:'axivora 204539',bdc:'抖音国际版',bil:'b站 哔哩哔哩 bilibili',byd:'百度云',cer:'中国教育和科研计算机网',
  cgl:'compute global 牛津校长 9515',cm2:'cmin2 58807 移动国际',cmb:'cmnet 9808 中国移动',cmi:'移动国际 cmi 58453',
  cn2:'cn2 gia 4809 电信cn2',cnt:'中信网络 17622',cqb:'重庆广电 重庆有线',csn:'中科院',ctc:'chinanet 163 4134 中国电信',
  ctcp:'中信国际电讯 cpc 9931',ctg:'电信国际 ctg ctgnet 23764',ctt:'铁通 中国铁通 中移铁通',cug:'联通国际 cug 10099',
  cui:'cuii 9929 a网 联通a网',cun:'china169 4837 中国联通',dhm:'dahuamao 宁波大花猫 大花猫 139317',
  fdr:'方正宽带 方正',gdcn:'广东广电 珠江数码',gds:'万国数据 gds',geh:'北京歌华 歌华有线',gwb:'鹏博士 长城宽带',
  hwc:'华为云 中国',hwi:'华为云 全球',iqy:'爱奇艺 iqiyi',jdc:'京东 京东云 jd',jsc:'江苏广电 江苏有线 jsbc',
  ksc:'金山云 小米 kingsoft',ktn:'kevin tan 204535',kua:'快手 kuaishou',lcy:'locyan 乐青 乐青网络 204211',
  lly:'lily 203236',lps:'lapis lapisnetwork 65421',mds:'moedove sha 萌鸽上海 198304',mdv:'moedove 萌鸽 44324 oracle',
  mtn:'美团 点评 meituan',ntes:'网易 网易云 netease',nyl:'nyanloli 207529',ocn:'上海东方有线 东方有线 ocn',
  pa7:'pa733 214963',pma:'poema 203472',qfl:'qflink 199310',sna:'新浪 微博 weibo sina',snk:'sunoaki 47778',
  tcs:'腾讯云 中国 微信',tgi:'腾讯云 国际',tpw:'深圳天威 天威视讯 topway',vnt:'世纪互联 21vianet vnet',
  wjy:'wjy 62246',wsc:'网宿 网宿科技 chinanetcenter',wsu:'杭州华数 华数传媒 wasu',
  ...CN_REG_ALIAS
};
const netAliases=n=>n.fed?'':[(NET_ZH[n.id]||''),NL_ALIASES[n.id],n.premName].join(' ').toLowerCase();
function nlHit(n,query){const q=netQuery(query);
  return n.name.toLowerCase().includes(q)||!!(n.asn&&String(n.asn).startsWith(q))||netAliases(n).includes(q);}
// Wholesale: a network that buys transit from you says so on its row and first in its details; its customer rows lead here.
const txTag=id=>txCust(id)?` <span class="tag st on">${tr('transit_market.your_customer')}</span>`:'';
function txSince(id){const b=txCust(id);return b?`<p class="meta">🤝 <b>${tr('transit_market.your_transit_customer_since',{date:dateStr(b.since||0)})}</b><br>${esc(cityName(b.city))} · ${bTerms(b)}</p>`:'';}
/* Wholesale: how a network sees you (45-net-ledger.js): its personality, its mood, a grudge, and, for one that buys
   transit, what it pays and to whom and what would win it (a price under its loyalty, never above what it pays, as
   txBuys() has it; or peering). */
const TX_MW=[[50,N_('net_ledger.m_fond')],[15,N_('net_ledger.m_warm')],[-14,N_('net_ledger.m_neutral')],[-49,N_('net_ledger.m_cool')],[-100,N_('net_ledger.m_hostile')]];
const TX_GWL={dep:N_('net_ledger.g_dep'),hike:N_('net_ledger.g_hike'),ratio:N_('net_ledger.g_ratio'),vol:N_('net_ledger.g_vol'),fee:N_('net_ledger.g_fee'),push:N_('net_ledger.g_push')};
function txSees(n){if(!txOn()||!R||n.fed)return '';const id=n.id,P=txPers(id),md=txMd(id),g=txGrudge(id);
  let h=`<b>${tr(P.l)}</b>: ${tr(P.h)}<br>${tr('net_ledger.mood_line',{mood:tr(TX_MW.find(x=>md>=x[0])[1]),n:(md>0?'+':'')+md})}`;
  if(g)h+=`<br>${tr('net_ledger.grudge_until',{date:dateStr(g.gu),why:tr(TX_GWL[g.gw])})}`;h+=txNoticeL(n);
  const L=n.up&&n.up.length&&!txCust(id)?txLedger(n):null;h+=txPpSees(n,L||(!txCust(id)&&n.minPni>0?txLedger(n):null));// your terms (49-paid-peering.js)
  if(L){const u=L.up&&NET[L.up],v={price:txFmt(L.payB),bw:fmtG(L.buy)};h+=`<br>${u?tr('net_ledger.pays_to',{...v,net:esc(netName(u))}):tr('net_ledger.pays_far',v)}`;
    if(L.g.peer!=null&&L.g.peer>thrIn(id))h+=`<br>${tr('net_ledger.would_peer',{v:fmt$(L.peer)})}`;
    else if(txKind(n)){const w=L.payB*(1-Math.max(0,thrIn(id)));h+=`<br>${L.mine!=null?tr('net_ledger.would_buy_quote',{price:txFmt(w),mine:txFmt(L.mine)}):tr('net_ledger.would_buy',{price:txFmt(w)})}${L.fit?'':`<br>${tr('net_ledger.no_room',{city:cityName(L.c),bw:fmtG(L.buy)})}`}`;}}
  return `<p class="meta">🧭 <b>${tr('net_ledger.how_they_see_you')}</b><br>${h}</p>`;}
const txNetB=b=>b.type==='tcust'&&NET[b.net]?btn(tr('common.network_6974'),'netFocus',{id:b.net},'ghost sm'):'';
// Multi-tier upstream & downstream customer cone summary (1-hop direct + 2+ hop downstream-of-downstream).
function coneInfoHtml(n){
  if(!n||n.fed)return '';
  const parts=[];
  const {CONE,CONE_DIR,CONE_IND,CONE_DEPTH,ANC,up}=routeCones();
  const ups=(up(n)||[]).filter(u=>NET[u]);
  if(ups.length){
    const chain=ANC[n.id]&&ANC[n.id].length>ups.length?ups.map(u=>esc(netName(u))).join(', ')+' → '+ANC[n.id].filter(u=>!ups.includes(u)).slice(0,3).map(u=>esc(netName(u))).join(', '):ups.map(u=>esc(netName(u))).join(', ');
    parts.push(tr('networks_extra.upstream_chain',{chain}));
  }
  const dir=(CONE_DIR[n.id]||[]).length,ind=(CONE_IND[n.id]||[]).length,dep=CONE_DEPTH[n.id]||0;
  if(dir+ind>0){
    const cSh=CONE[n.id].reduce((a,id)=>a+netShare(id),0);
    parts.push(ind>0?tr('networks_extra.cone_multi',{tot:dir+ind,dir,ind,dep,p:(cSh*100).toFixed(1)}):tr('networks_extra.cone_direct',{dir,p:(cSh*100).toFixed(1)}));
  }
  return parts.length?`<div class="meta">${parts.join('<br>')}</div>`:'';
}
// Everything about one network below its header: what the old, long rows always showed.
function netMore(n,where,foc,out){const cu=!!txCust(n.id);// a customer: no peering advice, it buys from you
  const by=cu?null:R.cone[n.id]?coneCarrier(n.id):!R.nt[n.id]?coneVia(n.id):null;
  return `<div class="netd">${t1PeerLine(n,true)}${handoffChoice(n)}${txSince(n.id)}${txSees(n)}${txDepB(n)}${txAskNet(n)}${n.price?`<div class="meta">${tr('hud_and_panels.transit_price_gbps',{price:(txMul()*n.price*S.priceMul).toFixed(2)})}</div>`:''}<div class="meta">${esc(n.blurb)}</div>${coneInfoHtml(n)}${netRegPolSummary(n)}${netWhere(n,where)}${hsPeerSection(n)}${!R.nt[n.id]?`<p class="why">${esc(offTransitHint(n.id,null,false))}</p>`:''}${by?`<p class="meta">${R.cone[n.id]?tr('hud_and_panels.reached_through_the_customer_cone_of',{net:esc(netName(by))}):tr('hud_and_panels.buys_transit_from_net_peer_with',{net:esc(netName(by))})}</p>`:''}${cu?'':meetLine(n,foc?24:4)}</div>`;}
// A cloud shows its actual destination mix, including optional CDN origin delivery (#486).
let NSH_R=null,NSH_T=0;
function netShare(id){if(!hyper()){const ps=S&&S.pops?Object.keys(S.pops):[];return ps.length&&ps.every(cnCity)?NSH_CN[id]||0:NSH[id]||0;}if(NSH_R!==R){NSH_R=R;NSH_T=0;for(const k in R.demTo)NSH_T+=R.demTo[k]||0;}return NSH_T>0?(R.demTo[id]||0)/NSH_T:0;}
function duplexCaches(){
  const cached=new Set();
  for(const x of S.caches)if(!cached.has(x.net)&&popUp(x.city)&&!siteDown(x.city,x.site||'a')&&cacheOkAt(NET[x.net],x.city))cached.add(x.net);
  return cached;
}
function netRow(n,where,foc,out,cached=duplexCaches()){const open=!!foc||UI.nlOpen===n.id;
  const share=netShare(n.id)*100,percent=share>0&&share<0.05?'&lt;0.1':share.toFixed(1);
  const head=`${logo(n)}<span class="grow"><span class="nm">${esc(netName(n))} <span class="meta">AS${n.asn}</span></span><span class="meta"><span class="tag ${n.type}">${TYPE_L[n.type]}</span> <span class="tag ${n.pol}">${npolL(n.pol)}</span> · ${tr('hud_and_panels.p_of_traffic',{p:percent})}${txTag(n.id)}</span><span class="pchips">${duplexVia(n,open,cached)}</span></span>`;
  return `<div class="row netr${open?' open':''}">${foc?`<div class="neth">${head}</div>`:`<button class="neth" data-act="nlOpen" data-args="${esc(JSON.stringify({id:n.id}))}" aria-expanded="${open}">${head}<span class="nchev" aria-hidden="true">${open?'▾':'▸'}</span></button>`}${open?netMore(n,where,foc,out):''}</div>`;}
function netsTab(){let h=duplexReach();
  // The introduction is for new players: with a few POPs it only pushes the search box down.
  if(Object.keys(S.pops).length<4)h+=`<p class="lead">${tr('hud_and_panels.every_network_on_the_map_traffic')}</p>`;
  // A new network reaches nobody: a list of red "Not reached" says what, this says how.
  if(!(R.reach>0))h+=`<p class="lead">${tr('hud_and_panels.you_reach_nobody_yet')}</p>`;
  const where=netWhereIdx(),tl=NETS.filter(n=>n.tail),tlOn=tl.filter(n=>where(n.id).some(x=>x[2]==='ix')).length;
  const foc=UI.netFocus&&NET[UI.netFocus]?NET[UI.netFocus]:null,out=!foc&&UI.nf==='out';
  const q=foc?'':nlQ(),ty=foc||!TYPE_L[UI.nlT]?'':UI.nlT;
  const cached=duplexCaches();
  const route=!foc&&own(DP_ROUTES,UI.nf)?UI.nf:'',counts={missing:0,ipt:0,cone:0,direct:0};
  const pool=(foc?[foc]:NETS).filter(n=>!n.fed&&(!ty||n.type===ty)&&(!q||nlHit(n,q)));
  for(const n of pool)counts[duplexRoute(n.id,cached)]++;
  const filter=foc?'':`<label class="dp-route">${tr('duplex.route')}
    <select data-chg="netFilter"><option value="all">${tr('common.all_networks')}</option>
    <option value="out"${out?' selected':''}>${tr('hud_and_panels.out_of_reach_without_transit_n',{n:pool.filter(ntMissing).length})}</option>
    ${Object.keys(DP_ROUTES).map(k=>`<option value="${k}"${k===route?' selected':''}>${tr(DP_ROUTES[k])} · ${counts[k]}</option>`).join('')}</select></label>`;
  h+=`<div class="netf nlf"><input type="search" id="nlQ" class="t" value="${esc(UI.nlQ||'')}" maxlength="40" autocomplete="off" placeholder="${esc(tr('net_filter.find_a_network'))}" aria-label="${esc(tr('net_filter.find_a_network'))}">
  <div class="btns">${foc?btn(tr('common.all_networks'),'netFilter',{f:'all'},'ghost sm'):filter}</div>
  <div class="btns nlt">${Object.keys(TYPE_L).map(k=>`<button class="b sm ${ty===k?'green':'ghost'}" data-act="nlType" data-args='{"t":"${k}"}' aria-pressed="${ty===k}">${TYPE_L[k]}</button>`).join('')}${q||ty?btn(tr('net_filter.clear'),'nlClear',{},'ghost sm'):''}</div></div>`;
  // Finding a network comes first; the peering policy is one line under the filters, its choices behind Change.
  if(Object.keys(S.ixp).length||ppol()!=='open')h+=pdeskCard();
  if(S.fed)h+=fedPlayCard();
  {const nc=connsN();if(nc)h+=`<div class="btns" style="margin:6px 0 8px">${btn(tr('hud_and_panels.all_connections_n',{n:nc}),'connOpen',{},'pink sm')}</div>`;}
  // A search looks through the long tail too, open or not. Shown a page at a time: three hundred rows of buttons are slow.
  const nl=pool.filter(n=>route?duplexRoute(n.id,cached)===route:out?ntMissing(n):!n.tail||UI.tailOpen||foc||q);
  if(out||route)nl.sort((a,b)=>NSH[b.id]-NSH[a.id]);
  if(!nl.length)h+=q||ty||route?netNone():out?`<p class="empty">${tr('hud_and_panels.nothing_every_network_is_reachable')}</p>`:'';
  for(const n of nl.slice(0,listN('nets')))h+=netRow(n,where,foc,out,cached);
  h+=listMore('nets',nl.length,n=>trn('hud_and_panels.n_more_networks',n));
  if(!foc&&!out&&!route&&!q&&(!ty||tl.some(n=>n.type===ty)))h+=`<div class="row"><div class="grow"><div class="nm">${tr('hud_and_panels.the_long_tail')} <span class="meta">${tr('hud_and_panels.n_small_networks',{n:tl.length})}</span></div><div class="meta">${tr('hud_and_panels.p_of_traffic_between_them_scattered',{p:(tl.reduce((a,n)=>a+netShare(n.id),0)*100).toFixed(1),n:tlOn})}</div></div>${foldB(UI.tailOpen?tr('common.hide'):tr('common.show'),'tailTog',{},UI.tailOpen,'ghost sm',tr('hud_and_panels.the_long_tail'))}</div>`;
  return h;}
// Typing redraws the list. The morph swaps an input whose value changed, so the new box gets the focus and the caret back.
document.addEventListener('input',e=>{if(e.target.id!=='nlQ'||!S)return;const at=e.target.selectionStart;ACT.nlFind({q:e.target.value});
  const n=$('nlQ');if(n&&n!==e.target){n.focus();try{n.setSelectionRange(at,at);}catch(err){}}});
