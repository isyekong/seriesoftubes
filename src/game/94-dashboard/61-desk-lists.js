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
// Only circuits and dedicated fibre have a per-customer path. An edge's
// destination total includes other customers' circuits and cannot identify
// which IP flow used that edge or which exit served the city.
const DESK_ROUTES=new WeakMap();
function deskCustomerPath(b){
  const T=BIZ_T[b.type];
  if(!T.l2&&!T.fiber)return {};
  const key=b.link?'link:'+b.link:'l2:'+b.id;
  // R is replaced by compute(). Send only the selected IDs to a second screen.
  if(R.deskRoutes)return R.deskRoutes[key]||{};
  if(!DESK_ROUTES.has(R))DESK_ROUTES.set(R,new Map());
  const paths=DESK_ROUTES.get(R);
  if(paths.has(key))return paths.get(key);
  let l=b.link&&S.links.find(x=>x.id===b.link),peak=-1;
  if(!l&&T.l2)for(const x of S.links){
    if(x.noL2||linkDown(x)||!(R.efg?.[edgeKey(x)]?.get('l2:'+b.id)>0))continue;
    const u=(R.load[x.id]||0)/Math.max(1,capOf(x));
    if(u>peak){l=x;peak=u;}
  }
  const path={id:l?.id};
  paths.set(key,path);return path;
}
function deskRouteCopy(){
  for(const b of S.biz)if(b.mood<60&&!BIZ_T[b.type].event)deskCustomerPath(b);
  return Object.fromEntries(DESK_ROUTES.get(R)||[]);
}
function deskCustomerInfo(b){
  if(b.mood>=60||BIZ_T[b.type].event)return '';
  const T=BIZ_T[b.type],city=esc(cityName(b.city));
  const n=b.pm===undefined?0:Math.max(0,Math.round(b.pm-b.mood)),trend=n?' · '+tr('desk.last_drop',{n}):'';
  if(!T.l2&&!T.fiber){
    // Backhaul RTT describes one part of the city's traffic, never a
    // deduction from this contract. Terminals have their own landing POP.
    const f=!T.orbit&&!T.cloud&&latSlow(b.city)&&R.latFar[b.city];
    const remote=f&&!f.ho&&f.share>0&&isCity(f.to)
      ?`<div class="meta">${tr('desk.local')} · ${city} ⇄ ${esc(cityName(f.to))} · ${f.share<.01?'&lt;1%':pct(Math.min(1,f.share))} · ${tr('traceroute.rtt_label')} ${Math.round(f.ms)} ms</div>`:'';
    const info=T.cloud?tr('desk.local')+' · '+city:tr('duplex.delivered')+' '+pct(bizSf(b));
    return `<div class="meta">${info}${trend}</div>`+remote;
  }
  const {id}=deskCustomerPath(b),l=id&&S.links.find(x=>x.id===id);
  const path=b.city2?city+' ⇄ '+esc(cityName(b.city2)):city;
  return `<div class="meta">${tr('common.route')} · ${path}${trend}</div>`+
    (l?`<div class="btns">${btn(esc(deskWaveRoute(l))+' · '+pct((R.load[l.id]||0)/Math.max(1,capOf(l))),'dashLink',{id:l.id},'ghost sm')}</div>`:'');
}
const deskDue=b=>clOn(b)&&b.te?b.te:Number.MAX_SAFE_INTEGER;
const deskTrend=b=>(b.pm??b.mood)-b.mood;
