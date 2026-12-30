// International handoffs keep their actual ASN, rate, term, premium flag and
// port id. A policy references a contract, never a synthetic pool of capacity.
const OCN_PATH_CLASSES=['home','video','game','office','update'];
const OCN_PATH_OUT={home:DUPLEX_TX.eye,video:.10,game:.44,office:DUPLEX_TX.dia,update:.17};
const OCN_PATH_PERIODS=['all','peak','off'];
const ocnPathPeak=h=>h>=11&&h<15; // 19:00–23:00 China Standard Time
const ocnPathKind=k=>k==='cache'||k==='short_video'?'video':k==='live'||k==='infer'?'game':
  k==='finance'||k==='fixed'?'office':k==='night'||k==='backup'||k==='ai'?'update':k;
const ocnPathKey=x=>x.a+'_'+x.kind;
const ocnPathArm=n=>CN_DOM_INTL[n]||n;
function ocnPathProduct(net,premium){
  const arm=ocnPathArm(net);
  if(arm==='cn2')return premium?'CN2 GIA':'CN2 GT';
  return ({ctg:'163',cug:'4837',cui:'9929',cmi:'CMI',cm2:'CMIN2'})[arm]||'';
}
function ocnPathCap(t){
  if(!popUp(t.city)||t.down>S.day)return 0;
  return Math.min(liveCap(PORT[t.tier].g,t.city,t.site,t.n)*lagF(t),teRules()?.cap[t.net]??Infinity);
}
function ocnPathPort(t){
  const family=CN_IGW_GROUP[t.net];
  if(!family||!ocnPathProduct(t.net,premOn(t))||!isCity(t.city)||!sellsAt(NET[t.net],t.city))return false;
  // Only a carrier's international arm can sell a public international
  // handoff. Domestic ports remain available for their original policy.
  return NET[t.net].cnGw&&(cnCity(t.city)?!!CN_IGW[t.city]?.includes(family):t.city==='hkg');
}
function ocnPathClean(raw,s){
  const n={rules:[],leases:[]},seen=new Set();
  const key=id=>journalKey(id)?id:'';
  if(Array.isArray(raw?.rules))for(const x of raw.rules.slice(0,OCN_AT.size*OCN_PATH_CLASSES.length)){
    if(!x||!OCN_AT.has(x.a)||!OCN_PATH_CLASSES.includes(x.kind)||!OCN_PATH_PERIODS.includes(x.period)||
      !key(x.out)||!key(x.back)||seen.has(ocnPathKey(x)))continue;
    seen.add(ocnPathKey(x));
    n.rules.push({a:x.a,kind:x.kind,period:x.period,out:x.out,back:x.back,
      alt:x.out===x.alt?'':key(x.alt),ret:x.back===x.ret?'':key(x.ret)});
  }
  if(Array.isArray(raw?.leases))for(const x of raw.leases.slice(0,31)){
    if(!x||!OCN_AT.has(x.a)||!Number.isInteger(x.start)||x.start<0||x.start>s.day||x.start+90<=s.day||
       ![10,40,100].includes(x.g)||!Array.isArray(x.hops)||!x.hops.length||x.hops.length>40||
       !x.hops.every(journalKey)||n.leases.some(q=>ocnKey(q.a)===ocnKey(x.a)))continue;
    n.leases.push({a:x.a,g:x.g,start:x.start,hops:x.hops.slice()});
  }
  return n;
}

