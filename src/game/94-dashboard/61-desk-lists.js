// Search is applied before sorting and paging. Row identity survives reordering on a live network.
const deskQuery=k=>(UI.deskQuery?.[k]||'').trim().toLowerCase();
const deskMatch=(q,...parts)=>!q||parts.join(' ').toLowerCase().includes(q);
const deskCity=c=>CITY[c]?cityName(c)+' '+CITY[c].name+' '+c:'';
const deskNet=n=>NET[n]?netName(n)+' AS'+NET[n].asn+' '+n:'';
const deskSearchBox=k=>`<input class="desk-search" type="search" data-desk-query="${k}" maxlength="64" value="${esc(UI.deskQuery?.[k]||'')}" aria-label="${tr('desk.search')}" placeholder="${tr('desk.search')}">`;
let DESK_TYPING=0;
document.addEventListener('input',e=>{
  const el=e.target,k=el.dataset?.deskQuery;if(!k||e.isComposing)return;
  clearTimeout(DESK_TYPING);
  DESK_TYPING=setTimeout(()=>{if(el.isConnected&&!$('dash').hidden)ACT.deskSearch({k,v:el.value});},150);
});
let DESK_ORIGIN=null;
const deskRowAttr=id=>`data-desk-row="${esc(id)}"`;
const deskCaptureKeys=['netQ','netOnly','netType','netPol','pniF','ixMemF'];
// Only a completed click on a drill-down records a return. A background selection keeps the dashboard open.
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!S||!b||b.disabled||NOC.win||!$('modal').hidden)return;
  if(['closePanel','phoneTab'].includes(b.dataset.act)){DESK_ORIGIN=null;return;}
  if(!['dashLink','dashPop','custGo','goConn','inspectHot','selLink','focusCity','popGo'].includes(b.dataset.act))return;
  const inDash=b.closest('#dashCard'),inNoc=b.closest('#leftBody')&&UI.left==='noc';
  if(!inDash&&!inNoc||b.classList.contains('ihit')||b.tagName==='TR')return;
  const host=inDash?$('dash'):$('leftBody'),row=b.closest('[data-desk-row]');
  const keys=[...host.querySelectorAll('[data-desk-row]')].map(n=>n.dataset.deskRow),id=row?.dataset.deskRow;
  const idx=keys.indexOf(id);
  DESK_ORIGIN={s:S,tab:inDash?UI.dtab:'noc',top:host.scrollTop,id,
    next:keys[idx+1],prev:keys[idx-1],open:UI.dashOpen,
    filters:Object.fromEntries(deskCaptureKeys.map(k=>[k,UI[k]]))};
},true);
function deskReturnButton(){
  const x=DESK_ORIGIN;if(!x||x.s!==S)return '';
  return btn('‹ '+tr('common.back')+' · '+(x.tab==='noc'?'NOC':tr('common.noc_dashboard')),'deskBack',{},'ghost sm desk-back');
}
function deskRestore(){
  const x=DESK_ORIGIN;if(!x||x.s!==S)return;
  Object.assign(UI,x.filters);UI.sel=null;UI.dashOpen=x.open;renderPanel();
  if(x.tab==='noc'){
    DESK_ORIGIN=null;UI.left='noc';UI.leftOpen=true;renderLeft();$('leftBody').scrollTop=x.top;return;
  }
  UI.dtab=x.tab;const host=$('dash');host.hidden=false;
  renderDash();DESK_ORIGIN=null;host.scrollTop=x.top;
  if(!x.id)return;
  const find=id=>[...host.querySelectorAll('[data-desk-row]')].find(n=>n.dataset.deskRow===id);
  let row=find(x.id);
  if(!row){
    row=find(x.next)||find(x.prev);
    toast(tr('desk.gone'),'');
  }
  if(row){
    row.classList.add('desk-target');
    const bounds=row.getBoundingClientRect(),top=host.querySelector('.dhead')?.getBoundingClientRect().bottom||0;
    if(bounds.top<top||bounds.bottom>host.getBoundingClientRect().bottom)row.scrollIntoView?.({block:'center'});
  }
}
// If the network changed while away, grow to the page now containing the selected item.
function deskPage(k,rows,key){
  const x=DESK_ORIGIN;
  if(x&&x.s===S&&x.tab===k&&x.id){
    const i=rows.findIndex(r=>key(r)===x.id);
    if(i>=listN(k))UI.listN={...UI.listN,[k]:i+1};
  }
  return rows.slice(0,listN(k));
}
function deskScrollTo(row){
  const sc=$('panelBody').querySelector('.scroll');if(!sc)return;
  const bar=sc.querySelector('.pnjump');
  sc.scrollTop=row?Math.max(0,sc.scrollTop+row.getBoundingClientRect().top-sc.getBoundingClientRect().top-(bar?bar.offsetHeight:0)):0;
  if(row)row.classList.add('desk-target');
}
// Only circuits have a per-customer path. For ordinary Internet access the routing
// model aggregates demand by city, so identify the city's busiest inbound feed explicitly.
const DESK_ROUTES=new WeakMap();
function deskCustomerPath(b){
  const T=BIZ_T[b.type],key=b.link?'link:'+b.link:T.l2?'l2:'+b.id:T.fiber?'fiber':'city:'+b.city;
  // R is replaced by compute(). Send only these small route hints to a second screen,
  // never the full flow tables. A city shared by many customers needs one lookup.
  if(R.deskRoutes)return R.deskRoutes[key]||{};
  if(!DESK_ROUTES.has(R))DESK_ROUTES.set(R,new Map());
  const paths=DESK_ROUTES.get(R);
  if(paths.has(key))return paths.get(key);
  const direct=b.link&&S.links.find(l=>l.id===b.link);
  let l=direct,peak=-1,feed=null;
  if(!l&&!T.fiber)for(const x of S.links){
    const rec=R.ef?.[edgeKey(x)];if(!rec)continue;
    const used=T.l2?rec.eg['l2:'+b.id]:rec.dst[b.city];
    if(!(used>0))continue;
    const u=(R.load[x.id]||0)/Math.max(1,capOf(x));
    if(peak>=u)continue;
    l=x;peak=u;
    if(!T.l2){
      const top=Object.entries(rec.eg).filter(([k])=>!k.startsWith('l2:')).sort((a,b)=>b[1]-a[1])[0];
      feed=top&&R.egDesc[top[0]];
    }
  }
  const path={id:l?.id,feed:feed?{city:feed.city,lab:feed.lab}:null};
  paths.set(key,path);return path;
}
function deskRouteCopy(){
  for(const b of S.biz)if(b.mood<60&&!BIZ_T[b.type].event)deskCustomerPath(b);
  return Object.fromEntries(DESK_ROUTES.get(R)||[]);
}
function deskCustomerInfo(b){
  if(b.mood>=60||BIZ_T[b.type].event)return '';
  const T=BIZ_T[b.type],{id,feed}=deskCustomerPath(b),l=id&&S.links.find(x=>x.id===id);
  const city=esc(cityName(b.city)),from=feed&&isCity(feed.city)?esc(feed.lab)+' · '+esc(cityName(feed.city)):null;
  const end=b.city2?esc(cityName(b.city2)):null;
  const path=from?from+' → '+city:end?city+' ⇄ '+end:city;
  const n=b.pm===undefined?0:Math.max(0,Math.round(b.pm-b.mood));
  return `<div class="meta">${T.l2||T.fiber?tr('common.route'):tr('desk.local')} · ${path}${n?' · '+tr('desk.trend')+' '+n:''}</div>`+
    (l?`<div class="btns">${btn(esc(deskWaveRoute(l))+' · '+pct((R.load[l.id]||0)/Math.max(1,capOf(l))),'dashLink',{id:l.id},'ghost sm')}</div>`:'');
}
const deskDue=b=>clOn(b)&&b.te?b.te:Number.MAX_SAFE_INTEGER;
const deskTrend=b=>(b.pm??b.mood)-b.mood;
