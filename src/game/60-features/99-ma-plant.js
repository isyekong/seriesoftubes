// An acquired plant is part of the ordinary graph. The seller's transition
// service in a customers-only deal remains on their graph: no player POP,
// tradable wave, reclaimable optics, or extra capacity on another contract.
function maPlantId(p,x,side){return p.id+'_'+side+'_'+x.c;}
function maPlantRoute(a,b){
  if(!hubPair(a,b)||!cityOn(a)||!cityOn(b)||isNoTransit(a)||isNoTransit(b)||noTalk(a,b))return null;
  if((cnCity(a)||cnCity(b))&&!cnOk())return null;
  if(hyper()&&(CITY[a].cc!==CITY[b].cc||!hsSite(a)||!hsSite(b)))return null;
  const q=waveRoute(a,b,1,{});
  if(!q||!(q.km>0)||q.sub&&!q.cab||!q.sub&&!landOk(CITY[a],CITY[b]))return null;
  return {km:q.km,sub:q.sub,cable:q.cab,via:q.via,l2Only:q.l2Only};
}
function maPlantSpan(p,x,route){
  const id=maPlantId(p,x,'span'),tier=LT.findIndex(t=>t.g===x.cap);
  if(tier<0||!route||route.sub!==!!x.sea)return null;
  const {km,sub,cable,l2Only}=route;
  const l={id,a:p.home,b:x.c,ma:p.id,kind:'wave',tier,km,sub,cable,l2Only,
    trench:sub?'cab:'+cable:id,day:S.day,ready:Math.max(0,x.build||0),cut:0,mo:0};
  // Purchased terrestrial trunks carry real equipment, subject to optical
  // reach. Small handoffs and subsea rights remain the seller's wavelengths.
  if(!sub&&!l2Only&&x.cap>=400&&x.cap<=800&&p.mode!=='clients'&&cnCity(p.home)===cnCity(x.c)){
    const regen=Math.max(0,Math.ceil(km/1500)-1);
    if(regen<=REGEN_MAX){
      const df={...l,own:true,kind:'df',pairs:1,sys:'lite',ch:Array(x.cap/400).fill('zr4'),regen};
      if(optRw())df.sysP=['lite'];
      if(optG('zr4',df)===400)return df;
    }
  }
  if(subWaveWhy(tier,km,sub))return null;
  return l;
}
function maInstall(p){
  if(!opsOn()||!p||!maId(p.id)||!['full','plant','clients'].includes(p.mode)||
    !Array.isArray(p.rows)||!p.rows.length||S.hub.ma?.deals.some(z=>z.id===p.id))return false;
  const held=p.mode!=='clients',seen=new Set(),spans=[],sites=new Map();
  for(const x of p.rows){
    if(!x||seen.has(x.c)||x.link||x.extra||x.cc!==CITY[x.c]?.cc||!(x.g>0)||!Number.isFinite(x.g))return false;
    const l=maPlantSpan(p,x,maPlantRoute(p.home,x.c));
    if(!l||S.links.some(y=>y.id===l.id))return false;
    seen.add(x.c);spans.push(l);
    for(const c of [l.a,l.b]){
      const model=l.tier>=3?2:l.tier>=2?1:0;
      const old=sites.get(c);
      const life=clamp(x.life||0,0,96);
      sites.set(c,{rgen:Math.max(old?.rgen||0,model),life:Math.min(old?.life??96,life)});
    }
  }
  // No changes before all rows pass. In particular never replace a player's
  // routers, customers or outages just because the acquired site overlaps.
  if(held)for(const [c,v] of sites)if(!S.pops[c]){
    S.pops[c]={ma:p.id,day:S.day,rday:S.day-30*(96-v.life),rgen:v.rgen,
      routers:1,bb:null,boost:0,down:0,gen:false};
  }
  for(const [i,l] of spans.entries()){
    const x=p.rows[i];
    x.link=held?l.id:null;x.extra=held?null:l;x.refreshed=false;
    l.cut=cutLeft(l);
    if(held)S.links.push(l);
  }
  return true;
}
function maPlantClean(p,x,z,s){
  x.link=null;x.extra=null;x.refreshed=z.refreshed===true;
  const id=maPlantId(p,x,'span');
  if(p.mode==='clients'){
    const l=z.extra,tier=LT.findIndex(t=>t.g===x.cap);
    if(!l||tier<0||l.id!==id||l.a!==p.home||l.b!==x.c)return;
    const cable=typeof l.cable==='string'&&own(CAB,l.cable)&&cablePair(l.cable,p.home,x.c)?l.cable:null;
    if(!!x.sea!==!!cable||!x.sea&&!landOk(CITY[p.home],CITY[x.c]))return;
    x.extra={id,a:p.home,b:x.c,ma:p.id,kind:'wave',tier,km:cable?cablePair(cable,p.home,x.c).km:landKm(p.home,x.c),
      sub:!!cable,cable,l2Only:l.l2Only===true,trench:cable?'cab:'+cable:id,day:p.start,
      ready:x.build||0,cut:int(l.cut,0,s.day+365,0),mo:0};
    return;
  }
  if(z.link!==id||z.removed===true)return;
  const links=s.links.filter(l=>l.id===id),l=links[0];
  if(links.length!==1||l.ma!==p.id||!samePair(l,p.home,x.c)||!['wave','df'].includes(l.kind))return;
  x.link=l.id;
  if(x.build>s.day)l.ready=Math.max(x.build,num(l.ready));
}
function maReconcile(s,n){
  const held=new Set();
  for(const p of n.deals)for(const x of p.rows)if(x.link&&!x.removed)held.add(x.link);
  for(const l of s.links)if(l.ma&&!held.has(l.id)){
    // Invalid ownership metadata cannot turn an unrelated wave into an
    // acquisition, or a surviving orphan into a rent-free leased asset.
    if(l.kind==='wave'&&!l.mo)l.mo=waveMo(l.km,!!l.sub,l.tier);
    delete l.ma;
  }
}
function maPlantDay(p){
  for(const x of p.rows){
    if(x.merged&&!x.refreshed){
      for(const c of [x.c,p.home]){
        const site=S.pops[c];
        if(site?.ma===p.id){site.rday=S.day;delete site.ma;}
      }
      x.refreshed=true;
    }
    if(x.build&&x.build<=S.day)x.build=0;
    if(x.link&&!S.links.some(l=>l.id===x.link&&l.ma===p.id))x.link=null;
  }
}
function maPlantLocked(x){
  if(!x.link)return false;
  const l=S.links.find(l=>l.id===x.link);
  if(!l||fxLocked(l)||l.cs||l.fwv||l.spans||lpsOn(l).length)return true;
  if(S.biz.some(b=>b.link===l.id))return true;
  const market=S.hub.market.book;
  return market.some(b=>omLive(b)&&(b.guard?.main===l.id||b.guard?.hops?.includes(l.id)))||
    S.hub.cnPath.leases.some(b=>b.hops.includes(l.id))||
    omClients().some(b=>b.paths?.some(path=>path.includes(l.id)));
}
function maRemove(p,x,transfer){
  if(!opsOn()||x.removed||!p.rows.includes(x))return false;
  if(p.mode==='clients'){if(transfer)return false;x.extra=null;return true;}
  if(!x.link||x.link!==maPlantId(p,x,'span')||maPlantLocked(x))return false;
  const l=S.links.find(l=>l.id===x.link);
  if(!l||l.ma!==p.id||!samePair(l,p.home,x.c))return false;
  // Equipment passes to the buyer with its shelf. Closure releases the
  // modules once. The financial settlement belongs exclusively to maLedger.
  if(!transfer)chBack([l]);
  S.links=S.links.filter(y=>y!==l);
  S.offers=S.offers.filter(o=>o.link!==l.id);
  trHand([l]);prunePairMet();
  if(UI.sel?.id===l.id)UI.sel=null;
  x.link=null;
  return true;
}
function maManage(id){
  if(!opsOn())return false;
  for(const p of S.hub.ma?.deals||[])for(const x of p.rows)if(x.link&&x.link===id&&!x.removed){
    maOpen(p.id,x.c);return true;
  }
  return false;
}

