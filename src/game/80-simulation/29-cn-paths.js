// Named international products share their actual BGP port, node and span
// budgets. A split is a partition of the original hourly residual after
// caches and peering. Never generate a second "return" copy of a flow.
function ocnPathPlan(o,waves){
  const {E,R2:r,SDi,IPP,FCI,FNJ,FBZ,FREM,NCN,NF}=o;
  const {nx,room,packet,open,init,need,work,times,clients}=waves;
  const rules=S.hub.cnPath?.rules||[];
  if(!rules.length&&!E.some(e=>e.k==='t'&&CN_IGW_GROUP[e.net]))return null;
  const profiles=[],ports=new Map(),paths=r.cnPath={};
  const local=new Set(rules.flatMap(q=>[q.out,q.alt,q.back,q.ret]));
  for(const e of E)if(e.k==='t'&&CN_IGW_GROUP[e.net]){
    const arm=ocnPathArm(e.net),standard=['ctg','cug','cmi'].includes(arm)&&!e.prem;
    profiles[e.xi]={standard,gt:arm==='cn2'&&!e.prem,cap:e.cap};
    if(!local.has(e.id)||!ocnPathPort(e))continue;
    const id=String(e.id);
    if(!ports.has(id))ports.set(id,[]);
    const ok=new Uint8Array(NET_IDS.length);
    for(let j=0;j<NET_IDS.length;j++)ok[j]=e.ok(NET_IDS[j])?1:0;
    ports.get(id).push({x:e.xi,ok,group:CN_IGW_GROUP[e.net],ci:e.ci,domestic:e.cn});
  }
  const nc=CITIES.length,plans=[],curve=new Float64Array(24),temp=new Float64Array(24);
  let waiting=null,active=null,backup=false;
  // Build carrier and AS choices once outside the admission loop. An offshore
  // handoff needs a legal gateway on its IP walk, not just an L2 landing.
  function reachable(ci,key){
    return (ports.get(key)||[]).filter(t=>{
      if(!cnOk()||!Number.isFinite(SDi[ci]?.[t.ci]))return false;
      if(t.domestic)return true;
      const nodes=IPP[ci]?.[t.ci]?.ni;
      return nodes?.every(i=>CN_MAINLAND[i]||i===t.ci)&&nodes.some(i=>CN_IGW[CITIES[i].id]?.includes(t.group));
    });
  }
  function vector(k){return r.tide.series.hub[k]=new Float64Array(24);}
  function monitor(id){
    return {asked:vector(id+'a'),moved:vector(id+'m'),delay:vector(id+'d'),backup:vector(id+'b')};
  }
  for(const x of rules){
    const ci=CIDX[x.a],key=ocnPathKey(x),prefix='path_'+key+'_',byKind=paths[key]={out:monitor(prefix+'o'),back:monitor(prefix+'r')};
    const origin=r.tide.origins[x.a],mix=r.tide.mix[x.a]||{};
    const access={};
    for(const k in mix)access[k]=Math.max(0,mix[k]-(origin?.mix[k]||0));
    const out=reachable(ci,x.out),alt=reachable(ci,x.alt),back=reachable(ci,x.back),ret=reachable(ci,x.ret);
    function rowPlan(row,group,m=access){
      const all=opsTideMix(x.a,m),selected=new Float64Array(24);
      for(const k in m)if(ocnPathKind(k)===x.kind)opsTideAdd(selected,opsTideCurve(x.a,k),m[k]);
      const p=plans[row]||(plans[row]={portions:[],free:new Float64Array(24).fill(1)});
      const portion=new Float64Array(24);
      const claimed=new Float64Array(24);
      if(group)for(const part of group.parts)if(ocnPathKind(part.kind)===x.kind)opsTideAdd(claimed,part.curve,part.g);
      for(let h=0;h<24;h++){
        if(x.period!=='all'&&ocnPathPeak(h)!==(x.period==='peak'))continue;
        let share=all[h]?selected[h]/all[h]:0;
        if(group&&group.union[h])share=(claimed[h]+Math.max(0,group.union[h]-group.asked[h])*share)/group.union[h];
        share=Math.min(p.free[h],share);
        p.free[h]-=share;
        portion[h]=share;
      }
      p.portions.push({tx:1,fraction:portion,trace:byKind.out,first:out,next:alt},
        {tx:0,fraction:portion,trace:byKind.back,first:back,next:ret});
    }
    rowPlan(ci,null);
    if(origin?.row)rowPlan(origin.row,null,origin.mix);
    if(clients)for(let i=0;i<clients.groups.length;i++)if(clients.groups[i].ci===ci)rowPlan(nc+i,clients.groups[i]);
  }
  // run() passes a bound sender so preferred and standby traffic goes
  // through the same TE, eligibility and device accounting as ordinary IP.
  function route(pass,send){
    if(!rules.length)return;
    for(let f=0;f<NF;f++){
      const nr=FNJ[f],slot=waves.slots?.[f],row=slot?nc+slot-1:FCI[f],plan=plans[row];
      if(!plan||NCN[nr]||FREM[f]<=1e-6||pass!==0&&FBZ[f]!==2-pass||!work[row])continue;
      const b=f*24;
      for(let h=0;h<24;h++)curve[h]=init[f]?need[b+h]:FREM[f]*times[24*row+h];
      init[f]=1;
      let failed=0;
      for(let i=0;i<plan.portions.length;i++){
        // Class selection decides which hours use this policy. The flow
        // already knows its endpoints' TX fraction; do not classify it again.
        const part=plan.portions[i],weight=part.tx?o.FTX[f]:1-o.FTX[f];
        let sum=0,mask=0;
        for(let h=0;h<24;h++){
          const amount=curve[h]*part.fraction[h]*weight;
          if(amount>0){mask|=1<<h;sum+=amount;part.trace.asked[h]+=amount;}
          need[b+h]=amount;
        }
        if(!mask)continue;
        open[f]=mask;FREM[f]=sum/work[row];active=part.trace;
        for(let q=0;q<2&&FREM[f]>1e-7;q++){
          backup=q>0;
          const choices=backup?part.next:part.first;
          for(let j=0;j<choices.length&&FREM[f]>1e-7;j++){
            const t=choices[j];
            if(t.ok[nr])send(f,t.x,part.tx);
          }
        }
        failed+=FREM[f];active=null;
      }
      let tail=0,bits=0;
      for(let h=0;h<24;h++){
        const amount=curve[h]*plan.free[h];
        if(amount>1e-9){tail+=amount;bits|=1<<h;}
        need[b+h]=amount;
      }
      if(failed>0){if(!waiting)waiting=new Float64Array(NF);waiting[f]=failed;}
      open[f]=bits;FREM[f]=tail/work[row];
    }
  }
  // A hard shortage on both paths stays unserved. It cannot leak onto
  // the default route afterwards or disappear from the AS demand ledger.
  function finish(){
    if(waiting)for(let f=0;f<NF;f++)FREM[f]+=waiting[f];
  }
  function loss(x,base,P){
    const profile=profiles[x];
    if(!profile||!(profile.cap>0))return base;
    const at=(nx+x)*24;
    let sum=0,lost=0,ms=0;
    if(active){
      ms=P.ms;
      if(ms<0){ms=0;for(let i=0;i<P.path.length;i++)ms+=P.path[i].lat;}
    }
    for(let h=0;h<24;h++){
      const g=packet[h];
      if(!g){temp[h]=0;continue;}
      const busy=ocnPathPeak(h),u=1-Math.min(room[at+h],room[at+24*waves.ex+h])/profile.cap;
      const q=clamp((u-(busy&&profile.standard?.66:.8))/(busy&&profile.standard?.34:.2),0,1);
      const factor=busy?(profile.standard?1.72:profile.gt?1.24:1.04):profile.standard?.83:.98;
      const drop=Math.min(.92,base*factor+q*q*(profile.standard?.15:.085));
      sum+=g;lost+=g*drop;temp[h]=g*(1-drop);
      if(active){
        active.moved[h]+=temp[h];
        active.delay[h]+=temp[h]*(ms+q*q*28+(busy&&profile.standard?9:2));
        if(backup)active.backup[h]+=temp[h];
      }
    }
    // record() applies one scalar ratio to its packet. Preserve exact hourly
    // losses there and in the actual customer trace, without changing bytes
    // taken from any port (discard happens beyond the handoff).
    if(!(sum>0))return base;
    const ratio=1-lost/sum;
    for(let h=0;h<24;h++)packet[h]=temp[h]/ratio;
    return 1-ratio;
  }
  return {route,finish,loss};
}
