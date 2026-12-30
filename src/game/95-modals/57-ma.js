// Offers and live integration use one inspector. No quotation or pending
// confirmation belongs in the save; only a signed portfolio changes cash.
const MA_VIEWS=new WeakMap();
function maView(){
  if(!MA_VIEWS.has(S))MA_VIEWS.set(S,{id:'',c:'',mode:'full',review:null});
  return MA_VIEWS.get(S);
}
const maModeName=k=>({full:tr('ops.ma.full'),plant:tr('ops.ma.plant'),clients:tr('ops.ma.clients')})[k];
const maOrigin=r=>({sale:tr('ops.ma.sale'),exit:tr('ops.ma.exit'),bust:tr('ops.ma.bust')})[r]||tr('ops.ma.sale');
const maTag=color=>({green:tr('ops.ma.green'),orange:tr('ops.ma.orange'),red:tr('ops.ma.red'),blue:tr('ops.ma.blue')})[color];
const maFlag=color=>`<span class="ma-tag"><i class="ma-dot ma-${color}"></i>${maTag(color)}</span>`;
const maTitle=p=>cityName(p.home)+' · '+opsRivalName(p.source);
const maPresent=(p,c)=>!c||p.home===c||p.rows.some(x=>x.c===c);
function maSelection(c){
  if(!opsOn()||!S.hub.ma)return [];
  return maOffers().concat(S.hub.ma.deals).filter(p=>maPresent(p,c));
}
function maOpen(id,c){
  if(!opsOn())return;
  const p=maSelection().find(z=>z.id===id);
  if(!p)return;
  Object.assign(maView(),{id,c:p.rows.some(x=>x.c===c)?c:'',review:null});
  hubOpen({tab:'group'});
}
function maUIAct(action,d){
  if(!opsOn()||S.lost||!d)return false;
  const v=maView(),p=maSelection().find(z=>z.id===(action==='maChoose'&&d.key==='id'?d.v:d.id));
  if(!p)return false;
  if(action==='maShow'){maShow(p,d.c);return 'handled';}
  if(action==='maLayer'){maMapEnd();return false;}
  if(action==='maInspect'){
    const x=p.rows.find(x=>x.c===d.c);
    if(x)Object.assign(v,{id:p.id,c:x.c,review:['maRemove','maSell'].includes(d.op)?{id:p.id,c:x.c,op:d.op}:null});
    return false;
  }
  if(action==='maChoose'){
    if(d.key==='id')Object.assign(v,{id:p.id,c:'',mode:'full',review:null});
    if(d.key==='mode'&&MA_MODES.includes(d.v))Object.assign(v,{id:p.id,mode:d.v});
    if(d.key==='c'&&p.rows.some(x=>x.c===d.v))Object.assign(v,{id:p.id,c:d.v,review:null});
  }
  return false;
}
function maRowPick(p,c){
  const rows=p.rows,v=maView();
  const x=rows.find(x=>x.c===v.c&&p.id===v.id)||rows.find(x=>x.c===c)||rows[0];
  const title=z=>cityName(z.c)+' · '+(p.mode==='plant'?fmtG(z.cap):z.name);
  const html=rows.length>1?opsSelect(tr('ops.ma.batch'),'maChoose',{id:p.id,key:'c'},rows.map(z=>[z.c,title(z)]),x.c):
    '<b>'+esc(title(x))+'</b>';
  return {x,html};
}
function maAsset(p,x){
  const life=Math.max(0,x.life-Math.floor((S.day-(p.start??S.day))/30));
  const rent=p.mode?maLease(p,x):x.rent;
  const warn=[];
  if(x.duplicate)warn.push(tr('ops.ma.duplicate'));
  if(x.risk)warn.push(tr('ops.ma.shared'));
  if(!x.removed&&x.build>S.day)warn.push(tr('common.building')+' · '+hubDate(x.build));
  if(!x.merged&&!x.removed&&p.mode!=='clients'&&life<=6)warn.push(tr('ops.ma.life')+' ≤ 6');
  if(p.mode!=='plant'&&x.end>S.day&&x.end<=S.day+90)warn.push(tr('ops.ma.expiring'));
  return `<div class="ma-asset">
    ${warn.length?`<div class="why">${warn.join(' · ')}</div>`:''}
    ${p.mode!=='plant'?hubKv(esc(x.name),fmtG(x.g)+' · '+hubMo(x.rate))+hubKv(tr('ops.ma.term'),hubDate(x.end)):''}
    ${p.k==='compute'?hubKv(tr('ops.ma.residence'),esc(x.cc)):''}
    ${p.mode!=='clients'&&!x.removed?hubKv(x.sea?tr('ops.ma.sea'):tr('ops.ma.plant'),fmtG(x.cap)+' · '+fmt$(x.book))+
      hubKv(tr('ops.ma.life'),life):''}
    ${rent?hubKv(tr('ops.sale.lease')+' · '+(x.term>S.day?hubDate(x.term):'×1.35'),hubMo(rent)):''}</div>`;
}
function maPriceCard(p,c){
  const v=maView(),mode=v.mode,options=MA_MODES.map(k=>[k,maQuote(p,k)]);
  const q=options.find(([k])=>k===mode)[1];
  const {x,html}=maRowPick(p,c);
  const book=p.rows.reduce((s,y)=>s+y.book,0);
  const risks=p.rows.filter(y=>y.risk||y.duplicate||y.life<=6||y.end<=S.day+90);
  const row=(name,val)=>hubKv(name,hubMo(val||0));
  return `<div class="ma-price">
    ${hubKv(maOrigin(p.reason)+' · '+hubUnit(p.k),hubDate(p.until))}
    ${hubKv(tr('ops.ma.book')+' · '+p.rows.length,fmt$(book))}
    ${risks.length?`<p class="why">${risks.map(y=>hubEscCity(y.c)).join(' · ')} · ${tr('ops.ma.red')}</p>`:''}
    <div class="ma-modes">${options.map(([k,o])=>opsBtn(maModeName(k)+'<br>'+fmt$(o.price),'maChoose',
      {key:'mode',id:p.id,v:k},'sm '+(mode===k?'sun':'ghost'))).join('')}</div>
    ${hubKv(tr('common.debt'),fmt$(q.debt))}
    ${row(tr('common.revenue'),q.income)}
    ${row(tr('ops.sale.lease'),q.rent)}
    ${row(tr('ops.ma.equipment'),q.equipment)}
    ${row(tr('ops.ma.payment'),q.payment)}
    ${row(tr('common.costs'),q.cost)}
    ${row(tr('ops.ma.margin'),q.income-q.cost)}
    <div class="ma-scenarios"><b>${tr('ops.ma.outlook')}</b>
    ${hubKv(tr('ops.ma.keep'),fmt$(q.keep))}
    ${hubKv(tr('ops.ma.trim'),fmt$(q.trim))}
    ${hubKv(tr('ops.ma.walk'),fmt$(q.exit))}</div>
    ${html}${maAsset(p,x)}
    <div class="hub-actions">
      ${opsBtn(tr('ops.ma.buy')+' · '+maModeName(mode)+' '+fmt$(q.price),'maBuy',{id:p.id,mode,price:q.price},'pink sm',!hubReady()||q.price>S.cash||!!chFrozen())}
      ${opsBtn(tr('ops.ma.pass'),'maPass',{id:p.id},'ghost sm',!!chFrozen())}
    </div>${q.price>S.cash?`<p class="why">${tr('ops.policy.cash')}</p>`:''}</div>`;
}
function maControls(p,x){
  const v=maView(),d={id:p.id,c:x.c},button=(op,label,fee,preview=false)=>{
    const why=maCan(op,p,x);
    const text=label+(fee==null?'':' '+fmt$(fee));
    return `<div>${opsBtn(text,preview?'maInspect':op,preview?{...d,op}:fee==null?d:{...d,fee},
      'sm '+(preview?'ghost':''),!!why||!!chFrozen())}${why?`<small>${esc(why)}</small>`:''}</div>`;
  };
  if(v.review?.id===p.id&&v.review.c===x.c&&!x.removed){
    const op=v.review.op,impact=maImpact(p,x),{fee,value}=impact;
    const why=maCan(op,p,x);
    return `<section class="ma-confirm">
      <b>${tr('ops.ma.affected')}</b>
      <p>${impact.names.map(esc).join(' · ')||tr('common.none')}</p>
      ${hubKv(tr('ops.ma.fee'),fmt$(fee))}
      ${op==='maSell'?hubKv(tr('ops.ma.proceeds'),fmt$(value)):''}
      ${why?`<p class="why">${esc(why)}</p>`:''}
      <div class="hub-actions">
        ${opsBtn(op==='maSell'?tr('ops.ma.transfer'):tr('ops.ma.shutdown'),op,{...d,fee,value},'pink sm',!!why||!!chFrozen())}
        ${opsBtn(tr('common.cancel'),'maInspect',d,'ghost sm')}</div></section>`;
  }
  let rows='';
  if(!p.done&&p.mode!=='plant'&&!x.cancelled)rows+=x.at==null?
    button('maCut',tr('ops.ma.cut')):button('maUndo',tr('ops.ma.undo'));
  if(!x.removed){
    if(p.mode!=='clients'&&!x.merged)rows+=button('maMerge',tr('ops.ma.merge'),maMergeFee(x));
    if(maLease(p,x)&&!x.reneg)rows+=button('maRent',tr('ops.ma.reneg'),maRentFee(x));
    rows+=button('maRemove',tr('common.remove'),null,true);
    if(p.mode!=='clients')rows+=button('maSell',tr('ops.ma.sell'),null,true);
  }
  return rows?`<div class="ma-controls">${rows}</div>`:'';
}
function maIntegration(p,c){
  const {x,html}=maRowPick(p,c),d={id:p.id,c:x.c};
  const q=maLedger(p,R),l=maRowLedger(p,x,R),s=maService(p,x,R);
  const active=maMapOn()&&MA_FOCUS.id===p.id;
  const count=p.rows.filter(x=>x.accept).length;
  return `<div class="ma-active">
    ${hubKv(maModeName(p.mode)+' · '+hubUnit(p.k),hubDate(p.start+90))}
    ${p.mode==='plant'?'':hubKv(p.done?tr('ops.ma.retained'):tr('ops.ma.accepted'),(p.done?p.kept:count)+' / '+p.rows.length)}
    ${hubKv(tr('ops.ma.margin'),hubMo(q.income-q.cost))}
    ${hubKv(tr('common.debt'),fmt$(p.debt))}
    ${hubKv(tr('ops.ma.legacy'),hubMo(q.legacy))}
    ${hubKv(tr('ops.ma.new'),hubMo(q.newCost))}
    <div class="hub-actions">
      ${opsBtn(tr('ops.ma.map'),'maShow',d,'sun sm')}
      ${active?opsBtn(tr('common.close'),'maLayer',d,'ghost sm'):''}
      ${!p.done?opsBtn(p.paused?tr('common.resume'):tr('common.pause'),'maPause',d,'sm',!!maCan('maPause',p,x)||!!chFrozen()):''}
    </div>
    ${html}
    ${hubKv(maFlag(maColor(p,x,R)),hubMo(l.income-l.cost))}
    ${p.mode!=='plant'?`${hubKv(tr('ops.extra.delivery_2')+' · '+tr('ops.ma.legacy')+' / '+tr('ops.ma.new'),pct(s.old)+' / '+pct(s.new))}
      ${hubKv(tr('common.costs')+' · '+tr('ops.ma.legacy')+' / '+tr('ops.ma.new'),hubMo(l.legacy)+' / '+hubMo(l.newCost))}
      ${p.done||x.cancelled?hubKv(tr('ops.ma.retained'),x.keep?'✓':'—'):hubKv(tr('ops.ma.streak'),String(x.clean||0))}
      <p class="hub-meta">${tr('ops.ma.sla')}</p>`:''}
    ${maControls(p,x)}
    ${maAsset(p,x)}
  </div>`;
}
function maHistory(){
  const past=S.hub.ma.history;
  if(!past.length)return '';
  return `<details class="ma-history"><summary>${tr('ops.ma.history')}</summary>
    ${past.map(h=>hubKv(hubEscCity(h.home)+' · '+hubDate(h.d),h.mode==='pass'?
      (h.buyer?esc(opsRivalName(h.buyer))+' · '+fmt$(h.price):'—'):maModeName(h.mode)+' · '+fmt$(h.cash)+' · '+tr('ops.ma.retained')+' '+h.kept)).join('')}
    </details>`;
}
function maPanel(c){
  const list=maSelection(c);
  const past=!c&&opsOn()&&S.hub.ma?maHistory():'';
  if(!list.length){
    if(c)return past;
    const m=S.hub.ma,ready=hubUnlocked('group');
    const waitDays=m?Math.max(0,(m.next||0)-S.day):0;
    const rivals=(typeof opsCompetitors==='function'?opsCompetitors():[]).filter(r=>!r.down&&!r.balance?.out).length;
    return `<section class="hub-card ma-panel">
      <h3>${tr('ops.ma.title')}</h3>
      <p class="hub-meta">${ready?tr('ux.ma_empty_live',{days:waitDays,rivals}):esc(hubUnlockNote('group'))}</p>
      <div class="hub-actions">${opsBtn('🗺️ '+tr('ux.ma_view_rivals'),'atlasMap',{layer:'rival'},'ghost sm')}</div>
      ${past}</section>`;
  }
  const v=maView(),p=list.find(x=>x.id===v.id)||list[0];
  const label=z=>maTitle(z)+' · '+(z.mode?maModeName(z.mode):maOrigin(z.reason));
  return `<section class="hub-card ma-panel">
    <h3>${tr('ops.ma.title')}</h3>
    ${list.length>1?opsSelect(tr('ops.ma.title'),'maChoose',{key:'id'},list.map(z=>[z.id,label(z)]),p.id):`<b>${esc(maTitle(p))}</b>`}
    ${p.mode?maIntegration(p,c):maPriceCard(p,c)}${past}</section>`;
}
