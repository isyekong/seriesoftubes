// Per-network drafts are UI only, never part of the simulation or multiplayer snapshot.
const HUB_DRAFT=new WeakMap();
function hubDraft(){
  if(!HUB_DRAFT.has(S))HUB_DRAFT.set(S,{unit:hubMainUnit(),pair:'',g:10,layer:'traffic',period:-1,path:[],rescue:false,bw:10,region:'all'});
  return HUB_DRAFT.get(S);
}
function hubTerms(){
  const d=hubDraft(),eligible=[...omRoutes().values()].filter(v=>v.base>0&&hubCanRun(v.a,v.b,d.unit));
  if(d.unit==='glass')for(const v of eligible)v.spare=Math.min(v.spare,hubGlass(v.a,v.b,true));
  eligible.sort((a,b)=>b.spare-a.spare);
  const v=eligible.find(v=>v.k===d.pair)||eligible[0];
  if(!v)return {eligible};
  const {a,b}=v,g=d.g,k=d.unit;
  const {setup,cost,price}=hubUnitQuote(k,a,b,g);
  const existing=hubG().units.find(x=>x.k===k);
  const ok=hubReady()&&g<=v.spare&&S.cash>=setup&&!existing&&!chFrozen();
  return {eligible,v,a,b,g,k,setup,cost,price,existing,ok};
}
function hubJointDraft(){
  const d=hubDraft(),offers=omRoutes(),hold=1-S.hub.market.reserve/100;
  // Leased player waves cannot be re-listed on the spot market. They can,
  // however, carry an end customer's managed circuit alongside owned legs.
  for(const l of S.links){
    if(!l.fwv||!fedWaveDeal(l)?.on||linkDown(l)||!hubCanRun(l.a,l.b,'fast'))continue;
    const key=edgeKey(l),room=c=>Math.max(0,(R.nodeCap[c]||0)*hold-(R.nodeLoad[c]||0));
    const v=offers.get(key)||{k:key,a:l.a,b:l.b,cap:0,load:0,held:0,node:Math.min(room(l.a),room(l.b))};
    v.cap+=capOf(l);v.load+=R.load[l.id]||0;v.partner=true;offers.set(key,v);
  }
  const left=v=>Math.min(v.cap*hold-v.load-v.held,v.node);
  const L=[...offers.values()].filter(v=>v.cap>0&&hubCanRun(v.a,v.b,'fast')).sort((a,b)=>Number(!!b.partner)-Number(!!a.partner)||left(b)-left(a));
  const graph=new Map();
  for(const v of L)for(const c of [v.a,v.b]){
    if(!graph.has(c))graph.set(c,[]);
    graph.get(c).push(v.a===c?v.b:v.a);
  }
  const nodes=[...graph.keys()].filter(c=>graph.get(c).length>=2);
  const available=c=>Math.min(((R.nodeCap[c]||0)*hold-(R.nodeLoad[c]||0))/2,...graph.get(c).slice(0,2).map(b=>left(offers.get(hopKey(c,b)))));
  nodes.sort((a,b)=>available(b)-available(a));
  if(!nodes.length)return null;
  const mid=nodes.includes(d.path[1])?d.path[1]:nodes[0],outer=graph.get(mid);
  const a=outer.includes(d.path[0])?d.path[0]:outer[0],b=outer.includes(d.path[2])&&d.path[2]!==a?d.path[2]:outer.find(c=>c!==a);
  const p=[a,mid,b],g=d.bw,terms=hubBidTerms(p,g);
  const paths=[a,b].map(c=>L.find(v=>samePair(v,mid,c)));
  const limit=Math.min(...paths.map(v=>Math.min(v.cap*(1-S.hub.market.reserve/100)-v.load-v.held,v.node)),
    (R.nodeCap[mid]*(1-S.hub.market.reserve/100)-(R.nodeLoad[mid]||0))/2);
  return {nodes,outer,p,g,paths,...terms,limit,rescue:d.rescue};
}
function hubGroupAct(a,d){
  const g=hubG(),u=hubDraft(),day=S.day;
  if(a==='unitKind'&&own(HUB_UNITS,d.v)){u.unit=d.v;u.pair='';return;}
  if(a==='unitPair'&&omRouteOk(d.v)){u.pair=d.v;return;}
  if(a==='unitG'&&hubSizes.includes(+d.v)){u.g=+d.v;return;}
  if(a==='bidG'&&hubSizes.includes(+d.v)){u.bw=+d.v;return;}
  if(a==='bidBackup'){u.rescue=!u.rescue;return;}
  if(a==='bidCity'&&isCity(d.v)&&[0,1,2].includes(d.i)){
    const q=hubJointDraft();if(!q)return;
    u.path=q.p;u.path[d.i]=d.v;return;
  }
  if(a==='atlas'&&own(hubLayers(),d.v)){u.layer=d.v;u.period=-1;return;}
  if(a==='period'&&Number.isInteger(+d.v)&&+d.v>=-1&&+d.v<g.history.length){u.period=+d.v;return;}
  if(a==='region'){u.region=d.v;return;}
  if(a==='stress'&&['single','pair','metro','region'].includes(d.k)){u.trial=hubStress(d.k);return;}
  if(a==='cablePlan'&&cabOpen()&&!chFrozen()){closeModal();ACT.sysPlan({});return 'map';}
  if(a==='lobby'){ACT.fuOpen({});return 'map';}
  if(a==='league'){ACT.worldLeague({});return 'map';}
  if(chFrozen())return;
  if(a.startsWith('cable'))return hubCableAct(a,d);
  if(a==='openUnit'){
    const q=hubTerms();
    if(!q.ok||q.v.k!==d.pair||d.k!==q.k||q.g!==d.g||!spend(q.setup))return;
    g.units.push({k:q.k,a:q.a,b:q.b,g:q.g,since:day,cash:-q.setup,run:0});hubEvent('unit',q.a);return true;
  }
  if(a==='closeUnit'&&g.units.some(x=>x.k===d.k&&day-x.since>=90)){
    g.units=g.units.filter(x=>x.k!==d.k);return true;
  }
  if(a==='acquire'&&!g.job&&hubReady()){
    const q=hubJobQuote(),full=d.full===true;
    if(!q||d.home!==q.home||d.price!==hubJobPrice(q,full)||!spend(d.price))return;
    g.job={k:q.k,home:q.home,rows:q.rows,start:day,next:day,full,cash:-d.price};
    hubEvent('migrate',q.home);return true;
  }
  if((a==='cutover'||a==='release')&&g.job){
    const j=g.job,x=j.rows.find(y=>y.c===d.c);if(!x||day-j.start>=90)return;
    if(a==='release'&&x.keep){x.keep=false;return true;}
    if(a==='cutover'&&x.at===null&&day>=j.next&&hubCanRun(j.home,x.c,j.k)){
      x.at=day;x.keep=j.full&&d.keep===true&&day-j.start<45;j.next=day+7;return true;
    }
  }
  if(a==='joint'&&!g.bid&&hubReady()){
    const q=hubJointDraft();if(!q||!(q.limit>=q.g)||q.p.join('|')!==d.p||d.g!==q.g)return;
    g.bid={p:q.p,g:q.g,start:day,rescue:q.rescue,score:0,days:0,partners:0};hubEvent('award',q.p[1]);return true;
  }
  if(a==='research'&&own(HUB_TECH,d.k)&&!g.tech[d.k]&&hubReady()){
    const [cost,days]=HUB_TECH[d.k];if(!spend(cost))return;
    g.tech[d.k]=day+days;return true;
  }
  if(a==='maintain'){
    const sites=Object.keys(S.pops).map(hubPlant).filter(x=>d.c===x.c?x.stage>0:!d.c&&x.stage>=2);
    const total=sites.reduce((s,x)=>s+x.price,0);if(!total||total!==d.total||!spend(total))return;
    for(const x of sites)g.renew[x.c]=day;return true;
  }
  if(a==='maintAuto'){g.auto=!g.auto;return true;}
  if(a==='maintBudget'&&[1e5,5e5,2e6].includes(+d.v)){g.limit=+d.v;return true;}
}
// Stress a copy. No clock advance, random incidents, money settlement or save writes.
// Restore derived UI and routing generations even if a test has no surviving path.
function hubStress(k){
  const live=S,old=R,hot=UI.hotMap,gen=RW.gen,links=S.links.filter(l=>!linkDown(l)).sort((a,b)=>(R.load[b.id]||0)-(R.load[a.id]||0));
  if(!links.length)return null;
  const city=Object.keys(S.pops).sort((a,b)=>(R.nodeLoad[b]||0)-(R.nodeLoad[a]||0))[0];
  const down=k==='region'?Object.keys(S.pops).filter(c=>CITY[c].reg===CITY[city].reg):k==='metro'?[city]:[];
  const cut=down.length?[]:links.slice(0,k==='pair'?2:1);
  try{
    S=JSON.parse(JSON.stringify(live));
    for(const l of S.links)if(cut.some(x=>x.id===l.id))l.cut=S.day+1;
    for(const c of down)S.pops[c].down=S.day+1;
    compute();
    const delivered=r=>(r.hubFlows||[]).reduce((v,x)=>v+x.used,0);
    const total=old.served+delivered(old),actual=R.served+delivered(R);
    const scores=Object.keys(live.pops).map(c=>[c,(old.citySrv[c]||0)-(R.citySrv[c]||0)]).filter(x=>x[1]>.01).sort((a,b)=>b[1]-a[1]);
    return {k,d:S.day,down,cut:cut.map(l=>edgeKey(l)),retained:total?Math.min(1,actual/total):1,missing:Math.max(0,total-actual),scores:scores.slice(0,4),
      lost:(old.revMo-old.costMo)-(R.revMo-R.costMo)};
  }finally{S=live;R=old;UI.hotMap=hot;RW.gen=gen;}
}
