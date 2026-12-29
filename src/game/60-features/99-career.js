// Optional operating goals. A day is scored only after its traffic and income have settled.
const CAREER_TRACKS=['uptime','profit','fast'],CAREER_KINDS=['hot','term','grow'];
const careerOn=()=>!!S&&!S.lost&&S.mode==='normal'&&!pzOn();
const careerLate=()=>careerOn()&&(S.lvl>=8||Object.keys(S.pops).length>=10);
const careerState=()=>S.career||(S.career={wins:{}});
const careerRatio=(a,b)=>b>0?clamp(a/b,0,1):0;
function careerMeasure(k){
  const served=careerRatio(R.served,R.demand);
  if(k==='uptime')return {v:served,ok:served>=.995&&!S.inc.some(incBroke)};
  if(k==='profit'){const v=R.revMo>0?(R.revMo-R.costMo)/R.revMo:0;return {v,ok:served>=.95&&v>=.2};}
  let lost=0,g=0;
  for(const c in R.citySrv){const a=R.citySrv[c]||0;g+=a;lost+=a*(1-(R.latF[c]??1));}
  const v=careerRatio(g-lost,g);
  return {v,ok:served>=.95&&v>=.99&&S.biz.every(b=>!b.latMax||capPend(b)||bizSf(b)>=.95&&reqOk(b))};
}
function careerDay(d,income){
  if(!careerOn())return;
  const c=careerState(),a=c.track;
  if(a&&d>a.start&&d!==a.last&&!a.done){
    a.last=d;a.log=(a.log+(careerMeasure(a.k).ok?'1':'0')).slice(-30);
    if(a.log.length===30&&careerGood(a)>=27){
      a.done=d;c.wins[a.k]=d;
      ntc('goal',tr('career.earned',{name:careerTitle(a.k)}),'goal',[{l:tr('common.goals'),act:'careerOpen',args:{v:'track'}}]);
    }
  }
  if(c.plan&&monthIdx(d)>monthIdx(c.plan.d)){
    const p=c.plan;c.last={k:p.k,d,cash:S.cash-p.cash,g:R.served-p.g,net:R.revMo-R.costMo-p.net};delete c.plan;
  }
  const service=careerRatio(R.served,R.demand);
  if(!c.out&&R.demand>1&&service<.85)c.out=d;
  if(c.out&&service>=.95){c.recovered=d;c.duration=d-c.out;delete c.out;}
  if(!c.abroad&&CITY[S.home])for(const x in S.pops)if(CITY[x].cc!==CITY[S.home].cc&&(!c.abroad||S.pops[x].day<c.abroad.d))c.abroad={city:x,d:S.pops[x].day||0};
  c.run=service>=.995?(c.run||0)+1:0;
  if(c.run>(c.best||0)){c.best=c.run;c.bestDay=d;}
  if(c.sea)careerSeaDay(c.sea,d,income);
}
const careerGood=a=>a.log.split('1').length-1;
function careerSane(s){
  const x=s.career;if(!x||typeof x!=='object'||s.mode!=='normal'){delete s.career;return;}
  const c=s.career={wins:{}},day=v=>int(v,0,s.day,0),k=x.track?.k;
  for(const key of CAREER_TRACKS)if(day(x.wins?.[key]))c.wins[key]=day(x.wins[key]);
  if(CAREER_TRACKS.includes(k)){const a=x.track;c.track={k,start:day(a.start),last:day(a.last),done:day(a.done),log:typeof a.log==='string'?a.log.replace(/[^01]/g,'').slice(-30):''};}
  for(const key of ['out','recovered','duration','run','best','bestDay'])if(x[key]!==undefined)c[key]=day(x[key]);
  if(isCity(x.abroad?.city))c.abroad={city:x.abroad.city,d:day(x.abroad.d)};
  if(typeof x.hide==='boolean')c.hide=x.hide;
  if(x.defer!==undefined)c.defer=int(x.defer,0,s.day+31,0);
  for(const key of ['plan','last']){
    const p=x[key];if(!p||!CAREER_KINDS.includes(p.k))continue;
    c[key]={k:p.k,d:day(p.d),g:num(p.g),net:num(p.net),cash:num(p.cash)};
    if(key==='plan'){c.plan.cost=num(p.cost);c.plan.id=String(p.id||'').slice(0,96);}
  }
  if(x.sea)c.sea=careerSeaSane(x.sea,s);
}

