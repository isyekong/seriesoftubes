function cnOk(){return S.cnLic&&S.cnLic.state==='ok';}
// Few networks in the building means few transit sellers to haggle with: up to 1.8× where almost nobody is present.
// Hand-set markets (Korea, Australia, Belgian red tape) keep their own price.
const txComp=c=>{const q=CITY_PDB[c];return q?clamp((1000/Math.max(q[1],10))**0.15,1,1.8):1;};
// No neutral data center means building your own room: POPs cost more to build and to run.
const colo=c=>{const q=CITY_PDB[c];return !q?1:q[0]===0?1.5:q[0]<=2?1.25:1;};
const popMo=c=>Math.round(POP_MO*colo(c)*(c&&CITY[c]&&CITY[c].cn?CN_POP_MO_MUL:1));
function regionMult(c){const C=CITY[c];if(!C||C.cn)return 1;if(C.kr)return KR_TRANSIT;if(C.au)return AU_TRANSIT;if(C.ph)return PH_TRANSIT;if(C.tape)return 1.5;const base=regCont(C.reg)==='AS'?(['hkg','sin','tok'].includes(c)?1.75:2.5):C.reg==='AF'?2:C.reg==='OC'?1.8:C.reg==='SA'?1.6:1;return Math.round(base*txComp(c)*10)/10;}
// A network's own markup on top of that, where it is far from home (Glowball Sakura Lager in Asia and New Zealand).
// What a home pays, against the usual bill.
const arpuOf=c=>(CITY[c].arpu||(CITY[c].kr&&scnRule('sender')?KR_ARPU:1))*(realEco()&&!CITY[c].kr?ECO_ARPU:1);
const netMult=(n,c)=>regionMult(c)*((n&&n.far&&CITY[c]&&(n.far[CITY[c].reg]||n.far[regCont(CITY[c].reg)]))||1);
// Pairs nobody sells a circuit between, whoever builds it: two cities, or two countries (codes in capitals).
const NO_TALK=[['kyv','mos',N_('link_modal.nobody_sells_capacity_between_kyiv')],['KP','KR',N_('link_modal.no_circuit_crosses_between_north_and')]];
const noTalk=(a,b)=>{const A=[a,CITY[a].cc],B=[b,CITY[b].cc],t=NO_TALK.find(([x,y])=>A.includes(x)&&B.includes(y)||A.includes(y)&&B.includes(x));return t?t[2]:geoNoTalk(a,b);};
const uaePair=(a,b)=>!!CITY[a].uae&&!!CITY[b].uae;
const rainPair=(a,b)=>!!(CITY[a].rain||CITY[b].rain);
// Every city has a country (cc), but the border toll is Africa's: elsewhere a wave crosses borders at the plain price.
const borderPair=(a,b)=>CITY[a].reg==='AF'&&CITY[b].reg==='AF'&&CITY[a].cc!==CITY[b].cc;
// Perth to the east coast: the sea route round the south coast is domestic (AU_WAVE.ew), and the Nullarbor
// fiber costs a little more again because the incumbents own it.
const NULLARBOR=1.7,nullPair=(a,b)=>!!CITY[a].au&&!!CITY[b].au&&(a==='per')!==(b==='per');
const andesPair=(a,b)=>!!CITY[a].andes&&!!CITY[b].andes&&CITY[a].andes!==CITY[b].andes;
// A pair an anchor-prone cable serves (the Baltic): the map calls it overland, but the fibre lies on the seabed (Anchors Away).
let ANCHOR_P=null;const anchorPair=l=>(ANCHOR_P||(ANCHOR_P=new Set(CABLE_PAIRS.filter(p=>CAB[p.cid]&&CAB[p.cid].anchor).map(p=>edgeKey(p))))).has(edgeKey(l));
/* Overland between continents (Europe to the Middle East and Asia) crosses borders and carriers, each taking a cut (#40):
   it is stitched (12-land-routes.js), priced at least like the subsea route, never sold past STITCH_KM, and DIY is
   out, except inside one country (Moscow–Vladivostok, Istanbul–Ankara). */
