// Trends advance once per simulation day. A shuffled deck is local to the
// save: previews, map redraws, the routing worker and language changes never
// consume the game's random stream. Published dates and parties are binding.
const WORLD_TERMS={
  ai:540,cloud:720,exit:900,cable:1460,games:540,private:900,
  optics:1095,exchange:1460,cup:21,merger:1460
};
const WORLD_KINDS=Object.keys(WORLD_TERMS);
const WORLD_LABEL={
  ai:N_('ops.world.ai'), cloud:N_('ops.world.cloud'), exit:N_('ops.world.exit'),
  cable:N_('ops.world.cable'), games:N_('ops.world.games'), private:N_('ops.world.private'),
  optics:N_('ops.world.optics'), exchange:N_('ops.world.exchange'),
  cup:N_('ops.world.cup'), merger:N_('ops.world.merger')
};
const worldLabel=e=>tr(WORLD_LABEL[e.kind]);
function worldTrendClean(raw,s){
  const d=s.day,epoch=int(raw?.epoch,0,d,d);
  const w={epoch,seed:int(raw?.seed,0,4294967295,hstr(s.asn+'|trends|'+s.home+'|'+epoch)),
    last:int(raw?.last,epoch,d,d),next:int(raw?.next,epoch,d+240,epoch+61),
    count:int(raw?.count,0,1e6,0),live:[],pending:null,history:[]};
  const seen=new Set();
  function read(x,state){
    if(!x||typeof x.kind!=='string'||!own(WORLD_TERMS,x.kind)||!isCity(x.a)||!isCity(x.b)||
      !Number.isInteger(x.n)||x.n<1||x.n>1e6||seen.has(x.n)||
      !Number.isInteger(x.at)||!Number.isInteger(x.issued)||x.issued<epoch||x.issued>d||
      x.at<epoch+91||x.at-x.issued<30||x.at-x.issued>90)return null;
    if((x.kind==='exit'||x.kind==='merger')&&!opsRivalKey(x.target)||
      x.kind==='merger'&&(!opsRivalKey(x.buyer)||x.buyer===x.target))return null;
    const until=x.at+WORLD_TERMS[x.kind];
    if(state==='pending'?x.at<d:state==='live'?x.at>d||until<=d:until>d)return null;
    const e={kind:x.kind,n:x.n,a:x.a,b:x.b,issued:x.issued,at:x.at,until,
      target:opsRivalKey(x.target)?x.target:'',buyer:opsRivalKey(x.buyer)?x.buyer:'',
      moved:int(x.moved,0,1e9,0),listed:x.listed===true};
    seen.add(e.n);w.count=Math.max(w.count,e.n);
    return e;
  }
  w.pending=read(raw?.pending,'pending');
  for(const key of ['live','history'])for(const x of omArray(raw?.[key],16)){
    const e=read(x,key);
    if(e&&!w[key].some(y=>y.kind===e.kind&&key==='live'))w[key].push(e);
  }
  return w;
}

