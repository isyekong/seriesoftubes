/* ---------- Regional T1/T2 carrier interconnection matrix ----------
   Real transit providers do not interconnect identically everywhere:
   - Cogent (AS174) and NTT (AS2914) lack local Asia-Pacific peering, tromboning Tokyo/HK/SG traffic via US West.
   - Cogent and Hurricane Electric (AS6939) famously do not peer directly.
   - Deutsche Telekom (AS3320) interconnects with budget carriers in Europe congest at peak.
   - Regional T2 carriers excel inside their home markets (e.g. Singtel/HiNet/IIJ/KDDI in Asia, Orange in EU/AF)
     and add an upstream hop when carrying traffic far outside their core footprint.
   Pure data & math only (no DOM) so compute() inside the route worker runs identically. */
const ME_CCS=new Set(['AE','SA','QA','KW','BH','OM','IL','JO','IQ','LB','YE','IR']);
function carrierRegKey(city){
  if(!city||!CITY[city])return 'EU';
  const C=CITY[city];
  if(C.cn)return 'CN';
  if(C.cc&&ME_CCS.has(C.cc))return 'ME';
  return C.reg||'EU';
}
// Explicit regional peering gaps (detour) and chronic peak bottlenecks (congested).
// regs: null = global; otherwise array of carrierRegKey values.
const CARRIER_IC_RULES=[
  {k:'cog_ntt_as',a:'cog',b:['ntt'],regs:['AS','CN','OC'],kind:'detour',via:'lax',ms:65,loss:0.02},
  {k:'cog_he',a:'cog',b:['drz'],regs:null,kind:'detour',via:'nyc',ms:38,loss:0.03},
  {k:'cog_dtk_eu',a:'cog',b:['dtk'],regs:['EU'],kind:'congested',via:'fra',ms:14,loss:0.045},
  {k:'he_dtk_eu',a:'drz',b:['dtk'],regs:['EU'],kind:'congested',via:'fra',ms:12,loss:0.035},
  {k:'cog_asia_inc',a:'cog',b:['cht','sgt','ktt','skb','kdi','sbm'],regs:['AS','CN','OC'],kind:'detour',via:'lax',ms:55,loss:0.025},
  {k:'cog_tsy_oc',a:'cog',b:['tsy'],regs:['OC','AS'],kind:'detour',via:'lax',ms:58,loss:0.025},
  {k:'tat_cog',a:'tat',b:['cog'],regs:['AS','EU'],kind:'congested',via:'mrs',ms:16,loss:0.02},
  {k:'gnt_ntt_as',a:'gnt',b:['ntt'],regs:['AS','CN'],kind:'detour',via:'sjc',ms:48,loss:0.015},
  {k:'lvl_dtk_eu',a:'lvl',b:['dtk'],regs:['EU'],kind:'congested',via:'fra',ms:8,loss:0.018},
  // Model regional capacity pressure at paid-eyeball handoffs even when a carrier announces
  // their routes. These simulation parameters are not measurements of specific facilities.
  {k:'ntt_kr_access',a:'ntt',b:['ktt','skb','lgu'],regs:['AS'],kind:'congested',via:'icn',ms:6,loss:0.015},
  {k:'lvl_us_access',a:'lvl',b:['cmc','vzn'],regs:['AM'],kind:'congested',via:'ash',ms:4,loss:0.01}
];
// Regional interconnection density / peering reach quality (0..1) per carrier and region.
const CARRIER_REG_Q={
  ntt:{AS:1.0,OC:0.95,AM:0.92,EU:0.90,SA:0.78,ME:0.78,AF:0.70,CN:0.86},
  tly:{EU:1.0,AM:0.96,AS:0.86,ME:0.84,SA:0.82,OC:0.78,AF:0.74,CN:0.82},
  lvl:{AM:1.0,EU:0.94,SA:0.92,AS:0.84,OC:0.82,ME:0.78,AF:0.72,CN:0.80},
  cog:{AM:0.80,EU:0.76,AS:0.54,OC:0.54,SA:0.68,ME:0.62,AF:0.58,CN:0.55},
  drz:{AM:0.84,EU:0.84,AS:0.72,OC:0.70,SA:0.74,ME:0.68,AF:0.64,CN:0.64},
  tat:{AS:0.92,ME:0.95,AF:0.88,EU:0.86,AM:0.82,OC:0.80,SA:0.74,CN:0.78},
  pcc:{AS:0.96,CN:0.90,OC:0.88,ME:0.86,AF:0.86,EU:0.84,AM:0.82,SA:0.74},
  tng:{EU:0.92,AF:0.95,ME:0.88,AM:0.78,AS:0.72,SA:0.70,OC:0.66,CN:0.68},
  dtk:{EU:0.94,AM:0.82,AS:0.74,ME:0.76,SA:0.70,OC:0.68,AF:0.68,CN:0.72},
  skl:{EU:0.92,SA:0.90,ME:0.90,AF:0.82,AM:0.82,AS:0.78,OC:0.72,CN:0.74},
  att:{AM:0.95,EU:0.84,SA:0.80,AS:0.74,OC:0.72,ME:0.70,AF:0.66,CN:0.70},
  gnt:{EU:0.88,AM:0.86,AS:0.70,SA:0.78,ME:0.74,AF:0.68,OC:0.68,CN:0.68},
  // Major regional T2s: strong at home, weaker abroad
  sgt:{AS:0.94,OC:0.88,CN:0.82,ME:0.78,EU:0.74,AM:0.72,SA:0.66,AF:0.66},
  cht:{AS:0.93,CN:0.82,AM:0.78,OC:0.76,EU:0.70,ME:0.68,SA:0.66,AF:0.64},
  kdi:{AS:0.94,AM:0.82,OC:0.80,CN:0.80,EU:0.74,ME:0.70,SA:0.66,AF:0.64},
  sbm:{AS:0.92,AM:0.80,OC:0.78,CN:0.78,EU:0.72,ME:0.68,SA:0.66,AF:0.64},
  iij:{AS:0.93,AM:0.78,EU:0.74,CN:0.78,OC:0.74,ME:0.66,SA:0.64,AF:0.62},
  kix:{AS:0.91,AM:0.76,CN:0.76,EU:0.70,OC:0.72,ME:0.66,SA:0.64,AF:0.62},
  tsy:{OC:0.95,AS:0.88,AM:0.80,CN:0.78,EU:0.74,ME:0.70,SA:0.66,AF:0.64},
  atl:{AS:0.90,ME:0.86,AF:0.84,EU:0.78,AM:0.72,OC:0.72,SA:0.66,CN:0.70},
  clr:{SA:0.94,AM:0.84,EU:0.72,AS:0.66,OC:0.64,ME:0.64,AF:0.62,CN:0.64},
  mvs:{SA:0.92,EU:0.88,AM:0.80,AS:0.68,OC:0.66,ME:0.66,AF:0.64,CN:0.66},
  ctg:{CN:0.92,AS:0.88,EU:0.80,AM:0.80,ME:0.76,OC:0.76,SA:0.70,AF:0.68},
  cug:{CN:0.90,AS:0.86,EU:0.82,AM:0.78,ME:0.74,OC:0.74,SA:0.68,AF:0.68},
  cmi:{CN:0.91,AS:0.90,EU:0.82,AM:0.80,ME:0.78,OC:0.76,SA:0.70,AF:0.70},
  cn2:{CN:0.97,AS:0.94,EU:0.90,AM:0.90,ME:0.84,OC:0.84,SA:0.76,AF:0.74},
  cui:{CN:0.95,AS:0.92,EU:0.88,AM:0.86,ME:0.80,OC:0.80,SA:0.74,AF:0.72},
  cm2:{CN:0.95,AS:0.93,EU:0.88,AM:0.88,ME:0.82,OC:0.80,SA:0.74,AF:0.72},
  dhm:{CN:0.88,AS:0.86,EU:0.72,AM:0.72,OC:0.70,ME:0.68,SA:0.66,AF:0.64},
  wjy:{CN:0.88,AS:0.86,EU:0.82,AM:0.80,OC:0.72,ME:0.70,SA:0.68,AF:0.66},
  mdv:{EU:0.84,AM:0.84,AS:0.84,OC:0.80,SA:0.78,ME:0.78,AF:0.74,CN:0.76},
  qfl:{EU:0.85,AS:0.85,AM:0.76,CN:0.76,OC:0.72,ME:0.70,SA:0.68,AF:0.66},
  cgl:{EU:0.88,AM:0.76,AS:0.70,CN:0.68,OC:0.68,ME:0.72,SA:0.66,AF:0.68}
};
function carrierRegQuality(netId,city){
  const N=NET[netId];if(!N)return 0.78;
  const r=carrierRegKey(city),tbl=CARRIER_REG_Q[netId];
  if(tbl&&tbl[r]!==undefined)return tbl[r];
  if(N.type==='t1')return 0.84;
  // Home country/region T2 bonus vs out-of-region T2
  const C=CITY[city],ccs=N.cc?(Array.isArray(N.cc)?N.cc:[N.cc]):[];
  if(C&&C.cc&&ccs.includes(C.cc))return 0.88;
  if(N.cn&&C&&C.cn)return 0.88;
  if(N.pops&&N.pops.includes(city))return 0.78;
  return 0.70;
}
function carrierRuleMatch(a,b,reg){
  for(const r of CARRIER_IC_RULES){
    if(r.regs&&!r.regs.includes(reg))continue;
    if((r.a===a&&r.b.includes(b))||(r.a===b&&r.b.includes(a)))return r;
  }
  return null;
}
// Evaluate regional interconnection quality from transit carrier tNet to destination dstNet at exit city.
// Checks direct carrier pair first, then destination's upstream customer cone (e.g. dwg -> skr -> iij -> ntt inherits cog <-> ntt).
function carrierIcBetween(tNet,dstNet,city,graph=routeCones()){
  const {CONE_S,ANC}=graph;
  if(!tNet||!dstNet||tNet===dstNet||!NET[tNet]||!NET[dstNet]||!CITY[city])return null;
  const reg=carrierRegKey(city);
  // 1. Direct carrier-to-carrier rule
  const direct=carrierRuleMatch(tNet,dstNet,reg);
  if(direct)return {kind:direct.kind,ms:direct.ms,loss:direct.loss,via:direct.via,peer:dstNet,key:direct.k,cone:false};
  // An explicit regional bottleneck also affects an advertised customer. Do not import unrelated
  // rifts from that customer's *other* providers when this carrier can reach it in its own cone.
  if(CONE_S[tNet]&&CONE_S[tNet].has(dstNet))return null;
  // 2. Destination sits inside a peer's upstream cone whose T1/T2 has a peering rift with tNet
  const anc=ANC[dstNet];
  if(anc&&anc.length){
    let best=null,cleanAlt=false;
    for(const u of anc){
      if(u===tNet)return null;
      const hit=carrierRuleMatch(tNet,u,reg);
      if(hit){if(!best||hit.ms>best.ms)best={hit,u};}
      else if(NET[u]&&NET[u].type==='t1')cleanAlt=true;
    }
    if(best){
      // Single-homed to a rifted T1 = full penalty; multi-homed with a clean alternate T1 = partial impact (asymmetric return / routing leakage)
      const f=cleanAlt?0.45:1;
      return {kind:best.hit.kind,ms:Math.round(best.hit.ms*f),loss:+(best.hit.loss*f).toFixed(4),via:best.hit.via,peer:best.u,key:best.hit.k,cone:true};
    }
  }
  // 3. T2 transit carrier using an upstream T1 with a rift, or carrying traffic far outside its home region
  const T=NET[tNet];
  if(T.type==='t2'&&T.up&&T.up.length){
    let allHit=true,worst=null;
    for(const u of T.up){
      if(u===dstNet||(CONE_S[u]&&CONE_S[u].has(dstNet))){allHit=false;break;}
      const h=carrierRuleMatch(u,dstNet,reg);
      if(!h){allHit=false;break;}
      if(!worst||h.ms>worst.ms)worst=h;
    }
    if(allHit&&worst)return {kind:worst.kind,ms:Math.round(worst.ms*0.8),loss:+(worst.loss*0.8).toFixed(4),via:worst.via,peer:dstNet,key:worst.k,cone:true};
  }
  return null;
}
const IC_CACHE=new Map();
function icReset(){IC_CACHE.clear();}
function icArrays(city,tNet,graph=routeCones()){
  const k=city+'|'+tNet+'|'+graph.era;
  let A=IC_CACHE.get(k);if(A)return A;
  const n=NET_IDS.length,ms=new Float64Array(n),loss=new Float64Array(n),via=new Int16Array(n).fill(-1),kind=new Uint8Array(n),info=new Array(n);
  for(let j=0;j<n;j++){
    const r=carrierIcBetween(tNet,NET_IDS[j],city,graph);
    if(!r)continue;
    ms[j]=r.ms;loss[j]=r.loss;
    via[j]=r.via&&CIDX[r.via]!==undefined?CIDX[r.via]:-1;
    kind[j]=r.kind==='detour'?1:2;
    info[j]=r;
  }
  A={ms,loss,via,kind,info};IC_CACHE.set(k,A);return A;
}
// Grade label & regional warnings for a carrier at a specific city (for Transit tab / Networks tab / NOC).
function carrierRegGrade(q){return q>=0.92?'A+':q>=0.84?'A':q>=0.74?'B':q>=0.64?'C':'D';}
function carrierCityWarnings(tNet,city){
  if(!tNet||!CITY[city])return [];
  const reg=carrierRegKey(city),out=[];
  for(const r of CARRIER_IC_RULES){
    if(r.regs&&!r.regs.includes(reg))continue;
    let peers=null;
    if(r.a===tNet)peers=r.b;
    else if(r.b.includes(tNet))peers=[r.a];
    if(!peers)continue;
    out.push({kind:r.kind,via:r.via,ms:r.ms,loss:r.loss,peers,key:r.k});
  }
  return out;
}
function carrierIcBadgeHtml(tNet,city){
  const q=carrierRegQuality(tNet,city),g=carrierRegGrade(q),ws=carrierCityWarnings(tNet,city);
  const cls=q>=0.84?'open':q>=0.72?'selective':'restrictive';
  let h=`<span class="tag ${cls}" title="${esc(tr('ic.reg_quality_tip',{g,p:Math.round(q*100)}))}">${tr('ic.reg_grade',{g})}</span>`;
  if(ws.length){
    const w=ws[0],pNames=w.peers.slice(0,2).map(id=>netName(id)).join('/');
    const msg=w.kind==='detour'?tr('ic.warn_detour',{peers:pNames,via:cityName(w.via),ms:w.ms*2}):tr('ic.warn_congested',{peers:pNames,p:Math.round(w.loss*100)});
    h+=`<div class="meta" style="color:var(--bad)">⚠️ ${esc(msg)}</div>`;
  }
  return h;
}

// Sparse interconnects have less headroom at peak. Keep a floor even for premium transit products:
// free peering via a third party offers no guaranteed capacity at the far end.
function carrierPeak(t,city){return Math.min(0.09,Math.max(TX_EVE,txEve(t))+(1-carrierRegQuality(t,city))*0.08);}
