// A city / destination-AS pair has exactly one physical demand curve.
// A content contract claims a share of natural demand first. Only its
// hourly excess is new traffic. Private jobs use the L2 solver instead.
const OM_IP_CLIENTS=new Set(['video','short_video','office','game','live','update']);
const omRoutedIP=x=>OM_IP_CLIENTS.has(x.t);
const omRoutedKind=x=>x.t==='cloud'?'cache':x.t;
function omClientService(x,r=R){
  return r?.clients?.[x.id]||{sf:0,sla:0,asked:x.g||0,moved:0,lat:0,jitter:0,loss:1,hot:'',pni:0,cache:0,ix:0,transit:0,protection:0};
}
function omRoutedPlan(r,NN,NC,NE,flow,cacheNets,edgeNets,UT,E){
  const list=omClients();
  if(!list.length)return null;
  const jobs=[],groups=[],index=new Int32Array(NN*NC);
  const extra=new Float64Array(NC),seen=new Set(),slots=new Int32Array(FLB.n+2*list.reduce((n,x)=>n+(x.cities?.length||2),0));
  r.clients={};r.tide.claims=[];
  for(const x of list){
    if(!x?.id||seen.has(x.id)||!(x.g>0)||!Number.isFinite(x.g))continue;
    seen.add(x.id);
    const cities=[...new Set((x.cities?.length?x.cities:x.k.split('|')).filter(isCity))];
    const net=x.net||OM_PARTNER[x.t],ip=omRoutedIP(x),kind=omRoutedKind(x),nj=NET_IDS.indexOf(net);
    const job={x,net,cities,ip,kind,parts:[]};
    jobs.push(job);
    if(!ip)continue;
    const pool=cities.map((c,i)=>Math.max(0,Number(x.cityPool?.[i])||0));
    const sum=pool.reduce((n,v)=>n+v,0);
    for(let i=0;i<cities.length;i++){
      const c=cities[i],ci=CIDX[c],g=x.g*(sum?pool[i]/sum:1/cities.length);
      if(!g)continue;
      const part={c,g,kind,curve:opsTideCurve(c,kind),group:null};
      job.parts.push(part);
      if(nj<0||!S.pops[c])continue;
      const k=ci*NN+nj;
      let p=groups[index[k]-1];
      if(!p){
        p={ci,c,nj,net,union:new Float64Array(24),parts:[],flows:[],base:0,peak:0,asked:new Float64Array(24),
          delivered:new Float64Array(24),egress:new Float64Array(4),links:new Float64Array(NE),exits:new Float64Array(E.length),ms:0,sq:0};
        index[k]=groups.push(p);
      }
      p.parts.push(part);part.group=p;
      opsTideAdd(p.asked,part.curve,g);
    }
  }
  if(!groups.length)return {jobs,groups,extra,slots};
  for(let f=0;f<FLB.n;f++){
    const j=index[FLB.ci[f]*NN+FLB.nj[f]];
    const origin=r.tide.origins[CITIES[FLB.ci[f]].id];
    if(!j||FLB.src[f]||FLB.tx[f]>.5||origin&&f>=origin.start&&f<origin.end)continue;
    const p=groups[j-1];
    p.flows.push(f);p.base+=FLB.rem[f];slots[f]=j;
  }
  for(let i=0;i<groups.length;i++){
    const p=groups[i],{ci,c,nj,net}=p;
    const peak=p.peak=Math.max(p.base,...p.asked),delta=peak-p.base;
    r.demand+=delta;r.cityDem[c]+=delta;r.demTo[net]=(r.demTo[net]||0)+delta;extra[ci]+=delta;
    if(!popUp(c)||UT?.[ci])continue;
    const tx=p.parts.reduce((n,a)=>n+a.g*OCN_PATH_OUT[ocnPathKind(a.kind)],0)/p.parts.reduce((n,a)=>n+a.g,0);
    if(p.base>0){
      for(const f of p.flows){
        FLB.rem[f]*=peak/p.base;
        const claimed=Math.min(1,Math.max(...p.asked)/peak);
        FLB.tx[f]=FLB.tx[f]*(1-claimed)+tx*claimed;
      }
    }else{
      // The same hit ceiling applies to ordinary and contracted content.
      // Live cache misses use a real PNI, exchange or paid transit port.
      const hit=cacheNets.has(net)?.85:edgeNets?.get(net)||0;
      if(hit>0){slots[FLB.n]=i+1;flow(ci,nj,peak*hit,true,false,tx);}
      if(hit<1){slots[FLB.n]=i+1;flow(ci,nj,peak*(1-hit),false,false,tx);}
    }
  }
  return {jobs,groups,extra,slots};
}
// Convert the bid's ordered link IDs back into a checked walk. A protected
// project may switch to its nominated standby. A newly built shortcut cannot
// move it onto a different contract or erase a failure of both reservations.
function omRoutedWalk(a,b,path,links){
  const pin=[a];
  for(const id of path){
    const l=links.get(id),last=pin.at(-1);
    if(!l||!omProtectable(l)||l.a!==last&&l.b!==last)return null;
    const c=l.a===last?l.b:l.a;
    if(pin.includes(c)||c!==b&&isNoTransit(c)||(hyper()||cnCity(a)&&cnCity(b))&&cnCity(a)!==cnCity(c))return null;
    pin.push(c);
  }
  return pin.at(-1)===b?pin:null;
}
// One leg per spoke. The capacity purchased is the sum of the legs. Keeping
// the first leg's id lets a two-site customer keep its old history.
function omRoutedCircuits(plan){
  const requests=[];let links;
  for(const job of plan.jobs){
    if(job.ip)continue;
    const {cities,x,kind}=job,a=cities[0];
    for(let i=1;i<cities.length;i++){
      const b=cities[i],id=i===1?x.id:x.id+'~'+i,g=x.g/(cities.length-1);
      const part={id,c:a,to:b,g,curve:opsTideCurve(a,kind)};job.parts.push(part);
      if(!S.pops[a]||!S.pops[b])continue;
      let pin=null,strands=null;
      if(x.paths?.[0]?.length){
        links??=new Map(S.links.map(l=>[l.id,l]));
        const paths=x.diverse?x.paths:x.paths.slice(0,1);
        for(const ids of paths){
          pin=omRoutedWalk(a,b,ids,links);
          if(pin){strands=ids;break;}
        }
        if(!pin)continue;
        part.backup=strands===paths[0]?paths[1]||[]:[];
      }
      requests.push({id,a,b,kind,bw:g,name:netName(job.net),fast:x.lat>0,pin,strands});
    }
  }
  return requests;
}
// Extra typed curve slots share the ordinary router/edge admission pass.
// Unrelated flows in the same city retain their original service profile.
function omRoutedShapes(plan,r,times,work,demand,NC){
  for(let i=0;i<plan.groups.length;i++){
    const p=plan.groups[i],j=NC+i,o=24*j,a=p.ci*24;
    for(let h=0;h<24;h++){
      const natural=p.base*times[a+h],target=Math.max(natural,p.asked[h]);
      p.union[h]=target;demand[a+h]+=target-natural;
      times[o+h]=target/p.peak;work[j]+=times[o+h];
    }
    r.tide.claims.push({city:p.c,base:p.base,peak:p.peak,parts:p.parts.map(x=>({kind:x.kind,g:x.g}))});
  }
}
// No map, string keys, path copies or object creation inside the hot loop.
// The four counters match EXK. Delay and squared delay are weighted by
// delivered work, including the carrier's handoff beyond the exit city.
function omRoutedTrace(p,packet,factor,e,P){
  let bytes=0;
  for(let i=0;i<24;i++){
    const a=packet[i]*factor;
    bytes+=a;p.delivered[i]+=a;
  }
  p.egress[e.kx]+=bytes;p.exits[e.xi]+=bytes;
  let ms=P.ms;
  if(ms<0){
    ms=0;
    for(let i=0;i<P.path.length;i++)ms+=P.path[i].lat;
    P.ms=ms;
  }
  for(let i=0;i<P.path.length;i++)p.links[P.path[i].i]+=bytes;
  ms+=(e.ho?e.ho[p.nj]:0)+(e.kx===0?2:e.kx===1?.4:e.kx===2?.2:.05);
  p.ms+=bytes*ms;p.sq+=bytes*ms*ms;
}

