/* ---------- traceroute and looking glass ---------- */
const slug=t=>String(t).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'x';
// The three ways a customer's circuit can be routed (RT in 90-sites-and-service.js), applied to the trace: follow the metrics,
// lowest latency, or the quietest links (one path; a scenic circuit may share the load between two).
const TR_MODES=['normal','fast','scenic'];
const trUtil=l=>{const c=capOf(l);return c>0?Math.max(0,((R.load&&R.load[l.id])||0)/c):0;};
// bh: a cut-off POP whose backhaul through orbit (R.pie.bh, as compute() routed it) the trace may take: only to or from that POP.
function trPaths(src,mode,bh,ip=false){
  const pops=Object.keys(S.pops).filter(popUp),rem=remoteCities(),cities=pops.concat(rem),si=CIDX[src],
    adj=new Array(CITIES.length),by={},EA=[],rules=ip&&teRules();
  for(const c of cities)adj[CIDX[c]]=[];
  const add=e=>{adj[e.ai].push([e.bi,e]);adj[e.bi].push([e.ai,e]);};
  // Use compute's city pairs and IGP metrics. Show a physical link that fills first on the chosen pair.
  for(const l of lpHops()){if(linkDown(l)||(ip&&l.l2Only)||!adj[CIDX[l.a]]||!adj[CIDX[l.b]])continue;
    const k=edgeKey(l);(by[k]||(by[k]=[])).push(l);}
  for(const k in by){
    const links=by[k],q=links.some(l=>l.met!==undefined)?pairLead(links,k):null,
      metric=(q?q.w:Math.min(...links.map(l=>linkW(l,k))))*(rules&&rules.avoid.has(k)?60:1);
    let l=links[0],best=Infinity,cap=0;
    for(const x of links){cap+=capOf(x);
      const w=(mode==='fast'?linkLat(x)+0.05:mode==='scenic'?metric*(1+10*trUtil(x)):metric)
        +(x.standby||q&&!q.first.includes(x)?1e-6:0);
      if(w<best){l=x;best=w;}}
    const e={a:l.a,b:l.b,ai:CIDX[l.a],bi:CIDX[l.b],l,links,cap,w:ip&&mode==='normal'?metric:best};
    EA.push(e);add(e);
  }
  const B=trBh(bh);if(B){const l={id:'pie:bh:'+B.city,a:B.city,b:B.land,bh:B};
    add({ai:CIDX[l.a],bi:CIDX[l.b],l,cap:B.cap,w:PIE_BH_W});}
  const dist={[src]:0},paths=[],raw=!ip||!cnCity(src)?dijkstra(adj,si,e=>e.w):null;
  const {IGWS,down}=ip?cnIpAnchors(pops,EA):{},plan=ip&&cnIpSearch(adj,IGWS,e=>e.w,v=>down.has(v));
  for(const c of cities){if(c===src)continue;const i=CIDX[c];
    if(ip&&(CN_MAINLAND[si]||CN_MAINLAND[i])){
      if(down.has(si)||down.has(i))continue;
      const r=plan.route(si,i);if(r.path){dist[c]=r.d;paths[i]=r.path;}
    }else if(raw.D[i]<Infinity)dist[c]=raw.D[i];}
  const path=dst=>{if(dist[dst]===undefined)return null;if(dst===src)return [];
    const i=CIDX[dst],walk=paths[i]||walkI(raw.P,si,i).path.reverse();let u=si;
    return walk.map(e=>{const from=CITIES[u].id;u=e.ai===u?e.bi:e.ai;return {l:e.l,from,to:CITIES[u].id};});};
  // Any live premium wave gives the pair its lower loss.
  const premium=h=>by[edgeKey(h.l)]?.some(l=>l.premium);
  return {dist,path,premium};
}
function trExits(net){const {CONE_S,ANC}=routeCones(),day=S.day,ev=S.ev,leak=ev.leak&&ev.leak.until>day?ev.leak.net:null,out=[];
  for(const x of S.caches)if(x.net===net&&cacheOkAt(NET[net],x.city)&&popUp(x.city)&&!siteDown(x.city,x.site||'a'))out.push({k:'c',rank:0,city:x.city,pref:'normal',lab:tr('common.name_cache',{name:cacheName(net)}),used:R.useCache[x.id]||0,cap:cacheG(x)});
  if(ev.rpki&&ev.rpki.until>day&&ev.rpki.nets.includes(net))return out;
  // A peer's customer cone (#85): one AS hop more, so tried after direct peering and before transit, as in compute().
  for(const p of S.pni)if(CONE_S[p.net].has(net)&&pniOn(p)&&(txOn()?txPniUse(p):!txDark(p.net))&&popUp(p.city)&&liveN(p.city,p.site,p.n))out.push({k:'p',rank:p.net===net?2:CONE_RANK,via:p.net===net?null:p.net,city:p.city,pref:p.pref||'normal',lab:tr('common.pni_with_net',{net:netName(p.net)}),used:R.usePni[p.id]||0,cap:liveCap(pniG(p),p.city,p.site,p.n)});
  for(const c in S.ixp){const ses=ixSessions(c),via=ses.has(net)?null:ANC[net].find(u=>ses.has(u))||null;if((ses.has(net)||via)&&(popUp(ixCity(c))||remoteCities().includes(ixCity(c)))&&!(ev.ixdown&&ev.ixdown[c]>day))out.push({k:'ix',rank:via?CONE_RANK:2,via,city:ixCity(c),id:c,pref:(S.ixPref&&S.ixPref[c])||'normal',lab:tr('common.ix_peering',{ix:ixName(c)}),used:R.useIx[c]||0,cap:ixCap(c)});}
  for(const t of S.transit)if(popUp(t.city)&&!(t.down>day)&&liveN(t.city,t.site,t.n)&&net!==leak&&!((ev.depeer>day||scnRule('spat'))&&t.net==='cog'&&net==='ggl'))out.push({k:'t',rank:3,city:t.city,pref:t.pref||'normal',carry:!!t.carry,lab:tr('traceroute.name_transit',{name:netName(t.net)}),tnet:t.net,prem:premOn(t),used:R.useT[t.id]||0,cap:liveCap(PORT[t.tier].g,t.city,t.site,t.n)});
  fedTrExits(net,out);
  if(txOn())txTrExits(net,out);
  if(scnRule('sender')&&NET[net].kr)return out.filter(e=>e.k==='c'||e.k==='p'&&!e.via);
  return out;}
