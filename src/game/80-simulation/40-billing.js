// The last 29 days plus today. Once dayTick() has written today into t.hist (S.hist then ends on today too), that
// sample is today's own: leave it out, or every recompute later that day counts today twice and drops a day.
const histToday=()=>{const H=S.hist,l=H&&H[H.length-1];return !!l&&l.d===S.day;};
// Keep the legacy scalar daily maxima for charts. Each meter stores
// [last day, samples per day, RX[], TX[]]. The current day is replaceable:
// pausing, resizing a port or loading a save cannot advance the window.
function duplexEachPort(s,visit){
  for(const t of s.transit)visit('T',t.id,t,true);
  for(const p of s.pni)visit('Pni',p.id,null,!!(NET[p.net]&&netPolAt(NET[p.net],p.city).perG>0));
  for(const c in s.ixp)visit('Ix',c,null,false);
}
function packSeriesRuns(arr){
  if(!Array.isArray(arr)||!arr.length)return arr;
  let out='',prev=arr[0],run=1;
  for(let i=1;i<arr.length;i++){
    if(Object.is(arr[i],prev)){run++;continue;}
    out+=(out?',':'')+prev+(run>1?'*'+run:'');
    prev=arr[i];run=1;
  }
  return out+(out?',':'')+prev+(run>1?'*'+run:'');
}
function unpackSeriesRuns(raw,maxLen=240){
  if(Array.isArray(raw))return raw.slice();
  if(typeof raw!=='string'||!raw||raw.length>maxLen*28)return null;
  const out=[];
  for(const tok of raw.split(',')){
    const star=tok.indexOf('*'),v=Number(star<0?tok:tok.slice(0,star)),n=star<0?1:Number(tok.slice(star+1));
    if(!Number.isFinite(v)||!Number.isInteger(n)||n<1||out.length+n>maxLen)return null;
    for(let i=0;i<n;i++)out.push(v);
  }
  return out;
}
function packMeterDir(m){
  if(!m||typeof m!=='object')return m;
  const out={};
  for(const [k,a] of Object.entries(m)){
    if(!Array.isArray(a)||a.length!==4||!Array.isArray(a[2])||!Array.isArray(a[3])){out[k]=a;continue;}
    const rx=packSeriesRuns(a[2]),tx=packSeriesRuns(a[3]),zero='0*'+a[2].length;
    out[k]=a[2].length===a[3].length&&rx===zero&&tx===zero?[a[0],a[1],a[2].length]:[a[0],a[1],rx,tx];
  }
  return out;
}
function duplexDownsampleDay(arr){
  const days=arr.length/8,out=new Array(days);
  for(let i=0;i<days;i++){
    const slice=Float64Array.from(arr.slice(i*8,i*8+8)).sort();
    out[i]=Math.round((slice[Math.max(0,Math.ceil(.95*slice.length)-1)]||0)*10)/10;
  }
  return out;
}
function duplexMeterClean(s){
  const clean={};
  duplexEachPort(s,(kind,id,_,billed)=>{
    const key=kind+':'+id,a=s.meterDir?.[key];
    if(!Array.isArray(a)||(a.length!==4&&a.length!==3)||![s.day,s.day-1].includes(a[0])||![1,8].includes(a[1]))return;
    const step=a[1],max=30*step;
    if(a.length===3){
      const n=a[2];
      if(!Number.isInteger(n)||n<=0||n>max||n%step!==0)return;
      const len=!billed&&step===8?n/8:n;
      clean[key]=[a[0],!billed?1:step,Array(len).fill(0),Array(len).fill(0)];
      return;
    }
    const rx=unpackSeriesRuns(a[2],max),tx=unpackSeriesRuns(a[3],max);
    const ok=v=>Array.isArray(v)&&v.length>0&&v.length<=max&&v.length%step===0&&v.every(x=>Number.isFinite(x)&&x>=0&&x<1e10);
    if(!ok(rx)||!ok(tx)||rx.length!==tx.length)return;
    clean[key]=!billed&&step===8?[a[0],1,duplexDownsampleDay(rx),duplexDownsampleDay(tx)]:[a[0],step,rx,tx];
  });
  return clean;
}
function duplexSamples(r,kind,id,billed=true){
  const a=r.tide?.series?.['use'+kind+'Dir']?.[id];
  if(r.tide){
    if(!billed){
      if(!a)return [[0],[0]];
      return a.map(row=>[opsTideP95(duplexSample(row))]);
    }
    if(!a)return [Array(8).fill(0),Array(8).fill(0)];
    return kind==='T'?r.tide.portsDir['$'+id]:a.map(duplexSample);
  }
  const p=r['use'+kind+'Dir'][id];
  return [[p?.[0]||0],[p?.[1]||0]];
}
function duplexDay(r,closing){
  const keep={};
  duplexEachPort(S,(kind,id,t,billed)=>{
    const key=kind+':'+id,old=S.meterDir?.[key];
    // Ports bought after the morning settlement start tomorrow.
    if(closing&&old?.[0]!==S.day)return;
    const pair=duplexSamples(r,kind,id,billed),step=pair[0].length,scale=billed?1000:10;
    const a=keep[key]=[S.day,step,[],[]];
    for(let d=0;d<2;d++){
      if(old?.[1]===step&&old[0]>=S.day-1){
        const past=old[2+d],end=past.length-(old[0]===S.day?step:0);
        a[2+d]=past.slice(Math.max(0,end-29*step),end);
      }
      for(const x of pair[d])a[2+d].push(Math.round(x*scale)/scale);
    }
    if(closing&&t?.hist?.length)t.hist[t.hist.length-1]=Math.max(...pair[0],...pair[1]);
  });
  S.meterDir=keep;
}
// Never take P95 of a series of maxima. Scalar samples predating duplex
// stand for the same observation in each direction, at their original time.
function duplexP95(pair,a,t,today){
  const step=pair[0].length,legacy=t?.hist||[],n=Math.max(0,legacy.length-(today?1:0));
  const end=a?.[1]===step&&a[0]>=S.day-1?a[2].length-(a[0]===S.day?step:0):0;
  const days=Math.min(29,t?n:end/step),past=step===8&&t?S.hub?.tide.ports['$'+t.id]:null;
  if(!days)return Math.max(...pair[0],...pair[1]);
  let charge=0;
  const v=new Float64Array((days+1)*step);
  for(let d=0;d<2;d++){
    v.set(pair[d]);
    for(let i=1;i<=days;i++){
      const offset=end-i*step,j=past?past.length-(past[0]-S.day+i+1)*8:-1;
      if(offset>=0)for(let h=0;h<step;h++)v[i*step+h]=a[d+2][offset+h];
      else if(j>=1&&j+8<=past.length)for(let h=0;h<8;h++)v[8*i+h]=past[j+h];
      else v.fill(legacy[n-i]||0,i*step,(i+1)*step);
    }
    charge=Math.max(charge,v.sort()[Math.ceil(.95*v.length)-1]);
  }
  return charge;
}
function duplexBilling(r){
  const today=histToday();
  duplexEachPort(S,(kind,id,t,billed)=>{
    const a=S.meterDir?.[kind+':'+id],pair=duplexSamples(r,kind,id,billed);
    r[kind==='T'?'p95':'p95'+kind][id]=duplexP95(pair,a,t,today);
  });
}
const gulfPair=(a,b)=>!!((CITY[a].qa&&(CITY[b].gcc||CITY[b].uae))||(CITY[b].qa&&(CITY[a].gcc||CITY[a].uae)));
// A link a closed border has taken dark ('runet', 'gulf' or ''): no repair for it, so the panels name it instead (#329).
const borderShut=l=>S.ev.runet>S.day&&ruCity(l.a)!==ruCity(l.b)?'runet':S.ev.gulf>S.day&&gulfPair(l.a,l.b)?'gulf':'';
function linkDown(l){if(l.kind==='lp')return lpDown(l);return l.cut>S.day||!!l.ma&&l.ready>S.day||!!borderShut(l)||(l.kind==='vxc'&&!!S.ev.fab&&S.ev.fab[l.prov]>S.day)||(l.kind==='df'&&!dfOn(l))||(l.kind==='spec'&&!rsOn(l));}
function remoteCities(){return [...new Set(S.links.filter(l=>l.kind==='vxc').flatMap(l=>[l.a,l.b]))].filter(c=>!S.pops[c]);}
function nniUsed(c,prov){return S.links.filter(l=>l.kind==='vxc'&&l.prov===prov&&(l.a===c||l.b===c)).reduce((a,l)=>a+VXC[l.vt].g,0)+S.biz.filter(b=>BIZ_T[b.type].nni&&b.prov===prov&&b.city===c).reduce((a,b)=>a+b.bw,0);}
/* Transit contracts (Real economics; otherwise there are none and each port bills alone): every port with one carrier is one contract (the premium crossing is a product of its own). Its
   volume is the sum of its ports' 95th percentiles, its price per Gbps falls with that volume (txVol), and its commit is
   a fifth of its biggest port: a contract below it pays the rest on that port. So a second port with a carrier you
   already buy from costs its port fee and its own traffic, as with real multi-site contracts. Of equally big ports the
   cheapest per Gbps holds the commit, then the lowest id, whichever was bought first. */
