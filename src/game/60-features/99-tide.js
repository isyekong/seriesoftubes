/* Time of day in the operations centre.
   The main solver sizes each POP once for its simultaneous busy hour, not the
   sum of ten unrelated busy hours. With those paths fixed, a port's curve is
   the sum of the traffic actually sent there by each POP, in the same UTC
   slots. No clock or random numbers are read by the solver or its worker.
   The slider only reads these results, it can never advance or re-bill a day. */
const TIDE_SHAPES={
  // Nominal percentages at local midnight, 03, 06, 09, 12, 15, 18, 21.
  home:   [52,18,35,55,70,50,85,100],
  video:  [46,12,18,32,69,46,81,100],
  game:   [64,16,13,28,43,54,86,100],
  office: [10, 5,15,95,75,100,35,10],
  finance:[ 8, 4,12,100,47,96,26,9],
  live:   [23, 7,10,22,42,29,72,100],
  ai:     [68,53,58,82,88,91,100,86],
  backup: [26,14,14,18,31,52,100,64],
  night:  [90,100,30,0,0,0,0,10],
  cache:  [36,23,28,65,72,61,100,85],
  update: [10, 6,12,31,46,28,100,72],
  fixed:  [100,100,100,100,100,100,100,100]
};
const TIDE_SERVICE={equal:[],realtime:['game','finance','live'],business:['office','fixed'],media:['video','cache'],compute:['backup','ai','night','update']};
const TIDE_FLEX=['ai','backup','cache','update'];
const TIDE_BIZ={game:'game',cgame:'game',metav:'game',isp:'home',provedor:'home',stream:'video',gpu:'ai',host:'cache',ingest:'update',event:'live',esport:'live',hft:'finance',bulk:'backup'};
// Representative civil time zones. The simulation has no daylight-saving transitions.
const TIDE_TZ={GB:0,PT:0,IE:0,IS:0,ES:1,FR:1,NL:1,DE:1,BE:1,IT:1,PL:1,IN:5.5,NP:5.75,LK:5.5,BD:6,MM:6.5,
  CN:8,HK:8,MO:8,TW:8,MY:8,SG:8,PH:8,JP:9,KR:9,TH:7,VN:7,KH:7,PK:5,AE:4,TR:3,ZA:2,NZ:12,AR:-3,CL:-4,CO:-5,MX:-6,EG:2,IL:2,SA:3,IR:3.5,GR:2,FI:2};
