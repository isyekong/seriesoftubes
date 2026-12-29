// The live Chaos Monkey and the lab choose from the same failure candidates.
// The lab alone can fail every carrier on one landing, even on different
// cable systems, without creating incidents on the player's calendar.
const LAB_KINDS=['single','pair','metro','region','red','cores','power','ix','transit','video','landing'];
const LAB_FIX={single:'path',pair:'path',metro:'router',region:'region',red:'sites',cores:'sites',power:'gen',
  ix:'ix',transit:'transit',video:'room',landing:'sites'};
function labDomains(lines){
  const domains=new Map();
  for(const l of lines){
    const land=l.sub?[l.a,l.b]:[];
    const units=[...linkUnits(l),...land.map(c=>'port:'+c)];
    for(const u of new Set(units)){
      if(!u)continue;
      if(!domains.has(u))domains.set(u,[]);
      domains.get(u).push(l);
    }
  }
  const risk=([,ll])=>ll.reduce((n,l)=>n+(R.load[l.id]||0),0);
  return [...domains].sort((a,b)=>risk(b)-risk(a)||b[1].length-a[1].length);
}
function labScenario(k,target){
  const lines=mkAims('cut').sort((a,b)=>(R.load[b.id]||0)-(R.load[a.id]||0));
  const sites=mkAims('power').sort((a,b)=>(R.nodeLoad[b]||0)-(R.nodeLoad[a]||0));
  const main=sites.includes(target)?target:sites[0],domains=labDomains(lines);
  const shores=domains.filter(([u])=>String(u).startsWith('port:'));
  const shared=shores.filter(([,ll])=>ll.length>1);
  let cut=[],down=[],ix=[],upstream=[],landing=null;
  switch(k){
    case 'single':case 'pair':{
      const chosen=lines.find(l=>l.id===target)||lines[0];
      const set=(chosen?[chosen,...lines.filter(l=>l!==chosen)]:[]).slice(0,k==='single'?1:2);
      const units=new Set(set.flatMap(linkUnits).filter(Boolean));
      cut=lines.filter(l=>set.includes(l)||linkUnits(l).some(u=>units.has(u)));
      break;
    }
    case 'landing':{
      const item=shores.find(([u])=>u==='port:'+target)||shared[0]||shores[0];
      if(item){landing=item[0].slice(5);cut=item[1];}
      break;
    }
    case 'red':cut=lines.filter(l=>l.sub&&geoSea(l.a,l.b,l.cable)==='red');break;
    case 'metro':if(main)down=[main];break;
    case 'region':down=sites.filter(c=>CITY[c].reg===CITY[main].reg);break;
    case 'cores':down=sites.slice(0,2);break;
    case 'power':{
      const c=sites.includes(target)?target:sites.includes('sin')?'sin':main;
      if(c)down=[c];
      break;
    }
    case 'ix':ix=mkAims('ixloop').filter(x=>CITY[ixCity(x)].reg==='EU').sort((a,b)=>(R.useIx[b]||0)-(R.useIx[a]||0)).slice(0,1);break;
    case 'transit':{
      const ports=mkAims('transit'),totals=new Map();
      for(const t of ports)totals.set(t.net,(totals.get(t.net)||0)+(R.useT[t.id]||0));
      const top=[...totals].sort((a,b)=>b[1]-a[1])[0]?.[0];
      upstream=ports.filter(t=>t.net===top).map(t=>t.id);break;
    }
    case 'video':break;
    default:return null;
  }
  return {k,cut,down,ix,upstream,landing,shared:shared.map(([u,ll])=>[u.slice(5),ll.length]),
    exposure:k==='video'||!!(cut.length||down.length||ix.length||upstream.length)};
}
function hubStress(k,target){
  if(!opsOn())return null;
  const plan=labScenario(k,target);if(!plan)return null;
  const {cut,down,ix,upstream,landing,shared,exposure}=plan;
  const live=S,old=R,hot=UI.hotMap,gen=RW.gen;
  try{
    S=JSON.parse(JSON.stringify(live));
    const ids=new Set(cut.map(l=>l.id));
    for(const l of S.links)if(ids.has(l.id))l.cut=S.day+1;
    for(const c of down)S.pops[c].down=S.day+1;
    for(const t of S.transit)if(upstream.includes(t.id))t.down=S.day+1;
    if(ix.length){S.ev.ixdown||={};for(const x of ix)S.ev.ixdown[x]=S.day+1;}
    if(k==='video')S.hub.drillVideo=true;
    compute();
    const privateTraffic=r=>(r.hubFlows||[]).reduce((n,x)=>n+(x.ip?0:x.used),0);
    const base=old.served+privateTraffic(old),actual=R.served+privateTraffic(R);
    const extra=k==='video'?Math.max(0,R.demand-old.demand):0;
    const need=base+extra,retained=need?clamp(actual/need,0,1):1;
    const scores=Object.keys(live.pops).map(c=>[c,(old.citySrv[c]||0)-(R.citySrv[c]||0)])
      .filter(x=>x[1]>.01).sort((a,b)=>b[1]-a[1]);
    const lost=(old.revMo-old.costMo)-(R.revMo-R.costMo),budget=monLen(S.day);
    const utilization=S.links.filter(l=>!linkDown(l)&&capOf(l)>0).map(l=>({id:l.id,k:edgeKey(l),u:(R.load[l.id]||0)/capOf(l),
      before:(old.load[l.id]||0)/capOf(l)}));
    const rerouted=utilization.filter(l=>l.u>l.before+.001).sort((a,b)=>b.u-a.u);
    const affected=(old.hubFlows||[]).filter(f=>(R.l2[f.id]||0)+.001<(old.l2[f.id]||0)).map(f=>f.id);
    const rank=retained>=.999?0:retained>=.98?1:retained>=.9?2:retained>=.75?3:4;
    return {k,d:S.day,target,cut:cut.map(edgeKey),ids:[...ids],down,ix,upstream,landing,shared,exposure,
      grade:['S','A','B','C','D'][Math.min(4,rank+(shared.length&&k==='landing'?1:0))],retained,extra,
      missing:Math.max(0,need-actual),scores:scores.slice(0,4),lost,dayLoss:Math.max(0,lost/budget),
      weak:rerouted[0]||utilization.sort((a,b)=>b.u-a.u)[0],rerouted:rerouted.slice(0,6),affected,
      cost:old.costMo,fix:LAB_FIX[k]};
  }finally{S=live;R=old;UI.hotMap=hot;RW.gen=gen;}
}
