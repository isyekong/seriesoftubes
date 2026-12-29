// Only days actually settled count. A January import does not manufacture a
// previous year, a cash injection or a full month of recurring revenue.
const EMPIRE_DAYS=270;
function empireYear(y,k){
  return {y,k,start:11,end:0,days:0,good:0,rev:0,cost:0,peak:0,nodes:0,links:0,contracts:0,faults:0,
    share:0,market:0,rank:0,months:Array(12).fill(0)};
}
function empireQuarter(q,raw){
  if(!raw?.global||!raw.regions)return null;
  const pair=x=>({n:Math.max(0,journalValue(x.n)),d:Math.max(0,journalValue(x.d)),rank:int(x.rank,0,1e7,0)});
  const regions={};
  for(const reg of Object.keys(REG))if(raw.regions[reg])regions[reg]=pair(raw.regions[reg]);
  return {q,global:pair(raw.global),regions};
}
function empireClean(raw,s){
  const e={last:s.day,years:[],won:{},lead:0,defence:0};
  if(!raw)return e;
  for(const key of ['lastQuarter','previousQuarter']){
    const row=raw[key];
    if(Number.isInteger(row?.q)&&row.q>=0&&row.q<omQ(s.day+1))e[key]=empireQuarter(row.q,row);
  }
  const end=cal(s.day).y;
  for(const a of Array.isArray(raw.years)?raw.years:[]){
    if(!Number.isInteger(a?.y)||a.y<1||a.y>end||a.y<=e.years.at(-1)?.y||typeof a.k!=='string'||!own(CHARTERS,a.k))continue;
    const b=empireYear(a.y,a.k);
    b.days=int(a.days,0,Math.min(s.day+1,yearStart(a.y+1))-yearStart(a.y),0);
    if(!b.days)continue;
    b.start=int(a.start,0,11,0);b.end=int(a.end,b.start,11,11);
    b.good=int(a.good,0,b.days,0);b.faults=int(a.faults,0,b.days,0);
    for(const k of ['rev','cost','peak','market'])b[k]=Math.max(0,journalValue(a[k]));
    for(const k of ['nodes','links','contracts','rank'])b[k]=int(a[k],0,1e7,0);
    b.share=clamp(journalValue(a.share),0,1);
    b.months=b.months.map((_,i)=>journalValue(a.months?.[i]));
    e.years.push(b);
  }
  for(const k of ['lead','defence'])e[k]=int(raw[k],0,s.day,0);
  for(let i=1;i<e.years.length;i++){
    const b=e.years[i],n=raw.won?.[b.k];
    if(journalDay(n,s)&&cal(n).y===b.y&&empirePair(e.years[i-1],b))e.won[b.k]=n;
  }
  return e;
}
const empirePair=(a,b)=>a?.y===b.y-1&&a.k===b.k&&a.good>=EMPIRE_DAYS&&b.good>=EMPIRE_DAYS;
function empireWaves(r){
  if(!S.biz.some(b=>b.type==='mwave'))return 0;
  const ids=linkIds();
  let g=0;
  for(const b of S.biz){
    const l=ids.get(b.link);
    if(!l?.sub||b.type!=='mwave'||!fiberOk(b,ids)||cutOff(r,b)||linkDown(l))continue;
    g+=(b.slots||0)*(b.g||100);
  }
  return g;
}
const empireDelivered=r=>Object.values(empireService(r)).reduce((n,g)=>n+g,0);
function empireProof(r,k,delivered=empireDelivered(r)){
  if(k==='hyper'){
    const live=Object.values(r.hs?.rg||{}).filter(x=>x.load>=1);
    return live.length>=2&&r.served>=2&&hsServed(r)>=.95&&r.served>=r.demand*.95;
  }
  if(k==='boutique'){
    const fast=(a,b,ms,g,used,max=latMaxOf(a,b))=>g>=1&&used>=g*.99&&Number.isFinite(ms)&&latOk(ms,max);
    return S.biz.some(b=>b.latMax>0&&b.city2&&fast(b.city,b.city2,r.l2lat[b.id],b.bw,r.l2[b.id],b.latMax))||
      r.hubFlows.some(b=>b.fast&&b.to&&fast(b.city,b.to,r.l2lat[b.id],b.peak,b.used));
  }
  if(k==='broker')return empireWaves(r)>=100;
  // Count crossings but cap them by delivered demand. A winding path over
  // three borders does not turn one customer's 40G into 120G.
  let crossing=0;
  for(const l of S.links)if(CITY[l.a].cc!==CITY[l.b].cc&&!linkDown(l))crossing+=r.load[l.id]||0;
  return crossing>=100&&delivered>=100&&r.served>=.95*r.demand;
}
function empireDay(r){
  const e=S.hub.empire,d=S.day;
  if(e.last>=d)return;
  e.last=d;
  const {y,m}=cal(d),k=charter(),len=monLen(d);
  if(e.years.at(-1)?.y!==y)e.years.push(empireYear(y,k));
  const a=e.years.at(-1);
  const delivered=empireDelivered(r);
  a.start=Math.min(m,a.start);a.end=m;
  a.days++;a.rev+=r.revMo/len;a.cost+=r.costMo/len;a.months[m]+=(r.revMo-r.costMo)/len;
  a.peak=Math.max(a.peak,delivered);a.links=S.links.length;a.nodes=Object.keys(S.pops).length;
  a.contracts=S.biz.length+new Set(r.hubFlows.map(x=>x.pool||x.id)).size;
  if(S.inc.some(x=>x.until>d))a.faults++;
  if(k===a.k&&empireProof(r,k,delivered))a.good++;
  if(!e.won[k]&&empirePair(e.years.at(-2),a)){
    e.won[k]=d;journalEvent('award',S.home);
  }
  const c=S.hub.market.crisis;
  if(!e.defence&&c?.cuts.filter(x=>x.mine&&x.until>d).length>=2&&delivered>0&&
      r.served>=.95*r.demand&&r.hubFlows.every(b=>b.used>=.95*b.peak)&&
      S.biz.every(b=>!BIZ_T[b.type].l2||r.l2[b.id]>=b.bw*.95)){
    e.defence=d;journalEvent('defence',S.home);
  }
  if(omQ(d+1)!==omQ(d)){
    const {global,regions}=empireImpact(r);
    e.previousQuarter=e.lastQuarter;
    e.lastQuarter=empireQuarter(omQ(d),{global,regions});
    a.share=global.share;a.market=global.d;a.rank=global.rank;
    for(const [reg,row] of Object.entries(regions)){
      if(e.lead||row.rank!==1||!(row.n>0&&row.d>row.n))continue;
      const city=Object.keys(S.pops).find(c=>CITY[c].reg===reg);
      if(city){e.lead=d;journalEvent('lead',city);}
    }
  }
}
