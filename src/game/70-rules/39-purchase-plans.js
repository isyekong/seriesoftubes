/* The basket holds one change per service. Quote in display order, reserving ports in a
   temporary inventory. Simulate the chosen combination with one real routing pass. */
const PROC_LIMIT=100;
function procStock(){
  const copy={...S,pops:{...S.pops},pni:S.pni.slice(),transit:S.transit.slice(),caches:S.caches.slice(),
    ixp:{...S.ixp},ixn:{...S.ixn},rs:{...S.rs},rsp:Object.fromEntries(Object.entries(S.rsp||{}).map(([g,stock])=>[g,{...stock}]))};
  return copy;
}
function procProject(q){
  const {c,k,id,op,old,tier,n}=q;
  if(k==='r'){
    const p=S.pops[c]={...old},rt=old.routers||1,g=old.rgen||0;
    const t=q.source==='shelf'?shelfTake(g,1):null;
    rMix(p,rt,1,t?t.d:q.source?S.day-USED_AGE:S.day);
    p.ru=(p.ru||0)+(t?t.u:q.source?1:0);p.routers=rt+1;return;
  }
  if(k==='ix'){S.ixp[id]=tier;S.ixn[id]=n;if(!old)S.rs[id]=true;return;}
  if(k==='c'){
    if(op==='remove')S.caches=S.caches.filter(x=>x!==old);
    else S.caches.push({city:c,net:id,id:'pc-'+procKey(q),...q.box});
    return;
  }
  const list=k==='p'?S.pni:S.transit;
  const next={...old,city:c,net:id,id:old?.id||'pc-'+procKey(q),tier:Math.max(0,tier),n,ready:0};
  if(k==='p')next.g1=tier===-1||!!(old?.g1&&op!=='buy');
  else if(!old){next.tm=q.term;next.premium=premOnlyAt(NET[id],c);}
  if(old)list[list.indexOf(old)]=next;else list.push(next);
}
function procQuoteKey(q){
  return [procKey(q),q.op,q.tier,q.term,q.old?.id,q.old?.tier,q.old?.n,q.old?.g1,q.old?.ready,q.old?.up?.ready,q.old?.tEnd,q.state,q.code,
    q.cost,q.base,q.commit,q.commitG,q.usage,q.free,q.slots,q.lead,q.cap,q.g,q.saved,q.perG,q.fee,q.box?.site,q.source];
}
function procPlan(items,budget={}){
  const base=S,rows=[],approved=[],seen=new Set(),offsets=new Map(),cash=S.cash;
  const upfront=budget.upfront??Infinity,monthly=budget.monthly??Infinity;
  let cost=0,gross=0,saved=0;
  S=procStock();
  try{
    for(const a of items){
      let q=procQuote(a);
      if(!q)q={...a,ok:false,code:'stale',why:tr('proc.changed')};
      rows.push(q);
      const skip=(code,why)=>{q.ok=false;q.code=code;q.why=why;};
      if(seen.has(procKey(a))||approved.length>=PROC_LIMIT)skip('limit',tr('proc.limit'));
      if(!q.ok)continue;
      if(cost+q.cost>upfront){skip('budget',tr('proc.cap_setup'));continue;}
      // The same transit port may feed several PNIs. Apply its commit once to the aggregate reduction.
      let reduced=saved;
      const delta=new Map(offsets);
      if(q.redirect>0)for(const [id,g] of Object.entries(q.offset))delta.set(id,(delta.get(id)||0)+g*q.redirect/q.v.t);
      if(delta.size&&(q.redirect>0||q.k==='t')){
        // A later transit upgrade can raise a partially bypassed contract's minimum.
        // Price the bypass again with the new minimum before testing the monthly cap.
        const ports=S.transit;
        try{
          if(q.k==='t'){S.transit=ports.slice();procProject(q);}
          const L=[];
          for(const [id,g] of delta){const t=S.transit.find(x=>x.id===id);if(t)L.push([t,R.p95[id]??(R.useT[id]||0),g]);}
          reduced=txSaved(L);
        }finally{S.transit=ports;}
      }
      const bill=gross+q.base+q.usage+q.commit;
      if(bill-reduced>monthly+1e-8){skip('monthly',tr('proc.cap_monthly'));continue;}
      for(const [id,g] of delta)offsets.set(id,g);
      q.saved=reduced-saved;q.mo=bill-gross-q.saved;
      cost+=q.cost;gross=bill;saved=reduced;S.cash-=q.cost;
      approved.push(q);seen.add(procKey(a));procProject(q);
    }
  }finally{S=base;}
  const mo=gross-saved;
  return {rows,approved,cost,mo,saved,left:cash-cost,key:JSON.stringify([cash,upfront,monthly,rows.map(procQuoteKey)])};
}
function procMetrics(city){
  const all=hotPorts(),hot=city?all.filter(x=>x.city===city):all;
  return {day:S.day,served:R.served,demand:R.demand,bill:R.costMo,local:city?R.citySrv[city]||0:R.served,
    delay:city?R.latFar?.[city]?.ms||0:Math.max(0,...Object.values(R.latFar||{}).map(x=>x.ms||0)),hot:hot.length,
    first:hot[0]?hot[0].lab:''};
}
function procTrial(plan,city){
  if(!plan.approved.length)return null;
  const base=S,r=R,gen=RW.gen,idx=PNIX,hot=UI.hotMap,cache={...RC};
  try{
    S=JSON.parse(JSON.stringify(base));S.ixn=S.ixn||{};
    for(const q of plan.approved)procProject({...q,old:procService(q)});
    compute();
    // Project a steady 95th percentile at the new loads. Avoid adding savings per candidate to this total.
    const m=procMetrics(city);
    const cost=p=>realEco()?txBill(S.transit,p):S.transit.reduce((a,t)=>a+transitMo(t,p[t.id]||0,null),0);
    m.bill+=cost(R.useT)-cost(R.p95);
    return m;
  }finally{S=base;R=r;RW.gen=gen;PNIX=idx;UI.hotMap=hot;Object.assign(RC,cache);}
}
function procApply(q){
  const {c:city,id:net,old,k,op,tier,term}=q,lag=op==='lag'||op==='less',d=op==='less'?-1:1;
  if(k==='r')ACT.addRouter({city});
  else if(k==='p'){
    if(lag)ACT.lagP({id:old.id,d});else if(op==='down')ACT.downP({id:old.id});else ACT.pni({city,net,tier});
  }else if(k==='ix'){
    if(lag)ACT.lagIx({city:net,d});else if(op==='down')ACT.downIx({city:net});else{ACT.buyIx({city:net,tier});if(!old&&S.ixp[net]!==undefined&&!S.rs[net])ACT.rs({city:net});}
  }else if(k==='t'){
    if(lag)ACT.lagT({id:old.id,d});else if(op==='down')ACT.downT({id:old.id});else ACT.buyTransit({city,net,tier,term});
  }else if(k==='c'){if(op==='remove')ACT.rmCache({id:old.id});else ACT.cache({city,net});}
}
function procFingerprint(a){
  const x=procService(a);
  if(a.k==='c')return cachesAt(a.c).filter(b=>b.net===a.id).length;
  return JSON.stringify([x?.id,x?.tier,x?.n,x?.g1,x?.up?.n,x?.up?.tier,x?.routers]);
}
function procExecute(items,budget,key){
  if(!S||S.lost||pzOn()||chFrozen())return {changed:true};
  const plan=procPlan(items,budget);
  if(plan.key!==key||!plan.approved.length)return {changed:true,plan};
  const before=procMetrics(),cash=S.cash,done=[];
  opsQuiet(()=>{for(const q of plan.approved){
    const live=procQuote(q);
    if(!live?.ok||q.cost!==live.cost||q.base!==live.base||q.commit!==live.commit||q.usage!==live.usage)break;
    const pre=procFingerprint(q);
    procApply(live);
    if(pre===procFingerprint(q))break;
    done.push(live);
  }});
  if(done.length){
    const mo=done.length===plan.approved.length?plan.mo:done.reduce((v,q)=>v+q.mo,0);
    procRecord(done,before,cash-S.cash,mo);after();
  }
  return {done,cost:cash-S.cash,plan,changed:done.length!==plan.approved.length};
}
// Deliveries are followed for one billing month. The comparison uses network totals and
// records demand too, so other orders and organic growth aren't attributed to one port.
const procLedger=()=>S.proc||(S.proc={log:[],policies:[],mute:[]});
function procRecord(done,before,cost,mo){
  const box=procLedger(),ids=done.map(q=>procService(q)).filter(x=>x&&(x.up?.ready>S.day||x.ready>S.day)).map(x=>x.id);
  const item={d:S.day,items:done.map(procIntent),cost,mo,ids,before,n:0,sum:{served:0,demand:0,bill:0,hot:0}};
  if(!ids.length)item.start=S.day;
  box.log.unshift(item);box.log.length=Math.min(box.log.length,24);
}
function procDay(d){
  if(!S.proc?.log?.length)return;
  let m;
  for(const item of S.proc.log){
    if(item.n>=30||item.cancelled||item.d>=d||item.last===d)continue;
    if(item.start===undefined){
      const ps=item.ids.map(id=>S.pni.find(p=>p.id===id));
      if(ps.some(p=>!p)){item.cancelled=true;continue;}
      if(ps.some(p=>!pniOn(p)||p.up))continue;
      item.start=d;
    }
    m=m||procMetrics();item.last=d;item.n++;
    for(const k of ['served','demand','bill','hot'])item.sum[k]+=m[k];
  }
}
function procSanitize(s){
  const p=s.proc;if(!p)return;
  const arr=(a,n)=>Array.isArray(a)?a.slice(0,n):[],valid=x=>x&&typeof x==='object',ok=n=>Number.isFinite(n)&&Math.abs(n)<1e18,
    data=m=>valid(m)&&['served','demand','bill','hot'].every(k=>ok(m[k])),goal=x=>own(PROC_GOALS,x.goal),
    limits=x=>[x.upfront,x.monthly].every(v=>v==null||ok(v)&&v>=0);
  const policies=arr(p.policies,8).filter(x=>valid(x)&&goal(x)&&limits(x)&&(!x.city||isCity(x.city))&&typeof x.name==='string')
    .map(x=>({name:x.name.slice(0,40),goal:x.goal,city:x.city,...(typeof x.size==='string'&&x.size!==''&&Number.isInteger(+x.size)&&+x.size>=-1&&+x.size<PORT.length?{size:String(+x.size)}:{}),upfront:x.upfront,monthly:x.monthly,runs:arr(x.runs,8).filter(r=>valid(r)&&ok(r.day)&&ok(r.cost)&&ok(r.n))}));
  const mute=arr(p.mute,48).filter(x=>valid(x)&&typeof x.key==='string'&&x.key.length<180&&ok(x.until));
  const log=arr(p.log,24).filter(x=>valid(x)&&ok(x.d)&&ok(x.cost)&&ok(x.mo)&&Number.isInteger(x.n)&&x.n>=0&&x.n<=30&&data(x.before)&&data(x.sum)&&
    Array.isArray(x.ids)&&x.ids.length<=PROC_LIMIT&&x.ids.every(id=>typeof id==='string')&&Array.isArray(x.items)&&x.items.length<=PROC_LIMIT&&
    x.items.every(a=>valid(a)&&isCity(a.c)&&typeof a.id==='string'&&own(PROC_KINDS,a.k))&&(x.start===undefined||ok(x.start)));
  s.proc={log,policies,mute};
}
