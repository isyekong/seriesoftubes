// Backbone certification. The daily path reads a cached drill and never routes failures.
const T1_REG=.95,T1_N1=.85,T1_REACH=.999,T1_VOLUME=1500,T1_POP_G=1;
const t1Global=()=>!!S&&S.mode==='normal'&&!S.scn&&charter()==='global';
const t1Reg=c=>CITY[c]?.reg==='CN'?'AS':CITY[c]?.reg;
const t1LivePni=p=>pniOn(p)&&txPniUse(p)&&popUp(p.city)&&liveN(p.city,p.site,p.n)>0;
function t1PeerStatus(n){
  const regs=new Set(n.pops.map(t1Reg).filter(Boolean));
  const needRegs=Math.min(2,regs.size),needPops=Math.min(regs.size>=3?3:2,n.pops.length);
  const live=new Set();
  if(!txDark(n.id))for(const p of S.pni){
    if(p.net===n.id&&n.pops.includes(p.city)&&t1LivePni(p))live.add(p.city);
  }
  const cities=live.size,regions=new Set([...live].map(t1Reg)).size;
  const imbalance=cities>0&&txDisputesOn()&&!txSettled(n.id)&&txOverRatio(n,txPair(n));
  return {cities,regions,needPops,needRegs,imbalance,
    ok:cities>0&&cities>=needPops&&regions>=needRegs&&!imbalance};
}
const t1PniOk=n=>t1PeerStatus(n).ok;
const t1Reach=()=>R?.reachIndependent??R?.reachNT??0;
const t1Independent=()=>t1Reach()>=T1_REACH&&(txOn()?txTShare()<=T1_TX:!S.transit.length);
const t1Sf=()=>R?.demand>0?R.served/R.demand:0;

// Aggregate customer Gbps, never average percentages. With no tide, demand
// and delivery are flat for all 24 hours. A failed POP still owes its traffic.
function t1Service(r=R){
  const series=r?.tide?.series,by={},active=new Set();
  let pops=0,served=0,demand=0;
  for(const c in r?.cityDem){
    const reg=t1Reg(c),g=r.citySrv[c]||0,d=r.cityDem[c]||0;
    if(!reg||!S.pops[c]||!(d>0))continue;
    const z=by[reg]||(by[reg]={g:0,d:0,peakG:0,peakD:0});
    if(g>=T1_POP_G&&popUp(c)){pops++;active.add(reg);}
    const hourly=series?.cityDem?.[c],actual=series?.citySrv?.[c];
    if(hourly&&actual){
      for(let h=0;h<24;h++){
        const wanted=hourly[h]||0,got=actual[h]||0;
        z.d+=wanted;z.g+=got;
        const hour=opsTideLocal(c,h).hour;
        if(hour>=19&&hour<23){z.peakD+=wanted;z.peakG+=got;}
      }
    }else{z.g+=24*g;z.d+=24*d;z.peakD+=4*d;z.peakG+=4*g;}
  }
  let regional=1,peak=1,weak='',busy='';
  for(const [reg,z] of Object.entries(by)){
    demand+=z.d;served+=z.g;
    if(z.d>0&&z.g/z.d<regional){regional=z.g/z.d;weak=reg;}
    if(z.peakD>0&&z.peakG/z.peakD<peak){peak=z.peakG/z.peakD;busy=reg;}
  }
  // Include the routed aggregate check, even if a partial hourly series
  // comes from an older worker. A blank network has no delivery score.
  if(!(demand>0)){regional=0;peak=0;}
  const sf=Math.min(1,r?.demand>0?r.served/r.demand:0,demand>0?served/demand:0);
  return {sf,regional,peak,weak,busy,pops,regions:active.size,g:r?.served||0,
    quality:sf>=T1_SF&&regional>=T1_REG&&peak>=T1_REG,
    scale:active.size>=3&&pops>=10&&r.served>=T1_VOLUME};
}
function t1Ready(){
  if(!R||!t1Global()||!t1Independent()||R.served<T1_VOLUME||t1Sf()<T1_SF)return false;
  const service=t1Service();
  return service.quality&&service.scale&&t1Need().every(t1PniOk);
}

