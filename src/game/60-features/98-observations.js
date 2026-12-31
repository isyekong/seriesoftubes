// Capture the elapsed prefix only on a change. Normal clock ticks and scrubbing
// never copy a large network's hour arrays into the save.
const HUB_SERIES=['load','nodeLoad','useIx','usePni','useT','useCache','cityDem','citySrv','hub'];
const HUB_DIR=['loadDir','useTDir','useIxDir','usePniDir','useCacheDir'];
function packHubObserved(o){
  if(!o||typeof o!=='object'||!o.series)return o;
  const series={};
  for(const k of HUB_DIR){
    const src=o.series[k];if(!src)continue;
    const dest={};let any=false;
    for(const [key,pair] of Object.entries(src)){
      if(!Array.isArray(pair)||pair.length!==2)continue;
      dest[key]=[packSeriesRuns(pair[0]),packSeriesRuns(pair[1])];any=true;
    }
    if(any)series[k]=dest;
  }
  for(const k of HUB_SERIES){
    const src=o.series[k],dir=o.series[k+'Dir'];if(!src)continue;
    const dest={};let any=false;
    for(const [key,row] of Object.entries(src)){
      if(!Array.isArray(row))continue;
      const pair=dir?.[key];
      if(Array.isArray(pair)&&pair.length===2&&Array.isArray(pair[0])&&Array.isArray(pair[1])&&
        row.length===pair[0].length&&row.every((v,i)=>Object.is(v,Math.max(pair[0][i],pair[1][i]))))continue;
      dest[key]=packSeriesRuns(row);any=true;
    }
    if(any)series[k]=dest;
  }
  return {...o,total:packSeriesRuns(o.total),series};
}
function hubObservationClean(s,o){
  if(o?.d!==s.day||!Number.isInteger(o.h)||o.h<1||o.h>24)return null;
  const clean=a=>Array.isArray(a)&&a.length===o.h&&a.every(v=>Number.isFinite(v)&&v>=0&&v<=1e10);
  const total=unpackSeriesRuns(o.total,o.h);
  if(!clean(total))return null;
  const series={};
  for(const k of HUB_SERIES)series[k]={};
  for(const k of HUB_DIR){
    const dest=series[k]={};
    for(const [key,pair] of Object.entries(o.series?.[k]||{})){
      if(!journalKey(key)||!Array.isArray(pair)||pair.length!==2)continue;
      const rx=unpackSeriesRuns(pair[0],o.h),tx=unpackSeriesRuns(pair[1],o.h);
      if(clean(rx)&&clean(tx))dest[key]=[rx,tx];
    }
  }
  for(const k of HUB_SERIES){
    const dest=series[k];
    for(const [key,raw] of Object.entries(o.series?.[k]||{})){
      const row=unpackSeriesRuns(raw,o.h);
      if(journalKey(key)&&clean(row))dest[key]=row;
    }
    const dir=series[k+'Dir'];
    if(dir)for(const [key,pair] of Object.entries(dir)){
      if(!own(dest,key))dest[key]=pair[0].map((v,i)=>Math.max(v,pair[1][i]));
    }
  }
  const bands=Array.from({length:o.h},(_,i)=>['day','night','auto'].includes(o.bands?.[i])?o.bands[i]:'day');
  return {d:s.day,h:o.h,series,bands,total};
}
function sliceObservedRow(a,h){
  let pos=false;
  for(let i=0;i<h;i++)if(a[i]>0){pos=true;break;}
  if(!pos)return null;
  const out=new Array(h);
  for(let i=0;i<h;i++)out[i]=a[i];
  return out;
}
function hubObserve(h=Math.floor(acc*24/DAY_MS)){
  const t=R?.tide;
  if(!t?.series||!opsOn()||!t.total||h<1||S.hub.observed?.h>=h)return;
  h=Math.min(24,h);
  omObserveHours(h);
  const series={};
  for(const k of HUB_SERIES){
    const keep=series[k]={},src=t.series[k];
    if(!src)continue;
    for(const key in src){
      if(!journalKey(key))continue;
      const row=sliceObservedRow(src[key],h);
      if(row)keep[key]=row;
    }
  }
  for(const k of HUB_DIR){
    const keep=series[k]={},src=t.series[k];
    if(!src)continue;
    for(const key in src){
      if(!journalKey(key))continue;
      const pair=src[key],r0=pair&&sliceObservedRow(pair[0],h),r1=pair&&sliceObservedRow(pair[1],h);
      if(r0||r1){
        const z=()=>{const out=new Array(h);for(let i=0;i<h;i++)out[i]=0;return out;};
        keep[key]=[r0||z(),r1||z()];
      }
    }
  }
  const bands=S.hub.observed?.bands?.slice(0,h)||[];
  while(bands.length<h)bands.push(t.band||'day');
  S.hub.observed={d:S.day,h,series,bands,total:Array.from(t.total.slice(0,h))};
}
// Called on a fresh result, including in the route worker. Old samples don't
// grant current-day capacity: a repaired port has zero use before it came up.
function hubObserved(t){
  const o=S.hub?.observed;
  if(!o||o.d!==S.day||!t.series)return;
  for(const k of HUB_SERIES){
    const dest=t.series[k]||(t.series[k]={}),src=o.series[k];
    for(const key of Object.keys(src))if(!own(dest,key))dest[key]=new Float64Array(24);
    for(const [id,row] of Object.entries(dest)){
      const old=src[id];
      for(let i=0;i<o.h;i++)row[i]=old?.[i]||0;
    }
  }
  for(const k of HUB_DIR){
    const dest=t.series[k]||={},src=o.series[k]||{},scalar=k.slice(0,-3);
    for(const id of Object.keys(t.series[scalar])){
      const pair=dest[id]||=duplexHours();
      for(let d=0;d<2;d++){
        const row=src[id]?.[d]||o.series[scalar][id];
        for(let i=0;i<o.h;i++)pair[d][i]=row?.[i]||0;
      }
    }
  }
  for(let i=0;i<o.h;i++)t.total[i]=o.total[i];
}
const hubBasis=()=>[S.inc.length,S.links.length,S.hub.market.book.length+S.hub.cn.deals.length+S.biz.length,
  S.links.reduce((n,l)=>n+(linkDown(l)?1:0),0),S.hub.tide.band,S.hub.tide.priority];