const landX=(a,b)=>!isSub(a,b)&&xCont(CITY[a],CITY[b]);
function landMult(a,b){if(isSub(a,b))return 1;if(uaePair(a,b))return 3;return (andesPair(a,b)?2:1)*(nullPair(a,b)?NULLARBOR:1)*(rainPair(a,b)?2:1)*(borderPair(a,b)?2:1);}
function landWhy(a,b){if(isSub(a,b))return '';if(uaePair(a,b))return tr('geography_and_latency.inside_the_uae_only_the_two');
  const r=[];if(stitched(a,b))r.push(tr('land_routes.stitched_from_several_carriers'));if(andesPair(a,b))r.push(tr('geography_and_latency.this_route_crosses_the_andes_2'));if(nullPair(a,b))r.push(tr('geography_and_latency.this_route_crosses_the_nullarbor_x',{x:NULLARBOR}));if(borderPair(a,b))r.push(tr('geography_and_latency.this_route_crosses_a_border_in'));if(rainPair(a,b))r.push(tr('geography_and_latency.this_route_goes_into_the_amazon'));return r.join(' ');}
// Realistic fiber physics: light in silica glass (~200 km/ms one-way = 10 ms RTT per 1,000 km actual fiber),
// terrain & right-of-way tortuosity over great-circle distance, metro/OTN terminal floor, and subsea slack + CLS backhaul.
const SUB_SLACK=1.04,SUB_METRO=1.25;
function latTort(a,b){
  if(!a||!b||!CITY[a]||!CITY[b])return 1;
  const A=CITY[a],B=CITY[b];
  if(cnCity(a)||cnCity(b)){
    if(a==='lxa'||b==='lxa'||a==='xnn'||b==='xnn')return 1.68;
    if(a==='urc'||b==='urc')return 1.48;
    if(a==='kmg'||b==='kmg'||a==='gya'||b==='gya'||a==='kwe'||b==='kwe'||a==='ckg'||b==='ckg')return 1.42;
    if(A.cc==='RU'||B.cc==='RU'||['KZ','KG','TJ','UZ','PK','NP'].includes(A.cc)||['KZ','KG','TJ','UZ','PK','NP'].includes(B.cc))return 1.40;
    return 1.38;
  }
  if(andesPair(a,b)||A.cc==='RU'||B.cc==='RU')return 1.38;
  if((A.cc==='IT'||B.cc==='IT')&&['CH','AT','DE','FR'].includes(A.cc==='IT'?B.cc:A.cc))return 1.32;
  const dev=c=>c.reg==='EU'||c.reg==='AM'||c.reg==='OC'||['JP','KR','TW','SG','HK'].includes(c.cc);
  return dev(A)&&dev(B)?1.22:1.30;
}
function latMetro(a,b){if(!a||!b||!CITY[a]||!CITY[b])return 0;return cnCity(a)||cnCity(b)?0.85:0.75;}
function landEffTort(a,b,km,straight){
  const base=latTort(a,b),tort=straight?1+(base-1)*0.45:base;
  const gc=a&&b&&CITY[a]&&CITY[b]?kmBetween(a,b):km;
  const det=gc>0&&km>gc*1.15?Math.min(km/gc,1.5):1;
  return det>1?Math.max(1.08,tort/Math.pow(det,0.65)):tort;
}
function linkLat(l){if(l.fx?.ms)return l.fx.ms;if(l.kind==='lp')return lpLat(l);if(l.spans)return l.spans.reduce((a,p)=>a+linkLat(p),0);
  const f=l.kind==='spec'?1.25:l.kind==='df'?(l.own?(l.sub?seaLatencyFactor(l):l.straight?STRAIGHT.lat:1.1):1.25):l.kind==='vxc'?1.4:l.cable?(CAB[l.cable].lat||1):1.3;
  const sub=l.sub!==undefined?!!l.sub:!!(l.cable||(l.a&&l.b&&isSub(l.a,l.b)));
  if(sub){const exp=l.cable==='hibx'||(l.kind==='df'&&l.own&&l.seaDesign==='express');
    return (l.km*f*(exp?1:SUB_SLACK)/200+SUB_METRO)*(l.hc?HC.lat:1);}
  const straight=l.kind==='df'&&l.own&&!!l.straight;
  const metro=latMetro(l.a,l.b)*(straight?0.6:1);
  return (l.km*landEffTort(l.a,l.b,l.km,straight)*f/200+metro)*(l.hc?HC.lat:1);}