// A certificate is bound to physical paths and live handoffs. Omit prices,
// counters, customer L2 deal churn, external cone mergers, changing demand and raw game day.
function t1Signature(){
  const port=p=>[p.id,p.city,p.net,p.tier,p.n||1,p.site||'a',p.pref||'normal',!!p.g1,p.down>S.day,
      liveN(p.city,p.site,p.n),lagF(p),!!p.sacrif,!!p.clean,!!p.premium,!!p.carry],
    links=S.links.map(l=>[l.id,l.a,l.b,l.kind,l.trench,l.cable,!!l.sub,srlgsOf(l),!!linkDown(l),
      capOf(l),linkMet(l),linkW(l,edgeKey(l)),linkLat(l),!!l.standby,!!l.l2Only,!!l.noL2,
      !!l.premium,l.vt,l.prov,l.siteA,l.siteB]),
    sites=Object.keys(S.pops).sort().map(c=>[c,popUp(c),nodeCap(c),siteN(S.pops[c]),corePass(c)]),
    ix=Object.keys(S.ixp).sort().map(c=>[c,S.ixp[c],S.ixn?.[c]||1,S.ixSite?.[c]||'a',ixCap(c),
      S.ixPref?.[c]||'normal',!!S.rs[c],(S.ev.ixdown?.[c]||0)>S.day,[...ixSessions(c)].sort()]),
    pni=S.pni.map(p=>[...port(p),t1LivePni(p)]),
    caches=S.caches.map(c=>[c.id,c.city,c.net,cacheG(c),c.site||'a',siteDown(c.city,c.site||'a')]),
    express=lpOn()?lpIx().rt.map(l=>[l.id,l.x.path,l.x.o,lpDown(l),lpRate(l)]):[],
    cold=Object.keys(S.coldPeer||{}).filter(k=>S.coldPeer[k]).sort(),
    te=S.te?.on?[!!S.te.l2,S.te.script||'',Object.entries(S.te.at||{}).sort(),coreTE()]:null,
    scrubs=(S.scrubs||[]).map(x=>[x.city,x.tier]),
    era=routeCones().era,
    text=JSON.stringify([links,sites,ix,pni,S.transit.map(port),caches,express,cold,te,
      scrubs,S.scrubMode||'always',S.hub?.cnPath?.rules||[]])+(era?'|t1v:'+era:'');
  return '1-'+text.length+'-'+hstr(text);
}
// Only rendering can reuse the digest of a completed route. Direct checks,
// new actions and a worker completing a trial always see the current plan.
const T1_LAST=new WeakMap();
function t1Resilience(render=false){
  const n=S?.tx?.t1?.n1;
  if(!n||!R)return null;
  const last=render&&T1_LAST.get(R);
  if(last?.gen===RW.gen&&last.t===S.tx.t1)return n.sig===last.sig?n.rate:null;
  const sig=t1Signature();
  T1_LAST.set(R,{gen:RW.gen,t:S.tx.t1,sig});
  return n.sig===sig?n.rate:null;
}
function t1Domains(){
  const groups=new Map();
  for(const l of S.links){
    if(linkDown(l)&&!(lpOn()&&lpsOn(l).some(k=>!k.x.sold&&!lpDown(k))))continue;
    const units=new Set([...srlgsOf(l),l.trench]);
    for(const span of l.spans||[l]){
      if(span.cable)units.add('cab:'+span.cable);
      if(span.sub||span.cable||span.sub===undefined&&isSub(span.a,span.b)){
        units.add('port:'+span.a);units.add('port:'+span.b);
      }
    }
    for(const unit of units){
      if(!unit)continue;
      if(!groups.has(unit))groups.set(unit,[]);
      groups.get(unit).push(l.id);
    }
  }
  // Identical failure sets only need a single re-route.
  const unique=new Map();
  for(const [unit,ids] of groups){
    const key=JSON.stringify(ids);
    if(!unique.has(key))unique.set(key,{unit,ids});
  }
  return [...unique.values()];
}
let T1_SRV_ONLY=false,T1_SNAP_SEQ=0;
function t1LinkUsed(id,r=R){
  if((r?.load?.[id]||0)>1e-6)return true;
  const d=r?.loadDir?.[id];
  return !!(d&&((d[0]||0)>1e-6||(d[1]||0)>1e-6));
}
function t1DomainLoad(ids,byId,r=R){
  let sum=0;
  for(const id of ids){
    sum+=r?.load?.[id]||0;
    if(lpOn()){
      const l=byId?.get(id);
      if(l)for(const k of lpsOn(l))if(!k.x.sold&&!lpDown(k))sum+=r?.load?.[k.id]||0;
    }
  }
  return sum;
}
// Used by rwServe on a private snapshot. Also restore runtime caches when
// falling back to one trial per task on browsers without Worker support.
function t1FailurePreview({ids}){
  const live=S,old=R,hot=UI.hotMap,gen=RW.gen,cache=TE_CACHE,cut=new Set(ids);
  if(!modeOn('lifeline')&&Number.isFinite(old?.served)&&old.served>0){
    let used=false;
    for(const l of live.links)if(cut.has(l.id)){
      if(t1LinkUsed(l.id,old)||lpOn()&&lpsOn(l).some(k=>!k.x.sold&&!lpDown(k)&&t1LinkUsed(k.id,old))){used=true;break;}
    }
    if(!used)return {served:old.served};
  }
  const prevFast=T1_SRV_ONLY;
  try{
    T1_SRV_ONLY=true;
    S={...live,links:live.links.map(l=>cut.has(l.id)?{...l,cut:live.day+1}:l)};
    compute();
    return {served:R.served};
  }finally{
    T1_SRV_ONLY=prevFast;S=live;R=old;UI.hotMap=hot;RW.gen=gen;TE_CACHE=cache;
  }
}
let T1_JOB=null;
async function t1Drill(progress){
  if(T1_JOB||!t1Global()||!(R?.served>0))return null;
  const owner=S,sig=t1Signature(),rawDomains=t1Domains(),base=R.served;
  if(!rawDomains.length)return null;
  const snapshot=JSON.parse(JSON.stringify(S)),prior=R,snapId=++T1_SNAP_SEQ;
  const byId=new Map(snapshot.links.map(l=>[l.id,l]));
  const domains=rawDomains.slice().sort((a,b)=>t1DomainLoad(b.ids,byId,prior)-t1DomainLoad(a.ids,byId,prior));
  const job=T1_JOB={owner,sig,total:domains.length,done:0};
  let rate=1,worst=domains[0];
  try{
    for(const p of domains){
      if(S!==owner)return null;
      const pending=rwPreview(p,'t1',snapshot,prior,snapId);
      let answer=pending?await pending:null;
      if(!answer){
        if(!pending)await new Promise(resolve=>setTimeout(resolve,0));
        if(S!==owner)return null;
        const current=R;
        try{S=snapshot;R=prior;answer=t1FailurePreview(p);}
        finally{S=owner;R=current;}
      }
      if(!Number.isFinite(answer?.served)||answer.served<0)return null;
      if(answer.served/base<rate){rate=answer.served/base;worst=p;}
      job.done++;progress?.(job);
    }
    if(S!==owner)return null;
    S.tx.t1.n1={sig,rate,count:domains.length,unit:worst.unit,n:worst.ids.length,day:S.day};
    T1_JOB=null;
    if(t1Signature()!==sig)t1AutoDrill();
    return S.tx.t1.n1;
  }finally{T1_JOB=null;}
}
const T1_AUTO=new WeakMap(),T1_WARN=new WeakMap();
function t1AutoDrill(credit=false){
  if(!t1Global()||!(R?.served>0))return false;
  const t=S?.tx?.t1;
  if(!t?.n1||!(t.r>0||t.n1.rate>=T1_N1))return false;
  const sig=t1Signature();
  if(t.n1.sig===sig)return true;
  if(!rwOn())return false;
  if(T1_JOB||T1_AUTO.get(S)===sig)return true;
  T1_AUTO.set(S,sig);
  const owner=S;
  t1Drill().then(res=>{
    if(!res||S!==owner)return;
    if(res.rate>=T1_N1){
      if(t1Ready()){
        if(credit&&t.m===1&&t.r<T1_HOLD)t.r=Math.min(T1_HOLD,t.r+1);
        t.m=0;
        if(typeof checkGoals==='function')checkGoals();
      }
      renderHUD();
      if(!$('left')?.classList.contains('closed'))renderLeft();
      if($('t1Cert')&&!$('modal')?.hidden)openModal(t1Panel(),'t1-modal');
    }else{
      toast(tr('cert.title')+' · '+tr('cert.result',{p:t1Pct(res.rate),count:res.count}),'bad',[{l:tr('cert.details'),act:'t1Open',args:{}}]);
      if(!$('left')?.classList.contains('closed'))renderLeft();
    }
  });
  return true;
}

