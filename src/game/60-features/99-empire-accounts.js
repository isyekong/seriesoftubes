// Assets are disjoint profit centres. A node does not own its incident spans.
// Group totals from computeMoney are authoritative, including relief, credits
// and shared huts. Nothing in this statement is posted to the books again.
const EMPIRE_BOOKS=new WeakMap(),EMPIRE_MARKETS=new WeakMap();
function empirePercent(v){
  if(!(v>0))return '0%';
  return v<.0001?'<0.01%':+(100*v).toFixed(v<.05?2:1)+'%';
}
function empireAsset(id,city,load,capacity,age,value){
  const use=capacity>0?clamp(load/capacity,0,1):0;
  return {id,city,rev:0,direct:0,access:0,transport:0,allocatedRev:0,cost:0,directCost:0,allocated:0,net:0,
    load,capacity,use,idle:1-use,age,value,months:null,customers:new Set()};
}
function empireReplacement(l){
  // Replacement means new equipment and construction, or a month's service
  // on a lease. Neither salvage proceeds nor a second purchase of the IRU.
  let value=l.mo||0;
  if(l.kind==='df'){
    value=l.own&&l.sub?ownCabCost(l.km):
      (l.own?digCost(l.km):value)+(DF_SYS[l.sys]?sysCost(l.sys):0);
    value+=(l.regen|0)*REGEN_COST;
  }
  for(const k of l.ch||[])if(OPT[k])value+=optCost(k);
  return value;
}
// One source for the business invoice and the analytical subledger.
function empireBusiness(b,r,ids){
  const kind=BIZ_T[b.type];
  const sf=kind.fiber?(fiberOk(b,ids)&&!cutOff(r,b)?1:0):kind.l2?clamp((r.l2[b.id]||0)/b.bw,0,1):
    kind.cloud?hsTenQ(r,b):sfBiz(r,b.city)*(r.tgtF[b.id]??1);
  return b.bw*b.rate*Math.min(1,sf/.95)+(b.pt?txPortMo(b):0);
}
function empireAccounting(r=R){
  if(EMPIRE_BOOKS.has(r))return EMPIRE_BOOKS.get(r);
  const cities=Object.create(null),lines=Object.create(null),list=[],groups=new Map(),edges=new Map(),ids=linkIds();
  // Attributed charges are capped *per account*, not against the total.
  // A discounted port can never consume the budget for a completely unrelated line.
  function add(k,row,rev=0,cost=0,name='',ip=false){
    if(!row)return;
    if(name)row.customers.add(name);
    if(!(rev>0||cost>0))return;
    if(!groups.has(k))groups.set(k,{rev:0,cost:0,items:[]});
    const g=groups.get(k);
    g.items.push({row,rev,cost,ip});g.rev+=rev;g.cost+=cost;
  }
  const hub=(key,row,bill,name)=>add('/'+key,row,bill.income,bill.cost,name);
  const dynamic=opsOn(),am=sysAmpMo(S.day),cool=dynamic&&hubActive('cool'),optics=dynamic&&hubActive('optics');
  for(const [c,p] of Object.entries(S.pops)){
    const h=dynamic&&hubPlant(c),n=p.routers||1,rg=RG[p.rgen||0];
    const row=cities[c]=empireAsset(c,true,r.nodeLoad[c]||0,nodeCap(c),h?h.age:rAge(c),popCost(c)+rg.cost*n);
    list.push(row);
    let site=popMo(c)+(n-1)*ROUTER_MO+cageMo(p.routers)+n*rg.mo+(p.gen?GEN_MO:0);
    if(dynamic&&techSite(c)){
      if(techLiquid(c))site-=techSiteSaving(c);
      if(techSmart(c))site-=Math.round(.1*rg.mo*n);
      if(techSix(c,p.rgen||0))add('/tech',row,0,Math.round(.08*rg.mo*n));
    }
    add('pops',row,0,Math.max(0,site)*(cool?.93:1));
    add('extras',row,0,siteMo(p)+(ruCity(c)?RU_BOX_MO:0));
    if(h)add('/group',row,0,h.fee);
    if(p.bb){
      const v=r.cityEye[c]*sfOf(r,c)*(r.bbF[c]??1)*rvBbSf(c)*EYE_RATE*arpuOf(c)*rvBbArpu(c);
      add('eyeballs',row,v,0,tr('common.eyeball_demand'),true);
      if(CITY[c].au&&scnRule('levy'))add('levy',row,0,v*AU_LEVY);
      else if(CITY[c].au||realEco())add(CITY[c].au?'wholesale':'access',row,0,v*(realEco()?accessCut(c):AU_WHOLESALE));
    }
  }
  if(r.hs&&S.hs)for(const cc in S.hs.cc)add('eyeballs',cities[r.hs.cc[cc]?.v],hsRev(r,cc),0,'',true);
  for(const l of S.links){
    const sold=l.kind==='df'?mwG(l):0,load=(r.load[l.id]||0)+(sold&&!linkDown(l)&&popUp(l.a)&&popUp(l.b)?sold:0);
    const row=lines[l.id]=empireAsset(l.id,false,load,capOf(l)+sold,Math.max(0,S.day-(l.day??S.day)),empireReplacement(l));
    list.push(row);const k=edgeKey(l);
    if(!edges.has(k))edges.set(k,[]);
    edges.get(k).push(row);
    add('links',row,0,l.mo||0);
    if(l.kind==='df'){
      const huts=am.has(l)?am.get(l):ampCount(l.km)*AMP_MO*(l.own&&isRdm(l.sys)&&!l.sub?Math.max(1,l.pairs|0):1)*(l.sub?1:hutX(l));
      let fee=(l.ready>S.day?0:huts+(l.regen|0)*REGEN_MO)+(l.spares?Math.round(150+(l.ch||[]).length*80):0);
      const t=dynamic&&S.hub.tech.lines['$'+l.id];
      if(t&&l.own&&t.key===k&&l.ready<=S.day){
        if(techSdm(l))add('/tech',row,0,techSdmMo(l));
        if(t.optic&&t.optic===l.sys)fee-=techOptSave(l,am);
      }
      add('optical',row,0,Math.max(0,fee)*(optics?.85:1));
    }
  }
  for(const t of S.transit){
    const price=transitMo(t,r.p95[t.id],r.txc?.[txKey(t)]||null),old=dynamic&&hubGrace()&&S.hub.legacy[t.id];
    add('transit',cities[t.city],0,old&&old.tier===t.tier&&old.n===(t.n||1)?Math.min(price,old.fee):price);
  }
  for(const p of S.pni)add('pni',cities[p.city],0,pniMo(p,r.p95Pni[p.id]||0));
  for(const k in S.ixp)add('ix',cities[ixCity(k)],0,ixMo(k));
  for(const t of S.nni||[])add('nni',cities[t.city],0,nniMo(t));
  for(const x of S.caches)add('caches',cities[x.city],0,cacheMo(x));

  // Resolve each contract to its traced strands once. A shared L2 pool has
  // the same path for each member but each invoice is posted exactly once.
  const flows=new Map((r.hubFlows||[]).map(f=>[f.id,f])),routes=new Map();
  for(const [edge,sums] of Object.entries(r.efg||{}))for(const [key,i] of sums.t.g){
    if(typeof key!=='string'||!key.startsWith('l2:')||!(sums.t.v[i]>0))continue;
    const id=key.slice(3);
    if(!routes.has(id))routes.set(id,[]);
    routes.get(id).push([edge,sums.t.v[i]]);
  }
  function invoice(k,id,c,bill,name,asset,ip=false){
    const flow=flows.get(id),weights=new Map();
    if(Array.isArray(asset)){
      for(const key of asset)if(lines[key])weights.set(lines[key],1);
    }else if(asset&&lines[asset])weights.set(lines[asset],1);
    else if(!flow?.ip){
      const only=flow?.strands?.length?new Set(flow.strands):null;
      for(const [key,volume] of routes.get(flow?.pool||id)||[]){
        const rows=edges.get(key)||[],bound=only&&rows.some(x=>only.has(x.id));
        const total=rows.reduce((v,x)=>v+(bound&&!only.has(x.id)?0:x.load),0);
        for(const row of rows)if(row.load&&(!bound||only.has(row.id)))weights.set(row,volume*row.load/total);
      }
      if(!weights.size&&only)for(const key of only)if(lines[key])weights.set(lines[key],1);
    }
    if(!weights.size)return add(k,cities[c],bill.income,bill.cost,name,ip||!!flow?.ip);
    let total=0;for(const w of weights.values())total+=w;
    for(const [row,w] of weights)add(k,row,bill.income*w/total,(bill.cost||0)*w/total,name);
  }
  for(const b of S.biz){
    if(capPend(b)||BIZ_T[b.type].orbit)continue;
    const path=b.lp!==undefined&&lpOn()?lpIx().by.get(b.lp)?.x.path:b.link;
    const kind=BIZ_T[b.type];
    invoice('business',b.id,b.city,{income:empireBusiness(b,r,ids),cost:0},bizName(b),path,!kind.fiber&&!kind.l2);
  }
  if(dynamic){
    for(const q of omLedger(r).rows){
      const x=q.x;
      const name=x.side==='client'?netName(x.net||OM_PARTNER[x.t]):omProd(x.t);
      if(x.side==='client'&&x.cities?.length>1){
        const ip=omRoutedIP(x),parts=ip?x.cities:x.cities.slice(1);
        const weights=parts.map((c,i)=>ip?Math.max(0,x.cityPool?.[i]||0):0);
        const total=weights.reduce((a,b)=>a+b,0);
        for(let i=0;i<parts.length;i++){
          const w=total?weights[i]/total:1/parts.length;
          if(w)invoice('/market',ip||i===0?x.id:x.id+'~'+(i+1),parts[i],{income:q.income*w,cost:q.cost*w},name,null,ip);
        }
      }else invoice('/market',x.id,x.k.split('|')[0],q,name);
    }
    for(const x of omBook())if(x.side==='buy'&&omLive(x))add('/market',lines[x.link],0,x.rate*x.g);
    for(const x of S.hub.major.deals)if(omLive(x)&&x.from<=S.day){
      const q=omMajorLedger(x,r),parts=omMajorParts(x);
      for(const p of parts)invoice('/major',p.id,p.cities[0],{income:q.income/parts.length,cost:q.cost/parts.length},netName(p.net));
    }
    for(const x of hubG().units)invoice('/group','division'+x.k,x.a,hubUnitLedger(x,r),hubUnit(x.k));
    if(hubG().bid){
      const x=hubG().bid,q=hubBidLedger(x,r);
      for(let i=0;i<2;i++)invoice('/group','joint'+i,x.p[i],{income:q.income/2,cost:q.cost/2},cityName(x.p[0])+' → '+cityName(x.p[2]));
    }
    for(const x of S.hub.cn.deals){
      const q=ocnSettle(x,r),segments=ocnSegments(x);
      for(const [a,b,id] of segments)invoice('/china',id,a,{income:q.income/segments.length,cost:q.cost/segments.length},cityName(a)+' → '+cityName(b));
    }
    for(const x of S.hub.cnTrade.deals)if(ocnTradeOpen(x))invoice('/cnTrade',ocnTradeId(x),x.a,ocnTradeResult(x,r),netName(x.net));
    for(const x of S.hub.cnPath.leases){
      const id=ocnPathLeaseId(x.a),t=ocnPathTerms(x),sf=opsDelivered(r,id);
      invoice('/cnPath',id,x.a,{income:Math.round(t.gross*sf),cost:t.cost+(S.hub.strict?Math.round(t.gross*.4*Math.max(0,.98-sf)):0)},cityName(x.a));
    }
    for(const p of S.hub.ma.deals)for(const x of p.rows){
      const q=maRowLedger(p,x,r);
      invoice('/merger',maPlantId(p,x,'old'),x.c,{income:q.oldIncome,cost:q.legacy},p.id,x.link);
      if(x.at!==null)invoice('/merger',maPlantId(p,x,'new'),x.c,{income:q.newIncome,cost:q.newCost+q.penalty},p.id);
    }
    for(const x of hmActive())hub('plant',lines[x.id],hmStatement(x),x.plan);
    for(const x of S.hub.industry.firms){
      const c=x.c,g=x.base+x.extra;
      if(!r.industry?.[CIDX[c]]||!popUp(c))continue;
      const quality=sfBiz(r,c);
      add('/industry',cities[c],Math.round(g*121*quality),Math.round(g*(31*colo(c)*ocnSiteIndex(c)+(S.hub.strict?Math.max(0,.98-quality)*55:0))));
    }
    for(const x of S.hub.industry.pacts)if(x.until>S.day)invoice('/industry',industryId(x),x.a,industryBill(x,r),netName(x.net));
    for(const x of r.worldDetail||[])hub('world',x.c?cities[x.c]:lines[x.id],x);
  }
  let direct=0,directCost=0,totalLoad=0;
  for(const [key,g] of groups){
    const h=key[0]==='/'&&r.hubMoney?.[key.slice(1)];
    const income=h?h.income:r.rev[key],cost=h?h.cost:r.cost[key];
    const a=g.rev>0?clamp((income||0)/g.rev,0,1):0,b=g.cost>0?clamp((cost||0)/g.cost,0,1):0;
    for(const x of g.items){
      const v=x.rev*a,c=x.cost*b;
      x.row.direct+=v;x.row.directCost+=c;direct+=v;directCost+=c;
      if(x.ip)x.row.access+=v;
    }
  }
  // Share an IP invoice between its local handoff and the spans that
  // actually carried that city's traffic. Use the sparse destination columns
  // preserved by the route worker, not a rebuilt shortest-path estimate.
  const share=new Map();
  if(r.efp){
    const {L,NC,ACD}=r.efp;
    for(const [edge,i,t] of L){
      const rows=edges.get(edge);if(!rows?.length)continue;
      let active=0;for(const row of rows)active+=r.load[row.id]||0;
      if(!active)continue;
      for(const ci of t.d){
        const city=cities[CITIES[ci].id],g=ACD[i*NC+ci];
        if(!(city?.access>0&&g>0))continue;
        if(!share.has(city))share.set(city,{volume:r.citySrv[city.id]||0,hops:[]});
        const traffic=share.get(city);traffic.volume+=g;
        for(const row of rows)if(r.load[row.id]>0)traffic.hops.push([row,g*r.load[row.id]/active]);
      }
    }
  }
  let transport=0;
  for(const [city,t] of share)for(const [row,g] of t.hops){
    const income=city.access*g/t.volume;
    city.direct-=income;row.transport+=income;transport+=income;
    for(const name of city.customers)row.customers.add(name);
  }
  for(const row of list)totalLoad+=row.load;
  const rev=r.revMo,cost=r.costMo;
  // Bucket sums round independently. Avoid displaying a negative zero.
  direct=Math.min(rev,direct);directCost=Math.min(cost,directCost);
  const residual=rev-direct,allocated=cost-directCost;
  direct-=transport;
  const allocatedRev=rev-direct;
  // The final row takes the floating point residual. A parked asset gets
  // no revenue simply for existing while the network carries traffic.
  let vr=0,cr=0;
  for(const row of list){
    const w=totalLoad?row.load/totalLoad:1/list.length,last=row===list.at(-1);
    row.rev=last?rev-vr:row.direct+row.transport+w*residual;
    row.cost=last?cost-cr:row.directCost+w*allocated;
    row.direct=Math.min(row.rev,row.direct);row.directCost=Math.min(row.cost,row.directCost);
    row.allocatedRev=row.rev-row.direct;row.allocated=row.cost-row.directCost;
    row.net=row.rev-row.cost;row.months=row.net>0&&row.value>0?row.value/row.net:null;
    row.customers=[...row.customers];
    vr+=row.rev;cr+=row.cost;
  }
  const out={cities,lines,list,rev,cost,net:rev-cost,direct,directCost,allocated,allocatedRev};
  EMPIRE_BOOKS.set(r,out);
  return out;
}

