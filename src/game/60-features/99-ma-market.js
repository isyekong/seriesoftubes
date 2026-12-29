// A listing is a dated snapshot. The signed portfolio, including unexpired
// obligations, survives a roster replacement or a change of career.
const MA_MODES=['full','plant','clients'];
const maId=k=>typeof k==='string'&&/^ma[1-9]\d{0,8}$/.test(k);
const maName=n=>typeof n==='string'?n.replace(/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,80):'';
function maCustomerName(name,h,c){
  const label=maName(name);
  // Early listings read the legacy English column for two new sectors.
  // Keep actual seller names and repair only their empty placeholders.
  if(label&&label!=='null · '+c.toUpperCase())return label;
  return maName(omName(OM_CLIENTS[h%OM_CLIENTS.length][0])+' · '+c.toUpperCase());
}
function maClean(raw,s){
  const d=s.day,out={offers:[],deals:[],history:[],listed:int(raw?.listed,-1,d,-1),next:int(raw?.next,0,d+730,d),counter:int(raw?.counter,0,1e8,0)};
  const date=n=>int(n,0,d,0),seen=new Set();
  for(const closed of [true,false])for(const z of hubList(closed?raw?.deals:raw?.offers,closed?48:12)){
    if(!z||!maId(z.id)||seen.has(z.id)||!opsRivalKey(z.source)||!isCity(z.home)||!own(HUB_UNITS,z.k)||
      !['bust','exit','sale'].includes(z.reason)||closed&&!MA_MODES.includes(z.mode))continue;
    const p={id:z.id,source:z.source,reason:z.reason,k:z.k,home:z.home,from:date(z.from),
      until:int(z.until,0,d+90,0),debt:omNum(z.debt,1e12),rows:[]};
    if(Number.isInteger(z.w)&&z.w>=0&&z.w<=2)p.w=z.w;
    if(closed)Object.assign(p,{start:date(z.start),mode:z.mode,price:omNum(z.price,1e12),
      share:clamp(num(z.share,1),.01,1),cash:clamp(num(z.cash),-1e14,1e14)});
    for(const y of hubList(z.rows,6)){
      if(!y||!hubPair(y.c,p.home)||p.rows.some(x=>x.c===y.c)||!hubSizes.includes(y.g)||
        ![10,100,400,800].includes(y.cap)||y.g>y.cap)continue;
      const x={c:y.c,g:y.g,cap:y.cap,rate:omNum(y.rate,1e8),rent:omNum(y.rent,1e8),
        term:int(y.term,0,d+3650,0),end:int(y.end,0,d+3650,0),life:int(y.life,0,180,0),
        sea:y.sea===true,build:int(y.build,0,d+3650,0),cc:CITY[y.c].cc,book:omNum(y.book,1e10),
        name:maCustomerName(y.name,hstr(s.asn+'|'+p.id+'|'+y.c),y.c),duplicate:y.duplicate===true,risk:y.risk===true};
      if(closed){maPlantClean(p,x,y,s);maBatchClean(p,x,y,s);}
      p.rows.push(x);
    }
    if(!p.rows.length)continue;
    seen.add(p.id);out.counter=Math.max(out.counter,+p.id.slice(2));
    if(closed)maIntegrationClean(p,z,s);
    (closed?out.deals:out.offers).push(p);
  }
  for(const h of hubList(raw?.history,64))if(h&&maId(h.id)&&opsRivalKey(h.source)&&isCity(h.home))
    out.history.push({id:h.id,d:date(h.d),home:h.home,source:h.source,buyer:opsRivalKey(h.buyer)?h.buyer:null,
      price:omNum(h.price,1e12),mode:MA_MODES.includes(h.mode)?h.mode:'pass',kept:int(h.kept,0,6,0),cash:clamp(num(h.cash),-1e14,1e14)});
  maReconcile(s,out);
  return out;
}
const maOffers=()=>opsOn()&&hubUnlocked('group')?S.hub.ma.offers.filter(p=>p.until>S.day):[];
const maGet=id=>S.hub.ma.deals.find(p=>p.id===id);
function maQuote(p,mode){
  const plant=mode!=='clients',book=p.rows.reduce((n,x)=>n+x.book,0);
  const sales=p.rows.reduce((n,x)=>n+Math.max(0,x.rate)*clamp((x.end-S.day)/30,0,6),0);
  const debt=plant?Math.round(p.debt*(mode==='full'?1:.65)):0;
  const value=(plant?book:0)+(mode==='plant'?0:sales);
  const price=Math.round(Math.max(.48*value,value*(p.reason==='bust'?.76:.92)-debt*.8));
  const q=maEstimate({...p,mode,debt,price},mode),net=S.cash-price;
  return {...q,price,debt,payment:q.debt,keep:net+q.keep,trim:net+q.trim,exit:net+q.exit};
}
// Prefer the seller's busiest junction. In a regional carve-out, include the
// buyer's overlapping corridors and a new destination, not only parallel spans.
function maFootprint(source,k,original,focus){
  const isp=source.startsWith('isp:'),net=source.startsWith('net:')&&NET[source.slice(4)];
  const live=original?.l||[],sites=original?.cities||net?.pops||[];
  const anchor=new Map(),score=c=>(S.pops[c]?3:0)+(c===S.home?1:0);
  for(const l of live)for(const c of [l.a,l.b])anchor.set(c,(anchor.get(c)||score(c))+3);
  const own=Object.keys(S.pops).filter(c=>!cnCity(c)||cnOk());
  for(const c of [...own,...sites])if(!anchor.has(c))anchor.set(c,score(c)+(sites.includes(c)?1:0));
  // Some markets have a single permitted cloud region. In that case
  // offer a complete residential pair in the nearest eligible market.
  if(k==='compute'){
    const groups=new Map();
    for(const b of CITIES)if(hsSite(b.id)&&cityOn(b.id)&&(!b.cn||cnOk())){
      if(!groups.has(b.cc))groups.set(b.cc,[]);
      groups.get(b.cc).push(b.id);
    }
    const pairs=[...groups.values()].filter(v=>v.length>1).flat().sort((a,b)=>kmBetween(S.home,a)-kmBetween(S.home,b));
    for(const c of pairs)if(!anchor.has(c))anchor.set(c,0);
  }
  if(isCity(focus)){
    for(const c of anchor.keys())if(regCont(CITY[c].reg)!==regCont(CITY[focus].reg))anchor.delete(c);
    if(k!=='compute'||hsSite(focus))anchor.set(focus,(anchor.get(focus)||0)+30);
  }
  let best=null;
  for(const [a] of [...anchor].sort((x,y)=>y[1]-x[1]).slice(0,8)){
    if(cnCity(a)&&!cnOk())continue;
    const region=CITY[a].reg;
    const rows=[],edges=live.filter(l=>l.a===a||l.b===a),old=edges.map(l=>l.a===a?l.b:l.a);
    const near=CITIES.filter(b=>b.reg===region&&b.id!==a&&(k!=='compute'||CITY[a].cc===b.cc&&hsSite(b.id))).map(b=>b.id)
      .sort((b,c)=>kmBetween(a,b)-kmBetween(a,c)).slice(0,16);
    const local=sites.filter(c=>CITY[c]?.reg===region);
    const pairs=[...new Set([...old,...own.slice(0,3),...local,...own,...near,...sites])].filter(c=>c!==a&&(!cnCity(c)||cnOk())&&
      (k!=='compute'||CITY[a].cc===CITY[c].cc));
    // Focus wholesale purchases on landing rights and construction in progress.
    if(k==='glass')pairs.sort((b,c)=>Number(old.includes(c))-Number(old.includes(b))||Number(isSub(a,c))-Number(isSub(a,b)));
    for(const c of pairs){
      const r=maPlantRoute(a,c);if(!r)continue;
      const l=edges.find(y=>y.a===c||y.b===c);
      if(isp&&original?.l.length&&old.length&&!l&&rows.length>=2)continue;
      if(isp&&S.rv.fs&&samePair(S.rv.fs,a,c)&&S.rv.r[S.rv.fs.w]===original)continue;
      rows.push({c,r,l});
      if(rows.length===4)break;
    }
    const fit=rows.length+rows.filter(x=>x.l).length*5+(S.pops[a]?1:0);
    if(rows.length&&(!best||fit>best.fit))best={home:a,rows,fit};
    if(rows.length>=3&&(rows.some(x=>x.l)||!live.length))break;
  }
  return best;
}
function maList(source,reason='sale',B=null,focus=null){
  if(!opsOn()||!hubUnlocked('group')||!opsRivalKey(source))return false;
  const m=S.hub.ma,d=S.day,k=hubMainUnit();
  if(m.offers.length>=12||m.offers.some(p=>p.source===source))return false;
  const rival=source.startsWith('isp:')&&S.rv?.r.find(x=>'isp:'+x.k===source);
  const plan=maFootprint(source,k,rival,focus);
  if(!plan)return false;
  const id='ma'+(++m.counter),a=plan.home;
  const p={id,source,reason,k,home:a,from:d,until:B?.until||d+60,rows:[],debt:0};
  if(rival)p.w=S.rv.r.indexOf(rival);
  const prev=B?.L?.slice()||[];
  for(const [i,{c,r,l}] of plan.rows.entries()){
    const h=hstr(S.asn+'|'+id+'|'+c),duplicate=S.links.some(y=>samePair(y,a,c));
    const old=prev.splice(Math.max(0,prev.findIndex(y=>y.c===c)),1)[0];
    const target=old?(old.bw<=10?10:old.bw<=100?100:old.bw<=400?400:800):k==='glass'?800:i===0?100:i===1?400:100;
    const cap=r.sub?Math.min(target,LT[subMaxTier(r.km)].g):target;
    const g=hubTier(old?Math.max(10,old.bw):cap*(i%2?.65:.45),cap);
    const rate=Math.round(old?old.rate*Math.min(old.bw,g):g*hubUnitPrice(a,c,k)*(.75+(h%30)/100));
    const build=l?l.d>d?l.d:0:k==='glass'&&i===plan.rows.length-1?d+24+h%45:0;
    const life=build?96:4+h%32,book=Math.round(cap*(80+Math.sqrt(r.km)*13)*(r.sub?2:1)*(1+life/120));
    const rent=Math.round(Math.max(300,rate*(duplicate?.82:.36)+(life<12?book/25:book/75)));
    p.debt+=Math.round(book*(reason==='bust'?.78:reason==='exit'?.55:.27));
    p.rows.push({c,g,cap,rate,rent,term:d+30+h%240,end:d+(i===2?65:210+h%730),life,sea:!!r.sub,build,cc:CITY[c].cc,book,
      name:maCustomerName(old?.name,h,c),duplicate,risk:false});
  }
  for(const x of p.rows)x.risk=x.sea&&(p.rows.some(y=>y!==x&&y.sea)||S.links.some(l=>l.sub&&(l.a===a||l.b===a||l.a===x.c||l.b===x.c)));
  m.offers.push(p);
  return true;
}
function maFromBust(B){
  if(!opsOn()||!hubUnlocked('group'))return false;
  const source='isp:'+S.rv.r[B.w].k;
  S.hub.ma.offers=S.hub.ma.offers.filter(p=>p.source!==source);
  if(!maList(source,'bust',B))return false;
  // Liquidation took the estate into escrow. The old customer-only dialog
  // must never sell the same accounts a second time.
  S.rv.bust=B;rvBustEnd(true,true);return true;
}
function maRecord(p,buyer){
  const h=S.hub.ma.history;
  h.unshift({id:p.id,d:S.day,source:p.source,home:p.home,mode:p.mode||'pass',buyer,price:p.price||0,kept:p.kept||0,cash:p.cash||0});
  h.length=Math.min(h.length,64);
}
function maTransfer(p,buyer){
  const m=S.hub.ma;
  m.offers.splice(m.offers.indexOf(p),1);
  const seller=opsCompetitors(p.home).find(v=>v.id===p.source);
  if(seller&&!seller.balance.out&&p.reason!=='bust'){
    const x=seller.balance;
    x.cash+=p.price;
    if(seller.id.startsWith('isp:')){
      if(p.mode!=='clients')x.l=x.l.filter(l=>!p.rows.some(y=>samePair(l,p.home,y.c)));
      if(p.mode!=='plant')x.n=Math.max(0,x.n-p.rows.length);
      RVE.S=null;rvBbDirty();
    }
  }
  if(buyer){
    const x=buyer.balance;
    x.cash-=p.price;
    if(buyer.id.startsWith('isp:')){
      x.n+=p.rows.length;
      for(const y of p.rows){
        rvLinkAdd(x,p.home,y.c,y.sea?'sub':'df',Math.max(S.day,y.build));
        for(const c of [p.home,y.c])if(!x.cities.includes(c))x.cities.push(c);
      }
      RVE.S=null;rvBbDirty();
    }
  }
  if(p.mode!=='pass'||buyer)maRecord(p,buyer?.id||null);
}
function maPass(p){
  const q=maQuote(p,'full'),bids=opsCompetitors(p.home).filter(x=>x.id!==p.source&&!x.down&&!x.balance.out)
    .map(x=>({x,bid:Math.round(Math.min(x.balance.cash*.25,q.price*clamp(.55+x.fit*.32,.52,1.25)))}))
    .filter(y=>y.bid>0).sort((a,b)=>b.bid-a.bid);
  const winner=bids[0];
  p.price=winner?.bid||0;p.mode='pass';
  if(!winner&&p.reason!=='bust'){
    S.hub.ma.offers.splice(S.hub.ma.offers.indexOf(p),1);maRecord(p,null);return;
  }
  maTransfer(p,winner?.x);
  if(!winner)maRecord(p,null);
}
function maBuy(p,mode,price,share=1){
  const m=S.hub.ma;
  if(!MA_MODES.includes(mode)||!maOffers().includes(p)||m.deals.length>=48||chFrozen()||
    !Number.isFinite(share)||share<=0||share>1)return false;
  const q=maQuote(p,mode);
  if(price!==q.price||S.cash<price)return false;
  const z={...p,rows:p.rows.map(x=>({...x})),mode,start:S.day,debt:q.debt,share,price,cash:-price};
  if(!maInstall(z))return false;
  maBegin(z);S.cash-=price;
  p.price=price;p.mode=mode;
  maTransfer(p,null);m.deals.push(z);
  hubEvent('merge',p.home);
  return true;
}
function maAct(action,d){
  if(['maShow','maChoose','maInspect','maLayer'].includes(action))return maUIAct(action,d);
  if(chFrozen())return false;
  if(action==='maBuy'||action==='maPass'){
    const p=maOffers().find(x=>x.id===d.id);if(!p)return false;
    if(action==='maBuy')return maBuy(p,d.mode,d.price);
    maPass(p);return true;
  }
  return maBatchAct(action,d);
}
function maRefresh(){
  if(!hubUnlocked('group'))return;
  const m=S.hub.ma,v=S.hub.market.divest;
  if(v&&S.day<v.until&&v.from!==m.listed){
    const id=opsRivalKey(v.id)?v.id:'net:'+v.id;
    m.offers=m.offers.filter(p=>p.source!==id||p.reason!=='sale');
    if(maList(id,'exit'))m.listed=v.from;
  }
  if(S.day<m.next)return;
  const pool=opsCompetitors().filter(x=>!x.down&&!x.balance.out);
  const start=m.counter;
  for(let i=0;i<pool.length&&m.offers.length<2;i++)maList(pool[(start+i)%pool.length].id);
  m.next=S.day+180+hstr(S.asn+'|'+S.day)%160;
}
function maDay(r){
  const m=S.hub.ma;
  for(const p of m.offers.slice())if(S.day>=p.until)maPass(p);
  for(const p of m.deals){
    maPlantDay(p,r);maIntegrate(p,r);
    if(p.done){
      const h=m.history.find(x=>x.id===p.id);
      if(h){h.kept=p.kept;h.cash=p.cash;}
    }
  }
  m.deals=m.deals.filter(p=>!p.done||p.debt>0||p.rows.some(x=>!x.removed&&p.mode!=='clients'||x.keep&&x.end>S.day||maLease(p,x)>0));
  maRefresh();
}