const txKey=t=>t.net+(premOn(t)?'+':'');
const txPer=t=>transitPerG(NET[t.net],t.city,premOn(t))*tmX(t),txHolds=(a,b)=>{const d=txPer(a)-txPer(b);return d?d<0:a.id<b.id;};
// The contracts these ports make at 95th percentiles q (port id → Gbps): volume, price factor, the port holding the commit.
function txDeals(q,ts=S.transit){const K={},B={};for(const t of ts){const k=txKey(t),c=K[k]||(K[k]={q:0,vd:1,big:null,cm:0,qs:{}}),cm=PORT[t.tier].g*(t.n||1)*0.2,v=q[t.id]||0;c.q+=v;c.qs[t.id]=v;if(cm>c.cm||cm===c.cm&&txHolds(t,B[k])){c.cm=cm;c.big=t.id;B[k]=t;}}
  for(const k in K)K[k].vd=txVol(Math.max(K[k].q,K[k].cm));return K;}
// The contract a port is part of: this month's, or none before compute() has run (the port then stands alone).
const txDeal=t=>(R&&R.txc&&R.txc[txKey(t)])||null;
/* Monthly price of one connection at q Gbps (95th percentile); compute() sums these, the connections overview lists
   them. What the bill would be with other traffic or other ports is txSaved()'s and txBill()'s to say: in Real economics a
   change re-prices the whole contract, and transitMo() alone would keep this month's price. A longer term is cheaper a month (tmX, 60-features/37-supplier-terms.js), on the port and the traffic, not the add-ons. */