// Count delivered demand at the access point or once per private service.
// Never count both directions, protection copies, intermediate routers, IP
// claims (already in citySrv) or both sides of an acquisition cutover.
function empireService(r){
  const own=Object.create(null),skip=new Set();
  let ids;
  const at=(c,g)=>{if(c&&g>0&&Number.isFinite(g))own[c]=(own[c]||0)+g;};
  const pair=(a,b,g)=>{if(a&&b){at(a,g*.5);at(b,g*.5);}else at(a||b,g);};
  for(const c in S.pops)at(c,r.citySrv[c]);
  for(const b of S.biz){
    if(capPend(b))continue;
    if(BIZ_T[b.type].l2)pair(b.city,b.city2,Math.min(b.bw,r.l2[b.id]||0));
    else if(b.type==='mwave'){
      ids??=linkIds();
      const l=ids.get(b.link);
      if(fiberOk(b,ids)&&!cutOff(r,b)&&(!l||!linkDown(l)))pair(l?.a||b.city,l?.b||b.city2,b.slots*(b.g||100));
    }
  }
  if(!opsOn())return own;
  for(const x of hmActive()){
    const l=(ids??=linkIds()).get(x.id);
    if(l)pair(l.a,l.b,hmStatement(x).delivered);
  }
  for(const p of S.hub.ma.deals)for(const x of p.rows){
    skip.add(maPlantId(p,x,'old'));skip.add(maPlantId(p,x,'new'));
    pair(p.home,x.c,x.g*maRowLedger(p,x,r).quality);
  }
  for(const x of S.hub.cn.deals){
    for(const z of ocnSegments(x))skip.add(z[2]);
    const q=ocnSettle(x,r);pair(x.a,x.b,Math.min(q.carried,x.g*q.quality));
  }
  const bid=hubG().bid;
  if(bid){
    skip.add('joint0');skip.add('joint1');
    pair(bid.p[0],bid.p[2],Math.min(r.l2.joint0||0,r.l2.joint1||0,bid.g));
  }
  for(const f of r.hubFlows||[])if(!f.ip&&!skip.has(f.id))pair(f.city,f.to,f.used);
  return own;
}
// No compute(), route searches or topology mutation here. Only one roster
// lookup per region, even on the influence map with every town visible.
function empireImpact(r=R){
  if(EMPIRE_MARKETS.has(r))return EMPIRE_MARKETS.get(r);
  const own=empireService(r),cities=Object.create(null),regions={},rosters={};
  function area(){return {n:0,d:0,share:0,rank:0,access:0,orders:0,peers:new Map()};}
  const global=area(),dynamic=opsOn(),racing=rvOn();
  for(const city of CITIES){
    const c=city.id,reg=city.reg;
    if(!cityOn(c)||isNoTransit(c))continue;
    regions[reg]??=area();
    const local=cities[c]=area();
    local.n=own[c]||0;
    const roster=rosters[reg]??=(dynamic?opsCompetitors(c,c):[]).filter(p=>!p.down);
    if(!roster.length)continue;
    // Use the rival game's actual broadband splits where available. The
    // standard charter instead has regional benchmarks: distribute the
    // remaining local addressable market by their active footprint and fit.
    if(racing){
      for(const p of rvBbSplit(c).r){
        const peer=roster.find(x=>x.i===p.w);
        if(peer)credit(local,peer,p.p*eyeP(c),'access');
      }
    }else{
      const retail=Math.max(0,(r.cityEye[c]||0)*sfOf(r,c)*(r.bbF[c]??1));
      const open=Math.max(0,eyeP(c)-retail);
      const weights=roster.map(x=>Math.max(.01,x.fit)*(x.id.startsWith('net:')&&NET[x.id.slice(4)]?.pops.includes(c)?2:1));
      const sum=weights.reduce((s,v)=>s+v,0);
      for(let i=0;i<roster.length;i++)credit(local,roster[i],open*weights[i]/sum,'access');
    }
  }
  function credit(row,p,g,k){
    if(!(g>0&&Number.isFinite(g)))return;
    let item=row.peers.get(p.id);
    if(!item){item={id:p.id,name:p.name,n:0,access:0,orders:0};row.peers.set(p.id,item);}
    row[k]+=g;item.n+=g;item[k]+=g;
  }
  // Resolved auctions include stable company ids. Do not silently give a
  // bankrupt carrier's business to the incoming owner of its roster slot.
  const history=dynamic&&S.hub.market.history[0];
  if(history&&history.q===omQ(S.day)-1)for(const x of history.rows){
    const [a,b]=x.k.split('|');
    if(!cities[a]||!cities[b])continue;
    for(const p of rosters[CITY[a].reg]){
      if(x.ids?.[p.i]!==p.id||!rosters[CITY[b].reg].some(z=>z.id===p.id))continue;
      const amount=x.units?.[p.i]??x.pool*(x.others?.[p.i]||0);
      credit(cities[a],p,amount/2,'orders');credit(cities[b],p,amount/2,'orders');
    }
  }
  function finish(z){
    z.rivals=[...z.peers.values()].sort((a,b)=>b.n-a.n||a.id.localeCompare(b.id));
    delete z.peers;
    z.d=z.n+z.access+z.orders;
    z.share=z.d?clamp(z.n/z.d,0,1):0;
    z.rank=z.n?1+z.rivals.filter(p=>p.n>z.n).length:0;
    for(const p of z.rivals)p.share=z.d?p.n/z.d:0;
  }
  for(const c in cities){
    const local=cities[c];
    finish(local);
    for(const z of [regions[CITY[c].reg],global]){
      z.n+=local.n;
      for(const p of local.rivals){
        credit(z,p,p.access,'access');credit(z,p,p.orders,'orders');
      }
    }
  }
  for(const z of Object.values(regions))finish(z);
  finish(global);
  const out={global,regions,cities};
  EMPIRE_MARKETS.set(r,out);
  return out;
}