// Each migration has its own checked walk. A failed transfer may not appear
// successful by routing the new test back onto the old line of that batch.
function maPath(p,x){
  const a=p.home,b=x.c,ai=CIDX[a],bi=CIDX[b],local=cnCity(a)&&cnCity(b);
  const adj=new Array(CITIES.length);
  for(const l of S.links){
    if(l.id===x.link||l.ma===p.id||l.noL2||l.fwv||linkDown(l)||!popUp(l.a)||!popUp(l.b)||!(capOf(l)>0))continue;
    if(local&&(!cnCity(l.a)||!cnCity(l.b)))continue;
    if(p.k==='compute'&&(CITY[l.a].cc!==x.cc||CITY[l.b].cc!==x.cc))continue;
    if(p.k==='glass'&&l.kind!=='df'&&!l.sub)continue;
    const e={ai:CIDX[l.a],bi:CIDX[l.b],l,ms:linkLat(l)+.05};
    (adj[e.ai]||=[]).push([e.bi,e]);(adj[e.bi]||=[]).push([e.ai,e]);
  }
  const enough=(v,e)=>capOf(e.l)<x.g;
  let tree=dijkstra(adj,ai,e=>e.ms,enough,bi);
  if(!Number.isFinite(tree.D[bi]))tree=dijkstra(adj,ai,e=>e.ms,null,bi);
  if(!Number.isFinite(tree.D[bi]))return null;
  const q=walkI(tree.P,ai,bi);
  return {pin:q.ni.reverse().map(i=>CITIES[i].id),strands:q.path.reverse().map(e=>e.l.id)};
}
const maOnLegacy=(p,x)=>!p.done&&!x.removed&&(x.at===null||!x.accept);
function maCloudSlots(c){
  let n=0;
  for(const p of S.hub?.ma?.deals||[])if(p.k==='compute'&&p.home===c)
    for(const x of p.rows)if(maCustomer(p,x)&&x.at!==null)n++;
  return n;
}
function maFlows(){
  const list=[];
  for(const p of S.hub.ma?.deals||[])for(const x of p.rows){
    if(!maCustomer(p,x)||!hubCanRun(p.home,x.c,p.k==='glass'?'fast':p.k))continue;
    const job={a:p.home,b:x.c,bw:x.g,name:x.name,kind:HUB_UNITS[p.k][2],fast:p.k==='fast'};
    if(maOnLegacy(p,x)&&x.link&&x.build<=S.day){
      const l=S.links.find(l=>l.id===x.link&&l.ma===p.id);
      if(l&&!l.noL2&&!linkDown(l)&&capOf(l)>0)
        list.push({...job,id:maPlantId(p,x,'old'),pin:[p.home,x.c],strands:[l.id]});
    }
    if(x.at===null)continue;
    if(p.k==='compute'&&(!S.hs?.cc[x.cc]||CITY[p.home].cc!==x.cc||CITY[x.c].cc!==x.cc||!hsLive(p.home)||!hsDoor(x.c)))continue;
    const path=maPath(p,x);
    if(path)list.push({...job,id:maPlantId(p,x,'new'),...path});
  }
  return list;
}
function maService(p,x,r){
  const result={old:0,new:0};
  if(!maCustomer(p,x))return result;
  const latency=ms=>p.k!=='fast'||latOk(ms,latMaxOf(p.home,x.c))?1:.4;
  if(maOnLegacy(p,x)&&x.build<=S.day){
    if(p.mode==='clients'){
      const l=x.extra;
      if(l&&!linkDown(l)&&cutLeft(l)<=S.day&&(!(cnCity(l.a)||cnCity(l.b))||cnOk())){
        const peak=x.g*opsTideScale(l.a,HUB_UNITS[p.k][2]);
        result.old=Math.min(1,x.cap*spanFactor(l)/peak)*latency(linkLat(l)+.05);
      }
    }else if(x.link){
      const id=maPlantId(p,x,'old');
      result.old=opsDelivered(r,id)*latency(r.l2lat[id]??Infinity);
    }
  }
  if(x.at!==null){
    const id=maPlantId(p,x,'new');
    result.new=opsDelivered(r,id)*latency(r.l2lat[id]??Infinity);
    if(p.k==='compute'&&result.new)result.new*=Math.min(1,hsSlots(p.home)/hsSlotsUsed(p.home));
  }
  return result;
}
function maColor(p,x,r){
  const l=x.link&&S.links.find(l=>l.id===x.link),client=maCustomer(p,x);
  if(x.build>S.day)return 'orange';
  if(client){
    const q=maService(p,x,r);
    if(x.at!==null?q.new<.98:q.old<.98)return 'red';
  }
  if(l&&(linkDown(l)||!popUp(l.a)||!popUp(l.b)||!capOf(l)||(r.load[l.id]||0)>capOf(l)*.98))return 'red';
  if(!x.removed&&(x.risk||x.duplicate)&&!x.merged&&!x.accept)return 'red';
  if(x.accept||!client&&x.merged)return 'blue';
  return 'orange';
}