/* Wave prices differ a lot by market (TeleGeography): Europe's dense, competitive metro and
   long-haul routes are cheap (Frankfurt–London 100G ≈ $1,150/mo), the US costs more, and
   routes into Africa are several times dearer (Africa–Europe ≈ 5.9× London–New York).
   Each route also gets its own market mood, and new leases get cheaper every year (~8%). */
const CN_WAVE={land:1.95,sub:2.1};
const WAVE_LAND={EU:0.65,AM:1,SA:1.6,AS:1.4,CN:1.4,OC:1.2,AF:2.2},WAVE_SUB={EU:0.8,AM:1,SA:2,AS:1.5,CN:1.5,OC:1.5,AF:4.5};
const WAVE_NAME={EU:tr('common.europe'),AM:tr('common.north_america'),SA:tr('common.south_america'),AS:tr('common.asia'),CN:tr('common.china'),OC:tr('common.oceania'),AF:tr('common.africa')};
function waveMarket(a,b,sub){const ra=CITY[a].reg,rb=CITY[b].reg,T=sub?WAVE_SUB:WAVE_LAND,au=sub?AU_WAVE.sub:AU_WAVE.land,cn=sub?CN_WAVE.sub:CN_WAVE.land;
  const fa=CITY[a].au?au:CITY[a].cn?cn:(T[ra]||1),fb=CITY[b].au?au:CITY[b].cn?cn:(T[rb]||1),reg=sub&&nullPair(a,b)?AU_WAVE.ew:sub&&CITY[a].ph&&CITY[b].ph?PH_WAVE:sub?Math.max(fa,fb):(fa+fb)/2;
  const key=a<b?a+b:b+a,mood=0.85+(hstr(key+'|mood')%31)/100;
  const ero=Math.max(0.55,Math.pow(0.92,Math.floor((S?S.day:0)/360)));
  return {m:reg*mood*ero,reg,mood,ero};}
function marketNote(a,b,sub){const k=waveMarket(a,b,sub),ra=CITY[a].reg,rb=CITY[b].reg;const where=ra===rb?WAVE_NAME[ra]:tr('geography_and_latency.a_to_b',{a:WAVE_NAME[ra],b:WAVE_NAME[rb]});
  const lvl=k.reg<0.9?tr('geography_and_latency.cheap_lots_of_competing_fiber'):k.reg<=1.05?tr('common.about_average'):k.reg<2?tr('geography_and_latency.pricey_fewer_carriers'):tr('geography_and_latency.expensive_scarce_capacity');const since=k.ero<1?tr('geography_and_latency.and_prices_have_fallen_p_since',{p:Math.round((1-k.ero)*100)}):'';
  return k.mood<0.97?tr('geography_and_latency.where_lvl_this_route_is_p',{where,lvl,p:Math.round((1-k.mood)*100),since}):k.mood>1.03?tr('geography_and_latency.where_lvl_this_route_is_p_0196',{where,lvl,p:Math.round((k.mood-1)*100),since}):tr('geography_and_latency.where_lvl_this_route_is_right',{where,lvl,since});}
// A planner may supply its own route and service choices. Older calls pass a boolean
// as the fourth argument and still quote the selected cable and carrier.
function waveRoute(a,b,mult=1,choices){
  if(!choices||typeof choices!=='object')choices=UI;
  const cabs=cablesOk(a,b),sub=isSub(a,b);let via=choices.via;
  if(!cabs.find(c=>c.cid===via))via=sub?(cabs[0]?cabs[0].cid:null):(via==='land'||!via?'land':'land');
  if(!via)return null;const l2Only=cnCity(a)!==cnCity(b)&&(cnL2Forced(a,b)||!!choices.cnL2Only),premium=!l2Only&&!!choices.cnPrem&&cnPremiumOk(a,b),bf=cnRate(a,b,premium,l2Only);
  const cnProv=cnWavePair(a,b)?cnWaveProvId(choices.cnWaveProv):null,pm=cnProv?CN_WAVE_PROVS[cnProv].m:1;
  if(via==='land'){const km=landKm(a,b),wm=mult*pm*landMult(a,b)*geoMult(a,b)*waveMarket(a,b,false).m*(realEco()?ECO_WAVE:1);return {via,cabs,premium,l2Only,cnProv,cab:null,km,sub:false,wm:bf*(stitched(a,b)?Math.max(wm,mult*pm*stitchX(a,b,km,1)):wm)};}
  const c=cabs.find(x=>x.cid===via);return {via,cabs,premium,l2Only,cnProv,cab:via,km:c.km,sub:true,wm:bf*pm*CAB[via].price*geoMult(a,b)*waveMarket(a,b,true).m};}