// Four independent local networks. A shared port's unused capacity is divided
// only once. Relabelling a transit, an upstream or a dark IX creates no lane.
function ocnPathAccess(c,r){
  const lanes=new Map(OCN_ACCESS.map(id=>[id,{id,cap:0,load:0,headroom:0,via:new Set(),lat:0,loss:1,quality:0,fee:0}]));
  if(!popUp(c)||!cnOk()||!cnCity(c))return lanes;
  function add(id,cap,load,via,fee){
    const v=lanes.get(id);
    if(!v||!(cap>0))return;
    v.cap+=cap;v.load+=load||0;v.via.add(via);v.fee+=fee||0;
  }
  for(const t of S.transit)if(t.city===c&&lanes.has(t.net)&&!(t.down>S.day)&&liveN(c,t.site,t.n)&&sellsAt(NET[t.net],c)){
    const cap=ocnPathCap(t);
    add(t.net,cap,r.useT[t.id],'IP',transitMo(t,r.p95?.[t.id]||0,r.txc?.[txKey(t)]||null));
  }
  for(const p of S.pni)if(p.city===c&&lanes.has(p.net)&&pniOn(p)&&liveN(c,p.site,p.n)&&(txOn()?txPniUse(p):!txDark(p.net)))
    add(p.net,liveCap(pniG(p),c,p.site,p.n)*lagF(p)*(p.sacrif?.5:1),r.usePni[p.id],'PNI',pniMo(p,r.p95Pni[p.id]||0));
  for(const x of ixIdsIn(c))if(S.ixp[x]!==undefined&&!(S.ev.ixdown?.[x]>S.day)&&!isRemote(x)&&
    (S.myIx[x]?myIxLive(x):liveN(c,S.ixSite?.[x],S.ixn?.[x]))){
    const peers=ixSessions(x),n=peers.size;
    for(const id of OCN_ACCESS)if(peers.has(id))add(id,ixCap(x)/n,(r.useIx[x]||0)/n,'IX',ixMo(x)/n);
  }
  const router=Math.max(0,(r.nodeCap[c]||0)-(r.nodeLoad[c]||0));
  const spare=Array.from(lanes.values()).reduce((s,v)=>s+Math.max(0,v.cap-v.load),0);
  const share=Math.min(1,router/(spare||1));
  for(const v of lanes.values())if(v.cap){
    v.headroom=Math.max(0,v.cap-v.load)*share;
    const u=clamp(Math.max(v.load/v.cap,(r.nodeLoad[c]||0)/(r.nodeCap[c]||1)),0,1);
    const queue=Math.pow(clamp((u-.75)/.25,0,1),2);
    v.lat=(v.via.has('PNI')?.6:v.via.has('IX')?1:1.8)+queue*18;
    v.loss=.0002+queue*.08;
    v.quality=clamp(1-queue*.38,0,1);
  }
  return lanes;
}
const ocnPathEnough=(v,g)=>!!v&&v.headroom+1e-7>=Math.max(1,g*.1);
const ocnPathLines=(lanes,g=0)=>OCN_ACCESS.filter(id=>ocnPathEnough(lanes.get(id),g)).length;
const ocnPathTriple=(lanes,g=0)=>OCN_ACCESS.slice(0,3).every(id=>ocnPathEnough(lanes.get(id),g));
function ocnPathQoE(c,r,g=0){
  const lanes=ocnPathAccess(c,r),live=Array.from(lanes.values()).filter(v=>v.cap>0);
  const sf=clamp(sfOf(r,c)/.95,0,1);
  if(!live.length)return sf;
  return sf*Math.max(...live.map(v=>v.quality*Math.min(1,v.headroom/Math.max(1,g*.1))));
}
// The access tree is not a source of additional sessions. Provincial cable
// customers reach a carrier only after its Broadnet parent. An IDC can also
// buy transit over any of its published local upstreams.
function ocnPathLocal(c,lanes,r){
  const result=[];
  for(const n of NETS){
    if(!n.cn||!n.pops.includes(c)||!(n.id.startsWith('idc')||n.up?.includes('cgb')))continue;
    const provincial=n.up.includes('cgb');
    const upstream=provincial?['cgb']:n.up;
    let best=null;
    for(const id of upstream){
      const route=lanes.get(id);
      if(route?.cap&&(!best||route.quality>best.quality))best=route;
    }
    if(!provincial){
      const p=S.pni.find(x=>x.city===c&&x.net===n.id&&pniOn(x)&&liveN(c,x.site,x.n)&&(txOn()?txPniUse(x):!txDark(x.net)));
      const ix=ixIdsIn(c).find(x=>S.ixp[x]!==undefined&&!(S.ev.ixdown?.[x]>S.day)&&!isRemote(x)&&ixSessions(x).has(n.id)&&ixCap(x)>0);
      if(p||ix){
        const u=p?(r.usePni[p.id]||0)/(liveCap(pniG(p),c,p.site,p.n)*lagF(p)*(p.sacrif?.5:1)||1):(r.useIx[ix]||0)/ixCap(ix);
        const q=clamp((u-.8)/.2,0,1);
        best={id:p?'PNI':'IX',lat:.4+q*8,loss:.0001+q*.035,quality:1-q*.22};
      }
    }
    result.push({id:n.id,via:best?.id||'',lat:best?best.lat+(provincial?3:1):0,
      loss:best?best.loss+(provincial?.002:.0004):1,quality:best?.quality||0});
  }
  return result;
}