// An opt-in, seven-day maintenance window. The alternatives use the current topology and the real routing engine.
// A reservation adds 100 Gbps on each span of a physically separate detour, only during the booked window.
// A routing-only plan prefers those spans instead. Neither option rewrites permanent capacity or metrics.
let CAREER_SIM=null;
function careerActiveSea(){
  if(CAREER_SIM)return CAREER_SIM;
  const p=S?.career?.sea;
  return p&&S.day>=p.start&&S.day<p.start+7?p:null;
}
function careerLease(l){
  const p=careerActiveSea();
  return p&&p.mode==='lease'&&p.path.includes(l.id)&&!l.fwv?100:0;
}
function careerWeight(l){
  const p=careerActiveSea();
  return p&&p.mode==='route'&&p.path.includes(l.id) ? 0.25 : 1;
}
function careerBypass(a,b,u){
  const edges=new Map(),put=(x,y,l,w)=>{if(!edges.has(x))edges.set(x,[]);edges.get(x).push({y,l,w});};
  for(const l of S.links){
    if(!['df','wave'].includes(l.kind)||l.fwv||l.l2Only||cutHits(l,u)||linkDown(l)||!popUp(l.a)||!popUp(l.b)||capOf(l)<=0)continue;
    const w=(1+linkLat(l))*(1+((R.load[l.id]||0)/capOf(l))**2);
    put(l.a,l.b,l,w);put(l.b,l.a,l,w);
  }
  const q=new Map([[a,0]]),via=new Map(),seen=new Set();
  while(q.size){
    let c,dist=Infinity;for(const [candidate,v] of q)if(v<dist){c=candidate;dist=v;}
    if(!c)break;if(c===b){const path=[];while(c!==a){const step=via.get(c);path.unshift(step.id);c=step.from;}return path;}
    q.delete(c);seen.add(c);
    for(const {y,l,w} of edges.get(c)||[])if(!seen.has(y)&&dist+w<(q.get(y)??Infinity)){q.set(y,dist+w);via.set(y,{from:c,id:l.id});}
  }
  return [];
}
function careerSeaOffer(){
  // Prefer a busy segment with an alternate route. A single-homed island can still prepare a bypass in advance.
  let first=null;
  for(const u of qxUnits(true).slice(0,12)){
    const l=S.links.filter(l=>(l.sub||l.cable)&&cutHits(l,u)&&(R.load[l.id]||0)>0).sort((a,b)=>R.load[b.id]-R.load[a.id])[0];
    if(!l)continue;
    const p={u,a:l.a,b:l.b,start:S.day+30,mode:'none',path:careerBypass(l.a,l.b,u),
      fee:0,loss:0,net:0,dem:0,srv:0,partner:0,n:0};
    if(p.path.length)return p;
    if(!first)first=p;
  }
  return first;
}
function careerQuote(p){
  if(!p.path.length||modeOn('autarky'))return 0;
  const links=p.path.map(id=>S.links.find(l=>l.id===id));
  if(links.some(l=>!l||l.fwv||cutHits(l,p.u)||linkDown(l)))return 0;
  return Math.round(links.reduce((v,l)=>v+waveMo(l.km,l.sub,1),0));
}
function careerPreview(p,mode){
  const snap={};
  try{
    CAREER_SIM={...p,mode};
    qlMetroTrial({metro:'sea:'+p.u,f0:{}},snap);
    // The network-wide SLA can round to the same value on all three options.
    // Show how much room remains on the busiest span of the actual detour.
    let peak=null;
    for(const id of p.path){
      const l=S.links.find(x=>x.id===id);
      if(!l||linkDown(l)||!capOf(l)){peak=null;break;}
      peak=Math.max(peak||0,(snap.load[id]||0)/capOf(l));
    }
    return {sla:careerRatio(snap.g,snap.dem),net:snap.net,served:snap.g,peak};
  }finally{CAREER_SIM=null;}
}
function careerSeaMorning(d){
  const p=S.career?.sea;
  if(!p||!careerOn()||d<p.start||d>=p.start+7)return;
  // Each morning darkens the same physical segment, never shortening an unrelated outage.
  for(const l of S.links)if(cutHits(l,p.u))l.cut=Math.max(l.cut||0,d+1);
}
function careerSeaDay(p,d,income){
  if(d<p.start||d>=p.start+7)return;
  p.n++;p.dem+=R.demand;p.srv+=R.served;p.net+=income;
  for(const l of S.links)if(l.fwv)p.partner+=R.load[l.id]||0;
  // Only the shortfall under the contracted 95% earns a service credit, prorated from today's income.
  const short=R.demand>0?Math.max(0,.95-R.served/R.demand):0;
  const credit=Math.round(Math.max(0,R.revMo)*short/monLen(d));
  p.loss+=credit;S.cash-=credit;
}
function careerSeaSane(x,s){
  if(!x||typeof x.u!=='string'||x.u.length>128||!isCity(x.a)||!isCity(x.b)||x.a===x.b||!Number.isInteger(x.start)||x.start<30||x.start>s.day+30)return null;
  const ids=new Set(s.links.filter(l=>l.kind==='wave'||l.kind==='df').map(l=>l.id));
  const path=Array.isArray(x.path)?[...new Set(x.path.filter(id=>ids.has(id)))].slice(0,40):[];
  const mode=['lease','route'].includes(x.mode)?x.mode:'none';
  return {u:x.u,a:x.a,b:x.b,start:x.start,mode,path,fee:Math.max(0,num(x.fee)),loss:Math.max(0,num(x.loss)),net:num(x.net),
    dem:Math.max(0,num(x.dem)),srv:Math.max(0,num(x.srv)),partner:Math.max(0,num(x.partner)),n:int(x.n,0,7,0)};
}