// coneChain(peer,net): [peer, …, net], the shortest walk down customer links (the network's up lists, read backwards).
function coneChain(top,id){const {up}=routeCones(),prev={[id]:null},q=[id];while(q.length){const x=q.shift();if(x===top)break;for(const u of up(NET[x])||[])if(NET[u]&&!(u in prev)){prev[u]=x;q.push(u);}}
  if(!(top in prev))return [top,id];const out=[];for(let x=top;x!==null;x=prev[x])out.push(x);return out;}
// The backhaul of cut-off POP c, if it has one today.
const trBh=c=>c&&R&&R.pie&&R.pie.bh?R.pie.bh.find(b=>b.city===c&&b.cap>0)||null:null;
// Per-link packet loss fraction from optical degradation, MTU mismatch, or saturation.
function trLinkLoss(l){if(!l||l.bh)return 0;let p=0;const add=v=>{if(v>0)p=1-(1-p)*(1-clamp(v,0,1));};
  if(l.loss&&l.loss.until>S.day&&Number.isFinite(l.loss.f))add(1-clamp(l.loss.f,0.1,1));
  if(l.deg>S.day)add(0.15);
  const u=trUtil(l);if(u>=0.995)add(0.05);else if(u>=0.95)add(0.01);
  return p;}
const trPortLoss=e=>{if(!e||!(e.cap>0))return 0;const u=e.used/e.cap;return u>=0.995?0.08:u>=0.95?0.015:0;};
// Nearest licensed Mainland China International Gateway (IGW) for a carrier.
function cnCarrierIgw(city,cid){
  const g=CN_IGW_GROUP[cid]||cid;
  if(isCnIgw(city)&&(!['ctc','cun','cmb'].includes(g)||CN_IGW[city].includes(g)))return city;
  const igws=Object.keys(CN_IGW).filter(c=>['ctc','cun','cmb'].includes(g)?CN_IGW[c].includes(g):['pek','sha','gzh'].includes(c));
  const list=igws.length?igws:['pek','sha','gzh'];
  return list.reduce((a,c)=>kmBetween(city,c)<kmBetween(city,a)?c:a,list[0]);
}
const cnIgwIp=(cid,igw)=>{const pre={ctc:'202.97',ctg:'202.97',cn2:'59.43',cun:'219.158',cug:'219.158',cui:'218.105',cmb:'221.183',cmi:'223.120',cm2:'223.120',cer:'202.112',cnt:'202.108',ctcp:'203.192'}[cid]||'202.97';return `${pre}.${10+(hstr(igw)%220)}.${1+(hstr(cid+'|'+igw)%240)}`;};
const fmtLossPct=p=>`${(Math.round(clamp(p||0,0,1)*1000)/10).toFixed(1)}%`;
// Format traceroute rows into aligned plain text (for Copy/tests/API) and XSS-safe color-coded HTML (identical textContent).
function trFormat(head,rows){
  const eps=rows.map(r=>r.timeout?'* * *':`${r.host} (${r.addr})`);
  const w=Math.min(54,Math.max(28,...eps.map(s=>s.length)));
  const col=` #  ${'Host'.padEnd(w)}  ${'Loss%'.padStart(6)}  ${'RTT'.padStart(9)}`;
  const tLines=[head,col],hLines=[`<span class="tr-hd">${esc(head)}</span>`,`<span class="tr-col">${esc(col)}</span>`];
  rows.forEach((r,i)=>{
    const idx=String(r.n).padStart(2),ep=eps[i].padEnd(w),lp=fmtLossPct(r.loss).padStart(6),rt=(r.timeout?'*':`${r.rtt.toFixed(1)} ms`).padStart(9);
    const nt=r.note?`   ← ${r.note}`:'';
    tLines.push(`${idx}  ${ep}  ${lp}  ${rt}${nt}`);
    const lcls=r.timeout||r.loss>=0.15?'tr-bad':r.loss>0?'tr-warn':'tr-ok',ncls=r.timeout?'tr-bad':'tr-nt';
    hLines.push(`${idx}  ${r.timeout?`<span class="tr-bad">${esc(ep)}</span>`:esc(ep)}  <span class="${lcls}">${esc(lp)}</span>  ${r.timeout?`<span class="tr-bad">${esc(rt)}</span>`:esc(rt)}${r.note?`   <span class="${ncls}">← ${esc(r.note)}</span>`:''}`);
  });
  return {text:tLines.join('\n'),html:hLines.join('\n')};
}
function traceroute(src,to,mode){const {CONE_S,ANC,up}=routeCones();mode=TR_MODES.includes(mode)?mode:'normal';const bh=trBh(src)?src:to.city&&trBh(to.city)?to.city:null,P=trPaths(src,mode,bh,!!to.net),me=slug(S.name)+'.net',rows=[],ip=(a,b)=>`100.64.${a%250}.${b%250}`;let rtt=0.3,n=1,cumLoss=0;
  const addLoss=p=>{if(p>0)cumLoss=1-(1-cumLoss)*(1-clamp(p,0,1));};
  const hop=(host,addr,extra,note,hp=0)=>{rtt+=extra;addLoss(hp);rows.push({n:n++,host,addr,rtt,loss:cumLoss,note});};
  const timeout=(note='')=>{cumLoss=1;rows.push({n:n++,timeout:true,loss:1,note});};
  hop(`lo0.cr1.${src}.${me}`,ip(hstr(src),1),0,tr('traceroute.city_your_router',{city:cityName(src)}));
  // Through orbit: up at one dish, across space with lasers, down at the other, each hop's round trip as compute() priced it.
  let gfwP=0,gfwOn=false,gfwDone=false,lastIgw=null;
  const emitIgwGfw=(igw,cNet=null,extraMs=0.4,extraLoss=0)=>{
    lastIgw=igw;gfwDone=true;
    const lp=1-(1-extraLoss)*(1-gfwP);
    const host=cNet?`igw.${igw}.${slug(cNet.name)}.net`:`igw.${igw}.cn-gw.net`;
    const addr=cnIgwIp(cNet?cNet.id:'ctc',igw);
    const note=(cNet?tr('traceroute.cn_igw_carrier_hop',{net:netName(cNet),city:cityName(igw)}):tr('traceroute.cn_igw_hop',{city:cityName(igw)}))+' · GFW';
    hop(host,addr,extraMs,note,lp);
  };
  const hopDesc=l=>l.kind==='df'?tr('common.own_dark_fiber'):l.kind==='spec'?tr('spectrum.rented_from',{host:WAVECO[l.host]}):l.kind==='vxc'?tr('common.fabric_circuit'):l.kind==='lp'?tr('optical_grid.express_wave'):l.cable?CAB[l.cable].name:tr('common.terrestrial_wave');
  const walk=path=>{
    // When public IP crosses China's border on your backbone, GFW inspection happens at the Mainland China IGW (never at a foreign city like Taipei/Tokyo/HK).
    let gOutIdx=-2,gOutCity=null,gInIdx=-1;
    if(gfwOn&&!gfwDone){
      const bi=path.findIndex(h=>cnCity(h.from)!==cnCity(h.to));
      if(bi>=0){
        if(cnCity(path[bi].from)){
          let gi=-1;for(let i=bi-1;i>=0;i--)if(isCnIgw(path[i].to)){gi=i;break;}
          if(gi>=0){gOutIdx=gi;gOutCity=path[gi].to;}
          else if(isCnIgw(src)){gOutIdx=-1;gOutCity=src;}
          else{gOutIdx=bi-1;gOutCity=path[bi].from;}
        }else{
          let gi=-1;for(let i=bi;i<path.length;i++)if(isCnIgw(path[i].to)){gi=i;break;}
          gInIdx=gi>=0?gi:bi;
        }
      }
    }
    if(gOutIdx===-1&&gOutCity)emitIgwGfw(gOutCity);
    for(let i=0;i<path.length;i++){const h=path[i],l=h.l;if(l.bh){const b=l.bh,cr=CRUSTS[b.cr],e={bh:{city:b.city,land:b.land,cr:b.cr,las:b.las,km:b.km}};
      for(const x of pieBhHops(e,h.from===b.city)){const ms=x.ms*2+0.05;if(x.k==='up')hop(`dish.${x.city}.${me}`,ip(hstr(x.city),5),ms,tr('traceroute.sky_up',{city:cityName(x.city),crust:tr(cr.n)}));
        else if(x.k==='las')hop(`laser.${b.cr}.${me}`,`10.255.${hstr(b.cr)%250}.${(x.km|0)%250}`,ms,tr('traceroute.sky_laser',{km:Math.round(x.km).toLocaleString()}));
        else hop(`dish.${x.city}.${me}`,ip(hstr(x.city),6),ms,tr('traceroute.sky_down',{city:cityName(x.city)}));}
      if(i===gOutIdx&&gOutCity)emitIgwGfw(gOutCity);
      else if(i===gInIdx)emitIgwGfw(h.to);
      continue;}
      const lp=trLinkLoss(l),lat=linkLat(l)*2+0.15;
      if(i===gInIdx){
        emitIgwGfw(h.to,null,lat,lp);
        hop(`ae${1+hstr(l.id)%9}.cr1.${h.to}.${me}`,ip(hstr(h.to),2),0.4,`${cityName(h.to)} · ${hopDesc(l)} · ${capName(l)}`,0);
      }else{
        hop(`ae${1+hstr(l.id)%9}.cr1.${h.to}.${me}`,ip(hstr(h.to),2),lat,`${cityName(h.to)} · ${hopDesc(l)} · ${capName(l)}`,lp);
        if(i===gOutIdx&&gOutCity)emitIgwGfw(gOutCity);
      }}};
  if(to.city){const path=P.path(to.city),head=`traceroute to ${to.city}.${me} (${cityName(to.city)}), 30 hops max`;
    if(!path){timeout(tr('traceroute.no_working_path_between_these_pops'));const f=trFormat(head,rows);return {...f,why:tr('traceroute.no_path_every_route_between_these'),loss:1,rtt:null,hops:rows.length,ok:false};}
    walk(path);const bw=trBhWhy(bh,path),f=trFormat(head,rows);return {...f,why:bw+(S.te&&S.te.on?trn('traceroute.internal_path_over_n_link_chosen',path.length):trn('traceroute.internal_path_over_n_link_chosen_8620',path.length)),loss:cumLoss,rtt,hops:rows.length,ok:true};}
  const N=NET[to.net],ex=trExits(to.net).filter(e=>P.dist[e.city]!==undefined),head=`traceroute to www.${slug(N.name)}.example (${netName(N)}, AS${N.asn}) from ${cityName(src)}, 30 hops max`;
  if(!ex.length){timeout('');timeout(tr('traceroute.n_network_unreachable'));const f=trFormat(head,rows);return {...f,why:tr('traceroute.nothing_on_your_network_reaches_net',{net:netName(N),city:cityName(src)}),asPath:null,loss:1,rtt:null,hops:rows.length,ok:false};}
  // As in compute(): a carrier's own port (or its customers' carrier) goes before other transit, at this POP or anywhere when it
  // carries, except from a POP with a Prefer-marked transit port, where Prefer keeps the say.
  const hiHere=S.transit.some(t=>t.city===src&&t.pref==='high'&&popUp(t.city)&&!(t.down>S.day)&&liveN(t.city,t.site,t.n)),dtier=e=>hiHere||e.k!=='t'||e.pref==='low'?0:directTier(e.tnet,N.id);
  const rk=e=>{const r=e.pref==='low'?4:e.rank,t=dtier(e);return t&&(e.carry||e.city===src)?Math.min(r,DIRECT_RANK[t][e.carry?0:1]):r;};
  if(S.coldPeer&&Object.keys(S.coldPeer).length)hoPickCold(ex,NET_IDS.indexOf(N.id),true);
  ex.sort((a,b)=>rk(a)-rk(b)||(a.pref==='high'?0:1)-(b.pref==='high'?0:1)||P.dist[a.city]+(a.k==='ix'?PNI_TIE:0)-P.dist[b.city]-(b.k==='ix'?PNI_TIE:0));
  const e=ex.find(x=>x.used<x.cap*0.999)||ex[0],ep=P.path(e.city);
  // Mainland China to GFW-blocked services (Google, Meta, Netflix, etc.): reaches the International Gateway (IGW), then null-routed (* * *).
  if(cnCity(src)&&cnGfwBlocked(N.id)){
    let igw=null;
    if(!cnCity(e.city)){
      let gi=-1;for(let i=ep.length-1;i>=0;i--)if(isCnIgw(ep[i].to)){gi=i;break;}
      if(gi>=0){walk(ep.slice(0,gi+1));igw=ep[gi].to;}
      else if(isCnIgw(src)){igw=src;}
      else{const bi=ep.findIndex(h=>cnCity(h.from)&&!cnCity(h.to));if(bi>0)walk(ep.slice(0,bi));igw=bi>=0?ep[bi].from:src;}
      hop(`igw.${igw}.cn-gw.net`,cnIgwIp('ctc',igw),0.4,tr('traceroute.cn_igw_hop',{city:cityName(igw)}));
    }else{
      walk(ep);
      const pL=trPortLoss(e),cid=e.k==='t'?e.tnet:e.k==='p'?(e.via||N.id):'ctc',CNet=NET[cid]||NET.ctc;
      if(e.k==='t')hop(`be-${S.asn}.${e.city}.${slug(CNet.name)}.net`,`203.0.113.${hstr(e.city)%250}`,0.4,tr('traceroute.hand_off_to_net',{net:netName(CNet)}),pL);
      else if(e.k==='ix')hop(`${slug(ixName(e.city))}.peering.${e.city}`,`185.0.${hstr(e.city)%250}.${hstr(N.id)%250}`,0.3,tr('traceroute.across_the_ix_switch',{ix:ixName(e.city)}),pL);
      else if(e.k==='p')hop(`pni-${slug(CNet.name)}.${e.city}.${me}`,ip(hstr(N.id),3),0.2,tr('traceroute.private_cross_connect'),pL);
      igw=cnCarrierIgw(e.city,cid);
      const igwMs=igw!==e.city?linkLat({kind:'wave',a:e.city,b:igw,km:landKm(e.city,igw),sub:false})*2+0.3:0.4;
      hop(`igw.${igw}.${slug(CNet.name)}.net`,cnIgwIp(cid,igw),igwMs,tr('traceroute.cn_igw_carrier_hop',{net:netName(CNet),city:cityName(igw)}));
    }
    timeout(tr('traceroute.gfw_null_route',{net:netName(N)}));
    timeout('');
    const f=trFormat(head,rows);
    return {...f,why:tr('traceroute.gfw_blocked_why',{city:cityName(igw),net:netName(N)}),asPath:null,loss:1,rtt:null,hops:rows.length,ok:false,blocked:true};
  }
  const carrier=e.k==='p'?e.via||N.id:e.tnet,strict=S.ev.gfw>S.day;
  gfwP=gfwLoss(e.prem||e.k==='p'&&!e.tc&&!!(NET[carrier].cn||NET[carrier].cnGw),strict,carrier);
  if(ep.some(P.premium))gfwP=Math.min(gfwP,gfwLoss(true,strict));
  gfwOn=gfwCrosses(cnCity(src),cnCity(e.city),!!N.cn,e.k==='t'||!!e.via,ep.some(h=>cnCity(h.from)!==cnCity(h.to)),!!N.cnGw);
  walk(ep);
  const direct=e.k==='t'&&rk(e)<3?' '+(dtier(e)===1?tr('traceroute.the_carrier_s_own_port_beats_other',{net:netName(N)}):tr('traceroute.net_buys_transit_from_carrier_so_that',{net:netName(N),carrier:netName(e.tnet)})):'';
  const pLoss=trPortLoss(e);
  let asPath=[S.asn];
  const segMs=(a,b)=>{if(!CITY[a]||!CITY[b]||a===b)return 0;const sub=isSub(a,b),cabs=cablesFor(a,b);
    return cabs.length?Math.min(...cabs.map(c=>linkLat({kind:'wave',a,b,km:c.km,sub:true,cable:c.cid}))):linkLat({kind:'wave',a,b,km:sub?Math.round(kmBetween(a,b)*1.25):landKm(a,b),sub});};
  const pickFar=(fromC,cPops,dNet,offshoreOnly)=>{const NP0=trPops(dNet),NP1=(NP0&&NP0.length?NP0:[fromC]).filter(c=>(!isNoTransit(c)||c===fromC||dNet.cc==='KP')&&(!offshoreOnly||!cnCity(c)));
    const meet=cPops?NP1.filter(c=>cPops.includes(c)):[],big=!meet.length&&offshoreOnly?NP1.filter(c=>BIGC.includes(c)):[],
      cand=meet.length?meet:big.length?big:NP1.length?NP1:(NP0&&NP0.length?NP0:[fromC]);
    return cand.reduce((a,c)=>kmBetween(fromC,c)<kmBetween(fromC,a)?c:a,cand[0]);};
  if(e.k==='t'){const T=NET[e.tnet];asPath.push(T.asn);
    hop(`be-${S.asn}.${e.city}.${slug(T.name)}.net`,`203.0.113.${hstr(e.city)%250}`,0.4,tr('traceroute.hand_off_to_net',{net:netName(T)}),pLoss);
    if(T.id===N.id){
      if(gfwOn&&!gfwDone){const igw=cnCarrierIgw(e.city,T.id),igwMs=igw!==e.city?segMs(e.city,igw)*2+0.3:0.4;emitIgwGfw(igw,T,igwMs);}
    }else{
      const armId=cnCity(e.city)&&!N.cn?cnIntlArm(T.id,e.prem):null,ARM=armId&&NET[armId]||null;
      const eveLoss=realEco()&&N.type==='cdn'?txEve(T.id):0;
      if(ARM){
        // Mainland domestic transit (AS4134/4837/9808/17622) carries to its licensed IGW (GFW) and hands off to its international ASN before exiting abroad.
        const igw=cnCarrierIgw(e.city,T.id),igwMs=igw!==e.city?linkLat({kind:'wave',a:e.city,b:igw,km:landKm(e.city,igw),sub:false})*2+0.3:0.4;
        if(gfwOn&&!gfwDone)emitIgwGfw(igw,T,igwMs);
        else hop(`igw.${igw}.${slug(T.name)}.net`,cnIgwIp(T.id,igw),igwMs,tr('traceroute.cn_igw_carrier_hop',{net:netName(T),city:cityName(igw)}));
        if((up(T)||[]).includes(N.id)){
          const far=pickFar(igw,null,N,true);
          hop(`ae-2.core.${far}.${slug(N.name)}.net`,cnIgwIp(N.id,far),segMs(igw,far)*2+0.3,CITY[far]?tr('traceroute.net_carries_it_to_city',{net:netName(N),city:cityName(far)}):'');
        }else{
          asPath.push(ARM.asn);
          hop(`${slug(ARM.name)}-gw.${igw}.${slug(T.name)}.net`,cnIgwIp(ARM.id,igw),0.5,tr('traceroute.net_hands_it_to_to',{net:netName(T),to:netName(ARM)}));
          const far=pickFar(igw,(ARM.pops||[]).filter(c=>!cnCity(c)),N,true);
          hop(`ae-2.core.${far}.${slug(ARM.name)}.net`,`203.0.113.${(hstr(far)+7)%250}`,segMs(igw,far)*2+0.3,CITY[far]?tr('traceroute.net_carries_it_to_city',{net:netName(ARM),city:cityName(far)}):'');
          hop(`${slug(N.name)}-peer.${far}.${slug(ARM.name)}.net`,`198.51.100.${hstr(N.id)%250}`,0.4,tr('traceroute.net_hands_it_to_to',{net:netName(ARM),to:netName(N)}),eveLoss);
        }
      }else if(CONE_S[T.id].has(N.id)&&coneChain(T.id,N.id).length>2){
        // Multi-hop customer cone via transit (e.g. carrier -> China Broadnet AS7641 -> provincial Broadnet, or overseas T1 -> CTG/CUG/CMI -> CN domestic).
        const ch=coneChain(T.id,N.id),C1=NET[ch[1]],far=pickFar(e.city,T.pops,C1,!T.cn&&!C1.cn);
        hop(`ae-2.core.${far}.${slug(T.name)}.net`,`203.0.113.${(hstr(far)+7)%250}`,segMs(e.city,far)*2+0.3,CITY[far]?tr('traceroute.net_carries_it_to_city',{net:netName(T),city:cityName(far)}):'');
        if(!T.cn&&C1.cn&&gfwOn&&!gfwDone){
          const igw=cnCarrierIgw(far,C1.id);
          emitIgwGfw(igw,C1,segMs(far,igw)*2+0.4);
        }else{
          hop(`${slug(C1.name)}-cust.${far}.${slug(T.name)}.net`,`198.51.100.${hstr(C1.id)%250}`,0.4,tr('traceroute.net_hands_it_to_its_customer',{net:netName(T),to:netName(C1)}));
        }
        for(let i=1;i<ch.length-1;i++){const V=NET[ch[i]],C=NET[ch[i+1]];asPath.push(V.asn);
          if(!V.cn&&C.cn&&gfwOn&&!gfwDone){
            const igw=cnCarrierIgw(far,C.id);
            emitIgwGfw(igw,C,segMs(far,igw)*2+0.4);
          }else{
            const hopCity=lastIgw&&C.cn?lastIgw:far;
            hop(`${slug(C.name)}-cust.${hopCity}.${slug(V.name)}.net`,`198.51.100.${(hstr(V.id)+3+i)%250}`,1.2,tr('traceroute.net_hands_it_to_its_customer',{net:netName(V),to:netName(C)}));
          }}
      }else if(!T.cn&&!T.cnGw&&N.cn&&ANC[N.id].some(u=>NET[u]&&NET[u].cnGw)){
        // Overseas transit reaching a domestic Mainland China ASN hands off offshore to its Chinese international gateway ASN first.
        const gwId=ANC[N.id].find(u=>NET[u]&&NET[u].cnGw),GW=NET[gwId],ch=coneChain(gwId,N.id),far=pickFar(e.city,T.pops,GW,true);
        hop(`ae-2.core.${far}.${slug(T.name)}.net`,`203.0.113.${(hstr(far)+7)%250}`,segMs(e.city,far)*2+0.3,CITY[far]?tr('traceroute.net_carries_it_to_city',{net:netName(T),city:cityName(far)}):'');
        hop(`${slug(GW.name)}-peer.${far}.${slug(T.name)}.net`,`198.51.100.${hstr(GW.id)%250}`,0.4,tr('traceroute.net_hands_it_to_to',{net:netName(T),to:netName(GW)}));
        for(let i=0;i<ch.length-1;i++){const V=NET[ch[i]],C=NET[ch[i+1]];asPath.push(V.asn);
          if(!V.cn&&C.cn&&gfwOn&&!gfwDone){
            const igw=cnCarrierIgw(far,C.id);
            emitIgwGfw(igw,C,segMs(far,igw)*2+0.4);
          }else{
            const hopCity=lastIgw&&C.cn?lastIgw:far;
            hop(`${slug(C.name)}-cust.${hopCity}.${slug(V.name)}.net`,`198.51.100.${(hstr(V.id)+3+i)%250}`,1.2,tr('traceroute.net_hands_it_to_its_customer',{net:netName(V),to:netName(C)}));
          }}
      }else{
        const far=pickFar(e.city,T.pops,N,cnCity(e.city)&&!N.cn);
        let fromC=e.city;
        if(gfwOn&&!gfwDone&&cnCity(e.city)&&!N.cn){
          const igw=cnCarrierIgw(e.city,T.id),igwMs=igw!==e.city?linkLat({kind:'wave',a:e.city,b:igw,km:landKm(e.city,igw),sub:false})*2+0.3:0.4;
          emitIgwGfw(igw,T,igwMs);
          fromC=igw;
        }
        const ic=carrierIcBetween(T.id,N.id,e.city);
        const anc=ANC[N.id]||[],topId=anc.length?anc[anc.length-1]:null,ch=topId&&topId!==T.id&&NET[topId]?coneChain(topId,N.id):null;
        if(ic&&ic.kind==='detour'&&ic.via&&CITY[ic.via]){
          hop(`ae-9.detour.${ic.via}.${slug(T.name)}.net`,`203.0.113.${(hstr(ic.via)+19)%250}`,ic.ms*2,tr('ic.tr_detour',{carrier:netName(T),peer:netName(ic.peer),via:cityName(ic.via)}),ic.loss);
          fromC=ic.via;
        }
        const icCongLoss=ic&&ic.kind==='congested'?ic.loss:0,icCongMs=ic&&ic.kind==='congested'?ic.ms*2:0,icCongNote=ic&&ic.kind==='congested'?' · '+tr('ic.tr_congested',{carrier:netName(T),peer:netName(ic.peer)}):'';
        let endC=far;
        if(ch&&ch.length>=3){
          const TOP=NET[topId],farTop=pickFar(fromC,T.pops,TOP,cnCity(e.city)&&!TOP.cn);endC=farTop;
          hop(`ae-2.core.${farTop}.${slug(T.name)}.net`,`203.0.113.${(hstr(farTop)+7)%250}`,segMs(fromC,farTop)*2+0.3+icCongMs,CITY[farTop]?tr('traceroute.net_carries_it_to_city',{net:netName(T),city:cityName(farTop)})+icCongNote:icCongNote,icCongLoss);
          hop(`${slug(TOP.name)}-peer.${farTop}.${slug(T.name)}.net`,`198.51.100.${hstr(TOP.id)%250}`,0.4,tr('traceroute.net_hands_it_to_to',{net:netName(T),to:netName(TOP)}),eveLoss);
          for(let i=0;i<ch.length-1;i++){const V=NET[ch[i]],C=NET[ch[i+1]];asPath.push(V.asn);
            if(!V.cn&&C.cn&&gfwOn&&!gfwDone){const igw=cnCarrierIgw(farTop,C.id);emitIgwGfw(igw,C,segMs(farTop,igw)*2+0.4);}
            else hop(`${slug(C.name)}-cust.${lastIgw&&C.cn?lastIgw:farTop}.${slug(V.name)}.net`,`198.51.100.${(hstr(V.id)+5+i)%250}`,1.1,tr('traceroute.net_hands_it_to_its_customer',{net:netName(V),to:netName(C)}));}
        }else{
          hop(`ae-2.core.${far}.${slug(T.name)}.net`,`203.0.113.${(hstr(far)+7)%250}`,segMs(fromC,far)*2+0.3+icCongMs,CITY[far]?tr('traceroute.net_carries_it_to_city',{net:netName(T),city:cityName(far)})+icCongNote:icCongNote,icCongLoss);
          hop(`${slug(N.name)}-peer.${far}.${slug(T.name)}.net`,`198.51.100.${hstr(N.id)%250}`,0.4,tr('traceroute.net_hands_it_to_to',{net:netName(T),to:netName(N)}),eveLoss);
        }
        if(gfwOn&&!gfwDone){const gwNet=N.cn||N.cnGw?N:T,igw=cnCarrierIgw(endC,gwNet.id);emitIgwGfw(igw,gwNet,igw!==endC?segMs(endC,igw)*2+0.3:0.4);}
      }}}
  else if(e.k==='ix'){hop(`${slug(ixName(e.city))}.peering.${e.city}`,`185.0.${hstr(e.city)%250}.${hstr(N.id)%250}`,0.3,tr('traceroute.across_the_ix_switch',{ix:ixName(e.city)}),pLoss);
    if(gfwOn&&!gfwDone&&!e.via){const igw=cnCarrierIgw(e.city,N.id);emitIgwGfw(igw,N,igw!==e.city?segMs(e.city,igw)*2+0.3:0.4);}}
  else if(e.k==='p'){hop(`pni-${slug(NET[e.via||N.id].name)}.${e.city}.${me}`,ip(hstr(N.id),3),0.2,tr('traceroute.private_cross_connect'),pLoss);
    if(gfwOn&&!gfwDone&&!e.via){const igw=cnCarrierIgw(e.city,N.id);emitIgwGfw(igw,N,igw!==e.city?segMs(e.city,igw)*2+0.3:0.4);}}
  // Down the cone one customer at a time: the shortest chain of upstreams from the peer to the network, each AS on the path.
  if(e.via){
    const ch=coneChain(e.via,N.id),j=NET_IDS.indexOf(N.id),h=hoArrays(e.city,e.via,true);
    for(let i=0;i<ch.length-1;i++){
      const V=NET[ch[i]],C=NET[ch[i+1]];asPath.push(V.asn);
      // The cone already accounts for the journey to the handoff. Identify the
      // actual gateway AS here without adding the same long-haul leg again.
      if(gfwOn&&!gfwDone&&(V.cnGw||C.cnGw||i===ch.length-2)){
        const gateway=V.cnGw?V:C.cnGw?C:NET[e.via];
        emitIgwGfw(cnCarrierIgw(e.city,gateway.id),gateway);
      }
      const cCity=lastIgw&&C.cn?lastIgw:CITIES[h.to[j]]?.id||e.city;
      hop(`${slug(C.name)}-cust.${cCity}.${slug(V.name)}.net`,`198.51.100.${(hstr(V.id)+3)%250}`,
        1.2+(i===0?2*h.ms[j]:0),tr('traceroute.net_hands_it_to_its_customer',{net:netName(V),to:netName(C)}));
    }
  }
  else if(e.k==='c'){hop(`cache-${slug(N.name)}.${e.city}.${me}`,ip(hstr(N.id),4),0.1,tr('traceroute.embedded_cache_in_your_rack'),pLoss);}
  asPath.push(N.asn);if(e.k!=='c')hop(`www.${slug(N.name)}.example`,`198.51.100.${(hstr(N.id)+1)%250}`,0.5+(e.k==='t'?1:0.2),`${netName(N)}`);
  const order=e.tc?(e.via?tr('traceroute.a_transit_customer_s_customers_come'):tr('traceroute.a_transit_customer_s_port_beats')):e.via?tr('traceroute.a_peer_s_customers_come_after'):{c:tr('traceroute.caches_beat_pnis'),p:tr('traceroute.pnis_beat_ix_peering'),ix:tr('traceroute.ix_peering_beats_transit'),t:tr('traceroute.transit_is_the_last_resort')}[e.k];
  const cn=gfwOn?' '+tr('traceroute.crossing_the_great_firewall_here',{p:Math.round(gfwP*1000)/10}):'';
  const icWhy=e.k==='t'&&e.tnet!==N.id?(()=>{const ic=carrierIcBetween(e.tnet,N.id,e.city);return !ic?'':' '+(ic.kind==='detour'?tr('ic.tr_why_detour',{carrier:netName(e.tnet),peer:netName(ic.peer),via:cityName(ic.via),ms:ic.ms*2}):tr('ic.tr_why_congested',{carrier:netName(e.tnet),peer:netName(ic.peer),p:Math.round(ic.loss*100)}));})():'';
  const f=trFormat(head,rows);
  return {...f,why:`${trBhWhy(bh,ep)}${tr('traceroute.exit_exit_in_city',{exit:e.lab,city:cityName(e.city)})} ${tr('traceroute.rule_and_closer_exits_win_ties',{rule:order[0].toUpperCase()+order.slice(1)})}${e.pref!=='normal'&&!e.tc?tr('traceroute.this_one_is_set_to_mode',{mode:e.pref==='high'?tr('common.prefer'):tr('common.backup_only')}):''}${LANG==='zh'?'。':'.'}${direct}${e.used>=e.cap*0.999?' '+tr('traceroute.it_is_full_so_some_traffic'):''}${cn}${icWhy}`,asPath,loss:cumLoss,rtt,hops:rows.length,ok:true};}
