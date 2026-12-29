// Each project consists of real cable systems. It does not add another set of
// virtual links. The book value used by cabBack excludes the partner's money
// and any instalments the player has not paid.
const OCEAN_COLORS=['#186EE3','#FF428E','#00A280','#F68A19','#7848CC','#C92D46'];
const OCEAN_MARKS=['◆','★','⬢','✦','▲','●'];
function oceanName(value){
  if(typeof value!=='string')return '';
  const text=value.slice(0,240).normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu,'')
    .replace(/[^\p{L}\p{M}\p{N} ._+·#—-]/gu,'').replace(/ +/g,' ').trim();
  return Array.from(text).slice(0,30).join('').trim();
}
const oceanColor=v=>OCEAN_COLORS.includes(v)?v:OCEAN_COLORS[0];
const oceanMark=v=>OCEAN_MARKS.includes(v)?v:OCEAN_MARKS[0];
const oceanProjects=()=>opsOn()?S.hub.ocean?.projects||[]:[];
const oceanFind=id=>oceanProjects().find(p=>p.id===id);
// The debt follows the physical system, even if every original route has
// been replaced. The signed consortium rights remain on the original ids.
const oceanFor=l=>l?.cs&&oceanProjects().find(p=>p.systems.includes(l.cs));
const oceanOwned=(p,l)=>l&&hmLine(l)&&p.systems.includes(l.cs);
const oceanPledged=(p,l)=>p?.ids.includes(l.id)&&!p.removed.includes(l.id);
const oceanLinks=p=>S.links.filter(l=>oceanOwned(p,l));
const oceanActive=()=>!!(opsOn()&&hubUnlocked('marine')&&!S.lost&&!pzOn());
function oceanClean(raw,s){
  const day=s.day,projects=[],known=new Set(),history=[];
  const money=n=>Math.round(omNum(n,1e12));
  for(const p of omArray(raw?.projects,80)){
    if(!p||!sysIdOk(p.id)||!Array.isArray(p.ids)||!Array.isArray(p.systems)||!Array.isArray(p.lands))continue;
    const systems=[...new Set(p.systems.filter(sysIdOk))].slice(0,2);
    const ids=[...new Set(p.ids.filter(a=>sysIdOk(a)&&!known.has(a)))].slice(0,29);
    const lands=[...new Set(p.lands.filter(c=>isCity(c)&&!cnCity(c)))].slice(0,10);
    if(p.id!==systems[0]||ids.length===0||lands.length<2||projects.some(z=>z.id===p.id))continue;
    const start=int(p.start,0,day,day),total=money(p.total);
    if(!total)continue;
    ids.forEach(id=>known.add(id));
    const partner=isNet(p.partner)&&!NET[p.partner].fed?p.partner:'';
    const stage=int(p.stage,1,3,1),rfs=stage===3&&Number.isInteger(p.rfs)&&p.rfs>=start&&p.rfs<=day?p.rfs:null;
    const paid=stage===3?total:Math.ceil(total*(stage===2?.75:.4));
    projects.push({id:p.id,systems,ids,lands,start,rfs,total,paid,stage,partner,
      share:partner?omNum(p.share,.3):0,credit:partner?Math.min(money(p.credit),total):0,
      removed:ids.filter(id=>Array.isArray(p.removed)&&p.removed.includes(id)),
      counter:rfs!==null&&opsRivalKey(p.counter)?p.counter:'',budget:money(p.budget),
      name:oceanName(p.name)||p.id,emblem:oceanMark(p.emblem),color:oceanColor(p.color),
      reserve:int(p.reserve,0,4,0),storm:int(p.storm,0,22,0),delay:int(p.delay,0,90,0),
      hold:int(p.hold,0,day-start,0),waiting:p.waiting===true&&stage<3,
      strategic:p.strategic===true&&!!partner,shared:p.shared===true,fee:money(p.fee)});
  }
  for(const h of omArray(raw?.history,8))if(h&&Number.isInteger(h.day)&&h.day<=day&&h.day>=0)
    history.push({name:oceanName(h.name),day:h.day,fee:money(h.fee)});
  return {projects,history,last:int(raw?.last,-1,day,day),work:int(raw?.work,-1,day,day)};
}
function oceanPartner(P){
  const [a,b]=[P.lands[0],P.lands.at(-1)];
  const strategic=P.lands.map(c=>industrySeaPartner(c)).find(id=>id&&isNet(id)&&!merged(id));
  if(strategic)return {id:strategic,share:.25,strategic:true};
  const n=NETS.find(n=>!n.cn&&!n.fed&&n.pops.includes(a)&&n.pops.includes(b)&&!merged(n.id));
  return n?{id:n.id,share:.14,strategic:false}:null;
}
// Alternate landing choices exclude every station on the primary system.
// A disjoint submarine span still needs physical backhaul at both ends.
function oceanAlternates(P,c){
  return CITIES.map(z=>z.id).filter(k=>!P.lands.includes(k)&&spOk(k)&&kmBetween(c,k)<=2600)
    .sort((a,b)=>(popUp(b)?1:0)-(popUp(a)?1:0)||kmBetween(c,a)-kmBetween(c,b));
}
function oceanPaths(P){
  const v=P.ocean||{},u=P.lands[0],z=P.lands.at(-1);
  const A=oceanAlternates(P,u),a=A.includes(v.a)?v.a:A[0];
  const B=oceanAlternates(P,z).filter(k=>a!==k),b=B.includes(v.b)?v.b:B[0];
  return {A,a,B,b};
}
function oceanAccess(a,b){
  if(!popUp(a)||!popUp(b))return false;
  const reached=new Set([a]);
  for(const c of reached)for(const l of S.links){
    if(l.sub||l.l2Only||linkDown(l)||!capOf(l)||l.a!==c&&l.b!==c)continue;
    const z=l.a===c?l.b:l.a;
    if(z===b)return true;
    if(popUp(z))reached.add(z);
  }
  return false;
}
// Two routes can have distinct landings and still occupy the same stretch
// of seabed. Compare the actual sea-router points, not the line on screen.
function oceanOverlap(q,z){
  const cells=x=>new Set(x.segs.flatMap(g=>g.pts.map(([lon,lat])=>Math.floor(lon*2)+'|'+Math.floor(lat*2))));
  const a=cells(q),b=cells(z);
  return [...a].some(c=>b.has(c));
}
function oceanOptic(r,q){
  const l={kind:'df',sys:'roadm',own:true,sub:true,seaDesign:q.plan.design,km:r.km,
    a:r.a,b:r.b,ready:0,day:S.day,subterminal:q.up.terminal?0:undefined,subengineering:q.up.engineering?0:undefined};
  return Math.max(0,...Object.keys(OPT).filter(k=>cmTp(k)&&techOk('opt',k,OPT[k].lvl)).map(k=>optG(k,l)));
}
function oceanQuote(P){
  const v=P?.ocean;
  if(!v||!oceanActive()||!Array.isArray(P.lands)||P.lands.length<2)return null;
  const reserve=[0,1,2,4].includes(v.reserve)?v.reserve:0;
  const routes=sysPlan(P).routes.map(([a,b,n])=>[a,b,n+reserve]);
  const main=sysQuote({...P,routes});
  if(routes.some(r=>r[2]>OWNSYS_PAIRS))return {why:tr('ops.ocean.pairs')};
  if(main.why)return {why:main.why};
  const paths=oceanPaths(P),{a,b}=paths;
  const backup=a&&b&&S.pops[a]?sysQuote({lands:[a,b],routes:[[a,b,1+reserve]],design:'standard'}):null;
  const shield=!!v.shield,alternate=backup&&!backup.why?backup:null;
  const shared=!!alternate&&oceanOverlap(main,alternate);
  const access=!!alternate&&oceanAccess(P.lands[0],a)&&oceanAccess(P.lands.at(-1),b);
  const system=[main];if(shield&&alternate)system.push(alternate);
  const co=oceanPartner(P),partner=v.joint&&co?co:null;
  const net=(q)=>q.cost+q.pop,capacity=q=>q.routes.reduce((g,r)=>g+oceanOptic(r,q)*r.n,0);
  const gross=system.reduce((g,q)=>g+q.cost,0),pop=system.reduce((g,q)=>g+q.pop,0);
  const credit=partner?Math.floor(gross*partner.share):0,total=gross-credit;
  const due=(v.staged?Math.ceil(total*.4):total)+pop;
  const days=Math.max(...system.map(q=>q.days));
  const why=shield&&!alternate?backup?.why||tr('ops.ocean.pick'):oceanProjects().length>=80?tr('ops.war.full'):'';
  return {why,system,main,alternate,paths,reserve,shared:shared&&shield,access,overlap:shared,co,partner,credit,total,due,days,pop,
    direct:{days:main.days,cost:net(main),cap:capacity(main)},
    pair:alternate?{days:Math.max(main.days,alternate.days),cost:net(main)+net(alternate),cap:capacity(main)+capacity(alternate)}:null};
}
function oceanBook(p,lines,add){
  const systems=p.systems.filter(k=>lines.some(l=>l.cs===k));
  let balance=add;
  for(const [i,k] of systems.entries()){
    const group=lines.filter(l=>l.cs===k),s=sysGet(k),a=group[0];
    const amount=i===systems.length-1?balance:Math.floor(add/systems.length);
    balance-=amount;
    if(s&&s.paid>0)s.paid+=amount;else a.paid=(a.paid||0)+amount;
  }
}
function oceanBuild(P){
  if(!oceanActive()||!cabOpen()||chFrozen()||P!==UI.sp||!spDraft())return false;
  const o=oceanQuote(P);if(!o||o.why||!spend(o.due))return false;
  const v=P.ocean,name=oceanName(v.name)||oceanName(sysName());
  const systems=[],ids=[],lands=[];
  let paid=o.due-o.pop;
  for(const [i,q] of o.system.entries()){
    const portion=i===o.system.length-1?paid:Math.floor(paid*q.cost/(o.total+o.credit));
    paid-=portion;
    const s=sysLay({...q,cost:portion},i?name+' II':name);
    systems.push(s.id);lands.push(...s.lands);
    for(const l of S.links)if(l.cs===s.id)ids.push(l.id);
  }
  const tropics=o.system.some(q=>q.segs.some(g=>g.pts.some(([lon,lat])=>lon>85&&lon<175&&lat>=5&&lat<=32)));
  const seed=hstr(name+'|'+S.asn+'|'+S.day);
  const p={id:systems[0],name,systems,ids,lands,start:S.day,rfs:null,partner:o.partner?.id||'',share:o.partner?.share||0,
    strategic:!!o.partner?.strategic,credit:o.credit,total:o.total,paid:o.due-o.pop,stage:v.staged?1:3,
    color:oceanColor(v.color),emblem:oceanMark(v.emblem),reserve:o.reserve,shared:o.shared,removed:[],
    counter:'',budget:0,storm:tropics&&seed%4!==0?7+seed%15:0,delay:0,fee:0,hold:0,waiting:false};
  S.hub.ocean.projects.unshift(p);S.stats.ownCab=(S.stats.ownCab||0)+systems.length;
  UI.sp=null;spEnd();UI.sel={type:'link',id:p.id};sfx('build');
  after();ACT.oceanOpen({id:p.id});return true;
}
function oceanDue(p){
  if(p.stage===3)return 0;
  return (p.stage===1?Math.ceil(p.total*.75):p.total)-p.paid;
}
function oceanPay(p,lines){
  const pay=oceanDue(p);
  if(!pay||!lines.length||S.cash<pay)return false;
  S.cash-=pay;p.paid+=pay;p.stage++;p.waiting=false;
  oceanBook(p,lines,pay);return true;
}
function oceanPaymentDate(p,lines){
  const first=Math.min(...lines.map(l=>l.ready));
  return p.stage===1?p.start+Math.max(1,Math.floor((first-p.start)/2)):Math.max(p.start+1,first-10);
}
function oceanHeld(l){
  if(!l.cs||!l.own||!l.sub||!S.hub?.ocean?.projects?.length)return 0;
  const p=oceanFor(l);
  return p?.share>0&&oceanPledged(p,l)?Math.ceil(cmTpG(l)*p.share-1e-9):0;
}
// Cache the active corridors, not the discount itself. A fault or the
// withdrawal of a previously lit section removes its supply immediately.
let OCEAN_PRICE=null;
function oceanLive(k){
  const m=S?.hub?.ocean;
  if(!m?.projects?.length||!opsOn())return [];
  const old=OCEAN_PRICE;
  if(!old||old.s!==S||old.r!==R||old.rows!==m.projects||old.n!==S.links.length){
    const routes=new Map();
    for(const p of m.projects)if(p.rfs!==null)for(const l of oceanLinks(p)){
      const key=edgeKey(l);if(!routes.has(key))routes.set(key,[]);
      routes.get(key).push({p,l});
    }
    OCEAN_PRICE={s:S,r:R,rows:m.projects,n:S.links.length,routes};
  }
  return OCEAN_PRICE.routes.get(k)||[];
}
function oceanSupply(k,d=S.day){
  let best=0;
  for(const {p,l} of oceanLive(k)){
    if(d<p.rfs||d>=p.rfs+730||linkDown(l)||!dfLit(l))continue;
    best=Math.max(best,Math.min(.23,.08+dfLit(l)/4e4)*(1-(d-p.rfs)/730));
  }
  return best;
}
function oceanResponse(k,d=S.day){
  for(const {p,l} of oceanLive(k))if(p.counter&&p.budget>0&&d>=p.rfs&&d<p.rfs+90&&!linkDown(l))return p;
  return null;
}
function oceanFinance(){
  let cost=0;
  for(const p of oceanProjects())if(p.waiting&&p.stage<3)cost+=Math.round(oceanDue(p)*.012);
  return {income:0,cost};
}
function oceanCommission(p){
  if(p.rfs!==null||p.stage!==3)return false;
  const lines=oceanLinks(p),original=lines.filter(l=>oceanPledged(p,l));
  // A new dark pair must not postpone an otherwise complete launch. Where
  // the original routes were retired, require a lit replacement per system.
  const live=l=>!linkDown(l)&&popUp(l.a)&&popUp(l.b)&&dfLit(l)>0;
  if(!lines.length||!original.every(live)||p.systems.some(id=>
    lines.some(l=>l.cs===id)&&!lines.some(l=>l.cs===id&&live(l))))return false;
  p.rfs=S.day;OCEAN_PRICE=null;
  const l=original[0]||lines.find(live),rival=opsCompetitors(l.a,l.b).filter(x=>!x.down&&x.balance.cash>0&&x.id!=='net:'+p.partner)
    .sort((a,b)=>b.fit-a.fit)[0];
  if(rival){
    // The seller pays for a quarter of defensive discounts now. No second
    // draw is made on load, on a new optical installation, or on repair.
    const budget=Math.floor(Math.min(rival.balance.cash*.04,waveMo(l.km,true,2)*3));
    if(budget>0){rival.balance.cash-=budget;p.counter=rival.id;p.budget=budget;}
  }
  if(original.length)industrySeaRfs(p);
  ntc('world',p.emblem+' '+tr('ops.ocean.rfs',{name:esc(p.name)})+' · '+p.lands.map(c=>esc(cityName(c))).join(' · '),'goal',
    [{l:tr('ops.ocean.title'),act:'oceanOpen',args:{id:p.id}}]);
  return true;
}
function oceanDay(){
  const m=S.hub.ocean;
  if(!m||m.last>=S.day)return;
  oceanConstructionDay();m.last=S.day;
  const remaining=[];
  for(const p of m.projects){
    const lines=oceanLinks(p);
    // The sponsor's right to capacity amortizes only after RFS. Retiring a
    // tranche early buys it out once, independently of any customer advance.
    for(const id of p.ids)if(!lines.some(l=>l.id===id)&&!p.removed.includes(id)){
      const unearned=p.rfs===null?1:clamp(1-(S.day-p.rfs)/3650,0,1);
      const fee=Math.round(p.credit*unearned/p.ids.length);
      p.fee+=fee;S.cash-=fee;p.removed.push(id);
    }
    if(!lines.length){
      m.history.unshift({day:S.day,name:p.name,fee:p.fee});
      m.history.length=Math.min(8,m.history.length);
    }else{remaining.push(p);oceanCommission(p);}
  }
  m.projects=remaining;
}
