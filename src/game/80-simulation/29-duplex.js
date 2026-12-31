function duplexShare(b){
  if(!b)return DUPLEX_TX.eye;
  if(b.type==='tcust'&&NET[b.net])return txCont(NET[b.net])/1000;
  if(BIZ_T[b.type]?.orbit)return DUPLEX_TX.isp;
  return DUPLEX_TX[b.type]??DUPLEX_TX.dia;
}
const duplexSource=(b,tx=duplexShare(b))=>tx>.5;
const duplexRaw=b=>b?.type==='ingest';
function duplexMix(px){
  const pools={};
  function add(c,g,tx,source,raw=false){
    const m=pools[c]||(pools[c]={source:0,access:0,up:0,out:0,raw:0,rawUp:0});
    if(source){m.source+=g;m.out+=tx*g;}
    else if(raw){m.raw+=g;m.rawUp+=tx*g;}
    else{m.access+=g;m.up+=tx*g;}
  }
  for(const b of S.biz){
    const t=BIZ_T[b.type];
    if(t.l2||t.fiber||t.cloud||t.event&&!eventLive(b))continue;
    const tx=duplexShare(b);
    if(t.orbit){
      const at=px?.gs[b.id],parts=px?.gx[b.id];
      if(parts)for(const [c,g] of parts)add(c,g,tx,false);
      else if(at)add(at,px.term[b.id],tx,false);
    }else add(b.city,b.bw,tx,duplexSource(b,tx),duplexRaw(b));
  }
  return pools;
}
// Emit all downloads at this site before the first source stream.
// This keeps a busy upstream from consuming the request side of downloads.
// Uncacheable RX workloads (dataset ingest) skip local video caches without
// averaging their RX-heavy direction into the TX-heavy origin pool.
function duplexFlows(flow,m,ci,tx,access,source,eye,biz,weights,thr,loc,r,mtu,kr,cache,edge,protect,raw=0,rawTx=DUPLEX_TX.ingest){
  const sp=protect&&access>eye&&eye>0,up=m?.source?m.out/m.source:0,accessAll=access+raw;
  for(let p=0;p<(source>0?2:1);p++){
    if(p&&r.tide){
      const u=r.tide.origins[CITIES[ci].id];
      u.start=FLB.n;u.tx=accessAll>0?(access*tx+raw*rawTx)/accessAll:tx;u.up=up;u.access=accessAll;u.source=source;
    }
    const amount=p?source:accessAll;
    if(!(amount>0))continue;
    const split=!p&&sp?2:1;
    for(let j=0;j<NETS.length;j++){
      const id=NETS[j].id;
      if(!weights[j]||loc&&!r.reachable[id])continue;
      const g=weights[j]*thr(id)*(mtu&&mtu.net===id?mtu.f:1)*(kr&&S.ev.krroute>S.day&&id==='fbk'?.8:1);
      if(!(g>0))continue;
      if(p){flow(ci,j,g*source,false,!!protect,up,true);continue;}
      if(access>0){
        const hit=cache.has(id)?.85:edge?.get(id)||0;
        for(let q=0;q<split;q++){
          const a=(sp?(q?eye:access-eye):access)*g;
          const share=sp?(q?DUPLEX_TX.eye:(access*tx-eye*DUPLEX_TX.eye)/(access-eye)):tx;
          const priority=protect&&(sp?!q:eye===0&&biz>0);
          if(hit)flow(ci,j,a*hit,true,priority,share);
          if(hit<1)flow(ci,j,a*(1-hit),false,priority,share);
        }
      }
      if(raw>0)flow(ci,j,raw*g,false,!!protect,rawTx,2);
    }
  }
  if(source&&r.tide)r.tide.origins[CITIES[ci].id].end=FLB.n;
}
// The three queues share physical paths, but a loss on one queue must not
// mark another customer's bandwidth as missing. Only totals leave the solver.
// Access includes residential demand unless RouteScript protects business flows.
function ipMeter(pools,nc,protect){
  return {pools,protect,end:0,asked:new Float64Array(3*nc),got:new Float64Array(3*nc)};
}
// A client and ordinary traffic can peak at different hours. Attribute
// the delivered share of each hour's union, then convert back to peak Gbps.
function ipClaimDelivery(w,claim,factor){
  const ci=claim.ci,off=24*ci;
  let delivered=0;
  for(let h=0;h<24;h++){
    const total=claim.union[h];
    if(total>0)delivered+=w.packet[h]*w.times[off+h]/total;
  }
  return delivered*claim.base*factor/(w.work[ci]||1);
}
function ipMeterFinish(m,r){
  const shares=r.ipPools={};
  for(const c in m.pools){
    const i=3*CIDX[c],lost=r.wrLoss?.[c]||0,srv=r.citySrv[c]||0;
    const keep=lost>0?srv/(srv+lost):1;
    if(!m.asked[i]&&!m.asked[i+1]&&!m.asked[i+2])continue;
    const a=shares[c]=[null,null,null];
    for(let j=0;j<3;j++)if(m.asked[i+j]>1e-6)a[j]=clamp(m.got[i+j]*keep/m.asked[i+j],0,1);
  }
}
// The symmetric L2 solver reserves once, before IP. Its scalar reservation
// applies to each direction. A shared satellite span keeps one budget.
function duplexOpen(edges){
  for(const k in edges){
    const e=edges[k];
    e.res0=e.res1=e.res;e.ld0=e.ld1=e.ld;
  }
}
const DUPLEX_PORTS=['useT','useIx','usePni','useCache'];
function duplexPorts(r,E){
  for(const e of E){
    const k=DUPLEX_PORTS[e.kx],a=r[k+'Dir'][e.id]||=[0,0];
    a[0]+=e.rx;a[1]+=e.tx;r[k][e.id]=Math.max(a[0],a[1]);
  }
}
function duplexBundle(r,e,LK){
  if(!e.links.length)return;
  r.corridorDir[e.id]=[e.ld0,e.ld1];
  if(e.links.length===1){
    const l=e.links[0];r.loadDir[l.id]=l.a===e.a?[e.ld0,e.ld1]:[e.ld1,e.ld0];
    r.load[l.id]=e.ld;return;
  }
  const list=LK.get(e)||l2Links(e);
  for(let d=0;d<2;d++){
    let left=d?e.ld1:e.ld0;
    for(const x of list)left-=x.put;
    for(let i=0,j;i<list.length;i=j){
      let free=0;
      for(j=i;j<list.length&&list[j].ord===list[i].ord;j++){
        const x=list[j];
        if(!x.l.l2Only)free+=Math.max(0,x.c-x.put);
      }
      const take=clamp(left,0,free);
      for(let h=i;h<j;h++){
        const x=list[h],l=x.l,row=r.loadDir[l.id]||=[0,0];
        const add=take&&!l.l2Only?take*Math.max(0,x.c-x.put)/free:0;
        row[l.a===e.a?d:1-d]=x.put+add;
        if(d)r.load[l.id]=Math.max(row[0],row[1]);
        if(x.put>1e-9)r.l2put[l.id]=x.put;
      }
      left-=take;
    }
  }
}

// Charters, replication and flood hauls can traverse walks stored in either
// order. A circuit has no tx argument and retains its symmetric reservation.
function duplexHaulRoom(e,from,tx,keep=0){
  if(!e.links.length)return e.res-keep;
  const a=from===e.ai?tx:1-tx;
  return Math.min(a?(e.res0-keep)/a:Infinity,a<1?(e.res1-keep)/(1-a):Infinity);
}
function duplexHaul(path,ni,src,tx,amount){
  const share=ni[0]===src?tx:1-tx;
  for(let k=0;k<path.length;k++){
    const e=path[k],a=ni[k]===e.ai?share:1-share;
    const ab=e.links.length?a*amount:amount,ba=e.links.length?(1-a)*amount:amount;
    e.ld0+=ab;e.ld1+=ba;e.ld=Math.max(e.ld0,e.ld1);
    e.res0=Math.max(0,e.res0-ab);e.res1=Math.max(0,e.res1-ba);e.res=Math.min(e.res0,e.res1);
  }
}
