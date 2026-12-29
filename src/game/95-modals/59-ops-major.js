const omMajorStamp=x=>JSON.stringify([x.k,x.routes,x.paths,x.due,x.rate,x.share,x.from,x.sla,x.dual,x.fine]);
const omMajorStatus=s=>({won:tr('ops.major.won'),lost:tr('ops.major.lost'),late:tr('ops.major.late'),complete:tr('ops.major.complete')})[s];
function omMajorPanel(){
  const ui=omView(),m=S.hub.major,k=ui.project||'gaming',a=OM_MAJOR[k];
  const proposal=m.offers[k],booked=m.deals.find(x=>x.k===k);
  const p=omMajorChoices(k,ui.major||proposal||{}),plan=omMajorPlan(k,p),x=booked||plan.bid;
  const select=(key,label,list,current=p[key])=>opsSelect(label,'majorDraft',{k,key},list,current);
  const pc=values=>[...new Set(values)].map(v=>[v,v+'%']);
  const spec=select('project',tr('ops.major.call'),Object.keys(OM_MAJOR).map(key=>[key,omMajorTitle(key)]),k);
  const terms=booked?'':`<div class="hub-actions">
    ${select('share',tr('ops.major.share'),pc([50,75,100]))}
    ${select('mark',tr('ops.major.price'),pc([80,90,100,110,125]))}
    ${select('extra',tr('ops.major.launch'),[0,30,60].map(d=>[d,dateStr(x.due+a.lead+d)]))}
    ${select('sla','SLA',[...new Set([a.sla,999])].map(n=>[n,(n/10)+'%']))}
    ${select('fine',tr('ops.major.fine'),pc([a.fine,100]))}
    ${a.dual?'':select('dual',tr('ops.major.dual'),[[0,tr('ops.major.single')],[1,tr('ops.major.dual')]],+p.dual)}
  </div>`;
  const current=booked&&booked.from<=S.day?omMajorLedger(x,R):null;
  const name=OM_PARTNER[a.t],logo=esc(netName(name))+' · AS'+NET[name].asn;
  return `<details class="hub-card"${ui.project||booked||proposal?' open':''}><summary>${tr('ops.major.call')} · ${dateStr(omMajorNext(S.day))}</summary>
    ${spec}${hubKv(logo,fmtG(a.g)+' · '+a.lat+' ms / ±'+a.jitter+' ms')}
    ${terms}${hubKv(dateStr(x.from)+' → '+dateStr(x.until),omRate(x.rate)+' · '+fmtG(omMajorG(x)))}
    ${hubKv('SLA '+x.sla/10+'% · '+(x.dual?tr('ops.major.dual'):tr('ops.major.single')),tr('ops.major.fine')+' '+x.fine+'%')}
    ${booked?hubKv(tr('ops.major.net'),fmt$(booked.income-booked.cost)+(current?' · '+pct(current.quality):'')):
      hubKv(tr('ops.major.coverage',{n:plan.n,p:a.pairs,r:plan.regions,t:a.regions}),fmtG(plan.need))}
    <p class="hub-meta">${tr('ops.major.rules')}</p>
    ${x.routes.length?'<p>'+x.routes.map(key=>esc(omCorridor(key))).join(' · ')+'</p>':''}
    ${booked?'':hubUnlockNote('long')||`<div class="hub-actions">
      ${opsBtn(proposal?tr('ops.major.replace'):tr('ops.major.submit'),'majorBid',{k,stamp:omMajorStamp(x)},'sm pink',!plan.qualified||proposal&&omMajorStamp(proposal)===omMajorStamp(x))}
      ${proposal?opsBtn(tr('ops.major.cancel'),'majorCancel',{k,stamp:omMajorStamp(proposal)}):''}</div>`}
    ${m.past.slice(0,6).map(z=>hubKv(dateStr(z.d)+' · '+omMajorTitle(z.k),omMajorStatus(z.result)+' · '+fmt$(z.net))).join('')}
  </details>`;
}
function omMajorAct(action,d){
  const ui=omView(),k=d.k,m=S.hub.major;
  if(!omMajorKey(k))return false;
  if(action==='majorDraft'){
    if(d.key==='project'&&omMajorKey(d.v)){ui.project=d.v;ui.major=null;}
    else if(['extra','sla','share','fine','dual','mark'].includes(d.key)){
      ui.project=k;
      ui.major=omMajorChoices(k,{...(ui.major||m.offers[k]||{}),[d.key]:d.v});
    }
    return false;
  }
  if(chFrozen()||!hubUnlocked('long')||m.deals.some(x=>x.k===k))return false;
  const old=m.offers[k];
  if(action==='majorCancel'&&old&&d.stamp===omMajorStamp(old)){delete m.offers[k];return true;}
  if(action!=='majorBid'||(ui.project||'gaming')!==k)return false;
  const plan=omMajorPlan(k,ui.major||omMajorChoices(k,old||{}));
  if(!plan.qualified||omMajorStamp(plan.bid)!==d.stamp||old&&omMajorStamp(old)===d.stamp)return false;
  m.offers[k]=plan.bid;
  ui.project=k;
  return true;
}
