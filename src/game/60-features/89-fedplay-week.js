// End-of-day samples of player traffic in this save. Only sums enter history.
// Reprice the current mix with that volume added back to transit. This is an
// estimate only. A missing transit price is shown as unavailable.
function fedWeekSample(){
  if(!S.fed?.on||!S.fedn||!R?.netEg)return {};
  let g=0,loss=0;
  const ix=new Set();
  for(const d of S.fed.deals){
    if(d.st!=='run'||!['peering','pni'].includes(d.deal))continue;
    if(!d.on){loss++;continue;}
    // IX peering shares the exchange counters by peer. Count its peer once.
    // Private exits are per contract. Aggregate peer totals would also include
    // transit sold to that peer or a port on somebody else's exchange.
    if(d.deal==='peering'&&d.terms.via==='ix')ix.add(d.key);
    else if(d.deal==='pni')g+=R.usePni['fed:'+d.id]||0;
    else for(const city of d.terms.at)g+=R.usePni['fed:'+d.id+':'+city]||0;
  }
  for(const key of ix){
    const n=fedNetOf(key);
    if(n)g+=R.netEg[n.id]?.ix||0;
  }
  const total=S.transit.reduce((a,t)=>a+(R.p95[t.id]||0),0);
  let saved=0;
  if(total&&g)for(const t of S.transit){
    const v=R.p95[t.id]||0;
    if(v)saved+=Math.max(0,transitMo(t,v+g*v/total)-transitMo(t,v));
  }
  return {coop:{g:+g.toFixed(3),loss,usd:total?+(saved/monLen(S.day)).toFixed(2):null}};
}
function fpWeek(){
  const w=(S.hist||[]).slice(-7).map(d=>d?.coop).filter(x=>x&&Number.isFinite(x.g)&&Number.isFinite(x.loss));
  if(!w.length)return '';
  const g=w.reduce((a,x)=>a+x.g,0)/w.length,loss=w.reduce((a,x)=>a+x.loss,0);
  const usd=w.every(x=>Number.isFinite(x.usd))?fmt$(w.reduce((a,x)=>a+x.usd,0)):'—';
  return `<div class="fp-week"><b>${tr('coop.week',{n:w.length})}</b><p class="meta">${tr('coop.impact',{g:fmtG(g),usd,n:loss})}</p></div>`;
}
function fpContractTime(d){
  const ymd=t=>Number.isFinite(t)&&t>0&&t<8e12?new Date(t*1000).toISOString().slice(0,10):'—';
  if(!d.start)return '';
  const end=d.st==='over'&&d.why!=='term'?d.closedAt:d.end;
  return `<div class="meta num">UTC · ${ymd(d.start)} → ${ymd(end)}</div>`;
}
const fpBillLine=f=>tr('fedplay.dash_line',{n:f.deals.filter(d=>d.on).length,cost:fmt$(R.cost?.fed||0),earn:fmt$(R.rev?.fed||0)});
function fpSession(f,st){
  const last=fuSeen(f.key.pub)?.t;
  return `<p class="meta">${esc(fuFp(f.key.pub))} · ${tr('fedui.last_seen')} ${last?esc(fuWhen(last)):'—'}<br>${fpBillLine(f)}</p>
    ${st.state!=='connected'?`<p class="why">${tr('coop.independent')}</p>`:''}${fpWeek()}`;
}
