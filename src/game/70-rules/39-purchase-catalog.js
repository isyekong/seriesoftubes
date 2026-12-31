/* City and network views of procurement. Lists are descriptive; only the reviewed basket is payable. */
function procPniCandidate(c,r){
  const id=r.n.id,v=r.v;
  return {k:'p',c,id,tier:v?.tier??r.pn?.tier??pniMin(id),op:'buy'};
}
function procCityPni(c,rows=pniRows(c)){
  return rows.filter(r=>!r.pn&&r.chk.ok&&!r.chk.fee&&!netPolAt(r.n,c).perG&&r.v?.worth&&procPniMatch(r)&&!r.n.fed)
    .sort((a,b)=>b.v.val-a.v.val).map(r=>procPniCandidate(c,r));
}
const procPniMatch=r=>!UI.pniF||UI.pniF==='all'||UI.pniF==='t'&&(r.s==='t'||r.s==='none')||
  UI.pniF==='worth'&&r.v?.worth||UI.pniF==='pni'&&(r.pn||r.s==='else');
const procTransitAt=c=>S.transit.filter(t=>t.city===c&&netKeep(NET[t.net],true,c));
const procIxAt=c=>ixIdsIn(c).filter(x=>S.ixp[x]!==undefined&&!S.myIx[x]&&(!netFiltered()||ixMembers(x).some(id=>netKeep(NET[id],ixSessions(x).has(id),c))));
const procPniAt=c=>S.pni.filter(p=>p.city===c&&netKeep(NET[p.net],true,c)&&procPniMatch({pn:p,s:'here'}));
const procCacheAt=c=>utilityCachesFit(c,(cachePlan(c)||[]).filter(x=>netKeep(NET[x.net],cachesAt(c).some(t=>t.net===x.net),c)));
// Approving the route server first can cover many open members. Count only requests
// still needed after that change, and never enable the whole feed from a filtered list.
function procIxChanges(c){
  const list=[],tx=txOn();
  for(const x of procIxAt(c)){
    const route=!modeOn('outcast')&&!netFiltered()&&!S.rs[x],set=ixSessions(x),rs=route&&rsPol();
    if(route)list.push({x});
    for(const id of ixMembers(x)){
      if(NET[id]?.fed||set.has(id)||S.peers[id+'@'+x]||!netKeep(NET[id],false,c)||rs&&ixSes(x,id,tx,true))continue;
      if(peerOk(id,'ix',x).ok)list.push({x,id});
    }
  }
  return list;
}
function procAvailable(a){
  const x=procService(a);
  if(a.k==='r')return [{...a,op:'router'}];
  if(a.k==='c')return [{...a,op:'buy'},...(x?[{...a,op:'remove'}]:[])];
  if(x&&(x.up||x.ready>S.day))return [a];
  const choices=[];
  if(x)choices.push({...a,op:'lag'});
  const min=a.k==='p'?pniMin(a.id):0;
  if(!x&&a.k==='p'&&pniG1(a.id))choices.push({...a,op:'buy',tier:-1});
  for(let i=min;i<PORT.length;i++)if(portShown(i)&&(!x||x.tier<i||x.g1&&i===0))choices.push({...a,op:'buy',tier:i});
  if(x?.tier>min)choices.push({...a,op:'down',tier:x.tier-1});
  if(x?.n>1)choices.push({...a,op:'less',tier:x.tier});
  return choices;
}
function procFact(a,x){
  if(arguments.length===1)x=procService(a);
  const {k,c,id}=a,state=procServiceState(a,x);
  let g=0,cap=0;
  if(x){
    if(k==='p'){g=R.usePni[x.id]||0;cap=lagCap(pniG(x),x.n);}
    else if(k==='t'){g=R.useT[x.id]||0;cap=lagCap(PORT[x.tier].g,x.n);}
    else if(k==='ix'){g=R.useIx[id]||0;cap=ixCap(id);}
    else if(k==='r'){g=R.nodeLoad[c]||0;cap=R.nodeCap[c]||0;}
    else for(const b of cachesAt(c))if(b.net===id){g+=R.useCache[b.id]||0;cap+=cacheG(b);}
  }
  return {x,state,g,cap,u:cap>0?g/cap:0};
}
function procGrowth(a){
  const options=procAvailable(a).filter(b=>['buy','lag','router'].includes(b.op));
  return options.find(b=>procQuote(b)?.ok)||options[0]||a;
}
function procHotItems(c,scope){
  const items=[];
  const add=a=>{if(procFact(a).u>=0.8)items.push(procGrowth(a));};
  if(scope==='transit')for(const t of procTransitAt(c))add({k:'t',c,id:t.net});
  else{
    for(const id of procIxAt(c))add({k:'ix',c,id});
    for(const p of procPniAt(c))if(pniOn(p)&&!p.up)add({k:'p',c,id:p.net});
  }
  return items;
}
function procSizeChoices(kind='',orders=false){
  if(kind==='c'||kind==='r')return [];
  const out=[['',tr('common.auto')]];
  if(!orders&&(!kind||kind==='p'))out.push(['-1','1G']);
  for(let i=0;i<PORT.length;i++)if(portShown(i))out.push([String(i),PORT[i].n]);
  return out;
}
function procWantTier(size){
  if(size===''||size===null||size===undefined)return null;
  const t=Number(size);
  if(!Number.isInteger(t))return null;
  if(t===-1)return -1;
  return t>=0&&t<PORT.length&&portShown(t)?t:null;
}
function procApplySize(a,want,x=procService(a)){
  if(!a||a.k==='c'||a.k==='r'||x&&(x.up||x.ready>S.day))return a;
  if(want===null){
    if(x)return {...a,op:'lag',tier:x.tier};
    const tier=a.k==='p'?pniVal(a.id,a.c).tier:a.k==='ix'&&S.dk?.q?.city===a.id?S.dk.q.tier:1;
    return {...a,op:'buy',tier};
  }
  if(want==='lag')return x?{...a,op:'lag',tier:x.tier}:a;
  if(!x)return want<0&&a.k!=='p'?a:{...a,op:'buy',tier:want};
  if(want>=0&&(x.tier<want||x.g1&&want===0))return {...a,op:'buy',tier:want};
  return {...a,op:'lag',tier:x.tier};
}
// Rank candidates by demand, risk and available equipment. Estimate only choices on screen or under a goal filter.
function procCatalog(f,orders=false){
  const list=[],sought=(f.query||'').trim().toLowerCase(),kind=f.kind||'',want=procWantTier(f.size);
  const cities=f.city?[f.city]:Object.keys(S.pops);
  for(const c of cities){
    if(!S.pops[c])continue;
    const name=cityName(c).toLowerCase();
    const row=(k,id,x)=>{
      const pending=k==='ix'&&S.dk?.q?.city===id&&!x;
      if(orders&&!x&&!pending||kind&&kind!==k)return;
      const n=k==='ix'||k==='r'?null:NET[id];
      if(n?.fed||f.type&&n?.type!==f.type)return;
      if(sought&&!name.includes(sought)&&!c.includes(sought)&&!id.includes(sought)&&
        !(n?(netName(n)+' AS'+n.asn).toLowerCase().includes(sought):k==='ix'&&ixName(id).toLowerCase().includes(sought)))return;
      const a={k,c,id,tier:x?.tier??1,op:x&&k!=='c'?'lag':'buy'},fact=procFact(a,x);
      let state=fact.state,v=null;
      if(k==='p'&&!x){
        v=pniVal(id,c,want??undefined);a.tier=v.tier;
        if(!peerOk(id,'pni',c).ok)state='blocked';
      }
      if(k==='ix'&&!x&&isDk(id)){state='approval';if(pending&&want===null)a.tier=S.dk.q.tier;}
      if(want!==null){
        if(!x){
          a.tier=want;
          if(state==='offer'&&(!portOk(c,Math.max(0,want))||k==='p'&&(want===-1?!pniG1(id):want<pniMin(id))))state='blocked';
        }else if(state==='waiting'||want<0)return;
        else if(x.tier<want||x.g1&&want===0){a.op='buy';a.tier=want;}
      }
      if(f.goal==='hot'&&x&&fact.u>=0.8&&k!=='c'&&want===null)Object.assign(a,procGrowth(a));
      if(f.state&&!x&&state==='offer'&&!procQuote(a)?.ok)state='blocked';
      if(f.state&&f.state!==state)return;
      if(k==='r')a.op='router';
      if(f.goal==='save'&&x){
        if(k==='c'){if(fact.u>0.25||cachesAt(c).filter(z=>z.net===id).length<2)return;a.op='remove';}
        else if(k==='r')return;
        else if(x.n>1&&fact.u<0.35)a.op='less';
        else if(x.tier>0&&fact.g<PORT[x.tier-1].g*0.7){a.op='down';a.tier=x.tier-1;}
        else return;
      }
      if(want!==null&&x&&(a.tier!==want||x.g1&&a.op!=='buy'))return;
      if(f.goal){
        if(f.goal==='hot'&&x&&fact.u<0.8||f.goal==='hot'&&!x&&!(v?.hot>=1))return;
        if(f.goal==='save'&&!x&&!(v?.val>0)||f.goal==='backup'&&x||f.goal==='serve'&&(R.cityDem[c]||0)-(R.citySrv[c]||0)<1)return;
        const q=procQuote(a);if(!q?.goals.includes(f.goal))return;
      }
      const weight=orders?(pending?550:state==='paused'?500:state==='waiting'?450:state==='expiring'?400:0)+fact.u:
        (fact.u>=0.8?1000:0)+(v?.worth?500:0)+(state==='blocked'?-600:0)+(v?.drop||0)+Math.min(100,(v?.val||0)/10)+(x?30:0);
      list.push({a,fact,state,v,weight});
    };
    if((!kind||kind==='p')&&(!orders||want!==-1)){
      const owned=new Map(S.pni.filter(p=>p.city===c).map(p=>[p.net,p]));
      for(const n of NETS)if(owned.has(n.id)||!orders&&n.pops.includes(c))row('p',n.id,owned.get(n.id));
    }
    if((!kind||kind==='t')&&want!==-1){
      const owned=new Map(S.transit.filter(t=>t.city===c).map(t=>[t.net,t]));
      for(const n of NETS)if(owned.has(n.id)||!orders&&sellsAt(n,c))row('t',n.id,owned.get(n.id));
    }
    if((!kind||kind==='ix')&&!modeOn('outcast')&&want!==-1)for(const x of ixIdsIn(c))if(!S.myIx[x]&&ixName(x))row('ix',x,procService({k:'ix',id:x}));
    if((!kind||kind==='c')&&!hyper()&&want===null){
      const owned=new Map(cachesAt(c).map(x=>[x.net,x]));
      for(const n of NETS)if(owned.has(n.id)||!orders&&cacheOkAt(n,c))row('c',n.id,owned.get(n.id));
    }
    if(!orders&&kind==='r'&&want===null)row('r',c,S.pops[c]);
  }
  return list.sort((a,b)=>b.weight-a.weight);
}
function procLocations(id){
  if(!isNet(id))return [];
  return NET[id].pops.filter(c=>S.pops[c]).map(c=>{
    const a={k:'p',c,id},x=procService(a),v=pniVal(id,c),allow=peerOk(id,'pni',c),direct=!!x,land=landing(c),sites=siteN(S.pops[c]),
      risk=!popUp(c)||!(S.pops[c].routers>1&&S.pops[c].gen),score=v.want+(land?1:0)+sites+(risk?-3:0);
    return {c,v,allow,land,sites,risk,direct,score,a:{...a,tier:v.tier,op:x?'lag':'buy'}};
  }).sort((a,b)=>Number(b.allow.ok)-Number(a.allow.ok)||b.score-a.score).slice(0,4);
}
// One explicit comparison per incident. A remote solve should not be inferred from local usage.
function procOptions(c,problem){
  if(!S.pops[c])return [];
  const candidates=[],add=a=>{if(a&&!candidates.some(b=>procKey(a)===procKey(b)&&a.op===b.op&&a.tier===b.tier))candidates.push(a);};
  const x=problem&&hotPorts().find(h=>h.city===c&&h.id===problem.id&&h.k===problem.k);
  if(x){
    const id=x.k==='p'?S.pni.find(p=>p.id===x.id)?.net:x.k==='t'?S.transit.find(t=>t.id===x.id)?.net:x.id||c;
    if(id)for(const a of procAvailable({k:x.k,c,id}).filter(a=>!['down','remove','less'].includes(a.op)).slice(0,2))add(a);
  }
  const t=S.transit.filter(t=>t.city===c).sort((a,b)=>(R.useT[b.id]||0)-(R.useT[a.id]||0))[0];
  if(t)add(procGrowth({k:'t',c,id:t.net}));
  else{
    const provider=NETS.find(n=>!n.fed&&sellsAt(n,c));
    if(provider)add({k:'t',c,id:provider.id,op:'buy',tier:portOk(c,1)?1:0});
  }
  const nets=NETS.filter(n=>!n.fed&&n.pops.includes(c)&&!S.pni.some(p=>p.city===c&&p.net===n.id))
    .map(n=>({id:n.id,v:pniVal(n.id,c)})).sort((a,b)=>b.v.want-a.v.want);
  const p=nets.find(y=>peerOk(y.id,'pni',c).ok&&portOk(c,y.v.tier))||nets[0];
  if(p)add({k:'p',c,id:p.id,tier:p.v.tier,op:'buy'});
  const ix=ixIdsIn(c).find(id=>ixName(id)&&!isDk(id)&&S.ixp[id]===undefined);
  if(ix)add({k:'ix',c,id:ix,tier:1,op:'buy'});
  else{const id=ixIdsIn(c).find(x=>S.ixp[x]!==undefined&&!S.myIx[x]);if(id)add(procGrowth({k:'ix',c,id}));}
  const cache=cachePlan(c)?.sort((a,b)=>cacheDem(c,b.net)-cacheDem(c,a.net))[0];
  if(cache)add({k:'c',c,id:cache.net,op:'buy'});
  add({k:'r',c,id:c,op:'router'});
  return candidates.filter(procValid);
}
const procCacheKey=add=>JSON.stringify(add.map(x=>[x.site,x.net,cacheG(x),cacheMo(x)]));
function procPniSummary(c,rows){
  const worthy=rows.filter(r=>r.v?.worth&&procPniMatch(r)&&!r.n.fed),
    allowed=worthy.filter(r=>r.chk?.ok),fit=allowed.filter(r=>portOk(c,r.v.tier)&&procFree(c)>=PORT_SLOT(r.v.tier)),
    plan=procPlan(procCityPni(c,rows));
  return {valuable:worthy.length,allowed:allowed.length,fit:fit.length,buy:plan.approved.length,cost:plan.cost};
}
function procBulkKey(b){
  return JSON.stringify([S.cash,b.cost,b.mo,b.orders.map(q=>[q.city,q.net,q.tier,q.g1,q.ex?.id,q.slots,q.cost,pniMo({city:q.city,net:q.net,tier:q.tier,n:q.ex?.n||1,g1:q.g1},0),netPolAt(NET[q.net],q.city).perG])]);
}