// How many branching units a wave on cable cid between a and b passes (0 on a flat cable).
const cabBuN=(cid,a,b)=>{const C=CAB[cid],p=C.segs&&C.bu?cablePair(cid,a,b):null;if(!p||!p.segs)return 0;const u=new Set();
  for(const i of p.segs){const g=CSEG.get('cab:'+cid+':'+i);if(g)for(const e of [g.a,g.b])if(C.bu[e])u.add(e);}return u.size;};
// The link window's notes say why land is dear (landWhy()); with no cable there is no choice to make.
function viaSeg(a,b){const cabs=cablesOk(a,b),sub=isSub(a,b),no=landNoWhy(a,b);if(!cabs.length)return '';const wr=waveRoute(a,b);
  const opts=(sub?[]:[{v:'land',l:`${tr('common.overland')} <small>${landMult(a,b)>1?landMult(a,b)+'× · ':''}${linkLat({kind:'wave',a,b,km:landKm(a,b),sub:false}).toFixed(1)} ms</small>`}]).concat(cabs.map(c=>({v:c.cid,l:`${esc(CAB[c.cid].name)} <small>${CAB[c.cid].price}× · ${linkLat({kind:'wave',a,b,km:c.km,sub:true,cable:c.cid}).toFixed(1)} ms${CAB[c.cid].age==='old'?' · '+tr('geography_and_latency.old_cuts_often'):''}${(n=>n>0?' · '+trn('geography_and_latency.via_n_branching_units',n):'')(cabBuN(c.cid,a,b))}</small>`})));
  return `<h4 class="sub4">${tr('common.route')}</h4><div class="seg">${opts.map(o=>btn(o.l,'via',{v:o.v},wr&&wr.via===o.v?'pink':'ghost')).join('')}</div>${no?`<p class="note">${no}</p>`:''}${wr&&wr.cab?`<p class="note">${esc(CAB[wr.cab].blurb)} ${tr('geography_and_latency.all_your_waves_on_one_cable')}</p>`:''}`;}
/* bestLat(a,b,f): the lowest one-way latency over the live links (f: only those), +0.05 ms a hop. latGraph() numbers the
   cities with a live link (ix) and lists each one's links once, in S.links order, with their latency (off/nb/w). latRun() is
   the search itself: the next city is the closest found so far, the first found among equals, and the sums are the same
   (d + latency + 0.05), so the same answers. Stopped at b, or run whole (no b): distances by city number, which is what
   asking from a for several cities takes (latAt(): solRoutes(), spots0(), opsDecomSafe()). */
function latGraph(f,bw,sb){const ix=new Map(),deg=[],nt=[],E=[],id=c=>{let i=ix.get(c);if(i===undefined){ix.set(c,i=deg.length);deg.push(0);nt.push(isNoTransit(c)?1:0);}return i;};
  const L=lpHops().filter(l=>!linkDown(l)&&!(f&&!f(l)));
  for(const [a,b,ms] of bw>0?latBundles(L,bw,sb):L.map(l=>[l.a,l.b,linkLat(l)])){const u=id(a),v=id(b);E.push(u,v,ms);deg[u]++;if(v!==u)deg[v]++;}
  const n=deg.length,off=new Int32Array(n+1);for(let i=0;i<n;i++)off[i+1]=off[i]+deg[i];const at=off.slice(0,n),nb=new Int32Array(off[n]),w=new Float64Array(off[n]);
  for(let k=0;k<E.length;k+=3){const u=E[k],v=E[k+1];nb[at[u]]=v;w[at[u]++]=E[k+2];if(v!==u){nb[at[v]]=u;w[at[v]++]=E[k+2];}}return {ix,n,off,nb,w,nt};}
