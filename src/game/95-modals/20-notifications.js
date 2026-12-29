/* ---------- notifications: the NOC keeps the last ten minutes, readable and openable ---------- */
const LOG_KEEP=60,LOG_MS=10*60*1000,LOG_KINDS=['','good','bad','goal'],LOG_OPEN=['inc','ddos','view','dash','review','city','link','cust','bank','tab','ops','optx','badges'],LOG_TABS=['goals','deals','noc','nets'];
// What a notification is about, from the button it came with: the same place its own button would take you.
function openOf(actions){for(const a of actions||[]){const g=a.args||{};
  if(a.act==='fixInc'&&g.id)return {a:'inc',v:String(g.id)};
  if(a.act==='wrOpen'&&g.id)return {a:'ddos',v:String(g.id)};
  if(a.act==='dashTab'&&DTABS.includes(g.k))return {a:'dash',v:g.k};
  if(a.act==='popGo'&&isCity(g.city))return {a:'city',v:g.city};
  if(LOG_VIEWS.includes(a.act))return {a:'view',v:a.act};
  if(a.act==='fpQueue')return {a:'review',v:g.id||''};if(a.act==='focusCity'&&isCity(g.city))return {a:'city',v:g.city};if(a.act==='selLink'&&g.id)return {a:'link',v:String(g.id)};
  if(a.act==='custGo'&&g.id)return {a:'cust',v:String(g.id)};if(a.act==='bank')return {a:'bank'};if(a.act==='leftTab'&&LOG_TABS.includes(g.t))return {a:'tab',v:g.t};if(a.act==='dealsFold')return {a:'tab',v:'deals'};}return null;}
// Otherwise from the text: a link between two of your cities it names, or the first of your cities it names.
function openFromText(t){const cs=Object.keys(S.pops).map(c=>[c,t.indexOf(cityName(c))]).filter(([,i])=>i>=0).sort((a,b)=>a[1]-b[1]).map(([c])=>c);
  if(cs.length>=2){const l=S.links.find(l=>(l.a===cs[0]&&l.b===cs[1])||(l.a===cs[1]&&l.b===cs[0]));if(l)return {a:'link',v:l.id};}return cs.length?{a:'city',v:cs[0]}:null;}
// An incident points at a link, a trench, a city, or a port in a city.
function incOpen(i){const r=i&&i.ref;if(typeof r!=='string')return null;const l=S.links.find(l=>l.id===r||cutHits(l,r));if(l)return {a:'link',v:l.id};
  if(isCity(r))return {a:'city',v:r};const x=S.transit.find(t=>t.id===r)||S.pni.find(t=>t.id===r);if(x)return {a:'city',v:x.city};if(isIx(r)&&isCity(ixCity(r)))return {a:'city',v:ixCity(r)};return null;}
function logNote(html,kind,actions,open){S.log=S.log||[];const tmp=document.createElement('div');tmp.innerHTML=html.replace(/<br>/g,' ');const t=tmp.textContent.trim();
  const b=tmp.firstElementChild&&tmp.firstElementChild.tagName==='B'&&html.startsWith('<b>')?tmp.firstElementChild.textContent.trim():'';
  const action=openOf(actions),o=action&&(action.a==='inc'||action.a==='ddos')?action:open||action||openFromText(t),now=Date.now(),key=(b||t).replace(/[\d.,]+/g,'#'),last=S.log[0];
  // The same notice again within a minute folds into the last one, with a count: twenty "new sessions" read as one line.
  if(last&&last.at&&now-last.at<60000&&last.k===kind&&(last.h||last.t).replace(/[\d.,]+/g,'#')===key&&JSON.stringify(last.o||null)===JSON.stringify(o)){last.n=(last.n||1)+1;last.t=t;last.h=b;last.at=now;last.d=S.day;return last;}
  const e={id:uid(),d:S.day,t,h:b,k:kind,at:now,o,n:1};S.log.unshift(e);if(S.log.length>LOG_KEEP)S.log.length=LOG_KEEP;return e;}
