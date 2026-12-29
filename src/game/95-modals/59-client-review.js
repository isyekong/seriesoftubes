// Compare against the next eligible bid at today's real equipment quotations.
// The review never invokes an action, mutates a bid or assumes a prior award.
function omClientSupply(lot,kind){
  const id=lot.net||OM_PARTNER[lot.t],cities=omClientCities(lot);
  let blocked=null,best=null;
  for(const c of cities){
    const a={k:kind,c,id};
    if(!procValid(a)||procService(a))continue;
    const choices=procAvailable(a).filter(x=>x.op==='buy');
    for(const intent of choices){
      const q=procQuote(intent);
      if(!q?.ok){blocked=blocked||q;continue;}
      const served=Math.min(q.cap,lot.cityPool?.[cities.indexOf(c)]||lot.pool);
      const adjusted=(q.cost/3+q.mo)/Math.max(1,served);
      if(!best||adjusted<best.adjusted)best={...q,adjusted,served};
    }
  }
  return best||blocked;
}
function omClientPlan(row,lot){
  const key=omClientKey(lot),l=S.links.find(x=>x.id===row.hot)||S.links.find(x=>edgeKey(x)===lot.k&&!linkDown(x));
  const request=OM_SIZES.find(n=>n>=(lot.b?.g||row.prev||row.g||400))||OM_SIZES.at(-1);
  const offer={request,bid:100,service:omClientLevel(lot.b||{}),term:omClientTerm(lot.b||{})};
  const bid=lot.b||omBidDraft(lot,offer);
  const base=omAward(lot,bid),cost=lot.z.unit+(lot.v.lineRate||0),value=base.g*(bid.rate-cost);
  const options=[];
  const add=(tag,label,action,q,assume={},offer=bid)=>{
    if(!q?.ok){options.push({tag,label,why:q?.why||tr('ops.map.unavailable')});return;}
    const a=tag==='exit'?{g:0}:omAward(lot,offer,Infinity,assume);
    const monthly=a.g*(offer.rate-cost)-value-q.mo;
    const months=Math.max(0,3-Math.max(0,(q.lead||0)-(omStart(bid.q)-S.day))/30);
    const net=monthly*months-q.cost;
    options.push({tag,label,action,net,setup:q.cost,monthly,g:a.g});
  };
  for(const k of ['c','p']){
    const isCache=k==='c',tag=isCache?'cache':'pni',label=isCache?tr('common.caches'):'PNI';
    const q=omClientSupply(lot,k),city=q?.c;
    const link=q?.ok?opsBtn(label+' · '+esc(cityName(city)),'purchase',{city,kind:k,a:procIntent(q)},'sm'):'';
    const fraction=Math.min(1,(Number(base[tag])||0)+(q?.served||0)/Math.max(lot.pool,1));
    add(tag,label,link,q,{[tag]:fraction});
  }
  const up=l&&opsNextTier(l),label=tr('ops.map.upgrade'),action=l?opsBtn(esc(deskWaveRoute(l)),'focus',{id:l.id},'sm'):'';
  const relief=up&&Math.min(1,up.g/Math.max(1,lot.pool));
  add('capacity',label,action,up&&{ok:true,cost:up.mo,mo:up.delta},
    up?{capacity:Math.min(up.g,Math.max(0,lot.v.node-lot.v.spare)),loss:Math.max(0,(base.loss||0)-relief),jitter:(1-relief)*(base.jitter||0)}:{});
  const lower=omPolicy().map(([bid])=>({...offer,bid})).filter(x=>omBidDraft(lot,x).rate<bid.rate).at(-1);
  const price=tr('ops.client.discount'),free={ok:true,cost:0,mo:0};
  add('price',price,omClientView('account',key,price,'sm',{offer:lower}),lower&&free,{},
    lower?omBidDraft(lot,lower):bid);
  const exit=tr('ops.client.pass');
  add('exit',exit,lot.b?opsBtn(tr('ops.client.withdraw'),'marketWithdraw',{t:key,stamp:omBidStamp(key,lot.b)},'sm ghost'):'',free);
  return options;
}
function omClientReview(row){
  const key=omClientKey(row),lot=omLots(omRoutes(R,true)).find(o=>omClientKey(o)===key);
  const hot=row.hot&&S.links.find(l=>l.id===row.hot);
  const day=Number.isInteger(row.peakHour)?opsTideHH(row.peakHour)+' UTC':'';
  const menu=lot?.v?.base&&!lot.locked?omClientPlan(row,lot):[];
  return `<section class="hub-card">
    <h3>${esc(omName(row.t))} · ${omScoreTerms()[row.why]||omStageLabel(row.stage)}</h3>
    ${hot?opsBtn(esc(deskWaveRoute(hot))+' · '+day,'focus',{id:hot.id},'sm ghost'):''}
    ${hubKv(tr('ops.client.quality'),pct(row.quality))}
    ${row.loss!=null?hubKv(tr('ops.client.loss'),pct(row.loss)):''}
    ${row.lat!=null?hubKv(tr('ops.client.lat')+' / '+tr('ops.client.jitter'),row.lat.toFixed(1)+' / '+(row.jitter||0).toFixed(1)+' ms'):''}
    ${omClientScore(row)}
    ${menu.length?`<p class="hub-meta">${tr('ops.client.compare')}</p>
      <div class="tide-alternatives">${menu.map(x=>`<article data-remedy="${x.tag}"><b>${x.label}</b>
        ${x.why?`<small>${esc(x.why)}</small>`:`
          ${hubKv(fmtG(x.g),fmt$(Math.round(x.net)))}
          <small>${tr('ops.sale.advance')} ${fmt$(x.setup)} · ${x.monthly>0?Math.ceil(x.setup/x.monthly)+' '+tr('ops.client.months'):'—'}</small>
          <div class="hub-actions">${x.action}</div>`}</article>`).join('')}</div>`:''}
    ${lot?omClientView('account',key,tr('ops.client.bid'),'sm ghost'):''}
  </section>`;
}
function omClientReport(rows,ui){
  const total=rows.reduce((s,x)=>s+x.pool,0),current=rows.reduce((s,x)=>s+x.g,0);
  const change=(sign)=>rows.reduce((s,x)=>s+Math.max(0,sign*(x.g-x.prev)),0);
  const before=new Set(rows.filter(x=>x.prev>0).map(x=>x.t)),after=new Set(rows.filter(x=>x.g>0).map(x=>x.t));
  const won=[...after].filter(t=>!before.has(t)).length,lost=[...before].filter(t=>!after.has(t)).length;
  const stages=omScoreTerms();
  return `<section class="hub-card">
    <h3>${tr('ops.client.results')} · ${pct(current/Math.max(1,total))}</h3>
    ${hubKv(tr('ops.client.pool'),fmtG(current)+' / '+fmtG(total))}
    ${hubKv(tr('ops.map.key_accounts'),'+'+won+' / −'+lost)}
    ${hubKv(tr('ops.client.change'),'+'+fmtG(change(1))+' / −'+fmtG(change(-1)))}
    ${rows.map(row=>{
      const key=omClientKey(row),on=ui.review===key,pool=Math.max(1,row.pool);
      const others=(row.others||[]).map((fraction,i)=>esc(opsRivalName(row.ids?.[i]))+' '+pct((row.units?.[i]??fraction*pool)/pool)).join(' · ');
      return `<article class="hub-item">
        <b>${esc(omName(row.t))} · ${omStageLabel(row.stage)}</b>
        <div class="hub-meta">${omClientLabel(row)} · ${esc(omCorridor(row.k))}</div>
        ${hubKv(fmtG(row.prev)+' → '+fmtG(row.g),pct(row.g/pool)+' / '+fmtG(row.pool)+(row.rank?' · #'+row.rank:''))}
        ${hubKv(tr('ops.client.quality')+' '+pct(row.quality),row.profit!=null?fmt$(row.profit):'—')}
        <div class="hub-meta">${others}${row.unmet?' · '+tr('ops.client.unmet')+' '+pct(row.unmet/pool):''}</div>
        <div class="hub-actions">${omClientView('review',key,tr('ops.client.review')+' · '+(stages[row.why]||omStageLabel(row.stage)),on?'sun sm':'sm ghost')}</div>
        ${on?omClientReview(row):''}
      </article>`;
    }).join('')}</section>`;
}