function hubForecastClean(s,x){
  if(!x||!journalDay(x.d,s)||!Array.isArray(x.basis)||x.basis.length!==6||!x.basis.every(v=>Number.isFinite(v)||typeof v==='string'&&v.length<20))return null;
  return {d:x.d,peak:Math.max(0,journalValue(x.peak)),basis:x.basis};
}
function hubForecastNote(){
  const f=S.hub?.forecast;
  if(!f||f.d!==S.day||!R?.tide?.total)return '';
  const basis=hubBasis(),old=f.basis;
  const diff=i=>old[i]!==basis[i];
  const why=diff(0)||diff(3)?tr('ops.incident'):diff(1)?tr('ops.topology'):diff(2)?tr('ops.contracts'):diff(4)||diff(5)?tr('ops.dispatch'):tr('ops.demand');
  const actual=Math.max(...R.tide.total);
  return tr('ops.forecast',{expected:fmtG(f.peak),actual:fmtG(actual),why});
}
function hubCloseHours(){
  if(R?.tide)ocnAwardDay(R);
  const h=S.hub;
  hubTransitClose();
  if(histToday()&&R?.tide)duplexDay(R,true);
  // Replace the current day's eight samples if an action changed the remaining
  // hours after the provisional billing pass. Never append a second day.
  if(R?.tide?.ports)for(const [id,row] of Object.entries(R.tide.ports)){
    const hist=h.tide.ports[id];
    if(hist?.[0]===S.day&&row.length===8)
      for(let i=0;i<8;i++)hist[hist.length-8+i]=Math.round(row[i]*1000)/1000;
  }
  if(R?.tide?.mix){
    const tomorrow=opsTideForecast(S.day+1);
    h.forecast={d:S.day+1,peak:Math.max(...tomorrow.total),basis:hubBasis()};
  }
  if(h.market.day===S.day)omCloseHours(R);
  h.observed=null;
}
const HUB_ALERT=new WeakMap();
function hubPeakAlert(){
  if(!opsOn()||!R?.tide?.series)return null;
  if(HUB_ALERT.has(R))return HUB_ALERT.get(R);
  let best=null;
  const forecast=opsTideForecast(S.day+1),seen=new Set();
  for(const l of S.links){
    if(linkDown(l)||!capOf(l))continue;
    const k=edgeKey(l);
    if(seen.has(k))continue;
    seen.add(k);
    const cor=opsCorridorTide(k,forecast);
    if(!cor.cap||!cor.links.length)continue;
    let hours=0,peak=0;
    for(let i=0;i<47;i++){
      const u=cor.curve[i%24]/cor.cap;
      if(u<=.85){hours=peak=0;continue;}
      peak=Math.max(peak,u);
      if(++hours>24)break;
      if(hours>=2&&i-hours<23&&(!best||peak*hours>best.peak*best.hours))best={l:cor.links[0],k,count:cor.count,cap:cor.cap,peakG:cor.peak,peak,from:i-hours+1,hours};
    }
  }
  HUB_ALERT.set(R,best);
  return best;
}
// The morning pass posts a provisional transit bill. Correct only the volume
// delta on unchanged contracts at close, before the rolling window advances.
// Repricing the full portfolio here would charge a new port a day early.
// Paid peers have their own physical meter, never an IPT commit. Keep
// just usage-rated ports in the provisional invoice, keyed to the order.
function hubMeteredPeers(r){
  const peers={};
  for(const p of S.pni)if(netPolAt(p.net,p.city).perG&&pniOn(p)&&!txDark(p.net))
    peers[p.id]=[p.net,p.tier,p.n||1,r.p95Pni[p.id]||0];
  return peers;
}
function hubTransitClose(){
  const h=S.hub,posted=h.posted;
  if(!posted||posted.d!==S.day)return;
  h.posted=null;
  if(!histToday()||!R?.tide)return;
  const before={},after={},ports=[];
  let changed=false;
  for(const t of S.transit){
    const b=posted.ports[t.id];
    if(!b||b[0]!==t.tier||b[1]!== (t.n||1)||b[2]!==txKey(t))continue;
    before[t.id]=b[3];after[t.id]=R.p95[t.id]||0;
    ports.push(t);
    if(Math.abs(b[3]-after[t.id])>.00001)changed=true;
  }
  let peerDelta=0;
  if(posted.peers)for(const p of S.pni){
    const b=posted.peers[p.id];
    if(!b||b[0]!==p.net||b[1]!==p.tier||b[2]!== (p.n||1))continue;
    peerDelta+=pniMo(p,R.p95Pni[p.id]||0)-pniMo(p,b[3]);
  }
  if(!changed&&!peerDelta)return;
  const price=values=>{
    const groups=realEco()?txDeals(values,ports):null;
    let sum=0;
    for(const t of ports){
      const billed=transitMo(t,values[t.id],groups?.[txKey(t)]||null),limit=h.legacy[t.id];
      sum+=hubGrace()&&limit?.tier===t.tier&&limit.n===(t.n||1)?Math.min(limit.fee,billed):billed;
    }
    return sum;
  };
  const delta=price(after)-price(before)+peerDelta,row=S.hist.at(-1);
  S.cash-=delta/monLen(S.day);
  row.cost=Math.round(row.cost+delta);
  row.cash=Math.round(row.cash-delta/monLen(S.day));
}
function hubPosted(s,bill){
  if(bill?.d!==s.day)return null;
  const ports={};
  for(const t of s.transit){
    const b=bill.ports?.[t.id];
    if(Array.isArray(b)&&b[0]===t.tier&&b[1]===(t.n||1)&&typeof b[2]==='string'&&b[2].length<=100&&
        Number.isFinite(b[3])&&b[3]>=0&&b[3]<=PORT[t.tier]?.g*(t.n||1)+1e-5)ports[t.id]=b.slice(0,4);
  }
  const peers={};
  if(bill.peers)for(const p of s.pni){
    const b=bill.peers[p.id];
    if(Array.isArray(b)&&b[0]===p.net&&b[1]===p.tier&&b[2]===(p.n||1)&&
       Number.isFinite(b[3])&&b[3]>=0&&b[3]<=PORT[p.tier]?.g*(p.n||1)+1e-5)peers[p.id]=b.slice(0,4);
  }
  return {d:s.day,ports,peers};
}
