// Buying a route, paying off debt and paying an early exit fee are distinct
// events. Only monthly operating costs and debt service pass through hubMoney.
// Prices at closing and player changes enter the cash account exactly once.
function maBegin(p){
  p.purchase=Math.max(0,-p.cash);
  p.last=p.start;p.paused=false;p.done=false;p.kept=0;p.paid=0;p.interest=0;
  for(const x of p.rows)Object.assign(x,{
    at:null,accept:false,clean:0,days:0,score:0,keep:false,cancelled:false,
    removed:false,merged:false,reneg:false,sold:false,fee:0,proceeds:0
  });
}
function maIntegrationClean(p,z,s){
  p.last=s.day;
  p.purchase=clamp(num(p.price),0,1e13);
  p.paid=clamp(num(z.paid),0,1e13);p.interest=clamp(num(z.interest),0,1e13);
  p.done=s.day>=p.start+90;p.paused=!p.done&&z.paused===true;
  p.kept=p.done?p.rows.filter(x=>x.keep).length:0;
}
function maBatchClean(p,x,z,s){
  const old=p.mode!=='clients',done=s.day>=p.start+90;
  const at=p.mode!=='plant'&&Number.isSafeInteger(z.at)&&z.at>=p.start&&z.at<=s.day&&z.at<p.start+90?z.at:null;
  const days=at===null?0:int(z.days,0,Math.min(90,s.day-at),0);
  x.at=at;x.days=days;x.score=clamp(num(z.score),0,days);
  x.clean=Math.min(int(z.clean,0,days,0),Math.floor((x.score+1e-8)/.98));
  x.accept=days>=3&&z.accept===true&&x.score>=2.94;
  x.removed=z.removed===true;
  x.cancelled=p.mode!=='plant'&&(z.cancelled===true||x.removed&&!x.accept);
  x.keep=done&&x.end>p.start+90&&!x.cancelled&&x.accept&&x.clean>=7&&z.keep===true;
  x.merged=old&&z.merged===true;x.reneg=z.reneg===true;
  x.sold=old&&x.removed&&z.sold===true;
  x.fee=clamp(num(z.fee),0,1e12);x.proceeds=x.sold?clamp(num(z.proceeds),0,x.book):0;
}
function maCustomer(p,x,d=S.day){
  return p.mode!=='plant'&&!x.cancelled&&x.end>d&&(!p.done||x.keep);
}
function maLease(p,x,d=S.day){
  if(x.removed)return 0;
  // A customers-only acquisition rents the predecessor's circuit during
  // migration. After handover pay the binding term, not perpetual renewal.
  if(p.mode==='clients'&&d>=x.term&&(x.accept||!maCustomer(p,x,d)))return 0;
  return Math.round(x.rent*(x.reneg?.70:1)*(d>=x.term?1.35:1));
}
function maEquipment(p,x,d=S.day){
  if(p.mode==='clients'||x.removed)return 0;
  const left=x.life-Math.floor((d-p.start)/30);
  const rate=x.merged?.004:left<=0?.038:left<=6?.026:left<=18?.016:.009;
  return Math.round(x.book*(rate+(x.build>d?.008:0)));
}
function maDebtService(p,d=S.day){
  // In a partial first month the actual number of daily postings changes.
  // Amortize the remaining principal over the remaining 365-day schedule.
  const n=clamp(p.start+365-Math.max(d-1,p.last),1,365);
  const principal=Math.min(p.debt,p.debt/n),interest=p.debt*.055/365;
  return {principal,interest,debt:(principal+interest)*monLen(d)};
}
function maRowLedger(p,x,r,d=S.day,forecast=null){
  const active=maCustomer(p,x,d),parallel=active&&x.at!==null;
  const service=active?(forecast||maService(p,x,r)):null;
  const old=active&&!x.accept&&!x.removed?clamp(num(service.old),0,1):0;
  const now=parallel?clamp(num(service.new),0,1):0;
  // A customer is billed once. While both paths carry copies, bill the best
  // complete copy. Never add two partial deliveries of the same packets.
  const quality=Math.max(old,now),income=Math.round(quality*x.rate);
  const oldIncome=old>now?income:0,newIncome=income-oldIncome;
  const rent=maLease(p,x,d),equipment=maEquipment(p,x,d),legacy=rent+equipment;
  const newCost=parallel?Math.round(x.rate*({compute:.39,fast:.32,glass:.19,access:.28}[p.k]||.28)):0;
  const penalty=active&&S.hub.strict?Math.round(x.rate*.40*Math.max(0,.98-quality)):0;
  return {income,oldIncome,newIncome,legacy,rent,equipment,newCost,penalty,quality,old,now,cost:legacy+newCost+penalty};
}
function maLedger(p,r,d=S.day,forecast=null){
  const t=maDebtService(p,d);
  const out={...t,income:0,cost:t.debt,legacy:0,equipment:0,rent:0,newCost:0,penalty:0,oldIncome:0,newIncome:0};
  for(const x of p.rows){
    const q=maRowLedger(p,x,r,d,forecast?forecast(x,d):null);
    out.income+=q.income;out.cost+=q.cost;out.equipment+=q.equipment;out.rent+=q.rent;
    out.legacy+=q.legacy;out.newCost+=q.newCost;out.penalty+=q.penalty;
    out.oldIncome+=q.oldIncome;out.newIncome+=q.newIncome;
  }
  return out;
}
function maFinance(r){
  let income=0,cost=0;
  if(opsOn())for(const p of S.hub.ma.deals){
    const a=maLedger(p,r);
    income+=a.income;cost+=a.cost;
  }
  return {income,cost};
}
function maIntegrate(p,r){
  if(p.last>=S.day)return;
  const a=maLedger(p,r);
  p.last=S.day;
  p.cash+=(a.income-a.cost)/monLen(S.day);
  p.debt=Math.max(0,p.debt-a.principal);p.paid+=a.principal;p.interest+=a.interest;
  if(p.done)return;
  const finish=S.day>=p.start+90;
  for(const x of p.rows){
    if(x.at===null||!maCustomer(p,x))continue;
    const q=maRowLedger(p,x,r);
    // A pause cannot hide an outage or delay the contractual handover date.
    if(q.now<.98)x.clean=0;
    if(!p.paused){
      x.days++;x.score+=q.now;
      if(q.now>=.98)x.clean++;
      if(x.clean>=3)x.accept=true;
    }
    if(finish)x.keep=x.accept&&x.clean>=7&&q.now>=.98;
  }
  if(finish){
    p.done=true;p.paused=false;p.kept=p.rows.filter(x=>x.keep).length;
  }
}
function maMergeFee(x){return Math.max(1,Math.round(.09*x.book));}
function maRentFee(x){return Math.max(1,Math.round(.45*x.rent));}
function maImpact(p,x,d=S.day){
  const names=[];
  if(x.removed)return {names,fee:0,value:0};
  const broken=maCustomer(p,x,d)&&!x.accept;
  if(broken)names.push(x.name);
  const lease=maLease(p,x,d)*clamp((x.term-d)/30,0,3)*.5;
  const credit=broken?x.rate*clamp((x.end-d)/30,0,3)*.65:0;
  const base=p.rows.reduce((n,z)=>n+z.book,0);
  // A distressed purchase cannot be flipped for book value. The bid is
  // capped by this lot's share of what the player actually paid at closing.
  const basis=base?Math.min(x.book,p.purchase*x.book/base):0;
  const value=p.mode==='clients'?0:Math.floor(basis*(x.build>d?.27:.68)*Math.max(.12,1-(d-p.start)/3650));
  return {names,fee:Math.round(lease+credit),value};
}
function maCan(action,p,x){
  if(!opsOn()||S.lost||!p||chFrozen())return tr('ops.integrate.freeze');
  if(action==='maPause')return p.done?tr('ops.integrate.closed'):'';
  if(!x||!p.rows.includes(x))return tr('ops.integrate.missing');
  if(action==='maCut'||action==='maUndo'){
    if(p.done||S.day>=p.start+90)return tr('ops.integrate.closed');
    if(p.paused)return tr('ops.integrate.paused');
    if(!maCustomer(p,x))return tr('ops.integrate.no_client');
    if(action==='maUndo')return x.at===null||x.removed||(!x.extra&&!x.link)?tr('ops.integrate.no_rollback'):'';
    if(x.at!==null)return tr('ops.integrate.started');
    if(!popUp(p.home)||!popUp(x.c)||((cnCity(p.home)||cnCity(x.c))&&!cnOk()))return tr('ops.integrate.sites');
    return '';
  }
  if(x.removed)return tr('ops.integrate.missing');
  if(action==='maMerge'){
    if(x.merged||p.mode==='clients'||!x.link||x.build>S.day||!popUp(x.c))return tr('ops.integrate.no_merge');
    return S.cash<maMergeFee(x)?tr('ops.integrate.funds'):'';
  }
  if(action==='maRent'){
    if(x.reneg||!maLease(p,x))return tr('ops.integrate.no_rent');
    return S.cash<maRentFee(x)?tr('ops.integrate.funds'):'';
  }
  if(action==='maSell'||action==='maRemove'){
    if(p.mode!=='clients'&&maPlantLocked(x))return tr('ops.integrate.locked');
    const q=maImpact(p,x);
    if(action==='maSell'&&(!q.value||!x.link))return tr('ops.integrate.no_sale');
    return S.cash<q.fee?tr('ops.integrate.funds'):'';
  }
  return tr('ops.integrate.missing');
}
function maBatchAct(action,d){
  if(!opsOn()||!d||typeof d.id!=='string')return false;
  const p=maGet(d.id),x=p?.rows.find(y=>y.c===d.c);
  if(maCan(action,p,x))return false;
  if(action==='maPause'){p.paused=!p.paused;return true;}
  if(action==='maCut'||action==='maUndo'){
    x.at=action==='maCut'?S.day:null;x.days=x.score=x.clean=0;x.accept=false;
    return true;
  }
  if(action==='maRent'||action==='maMerge'){
    const fee=action==='maRent'?maRentFee(x):maMergeFee(x);
    if(d.fee!==fee||!spend(fee))return false;
    p.cash-=fee;x.fee+=fee;
    if(action==='maRent'){x.reneg=true;x.term=Math.max(x.term,S.day+180);}
    else x.merged=true;
    return true;
  }
  const q=maImpact(p,x),sale=action==='maSell';
  if(q.fee!==d.fee||sale&&d.value!==q.value)return false;
  // Missing physical equipment can be written off, never resold.
  if((p.mode==='clients'||x.link)&&!maRemove(p,x,sale))return false;
  x.removed=true;x.sold=sale;x.proceeds=sale?q.value:0;x.fee+=q.fee;
  if(q.names.length)x.cancelled=true;
  S.cash+=x.proceeds-q.fee;p.cash+=x.proceeds-q.fee;
  return true;
}
// Read-only 90-day scenarios. Reuse the same debt, lease rollover, plant and
// early-exit rules. The trim scenario assumes today's spare parallel capacity
// remains available through acceptance. No bids, routing state or cash change.
function maEstimate(p,mode){
  const start=S.day;
  const book={...p,mode,start,last:start,purchase:p.price||0,done:false,
    rows:p.rows.map(x=>({...x,at:null,removed:false,accept:false,cancelled:false,merged:false,reneg:false}))};
  const old=(x,d)=>({old:x.build>d?0:Math.min(1,x.cap/x.g),new:0});
  const estimate=maLedger(book,null,start+1,old);
  let keep=0,trim=0,exit=0;
  const trimmed=book.rows.map(x=>{
    let spare=0;
    if(x.duplicate&&popUp(p.home)&&popUp(x.c)){
      for(const l of S.links)if(!l.noL2&&!linkDown(l)&&samePair(l,p.home,x.c))
        spare+=Math.max(0,capOf(l)-(R.load[l.id]||0));
    }
    return {...x,target:x.duplicate&&(mode==='plant'||spare>=x.g),at:mode!=='plant'&&spare>=x.g?start:null};
  });
  for(const x of book.rows){
    const q=maImpact(book,x,start);
    exit+=q.value-q.fee;
  }
  for(let i=1;i<=90;i++){
    const d=start+i,len=monLen(d),a=maDebtService(book,d);
    keep-=a.debt/len;trim-=a.debt/len;exit-=a.debt/len;
    for(let j=0;j<book.rows.length;j++){
      const x=book.rows[j],z=trimmed[j];
      const q=maRowLedger(book,x,null,d,old(x,d)),net=(q.income-q.cost)/len;
      keep+=net;
      if(!z.target){trim+=net;continue;}
      const b=maRowLedger(book,z,null,d,{old:old(z,d).old,new:1});
      trim+=(b.income-b.cost)/len;
      if(i===3){
        z.accept=true;
        const close=maImpact(book,z,d);
        trim+=close.value-close.fee;z.removed=true;
      }
    }
    book.debt-=a.principal;book.last=d;
  }
  return {...estimate,keep:Math.round(keep),trim:Math.round(trim),exit:Math.round(exit)};
}