// Reclaiming a ring twice would underwrite two simultaneous failures with
// the same wave. Each route reserves residual capacity on every hop. The
// exclusion set follows the actual primary and physical landing/trench risk.
function omRoutedReserve(graph,part,primary){
  if(!primary.length)return 0;
  const avoid=new Set(primary.flatMap(omRisks)),a=part.c,b=part.to;
  const width=new Map([[a,part.g]]),prev=new Map(),q=[a];
  for(let i=0;i<q.length;i++){
    const c=q[i];
    if(c===b||c!==a&&isNoTransit(c))continue;
    for(const e of graph.adj.get(c)||[]){
      if(e.risks.some(r=>avoid.has(r))||part.backup&&!part.backup.includes(e.l.id))continue;
      const v=e.l.a===c?e.l.b:e.l.a;
      if(cnCity(a)===cnCity(b)&&cnCity(a)!==cnCity(v))continue;
      const g=Math.min(width.get(c),e.room,graph.router[v]||0,graph.router[c]||0);
      if(g<=(width.get(v)||0))continue;
      width.set(v,g);prev.set(v,{c,e});q.push(v);
    }
  }
  const g=width.get(b)||0;
  if(!g)return 0;
  graph.router[a]-=g;
  for(let u=b;u!==a;){
    graph.router[u]-=g;
    const {e,c}=prev.get(u);
    e.room-=g;u=c;
  }
  return g;
}
// IP failover needs a different handoff and a legal, independent path to
// it. Reuse the public route trees, including gateway spurs. A cache cannot
// source a miss, two prepended views of one port are still one port, and
// buying two ports on the same upstream does not protect against its loss.
function omRoutedIpBackup(plan,guard,p,part,primary){
  const used=new Set(),upstream=new Set(),risks=new Set(primary.flatMap(omRisks));
  for(const e of plan.E)if(p.exits[e.xi]>0){
    used.add(e.ek);if(e.k==='t')upstream.add(e.net);
  }
  const tree=plan.IPD[p.ci];
  let best=0,pick=null;
  for(const e of plan.okBy[p.net]||[]){
    if(e.k==='c'||used.has(e.ek)||e.k==='t'&&upstream.has(e.net)||!Number.isFinite(tree?.[e.ci]))continue;
    let left=Math.min(part.g,guard.ports[e.xi]);
    if(left<=best)continue;
    const path=plan.IPP[p.ci]?.[e.ci]||walkP(plan.SPi[p.ci],p.ci,e.ci);
    const links=[];
    for(const edge of path.path){
      let span=null;
      for(const l of edge.links||[]){
        if(l.l2Only||omRisks(l).some(x=>risks.has(x)))continue;
        const candidate=guard.all.get(l.id);
        if(candidate&&candidate.room>(span?.room||0))span=candidate;
      }
      if(!span){left=0;break;}
      links.push(span);left=Math.min(left,span.room);
    }
    for(const i of path.ni)left=Math.min(left,guard.router[CITIES[i].id]||0);
    if(left>best){best=left;pick={links,e,nodes:path.ni};}
    if(best>=part.g)break;
  }
  if(!pick)return 0;
  guard.ports[pick.e.xi]-=best;
  for(const l of pick.links)l.room-=best;
  for(const i of pick.nodes)guard.router[CITIES[i].id]-=best;
  return best;
}
function omRoutedMeter(plan,r,edges){
  const series=r.tide.series.hub,byId=new Map(r.hubFlows.map(x=>[x.id,x]));
  const edgeList=Object.values(edges),linkById=new Map(S.links.map(l=>[l.id,l]));
  let guard=null;
  for(const job of plan.jobs){
    const {x,ip,parts,net}=job;
    const requested=job.requested=new Float64Array(24),actual=new Float64Array(24);
    const kinds=new Float64Array(4);
    let lat=0,protectedG=0,worst=0,hot='',hours=0,sq=0,ms=0;
    const dual=x.diverse||x.service==='protected';
    if(dual&&!guard){
      guard=omGuardGraph(r,x);guard.router={};
      const hold=1-S.hub.market.reserve/100;
      for(const c in r.nodeCap)guard.router[c]=Math.max(0,r.nodeCap[c]*hold-(r.nodeLoad[c]||0));
      guard.ports=Float64Array.from(plan.E,e=>Math.max(0,e.cap*hold-e.used));
    }
    function watch(l){
      const use=(r.load[l.id]||0)/Math.max(1e-6,capOf(l));
      if(use>worst){worst=use;hot=l.id;}
    }
    for(const part of parts){
      opsTideAdd(requested,part.curve,part.g);
      if(ip){
        const p=part.group;
        if(!p)continue;
        const after=plan.before[p.ci]>0?clamp(r.citySrv[p.c]/plan.before[p.ci],0,1):0;
        let work=0;
        for(let h=0;h<24;h++){
          const amount=part.curve[h]*part.g;
          const got=amount*Math.min(1,p.delivered[h]*after/(p.union[h]||1));
          actual[h]+=got;work+=got;
        }
        const volume=p.egress.reduce((n,g)=>n+g,0),share=volume>0?work/volume:0;
        for(let i=0;i<4;i++)kinds[i]+=p.egress[i]*share;
        ms+=p.ms*share;sq+=p.sq*share;hours+=work;
        const primary=[];
        for(const e of edgeList)if(p.links[e.i])for(const l of e.links||[])if(!l.l2Only&&r.load[l.id]>0){
          watch(l);primary.push(l);
        }
        if(dual&&work>0)protectedG+=omRoutedIpBackup(plan,guard,p,part,primary);
      }else{
        const flow=byId.get(part.id),row=series[part.id];
        if(row)opsTideAdd(actual,row,1);
        if(!flow?.used)continue;
        const links=flow.strands.map(id=>linkById.get(id)).filter(Boolean);
        for(const l of links)watch(l);
        const value=r.l2lat[part.id]||0;
        if(Number.isFinite(value)){
          lat=Math.max(lat,value);
          ms+=value*flow.used;sq+=value*value*flow.used;hours+=flow.used;
        }
        if(dual)protectedG+=omRoutedReserve(guard,part,links);
      }
    }
    if(!hot)hot=S.links.find(l=>edgeKey(l)===x.k&&linkDown(l))?.id||'';
    const average=hours>0?ms/hours:0;
    // Delay variance includes path changes and queue variation on the
    // busiest actual hop. The unloaded propagation delay is one-way.
    let queue=0,variance=0;
    if(hot){
      const curve=r.tide.series.load[hot],cap=capOf(linkById.get(hot));
      if(curve&&cap>0)for(const g of curve){
        const u=clamp(g/cap,0,1),q=u*u/(1.05-u);
        queue+=q/24;variance+=q*q/24;
      }
    }
    const jitter=Math.sqrt(Math.max(0,(hours?sq/hours:0)-average*average+variance-queue*queue));
    const peak=Math.max(...requested);
    r.hubBw[x.id]=peak;series[x.id]=actual;
    r.clients[x.id]={net,ip,asked:x.g,moved:0,sf:0,sla:0,loss:1,hot,
      lat:(ip?average:lat)+queue,jitter,protection:clamp(protectedG/x.g,0,1),
      pni:hours?kinds[2]/hours:0,cache:hours?kinds[3]/hours:0,ix:hours?kinds[1]/hours:0,transit:hours?kinds[0]/hours:0};
    if(ip){
      const [a,b]=x.k.split('|');
      const flow=job.trace={id:x.id,ip:true,net,physical:Math.max(...actual),allocated:peak,peak,used:0,
        city:a,to:b,kind:x.t,route:[],split:true,pool:x.id,local:false,fast:false};
      r.hubFlows.push(flow);
    }
  }
}
function omRoutedClose(plan,r){
  for(const job of plan.jobs){
    const {x,requested,trace}=job,s=r.clients[x.id],curve=r.tide.series.hub[x.id];
    let wanted=0,got=0,peakLoss=0;
    const busy=Math.max(...requested)*.85;
    for(let h=0;h<24;h++){
      wanted+=requested[h];got+=Math.min(curve[h],requested[h]);
      if(requested[h]>0&&requested[h]>=busy)peakLoss=Math.max(peakLoss,1-curve[h]/requested[h]);
    }
    s.sf=wanted>0?clamp(got/wanted,0,1):0;
    if(s.sf>1-1e-9)s.sf=1;
    s.moved=x.g*s.sf;s.loss=Math.max(1-s.sf,peakLoss);
    if(trace)trace.used=trace.peak*s.sf;
    let sla=s.sf;
    if(x.lat>0&&s.lat>x.lat)sla*=x.lat/s.lat;
    if(x.jitter>0&&s.jitter>x.jitter)sla*=x.jitter/s.jitter;
    if(x.diverse||x.service==='protected')sla*=.5+.5*s.protection;
    s.sla=clamp(sla,0,1);
  }
}

