// Port claims overlap the owned site's room. Release the current IX claim
// for an edit, as the relay replaces it in the same operation.
function fxSites(t,editing=false){
  const x=fxFor(),held={...x?.sites};
  for(const b of x?.buy||[])for(const c of b.k.split('|'))held[c]=(held[c]||0)+b.held;
  if(!editing)for(const m of x?.ix||[])held[m.c]=(held[m.c]||0)+m.held;
  return t.sites.map(z=>({...z,g:Math.max(0,z.g-(held[z.c]||0))})).filter(z=>z.g>0);
}
function fxLines(t){
  return t.lines.map(l=>({...l,room:Math.max(0,l.free-fxHeld(l.k))})).filter(l=>l.room>0);
}
const fxLineLabel=l=>fxPlaces(l.k)+' · '+fmtG(l.room)+' · '+Math.round(l.ms)+' ms';
function fxPages(d,n){
  const pages=Math.ceil(n/8);
  d.page=clamp(d.page,0,Math.max(0,pages-1));
  if(pages<=1)return '';
  return `<div class="fx-pages">${btn('‹','fxNav',{op:'page',delta:-1},'ghost sm',!d.page)}
    <b>${d.page+1} / ${pages}</b>${btn('›','fxNav',{op:'page',delta:1},'ghost sm',d.page>=pages-1)}</div>`;
}
function fxMarketPage(v,d){
  const f=d.fields;
  const sections={buy:tr('ops.p_y'),sell:tr('fedplay.sell'),rent:tr('ops.fx.leases')};
  d.section=d.section||'buy';
  const nav=`<div class="fx-actions">${Object.entries(sections).map(([k,t])=>segB(t,'fxNav',{op:'section',k},d.section===k)).join('')}</div>`;
  if(d.section==='rent')return nav+fxLeaseBook(v,d);
  const topology=fxTopology(),sites=new Map(fxSites(topology).map(z=>[z.c,z.g]));
  if(d.section==='sell'){
    const lines=fxLines(topology);
    if(!lines.length)return nav+fxCard(tr('fedplay.sell'),fxNote(tr('ops.fx.no_stock')));
    const choose=fxPick(d,'sellLine',tr('common.route'),lines.map(l=>[l.k,fxLineLabel(l)]));
    const line=lines.find(l=>l.k===f.sellLine),k=line.k,ref=fxReference(v,k);
    if(!f.term)f.term='288';
    const amount='volume'+k,price='rate'+k;
    const post=()=>{
      const g=fxNum(f[amount]),rate=fxNum(f[price]);
      if(!(g<=line.room))return {error:'stock'};
      if(!fxRateOk(v,k,rate))return {error:'price'};
      return {op:'post',k,g,rate,term:+f.term};
    };
    return nav+fxCard(tr('ops.fx.post'),choose+fxFields(
      fxField(d,amount,'Gbps',Math.min(10,line.room),1,line.room),
      fxField(d,price,tr('fedplay.per_gbps'),ref,Math.ceil(ref*.5),2*ref),
      fxPick(d,'term',tr('ops.fx.term'),fxTerms()))+
      fxRow(tr('ops.fx.reference'),fxAmountText(ref)+' × 0.5–2')+
      fxNote(tr('ops.fx.listing'))+fxBtn(d,tr('ops.fx.post'),post,false,'pink sm'));
  }
  const all=v.orders.filter(x=>x.g>0&&x.until>v.slot);
  const route=[...new Set(all.map(x=>x.k))].sort().map(k=>[k,fxPlaces(k)]);
  const filters=fxFields(
    fxPick(d,'corridor',tr('common.route'),[['',tr('fedui.all')],...route]),
    fxPick(d,'duration',tr('ops.fx.term'),[['',tr('fedui.all')],['short',tr('ops.fx.spot')],['long',tr('ops.fx.long')]]),
    fxPick(d,'scope',tr('common.offers'),[['',tr('fedui.all')],['mine',tr('ops.fx.mine')],['ready',tr('proc.available')]]),
    fxPick(d,'min','Gbps ≥',[1,10,40,100,400,800,1600].map(n=>[String(n),n])));
  const room=o=>Math.min(o.g,...o.k.split('|').map(c=>sites.get(c)||0));
  const has=o=>room(o)>0;
  const rows=all.filter(x=>(!f.corridor||x.k===f.corridor)&&x.g>=+f.min&&
    (!f.duration||(f.duration==='short'?x.term<=288:x.term>288))&&
    (!f.scope||(f.scope==='mine'?x.seller===v.key:room(x)>=+f.min&&x.seller!==v.key)))
    .sort((a,b)=>a.rate-b.rate||a.until-b.until);
  const page=fxPages(d,rows.length);
  const items=rows.slice(d.page*8,d.page*8+8).map(o=>{
    const mine=o.seller===v.key,amount='buy'+o.id;
    const summary=fxRow(fxActor(v,o.seller),fmtG(o.g)+' · '+fxSpan(o.term))+
      fxRow(tr('fedplay.per_gbps')+' / '+tr('ops.fx.reference'),fxAmountText(o.rate)+' / '+fxAmountText(fxReference(v,o.k)))+
      fxRow(tr('ops.fx.expires'),fxClock(o.until));
    const buy=()=>{
      const g=fxNum(f[amount]);
      return g<=room(o)?{op:'buy',id:o.id,g,rate:o.rate}:{error:'stock'};
    };
    const act=mine?fxBtn(d,tr('ops.fx.cancel'),()=>({op:'cancel',id:o.id})):has(o)?
      fxFields(fxField(d,amount,'Gbps',Math.min(room(o),10),1,room(o)),fxBtn(d,tr('ops.p_y'),buy,false,'sun sm')):
      fxNote(tr('ops.fx.sites'));
    return fxCard(fxRoute(o.k),summary+act);
  }).join('');
  return nav+filters+fxRow(tr('common.offers')+' · '+rows.length,btn(tr('common.clear_filters'),'fxNav',{op:'reset'},'ghost sm'))+
    (items||fxEmpty())+page;
}
function fxLeaseBook(v,d){
  const list=v.leases.slice().sort((a,b)=>b.until-a.until);
  const pages=fxPages(d,list.length);
  return (list.slice(d.page*8,d.page*8+8).map(l=>{
    const buy=l.buyer===v.key,renew=l.until>v.slot&&l.until+l.term*FED_SLOT<=v.slot+25920*FED_SLOT;
    return fxCard(fxRoute(l.k),fxRow(buy?tr('ops.p_y'):tr('fedplay.sell'),fxActor(v,buy?l.seller:l.buyer))+
      fxRow(tr('proc.delivery'),fmtG(l.delivered)+' / '+fmtG(l.g))+
      fxRow(tr('fedplay.per_gbps'),fxAmountText(l.rate))+
      fxRow(tr('ops.fx.settled'),fxAmountText(l.paid))+
      fxRow(l.until>v.slot?tr('ops.fx.expires'):tr('common.closed'),fxClock(l.until))+
      (buy&&l.until>v.slot?fxBtn(d,tr('fedplay.renew')+' · '+fxSpan(l.term),
        ()=>({op:'renew',id:l.id,rate:l.rate}),!renew,'sm sun'):''));
  }).join('')||fxEmpty())+pages;
}
const fxRole=role=>({owner:tr('ops.fx.owner'),officer:tr('ops.fx.officer'),member:tr('common.member_fef5')})[role]||'—';
function fxMembersPage(v,d){
  const a=fxAlliance(v),me=fxMyPart(v,a),f=d.fields;
  if(!a){
    const invitations=v.alliances.filter(h=>h.invites.includes(v.key)).map(h=>
      fxCard(esc(maName(h.name)),fxRow(tr('ops.fx.dues'),fxAmountText(h.dues))+
        fxBtn(d,tr('fedui.join'),()=>({op:'join',id:h.id}),false,'sm sun'))).join('');
    const found=()=>{
      const name=maName(f.name).trim(),dues=fxNum(f.dues,0,10000);
      if(!name||name.length>32||!Number.isFinite(dues))return null;
      return {op:'found',name,dues};
    };
    return invitations+fxCard(tr('ops.fx.found'),fxFields(fxField(d,'name',tr('common.name'),'',null),
      fxField(d,'dues',tr('ops.fx.dues'),0,0,10000))+fxNote(tr('ops.fx.fund'))+
      fxBtn(d,tr('ops.fx.found'),found,false,'pink sm'));
  }
  const id=a.id,owner=me.role==='owner';
  const people=a.members.map(m=>`<div class="fx-part">${fxRow(fxActor(v,m.key),fxRole(m.role))}
    ${fxRow(tr('ops.fx.settled'),fxAmountText(m.paid))}
    ${m.g?fxRow('IX',fmtG(m.delivered??m.g)+' / '+fmtG(m.g)):''}</div>`).join('');
  let h=fxCard(esc(maName(a.name)),fxRow(tr('ops.fx.dues'),fxAmountText(a.dues))+
    fxRow(tr('ops.fx.fund_balance'),fxAmountText(a.bank))+fxNote(tr('ops.fx.fund'))+people);
  if(me.role!=='member'){
    const others=v.players.filter(z=>!a.members.some(m=>m.key===z.key)&&!a.invites.includes(z.key));
    if(others.length&&a.members.length<8)h+=fxCard(tr('fedplay.cofound_invite'),
      fxFields(fxPick(d,'invite',tr('common.all_networks'),others.map(z=>[z.key,fxPerson(v,z.key)])),
        fxBtn(d,tr('fedplay.cofound_invite'),()=>({op:'invite',id,who:f.invite}))));
    if(a.invites.length)h+=fxNote(tr('partners.waiting')+' · '+a.invites.map(k=>fxActor(v,k)).join(' / '));
  }
  if(owner&&a.members.length>1)h+=fxCard(tr('ops.fx.roles'),
    fxFields(fxPick(d,'person',tr('common.member_fef5'),a.members.filter(m=>m.key!==v.key).map(m=>[m.key,fxPerson(v,m.key)])),
      fxPick(d,'role',tr('ops.fx.roles'),['member','officer','owner'].map(role=>[role,fxRole(role)])))+
    fxBtn(d,tr('utilities.apply'),()=>({op:'role',id,role:f.role,who:f.person})));
  const sites=fxSites(fxTopology(),true).filter(x=>!a.c||x.c===a.c);
  const select=fxPick(d,'ixSite',tr('common.all_cities'),sites.map(x=>[x.c,cityName(x.c)+' · '+fmtG(x.g)]));
  const cap=sites.find(x=>x.c===f.ixSite)?.g;
  if(!own(PREF,f.ixPref))f.ixPref=me.pref||'normal';
  const pref=fxPick(d,'ixPref',tr('common.egress'),Object.entries(PREF));
  const ix=()=>{
    const g=fxNum(f.ixG);
    return g<=cap?{op:'ix',id,c:f.ixSite,g,pref:f.ixPref}:{error:'stock'};
  };
  h+=fxCard('IX'+(a.c?' · '+hubEscCity(a.c):''),
    (cap?fxFields(select,fxField(d,'ixG','Gbps',me.g||Math.min(10,cap),1,cap),pref)+fxBtn(d,tr('utilities.apply'),ix):fxNote(tr('ops.fx.sites')))+
    (me.g?fxBtn(d,tr('common.leave_ix'),()=>({op:'ix',id,c:a.c,g:0,pref:'normal'}),false,'ghost sm'):''));
  const op=owner?'disband':'leave';
  return h+fxNote(tr('ops.fx.exit_note'))+fxBtn(d,owner?tr('ops.fx.disband'):tr('fedui.leave'),()=>({op,id}),false,'ghost sm');
}
function fxLedgerPage(v,d){
  const reasons={dues:tr('ops.fx.dues'),dues_return:tr('ops.fx.refund'),divest:tr('ops.fx.divest'),invest:tr('ops.fx.invest'),
    segment:tr('ops.fx.segment'),backup:tr('common.backup'),npc:tr('ops.fx.npc'),fine:tr('ops.fx.fine'),
    lease:tr('ops.sale.lease'),sale:tr('fedplay.sell')};
  const pages=fxPages(d,v.records.length);
  const rows=v.records.slice().sort((a,b)=>b.slot-a.slot).slice(d.page*8,d.page*8+8);
  return fxCard(tr('ops.fx.ledger'),fxRow(tr('ops.fx.settled'),fxAmountText(v.wallet))+
    (v.pending?fxRow(tr('partners.waiting'),fxAmountText(v.pending)):'')+fxNote(tr('ops.fx.paid_note')))+
    (rows.map(x=>fxRow(fxClock(x.slot)+'<br>'+esc(own(reasons,x.why)?reasons[x.why]:tr('ops.fx.ledger')),
      (x.delta>0?'+':'')+fxAmountText(x.delta))).join('')||fxEmpty())+pages;
}
