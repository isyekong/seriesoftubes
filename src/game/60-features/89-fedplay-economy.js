/* Federation exchange. Only an authenticated receipt changes money. It is a
   cumulative wallet, not a payment to apply on every delivery or game tick.
   A save owns its cursor, even after a move or a rollback of the whole save.
   Only the compact rights and obligations travel with S to the route worker. */
const FX_VIEWS=new WeakMap();
const fxSlotOk=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e11&&n%FED_SLOT===0;
const fxAmount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
const fxLabel=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,96}$/.test(s);
const fxItems=(x,n=512)=>Array.isArray(x)&&x.length<=n&&x.every(a=>a&&typeof a==='object'&&!Array.isArray(a));
const fxPreference=x=>x==='high'||x==='low'?x:'normal';
const fxCapacity=(x,max=x.g)=>Math.floor(Math.max(0,Math.min(max,Number.isFinite(x.delivered)?x.delivered:max)));
function fxFor(s=S){
  const f=s?.fed,v=f?.fx;
  return v&&f.on&&!f.ranked&&v.key===f.key?.pub&&(!v.url||f.servers.includes(v.url))?v:null;
}
function fxView(){
  const c=fxSession(),v=c&&FX_VIEWS.get(S.fed);
  return v&&v.server===c.srv&&v.key===fxMine()&&fxFor()?v:null;
}
function fxHeader(x,key){
  return x?.v===1&&x.key===key&&!FdK(key)&&fxLabel(x.server)&&fxSlotOk(x.slot)&&
    Number.isSafeInteger(x.rev)&&x.rev>=0&&Number.isSafeInteger(x.wallet)&&Math.abs(x.wallet)<=1e15;
}
function fxRights(x){
  const r={v:1,key:x.key,server:x.server,rev:x.rev,slot:x.slot,wallet:x.wallet,
    held:{},buy:[],ix:[],sites:{},bonus:{},plants:{}};
  const add=(m,k,g)=>{m[k]=(m[k]||0)+g;};
  const me=x.key,slot=x.slot,live=y=>y.from>0&&y.from<=slot&&y.until>slot;
  const grant=(y,g,held=y.g)=>{
    if(held>0)r.buy.push({id:y.id,k:y.k,g,held,ms:Number.isFinite(y.ms)?clamp(y.ms,0,5000):0,
      domains:Array.isArray(y.domains)?y.domains.filter(fxLabel).slice(0,8):[]});
  };
  for(const z of x.orders)if(z.seller===me&&z.until>slot)add(r.held,z.k,z.g);
  for(const z of x.leases)if(live(z)){
    if(z.seller===me)add(r.held,z.k,z.g);
    if(z.buyer===me)grant(z,fxCapacity(z));
  }
  for(const j of x.jobs)if(live(j))for(const leg of j.legs)
    if(leg.seller===me||leg.backup===me)add(r.held,leg.k,j.g);
  for(const a of x.assets)if(live(a))for(const p of a.parts){
    if(p.exit||p.key===a.by)continue;
    if(a.by===me){
      add(a.kind==='site'?r.sites:r.held,a.kind==='site'?a.c:a.k,p.g);
      if(a.kind!=='site'&&fxLabel(a.plant)){
        const plant=(r.plants['$'+a.plant]??={k:a.k,g:0});plant.g+=p.g;
      }
    }
    if(p.key===me){
      if(a.kind==='site')add(r.bonus,a.c,fxCapacity(p));
      else grant(a,fxCapacity(p),p.g);
    }
  }
  for(const a of x.alliances){
    const m=a.members.find(t=>t.key===me);
    if(!m?.g||!a.c)continue;
    r.ix.push({id:a.id,c:a.c,g:fxCapacity(m),held:m.g,pref:fxPreference(m.pref),peers:a.members.filter(t=>t.key!==me&&t.g>0)
      .map(t=>({key:t.key,g:fxCapacity(t)}))});
  }
  return r;
}
function fxSaveClean(v,f){
  if(f.ranked||!fxHeader(v,f.key?.pub)||!fxItems(v.buy)||!fxItems(v.ix,8))return null;
  const copy=(o,ok)=>Object.fromEntries(Object.entries(txObj(o)).filter(([k,n])=>ok(k)&&fxAmount(n)).slice(0,512));
  const r={v:1,url:typeof v.url==='string'&&!FdUrl(v.url)?v.url:'',key:v.key,server:v.server,rev:v.rev,slot:v.slot,wallet:v.wallet,
    held:copy(v.held,omRouteOk),sites:copy(v.sites,isCity),bonus:copy(v.bonus,isCity),buy:[],ix:[],plants:{}};
  for(const [id,p] of Object.entries(txObj(v.plants)).slice(0,512))
    if(id[0]==='$'&&fxLabel(id.slice(1))&&omRouteOk(p?.k)&&fxAmount(p.g))r.plants[id]={k:p.k,g:p.g};
  for(const b of v.buy)if(fxLabel(b.id)&&omRouteOk(b.k)&&fxAmount(b.g))
    r.buy.push({id:b.id,k:b.k,g:b.g,held:int(b.held,b.g,1e9,b.g),ms:clamp(num(b.ms),0,5000),domains:Array.isArray(b.domains)?b.domains.filter(fxLabel).slice(0,8):[]});
  for(const a of v.ix)if(fxLabel(a.id)&&isCity(a.c)&&fxAmount(a.g)&&fxItems(a.peers,8))
    r.ix.push({id:a.id,c:a.c,g:a.g,held:int(a.held,a.g,1e9,a.g),pref:fxPreference(a.pref),peers:a.peers.filter(t=>!FdK(t.key)&&fxAmount(t.g)).map(t=>({key:t.key,g:t.g}))});
  return r;
}
function fxChecked(v){
  const item=x=>fxLabel(x.id)&&fxSlotOk(x.until)&&fxAmount(x.g);
  const party=x=>!FdK(x.key)&&fxAmount(x.g);
  const leg=x=>!FdK(x.seller)&&omRouteOk(x.k);
  return fxItems(v.leases)&&v.leases.every(x=>item(x)&&leg(x)&&fxSlotOk(x.from)&&!FdK(x.buyer)&&
      x.buyer!==x.seller&&Number.isFinite(x.delivered)&&x.delivered>=0&&x.delivered<=x.g)&&
    fxItems(v.orders)&&v.orders.every(x=>item(x)&&leg(x))&&
    fxItems(v.alliances)&&v.alliances.every(a=>fxLabel(a.id)&&(!a.c||isCity(a.c))&&fxItems(a.members,8)&&a.members.every(party))&&
    fxItems(v.jobs)&&v.jobs.every(x=>item(x)&&fxSlotOk(x.from)&&fxItems(x.legs,4)&&x.legs.every(l=>leg(l)&&(!l.backup||!FdK(l.backup))))&&
    fxItems(v.assets)&&v.assets.every(x=>item(x)&&fxSlotOk(x.from)&&!FdK(x.by)&&fxItems(x.parts,8)&&x.parts.every(party)&&
      (x.kind==='site'?isCity(x.c):['estate','cable'].includes(x.kind)&&omRouteOk(x.k)))&&
    fxItems(v.records)&&v.records.every(x=>fxSlotOk(x.slot)&&Number.isSafeInteger(x.delta))&&
    fxItems(v.players,2048)&&v.players.every(p=>!FdK(p.key)&&typeof p.name==='string')&&fxItems(v.challenges);
}
function fxReceive(v){
  const c=fxSession(),f=S?.fed;
  if(!c||!f?.on||f.ranked||!fedEligible()||!fxHeader(v,f.key?.pub)||v.server!==c.srv||v.key!==fxMine()||!fxChecked(v))return false;
  const prev=f.fx;
  if(prev&&(prev.key!==v.key||prev.server!==v.server||v.rev<prev.rev||v.slot<prev.slot||
    v.rev===prev.rev&&v.slot===prev.slot&&v.wallet!==prev.wallet))return false;
  const next=fxRights(v);next.url=c.url||'';
  const delta=v.wallet-(prev?.wallet||0);
  // The heartbeat can change delivered capacity without changing a wallet.
  const changed=JSON.stringify({...prev,slot:0,rev:0})!==JSON.stringify({...next,slot:0,rev:0});
  FX_VIEWS.set(f,v);
  if(!changed&&R?.fx&&prev&&R.fx.rev===prev.rev)R.fx.rev=next.rev;
  f.fx=next;
  if(changed){
    S.cash+=delta;
    afterOff();
  }
  return true;
}
function fxHeld(k){return fxFor()?.held[k]||0;}
function fxAllowed(c){
  return isCity(c)&&cityOn(c)&&!isNoTransit(c)&&popUp(c)&&(!cnCity(c)||cnOk())&&(!hyper()||hsSite(c));
}
function fxPair(a,b){
  return fxAllowed(a)&&fxAllowed(b)&&!noTalk(a,b)&&(!hyper()||CITY[a].cc===CITY[b].cc);
}
// A seller can hand off only its own lit fibre after classic sales, all IRUs,
// actual line failures, degradation and the other local reservations.
function fxOwn(l){
  if(l.kind!=='df'||!l.own||l.seat||l.fwv||l.noL2||l.a===l.b)return false;
  if(!l.ma)return true;
  const p=opsOn()&&maGet(l.ma);
  return !!p&&p.mode!=='clients'&&p.rows.some(x=>x.link===l.id&&!x.removed);
}
function fxPlantId(l){
  const signature=edgeKey(l)+'|'+l.id+'|'+(l.day||0);
  return 'p'+hstr(signature).toString(36)+'_'+hstr('owned|'+signature).toString(36);
}
function fxLocked(l){
  return !!(l&&S.fed?.fx?.plants?.['$'+fxPlantId(l)]?.g);
}
function fxUsable(l){
  if(!fxPair(l.a,l.b)||l.cut>S.day||borderShut(l))return 0;
  return Math.max(0,(Math.min(dfLit(l),cmTpG(l))-mwG(l))*spanFactor(l));
}
const fxCoreRate=c=>techPortG(c,S.pops[c].rgen||0);
function fxDomains(l){
  const d=new Set();
  for(const u of linkUnits(l))d.add('f'+hstr(String(u)).toString(36));
  if(l.sub){d.add('ls'+l.a);d.add('ls'+l.b);}
  return d;
}
// R.fx is plain data. It also comes back with an off-thread route so UI, port
// checks and the next heartbeat see the same allocations as the route worker.
let FX_BUILD=null;
function fxActive(){
  const v=fxFor();if(!v)return null;
  const x=FX_BUILD||R?.fx;
  return x&&x.key===v.key&&x.rev===v.rev&&x.server===v.server?x:null;
}
const fxLineHold=l=>fxActive()?.byId['$'+l.id]||0;
const fxCoreHold=c=>fxActive()?.nodes[c]||0;
const fxPorts=(c,g)=>{
  const x=fxActive(),p=S.pops[c];if(!x||!p)return 0;
  const rate=techPortG(c,g===undefined?(p.rgen||0):g);
  // All virtual circuits at this site multiplex through one shared handoff.
  return Math.ceil((x.ports[c]||0)/rate);
};
function fxFabric(v){
  const x={key:v.key,server:v.server,rev:v.rev,byId:{},nodes:{},ports:{},sale:{},links:[],ix:[]};
  FX_BUILD=x;
  const cs=Object.keys(S.pops).filter(fxAllowed),free=portsAt(cs),room={};
  for(const c of cs)room[c]=Math.max(0,Math.floor(portsMax(c)-free.get(c)-pniResv(c)));
  function reserve(c,g){
    x.ports[c]=(x.ports[c]||0)+g;
  }
  const available=c=>room[c]>0?Math.max(0,room[c]*fxCoreRate(c)-(x.ports[c]||0)):0;
  for(const [c,n] of Object.entries(v.sites)){
    const g=Math.min(n,available(c),nodeCap(c));
    if(g>0){reserve(c,g);x.nodes[c]=g;}
  }
  for(const a of v.ix){
    const c=a.c,n=Math.min(a.held,available(c));if(!(n>0))continue;
    reserve(c,n);if(a.g)x.ix.push({...a,g:Math.min(a.g,n)});
  }
  for(const z of v.buy){
    const [a,b]=z.k.split('|');
    if(!fxPair(a,b))continue;
    const n=Math.min(z.held,available(a),available(b));if(!(n>0))continue;
    reserve(a,n);reserve(b,n);
    const g=Math.min(z.g,n);if(!(g>0))continue;
    // These transient links belong to no player inventory: never sellable,
    // salvageable or eligible for a free upgrade. Border handoffs are L2 only.
    const border=cnCity(a)!==cnCity(b),tier=LT.findIndex(t=>t.g>=g);
    x.links.push({id:'fxw'+z.id,a,b,kind:'wave',tier:tier>=0?tier:LT.length-1,
      km:linkKm(a,b),sub:isSub(a,b),trench:'fx:'+z.k,border,l2Only:border,mo:0,ready:0,cut:0,
      fx:{g,ms:z.ms,domains:z.domains}});
  }
  // A joint asset is bound to a particular strand. Its outage never
  // consumes an unrelated parallel line, even one with identical endpoints.
  function carve(l,k,want){
    const used=(x.byId['$'+l.id]||0)*spanFactor(l);
    const available=Math.min(fxUsable(l)-used,nodeCap(l.a)-(v.bonus[l.a]||0),nodeCap(l.b)-(v.bonus[l.b]||0));
    const g=Math.max(0,Math.min(want,available));
    if(g>0){
      x.byId['$'+l.id]=(used+g)/spanFactor(l);x.sale[k]=(x.sale[k]||0)+g;
      for(const c of [l.a,l.b])x.nodes[c]=(x.nodes[c]||0)+g;
    }
    return g;
  }
  const remaining={...v.held};
  for(const p of Object.values(v.plants))remaining[p.k]=Math.max(0,(remaining[p.k]||0)-p.g);
  const own=S.links.filter(l=>v.held[edgeKey(l)]&&fxOwn(l));
  for(const l of own){
    const p=v.plants['$'+fxPlantId(l)];
    if(p?.k===edgeKey(l))carve(l,p.k,p.g);
  }
  for(const l of own){
    const k=edgeKey(l);
    if(remaining[k]>0)remaining[k]-=carve(l,k,remaining[k]);
  }
  return x;
}
function fxLinks(list){
  const x=fxActive();return x?.links.length?list.concat(x.links):list;
}
function fxExits(E){
  for(const a of fxActive()?.ix||[]){
    const peers=[];
    for(const p of a.peers){
      const n=fedNetOf(p.key);
      if(n&&n.fst!=='dark'&&p.g>0&&!S.fed.muted.includes(p.key))peers.push({net:n.id,g:p.g});
    }
    const total=peers.reduce((n,p)=>n+p.g,0);
    // Per-peer handoff limits, also bounded in aggregate by our own port.
    for(const p of peers){
      const g=Math.min(1,a.g/total)*p.g;
      E.push(mkEx('ix','fxi'+a.id+'-'+p.net,a.c,g,2,a.pref||'normal',netName(p.net),n=>n===p.net,new Set([p.net])));
    }
  }
}
// Shared-heartbeat inventory. Start with physical, pre-exchange stock. Local
// work and advance reservations stay deducted. The relay subtracts exchange
// commitments once. Allocate shared core headroom to existing obligations first.
function fxTopology(){
  const f=S?.fed,v=fxFor(),active=fxActive(),held=v?.held||{};
  const snapshot={lines:[],sites:[],cash:clamp(Math.floor(S?.cash||0),-1e15,1e15),ack:v?.wallet||0};
  if(!f?.on||f.ranked||!fedEligible())return snapshot;
  const cities=Object.keys(S.pops).filter(fxAllowed),ports=portsAt(cities),nodes={},sites=[];
  const market=opsOn()?omRoutes():null;
  for(const c of cities){
    const nw=fxCoreHold(c),free=Math.floor(portsMax(c)-ports.get(c)-pniResv(c)+fxPorts(c));
    // JV capacity borrowed from a partner is never offered for resale.
    const cap=Math.max(0,nodeCap(c)+nw-(v?.bonus[c]||0));
    const g=Math.floor(Math.min(Math.max(0,free)*fxCoreRate(c),cap,1e7));
    nodes[c]=Math.floor(Math.max(0,cap-(R.nodeLoad[c]||0)));
    sites.push({c,g});
  }
  const keySites=new Set([...(v?.ix||[]).map(x=>x.c),...Object.keys(v?.sites||{}),...(v?.buy||[]).flatMap(x=>x.k.split('|'))]);
  for(const c of keySites)if(!fxAllowed(c))sites.push({c,g:0});
  const corridors=new Map();
  const group=k=>{
    if(!corridors.has(k))corridors.set(k,{k,g:0,free:0,ms:0,domains:new Set()});
    return corridors.get(k);
  };
  for(const k in held)group(k);
  for(const l of S.links){
    if(!fxOwn(l))continue;
    const lane=group(edgeKey(l)),g=fxUsable(l);
    if(!(g>0))continue;
    const stock=Math.max(0,g-(R.load[l.id]||0));
    lane.g+=g;lane.free+=stock;
    if((l.ma||l.sub)&&stock>=1)(lane.plants??=[]).push({id:fxPlantId(l),kind:l.ma?'estate':'cable',g:Math.floor(stock)});
    lane.ms=Math.max(lane.ms,linkLat(l));
    for(const d of fxDomains(l))lane.domains.add(d);
  }
  const lines=[...corridors.values()].sort((a,b)=>(held[b.k]||0)-(held[a.k]||0)||b.free-a.free);
  for(const row of lines){
    const [a,b]=row.k.split('|'),m=market?.get(row.k),hs=active?.sale[row.k]||0;
    row.g=Math.floor(Math.min(row.g,1e7,nodeCap(a)+fxCoreHold(a),nodeCap(b)+fxCoreHold(b)));
    // Local sale stock excludes this exchange's current physical hold.
    const local=m?Math.max(0,m.sale)+hs:Infinity;
    const nominal=Math.floor(Math.min(row.free,local,row.g));
    row.free=Math.min(nominal,Math.floor(hs),nodes[a]||0,nodes[b]||0);
    nodes[a]=(nodes[a]||0)-row.free;nodes[b]=(nodes[b]||0)-row.free;
    row.extra=nominal-row.free;
    row.ms=Math.ceil(row.ms*100)/100;
    row.domains=[...row.domains].sort((a,b)=>Number(b.startsWith('ls'))-Number(a.startsWith('ls'))).slice(0,8);
  }
  for(const row of lines){
    const [a,b]=row.k.split('|'),g=Math.min(row.extra,nodes[a]||0,nodes[b]||0);
    row.free+=g;delete row.extra;
    nodes[a]-=g;nodes[b]-=g;
    if(row.plants){
      let spare=row.free;
      const weight=p=>v?.plants['$'+p.id]?.g||0;
      row.plants=row.plants.sort((a,b)=>weight(b)-weight(a)||b.g-a.g).slice(0,8).map(p=>{
        const g=Math.min(spare,p.g);spare-=g;return {...p,g};
      }).filter(p=>p.g);
      if(!row.plants.length)delete row.plants;
    }
    if(snapshot.lines.length<84)snapshot.lines.push(row);
  }
  snapshot.sites=sites.sort((a,b)=>Number(keySites.has(b.c))-Number(keySites.has(a.c))||b.g-a.g).slice(0,96);
  // Keep room for the signed state in the same heartbeat. All fields are ASCII.
  let bytes=JSON.stringify(snapshot).length;
  while(bytes>16000&&snapshot.lines.length)bytes-=JSON.stringify(snapshot.lines.pop()).length;
  return snapshot;
}
