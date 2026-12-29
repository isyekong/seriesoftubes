// The detailed drill stays with this network only. The normal level records keep their compact save format.
const QL_WORK=new WeakMap();
function qlRunProject(city){
  if(!isCity(city)||!qlCanTest()||!popUp(city))return;
  after();
  const snapshot={},prev=QL_WORK.get(S),same=prev&&prev.city===city;
  const hurt=qlMetroTrial(qlAsk(city),snapshot);
  const rows=Object.keys(S.pops).filter(c=>c!==city).map(c=>({c,pre:R.citySrv[c]||0,post:snapshot.srv[c]||0}));
  const losses=rows.filter(x=>hurt.includes(x.c)).sort((a,b)=>(b.pre-b.post)-(a.pre-a.post));
  // Per-edge destination amounts come from the real routing, before the outage. Parallel links share one entry.
  const paths=Object.keys(R.ef).filter(k=>k.split('|').includes(city)).map(k=>({k,rec:R.ef[k].dst}));
  for(const x of losses)x.paths=paths.filter(p=>p.rec[x.c]>0).sort((a,b)=>b.rec[x.c]-a.rec[x.c]).slice(0,3).map(p=>p.k);
  const job={city,day:S.day,cash:same?prev.cash:S.cash,n:same?prev.n:hurt.length,losses,
    pre:rows.reduce((v,x)=>v+x.pre,0),post:rows.reduce((v,x)=>v+x.post,0),
    safe:rows.filter(x=>x.post>0&&x.post>=QL_KEEP*x.pre).map(x=>x.c),
    focus:same&&losses.some(x=>x.c===prev.focus)?prev.focus:losses[0]?.c};
  QL_WORK.set(S,job);
  qlPut(city,hurt);renderAll();qlModal('metro');save();
}
function qlAlternatives(job,a){
  // Route quotes and purchases stay in the normal link planner, with its market, port and licence checks.
  const viable=b=>a!==b&&S.pops[b]&&popUp(b)&&!noTalk(a,b)&&cnGateOk(a,b)&&
    (!(cnCity(a)||cnCity(b))||cnOk())&&(modeOn('autarky')?!isSub(a,b)&&dfAllowed(a,b):!isSub(a,b)||cablesOk(a,b).length);
  return job.safe.filter(viable).map(b=>({b,km:linkKm(a,b),other:!pairLinks(a,b).length}))
    .sort((x,y)=>Number(y.other)-Number(x.other)||x.km-y.km).slice(0,2);
}
function careerDelta(v){return (v>0?'+':v<0?'−':'')+fmt$(Math.abs(v));}
function qlWorkHtml(){
  const j=QL_WORK.get(S);
  if(!j||!S.pops[j.city]||!qlCanTest())return '';
  const city=esc(cityName(j.city)),x=j.losses.find(v=>v.c===j.focus);
  const bypass=x&&S.pops[x.c]?qlAlternatives(j,x.c):[];
  return `<section class="career" id="qlWork"><h3>${tr('career.open_work',{city})} · ${dateStr(j.day)}</h3>
    <p>${tr('career.before_after')}</p><strong>${fmtG(j.pre)} → ${fmtG(j.post)}</strong>
    <div class="kv"><span>${tr('career.affected')}</span><b>${j.n} → ${j.losses.length}</b></div>
    <div class="kv"><span>${tr('career.cash_change')}</span><b>${careerDelta(S.cash-j.cash)}</b></div>
    <p>${tr('career.target',{p:pct(QL_KEEP)})}</p>
    <div class="btns">${btn(tr('career.retest',{city}),'qlTest',{city:j.city},'pink',!popUp(j.city))}
    ${btn(tr('career.inspect',{city}),'qlLocate',{city:j.city},'ghost')}</div>
    ${x?`<div class="career-choices">${j.losses.map(v=>btn(`<b>${esc(cityName(v.c))}</b> ${fmtG(v.pre)} → ${fmtG(v.post)} · ${pct(v.pre?v.post/v.pre:0)}`,'qlWorks',{city:v.c},v===x?'on':'ghost',false,'',` aria-pressed="${v===x}"`)).join('')}</div>
    <p>${x.paths.length?tr('career.shared',{city})+' · '+x.paths.map(k=>k.split('|').map(c=>esc(cityName(c))).join(' ↔ ')).join(' / '):tr('career.cascade')}</p>
    <div class="btns">${btn(tr('career.inspect',{city:esc(cityName(x.c))}),'qlLocate',{city:x.c})}
    ${bypass.map(r=>btn(tr('career.bypass',{city:esc(cityName(r.b))})+' · '+Math.round(r.km)+' km','qlBypass',{city:r.b},'pink')).join('')}
    ${modeOn('autarky')||isNoTransit(x.c)?'':btn(tr('career.local'),'qlLocate',{city:x.c,up:1},'ghost')}</div>`:`<p>${tr('quality.nobody_hurt')}</p>`}
    </section>`;
}
function qlWorkLink(){
  const j=S&&QL_WORK.get(S);
  if(!j||!j.map||!S.pops[j.city]||!qlCanTest())return '';
  const city=esc(cityName(j.city));
  return `<section class="career compact"><b>${tr('career.open_work',{city})}</b>
    <div class="btns">${btn(tr('career.retest',{city}),'qlTest',{city:j.city},'pink',!popUp(j.city))}${btn(tr('career.work'),'qlOpen',{k:'metro'},'ghost')}</div></section>`;
}
Object.assign(ACT,{
 qlWorks:({city}={})=>{const j=QL_WORK.get(S);if(!j||!j.losses.some(x=>x.c===city))return;j.focus=city;qlModal('metro');},
 qlLocate:({city,up}={})=>{const j=QL_WORK.get(S);if(!j||!S.pops[city]||city!==j.city&&!j.losses.some(x=>x.c===city))return;
   j.map=true;closeModal();ACT.focusCity({city});UI.tab=up?'up':'links';renderPanel();},
 qlBypass:({city}={})=>{const j=QL_WORK.get(S);if(!j||!j.focus||!S.pops[j.focus]||!qlAlternatives(j,j.focus).some(p=>p.b===city))return;
   ACT.qlLocate({city:j.focus});UI.route='diverse';UI.via=null;UI.lmode=modeOn('autarky')?'df':'wave';ACT.linkTo({a:j.focus,b:city});},
});
Object.assign(ACT,{
 careerOpen:({v,k}={})=>{
   if(!careerOn())return;
   if(v==='earn'){closeModal();ACT.focusCity({city:S.home});UI.tab='cust';renderPanel();}
   if(v==='track')careerTracks();
   if(v==='report')careerReport(k);
   if(v==='season'&&careerLate())careerSeaModal();
   if(v==='score')careerScoreModal(false);
 },
 careerFocus:({k,from}={})=>{
   if(!careerLate()||!CAREER_TRACKS.includes(k))return;
   const c=careerState();if(c.track?.k===k)return;
   const a=c.track;
   if(a&&!a.done&&a.log.length&&from!==a.k+'@'+a.start){
     careerDialog(tr('career.track'),`<h3>${careerTitle(a.k)} → ${careerTitle(k)}</h3>
       <p>${tr('career.progress',{n:Math.min(27,careerGood(a)),days:a.log.length})}</p>
       <p class="why">${tr('career.scoring')}</p>
       <div class="btns">${careerNav('track',tr('common.cancel'))}${btn(tr('career.choose'),'careerFocus',{k,from:a.k+'@'+a.start},'pink')}</div>`);
     return;
   }
   c.track={k,start:S.day,last:S.day,done:0,log:''};save();renderLeft();careerTracks();
 },
 careerPlan:({k,id,cost,mode,go}={})=>{
   if(!careerOn())return;
   const c=careerState();
   if(['defer','show','hide'].includes(mode)){
     c.hide=mode==='hide';c.defer=mode==='defer'?S.day+monLen(S.day)-cal(S.day).d+1:0;
     save();renderLeft();closeModal();return;
   }
   if(go){
     const p=c.plan;if(!p)return;
     closeModal();
     if(p.k==='term'&&S.biz.some(b=>b.id===p.id)){ACT.custGo({id:p.id});return;}
     if(p.k==='grow'&&S.offers.some(o=>o.id===p.id)){ACT.dealsFold({k:'o:'+p.id,o:1});return;}
     if(p.k==='hot'){
       const i=p.id.indexOf(':'),type=p.id.slice(0,i),ref=p.id.slice(i+1);
       if(type==='l'&&S.links.some(l=>l.id===ref)){ACT.selLink({id:ref});return;}
       const x=caiThings().find(x=>x.k===type&&x.id===ref);
       if(x){ACT.focusCity({city:x.city});UI.tab=type==='r'?'links':type==='t'?'up':'peer';renderPanel();return;}
     }
     careerReport();toast(tr('career.changed'),'');return;
   }
   const x=careerChoices().find(q=>q.k===k&&q.id===id&&q.cost===cost);
   if(!x){careerReport();toast(tr('utilities.quote_changed'),'bad');return;}
   c.plan={k,id,cost:cost??-1,d:S.day,g:R.served,net:R.revMo-R.costMo,cash:S.cash};c.hide=false;c.defer=0;
   save();renderLeft();careerReport();
 },
});
Object.assign(ACT,{
 careerSeason:({k,cost,u}={})=>{
   if(!careerLate())return;
   const c=careerState(),p=c.sea;
   if(k==='book'&&!p){
     const next=careerSeaOffer();
     if(!next||next.u!==u){careerSeaModal();return;}
     c.sea=next;
   }else if(k==='again'&&p&&S.day>=p.start+7)delete c.sea;
   else if(p&&S.day<p.start&&p.mode!=='lease'){
     if(k==='recheck'){p.path=careerBypass(p.a,p.b,p.u);p.mode='none';}
     else if(k==='lease'){
       const price=careerQuote(p);
       if(!price||price!==cost){toast(tr('utilities.quote_changed'),'bad');careerSeaModal();return;}
       if(!spend(price))return;
       p.fee=price;p.mode=k;
     }else if(k==='none'||k==='route'&&p.path.length)p.mode=k;
     else return;
   }else return;
   save();renderLeft();careerSeaModal();
 },
});
Object.assign(ACT,{
 careerScore:({show,photo}={})=>{
   if(!S||pzOn()||S.lost)return;
   if(photo)shareModal(!!show);else careerScoreModal(!!show);
 },
 careerExport:()=>{
   const card=document.querySelector('#modal:not([hidden]) #careerScore');
   if(!card)return;
   const lines=[tr('career.score'),...Array.from(card.querySelectorAll('h3,li,p'),x=>x.textContent.trim())];
   const blob=new Blob([lines.join('\n')+'\n'],{type:'text/plain;charset=utf-8'});
   const a=document.createElement('a');
   a.href=URL.createObjectURL(blob);a.download='series-of-tubes-report.txt';
   document.body.appendChild(a);a.click();
   setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
 },
});