function latRun(g,a,b){const s=g.ix.get(a),all=b===undefined;if(s===undefined)return all?null:a===b?0:Infinity;const t=all?-1:g.ix.get(b);if(t===undefined)return Infinity;
  const {n,off,nb,w,nt}=g,d=new Float64Array(n).fill(Infinity),seen=new Int32Array(n),done=new Uint8Array(n);let m=1;seen[0]=s;d[s]=0;
  for(;;){let u=-1,ud=Infinity;for(let i=0;i<m;i++){const k=seen[i];if(!done[k]&&d[k]<ud){u=k;ud=d[k];}}if(u<0)break;if(u===t)return ud;done[u]=1;if(u!==s&&nt&&nt[u])continue;
    for(let e=off[u];e<off[u+1];e++){const v=nb[e],nd=ud+w[e]+0.05;if(nd<d[v]){if(d[v]===Infinity)seen[m++]=v;d[v]=nd;}}}return all?d:Infinity;}
// From a whole run d out of a: the latency to b.
const latAt=(g,d,a,b)=>{if(a===b)return 0;const k=g.ix.get(b);return d&&k!==undefined?d[k]:Infinity;};
function bestLat(a,b,f,bw,sb){return latRun(latGraph(f,bw,sb),a,b);}
// The latency of a customer's circuit, or what an offer's would be: over standby links only where that alone meets its limit, as routing does it (l2Standby()).
function latOf(b){if(R.l2lat[b.id]!==undefined)return R.l2lat[b.id];const v=bestLat(b.city,b.city2,l=>!l.noL2,b.bw);if(latOk(v,b.latMax)||!S.links.some(l=>l.standby&&!l.noL2))return v;
  const w=bestLat(b.city,b.city2,l=>!l.noL2,b.bw,true);return latOk(w,b.latMax)?w:v;}
// bw Gbps between two cities over parallel links rides the fastest ones that hold it together (#539, as l2Place() puts a
// circuit): one hop per city pair, at the latency of the slowest link it needs, in the order the pairs first appear.
// sb: standby links count like the others.
function latBundles(L,bw,sb){const by=new Map();for(const l of L){const k=edgeKey(l);let g=by.get(k);if(!g)by.set(k,g=[]);g.push(l);}
  const out=[];for(const [k,g] of by){const r=sb?null:fillRanks(g,k),P=g.map((l,i)=>({ord:sb?0:r[i],lat:linkLat(l),c:capOf(l)})).sort((x,y)=>x.ord-y.ord||x.lat-y.lat);
    let left=bw,ms=0;for(const x of P){if(left<=1e-9)break;if(!(x.c>1e-9))continue;left-=x.c;ms=Math.max(ms,x.lat);}out.push([g[0].a,g[0].b,left>1e-6?Math.max(...P.map(x=>x.lat)):ms||P[0].lat]);}
  return out;}
// From each of these cities to the ones after it in the list: [[a,b,ms]…], one search per city.
function latPairs(f,g){const G=latGraph(g),o=[];for(let i=0;i<f.length-1;i++){const d=latRun(G,f[i]);for(let j=i+1;j<f.length;j++)o.push([f[i],f[j],latAt(G,d,f[i],f[j])]);}return o;}
// The lowest one-way latency anything you could build gets between two cities (#273), the way bestLat() adds it up:
// your own fiber over land (the land route, landKm(), ×1.1, wherever isSub() allows it), or the route of a cable that lands at both ends (your own cable in the low-latency
// design follows it at 0.9 or better). A sea route that no cable takes needs a survey, so it does not count.
// Built from the map alone, so it is worked out once per city. Under Geopolitics a frozen border closes the cable
// between too (#557): the floors of one kind of game are not the other's, so a change of game starts them afresh.
const LATF=new Map();let LATK=null,LATF_GEO=false;
const latGeoSync=()=>{if(LATF_GEO!==geoOn()){LATF_GEO=geoOn();LATF.clear();LATW=null;LATK=null;}};
function latFloor(a,b){latGeoSync();let D=LATF.get(a);if(!D){if(LATW&&LATW.a===a){for(;;){const s=LATW.g.next();if(s.done){D=s.value;break;}}LATW=null;}else D=latFloor0(a);LATF.set(a,D);}return D[CIDX[b]];}
function latFloor0(a){const g=latFloorRun(a);for(;;){const s=g.next();if(s.done)return s.value;}}
/* Each city's floor follows from the catalog alone, and costs a few milliseconds: idle frames work them out ahead, a
   few cities at a time (latWarm()), your POPs' first, then the financial centres latency customers ask about. */