// A note when the trace rode a cut-off POP's backhaul: why, and what orbit adds.
function trBhWhy(c,path){const b=trBh(c);return b&&path&&path.some(h=>h.l.bh)?tr('traceroute.bh_why',{city:cityName(c),dish:cityName(b.land),ms:pieMs(2*b.ms)})+' ':'';}
// A circuit riding orbit (R.pie.flows, kind 'c'): its hops as compute() routed them, fiber legs, up, across space and down.
const trSkyList=()=>R&&R.pie&&R.pie.flows?R.pie.flows.filter(f=>f.k==='c'&&f.hops&&f.hops.some(h=>h.k==='las')):[];
function trSky(id){const f=trSkyList().find(x=>x.id===id),b=f&&S.biz.find(x=>x.id===id);if(!f||!b)return null;const me=slug(S.name)+'.net',rows=[],ip=(a,c)=>`100.64.${a%250}.${c%250}`;let rtt=0.3,n=1;
  const hop=(host,addr,ms,note)=>{rtt+=ms;rows.push({n:n++,host,addr,rtt,loss:0,note});};
  const head=`traceroute to ${f.b}.${me} (${cityName(f.b)}) for ${b.name}, 30 hops max`;
  hop(`lo0.cr1.${f.a}.${me}`,ip(hstr(f.a),1),0,tr('traceroute.city_your_router',{city:cityName(f.a)}));
  // Round trip, as for the fiber hops: twice the one-way latency.
  for(const h of f.hops){const ms=h.ms*2+0.05,cr=h.cr&&CRUSTS[h.cr]?CRUSTS[h.cr]:null;
    if(h.k==='f')hop(`ae1.cr1.${h.city}.${me}`,ip(hstr(h.city),2),ms,cityName(h.city));
    else if(h.k==='up')hop(`dish.${h.city}.${me}`,ip(hstr(h.city),5),ms,tr('traceroute.sky_up',{city:cityName(h.city),crust:cr?tr(cr.n):''}));
    else if(h.k==='las')hop(`laser.${h.cr||'sky'}.${me}`,`10.255.${hstr(h.cr||'x')%250}.${(h.km|0)%250}`,ms,tr('traceroute.sky_laser',{km:Math.round(h.km).toLocaleString()}));
    else hop(`dish.${h.city}.${me}`,ip(hstr(h.city),6),ms,tr('traceroute.sky_down',{city:cityName(h.city)}));}
  const fm=pieFiberMs(f),fmt=trFormat(head,rows);
  return {...fmt,why:isFinite(fm)?tr('traceroute.sky_why',{o:pieMs(f.ms||0),f:pieMs(fm)}):tr('traceroute.sky_why_nofiber',{o:pieMs(f.ms||0)}),asPath:null,loss:0,rtt,hops:rows.length,ok:true};}
