/* Transit under real economics, plus indirect customer-cone routes in all modes: where your carrier hands your traffic to a content
   network. Carriers meet the content networks at the big interconnection hubs, not in every town: through transit bought
   elsewhere, content comes from the nearest hub where your carrier meets it, whether or not it also sits in your city.
   Peering with it or hosting its cache is what avoids the trip. The detour is felt apart from your own backhaul (which
   keeps latLoss()): next to nothing from a hub close by, half of HO_MAX at HO_HALF ms round trip (hoLoss()). What a whole
   city feels of it levels off below HO_CITY (hoFelt()), because a page from the other side of the world is slow but still
   loads: with the evening on top, a city that buys enough transit stays above the 90% under which homes leave, even where
   four fifths of the traffic is content (Russia; a third elsewhere).
   At peak hours transit to the big content networks is also a little congested (a carrier's ports to them fill every
   evening), the cheapest carriers most (NET[].eve). */
const HO_HUB=500,HO_MS=1.3/200,HO_MAX=0.25,HO_HALF=40,HO_CITY=0.08,HO_BIG=0.02,TX_EVE=0.02;
const CN_HO_HUBS=['pek','sha','gzh','szx','cgo','ctu','wuh','hgh','xiy'];
const hoLoss=rtt=>HO_MAX*rtt*rtt/(rtt*rtt+HO_HALF*HO_HALF),hoFelt=x=>HO_CITY*(1-Math.exp(-x/HO_CITY));
const hoHub=c=>((CITY_PDB[c]||[])[1]||0)>=HO_HUB;
// The hubs from city x, nearest first: [id, km]. Cities are fixed, so each list is made once.
let HO_HUBS=null;const HO_NEAR=new Map(),HO_NEAR_CN=new Map();
function hoNear(x,cn=false){const M=cn?HO_NEAR_CN:HO_NEAR;let L=M.get(x);if(L)return L;
  if(!HO_HUBS)HO_HUBS=CITIES.filter(c=>hoHub(c.id)).map(c=>c.id);
  const src=cn?CN_HO_HUBS:HO_HUBS;
  L=src.map(h=>[h,kmBetween(x,h)]).sort((a,b)=>a[1]-b[1]||(a[0]<b[0]?-1:1));M.set(x,L);return L;}
// Content network n reached through carrier t's port at city x: the hub it is handed over in and one-way ms, or null (x is
// a hub itself, or n is at none). Mainland domestic content hands over at Mainland backbone hubs; foreign content never
// hands over locally inside Mainland China and must reach an offshore interconnection hub.
function handoff(x,t,n){const N=NET[n],T=NET[t];if(!N||N.type!=='cdn'||!N.pops||!CITY[x])return null;
  if(N.cn){
    if(cnCity(x)&&(CN_HO_HUBS.includes(x)||N.pops.includes(x)))return null;
    const L=hoNear(x,true),h=T&&T.pops&&L.find(h=>N.pops.includes(h[0])&&T.pops.includes(h[0]))||L.find(h=>N.pops.includes(h[0]));
    return h?{to:h[0],ms:h[1]*latTort(x,h[0])*HO_MS+latMetro(x,h[0])}:null;
  }
  if(!cnCity(x)&&hoHub(x))return null;
  const TI=NET[cnIntlArm(t)]||T;
  const L=hoNear(x,false),h=TI&&TI.pops&&L.find(h=>N.pops.includes(h[0])&&TI.pops.includes(h[0]))||L.find(h=>N.pops.includes(h[0]));
  return h?{to:h[0],ms:h[1]*latTort(x,h[0])*HO_MS+latMetro(x,h[0])}:null;}
