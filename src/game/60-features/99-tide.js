/* Local demand profiles. The admission solver consumes the same immutable
   curves as the timeline, on the worker or synchronously on the page. */
const TIDE_SHAPES={
  // Nominal percentages at local midnight, 03, 06, 09, 12, 15, 18, 21.
  home:   [52,18,35,55,70,50,85,100],
  video:  [46,12,18,32,69,46,81,100],
  short_video:[67,24,22,48,83,68,92,100],
  infer:  [18,12,26,77,95,100,81,56],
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
const TIDE_SERVICE={equal:[],realtime:['game','finance','live','infer'],business:['office','fixed'],media:['video','short_video','cache'],compute:['backup','ai','night','update']};
const TIDE_FLEX=['ai','backup','cache','update'];
const TIDE_BIZ={game:'game',cgame:'game',metav:'game',isp:'home',provedor:'home',stream:'video',gpu:'ai',host:'cache',ingest:'update',event:'live',esport:'live',hft:'finance',bulk:'backup'};
// Standard civil time (the game's fictional calendar has no DST). Coordinates
// alone get political offsets, Alaska, Newfoundland and western China wrong.
const TIDE_ZONES=[
  [-11,'AS'],[-10,'PF'],[-8,'PN'],[-6,'MX GT CR BZ SV HN NI'],[-5,'US CA EC CO PE PA JM CU BS HT'],
  [-4,'BO VE CL BM PR DO TT BB MQ CW AG KN DM LC VC GD GY'],[-3,'BR UY PY AR SR'],[-2,'GL'],[-1,'CV'],
  [0,'GB PT IS IE SN CI GH SH BF GM GN GW LR ML MR SL TG ST'],
  [1,'NL DE FR BE LU NO DK RS CH SE ES NG CM CD AO MA DZ TN PL CZ AT HU IT AL AD BA HR LI MT MC ME MK SM SK SI BJ NE CF TD GA GQ CG'],
  [2,'FI BG EG ZA RW MZ NA ZM ZW BW RO EE UA GR LV CY LT MD IL LB BI SZ LS LY MW SS SD'],
  [3,'RU KE DJ ET TZ UG TR SA QA MG BY IQ JO KW SY YE BH KM ER SO'],[3.5,'IR'],
  [4,'AE RE MU SC OM AM AZ GE'],[4.5,'AF'],[5,'PK MV KZ TJ TM UZ'],[5.5,'IN LK'],[5.75,'NP'],
  [6,'BD KG BT'],[6.5,'MM'],[7,'ID TH VN KH LA'],[8,'PH SG HK CN TW MY BN MN MO'],[9,'KR JP PW KP TL'],
  [10,'AU GU PG'],[11,'SB NC FM VU'],[12,'NZ MH FJ KI NR TV'],[13,'TO WS']
];
const TIDE_CIVIL=[
  [-10,'hnl'],[-9,'anc jnu ome brw dut'],[-8,'sea sjc lax sac csn sle olm lvs pdx sdo sfo bdm qcy van prr yyj'],
  [-7,'den phx slc boi hln saf cys cal yeg yxy yzf'],
  [-6,'dal chi kcy hou mgm lit spi dsm top btr stp jan jef lnk bis okc pir bna aus msn mem mke msy snt stl abi cbf mtp rlp yqr yxe ywg'],
  [-5,'rbr'],[-4,'hfx yfc yyg bvb cgr cgb mao pvh'],[-3.5,'yyt'],[-1,'pdl'],[0,'tci'],
  [4,'kuf'],[5,'ufa cek pee svx'],[6,'oms'],[7,'dks kja ovb'],[8,'ikt dps bdj upg per phe'],
  [9,'tik'],[9.5,'drw adl asp'],[10,'khv vvo'],[11,'gdx uus'],[12,'pvs dyr pkc']
];
const tideOffsets=L=>Object.fromEntries(L.flatMap(([h,ids])=>ids.split(' ').map(c=>[c,h])));
const TIDE_TZ=tideOffsets(TIDE_ZONES),TIDE_LOCAL=tideOffsets(TIDE_CIVIL);
const opsTideZone=c=>TIDE_LOCAL[c]??TIDE_TZ[CITY[c]?.cc]??0;
const opsTideWeekend=d=>(d%7+7)%7>=5;
function opsTideLocal(c,h,d=S.day){
  const local=h+opsTideZone(c),delta=Math.floor(local/24);
  return {day:d+delta,hour:local-delta*24};
}
function opsTideClean(raw,s){
  const band=raw?.band,ports={};
  // Keep samples only for active contract IDs. A missing or stale window
  // falls back to the old daily history without resetting the invoice.
  for(const t of s?.transit||[]){
    const k='$'+t?.id,a=raw?.ports?.[k];
    if(Array.isArray(a)&&a.length>=9&&a.length<=241&&a.length%8===1&&a[0]===s.day&&a.every(x=>Number.isFinite(x)&&x>=0&&x<=1e10))ports[k]=a.slice();
  }
  const busy=raw?.busy,valid=h=>Number.isInteger(h)&&h>=0&&h<24;
  return {busy:valid(busy?.from)&&valid(busy?.to)?{from:busy.from,to:busy.to}:null,
    scope:omRouteOk(raw?.scope)?raw.scope:'',band:['day','night','auto'].includes(band)?band:'day',ports,
    priority:typeof raw?.priority==='string'&&own(TIDE_SERVICE,raw.priority)?raw.priority:'equal'};
}
function opsTidePeak(c,k,d){
  let f=1;
  if(opsTideWeekend(d)){
    if(k==='office'||k==='finance'||k==='infer')f=.7;
    else if(k==='home'||k==='video'||k==='short_video'||k==='game'||k==='live')f=1.12;
  }
  if(S.hub?.drillVideo&&(k==='video'||k==='short_video'))f*=4;
  return f*(CITY[c]?.cn&&k!=='fixed'?opsChinaDemand(c,k==='short_video'?'video':k==='infer'?'office':k,Math.max(0,d)):1);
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
// Each policy switch permutes only unobserved jobs. Replaying the short
// list of dispatch changes means neither a save nor a second change can
// delete work, duplicate an earlier peak or schedule yesterday's bytes.
function opsTideDispatch(a,shifts,next){
  const normal=a.slice(),night=a.slice(15).concat(a.slice(0,15));
  let plan=shifts[0]==='1'?night.slice():normal.slice();
  for(let h=1;h<24;h++){
    const prev=shifts[h-1]??next,cur=shifts[h]??next;
    if(cur===prev)continue;
    const target=cur==='1'?night:normal,work=plan.slice(h).sort((x,y)=>y-x);
    const slots=work.map((_,i)=>i+h).sort((i,j)=>target[j]-target[i]);
    for(let i=0;i<slots.length;i++)plan[slots[i]]=work[i];
  }
  return plan;
}
function opsTideCurve(c,kind,day=S.day,band=S.hub?.tide?.band){
  const k=own(TIDE_SHAPES,kind)?kind:'home',p=TIDE_SHAPES[k],z=opsTideZone(c),
    defer=opsTideDeferred(c,k,band);
  const f=opsTidePeak(c,k,day),adj=opsTidePeak(c,k,day+(z<0?-1:1));
  const obs=S.hub?.observed;
  const shifts=obs?.d===day&&obs.bands?.length&&TIDE_FLEX.includes(k)?
    obs.bands.map(b=>Number(opsTideDeferred(c,k,b))).join(''):'';
  const key=k+'|'+z+'|'+Number(defer)+'|'+f+'|'+adj+'|'+shifts;
  if(TIDE_CURVES.has(key))return TIDE_CURVES.get(key);
  const a=new Array(24);
  let peak=0;
  for(let h=0;h<24;h++){
    const local=h+z,t=((local+24)%24)/3,i=Math.floor(t),v=p[i]+(p[(i+1)%8]-p[i])*(t-i);
    // Apply the local date to the work before rotating. A Friday-night
    // queue served on Saturday keeps its original number of bytes.
    a[(h+(defer&&!shifts?9:0))%24]=v*(local<0||local>=24?adj:f);peak=Math.max(peak,v);
  }
  for(let h=0;h<24;h++)a[h]/=peak;
  if(TIDE_CURVES.size>4096)TIDE_CURVES.clear();
  const result=shifts?opsTideDispatch(a,shifts,defer?'1':'0'):a;
  TIDE_CURVES.set(key,Object.freeze(result));
  return result;
}
const opsTideScale=(c,k,day=S.day)=>Math.max(...opsTideCurve(c,k,day));
const opsTideHours=()=>new Array(24).fill(0);
function opsTideAdd(a,b,w){for(let h=0;h<24;h++)a[h]+=b[h]*w;return a;}
function opsTideMix(c,m,d=S.day,band=S.hub.tide.band){
  const a=opsTideHours();
  for(const k in m)if(m[k]>0)opsTideAdd(a,opsTideCurve(c,k,d,band),m[k]);
  return a;
}
function opsTideBegin(r){
  const series={load:{},nodeLoad:{},useIx:{},usePni:{},useT:{},useCache:{},citySrv:{},cityDem:{},hub:{}};
  const o=r.tide={band:S.hub.tide.band,mix:{},sources:{},ports:{},series,total:opsTideHours()};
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
    m.home=(m.home||0)+base*.72;m.short_video=(m.short_video||0)+base*.18;m.cache=(m.cache||0)+base*.06;m.update=(m.update||0)+base*.04;
  }
  if(!(base+biz>0))return [0,0];
  const a=opsTideMix(c,m),peak=Math.max(...a),h=a.indexOf(peak);
  if(!base)return [0,peak];
  const eye=base*(.72*opsTideCurve(c,'home')[h]+.18*opsTideCurve(c,'short_video')[h]+.06*opsTideCurve(c,'cache')[h]+.04*opsTideCurve(c,'update')[h]);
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
function opsTideHigh(b,first){
  const scope=S.hub.tide.scope;
  return first.includes(b.hubJob)&&(!scope||edgeKey({a:b.city,b:b.city2})===scope);
}
function opsTideActive(h){
  const t=S.hub.tide.busy;
  return !t||t.from===t.to||(t.from<t.to?h>=t.from&&h<t.to:h>=t.from||h<t.to);
}
function opsTidePools(list){
  const keyed=new Map(),out=[],first=TIDE_SERVICE[S.hub.tide.priority];
  const urgent=new Set(S.hub.market.book.filter(x=>x.t==='rescue'&&omLive(x)).map(x=>x.id));
  for(const b of list){
    if(!b.hubJob){out.push(b);continue;}
    const emergency=urgent.has(b.id),key=[b.city,b.city2,b.hubLocal,b.route,emergency,b.strands?.join(',')].join('/');
    let circuit=keyed.get(key);
    if(!circuit){
      circuit={...b,parts:[],hour:opsTideHours(),priority:null,emergency};
      keyed.set(key,circuit);
    }
    circuit.parts.push(b);
    const curve=opsTideCurve(b.city,b.hubJob),n=b.bw/opsTideScale(b.city,b.hubJob);
    opsTideAdd(circuit.hour,curve,n);
    if(opsTideHigh(b,first))opsTideAdd(circuit.priority||(circuit.priority=opsTideHours()),curve,n);
    circuit.bw=Math.max(...circuit.hour);
  }
  for(const b of keyed.values())if(b.parts.length>1)b.name+=' + '+(b.parts.length-1);
  // Legacy reservation order stays intact. Only projects compete here.
  return out.concat([...keyed.values()].sort((a,b)=>Number(b.emergency)-Number(a.emergency)||Number(!!b.priority)-Number(!!a.priority)));
}
function opsTideDeliver(r,circuits){
  const first=TIDE_SERVICE[S.hub.tide.priority];
  for(const c of circuits){
    const b=c.b;if(!b.hubJob)continue;
    const route=c.parts[0]?.[3]?.map(i=>CITIES[i].id)||[];if(route[0]!==b.city)route.reverse();
    const strands=[...new Set(c.parts.flatMap(([path,g])=>g?path.flatMap(e=>e.links?.length===1?[e.links[0].id]:[]):[])
      .concat((c.strands||[]).map(([,x])=>x.l.id)))];
    const cap=r.l2[b.id]||0;
    let binding=0;
    for(let h=1;h<24;h++)if(b.hour[h]>b.hour[binding])binding=h;
    // At each hour the selected service takes its share first. A contract
    // guarantees its weakest hour, metered resale bills actual samples.
    const high=new Float64Array(24),low=new Float64Array(24);
    for(let h=0;h<24;h++){
      const g=opsTideActive(h)?b.priority?.[h]||0:0,d=b.hour[h]-g;
      high[h]=g>cap?cap/g:1;
      low[h]=d>1e-9?clamp((cap-g)/d,0,1):1;
    }
    const pool=c.delivered=new Float64Array(24);
    for(const x of b.parts){
      const use=r.tide.series.hub[x.id]=new Float64Array(24),boost=opsTideHigh(x,first);
      const curve=opsTideCurve(x.city,x.hubJob),scale=x.bw/Math.max(...curve);
      let fraction=1;
      for(let h=0;h<24;h++){
        const f=boost&&opsTideActive(h)?high[h]:low[h];
        if(curve[h]>1e-9)fraction=Math.min(fraction,f);
        pool[h]+=use[h]=curve[h]*scale*f;
      }
      const used=x.bw*fraction,mix=r.hubMedium[x.id];
      if(mix){
        mix.owned*=fraction;mix.glass*=fraction;
        if(!used)mix.partners=[];
      }
      r.l2[x.id]=used;r.l2lat[x.id]=r.l2lat[b.id];
      r.hubFlows.push({id:x.id,strands,physical:use[binding],allocated:cap,city:x.city,kind:x.hubJob,peak:x.bw,used,route,split:c.parts.length!==1,pool:b.id,to:b.city2,fast:b.route==='fast',local:!!b.hubLocal});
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

// Forecast demand on the last routed paths. Keep it cheap even when a
// 1,000-link save takes a daily forecast: calculate only requested rows,
// never mutate the current route, the calendar, or the worker generation.
const TIDE_PROJECTIONS=new WeakMap();
function opsTideForecast(day,band=S.hub.tide.band){
  const live=R,o=live.tide;
  if(day===S.day&&band===S.hub.tide.band)return o;
  let cache=TIDE_PROJECTIONS.get(R);
  if(!cache){cache=new Map();TIDE_PROJECTIONS.set(R,cache);}
  const key=day+'/'+band;
  if(cache.has(key))return cache.get(key);
  const total=opsTideHours(),series={cityDem:{},citySrv:{},load:{},useT:{},hub:{}};
  const pools=new Map(),claims=new Map();
  for(const q of o.claims||[]){
    if(!claims.has(q.city))claims.set(q.city,[]);
    claims.get(q.city).push(q);
  }
  for(const c in live.cityDem){
    const mix=o.mix[c],now=mix?opsTideMix(c,mix):opsTideHours();
    const cityClaims=claims.get(c)||[],extra=cityClaims.reduce((s,x)=>s+x.peak-x.base,0);
    const peak=Math.max(...now),scale=peak>0?(live.cityDem[c]-extra)/peak:1;
    const profile=mix?opsTideMix(c,mix,day,band):now;
    const a=series.cityDem[c]=new Float64Array(24);
    for(let h=0;h<24;h++){
      a[h]=peak>0?profile[h]*scale:live.cityDem[c]-extra;
      total[h]+=a[h];
    }
    for(const q of cityClaims){
      const target=opsTideHours();
      for(const part of q.parts)opsTideAdd(target,opsTideCurve(c,part.kind,day,band),part.g);
      for(let h=0;h<24;h++){
        const gain=Math.max(0,target[h]-(peak>0?profile[h]/peak:1)*q.base);
        a[h]+=gain;total[h]+=gain;
      }
    }
  }
  for(const x of live.hubFlows||[]){
    if(x.ip)continue;
    const wanted=opsTideCurve(x.city,x.kind,day,band),amount=x.peak/opsTideScale(x.city,x.kind);
    const a=series.hub[x.id]=opsTideAdd(new Float64Array(24),wanted,amount);
    opsTideAdd(total,a,1);
    const pool=pools.get(x.pool)||{load:opsTideHours(),peak:x.allocated};
    opsTideAdd(pool.load,a,1);pools.set(x.pool,pool);
  }
  let fixed=live.egT.l2||0;
  for(const pool of pools.values())fixed-=pool.peak;
  for(let h=0;h<24;h++)total[h]+=Math.max(0,fixed);
  // A forecast of demand can exceed the circuit's capacity. Unknown sources
  // stay flat. Lazy rows avoid visiting all paths for a city-only forecast.
  function row(dest,id,build){
    Object.defineProperty(dest,id,{enumerable:true,configurable:true,get(){
      const value=build();
      Object.defineProperty(dest,id,{enumerable:true,value});
      return value;
    }});
  }
  // Attribute egress amounts to the city that generated the traffic, not
  // the timezone of the port. Use source work, before today's capacity
  // ceiling, so two sources sharing a saturated span can forecast overload.
  const spans=new Map(),weight=new Map();
  for(const l of S.links){
    const k=edgeKey(l);
    weight.set(k,(weight.get(k)||0)+(live.load[l.id]||0));
  }
  function source(a,c,g){
    const d=live.citySrv[c];
    if(d>0&&series.cityDem[c])opsTideAdd(a,series.cityDem[c],g/d);
    else for(let h=0;h<24;h++)a[h]+=g;
  }
  for(const l of S.links)row(series.load,l.id,()=>{
    const k=edgeKey(l),load=live.load[l.id]||0;
    if(!load)return opsTideHours();
    if(!spans.has(k)){
      const rec=live.ef[k],a=opsTideHours();let ip=0;
      for(const [eg,g] of Object.entries(rec?.eg||{})){
        if(!eg.startsWith('l2:')){ip+=g;continue;}
        const pool=pools.get(eg.slice(3));
        if(pool?.peak)opsTideAdd(a,pool.load,g/pool.peak);
        else for(let h=0;h<24;h++)a[h]+=g;
      }
      let attributed=0;
      for(const [c,g] of Object.entries(rec?.dst||{}))if(live.citySrv[c]>0)attributed+=g;
      if(attributed>0){
        for(const [c,g] of Object.entries(rec.dst))if(live.citySrv[c]>0)source(a,c,ip*g/attributed);
      }else for(let h=0;h<24;h++)a[h]+=ip;
      spans.set(k,a);
    }
    return spans.get(k).map(g=>g*load/weight.get(k));
  });
  for(const t of S.transit)row(series.useT,t.id,()=>{
    const a=opsTideHours(),origins=o.sources['$'+t.id];
    if(origins)for(const c in origins)source(a,c,origins[c]);
    return a;
  });
  const forecast={total,series};
  if(cache.size>6)cache.clear();
  cache.set(key,forecast);
  return forecast;
}
function opsCorridorTide(kOrLink,data=R?.tide){
  const isObj=kOrLink&&typeof kOrLink==='object';
  const k=isObj?edgeKey(kOrLink):String(kOrLink||'');
  const curve=opsTideHours();
  const active=S.links.filter(x=>edgeKey(x)===k&&!linkDown(x)&&capOf(x)>0);
  const links=active.length?active:(isObj?[kOrLink]:[]);
  let cap=0,load=0;
  for(const x of links){
    const c=capOf(x);
    if(!linkDown(x)&&c>0)cap+=c;
    load+=R?.load?.[x.id]||0;
    const s=data?.series?.load?.[x.id];
    if(s)opsTideAdd(curve,s,1);
  }
  if(!cap&&isObj)cap=capOf(kOrLink)||0;
  let peak=0,peakH=0;
  for(let h=0;h<24;h++)if(curve[h]>peak){peak=curve[h];peakH=h;}
  return {k,links,count:active.length||links.length,cap,load,curve,peak,peakH,u:cap>0?peak/cap:0};
}