let LATW=null;const LAT_FIN=['nyc','chi','lon','fra','tok','sin','hkg','ams','ash'];
function latWarm(ms){if(!S||!S.pops)return;latGeoSync();const t=performance.now();
  for(;;){if(!LATW){const a=Object.keys(S.pops).concat(LAT_FIN).find(c=>CITY[c]&&!LATF.has(c));if(!a)return;LATW={a,g:latFloorRun(a)};}
    const s=LATW.g.next();if(s.done){if(!LATF.has(LATW.a))LATF.set(LATW.a,s.value);LATW=null;}if(performance.now()-t>ms)return;}}
// The cable hops: each pair a cable lands at both ends, at the fastest one's km (×1.0 at best: speed of light in glass),
// by city index as in landGraph(). A frozen border closes them too.
function latCables(){if(LATK)return LATK;const n=CITIES.length,best=new Map(),deg=new Int32Array(n);
  for(const c of CABLE_PAIRS){const u=CIDX[c.a],v=CIDX[c.b],k=pairK(u,v),w=c.km*Math.min(1,CAB[c.cid].lat||1);if(u!==v&&!geoNoTalk(c.a,c.b)&&!(best.get(k)<=w))best.set(k,w);}
  for(const k of best.keys()){deg[Math.floor(k/n)]++;deg[k%n]++;}
  const off=new Int32Array(n+1);for(let i=0;i<n;i++)off[i+1]=off[i]+deg[i];const at=off.slice(0,n),nb=new Int32Array(off[n]),w=new Float64Array(off[n]);
  for(const [k,x] of best){const u=Math.floor(k/n),v=k%n;nb[at[u]]=v;w[at[u]++]=x;nb[at[v]]=u;w[at[v]++]=x;}
  return LATK={off,nb,w};}
/* The search itself, over the land hops (landGraph(): your own fiber over land, ×1.1) and the cable hops, closest city
   first from a binary heap: the hops are the pairs something can be built between, about 350 a city, not every pair on
   the map. It pauses every 32 cities, and while landStep() is still building the graph. */
function* latFloorRun(a){while(!landStep())yield;const n=CITIES.length,src=CIDX[a],H={D:new Float64Array(n).fill(Infinity),hp:new Int32Array(n),pos:new Int32Array(n).fill(-1),n:0};let k=0;
  latPush(H,src,0);while(H.n){if((++k&31)===0)yield;latSettle(H,LANDG,latCables(),src);}
  return H.D;}
// A binary heap of the cities found so far, closest first (pos: a city's place in it, -1 not found yet, -2 settled).
function latPush(H,v,d){const {D,hp,pos}=H;D[v]=d;let i=pos[v];if(i<0)i=H.n++;while(i>0){const p=(i-1)>>1,x=hp[p];if(D[x]<=d)break;hp[i]=x;pos[x]=i;i=p;}hp[i]=v;pos[v]=i;}
const landFloorHop=(a,b,km)=>km*landEffTort(a,b,km,false)*1.1/200+latMetro(a,b)+0.05;
const subFloorHop=w=>w/200+SUB_METRO+0.05;
// Settles the closest city and tries every hop out of it (a settled city is never closer by a hop from a farther one).
function latSettle(H,G,C,src){const {D,hp,pos}=H,u=hp[0],x=hp[--H.n],hn=H.n;pos[u]=-2;
  if(hn){const d=D[x];let i=0;for(;;){let c=2*i+1;if(c>=hn)break;if(c+1<hn&&D[hp[c+1]]<D[hp[c]])c++;if(D[hp[c]]>=d)break;hp[i]=hp[c];pos[hp[i]]=i;i=c;}hp[i]=x;pos[x]=i;}
  if(u!==src&&NO_TRANSIT[u])return;
  const ud=D[u],nb=G.nb,km=G.km,ua=CITIES[u].id;
  for(let e=G.off[u],e1=G.off[u+1];e<e1;e++){const v=nb[e],d=ud+landFloorHop(ua,CITIES[v].id,km[e]);if(d<D[v])latPush(H,v,d);}
  for(let e=C.off[u],e1=C.off[u+1];e<e1;e++){const v=C.nb[e],d=ud+subFloorHop(C.w[e]);if(d<D[v])latPush(H,v,d);}}