function opsTideZone(c){
  const C=CITY[c];if(!C)return 0;
  const x=C.lon||0;
  if(C.cc==='US'||C.cc==='CA')return x<-150?-10:x<-135?-9:x<-114?-8:x<-103?-7:x<-85?-6:x<-66?-5:-4;
  if(C.cc==='RU')return x<25?2:x<46?3:x<58?4:x<70?5:x<80?6:x<100?7:x<120?8:x<135?9:x<150?10:x<165?11:12;
  if(C.cc==='AU')return x<129?8:x<141?9.5:10;
  if(C.cc==='ID')return x<115?7:x<130?8:9;
  return TIDE_TZ[C.cc]??Math.round(x/15);
}
const opsTideWeekend=d=>d%7>=5;
function opsTideClean(raw,s){
  const band=raw?.band,ports={};
  // Keep samples only for active contract IDs. A missing or stale window
  // falls back to the old daily history without resetting the invoice.
  for(const t of s?.transit||[]){
    const k='$'+t?.id,a=raw?.ports?.[k];
    if(Array.isArray(a)&&a.length>=9&&a.length<=241&&a.length%8===1&&a[0]===s.day&&a.every(x=>Number.isFinite(x)&&x>=0&&x<=1e10))ports[k]=a.slice();
  }
  return {band:['day','night','auto'].includes(band)?band:'day',ports,
    priority:typeof raw?.priority==='string'&&own(TIDE_SERVICE,raw.priority)?raw.priority:'equal'};
}
function opsTidePeak(c,k,d){
  let f=1;
  if(opsTideWeekend(d)){
    if(k==='office'||k==='finance')f=.7;
    else if(k==='home'||k==='video'||k==='game'||k==='live')f=1.12;
  }
  return f*(CITY[c]?.cn&&k!=='fixed'?opsChinaDemand(c,k,d):1);
}
// Shifting a batch rotates a whole day's curve, never removes work. For auto
// scheduling use local night only at sites serving users or office clients.
function opsTideBusy(c){
  return !!(S.pops[c]?.bb||S.hs||
    S.hub?.market?.book.some(p=>p.side!=='buy'&&omLive(p)&&p.k.startsWith(c+'|')&&!TIDE_FLEX.includes(omKind(p)))||
    S.biz.some(b=>b.city===c&&!TIDE_FLEX.includes(TIDE_BIZ[b.type])));
}
function opsTideDeferred(c,k,band=S.hub?.tide?.band){
  return TIDE_FLEX.includes(k)&&(band==='night'||band==='auto'&&opsTideBusy(c));
}
// Profiles depend only on the civil offset, business, shift and the finite set
// of calendar multipliers. Reuse their immutable shape in forecasts and billing.
const TIDE_CURVES=new Map();
function opsTideCurve(c,kind,day=S.day,band=S.hub?.tide?.band){
  const k=own(TIDE_SHAPES,kind)?kind:'home',p=TIDE_SHAPES[k],z=opsTideZone(c),
    defer=opsTideDeferred(c,k,band);
  const f=opsTidePeak(c,k,day),key=k+'|'+z+'|'+Number(defer)+'|'+f;
  if(TIDE_CURVES.has(key))return TIDE_CURVES.get(key);
  const a=new Array(24);
  let peak=0;
  for(let h=0;h<24;h++){
    const t=((h+z+(defer?15:24))%24)/3,i=Math.floor(t),v=p[i]+(p[(i+1)%8]-p[i])*(t-i);
    a[h]=v;peak=Math.max(peak,v);
  }
  // Half-hour zones have a peak between UTC samples.
  for(let h=0;h<24;h++)a[h]=f*(a[h]/peak);
  if(TIDE_CURVES.size>2048)TIDE_CURVES.clear();
  TIDE_CURVES.set(key,Object.freeze(a));
  return a;
}
const opsTideScale=(c,k,day=S.day)=>opsTidePeak(c,own(TIDE_SHAPES,k)?k:'home',day);
const opsTideHours=()=>new Array(24).fill(0);
function opsTideAdd(a,b,w){for(let h=0;h<24;h++)a[h]+=b[h]*w;return a;}
function opsTideMix(c,m,d=S.day,band=S.hub.tide.band){
  const a=opsTideHours();
  for(const k in m)if(m[k]>0)opsTideAdd(a,opsTideCurve(c,k,d,band),m[k]);
  return a;
}
function opsTideBegin(r){
  const o=r.tide={mix:{},ports:{},sources:{},total:opsTideHours()};
  for(const b of S.biz){
    const t=BIZ_T[b.type];
    if(t.l2||t.fiber||t.cloud||t.orbit||t.event&&!eventLive(b))continue;
    const k=TIDE_BIZ[b.type]||'office',m=o.mix[b.city]||(o.mix[b.city]={});
    m[k]=(m[k]||0)+b.bw;
  }
}
// Home and business traffic at the same local peak, before routing. Taking
// both from the same hour avoids selling spare bandwidth twice.
function opsTideLoad(o,c,base,biz){
  const m=o.mix[c]||(o.mix[c]={});
  const rest=biz-Object.values(m).reduce((s,x)=>s+x,0);
  if(rest>1e-6)m.fixed=rest;
  if(base>0){
    // Households include downloads and cache fills available for deferral.
    m.home=(m.home||0)+base*.9;m.cache=(m.cache||0)+base*.06;m.update=(m.update||0)+base*.04;
  }
  if(!(base+biz>0))return [0,0];
  const a=opsTideMix(c,m),peak=Math.max(...a),h=a.indexOf(peak);
  if(!base)return [0,peak];
  const eye=base*(.9*opsTideCurve(c,'home')[h]+.06*opsTideCurve(c,'cache')[h]+.04*opsTideCurve(c,'update')[h]);
  return [eye,Math.max(0,peak-eye)];
}
// Traffic records for a cloud front door. Outbound traffic actually placed at
// the door is the source for its transit costs, never the unserved requests.
function opsTideCloud(r){
  for(const cc in r.hs.cc){
    for(const [v,x,,,edge] of r.hs.cc[cc].parts){
      if(edge||!x||!CITY[v])continue;
      const m=r.tide.mix[v]||(r.tide.mix[v]={});
      m.video=(m.video||0)+x/opsTideScale(v,'video');
    }
  }
  for(const b of S.biz){
    const t=r.hs.ten[b.id];if(!t?.v)continue;
    const m=r.tide.mix[t.v]||(r.tide.mix[t.v]={}),shape=cloudShape(b.p);
    const k=b.p.includes('arc')?'backup':b.p.includes('cdn')?'cache':'office';
    m[k]=(m[k]||0)+(Math.max(0,b.bw*hsSpike(b)*shape.out-t.es)*t.f+t.es)/opsTideScale(t.v,k);
  }
}
function opsTideFinish(r,E){
  const o=r.tide,byCity={};if(r.hs)opsTideCloud(r);
  let ip=0;
  for(const c in o.mix){
    const a=opsTideMix(c,o.mix[c]),peak=Math.max(...a);if(!peak)continue;
    for(let h=0;h<24;h++)a[h]/=peak;
    byCity[c]=a;
    const g=r.citySrv[c]||0;opsTideAdd(o.total,a,g);ip+=g;
  }
  // Non-IP traffic already in served keeps its original accounting.
  for(let h=0;h<24;h++)o.total[h]+=Math.max(0,r.served-ip);
  for(const e of E){
    if(e.k!=='t'||!e.used)continue;
    const a=opsTideHours(),key='$'+e.id,src=o.sources[key]||(o.sources[key]={});let counted=0;
    if(e.byC)for(const [i,[g]] of e.byC){
      const c=CITIES[i].id,u=byCity[c];if(!u)continue;
      src[c]=(src[c]||0)+g;
      opsTideAdd(a,u,g);counted+=g;
    }
    // Anything not attributable to a source (e.g. flood traffic) is flat.
    const row=o.ports[key]||(o.ports[key]=new Array(8).fill(0));
    for(let i=0;i<8;i++)row[i]+=Math.max(0,e.used-counted)+(a[3*i]+a[3*i+1]+a[3*i+2])/3;
  }
}
function opsTideP95(curve){
  const a=Float64Array.from(curve).sort();
  return a[Math.max(0,Math.ceil(.95*a.length)-1)]||0;
}
function opsTideBill(t,now,done){
  const a=S.hub.tide.ports['$'+t.id],past=t.hist||[],n=past.length-(done&&past.length?1:0);
  const days=Math.min(n,29),v=new Float64Array((days+1)*8);
  if(now)v.set(now);
  for(let i=1;i<=days;i++){
    // Samples are contiguous and end at the day stored in a[0].
    const end=a?a.length-(a[0]-S.day+i)*8:0;
    if(!a||end<9||end>a.length)v.fill(past[n-i],8*i,8*(i+1));
    else for(let j=0;j<8;j++)v[8*i+j]=a[end-8+j];
  }
  return opsTideP95(v);
}
function opsTideDay(r){
  if(!r?.tide)return;
  const keep={},ports=S.hub.tide.ports;
  for(const t of S.transit){
    const k='$'+t.id,old=ports[k],row=r.tide.ports[k]||new Array(8).fill(0);
    if(old?.[0]===S.day){keep[k]=old;continue;}
    const a=old?.[0]===S.day-1?old.slice(Math.max(1,old.length-29*8)):[];
    keep[k]=[S.day,...a,...row.map(x=>Math.round(x*1000)/1000)];
  }
  S.hub.tide.ports=keep;
}