function worldChoices(w){
  // Do not stall the calendar behind an already active multi-year trend
  // or a proposed merger with only one eligible operator left.
  const last=new Map(),salt=w.seed+'|'+Math.floor(w.count/WORLD_KINDS.length)+'|';
  for(const e of w.history)last.set(e.kind,Math.max(last.get(e.kind)||0,e.n));
  return WORLD_KINDS.filter(k=>!w.live.some(e=>e.kind===k))
    .sort((a,b)=>(last.get(a)||0)-(last.get(b)||0)||hstr(salt+a)-hstr(salt+b));
}
function worldPlan(w,kind=worldChoices(w)[0]){
  const n=w.count+1,d=S.day;
  const hash=field=>hstr(w.seed+'|'+n+'|'+field),pick=(list,k)=>list[hash(k)%list.length];
  const eligible=c=>cityOn(c)&&!isNoTransit(c)&&(!cnCity(c)||cnOk());
  const local=Object.keys(S.pops).filter(eligible).sort(),all=CITIES.map(x=>x.id).filter(eligible);
  if(!all.length)return null;
  const focus=local.length&&hash('near')%4!==0?local:all;
  let a=pick(focus,'place'),b=a,target='',buyer='';
  if(kind==='cable'||kind==='private'){
    const ocean=l=>l.km>=2500&&CITY[l.a].cc!==CITY[l.b].cc;
    const list=S.links.filter(l=>eligible(l.a)&&eligible(l.b)&&l.a!==l.b&&
      (kind!=='cable'||l.sub&&ocean(l)));
    if(list.length)({a,b}=pick(list,'lane'));
    else{
      const sea=CABLE_PAIRS.filter(x=>eligible(x.a)&&eligible(x.b)&&ocean(x));
      if(!sea.length)return null;
      ({a,b}=pick(sea,'sea'));
    }
  }else if(kind==='ai'){
    const far=c=>CITY[c].reg!==CITY[a].reg&&cnCity(a)===cnCity(c)&&!noTalk(a,c);
    const other=local.filter(far),backup=local.filter(c=>c!==a&&industryZone(a,c));
    b=pick(other.length?other:backup.length?backup:all.filter(far),'sync')||a;
  }else if(kind==='exchange'){
    const cities=focus.slice().sort((x,y)=>CITY[x].P-CITY[y].P);
    a=b=pick(cities.slice(0,Math.max(1,Math.ceil(cities.length*.65))),'hub');
  }else if(kind==='exit'||kind==='merger'){
    const rivals=opsCompetitors(a,a).filter(x=>!x.down);
    if(rivals.length<2)return null;
    const z=pick(rivals,'target');
    target=z.id;
    if(kind==='merger')buyer=pick(rivals.filter(x=>x.id!==target),'buyer').id;
  }
  const at=d+30+hash('notice')%61;
  return {kind,n,a,b,issued:d,at,until:at+WORLD_TERMS[kind],target,buyer,moved:0,listed:false};
}
const worldActive=()=>opsOn()&&S.hub.world?.live||[];
const worldArea=(e,c)=>CITY[c].reg===CITY[e.a].reg;
const worldTouches=(e,a,b)=>regCont(CITY[e.a].reg)===regCont(CITY[a].reg)||
  regCont(CITY[e.a].reg)===regCont(CITY[b].reg);
function worldTrendCities(){
  if(!opsOn()||!S.hub.world)return [];
  const w=S.hub.world,cities=new Set();
  for(const e of [w.pending,...w.live])if(e){cities.add(e.a);cities.add(e.b);}
  return [...cities];
}
// Keep history immutable. Redirect only the current payment units, never
// yesterday's receipts or the player's contracted Gbps.
function worldRivalUnits(row,rivals){
  const units=(row.units||[]).slice(),[a,b]=row.k.split('|');
  for(const e of worldActive()){
    if(e.until<=S.day||!(e.kind==='merger'||e.kind==='exit'&&worldTouches(e,a,b)))continue;
    const j=row.ids?.indexOf(e.target),moved=units[j]||0;
    if(!moved)continue;
    const weights=units.map((_,i)=>{
      const r=rivals.find(x=>x.i===i&&x.id===row.ids[i]);
      return !r||r.down||j===i?0:e.kind==='merger'?Number(r.id===e.buyer):Math.max(.01,r.fit);
    });
    const allocation=omSplit(moved,weights);
    if(!allocation.some(Boolean))continue;
    units[j]=0;
    for(let i=0;i<units.length;i++)units[i]+=allocation[i];
  }
  return units;
}
function worldTrendRivals(entries,a,b){
  for(const e of worldActive()){
    if(e.until<=S.day||!(e.kind==='merger'||e.kind==='exit'&&worldTouches(e,a,b)))continue;
    const target=entries.find(x=>x.id===e.target);
    if(!target)continue;
    target.down=true;
    if(e.kind==='merger'){
      const owner=entries.find(x=>x.id===e.buyer);
      if(owner)owner.fit+=Math.min(.8,.65*target.fit);
    }
  }
}
function worldDivest(e){
  if(e.listed||!hubUnlocked('group'))return;
  const m=S.hub.ma,prior=m.offers.find(x=>x.source===e.target);
  if(prior&&prior.reason!=='sale'){e.listed=true;return;}
  if(prior)m.offers.splice(m.offers.indexOf(prior),1);
  e.listed=maList(e.target,'exit',null,e.a);
  if(!e.listed&&prior)m.offers.push(prior);
}
function worldActivate(w,e){
  const roster=opsCompetitorRoster(e.a,e.a);
  if(e.kind==='merger'){
    const born=roster.find(x=>x.id===e.buyer),target=roster.find(x=>x.id===e.target);
    if(target&&born){
      // Leave working capital with the acquired operating company. The
      // consolidated bidding budget comes from existing funds.
      const transfer=Math.floor(Math.min(Math.max(0,num(target.balance.cash))*.35,
        Math.max(0,1e10-num(born.balance.cash))));
      if(transfer){target.balance.cash-=transfer;born.balance.cash+=transfer;}
    }
  }
  w.live.unshift(e);
  journalEvent('market',['cup','merger','optics'].includes(e.kind)?null:e.a);
  if(e.kind==='exit'||e.kind==='merger'){
    if(e.kind==='exit')worldDivest(e);
    for(const row of S.hub.market.history[0]?.rows||[]){
      const i=row.ids?.indexOf(e.target);
      if(!(row.units?.[i]>0))continue;
      const current=worldRivalUnits(row,opsCompetitors(...row.k.split('|')));
      e.moved+=Math.max(0,row.units[i]-current[i]);
    }
  }
}
function worldTrendDay(){
  const w=opsOn()&&S.hub.world,d=S.day;
  if(!w||w.last>=d)return;
  w.last=d;
  const expired=w.live.filter(e=>e.until<=d);
  if(expired.length){
    w.history=expired.concat(w.history).slice(0,16);
    w.live=w.live.filter(e=>e.until>d);
  }
  for(const e of w.live)if(e.kind==='exit'&&d-e.at<180&&(d-e.at)%14===0)worldDivest(e);
  if(w.pending&&w.pending.at<=d){
    const e=w.pending;
    w.pending=null;
    if(e.until>d)worldActivate(w,e);
    w.next=d+60+hstr(w.seed+'|pace|'+e.n)%60;
  }
  if(!w.pending&&d>=Math.max(w.next,w.epoch+61)){
    for(const kind of worldChoices(w)){
      w.pending=worldPlan(w,kind);
      if(w.pending)break;
    }
    if(w.pending)w.count++;
    else w.next=d+30;
  }
}