function transitMo(t,q,c=txDeal(t)){const n=t.n||1;let b=q,vd;
  if(c&&t.id in c.qs){vd=c.vd;if(c.big===t.id)b=Math.max(q,c.cm-(c.q-c.qs[t.id]));}else{b=Math.max(q,PORT[t.tier].g*n*0.2);vd=txVol(b);}
  return (b*vd*transitPerG(NET[t.net],t.city,premOn(t))*S.priceMul+PORT[t.tier].tmo*n)*tmX(t)+(t.clean?cleanMo(t):0)+krFee(t,q);}
// Real economics: what these ports would bill together at 95th percentiles q, with their contracts priced afresh; without
// q, their committed bill, before any traffic.
const txBill=(ts,q={})=>{const K=txDeals(q,ts);return ts.reduce((a,t)=>a+transitMo(t,q[t.id]||0,K[txKey(t)]),0);};
/* What the transit bill drops by when ports lose traffic, all at once: L lists [port, its 95th percentile now, Gbps less].
   In Real economics less volume makes the rest of the contract dearer, so the contracts touched are priced before and after. */
function txSaved(L){if(!realEco()){let v=0;for(const [t,q,x] of L)v+=transitMo(t,q)-transitMo(t,Math.max(0,q-x));return v;}
  if(!L.length)return 0;const K=new Set(L.map(([t])=>txKey(t))),ts=S.transit.filter(t=>K.has(txKey(t))),a={},b={};
  for(const t of ts)a[t.id]=b[t.id]=R.p95[t.id]||0;for(const [t,q,x] of L){a[t.id]=q;b[t.id]=Math.max(0,q-x);}
  return txBill(ts,a)-txBill(ts,b);}
// Sender pays (Gangnam Style Peering): on top of the price, every Gbps delivered into Korea (95th percentile).
const krFee=(t,q)=>CITY[t.city].kr&&scnRule('sender')?Math.round(q*KR_FEE):0;
function pniMo(p,use){if(!pniOn(p)||txDark(p.net))return 0;// dark in a Wholesale dispute: not billed (48-peering-disputes.js)
  const N=NET[p.net],P=netPolAt(N,p.city),m=pniPortUnitMo(p.tier,p.city,p.g1)*(p.n||1)+(P.pol==='paid'&&!paidFree(N,p.city)?P.paidFee:0)+(P.perG?Math.round(P.perG*use):0);
  return p.sh&&txOn()?Math.round(m*(1-p.sh)):m;}// Wholesale: the network that asked for it pays its share (46-net-asks.js)
function ixMo(c){if(S.myIx[c]){const d=myIxDpiTier(c),dpiMo=d!==null&&d>=0?CN_DPI_TIERS[d].mo:0;return Math.round(myFabMo(c)*(0.5+0.5*((S.ixSite||{})[c]||'a').length))+dpiMo;}return ixPortMo(c,S.ixp[c])*((S.ixn||{})[c]||1)+dkAddonMo(c);}
function nniPort(c,prov){return (S.nni||[]).find(x=>x.city===c&&x.prov===prov);}
// What a fabric port can book: its speed times its members, a LAG at 95% like every bundle (lagCap).
function nniCap(pt){return pt&&NNI[pt.tier]?lagCap(NNI[pt.tier].g,pt.n):0;}
const nniMo=x=>NNI[x.tier]?NNI[x.tier].mo*(x.n||1):0;
// Revenue subject to lender and equity shares, shared by bills and the cash forecast.
const revenueShareBase=v=>(v.eyeballs||0)+(v.business||0)+(v.ix||0)+(v.pf||0)+(v.orbit||0)+(v.hub||0);
function repayCost(l,B){return B.equity?Math.round(l.amount*3):Math.round(Math.max(l.bal,B.crypto&&l.got?l.got:0)*1.02);}
