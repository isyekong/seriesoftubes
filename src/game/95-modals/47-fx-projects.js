// Build from authorised alliance inventory. A selectable hop joins the last
// city and cannot repeat a city or primary operator already on the route.
const fxCount=(d,key,max)=>`<div class="fx-actions">
  ${btn('−','fxNav',{op:key,delta:-1},'sm ghost',d[key]<=2)}
  <b>${d[key]}</b>${btn('+','fxNav',{op:key,delta:1},'sm ghost',d[key]>=max)}</div>`;
const fxProjectHeader=(v,p)=>fxRow(fxActor(v,p.by),fxBadge(v,p))+
  fxRow(tr('ops.fx.expires'),fxClock(p.from?p.until:p.deadline));
function fxTender(v,d,a){
  if(a.members.length<2)return fxNote(tr('ops.fx.need_team'));
  const f=d.fields,edges=[];
  for(const m of a.members)for(const l of m.lines||[]){
    if(!omRouteOk(l.k)||!l.free)continue;
    const [u,w]=l.k.split('|');
    for(const [from,to] of [[u,w],[w,u]])edges.push({...l,from,to,seller:m.key,token:m.key+':'+l.k});
  }
  if(!edges.length)return fxNote(tr('ops.fx.no_stock'));
  d.legs=Math.min(d.legs,a.members.length);
  const starts=[...new Set(edges.map(x=>x.from))];
  const first=new Set(edges.filter(x=>edges.some(y=>y.from===x.to&&x.from!==y.to&&x.seller!==y.seller)).map(x=>x.from));
  starts.sort((x,y)=>Number(first.has(y))-Number(first.has(x))||cityName(x).localeCompare(cityName(y)));
  if(!f.jobTerm)f.jobTerm='8640';
  let h=fxFields(fxPick(d,'start',tr('ops.fx.origin'),starts.map(c=>[c,cityName(c)])),
    fxPick(d,'jobTerm',tr('ops.fx.term'),fxTerms()),fxField(d,'jobG','Gbps',10),fxField(d,'jobMs','ms ≤',500,1,2000));
  h+=fxRow(tr('ops.fx.segment'),fxCount(d,'legs',Math.min(4,a.members.length)));
  const stops=[f.start],picked=[];
  for(let i=0;i<d.legs;i++){
    const candidates=edges.filter(l=>l.from===stops.at(-1)&&!stops.includes(l.to)&&!picked.some(p=>p.l.seller===l.seller));
    if(!candidates.length){h+=fxNote(tr('ops.fx.contiguous'));break;}
    const line=fxPick(d,'leg'+i,(i+1)+' · '+cityName(stops.at(-1))+' →',candidates.map(l=>
      [l.token,cityName(l.to)+' · '+fxPerson(v,l.seller)+' · '+fmtG(l.free)+' · '+Math.round(l.ms)+' ms']));
    const l=candidates.find(z=>z.token===f['leg'+i]),ref=fxReference(v,l.k);
    const standby='backup'+i,price='price'+i+'_'+l.k;
    const others=edges.filter(z=>z.from===l.from&&z.k===l.k&&z.seller!==l.seller);
    const backup=fxPick(d,standby,tr('common.backup'),[['',tr('common.none')],...others.map(z=>[z.seller,fxPerson(v,z.seller)+' · '+fmtG(z.free)])]);
    const spare=others.find(z=>z.seller===f[standby]);
    h+=`<div class="fx-part">${line}${fxFields(fxField(d,price,tr('fedplay.per_gbps'),ref,Math.ceil(ref/2),ref*2),backup)}</div>`;
    picked.push({l,price,spare});stops.push(l.to);
  }
  const cap=Math.min(...picked.map(x=>Math.min(x.l.free,x.spare?.free??Infinity)));
  const elapsed=picked.reduce((t,x)=>t+x.l.ms,0);
  const build=()=>{
    const g=fxNum(f.jobG),ms=fxNum(f.jobMs,1,2000),term=+f.jobTerm;
    if(!g||!ms||picked.length!==d.legs)return null;
    if(g>cap)return {error:'stock'};
    if(elapsed>ms)return {error:'latency'};
    const legs=picked.map(({l,price,spare})=>({k:l.k,seller:l.seller,rate:fxNum(f[price]),backup:spare?.seller||''}));
    if(legs.some(l=>!fxRateOk(v,l.k,l.rate)))return {error:'price'};
    return {op:'tender',id:a.id,g,ms,term,legs};
  };
  if(picked.length)h+=fxRow(hubPath(stops),fmtG(cap)+' · '+Math.ceil(elapsed)+' ms');
  h+=fxNote(tr('ops.fx.approval'))+fxBtn(d,tr('ops.fx.propose'),build,picked.length!==d.legs,'pink sm');
  return fxCard(tr('ops.fx.tender'),h);
}
function fxJob(v,d,p,a){
  const id=p.id,revision=p.revision,pending=fxPendingItem(v,p),live=fxActiveItem(v,p);
  const parties=[...new Set(p.legs.flatMap(l=>[l.seller,l.backup]).filter(Boolean))];
  let h=fxProjectHeader(v,p)+fxRow(tr('proc.delivery'),fmtG(p.delivered)+' / '+fmtG(p.g)+' · '+Math.ceil(p.lat)+' / '+p.ms+' ms')+
    fxRow(tr('fedui.signed')+' · v'+revision,p.signed.length+' / '+parties.length)+
    fxRow(tr('ops.fx.settled')+' · '+fxSpan(p.term),fxAmountText(p.paid));
  for(const [leg,l] of p.legs.entries()){
    const actor=key=>(p.signed.includes(key)?'✓ ':'')+fxActor(v,key);
    h+=`<div class="fx-part">${fxRow((leg+1)+' · '+fxRoute(l.k),actor(l.seller))}
      ${fxRow(tr('fedplay.per_gbps'),fxAmountText(l.rate))}
      ${fxRow(tr('proc.delivery'),fmtG(l.delivered||0)+' · '+Math.ceil(l.lat||0)+' ms')}
      ${fxRow(tr('ops.fx.settled')+' / '+tr('ops.fx.fine'),fxAmountText(l.paid)+' / '+fxAmountText(l.fine))}
      ${l.backup?fxRow(tr('common.backup')+(l.protected?' ✓':''),actor(l.backup))+
        fxRow(tr('ops.fx.settled')+' / '+tr('ops.fx.fine'),fxAmountText(l.backupPaid)+' / '+fxAmountText(l.backupFine)):''}
      ${l.npc||l.covered?fxRow(tr('ops.fx.npc'),fxAmountText(l.covered)):''}`;
    if(pending&&l.seller===v.key){
      const price='amend'+id+'_'+revision+'_'+leg,ref=fxReference(v,l.k);
      h+=fxFields(fxField(d,price,tr('fedplay.per_gbps'),l.rate,Math.ceil(ref/2),ref*2),
        fxBtn(d,tr('ops.fx.reprice'),()=>{
          const rate=fxNum(d.fields[price]);
          return fxRateOk(v,l.k,rate)?{op:'reprice',id,leg,revision,rate}:{error:'price'};
        }));
    }
    if(live&&p.group===a?.id)h+=fxBtn(d,tr('ops.fx.drill'),()=>({op:'drill',id,leg}),
      v.challenges.some(x=>x.job===id&&x.leg===leg&&x.until>v.slot),'ghost sm');
    h+='</div>';
  }
  if(pending)h+=fxNote(tr('ops.fx.approval'));
  if(pending&&parties.includes(v.key)&&!p.signed.includes(v.key))
    h+=fxBtn(d,tr('world.accept')+' · v'+revision,()=>({op:'confirm',id,revision}),false,'sun sm');
  if(pending&&p.by===v.key)h+=fxBtn(d,tr('ops.fx.cancel'),()=>({op:'withdraw',id}),false,'ghost sm');
  return fxCard(p.legs.map(l=>fxRoute(l.k)).join(' · '),h);
}
function fxChallenge(v,d,x){
  const can=x.until>v.slot&&!x.helpers.some(y=>y.key===v.key)&&x.segments?.[x.leg]?.key!==v.key;
  return fxCard(tr('ops.fx.drill')+' · '+fxRoute(x.k),fxRow(tr('ops.fx.expires'),fxClock(x.until))+
    fxRow(tr('proc.delivery'),fmtG(x.before)+' → '+fmtG(x.after)+' / '+fmtG(x.g))+
    (x.segments||[]).map(m=>fxRow(fxActor(v,m.key)+' · '+fxRoute(m.k),fmtG(m.g)+' + '+fmtG(m.backup||0))).join('')+
    x.helpers.map(y=>fxRow(fxActor(v,y.key),'+'+fmtG(y.g))).join('')+fxNote(tr('ops.fx.dry_run'))+
    (can?fxBtn(d,tr('ops.fx.assist'),()=>({op:'assist',id:x.id,k:x.k}),false,'sun sm'):''));
}
function fxBuilder(d,hasItems,render){
  if(!hasItems)return render();
  return btn(d.editor?tr('common.cancel'):'+ '+tr('ops.fx.propose'),'fxNav',{op:'build'},'sm sun')+
    (d.editor?render():'');
}
function fxJobsPage(v,d){
  const a=fxAlliance(v),pages=fxPages(d,v.jobs.length+v.challenges.length);
  const rows=v.challenges.slice().reverse().map(x=>()=>fxChallenge(v,d,x))
    .concat(v.jobs.slice().reverse().map(p=>()=>fxJob(v,d,p,a)));
  return (a?fxBuilder(d,rows.length,()=>fxTender(v,d,a)):fxNote(tr('ops.fx.need_team')))+
    rows.slice(d.page*8,d.page*8+8).map(fn=>fn()).join('')+pages;
}
const fxAssetKind=k=>({estate:tr('ops.fx.estate'),site:tr('ops.fx.site'),cable:tr('ops.fx.cable')})[k];
function fxVenture(v,d,a){
  if(a.members.length<2)return fxNote(tr('ops.fx.need_team'));
  const f=d.fields,t=fxTopology(),lines=fxLines(t),sites=fxSites(t);
  const type=fxPick(d,'kind',tr('ops.fx.joint'),['estate','site','cable'].map(k=>[k,fxAssetKind(k)]));
  const kind=f.kind,site=kind==='site';
  const reserved=new Set([...(v.ownEstates||[]),...v.assets.filter(p=>p.by===v.key&&fxActiveItem(v,p)).map(p=>p.plant)]);
  const plants=lines.flatMap(l=>(l.plants||[]).filter(p=>p.kind===kind&&p.g>0&&!reserved.has(p.id))
    .map((p,i)=>({...l,plant:p.id,n:i+1,room:Math.min(p.g,l.room)})));
  const menu=site?sites.map(x=>[x.c,cityName(x.c)+' · '+fmtG(x.g)]):
    plants.map(l=>[l.plant,fxLineLabel(l)+' · #'+l.n]);
  const choice=fxPick(d,'resource',site?tr('common.all_cities'):tr('common.route'),menu);
  const line=plants.find(l=>l.plant===f.resource),k=site?f.resource:line?.k;
  if(!k)return fxCard(tr('ops.fx.joint'),type+fxNote(tr('ops.fx.no_stock')));
  const cap=site?sites.find(x=>x.c===k).g:line.room;
  const rate=site?600:fxReference(v,k)*(kind==='estate'?2:3);
  d.owners=Math.min(d.owners,a.members.length);
  let h=fxFields(type,choice,fxField(d,'jointG','Gbps',Math.min(cap,10),1,cap))+
    fxRow(tr('pie.rk_cost')+' / Gbps · '+fxSpan(25920),fxAmountText(rate))+
    fxRow(tr('fedplay.members'),fxCount(d,'owners',Math.min(a.members.length,4)));
  const picked=[v.key],shares=[];
  for(let i=1;i<d.owners;i++){
    const other=a.members.filter(m=>!picked.includes(m.key));
    const share='share'+d.owners+'_'+i;
    h+=fxFields(fxPick(d,'owner'+i,tr('common.member_fef5'),other.map(m=>[m.key,fxPerson(v,m.key)])),
      fxField(d,share,'%',Math.floor(100/d.owners),1,99));
    picked.push(f['owner'+i]);shares.push(share);
  }
  const propose=()=>{
    const g=fxNum(f.jointG),percent=shares.map(s=>fxNum(f[s],1,99));
    const self=100-percent.reduce((n,x)=>n+x,0);
    if(!g||!(self>=1&&self<=99)||g<d.owners)return null;
    if(g>cap)return {error:'stock'};
    const parts=picked.map((key,i)=>({key,share:i?percent[i-1]:self}));
    return {op:'venture',id:a.id,kind,g,parts,...(site?{c:k}:{k,plant:line.plant})};
  };
  h+=fxNote(tr('ops.fx.stake'))+fxBtn(d,tr('ops.fx.propose'),propose,false,'pink sm');
  return fxCard(tr('ops.fx.joint'),h);
}
const fxRefund=(v,p,x)=>Math.floor(x.amount*.8*Math.min(1,(p.until-v.slot)/(p.until-(p.ready||p.from))));
function fxAsset(v,d,p){
  const my=p.parts.find(x=>x.key===v.key);
  let h=fxProjectHeader(v,p)+fxRow(fxAssetKind(p.kind)+' · '+fmtG(p.g),fxAmountText(p.price));
  if(p.ready>v.slot)h+=fxRow(tr('proc.delivery'),fxClock(p.ready));
  for(const x of p.parts){
    h+=`<div class="fx-part">${fxRow((p.signed.includes(x.key)?'✓ ':'')+fxActor(v,x.key),x.share+'% · '+fxAmountText(x.amount))}
      ${fxRow(tr('proc.delivery'),fmtG(x.delivered??0)+' / '+fmtG(x.g))}
      ${x.exit?fxRow(tr('ops.fx.refund'),fxAmountText(x.refund)):''}</div>`;
  }
  if(my&&fxPendingItem(v,p)&&!p.signed.includes(v.key))
    h+=fxBtn(d,tr('ops.fx.invest')+' · '+fxAmountText(my.amount),()=>({op:'invest',id:p.id}),false,'sun sm');
  if(my&&fxActiveItem(v,p)&&!my.exit){
    const refund=fxRefund(v,p,my);
    h+=fxBtn(d,tr('ops.fx.divest')+' · '+fxAmountText(refund),()=>({op:'divest',id:p.id}),
      p.by===v.key&&p.parts.some(y=>y.key!==v.key&&!y.exit),'ghost sm');
  }
  return fxCard(p.c?hubEscCity(p.c):fxRoute(p.k),h);
}
function fxAssetsPage(v,d){
  const a=fxAlliance(v),pages=fxPages(d,v.assets.length);
  return (a?fxBuilder(d,v.assets.length,()=>fxVenture(v,d,a)):fxNote(tr('ops.fx.need_team')))+v.assets.slice().reverse().slice(d.page*8,d.page*8+8)
    .map(p=>fxAsset(v,d,p)).join('')+pages;
}