// For routing: per exit city and carrier, arrays over NET_IDS (one-way ms, the loss, the city index it is handed over in).
// They hold one entry per network, so hoReset() drops them when the networks change (89-fedplay-nets.js).
const HO_CACHE=new Map();let HO_BIGN=null;
function hoReset(){EARLY_CONES=null;HO_CACHE.clear();HO_CONE.clear();HO_BIGN=null;if(typeof icReset==='function')icReset();}
// Unlike a transit port, an indirect announcement names a destination and a specific partner.
// An IX at a hub isn't proof that a regional eyeball or a CDN is actually present there.
// Use the closest shared facility, then the destination's closest POP, for that last leg.
// Mainland domestic traffic still enters the country through a licensed gateway.
function hoCustomer(x,t,id){
  const n=NET[id],p=NET[t],china=n.cn&&!cnCity(x);
  const content=handoff(x,t,id);
  if(content)return content;
  if(!china&&n.pops.includes(x)&&(n.type!=='cdn'||!cnCity(x)||n.cn))return null;
  let to=null,d=Infinity,shared=false;
  for(const y of n.pops){
    if(!CITY[y]||china&&!cnCity(y)||!n.cn&&cnCity(y))continue;
    const both=p.pops.includes(y);
    if(shared&&!both)continue;
    const km=kmBetween(x,y);
    if(km<d||both&&!shared){to=y;d=km;shared=both;}
  }
  if(!to||to===x)return null;
  return {to,ms:d*latTort(x,to)*HO_MS+latMetro(x,to)};
}
// Cone rows are sparse. Only visit the advertised customers, never every network for each IX member.
// Immutable arrays can be shared across many exchanges in the same location and route-cache hits.
const HO_CONE=new Map();
function hoArrays(x,t,cone=false,graph=routeCones()){
  const k=x+'|'+t+'|'+graph.era,cache=cone?HO_CONE:HO_CACHE;
  let A=cache.get(k);if(A)return A;
  const n=NET_IDS.length,ms=new Float64Array(n),loss=new Float64Array(n),to=new Int16Array(n).fill(-1),
    ic=cone?null:icArrays(x,t,graph),xi=CIDX[x]??0,ids=cone?graph.DOWN[t]:NET_IDS;
  for(let i=0;i<ids.length;i++){
    const id=ids[i],j=cone?LOC_NIX.get(id):i;
    if(j===undefined)continue;
    const h=cone?hoCustomer(x,t,id):handoff(x,t,id);
    let m=h?h.ms:0,l=h?hoLoss(2*h.ms):0,ci=h?CIDX[h.to]:-1;
    const pair=cone?carrierIcBetween(t,id,x,graph):null;
    if(pair||ic&&ic.kind[j]>0){
      const lag=pair?pair.ms:ic.ms[j],penalty=pair?pair.loss:ic.loss[j],via=pair?CIDX[pair.via]:ic.via[j];
      m+=lag;l=1-(1-l)*(1-Math.min(0.25,hoLoss(2*lag)*0.6+penalty));if(ci<0&&via>=0)ci=via;
    }
    if(m>0||l>0){ms[j]=m;loss[j]=l;to[j]=ci>=0?ci:xi;}
  }
  // Large maps can contain thousands of possible city/partner pairs. Bound historical entries.
  if(cone&&cache.size>=512)cache.delete(cache.keys().next().value);
  A={ms,loss,to};cache.set(k,A);return A;
}
// High-volume content and large paid-peering eyeballs share busy third-party ports at evening peak.
const HO_EYES=new Set(['dtk','vdp','vzn','ktt','skb','cmc']);
const hoBig=()=>HO_BIGN||(HO_BIGN=Uint8Array.from(NET_IDS,id=>{
  const n=NET[id];
  if(n.pol==='paid'||HO_EYES.has(id))return 1;
  return n.type==='cdn'&&(n.share>=HO_BIG||n.cn&&NSH_CN[id]>=HO_BIG)?1:0;
}));
const txEve=n=>NET[n]&&NET[n].eve!==undefined?NET[n].eve:TX_EVE;

// Save only explicit cold-potato preferences. Unknown, removed or federated networks cannot be carriers.
function hoCleanPeers(raw){
  const kept={};
  if(raw&&typeof raw==='object'&&!Array.isArray(raw))
    for(const id of Object.keys(raw))if(raw[id]===true&&own(NET,id)&&!NET[id].fed&&DOWN[id]&&DOWN[id].length)kept[id]=true;
  return kept;
}

