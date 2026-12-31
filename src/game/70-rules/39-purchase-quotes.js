/* Procurement. Only the intent travels from the UI. Every quote is recomputed against the
   current network, including orders still in provisioning. No request for a price rolls a lead time. */
const PROC_KINDS={p:'PNI',t:N_('common.transit'),ix:'IX',c:N_('common.caches'),r:N_('common.routers')};
const PROC_GOALS={save:N_('proc.saving'),hot:N_('proc.relief'),serve:N_('proc.recover'),lat:N_('proc.latency'),backup:N_('proc.backup')};
const PROC_STATUS={offer:N_('proc.available'),waiting:N_('proc.waiting'),live:N_('proc.live'),expiring:N_('proc.expiring'),paused:N_('proc.paused'),blocked:N_('proc.blocked'),approval:N_('proc.approval')};
const procKind=k=>k==='p'||k==='ix'?PROC_KINDS[k]:tr(PROC_KINDS[k]);
const procKey=a=>a.k+'|'+a.c+'|'+a.id;
const procName=a=>a.k==='ix'?ixName(a.id):a.k==='r'?RG[S.pops[a.c]?.rgen||0].n:a.k==='c'?cacheName(a.id):netName(a.id);
const procMoney=x=>'$'+Math.round(x).toLocaleString('en-US');
const procFmt=x=>(x<0?'−':x>0?'+':'')+procMoney(Math.abs(x));
const procFree=c=>portsMax(c)-portsUsed(c)-pniResv(c);
const procIntent=q=>({k:q.k,c:q.c,id:q.id,op:q.op,tier:q.tier,term:q.term});
function procService({k,c,id}){
  if(k==='ix')return S.ixp[id]===undefined?null:{tier:S.ixp[id],n:S.ixn?.[id]||1,id,down:S.ev?.ixdown?.[id]};
  if(k==='r')return S.pops[c];
  if(k==='c')return cachesAt(c).find(x=>x.net===id);
  return (k==='p'?S.pni:S.transit).find(x=>x.city===c&&x.net===id);
}
// A cart entry must not turn a new link into an upgrade, or a reviewed reduction into
// a second reduction after the player or an automated order changed this PNI elsewhere.
const procPniBasis=x=>x?JSON.stringify([x.id,x.tier,!!x.g1,x.n||1]):'new';
function procServiceState(a,x){
  if(!x)return 'offer';
  if(x.up||x.ready>S.day)return 'waiting';
  if(x.down>S.day||!popUp(a.c)||a.k==='p'&&txDark(a.id))return 'paused';
  return x.tEnd>S.day&&x.tEnd<=S.day+31?'expiring':'live';
}
function procValid(a){
  if(!a||!S||!S.pops[a.c]||!isCity(a.c)||!own(PROC_KINDS,a.k))return false;
  if(a.k==='r')return a.id===a.c;
  if(a.k==='ix')return isIx(a.id)&&ixCity(a.id)===a.c&&!S.myIx[a.id];
  if(!isNet(a.id)||NET[a.id].fed)return false;
  return a.k==='p'?NET[a.id].pops.includes(a.c):a.k==='t'?sellsAt(NET[a.id],a.c):!hyper()&&cacheOkAt(NET[a.id],a.c);
}
// Monthly transit changes are priced at the existing 95th percentile, across all cities on this contract.
function procTransitBill(a,b){
  const ts=S.transit.filter(t=>t.net===b.net),next=ts.filter(t=>t!==a).concat(b);
  const bill=L=>realEco()?txBill(L,R.p95):L.reduce((s,t)=>s+transitMo(t,R.p95[t.id]||0,null),0);
  const commit=L=>realEco()?txDeals(R.p95,L)[txKey(b)]?.cm||0:
    L.reduce((s,t)=>s+PORT[t.tier].g*(t.n||1)*0.2,0);
  return {delta:bill(next)-bill(ts),commitG:commit(next)-commit(ts)};
}
function procLead(id){
  if(pniNow())return 0;
  const n=pniBig(id)?30:28;
  return leadDays(S.conf&&S.conf.until>S.day?Math.round(n/2):n);
}
function procQuote(a){
  if(!procValid(a))return null;
  const {k,c,id}=a,old=procService(a),op=a.op||'buy',m=old?.n||1,n=m+(op==='lag'?1:op==='less'?-1:0),
    tier=op==='down'?old?.tier-1:op==='lag'||op==='less'?old?.tier:+a.tier,term=old?.tm||((termsOn()&&TERM_T.includes(a.term))?a.term:12),
    state=procServiceState(a,old),q={k,c,id,op,tier,term,n,old,state,free:procFree(c),slots:0,cost:0,base:0,usage:0,commit:0,saved:0,
      g:0,cap:0,load:0,prev:0,lead:0,why:'',ok:false,goals:[]};
  const stop=(code,why)=>{q.code=code;q.why=why;q.state=old?state:'blocked';return q;};
  const invalid=()=>stop('stale',tr('proc.changed'));
  if(state==='waiting')return stop('waiting',tr('proc.in_delivery'));
  if(k==='p'&&a.basis!==undefined&&a.basis!==procPniBasis(old)){
    q.tier=a.tier;return invalid();
  }
  const lag=op==='lag'||op==='less',less=op==='down'||op==='less',unit=tier===-1&&k==='p'?0:tier;
  if(k==='r'){
    const p=S.pops[c],g=p.rgen||0;
    if(op!=='router'||(p.routers||1)>=rMax(c))return stop('limit',tr('proc.limit'));
    q.source=addSrc(g);q.cost=addCost(c);q.base=routerMo(g)+((p.routers||1)>=RCAGE?CAGE_MO:0);
    if(q.source==='shelf'&&shelfN(g)>(S.rsp[g].u||0))q.base-=Math.round(RG[g].mo*SPARE_MO);
    q.slots=-RG[g].ports;q.goals=['hot','backup'];
    q.prev=R.nodeCap[c]||0;q.load=R.nodeLoad[c]||0;q.cap=q.prev+q.prev/(p.routers||1);
  }else if(k==='c'){
    const N=NET[id],xs=cachesAt(c).filter(x=>x.net===id),g=cacheBox(c);
    if(!['buy','remove'].includes(op))return invalid();
    q.prev=xs.reduce((s,x)=>s+cacheG(x),0);q.load=xs.reduce((s,x)=>s+(R.useCache[x.id]||0),0);
    if(op==='remove'){
      if(!old)return invalid();
      q.cap=q.prev-cacheG(old);q.base=-cacheMo(old);q.goals=['save'];
    }else{
      if((R.demTo[id]||0)<N.cache.min)return stop('policy',tr('city_panel.needs_min_gbps_of_traffic_to',{min:N.cache.min,net:esc(netName(N)),now:(R.demTo[id]||0).toFixed(1)}));
      const sites=[...sitesOf(S.pops[c])],ct=sites.map(s=>xs.filter(x=>(x.site||'a')===s).length);
      q.box={...g,site:sites[ct.indexOf(Math.min(...ct))]};q.slots=cachePortsAdd(c,[q.box]);
      q.cap=q.prev+cacheG(g);q.base=cacheMo(g);q.goals=['lat','hot'];q.g=Math.min(cacheG(g),cacheDem(c,id)*0.85);
    }
  }else{
    if(!Number.isInteger(unit)||!PORT[unit]||!['buy','lag','less','down'].includes(op)||op!=='buy'&&!old||
      tier<0&&!(op==='buy'&&k==='p'&&tier===-1&&!old)||old&&op==='buy'&&tier<=old.tier&&!(old.g1&&tier===0))return invalid();
    if(!less&&!portShown(unit))return stop('tier',tr('proc.tier'));
    if(!less&&!portOk(c,unit))return stop('device',tr('actions.your_router_can_t_take_a',{port:PORT[unit].n}));
    if(n<1||op==='lag'&&n>(k==='p'?pniLagMax(c):LAG_MAX))return stop('limit',tr('proc.limit'));
    q.slots=PORT_SLOT(unit)*n-(old?PORT_SLOT(old.tier)*m:0);
    q.prev=old?lagCap(k==='p'?pniG(old):PORT[old.tier].g,m):0;
    q.cap=lagCap(tier===-1||old?.g1&&lag?1:PORT[unit].g,n);
    const next={...old,city:c,net:id,tier:unit,n,ready:0};
    if(k==='p'){
      if(txDark(id)||op!=='less'&&msfNope(id,c))return stop('policy',tr('proc.paused'));
      const v=pniVal(id,c,tier),P=netPolAt(NET[id],c);
      q.v=v;q.min=pniMin(id);q.paid=!!(P.pol==='paid'&&!paidFree(NET[id],c)||P.perG);
      if(op==='buy'){
        if(tier===-1&&!pniG1(id)){const r=peerOk(id,'pni',c);
          return stop('policy',!r.ok?tr('sites_peering_caches.net_declined_the_pni_why',{net:esc(netName(id)),why:esc(r.why)}):
            tr('sites_peering_caches.net_does_not_do_port_pnis',{net:esc(netName(id)),port:'1G'}));}
        const hand=pniQuote(c,id,tier);
        if(!hand)return invalid();
        if(hand.why)return stop(hand.slots>q.free?'ports':'policy',hand.why);
        q.cost=hand.cost;q.slots=hand.slots;
      }else if(op==='lag')q.cost=1500+PORT[unit].setup/2;
      else{if(op==='down'&&(old.g1||tier<pniMin(id)))return invalid();
        q.cost=etfDiff(etfP,old,{tier:unit,n});}
      next.g1=tier===-1||!!(old?.g1&&lag);
      q.load=old?R.usePni[old.id]||0:0;q.g=Math.min(q.cap,q.load+v.want);
      q.base=pniMo(next,0)-(old?pniMo(old,0):0);
      q.usage=pniMo(next,q.g)-(old?pniMo(old,q.load):0)-q.base;
      q.perG=P.perG||0;q.fee=P.pol==='paid'&&!paidFree(NET[id],c)?P.paidFee:0;
      q.lead=less?0:procLead(id);
      if(!old){q.saved=v.saved;q.offset=v.T;q.redirect=Math.min(v.g,v.t);
        if(v.drop>=1)q.goals.push('serve');if(v.hot>=1)q.goals.push('hot');if(v.p>0)q.goals.push('lat');
        const elsewhere=pniIdx().pn[id];if(elsewhere?.length)q.goals.push('backup');}
    }else if(k==='t'){
      if(scnRule('noTransit'))return stop('policy',tr('pops_transit_ix.no_transit_in_this_scenario_peering'));
      q.load=old?R.useT[old.id]||0:0;
      if(!old)Object.assign(next,{id:'proc-t-'+id+'-'+c,tm:term,premium:premOnlyAt(NET[id],c)});
      q.cost=less?etfTo(old,{tier,n}):PORT[tier].setup*(lag?1:n);
      q.base=PORT[tier].tmo*n*tmX(next)-(old?PORT[old.tier].tmo*m*tmX(old):0);
      const bill=procTransitBill(old,next);
      q.commit=bill.delta-q.base;q.commitG=bill.commitG;
      if(!old&&S.transit.some(t=>t.city===c))q.goals.push('backup');
    }else{
      if(modeOn('outcast')&&!less)return stop('policy',tr('peer_sections.outcast_off_limits'));
      if(!old&&isDk(id))return stop('approval',tr('proc.negotiate'));
      q.load=R.useIx[id]||0;q.cost=less?0:ixPortMo(id,tier)*(lag?1:n);
      q.base=ixPortMo(id,tier)*n-(old?ixPortMo(id,old.tier)*m:0);
      if(!old)q.goals.push('lat');
    }
    if(old&&q.load>=q.prev*0.8&&!less)q.goals.push('hot');
    if(k!=='p'&&!less&&(R.cityDem[c]||0)-(R.citySrv[c]||0)>=1)q.goals.push('serve');
  }
  q.mo=q.base+q.usage+q.commit-q.saved;q.netSave=-q.mo;
  if(q.mo<0)q.goals.push('save');
  if(q.slots>q.free+1e-9&&q.slots>0)return stop('ports',tr('proc.no_ports',{free:fmtPorts(Math.max(0,q.free)),need:fmtPorts(q.slots)}));
  if(q.cost>S.cash)return stop('cash',tr('proc.cash',{cost:procMoney(q.cost)}));
  q.ok=true;return q;
}
