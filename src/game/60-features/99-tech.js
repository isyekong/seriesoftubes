// A rollout owns a fixed manifest. Nothing in the routing graph changes until a
// window starts. A failed window leaves the old equipment in service and the
// paid parts on the job, so resuming a checkpoint never buys them twice.
const TECH_WAYS=['router','optic','sdm','liquid','smart','extend','renew','replace'];
const TECH_LIMITS=[50000,250000,1000000,5000000,20000000,100000000,500000000];
const techLine=k=>k==='sdm'||k==='optic';
function techClean(raw,s){
  const x=txObj(raw),d=s.day,m=monthIdx(d),t={
    sites:{},lines:{},budget:TECH_LIMITS.includes(x.budget)?x.budget:1000000,
    last:int(x.last,-1,d,-1),month:m,spent:x.month===m?omNum(x.spent,1e12):0,
    done:int(x.done,0,1e7,0),batch:null
  };
  for(const [c,p] of Object.entries(s.pops||{})){
    const z=x.sites?.[c];if(!z||z.day!==(p.day||0))continue;
    t.sites[c]={day:z.day,liquid:z.liquid===true,smart:z.smart===true,
      fast:z.fast===p.rgen&&RG[p.rgen]?.maxP===5?p.rgen:-1,
      support:int(z.support,0,d+1095,0),model:z.model===(p.rgen||0)?z.model:-1};
  }
  for(const l of s.links||[]){
    const z=x.lines?.['$'+l.id];
    if(z&&l.kind==='df'&&l.own&&z.key===edgeKey(l))
      t.lines['$'+l.id]={key:z.key,sdm:!!l.sub&&z.sdm===true,optic:!l.sub&&z.optic===l.sys?l.sys:null};
  }
  const b=x.batch;if(!b||!TECH_WAYS.includes(b.k)||!Array.isArray(b.queue))return t;
  const seen=new Set(),queue=[];
  for(const q of b.queue.slice(0,10000)){
    if(!q||typeof q.id!=='string'||q.id.length>160||!q.id||seen.has(q.id)||
        !Number.isSafeInteger(q.stamp)||!(q.price>0&&q.price<=1e12&&Number.isSafeInteger(q.price)))continue;
    seen.add(q.id);queue.push({id:q.id,stamp:q.stamp,price:q.price});
  }
  if(!queue.length)return t;
  const paid=b.paid===true&&b.queue[0]?.id===queue[0].id;
  t.batch={k:b.k,region:own(REG,b.region)?b.region:'*',queue,paid,
    start:paid?int(b.start,-1,d,-1):-1,paused:b.paused===true,
    count:int(b.count,0,1e5,0),reason:['rollback','limit','budget'].includes(b.reason)?b.reason:''};
  return t;
}
function techSite(c){
  const z=S?.hub?.tech?.sites[c];
  return z&&z.day===(S.pops[c]?.day||0)?z:null;
}
const techSix=(c,g)=>g>=0&&techSite(c)?.fast===g;
const techPortG=(c,g)=>techSix(c,g)?6400:portG(g);
const techLiquid=c=>!!techSite(c)?.liquid;
const techSmart=c=>!!techSite(c)?.smart&&coreOn()&&S.te?.on&&coreTE()&&inCore(c);
const techSupport=c=>{const z=techSite(c);return !!z&&z.model===(S.pops[c].rgen||0)&&z.support>S.day;};
function techSdm(l){
  if(!l.sub||!l.own||l.seat)return false;
  const z=S?.hub?.tech?.lines['$'+l.id];return !!z?.sdm&&z.key===edgeKey(l);
}
// One router at a time. A single chassis uses the installer’s half-rate loaner.
// A hardware/site incident preempts this reservation before the next day tick.
function techCapacity(c,p){
  let n=p.routers||1;
  const b=S.hub?.tech?.batch;
  if(p.rdown>S.day)n=Math.max(1,n-1);
  else if(b&&b.start>=0&&b.queue[0].id===c&&['router','replace','renew'].includes(b.k)&&sitesUp(c,p)===1)n=Math.max(.5,n-1);
  return techSix(c,p.rgen||0)?n*2:n;
}
const techSiteSaving=c=>Math.round(.18*(popMo(c)+cageMo(S.pops[c].routers)));
function techFinance(r){
  const t=S.hub.tech;
  let cool=0,smart=0,optic=0,cost=0;
  for(const c in t.sites){
    const p=S.pops[c];if(!p||!techSite(c))continue;
    if(techLiquid(c))cool+=techSiteSaving(c);
    if(techSmart(c))smart+=Math.round(.1*RG[p.rgen||0].mo*(p.routers||1));
    if(techSix(c,p.rgen||0))cost+=Math.round(.08*RG[p.rgen].mo*(p.routers||1));
  }
  // Apply local savings to the same eligible portion as the quote. Global
  // research was already applied by hubGroupFinance, only discount the remainder.
  const map=t.lines;
  if(Object.keys(map).length){
    const amps=sysAmpMo(S.day);
    for(const l of S.links){
      const z=map['$'+l.id];if(!z||l.kind!=='df'||!l.own||z.key!==edgeKey(l)||l.ready>S.day)continue;
      if(techSdm(l))cost+=techSdmMo(l);
      if(z.optic&&z.optic===l.sys)optic+=techOptSave(l,amps);
    }
  }
  const a=Math.min(r.cost.pops,(cool+smart)*(hubActive('cool')?.93:1));
  const b=Math.min(r.cost.optical,optic*(hubActive('optics')?.85:1));
  r.cost.pops-=a;r.cost.optical-=b;r.hubPlant.save+=a+b;
  r.tech={sites:a,optics:b,maintenance:cost};
  return {income:0,cost};
}
const techSdmMo=l=>Math.round(900+ampCount(l.km)*18);
const techOptSave=(l,amps)=>Math.round(.22*(amps.get(l)??ampCount(l.km)*AMP_MO*Math.max(1,l.pairs|0)));
function techModel(c,k,g){
  const old=RG[g];
  return RG.map((m,i)=>i).filter(i=>{
    const m=RG[i];
    return m.cost>0&&m.maxP>=old.maxP+(k==='replace'?0:1)&&m.cap>=old.cap&&
      techOk('rg',i,m.lvl)&&rgNew(i)&&rgCore(i,coreRun());
  }).sort((a,b)=>RG[a].maxP-RG[b].maxP||RG[a].mo-RG[b].mo||RG[a].cost-RG[b].cost)
    .find(i=>!modelFits(c,i)&&portsUsed(c,i)+pniResv(c)<=portsMax(c,i));
}
function techSiteQuote(c,k){
  const p=S.pops[c];if(!p||!own(CITY,c)||!popUp(c)||p.rdown>S.day||sitesUp(c,p)<1||p.rupDay===S.day)return null;
  const life=hubPlant(c),g=p.rgen||0,old=RG[g],n=p.routers||1,six=techSix(c,g);
  const q={id:c,k,stage:life.stage,from:old.pn,to:old.pn,days:n,price:0,save:0,fee:life.fee};
  const mul=hubActive('cool')?.93:1;
  if(k==='router'&&old.maxP===5){
    if(six)return null;
    q.to='6.4T';q.fast=true;q.price=old.cost*n*.65*hwMul('rt');q.save=-Math.round(.08*old.mo*n);
  }else if(k==='router'||k==='replace'){
    if(k==='replace'&&(!life.stage||six))return null;
    const i=techModel(c,k,g);if(i==null)return null;
    q.model=i;q.to=RG[i].pn;q.price=RG[i].cost*n*hwMul('rt')*techMul(RG[i].lvl);
    q.save=life.fee+(old.mo-RG[i].mo)*n*mul*(techSmart(c)?.9:1);
  }else if(k==='extend'){
    if(!life.stage||techSupport(c))return null;
    q.price=life.value*.07;q.days=1;q.save=life.fee-Math.round(life.fee*.35);
  }else if(k==='renew'){
    if(life.stage<=techStage(c,0)||life.age<1095)return null;
    q.price=life.price;q.save=life.fee-techPlantFee(life.value,techStage(c,0),techSupport(c));
  }else if(k==='liquid'){
    if(techLiquid(c))return null;
    q.days=3;q.price=10000+2400*n;q.save=techSiteSaving(c)*mul;
  }else if(k==='smart'){
    if(techSite(c)?.smart||!coreOn()||!S.te?.on||!coreTE()||!inCore(c))return null;
    q.days=2;q.price=16000+4500*n;q.save=Math.round(.1*old.mo*n)*mul;
  }else return null;
  q.stamp=hstr([k,c,p.day,p.rupDay,g,n,rBorn(p),hubG().renew[c],q.model,q.fast].join('|'));
  q.price=Math.round(q.price);return q;
}
function techFibreQuote(l,k,amps){
  if(!l||l.kind!=='df'||!l.own||l.seat||l.mnt||l.ready>S.day||l.eqDown>S.day||l.cut>S.day||pDown(l)>=0)return null;
  const q={id:String(l.id),k,stage:0,from:'',to:'',days:0,price:0,save:0};
  if(k==='sdm'){
    if(!l.sub||techSdm(l)||!isRdm(l.sys))return null;
    q.days=14;q.price=Math.round((750000+145*l.km)*Math.max(1,l.pairs|0));q.save=-techSdmMo(l);
    q.from=String(chMax(l));q.to=String(chMax(l)*1.5);
  }else{
    const y=sysNext(l);
    if(l.sub||!y||!sysYs(l).every(z=>z===l.sys)||!techOk('sys',y,DF_SYS[y].lvl)||!sysSpanOk(y,spanKm(l)))return null;
    const next={...l,sys:y,sysP:l.sysP?.map(()=>y)};
    if(dfLit(next)<dfLit(l)||ghzMax(next)<ghzUsed(l)+soldGhz(l))return null;
    q.target=y;q.price=sysUpCost(l);q.days=1+pN(l);
    q.from=String(chMax(l));q.to=String(chMax(next));
    if(S.hub.tech.lines['$'+l.id]?.optic!==l.sys)
      q.save=techOptSave(l,amps||sysAmpMo(S.day))*(hubActive('optics')?.85:1);
  }
  q.stamp=hstr([k,l.id,l.a,l.b,l.day,l.sys,l.pairs,l.km].join('|'));return q;
}
function techPreview(k,reg='*',id){
  if(!TECH_WAYS.includes(k)||reg!=='*'&&!own(REG,reg))return [];
  const rows=[];
  if(techLine(k)){
    const amps=sysAmpMo(S.day);
    for(const l of S.links)if((id===undefined||id===String(l.id))&&
      (reg==='*'||CITY[l.a]?.reg===reg||CITY[l.b]?.reg===reg)){
      const q=techFibreQuote(l,k,amps);if(q)rows.push(q);
    }
  }else for(const c of Object.keys(S.pops))if((id===undefined||id===c)&&(reg==='*'||CITY[c].reg===reg)){
    const q=techSiteQuote(c,k);if(q)rows.push(q);
  }
  return rows.sort((a,b)=>b.stage-a.stage||b.save-a.save||a.price-b.price);
}
function techStage(c,age){
  const g=S.pops[c].rgen||0;
  const wear=age<1095?0:age<1825?1:age<2920?2:age<4015?3:4;
  const vendor=rgSup(g)?0:shelfN(g)?2:3;
  return Math.max(vendor,wear);
}
function techPlantFee(value,stage,support){
  const transition=hubGrace()?0:clamp((S.day-S.hub.start)/90,0,1);
  return Math.round(value*[0,.003,.007,.012,.016][stage]*transition*(support?.35:1));
}
function techInstall(q){
  const t=S.hub.tech,c=q.id,k=q.k;
  if(techLine(k)){
    const l=S.links.find(a=>String(a.id)===q.id);
    const z={key:edgeKey(l),sdm:k==='sdm',optic:q.target||null};
    if(k==='optic'){
      // Only uniform lite -> ROADM and ROADM -> C+L are eligible.
      // Existing paid channels stay on a temporary parallel shelf until cutover.
      if(l.sysP)l.sysP=l.sysP.map(()=>q.target);
      l.sys=q.target;
    }
    t.lines['$'+l.id]=z;LPV++;return;
  }
  const p=S.pops[c],z=techSite(c)||(t.sites[c]={day:p.day||0});
  if(k==='liquid'||k==='smart')z[k]=true;
  else if(k==='extend'){z.support=S.day+1095;z.model=p.rgen||0;}
  else if(k==='renew')hubG().renew[c]=S.day;
  else if(q.fast)z.fast=p.rgen;
  else {
    // No sale/shelf credit is issued for the replaced cores.
    p.rgen=q.model;p.rday=p.rupDay=S.day;p.ru=0;
    z.fast=z.model=-1;z.support=0;
  }
}
function techDay(){
  const t=S.hub.tech,d=S.day,b=t.batch;
  if(t.last>=d)return;
  t.last=d;
  if(t.month!==monthIdx(d)){t.month=monthIdx(d);t.spent=0;}
  if(!b||b.paused&&b.start<0)return;
  const head=b.queue[0],k=b.k;
  const q=techLine(k)?techFibreQuote(S.links.find(l=>String(l.id)===head.id),k):techSiteQuote(head.id,k);
  if(!q||q.stamp!==head.stamp||chFrozen()&&b.start>=0){
    b.start=-1;b.paused=true;b.reason='rollback';return;
  }
  if(b.start>=0){
    if(d-b.start<q.days)return;
    techInstall(q);
    b.count++;t.done++;b.queue.shift();b.start=-1;b.paid=false;b.reason='';
    if(!b.queue.length){t.batch=null;hubEvent('tech');}
    return;
  }
  if(chFrozen()||opsPolicy().paused){b.reason='budget';return;}
  if(!b.paid){
    // The parts supplier holds the signed manifest price through a deferred month.
    q.price=head.price;
    if(q.price>t.budget-t.spent){b.reason='limit';return;}
    const extra=Math.max(0,-q.save);
    if(opsPolicyRoom(q.price,extra)<0||S.cash<q.price){b.reason='budget';return;}
    S.cash-=q.price;t.spent+=q.price;opsPolicySpend(q.price,extra);b.paid=true;head.price=q.price;
  }
  b.reason='';b.start=d;
}