// One typed row per destination while routing. Preserve actual weighted handoffs on the dashboard
// (an advertised cone can have no traffic, or split over several partners when a port fills).
function hoSummarize(r){
  const rows=r.coneCost,out=r.coneCost={};
  if(!rows)return;
  for(let j=0;j<NET_IDS.length;j++){
    const i=5*j,g=rows[i];if(!(g>0))continue;
    out[NET_IDS[j]]={g,ms:rows[i+1]/g,loss:rows[i+2]/g,eve:rows[i+3]/g,peer:NET_IDS[rows[i+4]-1]||null};
  }
}

// Resolve the actual AS once per advertisement. A direct IX session always beats a route
// imported from another member. For overlapping cones use the nearest announcing ancestor.
function hoPeerRow(e,graph=routeCones(),penalize=true){
  const {DOWN,ANC}=graph;
  if(e.k==='p'){
    const h=penalize&&DOWN[e.net]?.length?hoArrays(e.city,e.net,true,graph):null;
    return {ho:h?.ms||null,hoL:h?.loss||null,hoC:h?.to||null,eve:h?carrierPeak(e.net,e.city):0,cold:null};
  }
  const n=NET_IDS.length,peerJ=new Int32Array(n).fill(-1);
  const row={peerJ,ho:null,hoL:null,hoC:null,peak:null,cold:null};
  if(e.id==='~grace')return row;
  for(const id of e.nets){
    const j=LOC_NIX.get(id)??NET_IDS.indexOf(id);if(j<0)continue;
    if(!e.dir||e.dir.has(id)){peerJ[j]=j;continue;}
    const t=ANC[id].find(u=>e.dir.has(u));if(!t)continue;
    peerJ[j]=LOC_NIX.get(t)??NET_IDS.indexOf(t);
    if(!penalize)continue;
    if(!row.ho){
      row.ho=new Float64Array(n);row.hoL=new Float64Array(n);
      row.hoC=new Int16Array(n).fill(-1);row.peak=new Float64Array(n);
    }
    const h=hoArrays(e.city,t,true,graph);
    row.ho[j]=h.ms[j];row.hoL[j]=h.loss[j];row.hoC[j]=h.to[j];row.peak[j]=carrierPeak(t,e.city);
  }
  return row;
}

// Default hot potato uses the IGP's nearest handoff. With cold potato, only promote better
// handoffs to the SAME partner. A tie still picks the nearest exit. Keep direct peering,
// caches, RouteScript and explicit backup ports in their own priority classes.
const HO_COLD_RANK=CONE_RANK-0.05;
function hoPickCold(exits,j,trace=false){
  if(exits.length<2)return;
  const groups=new Map();
  for(const e of exits){
    if(e.pref==='low')continue;
    const peer=trace?e.via:e.k==='p'?e.net:e.k==='ix'?NET_IDS[e.peerJ[j]]:null;
    if(!peer||NET_IDS[j]===peer||!S.coldPeer[peer])continue;
    const lag=trace?hoArrays(e.city,peer,true).ms[j]:e.ho?.[j];
    if(lag===undefined)continue;
    const g=groups.get(peer);
    if(!g){groups.set(peer,{lo:lag,hi:lag,pick:[e]});continue;}
    g.hi=Math.max(g.hi,lag);
    if(lag<g.lo){g.lo=lag;g.pick.length=0;}
    if(lag===g.lo)g.pick.push(e);
  }
  for(const g of groups.values())if(g.lo<g.hi)for(const e of g.pick){
    if(trace)e.rank=HO_COLD_RANK;
    else (e.cold||(e.cold=new Set())).add(NET_IDS[j]);
  }
}

// Temporary upgrade routes and player networks are visible, but cannot certify the public Internet.
function hoIndependent(r,okBy){
  r.graceOnly={};
  if(!r.graceNets&&!FEDN.ids.length){r.reachIndependent=r.reachNT=Math.min(1,r.reachNT);return;}
  let den=0,num=0;
  for(const n of NETS){
    const id=n.id;
    if(r.graceNets&&r.nt[id]&&okBy[id].some(e=>e.id==='~grace'))r.graceOnly[id]=1;
    if(n.fed)continue;
    den+=NSH[id];if(r.nt[id]&&!r.graceOnly[id])num+=NSH[id];
  }
  r.reachIndependent=r.reachNT=den?num/den:0;
}
