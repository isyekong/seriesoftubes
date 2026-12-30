// Stable ids survive replacement of a bankrupt ISP in the same roster slot.
// Regional benchmarks are drawn from providers actually operating near home.
const opsRivalKey=k=>typeof k==='string'&&(k.startsWith('isp:')&&own(RV_ROSTER,k.slice(4))||
  k.startsWith('net:')&&isNet(k.slice(4))&&!NET[k.slice(4)].fed||/^cloud:[0-4]$/.test(k));
function opsBenchmark(s){
  const home=s.home,reg=CITY[home]?.reg;
  const score=n=>(n.pops.includes(home)?2:n.pops.some(c=>CITY[c]?.reg===reg)?1:0)+hstr(s.asn+'|baseline|'+n.id)%1000/1000;
  return NETS.filter(n=>!n.fed&&n.price&&n.pops.length&&!(s.merged?.[n.id])&&
    (cnCity(home)||!n.cn)).map(n=>({id:n.id,score:score(n)})).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.id);
}
function opsCompetitorClean(s,m){
  const ids=[...new Set(omArray(m.regional,3).filter(k=>typeof k==='string'&&isNet(k)&&!NET[k].fed&&NET[k].price))];
  const regional=ids.length===3?ids:opsBenchmark(s),funds={};
  const keep=new Set(regional.map(k=>'net:'+k).concat(HS_RIVALS.map((x,i)=>'cloud:'+i)));
  for(const id of keep){
    const f=m.funds?.[id];
    funds[id]={cash:omNum(f?.cash,1e10,id.startsWith('cloud:')?18e6:3e6),
      refit:int(f?.refit,0,s.day+180,0),last:int(f?.last,0,s.day,0)};
  }
  return {regional,funds};
}
function opsRivalName(id){
  if(!opsRivalKey(id))return tr('ops.policy.other');
  if(id.startsWith('isp:'))return RV_ROSTER[id.slice(4)].n;
  return id.startsWith('net:')?netName(id.slice(4)):hsRvN(+id.slice(6));
}
// Read-only. The market never advances a competitor during a preview.
function opsCompetitors(a=S.home,b=a){
  const entries=opsCompetitorRoster(a,b);
  worldTrendRivals(entries,a,b);
  if(S.hub?.ocean?.projects?.length){
    const campaign=oceanResponse(rvEk(a,b)),entry=campaign&&entries.find(x=>x.id===campaign.counter);
    if(entry&&!entry.down){entry.cut=Math.max(entry.cut||0,.12);entry.fit+=.15;}
  }
  return entries;
}
function opsCompetitorRoster(a=S.home,b=a){
  const m=S.hub.market,reg=CITY[a].reg,other=CITY[b].reg;
  const edge=rvEk(a,b),order=[];
  for(const id of [...Object.values(OM_PARTNER),...Object.values(OM_PARTNER_CN),...m.regional]){
    const z=S.tx?.m?.[id]?.service?.detour;
    if(z?.k===edge&&z.ready<=S.day&&z.until>S.day)order.push(z.id);
  }
  const bypass=id=>order.includes(id)?.3:0;
  if(hyper()&&S.hs?.rv)return HS_RIVALS.map((r,i)=>{
    const id='cloud:'+i,war=hsRvWar(reg)||hsRvWar(other),down=hsRvDown(i)&&[reg,other].includes(S.hs.rv.dn.reg);
    const jobs=Object.values(S.hs.rv.jo||{}).filter(j=>j.w===i).length;
    return {id,i,name:r.n,balance:m.funds[id],down:down||m.funds[id].refit>S.day,fit:bypass(id)+(hsRvAt(i,reg)+hsRvAt(i,other))*.5+Math.min(.12,jobs*.03),
      cut:war?.w===i?war.f:0};
  });
  if(rvOn())return S.rv.r.map((x,i)=>{
    const id='isp:'+x.k,P=rvWar(reg)||rvWar(other),D=rvD(i),down=!!x.out||rvDown(i,reg)||rvDown(i,other);
    const lit=x.l.some(l=>l.d<=S.day&&samePair(l,a,b));
    return {id,i,name:D.n,balance:x,down,fit:bypass(id)+D.str*.6+(rvHere(i,a)+rvHere(i,b))+(lit?.2:0)+x.mood/500,
      cut:P?.w===i?P.f:0};
  });
  return m.regional.map((k,i)=>{
    const id='net:'+k,n=NET[k],balance=m.funds[id];
    return {id,i,name:netName(k),balance,down:merged(k)||balance.refit>S.day,cut:0,
      fit:bypass(id)+.52+.13*n.pops.includes(a)+.13*n.pops.includes(b)+.1*clamp(n.share*10,0,1)};
  });
}
// ISPs with no failure mechanism in the original roster still have a finite
// campaign budget. Only initialize a new entrant once. Never recapitalize a loss.
function opsCompetitorDay(m,d){
  if(m.divest?.until<=d)delete m.divest;
  if(rvOn())for(const x of S.rv.r)if(!x.out&&!RV_ROSTER[x.k].bust&&!m.funded.includes(x.k)){
    m.funded.push(x.k);x.cash+=2e6+x.cities.length*250000;
  }
  if(!rvOn()&&!hyper())for(const id of m.regional){
    const f=m.funds['net:'+id];
    if(f.refit&&d>=f.refit)f.refit=0;
    if(!m.divest&&!f.refit&&(d-f.last>=730||f.cash<1000)){
      f.refit=d+60;f.last=d;m.divest={id,from:d,until:f.refit};
    }
  }
  omWarDay(m,d);
  omRivalReceipts(m,d);
}