// A bid may join two cities without a direct span. Use the same L2 risk
// units and free room as a protected wholesale quote. An end in the
// mainland must never gain a domestic shortcut through a foreign city.
function omClientCorridor(k,r=R){
  if(!opsOn()||!omRouteOk(k))return null;
  const [a,b]=k.split('|');
  if(!S.pops[a]||!S.pops[b]||!popUp(a)||!popUp(b)||hyper()&&cnCity(a)!==cnCity(b))return null;
  const ai=CIDX[a],bi=CIDX[b],local=hyper()||cnCity(a)&&cnCity(b);
  const {all}=omGuardGraph(r,null,true),adj=new Array(CITIES.length);
  for(const e of all.values()){
    const {l}=e;
    if(local&&(cnCity(l.a)!==cnCity(a)||cnCity(l.b)!==cnCity(a)))continue;
    const u=CIDX[l.a],v=CIDX[l.b],step={...e,ai:u,bi:v,ms:linkLat(l)+.05};
    (adj[u]||=[]).push([v,step]);(adj[v]||=[]).push([u,step]);
  }
  function find(avoid){
    const skip=avoid?(v,e)=>e.risks.some(x=>avoid.has(x)):null;
    const tree=dijkstra(adj,ai,e=>e.ms,skip,bi);
    return Number.isFinite(tree.D[bi])?walkI(tree.P,ai,bi).path.reverse():[];
  }
  const main=find(null);
  if(!main.length)return null;
  const spare=Math.floor(Math.min(...main.map(e=>e.room)));
  if(!(spare>0))return null;
  const risks=new Set(main.flatMap(e=>e.risks)),backup=find(risks);
  const base=Math.min(...main.map(e=>omBase(e.l))),load=Math.max(...main.map(e=>r.load[e.l.id]||0));
  const km=main.reduce((n,e)=>n+e.l.km,0),lat=main.reduce((n,e)=>n+e.ms,0);
  const protectedG=backup.length?Math.floor(Math.min(spare,...backup.map(e=>e.room))):0;
  return {a,b,k,km,lat,sub:main.some(e=>e.l.sub),base,stock:base,cap:base,load,cut:0,wave:null,
    sale:spare,spare,node:spare,use:load/base,lease:0,held:0,protected:protectedG,
    paths:[main,backup].map(path=>path.map(e=>e.l.id))};
}
