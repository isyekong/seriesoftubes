// Use the same calendar and statement dates as dayPost and loanTick. No clock changes,
// RNG, automatic orders or mutations of the live contracts while testing an investment.
function deskFutureOptics(day){
  const am=sysAmpMo(day);
  let mo=0;
  for(const l of S.links)if(l.kind==='df'&&!(l.ready>day)){
    mo+=am.has(l)?am.get(l):ampCount(l.km)*AMP_MO*(l.own&&isRdm(l.sys)&&!l.sub?Math.max(1,l.pairs|0):1)*(l.sub?1:hutX(l));
    mo+=(l.regen|0)*REGEN_MO;
  }
  return mo;
}
function deskSchedule(){
  const events=[],end=S.day+30,soon=d=>d>S.day&&d<=end;
  for(const p of S.pni){
    if(!soon(p.ready)&&!soon(p.up?.ready))continue;
    const copy={...p},use=R.usePni[p.id]||0;
    let before=pniMo(p,use);
    for(const d of [p.ready,p.up?.ready].filter(soon)){
      copy.ready=0;if(copy.up&&copy.up.ready===d)pniUpDone(copy);
      const mo=pniMo(copy,use);
      events.push({d,mo:mo-before,name:cityName(p.city)+' · '+netName(p.net),p});
      before=mo;
    }
  }
  const jobs=S.links.filter(l=>l.kind==='df'&&soon(l.ready)).sort((a,b)=>a.ready-b.ready);
  let old=jobs.length?deskFutureOptics(S.day):0;
  for(const d of new Set(jobs.map(l=>l.ready))){
    const mo=deskFutureOptics(d),lines=jobs.filter(l=>l.ready===d);
    events.push({d,mo:mo-old,name:lines.map(deskWaveRoute).join(', '),l:lines[0]});
    old=mo;
  }
  return events;
}
function deskForecast(plan=0){
  const events=deskSchedule(),loans=(S.loans||[]).map(l=>({...l})),rows=[];
  // A lender's revenue share stops with the last statement. An equity investor's
  // share continues. The base matches the revenue sources used by compute().
  const shareBase=['eyeballs','business','ix','pf','orbit'].reduce((n,k)=>n+(R.rev[k]||0),0);
  const base=R.costMo-(R.cost.loans||0)-(R.cost.revshare||0),cut=l=>Math.round((R.cost.transit||0)*(l.cut||0.3));
  let cash=S.cash-plan,low=cash,lowDay=S.day,short=cash<0?S.day:null,orders=0;
  let recurring=0,income=0,debt=0,shares=0,pending=0;
  for(let d=S.day+1;d<=S.day+30;d++){
    const days=monLen(d);
    for(const e of events)if(e.d===d)orders+=e.mo;
    let payment=0,lump=0,share=0;
    for(const l of loans){
      if(l.finished)continue;
      const equity=BANKS[l.bank].equity,tx=l.model==='transit';
      if(equity||l.bal>0)share+=shareBase*(l.share||0)/days;
      payment+=((equity?0:tx?cut(l):l.pay)+loanFees(l))/days;
      if(equity||!monthiversary(l.start,d))continue;
      l.bal=Math.max(0,tx?l.bal-cut(l):l.bal*(1+l.apr/12)-l.pay);l.left--;
      if(l.left<=0||l.bal<1){
        l.finished=true;
        if(l.bal>=1&&(tx||l.model==='balloon')){
          const amount=Math.round(l.bal);lump+=amount;
          events.push({d,amount,name:BANKS[l.bank].name});
        }
      }
    }
    const rev=R.revMo/days,cost=base/days+share+payment+lump+orders/days;
    income+=rev;shares+=share;debt+=payment+lump;recurring+=base/days;pending+=orders/days;cash+=rev-cost;
    if(cash<low){low=cash;lowDay=d;}
    if(short===null&&cash<0)short=d;
    rows.push({d,cash,rev,cost});
  }
  return {cash,low,lowDay,short,income,debt,shares,recurring,pending,rows,events:events.sort((a,b)=>a.d-b.d)};
}
function deskMoney(){
  const plan=UI.deskPlan||0,p=deskForecast(plan),line=(t,v)=>`<div class="kv"><span>${t}</span><b>${v}</b></div>`;
  const due=S.biz.filter(b=>deskDue(b)>S.day&&deskDue(b)<=S.day+30);
  return `<section class="panel2 desk-money"><h3>${tr('desk.balance')}</h3>
    <div class="desk-plan"><label>${tr('desk.plan')} ($) <input type="number" min="0" step="1" inputmode="numeric" data-chg="deskPlan" value="${plan}"></label>
      <b>${tr('desk.minimum')} · ${dateStr(p.lowDay)} · ${fmt$(p.low)}</b></div>
    ${p.short!==null?`<div class="why">${tr('desk.short')} · ${dateStr(p.short)}</div>`:''}
    <p class="meta">${tr('desk.assume')}</p>
    ${line(tr('desk.estimated'),deskSigned(p.income))}${line(tr('desk.running'),deskSigned(-p.recurring))}
    ${line(tr('common.loan_repayments'),deskSigned(-p.debt))}${p.shares?line(moneyCostName('revshare'),deskSigned(-p.shares)):''}
    ${line(tr('desk.scheduled'),deskSigned(-p.pending))}
    ${line(dateStr(S.day+30)+' · '+tr('common.cash'),fmt$(p.cash))}
    ${due.length?btn(tr('desk.due')+' · '+due.length+' · '+tr('common.price_mo',{price:fmt$(due.reduce((a,b)=>a+bizMo(b),0))}),'dashPick',{k:'due',v:''},'ghost sm'):''}
    ${p.events.length?`<h4>${tr('desk.scheduled')}</h4><div class="desk-days">${p.events.map(e=>`<div class="row"><div class="grow"><b>${dateStr(e.d)} · ${esc(e.name)}</b><div class="meta">${e.amount?fmt$(e.amount):tr('common.price_mo',{price:deskSigned(e.mo)})}</div></div>${e.p?btn(tr('common.open'),'goConn',{k:'p',city:e.p.city,id:e.p.id},'ghost sm'):e.l?btn(tr('common.open'),'dashLink',{id:e.l.id},'ghost sm'):btn(tr('common.open_bank'),'bank',{},'ghost sm')}</div>`).join('')}</div>`:''}
    <details><summary>${tr('common.cash')} · ${spanLabel(30)}</summary><div class="desk-days">${p.rows.map(r=>line(dateStr(r.d)+' · '+deskSigned(r.rev-r.cost),fmt$(r.cash))).join('')}</div></details></section>`;
}
