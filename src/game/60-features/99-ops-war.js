// A campaign has one treasury and up to three advertised corridors. The
// headline mirrors the first offer for saves/UI that predate multiple fronts.
const OM_RESPONSES=['match','retain','protect','lock','build','exit'];
function omWarClean(s,m){
  const w=m?.war,d=s.day;
  if(!w||!omRouteOk(w.k)||!Number.isInteger(w.i)||w.i<0||w.i>=5||
     !Number.isInteger(w.end)||w.end<=d||w.end>d+190)return null;
  const zones=[],seen=new Set();
  const from=int(w.from,Math.max(0,d-190),d,d),id=opsRivalKey(w.id)?w.id:'';
  for(const z of Array.isArray(w.zones)?omArray(w.zones,3):[w]){
    if(!omRouteOk(z?.k)||seen.has(z.k))continue;
    seen.add(z.k);
    const cut=omNum(z.cut,.35);
    zones.push({k:z.k,cut,waive:Math.min(cut,omNum(z.waive,.1)),cost:Math.max(1,omNum(z.cost,1e7,omNum(w.daily,1e7,100))),
      choice:OM_RESPONSES.includes(z.choice)?z.choice:'',share:omNum(z.share,1),target:isNet(z.target)?z.target:''});
  }
  if(!zones.length||zones[0].k!==w.k)return null;
  return {k:w.k,i:w.i,id,from,end:w.end,cut:omNum(w.cut,.35,zones[0].cut),zones,paused:w.paused===true,
    daily:Math.max(1,omNum(w.daily,5e7,100)),spent:omNum(w.spent,1e11),earned:omNum(w.earned,1e11),
    delayed:int(w.delayed,0,d+45,0),bypass:omNum(w.bypass,1e10)};
}
function omWar(k,d=S.day){
  const w=S.hub?.market?.war;
  if(!w||w.paused||d<w.from||d>=w.end)return null;
  if(!w.zones)return w.k===k?w:null;
  const z=w.zones.find(t=>t.k===k);
  if(!z)return null;
  // A waived installation charge is a launch offer only. Both the quote
  // and the subsidy paid by the rival lose the same discount on day 31.
  const waive=d<w.from+30?z.waive:0;
  return {...z,i:w.i,id:w.id,from:w.from,end:w.end,cut:z.cut-z.waive+waive,waive};
}
const omWarExit=k=>omWar(k)?.choice==='exit';
function omWarMemory(x,s){
  const z=x?.detour;
  if(!z||!omRouteOk(z.k)||!opsRivalKey(z.id)||!(z.until>s.day&&z.until<=s.day+1095))return {};
  return {detour:{k:z.k,id:z.id,ready:int(z.ready,0,s.day+730,s.day),until:Math.floor(z.until)}};
}
function omWarRival(w){
  if(!w)return null;
  const c=opsCompetitors(...w.k.split('|'))[w.i];
  return c&&(!w.id||w.id===c.id)?c:null;
}
function omWarBurn(w,d){
  let burn=0;
  for(const z of w.zones){
    const offer=omWar(z.k,d);
    if(!offer)continue;
    const pressure=z.choice==='exit'?.5:z.choice==='match'?1.25:z.choice==='retain'?1.1:1;
    burn+=z.cost*pressure*offer.cut/Math.max(.01,z.cut);
  }
  return Math.max(1,Math.ceil(burn));
}
function omCampaign(routes,d){
  const m=S.hub.market,q=omQ(d);
  if(m.war&&m.war.end<=d)m.war=null;
  if(omStart(q+1)-d!==30||m.war||!routes.size||!hubUnlocked('market'))return;
  const held=new Set(m.book.map(x=>x.k).concat(Object.values(m.bids).map(x=>x.k)));
  const rank=v=>(held.has(v.k)?3:0)+v.use+cmU(v.k,'war'+q)+oceanSupply(v.k,d)*24;
  const target=[...routes.values()].filter(v=>v.base>0).sort((a,b)=>rank(b)-rank(a)).slice(0,3);
  if(!target.length)return;
  const rivals=opsCompetitors(target[0].a,target[0].b);
  m.fatigue=rivals.map(c=>(m.fatigue[c.i]||0)*.65);
  const eligible=rivals.filter(c=>!c.down&&c.balance.cash>0&&
    !(c.id.startsWith('net:')&&industryPartner(c.id.slice(4))));
  for(let j=0;j<eligible.length;j++){
    const c=eligible[(q+hstr(S.asn+'|war')+j)%eligible.length],i=c.i,zones=[];
    let daily=0;
    for(const v of target){
      const local=opsCompetitors(v.a,v.b)[i];
      if(local?.id!==c.id||local.down)continue;
      const waive=zones.length%2?0:.04;
      const cut=clamp(.14+.13*cmU(v.k,'cut'+q)-.08*m.fatigue[i]+local.cut*.2+waive,.08,.35);
      const ask=omQuote(v),cost=Math.max(1,Math.ceil(ask.spot*cut*Math.min(v.cap,ask.pool)/monLen(d)));
      if((daily+cost)*2>c.balance.cash)continue;
      const contracts=m.book.filter(x=>x.k===v.k&&x.side!=='buy'&&omLive(x));
      const target=contracts.find(x=>x.side==='client')?.t;
      const share=clamp(contracts.reduce((s,x)=>s+x.g,0)/Math.max(1,ask.pool),0,1);
      zones.push({k:v.k,cut,waive,cost,choice:'',share,target:target?omClientNet(target,CITY[v.a]?.reg)||'':''});
      daily+=cost;
    }
    if(!zones.length)continue;
    m.war={k:zones[0].k,i,id:c.id,from:d,end:omStart(q+3)-30,cut:zones[0].cut,
      daily,zones,spent:0,earned:0,bypass:0,delayed:0,paused:false};
    m.fatigue[i]=Math.min(1,m.fatigue[i]+zones[0].cut*1.5);
    omWarDay(m,d);
    break;
  }
}
// An alternative network is ordered once and charged only when accepted.
// Regional benchmarks have no simulated plant: they contract a competing
// route, recorded on the buyer's ledger, instead of inventing map assets.
function omWarDetour(w,c,d){
  const z=w.zones.find(z=>z.share>=.55);
  if(!z||w.bypass||chFrozen())return;
  const [a,b]=z.k.split('|'),price=Math.ceil(waveMo(kmBetween(a,b),isSub(a,b),2)*3);
  if(c.balance.cash<price+w.daily*14)return;
  const net=z.target||(c.id.startsWith('net:')?c.id.slice(4):omClientNet('office',CITY[a]?.reg));
  if(!isNet(net)||merged(net))return;
  const last=S.tx.m[net]?.service?.detour;
  if(last?.k===z.k&&last.until>d)return;
  let ready=d+30;
  if(c.id.startsWith('isp:')){
    const link=rvCopy(d,c.i,a,b);
    if(!link)return;
    ready=link.d;
  }
  c.balance.cash-=price;w.bypass=price;
  txMSet(net,e=>{
    const service=e.service||(e.service=txDeliveryNew());
    service.detour={k:z.k,id:c.id,ready,until:Math.min(d+1095,ready+365)};
  });
}
function omWarDay(m,d){
  const w=m.war;
  if(!w||d>=w.end)return;
  const c=omWarRival(w);
  if(!c||c.balance.out){m.war=null;return;}
  w.paused=!!c.down;
  if(w.paused)return;
  if(w.zones){w.daily=omWarBurn(w,d);w.cut=omWar(w.k,d).cut;}
  const x=c.balance,spent=Math.min(Math.max(0,x.cash),w.daily);
  x.cash-=spent;w.spent=(w.spent||0)+spent;
  if(spent<w.daily||x.cash<1){
    if(!m.divest)m.divest={id:c.id,from:d,until:d+60};
    if(c.id.startsWith('isp:'))x.lk=Math.max(x.lk||0,d+60);
    else x.refit=d+60;
    m.war=null;return;
  }
  if(!w.zones)return;
  if(x.cash<w.daily*14&&(!w.delayed||w.delayed<=d)){
    w.delayed=d+30;
    if(c.id.startsWith('isp:'))x.lk=Math.max(x.lk||0,w.delayed);
  }
  if((d-w.from)%30===14&&!w.bypass){
    for(const z of w.zones){
      const held=m.book.filter(x=>x.k===z.k&&x.side!=='buy'&&omLive(x));
      const incumbent=held.find(x=>x.side==='client');
      if(incumbent)z.target=incumbent.net||omClientNet(incumbent.t,incumbent.area||CITY[z.k.split('|')[0]]?.reg);
      z.share=Math.min(1,held.reduce((sum,x)=>sum+x.g/Math.max(1,x.pool),0));
    }
    omWarDetour(w,c,d);
  }
}
// Settle the last auction's delivered shares monthly. Before discounting,
// compare the live clearing price with the rival's line and service costs.
// Subsidies are already debited every day, so never subtract them twice.
function omRivalReceipts(m,d){
  if(monthIdx(d+1)===monthIdx(d)||m.history[0]?.q!==omQ(d)-1||!m.history[0].rows.length)return;
  const routes=omRoutes();
  for(const row of m.history[0].rows){
    const v=routes.get(row.k);
    if(!v?.base)continue;
    const q=omQuote(v,d),margin=q.ref*q.index-q.ref/1.45-q.unit;
    if(margin<=0)continue;
    const competitors=opsCompetitors(v.a,v.b),units=worldRivalUnits(row,competitors);
    for(const c of competitors){
      if(c.down||row.ids?.[c.i]!==c.id)continue;
      const amount=Math.min(q.pool,units[c.i]??row.pool*(row.others[c.i]||0));
      const income=Math.floor(amount*margin);
      c.balance.cash+=income;
      if(m.war?.id===c.id&&omWar(row.k,d))m.war.earned+=income;
    }
  }
}