// Spot inventory is repriced. Existing signed rates, quarter guarantees and
// traffic already attributed to the player are not retroactively rewritten.
function worldCorridor(a,b,d){
  let demand=1,supply=1,price=1,mask=0;
  for(const e of worldActive()){
    if(d<e.at||d>=e.until)continue;
    const near=worldArea(e,a)||worldArea(e,b),pair=samePair(e,a,b);
    const before=demand+supply+price;
    if(e.kind==='cable'&&pair){supply*=1.38;price*=.86;}
    if(e.kind==='private'&&pair)demand*=.68;
    if(e.kind==='exit'&&worldTouches(e,a,b))supply*=.88;
    if(e.kind==='merger')supply*=.96;
    if(e.kind==='ai'&&near)demand*=pair?1.52:1.16;
    if(e.kind==='cloud'&&near)demand*=1.14;
    if(e.kind==='exchange'&&(e.a===a||e.a===b))demand*=1.21;
    if(e.kind==='cup'||e.kind==='games'&&near)demand*=1.09;
    if(before!==demand+supply+price)mask|=1<<WORLD_KINDS.indexOf(e.kind);
  }
  return {demand,supply,price,mask};
}
function worldSector(t,area,k){
  let growth=1;
  for(const e of worldActive()){
    if(S.day>=e.until)continue;
    const near=CITY[e.a].reg===area;
    if(near&&e.kind==='ai'&&t==='ai')growth*=1.52;
    if(near&&e.kind==='cloud'&&t==='cloud')growth*=1.35;
    if(near&&e.kind==='games'&&t==='game')growth*=1.45;
    if(e.kind==='private'&&rvEk(e.a,e.b)===k&&['video','short_video'].includes(t))growth*=.65;
    if(e.kind==='cup'&&(t==='game'||t==='live'))growth*=1.22;
  }
  return growth;
}
const worldSensitive=(t,area)=>t==='game'&&worldActive().some(e=>e.until>S.day&&
  (e.kind==='cup'||e.kind==='games'&&CITY[e.a].reg===area));
