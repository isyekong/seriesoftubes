// The six options are estimates until the live quote is explicitly confirmed.
// Work from the same fills, customer scores and build plans used at checkout.
const OM_PICK=new WeakMap();
const omWarLabels=()=>({
  match:tr('ops.war.match'),retain:tr('ops.war.retain'),protect:tr('ops.war.protect'),
  lock:tr('ops.war.lock'),build:tr('ops.war.build'),exit:tr('ops.war.exit')
});
function omWarOptions(k){
  const m=S.hub.market,w=m.war,z=omWar(k),c=omWarRival(w);
  if(!z||!c||c.down)return null;
  const routes=omRoutes(),v=routes.get(k);
  if(!v)return null;
  const zones=w.zones||[w],out={},locked=omFail(opsT),labels=omWarLabels();
  const accept=(key,data)=>{
    const burn=zones.reduce((s,y)=>{
      const a=omWar(y.k),choice=key==='match'||y.k===k?key:y.choice;
      return s+(y.cost||w.daily)*a.cut/Math.max(.01,y.cut)*(choice==='exit'?.5:choice==='match'?1.25:choice==='retain'?1.1:1);
    },0);
    const pressure=Math.max(0,Math.min(w.end-S.day,Math.floor(c.balance.cash/Math.max(1,burn))));
    const stamp=JSON.stringify([S.day,w.from,w.id,key,k,z.choice,data.token]);
    out[key]={...data,key,label:labels[key],stamp,pressure};
  };
  for(const key of ['match','protect','lock']){
    const picks=[],nodes=new Map(),all=key==='match'?zones.filter(y=>y.choice!=='exit'):[z];
    let margin=0,credit=0,g=0,pool=0,reason='';
    for(const y of all){
      const r=routes.get(y.k);if(!r?.base){reason='down';continue;}
      const hold=Math.max(nodes.get(r.a)||0,nodes.get(r.b)||0);
      const p={t:key==='lock'?'iru':'firm',g:Math.max(0,Math.min(400,r.node-hold)),lowLat:key==='protect',diverse:key==='protect'};
      p.rate=Math.max(1,Math.round(omQuote(r).spot*omMultiplier(p)*(key==='lock'?.95:1)));
      const q=omFill(r,p);
      if(q.reason){reason=q.reason;continue;}
      picks.push(q);g+=q.g;pool+=q.pool;margin+=q.margin;credit+=q.credit;
      for(const city of [r.a,r.b])nodes.set(city,(nodes.get(city)||0)+q.g);
    }
    const full=omBook().length+picks.length>56;
    accept(key,{margin,credit,share:g/Math.max(1,pool),picks,why:full?tr('ops.war.full'):!picks.length?locked[reason]||tr('ops.map.unavailable'):'',
      token:picks.map(q=>[q.k,q.g,q.rate,q.term,q.margin,q.lat,q.guard?.main,q.guard?.hops]),g});
  }
  const lots=hubUnlocked('clients')?omLots(omRoutes(R,true)).filter(o=>o.k===k&&o.v?.base&&!o.locked&&o.pool):[];
  let best=null;
  for(const o of lots){
    const key=omClientKey(o),bid=omBidDraft(o,{term:1,service:'standard',request:OM_SIZES.find(g=>g>=Math.max(100,o.old?.g||0))||OM_SIZES.at(-1),bid:85,renew:o.b?.auto});
    const a=omAward(o,bid);
    if(!a.g)continue;
    const margin=a.g*(bid.rate-o.z.unit-o.v.lineRate),rank=margin+(o.old?o.old.g*o.street:0);
    if(!best||rank>best.rank)best={rank,margin,g:a.g,credit:0,share:a.g/o.pool,t:o.t,account:key,bid,token:[key,omBidStamp(key,bid),o.b]};
  }
  accept('retain',best||{why:hubUnlockNote('clients')||tr('ops.war.no_tender')});
  const {a,b}=v;
  const design=own(SEA_DESIGNS,UI.seaDesign)?UI.seaDesign:'standard';
  const quote=hubUnlocked('marine')&&v.sub?sysQuote({lands:[a,b],routes:[[a,b]],design}):null;
  const rent=S.links.filter(l=>edgeKey(l)===k&&l.kind==='wave'&&!l.fwv).reduce((sum,l)=>sum+(l.mo||0),0);
  accept('build',quote&&!quote.why?{margin:rent-quote.mo,credit:-quote.cost-quote.pop,share:0,days:quote.days,
    token:[quote.cost,quote.pop,quote.mo,quote.days,design]}:{why:hubUnlockNote('marine')||quote?.why||tr('ops.war.landings')});
  const bids=Object.keys(m.bids).filter(t=>m.bids[t].k===k);
  accept('exit',{margin:0,credit:0,share:0,bids,token:bids.map(t=>[t,omBidStamp(t,m.bids[t])]),why:z.choice==='exit'?tr('ops.war.paused'):''});
  return {c,w,z,v,routes,options:OM_RESPONSES.map(key=>out[key])};
}
function omWarPanel(k){
  if(!omWar(k))return '';
  const plan=omWarOptions(k);
  if(!plan)return '';
  const {c,w,z,options}=plan,selected=OM_PICK.get(S);
  const button=(x,confirm)=>opsBtn(confirm?tr('ops.war.confirm'):x.label,'marketCombat',{k,key:x.key,stamp:x.stamp,confirm},confirm?'pink sm':'sm',!!x.why);
  const line=x=>{
    const detail=x.why?esc(x.why):
      x.picks?x.picks.map(q=>esc(omCorridor(q.k))+' · '+fmtG(q.g)+' × '+omRate(q.rate)+' · '+q.term+tr('ops.map.days')).join('<br>'):
      x.bid?esc(omName(x.t))+' · '+fmtG(x.bid.g)+' × '+omRate(x.bid.rate)+' · '+tr('ops.war.estimate')+' '+fmtG(x.g):
      x.key==='build'?tr('ops.war.replace')+' · '+x.days+tr('ops.map.days'):tr('ops.war.exit_detail')+' ('+x.bids.length+')';
    const on=!x.why&&selected===x.stamp;
    return `<article class="om-defense">
      <div>${button(x,false)}${z.choice===x.key?' ✓':''}</div>
      ${x.why?'':`<div class="hub-meta">${hubMo(Math.round(x.margin))} · ${pct(x.share)} · ${fmt$(x.credit)} · ${x.pressure}${tr('ops.map.days')}</div>`}
      ${x.why||on?`<small class="hub-meta">${detail}</small>`:''}
      ${on?`<div class="hub-actions">${button(x,true)}${opsBtn(tr('common.cancel'),'marketCombat',{k,key:'cancel'},'sm ghost')}</div>`:''}</article>`;
  };
  return `<section class="hub-card om-battle">
    <h3>${esc(c.name)} · −${pct(z.cut)}${z.waive?' · '+tr('ops.war.waive'):''}</h3>
    <div class="hub-meta">${dateStr(w.from)} → ${dateStr(w.end-1)} · ${w.zones?.length||1} × ${tr('ops.war.corridor')}</div>
    ${hubKv(tr('ops.war.budget'),fmt$(Math.max(0,c.balance.cash)))}
    ${hubKv(tr('ops.war.spend'),fmt$(w.spent||0)+' / '+fmt$(w.earned||0))}
    ${w.delayed>S.day?hubKv(tr('ops.war.delay'),dateStr(w.delayed)):''}
    ${w.bypass?hubKv(tr('ops.war.bypass'),fmt$(w.bypass)):''}
    <p class="hub-meta">${tr('ops.war.legend')}</p>
    <div class="tide-alternatives">${options.map(line).join('')}</div>
  </section>`;
}
function omWarAct(action,d){
  if(action!=='marketCombat'||!opsOn()||!hubUnlocked('market')||chFrozen()||S.lost)return false;
  const {k,key,stamp,confirm}=d;
  if(key==='cancel'){OM_PICK.delete(S);return false;}
  if(!OM_RESPONSES.includes(key)||!omRouteOk(k))return false;
  const plan=omWarOptions(k),x=plan?.options.find(x=>x.key===key);
  if(!x||x.why||stamp!==x.stamp){OM_PICK.delete(S);return false;}
  if(!confirm){OM_PICK.set(S,stamp);return false;}
  if(OM_PICK.get(S)!==stamp)return false;
  OM_PICK.delete(S);
  const {w,v,routes}=plan,m=S.hub.market;
  if(key==='build'){
    closeModal();ACT.sysPlan({a:v.a,b:v.b});return 'map';
  }
  if(key==='exit')for(const t of x.bids)delete m.bids[t];
  if(key==='retain')m.bids[x.account]=x.bid;
  if(x.picks){
    // All fills were jointly limited by endpoint headroom. Preserve atomicity
    // if any product rejects the batch before the market recomputes.
    const prev=m.book.length,cash=S.cash;
    for(const q of x.picks)if(!omPlace(routes.get(q.k),q)){
      m.book.splice(prev);S.cash=cash;return false;
    }
  }
  const affected=x.picks?x.picks.map(q=>q.k):[k];
  for(const z of w.zones||[w])if(affected.includes(z.k))z.choice=key;
  if(w.zones)w.daily=omWarBurn(w,S.day);
  return true;
}