// A licensed Hong Kong private service books a specific physical L2 route.
// It never carries IP overflow, never deploys a cache and cannot export
// resident cloud data. Loss of a named hop stops billing the buyer.
const ocnPathLeaseId=a=>'iepl_'+a;
const ocnPathTerms=x=>({setup:x.g*220,cost:x.g*95,gross:x.g*380});
function ocnPathQuote(a,g,r=R){
  if(!opsOn()||hyper()||!cnOk()||!OCN_AT.has(a)||!popUp(a)||!popUp('hkg')||![10,40,100].includes(g)||
    S.hub.cnPath.leases.some(x=>ocnKey(x.a)===ocnKey(a)))return null;
  const {all}=omGuardGraph(r),adj=new Array(CITIES.length),ai=CIDX[a],bi=CIDX.hkg;
  for(const {l,room} of all.values()){
    if(room<g||(!cnCity(l.a)&&l.a!=='hkg')||(!cnCity(l.b)&&l.b!=='hkg'))continue;
    const edge={l,ai:CIDX[l.a],bi:CIDX[l.b],ms:linkLat(l)};
    (adj[edge.ai]||=[]).push([edge.bi,edge]);(adj[edge.bi]||=[]).push([edge.ai,edge]);
  }
  const tree=dijkstra(adj,ai,e=>e.ms,null,bi);
  if(!Number.isFinite(tree.D[bi]))return null;
  const hops=walkI(tree.P,ai,bi).path.reverse().map(e=>e.l.id);
  return hops.length&&hops.length<=40?{a,g,start:S.day,hops}:null;
}
function ocnPathFlows(){
  const out=[];
  if(!cnOk()||hyper()||!S.hub.cnPath?.leases.length)return out;
  const links=new Map(S.links.map(l=>[l.id,l]));
  for(const x of S.hub.cnPath.leases){
    const pin=omRoutedWalk(x.a,'hkg',x.hops,links);
    if(!pin||!pin.slice(0,-1).every(cnCity))continue;
    out.push({id:ocnPathLeaseId(x.a),a:x.a,b:'hkg',bw:x.g,name:'IPLC / IEPL',kind:'fixed',pin,strands:x.hops});
  }
  return out;
}
function ocnPathFinance(r){
  let income=0,cost=0;
  for(const x of S.hub.cnPath?.leases||[]){
    const t=ocnPathTerms(x),sf=opsDelivered(r,ocnPathLeaseId(x.a));
    income+=Math.round(t.gross*sf);
    cost+=t.cost+(S.hub.strict?Math.round(t.gross*.4*Math.max(0,.98-sf)):0);
  }
  return {income,cost};
}
function ocnPathDay(){
  const n=S.hub.cnPath;
  if(n?.leases.length)n.leases=n.leases.filter(x=>x.start+90>S.day);
}