const worldPull=c=>worldActive().some(e=>e.kind==='exchange'&&e.a===c&&e.until>S.day)?.32:0;
// Organic increases require existing end users or tenants. Build one numeric
// column and an hourly mix before the packet loop. No empty-POP dividends.
function worldTrendDemand(r){
  const events=worldActive().filter(e=>e.until>S.day&&['ai','cloud','games','cup'].includes(e.kind));
  if(!events.length)return null;
  const work=new Float64Array(CITIES.length);
  r.worldDemand=[];
  for(const c in S.pops){
    if(!popUp(c)||cnCity(c)&&!cnOk())continue;
    const mix=r.tide.mix[c]||(r.tide.mix[c]={});
    const base=(S.pops[c].bb?.d||0)+Object.values(mix).reduce((n,g)=>n+g,0);
    if(!(base>0))continue;
    for(const e of events){
      if(e.kind!=='cup'&&!worldArea(e,c))continue;
      const kind=e.kind==='ai'?'infer':e.kind==='cloud'?'office':e.kind==='cup'?'live':'game';
      const f=e.kind==='cup'?.24:e.kind==='games'?.12:e.kind==='ai'?.16:.1;
      const g=Math.min(200,base*f*(c===e.a&&e.kind!=='cup'?1.5:1));
      mix[kind]=(mix[kind]||0)+g;
      work[CIDX[c]]+=g;r.worldDemand.push({c,kind,g});
    }
  }
  return work;
}
function worldTrendFlows(){
  const rows=[];
  for(const e of worldActive())if(e.kind==='ai'&&S.day<e.until&&hubCanRun(e.a,e.b,'compute')&&!noTalk(e.a,e.b)){
    let base=(S.pops[e.a].bb?.d||0)+(S.pops[e.b].bb?.d||0);
    for(const x of S.hub.industry.firms)if(x.c===e.a||x.c===e.b)base+=x.base+x.extra;
    for(const x of S.hub.group.units)if(x.k==='compute'&&(x.a===e.a||x.b===e.a))base+=x.g;
    const bw=Math.min(200,Math.floor(.2*base));
    if(bw>0)rows.push({a:e.a,b:e.b,id:'worldAI'+e.n,bw,kind:'ai',name:worldLabel(e)});
  }
  return rows;
}
function worldTrendFinance(r){
  const rows=r.worldDetail=[];
  let income=0,cost=0;
  function book(row){
    if(!row.cost&&!row.income)return;
    rows.push(row);income+=row.income;cost+=row.cost;
  }
  for(const {c,kind,g} of r.worldDemand||[]){
    const fast=kind==='live'||kind==='game',q=sfBiz(r,c);
    const quality=fast?Math.min(q,clamp(1-2*(1-(r.latF?.[c]??1)),0,1)):q;
    const paid=r.citySrv[c]>0?Math.max(0,Math.round(g*(fast?93:76)*quality)):0;
    book({c,income:paid,cost:Math.round(g*18)});
  }
  for(const e of worldActive()){
    if(e.until<=S.day)continue;
    if(e.kind==='ai'){
      const id='worldAI'+e.n,asked=r.hubBw?.[id]||0;
      if(asked){
        const g=asked/opsTideScale(e.a,'ai');
        book({c:e.a,income:Math.round(g*94*opsDelivered(r,id)),cost:Math.round(g*17)});
      }
    }
    if(e.kind==='cloud'||e.kind==='optics'){
      const step=clamp((S.day-e.at+1)/30,0,1);
      if(e.kind==='cloud'){
        for(const c in S.pops)if(worldArea(e,c)){
          const rent=popMo(c)+cageMo(S.pops[c].routers);
          book({c,income:0,cost:Math.round(rent*step*(c===e.a?.12:.04))});
        }
      }else{
        const amps=sysAmpMo(S.day);
        for(const l of S.links){
          if(!l.own||l.kind!=='df'||l.ready>S.day||l.seat||l.fwv||(l.day||0)>e.at)continue;
          const z=S.hub.tech.lines['$'+l.id];
          if(techSdm(l)||!l.sub&&z?.key===edgeKey(l)&&z.optic&&z.optic===l.sys)continue;
          const fee=amps.get(l)??(ampCount(l.km)*AMP_MO*(l.sub?1:hutX(l)));
          book({id:l.id,income:0,cost:Math.round(fee*step*.12)});
        }
      }
    }
  }
  return {income,cost};
}