// Only commitments in the SAME direction and with identical routing constraints
// can share a time-sliced service. The circuit solver still admits the resulting
// peak once on all physical links, all routers and the applicable L2 plane.
// A failure cuts the admitted share, by priority when explicitly configured.
// Dedicated legacy circuits never release their reservation.
function opsTidePools(list){
  const keyed=new Map(),out=[],first=TIDE_SERVICE[S.hub.tide.priority];
  for(const b of list){
    if(!b.hubJob){out.push(b);continue;}
    const key=[b.city,b.city2,b.hubLocal,b.route].join('/');
    let circuit=keyed.get(key);
    if(!circuit){
      circuit={...b,parts:[],hour:opsTideHours(),priority:null};
      keyed.set(key,circuit);
    }
    circuit.parts.push(b);
    const curve=opsTideCurve(b.city,b.hubJob),n=b.bw/opsTideScale(b.city,b.hubJob);
    opsTideAdd(circuit.hour,curve,n);
    if(first.includes(b.hubJob))opsTideAdd(circuit.priority||(circuit.priority=opsTideHours()),curve,n);
    circuit.bw=Math.max(...circuit.hour);
  }
  for(const b of keyed.values())if(b.parts.length>1)b.name+=' + '+(b.parts.length-1);
  // Legacy reservation order stays intact. Only projects compete here.
  return out.concat([...keyed.values()].sort((a,b)=>Number(!!b.priority)-Number(!!a.priority)));
}
function opsTideDeliver(r,circuits){
  for(const c of circuits){
    const b=c.b;if(!b.hubJob)continue;
    const route=c.parts[0]?.[3]?.map(i=>CITIES[i].id).reverse()||[];
    const cap=r.l2[b.id]||0;
    let share=clamp(cap/b.bw,0,1),protectedShare=share;
    if(b.priority&&share<1){
      // Preserve the protected profile before allocating each hourly residual.
      // The tightest hour limits the share accepted for non-priority work.
      protectedShare=Math.min(1,cap/Math.max(...b.priority));share=1;
      for(let h=0;h<24;h++){
        const other=b.hour[h]-b.priority[h];
        if(other>1e-9)share=Math.min(share,Math.max(0,cap-b.priority[h]*protectedShare)/other);
      }
    }
    // A pooled circuit appears once in R.efg, under the first project's ID.
    // Attribute its physical reservation at the binding hour to the projects
    // actually using it, even if each contract's individual peak is higher.
    const first=TIDE_SERVICE[S.hub.tide.priority];
    let binding=0,maximum=0;
    for(let h=0;h<24;h++){
      const high=b.priority?.[h]||0,load=high*protectedShare+(b.hour[h]-high)*share;
      if(load>maximum){binding=h;maximum=load;}
    }
    for(const x of b.parts){
      const used=x.bw*(first.includes(x.hubJob)?protectedShare:share);
      const mix=r.hubMedium[x.id];
      if(mix){
        const fraction=used/x.bw;
        mix.owned*=fraction;mix.glass*=fraction;
        if(!used)mix.partners=[];
      }
      r.l2[x.id]=used;r.l2lat[x.id]=r.l2lat[b.id];
      const physical=used*opsTideCurve(x.city,x.hubJob)[binding]/opsTideScale(x.city,x.hubJob);
      r.hubFlows.push({id:x.id,physical,allocated:cap,city:x.city,kind:x.hubJob,peak:x.bw,used,route,split:c.parts.length!==1,pool:b.id,to:b.city2,fast:b.route==='fast',local:!!b.hubLocal});
    }
  }
}

// Additional BASE demand a product can take, accounting for busy hours
// already paid for by other live contracts. Only a direct, matching path
// offers extra space. A partial or failed contract never creates headroom.
function opsTideSpare(a,b,kind,capacity,day=S.day){
  const spare=Math.max(0,capacity),hours=opsTideHours(),newJob=opsTideCurve(a,kind,day);
  if(!(spare>0))return 0;
  for(const x of R.hubFlows||[]){
    if(x.city!==a||x.to!==b||x.fast||x.split||x.local!==!!(hyper()||cnCity(a)&&cnCity(b))||x.route.length!==2||!x.used)continue;
    opsTideAdd(hours,opsTideCurve(x.city,x.kind,day),x.used/opsTideScale(x.city,x.kind));
  }
  const room=spare+Math.max(...hours);let n=room/Math.max(1,...newJob);
  for(let h=0;h<24;h++)if(newJob[h]>0)n=Math.min(n,(room-hours[h])/newJob[h]);
  return Math.max(0,n);
}
