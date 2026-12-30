// Public IP only. The IGP still supplies physical paths for circuits, private hauls and foreign transit.
const CN_MAINLAND=CITIES.map(c=>!!c.cn);
function cnIpAnchors(pops){
  const IGWS=[],down=new Set();
  for(const c of pops){const i=CIDX[c];if(!(nodeCap(c)>0))down.add(i);else if(isCnIgw(c))IGWS.push(i);}
  // A legacy wave keeps its capacity, loss tier and private service.
  // The landing itself never grants a public gateway licence.
  return {IGWS,down};
}
// One domestic tree per mainland city and one outward tree per gateway. Once outside, an outward
// search can never enter the mainland again. Inbound traffic takes the reverse of that same walk.
// Only a cut-off source may use its own dish, as in pieRelink(). TE supplies its own residual limits.
function cnIpSearch(adj,IGWS,wf,skip,dish=-1){
  const dom=[],out=[];
  const weight=dish<0?wf:e=>e.bh&&e.ai===dish?PIE_BH_W:wf(e);
  const closed=(v,e)=>!((e.ipcap!==undefined?e.ipcap:e.cap)>0)||(e.w===Infinity&&!(e.bh&&e.ai===dish))||skip(v,e);
  const domestic=m=>dom[m]||(dom[m]=dijkstra(adj,m,weight,(v,e)=>!CN_MAINLAND[v]||closed(v,e)));
  const outward=g=>out[g]||(out[g]=dijkstra(adj,g,weight,(v,e)=>
    (CN_MAINLAND[v]&&!CN_MAINLAND[e.ai===v?e.bi:e.ai])||closed(v,e)));
  const anchored=m=>IGWS.some(g=>domestic(m).D[g]<Infinity);
  // Only exits need a physical walk. The other distances still participate in reachability.
  function route(src,dst,walk=true){
    const forward=CN_MAINLAND[src],m=forward?src:dst,f=forward?dst:src,A=domestic(m);
    let g=-1,d=Infinity;
    if(CN_MAINLAND[f])d=A.D[f];
    else for(const i of IGWS){if(A.D[i]===Infinity)continue;
      const sum=A.D[i]+outward(i).D[f];if(sum<d){g=i;d=sum;}}
    if(!walk||d===Infinity)return {d,path:null};
    const path=walkI(A.P,m,g<0?f:g).path.reverse();
    if(g>=0)path.push(...walkI(out[g].P,g,f).path.reverse());
    return {d,path:forward?path:path.reverse()};
  }
  return {anchored,route};
}
// A gateway on a spur is visited out and back. Count both legs for latency and traceroute, but
// charge each physical edge and router just once. Keep the same fields and order as walkP().
function cnIpPath(src,dst,walk){
  // On returning from a spur, the next edge starts at the junction again. ni deliberately
  // contains that router only once, so it cannot also index traversal directions.
  const path=[],ni=[src],from=[];let ms=0,u=src;
  for(const e of walk){ms+=e.lat;if(!path.includes(e)){path.push(e);from.push(u);}
    u=e.ai===u?e.bi:e.ai;if(u!==dst&&!ni.includes(u))ni.push(u);}
  if(dst!==src)ni.push(dst);
  return {path,ni,from,dead:0,ms,fg:0};
}
function cnIpDetour(adj,src,dst,IGWS,wf,skip){
  const {d,path}=cnIpSearch(adj,IGWS,wf,skip).route(src,dst);
  return path?{d,P:cnIpPath(src,dst,path)}:null;
}
function cnIpRoutes(pops,remote,adj,EA,SDi,R2,E,PX){
  const IPP=[];
  if(!pops.some(cnCity)&&!remote.some(cnCity))return {IPD:SDi,IPP,IGWS:[],key:''};
  const {IGWS,down}=cnIpAnchors(pops,EA),IPD=SDi.slice(),cities=pops.concat(remote).map(c=>CIDX[c]),
    mainland=cities.filter(i=>CN_MAINLAND[i]),exits=new Set(E.map(e=>CIDX[e.city])),
    make=dish=>cnIpSearch(adj,IGWS,e=>e.w,v=>down.has(v),dish),regular=make(-1);
  for(const src of cities){
    const ip=PX&&PX.bh.some(e=>e.ai===src)?make(src):regular;
    if(CN_MAINLAND[src]&&(down.has(src)||!ip.anchored(src)))(R2.cnNoIgw||(R2.cnNoIgw={}))[CITIES[src].id]=1;
    if(!SDi[src])continue; // A remote exchange can be a destination, never a source.
    const D=IPD[src]=SDi[src].slice(),paths=IPP[src]=[];
    for(const dst of CN_MAINLAND[src]?cities:mainland){
      if(src===dst)continue;
      if(down.has(src)||down.has(dst)){D[dst]=Infinity;continue;}
      const r=ip.route(src,dst,exits.has(dst));D[dst]=r.d;
      if(r.path)paths[dst]=cnIpPath(src,dst,r.path);
    }
  }
  // rcGraphKey already includes every edge's endpoints and weight, but not router liveness or dark capacity.
  const key='|igw:'+IGWS.join(',')+'|down:'+Array.from(down).join(',')+'|dark:'+EA.filter(e=>!((e.ipcap!==undefined?e.ipcap:e.cap)>0)).map(e=>e.i).join(',');
  return {IPD,IPP,IGWS,key};
}