function traceModal(src,to,mode){const pops=Object.keys(S.pops).sort((a,b)=>cityName(a).localeCompare(cityName(b)));src=src&&S.pops[src]?src:UI.trFrom&&S.pops[UI.trFrom]?UI.trFrom:S.home&&S.pops[S.home]?S.home:pops[0];
  const nets=NETS.slice().sort((a,b)=>(cnCity(src)?(NSH_CN[b.id]||0)-(NSH_CN[a.id]||0):0)||b.share-a.share),t=to||UI.trTo||'net:ggl';UI.trFrom=src;UI.trTo=t;mode=TR_MODES.includes(mode)?mode:UI.trMode||'normal';UI.trMode=mode;
  const sky=trSkyList(),r=(t.startsWith('sky:')&&trSky(t.slice(4)))||(t.startsWith('net:')||t.startsWith('sky:')?traceroute(src,{net:t.startsWith('net:')?t.slice(4):'ggl'},mode):traceroute(src,{city:t.slice(5)},mode));
  const stTxt=r.blocked?tr('traceroute.status_gfw_blocked'):r.ok===false?tr('traceroute.status_unreachable'):tr('traceroute.status_reachable');
  const stCls=r.ok===false||r.blocked?'trs-bad':'trs-ok';
  const lsCls=(r.loss||0)>=0.15?'trs-bad':(r.loss||0)>0?'trs-warn':'trs-ok';
  openModal(`<div style="display:flex;align-items:center"><div><div class="eyebrow">${tr('common.looking_glass')}</div><h2 style="font-size:26px">${tr('common.traceroute')}</h2></div><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div>
  <div class="trsel"><label>${tr('common.from')} <select id="trFrom">${pops.map(c=>`<option value="${c}"${c===src?' selected':''}>${esc(cityName(c))}</option>`).join('')}</select></label>
  <label>${tr('common.to')} <select id="trTo"><optgroup label="${tr('common.networks')}">${nets.map(n=>`<option value="net:${n.id}"${t==='net:'+n.id?' selected':''}>${fedBot(n)}${esc(netName(n))} (AS${n.asn})</option>`).join('')}</optgroup><optgroup label="${tr('common.your_pops')}">${pops.filter(c=>c!==src).map(c=>`<option value="city:${c}"${t==='city:'+c?' selected':''}>${esc(cityName(c))}</option>`).join('')}</optgroup>${sky.length?`<optgroup label="${tr('traceroute.circuits_through_orbit')}">${sky.map(f=>{const b=S.biz.find(x=>x.id===f.id);return `<option value="sky:${esc(f.id)}"${t==='sky:'+f.id?' selected':''}>🛰️ ${esc(b?b.name:f.id)}</option>`;}).join('')}</optgroup>`:''}</select></label>${btn(tr('common.run'),'traceRun',{},'pink sm')}</div>
  <div class="btns"><span class="meta" style="align-self:center">${tr('common.route_4a2e')}</span>${TR_MODES.map(m=>segB(RT[m],'traceMode',{m},mode===m)).join('')}</div>
  ${mode!=='normal'?`<p class="note">${tr('traceroute.your_traffic_follows_the_metrics_this',{mode:RT[mode]})}</p>`:''}
  <div class="trsum"><span>${tr('traceroute.status_label')} <b class="${stCls}">${esc(stTxt)}</b></span><span>${tr('traceroute.hops_label')} <b>${r.hops||0}</b></span><span>${tr('traceroute.rtt_label')} <b>${r.rtt!=null?r.rtt.toFixed(1)+' ms':'*'}</b></span><span>${tr('traceroute.loss_label')} <b class="${lsCls}">${fmtLossPct(r.loss)}</b></span></div>
  <pre class="term">${r.html||esc(r.text)}</pre>${r.asPath?`<p class="meta">${tr('traceroute.as_path_path',{path:r.asPath.map(a=>'AS'+a).join(' → ')})}</p>`:''}<p class="note">${esc(r.why)}</p>
  <div class="btns">${btn(tr('common.copy'),'traceCopy',{},'ghost sm')}</div>`,'trace');UI.trText=r.text;}