const logRecent=()=>{const now=Date.now();return (S.log||[]).filter(e=>e.at&&now-e.at<LOG_MS);};
const logUnread=()=>logRecent().filter(e=>e.at>(UI.logSeen||0)).length;
const agoStr=at=>{const m=Math.floor((Date.now()-at)/60000);return m<1?tr('common.just_now'):trn('notifications.n_min_ago',m);};
// The list is the NOC tab: a notice that would open the NOC gets no Open button, since it would do nothing (#226).
// A long log can be cut down to one kind (trouble, good news, milestones, the rest): view state in UI.logKind.
function logSection(){const L0=logRecent(),MAX=5,all=UI.logAll,ks=LOG_KINDS.filter(k=>L0.some(e=>(e.k||'')===k)),f=ks.includes(UI.logKind)?UI.logKind:null,L=f===null?L0:L0.filter(e=>(e.k||'')===f),sh=all?L:L.slice(0,MAX);
  let h=`<h3 id="noteLog" style="font-size:15px;margin:10px 0 4px">${tr('common.notifications')} <span class="meta">${tr('notifications.last_10_minutes')}</span></h3>`;
  if(!L0.length)return h+`<p class="empty">${tr('notifications.nothing_in_the_last_10_minutes')}</p>`;
  const chip=(k,l,n)=>`<button class="bz-chip${k===f?' on':''}" data-act="logKind" data-args='${JSON.stringify({k:k===null?'all':k||'info'})}' aria-pressed="${k===f}">${l} ${n}</button>`;
  if(L0.length>MAX&&ks.length>1)h+=`<div class="dl-f lgf">${chip(null,tr('pni_list.f_all'),L0.length)}${ks.map(k=>chip(k,({bad:tr('notifications.f_bad'),good:tr('notifications.f_good'),goal:tr('notifications.f_goal')})[k]||tr('notifications.f_info'),L0.filter(e=>(e.k||'')===k).length)).join('')}</div>`;
  h+=sh.map(e=>{const body=e.h&&e.t.startsWith(e.h)?e.t.slice(e.h.length).trim():e.t;
    return `<div class="row note ${e.k||'info'}"><span class="ndot" aria-hidden="true"></span><div class="grow">${e.h?`<div class="nm">${esc(e.h)}${e.n>1?` <span class="tag st">×${e.n}</span>`:''}</div>`:''}${body?`<div class="meta nbody">${esc(body)}${!e.h&&e.n>1?` <span class="tag st">×${e.n}</span>`:''}</div>`:''}<div class="meta">${agoStr(e.at)} · ${dateStr(e.d)}</div></div>${deskNoticeButton(e)}</div>`;}).join('');
  if(L.length>MAX)h+=`<div class="btns">${btn(all?tr('common.show_fewer'):tr('notifications.show_all_n',{n:L.length}),'logAll',{},'ghost sm')}</div>`;
  return h;}
const markLayer=()=>{UI.layerAt=performance.now();};
// Which layers are open: when that changes (a sheet, the dashboard, the bank, a selection), taps in flight are void.
function checkLayer(){const q=id=>{const e=$(id);return e?(e.hidden?0:1):0;},sig=[q('modal'),q('dash'),q('bankBox'),UI.leftOpen?1:0,UI.left||'',UI.sel?UI.sel.type+UI.sel.id:'',UI.tab||''].join('|');if(sig!==UI._layer){UI._layer=sig;markLayer();}}
// Only replay known navigation actions. A repair opens the live incident so its current
// cost and status can be reviewed. The log never replays a purchase from a saved game.
const LOG_VIEWS=['opsOpen','optxOpen','pstOpen','salesOpen','routingOpen','taOpen','pieOpen','pieGovOpen','pmOpen','qlOpen','rvOpen','ddosOpen','marketOpen'];
function deskNoticeExpired(o){
  if(!o)return false;
  if(o.a==='link')return !S.links.some(l=>l.id===o.v);
  if(o.a==='cust')return !S.biz.some(b=>b.id===o.v);
  if(o.a==='inc')return !S.inc.some(i=>i.id===o.v);
  if(o.a==='ddos')return !ddosLive().some(a=>(a.attack||a).id===o.v);
  if(o.a==='review')return !!o.v&&!S.fedp?.rq?.some(q=>q.id===o.v);
  if(o.a==='view')return !LOG_VIEWS.includes(o.v)||o.v==='taOpen'&&!txOn();
  return false;
}
function deskNoticeButton(e){
  if(!e.o||e.o.a==='tab'&&e.o.v==='noc')return '';
  if(deskNoticeExpired(e.o))return `<span class="tag st">${tr('desk.expired')}</span>`;
  return btn(e.o.a==='inc'?tr('common.inspect'):tr('common.open'),'logOpen',{id:e.id},'ghost sm');
}
function deskFocusNotice(o){
  if(!['inc','ddos','view','dash'].includes(o.a))return false;
  if(deskNoticeExpired(o)){toast(tr('desk.expired'),'');return true;}
  if(o.a==='inc'){
    ACT.leftTab({t:'noc'});
    const item=[...$('leftBody').querySelectorAll('[data-event]')].find(el=>el.dataset.event===o.v);
    item?.scrollIntoView?.({block:'center'});item?.classList.add('desk-target');
  }else if(o.a==='ddos'){if(wrOn())ACT.wrOpen({id:o.v});else ACT.ddosOpen();}
  else if(o.a==='view'){if(LOG_VIEWS.includes(o.v))ACT[o.v]({});}
  else if(DTABS.includes(o.v)&&!dtabOff(o.v)){$('dash').hidden=false;ACT.dashTab({k:o.v});}
  return true;
}
function deskBriefNotice(category,kind,actions,paused){
  // Respect an explicitly chosen notification level or pause. Keep feedback from taps
  // and the early game. Collapse routine tick updates on a narrow or mature network.
  if(!category||paused||UI.tap||!S||S.tut!=null||PREFS.np==='all'||ncOwn(category)===2)return false;
  if(!isPhone()&&Object.keys(S.pops).length<8)return false;
  if(category==='inc'&&kind==='bad'||kind==='bad'&&actions.length)return false;
  if(actions.some(a=>['fixInc','wrOpen','fpQueue','pieSpatOpen','dealsFold'].includes(a.act)))return false;
  return kind!=='goal'||!actions.length;
}
