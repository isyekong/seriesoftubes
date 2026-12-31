// A tablet upright in the phone layout: the same query as in 60-phone.css.
const HUD_UPRIGHT='(min-width:600px) and (max-width:760px) and (orientation:portrait)';
let HUD_FIT_SIG='',HUD_FIT_RAF=0;
function fitHudSig(){
  const h=$('hud');if(!h)return '';
  return [innerWidth,innerHeight>innerWidth?1:0,$('hName')?.textContent.length||0,$('hAsn')?.textContent.length||0,
    $('hCash')?.textContent.length||0,$('hRate')?.textContent.length||0,$('hTraffic')?.textContent.length||0,
    $('hReachX')?.hidden?0:1,$('hScn')?.hidden?0:1,$('hBank')?.hidden?0:1,$('hCust')?.hidden?0:1,
    $('hNocVal')?.textContent.length||0,$('hHub')?.hidden?0:($('hHubVal')?.textContent.length||1),
    $('hCloud')?.hidden?0:($('hCloudText')?.textContent.length||1),$('sp1')?.hidden?0:1].join('|');
}
function fitHudNow(){const h=$('hud');if(!h)return;HUD_FIT_SIG=fitHudSig();h.classList.remove('fit1','fit2','fit3','fit4','fit5','fit6');
  // Upright tablets keep the HUD on one row that does not wrap: drop chips while it is wider than the screen.
  if(window.matchMedia&&matchMedia(HUD_UPRIGHT).matches){for(const c of ['fit1','fit5','fit6']){if(h.scrollWidth<=h.clientWidth)break;h.classList.add(c);}return;}
  // On the narrowest phones the date and bank amount need room before the reach chip.
  if(innerWidth<=760){if(innerWidth<=480&&h.scrollWidth>h.clientWidth)h.classList.add('fit6');return;}
  const row=()=>{let m=0;for(const c of h.children)if(c.offsetParent)m=Math.max(m,c.offsetHeight);return m;};
  for(const c of ['fit1','fit2','fit3','fit4','fit5']){if(h.offsetHeight<=row()*1.5)break;h.classList.add(c);}}
function fitHud(){if(HUD_FIT_RAF){cancelAnimationFrame(HUD_FIT_RAF);HUD_FIT_RAF=0;}fitHudNow();}
function fitHudSoon(){
  if(window.__TUBES_TEST__)return;
  const sig=fitHudSig();
  if(sig&&sig===HUD_FIT_SIG||HUD_FIT_RAF)return;
  HUD_FIT_RAF=requestAnimationFrame(()=>{HUD_FIT_RAF=0;fitHudNow();});
}
// Share the NOC cutoff. The HUD only needs to know whether a link is hot, never the full sorted list.
function nocCongested(l){
  const load=R.load[l.id];if(!load||linkDown(l))return false;
  const cap=capOf(l);return cap>0&&load/cap>=0.85&&!cktFull(l,0.85);
}
function renderHUD(){
  cloudRenderHud();worldHud();lensBar();updateClockLabels();
  // No clock (puzzles): there is no time to speed up, so the speed buttons go.
  // A locked clock has no buttons: whoever locked it shows what it runs at (HOOKS.hud).
  {const ck=!S||rule('clock'),lk=UI.clockLocked;for(const v of [0,0.5,1,2,4,8]){const b=$('sp'+v);if(b){b.classList.toggle('on',!lk&&UI.speed===v);b.hidden=lk||!ck;}}HOOKS.hud?.();}
  // Scrub Shift: a fight stands still with the game's clock, and the War Room says so at once (nothing else redraws it then).
  {const fz=S&&UI.started&&S.wr&&wrActive()?String(wrFrozen())+UI.clockLocked:'';if(fz!==UI._wrFz){UI._wrFz=fz;if(fz)wrRender();}}
  $('muteBtn').style.opacity=UI.muted?.4:1;
  if(!S)return;
  if(pzOn()){const hh=$('hHub');if(hh)hh.hidden=true;$('hName').textContent=pzName(pzDef(S.pz.id)||S.pz);$('hAsn').textContent=tr('puzzles.puzzle');$('hAsn').title=tr('puzzles.puzzle');renderTabbar();return;}
  {const rt=ruleTag(),ha=$('hAsn');ha.title=tr('terms.as')+(rt?' '+tr('rules.rules_are_locked_for_this_network',{rules:rt}):'');}
  $('hName').textContent=S.name;$('hAsn').textContent='AS'+S.asn+(S.mode==='sandbox'||ruleTag()&&!S.scn?' · '+ruleTag():S.scn?' · '+(scnName())+(S.scn.done||S.scn.failed?'':` · ${tr('ui.n_d_left',{n:Math.max(0,S.scn.days-S.day)})}`):'');
  $('hCash').title=exactMoney(S.cash);$('hCash').textContent=fmt$(S.cash);$('hCash').style.color=S.cash<0?'var(--bad)':'';
  if(typeof creditHudUpdate==='function')creditHudUpdate();
  const net=R.revMo-R.costMo;$('hRate').innerHTML=`<span class="${net>=0?'up':'down'}">${net>=0?'▲':'▼'} ${tr('common.price_mo',{price:fmt$(Math.abs(net))})}</span>`;
  {
    const b=$('hTraffic'),v=fmtG(R.served);
    b.textContent=v;
    b.title=`${tr('common.traffic_served')} ${v} · ${tr('common.demand')} ${fmtG(R.demand)}`;
    b.setAttribute('aria-label',b.title);
  }
  $('hTrafBar').style.width=(R.demand?R.served/R.demand*100:0)+'%';
  $('hTrafBar').style.background=R.demand&&R.served/R.demand<0.9?'var(--bad)':'var(--ok)';
  {const r=reachSolo(),h=$('hReach'),x=fedLostOn(),w=$('hReachX');h.textContent=reachPct(r);h.style.color=r<0.99?'var(--bad)':'var(--eye)';
    // Players you cannot reach are left out of the big number: the small one counts them (89-fedplay-unreached.js).
    w.hidden=!x;w.textContent=x?'👥 '+reachPct(R.reach):'';w.style.color=x&&fedLost()>=FEDL_WARN?'var(--bad)':'';h.parentNode.title=x?tr('hud_and_panels.reach_with_players',{p:reachPct(R.reach),q:pct(fedLost())}):tr('duplex.routes');}
  const rank=$('hTier').parentElement;
  rank.disabled=!t1Global();
  const historic=S.won&&!rank.disabled;
  rank.title=rank.disabled?'':(historic?tr('cert.record')+' · ':'')+tr('cert.title')+' · '+tr('cert.held',S.tx.t1);
  const tracking=!rank.disabled&&(S.tx.t1.r||S.tx.t1.invited||S.tx.t1.n1);
  rank.querySelector('.lbl').textContent=(historic?'🏆 ':'')+(tracking?'T1 · '+S.tx.t1.r+'/'+T1_HOLD:tr('common.rank'));
  $('hTier').textContent=tierText()+' · '+tr('hud_and_panels.lv_n',{n:S.lvl||1});
  {const P=scnProg(),hs=$('hScn');hs.hidden=!P;if(P){const sc=S.scn;$('hScnVal').textContent=sc.done?tr('common.done'):sc.failed?tr('common.time_s_up'):`${Math.round(P.f*100)}% · ${tr('ui.n_d_left',{n:Math.max(0,sc.days-S.day)})}`;}}
  $('hDate').textContent=dateStr(S.day);
  {const bo=liveLoanOffers().length,hb=$('hBank');hb.hidden=!bo;hb.textContent=bo;}
  {const st=custStats(),hc=$('hCust');hc.hidden=!st.n;if(st.n){$('hCustVal').innerHTML=`${st.avg>=80?'😀':st.avg>=60?'🙂':st.avg>=30?'😟':'😡'} ${Math.round(st.avg)}%${st.unhappy?` <span class="cnt red">${st.unhappy}</span>`:''}`;hc.classList.toggle('hot',st.furious>0);}}
  // Zero incidents says nothing about overload or reachability.
  const n=S.inc.filter(incBroke).length,hot=!n&&S.links.some(nocCongested),ic=R.icIssues?.length||0;
  $('hNoc').classList.toggle('hot',n>0);$('hNoc').classList.toggle('warn',!n&&(hot||ic>0));
  {const b=$('hNocNew');if(b)b.hidden=true;}
  $('hNocVal').textContent=hot?tr('common.congested_links'):!n&&ic?trn('noc.n_warnings',ic):trn('hud_and_panels.n_incident',n);
  {const hh=$('hHub');if(hh){const hs=hubHudSummary();hh.hidden=!hs.show;if(hs.show){
    $('hHubVal').textContent=hs.val;hh.title=hs.tip;
    hh.classList.toggle('ready',hs.cls==='ready');hh.classList.toggle('warn',hs.cls==='warn');hh.classList.toggle('on',hs.cls==='on');
    const hb=$('hHubBadge');if(hb){hb.hidden=!hs.badge;if(hs.badge)hb.textContent=hs.badge;}}}}
  fitHudSoon();
  renderTabbar();
}
// Folded parts of the Goals and NOC tabs (view state): finished goals, the badge grid, and the rest of each long NOC list.
const LEFT_FOLDS=['done','badges','hot','slow','starve','ports','lvq','ppol'],leftFolded=k=>!!(UI.fold&&UI.fold[k]),NOC_TOP=5;
// NOC lists are sorted worst first: show the worst few, one tap shows them all (and folds them again).
const nocCnt=a=>a.length>NOC_TOP+2?` <span class="meta">${a.length}</span>`:'';
// A cut that would hide only one or two rows is not worth a button: those lists show whole.
const nocCut=(k,rows)=>rows.length>NOC_TOP+2&&!leftFolded(k)?rows.slice(0,NOC_TOP):rows;
function nocList(k,rows,fn,wrap){const all=leftFolded(k),sh=nocCut(k,rows);return (wrap?wrap(sh):sh.map(fn).join(''))+(rows.length>NOC_TOP+2?`<div class="btns" style="margin:2px 0 8px">${btn(all?tr('common.show_fewer'):tr('notifications.show_all_n',{n:rows.length}),'leftFold',{k},'ghost sm',false,'',` aria-expanded="${!!all}"`)}</div>`:'');}
function renderLeft(){checkLayer();
  if(spTurn())renderPanel(); // the cable planner makes room for a phone's list, and a tablet's left panel for the planner
  // Tablets in landscape: both side panels don't fit next to the map, so the left one tucks away
  // while a city or link is open, or after its handle tucked it away, and comes back with the toggle button. A phone on its side (wider than 760 px) is not a
  // tablet here: its sheet closes from the tab bar like any other.
  const tab=isTablet()&&!isPhone(),L=$('left');L.classList.toggle('closed',tab?(!UI.leftOpen&&(!!UI.sel||!!UI.leftTuck)):!UI.leftOpen);const tg=$('leftToggle');if(tg&&innerWidth>760)tg.hidden=!(tab&&L.classList.contains('closed'));
  renderTabbar();
  if(!S||pzOn()){L.hidden=true;return;}L.hidden=false;
  const G=goals(),ndone=G.filter(g=>S.done[g.id]!==undefined).length;
  const tabs=[['goals',`<span class="tl">${tr('common.goals')}</span><span class="cnt">${careerBadge(ndone,G.length)}</span>`],['deals',`<span class="tl">${tr('common.deals')}</span>${dealsCnt()}`],['noc',`<span class="tl">NOC</span>${S.inc.some(incBroke)?`<span class="cnt red dot" aria-hidden="true"></span>`:''}`],['nets',`<span class="tl">${tr('common.networks')}</span>${fpPending()?'<span class="cnt red">'+fpPending()+'</span>':''}`]];
  $('leftTabs').innerHTML=tabs.map(([k,l])=>`<button class="${UI.left===k?'on':''}" role="tab" aria-selected="${UI.left===k}" data-act="leftTab" data-args='{"t":"${k}"}'>${l}</button>`).join('')+(innerWidth<760?`<button data-act="toggleLeft" style="margin-left:auto" aria-label="${tr('common.close')}">×</button>`:'');
  let h='';
  if(UI.left==='goals'){
    // A project the player just left for the map should be one tap away.
    const late=careerLate();
    h+=guideDeskCard()+qlWorkLink()+charterCard()+scnCard()+(late?careerCard():'')+lvlCard()+t1Card()+(late?'':careerCard());
    const cur=G.find(g=>S.done[g.id]===undefined);
    // Finished goals fold into one line once there are more than a few, so what is still to do comes first (and fits a phone).
    const gRow=g=>{const d=S.done[g.id]!==undefined,c=g===cur;return `<div class="goal ${d?'done':''} ${c?'cur':''}"><div class="ck">${d?'✓':''}</div><div><div class="gt">${esc(g.t)}</div>${c||!d?`<div class="gd">${esc(goalD(g))}</div>`:''}${!d&&g.r?`<div class="gr">${tr('hud_and_panels.reward_cash',{cash:fmt$(g.r)})}</div>`:''}</div></div>`;};
    if(ndone>3){const fo=leftFolded('done');h+=G.filter(g=>S.done[g.id]===undefined).map(gRow).join('')+`<div class="row gfold"><div class="ck">✓</div><div class="grow"><div class="nm">${trn('hud_and_panels.n_goals_done',ndone)}</div></div>${foldB(fo?tr('common.hide'):tr('common.show'),'leftFold',{k:'done'},fo,'ghost sm',trn('hud_and_panels.n_goals_done',ndone))}</div>`+(fo?G.filter(g=>S.done[g.id]!==undefined).map(gRow).join(''):'');}
    else h+=G.map(gRow).join('');
    h+=badgeGrid();
  }else if(UI.left==='deals'){
    h+=dealsTab();
  }else if(UI.left==='noc'){
    const hs=hubHudSummary();
    h+=`<div class="btns noc-deck">${btn(tr('hud_and_panels.open_noc_dashboard'),'dash',{},'pink')}${pieNocBtn()}${bazNocBtn()}${btn(`⚙️ ${tr('routing.routing_and_ddos')}${S.te&&!coreTE()?'<span class="cnt red dot" aria-hidden="true"></span>':''}`,'routingOpen',{},'ghost')}${btn(`🤝 ${tr('pm.title')}`,'pmOpen',{},'ghost')}${btn(`🧰 ${tr('utilities.title')}`,'utilities',{},'ghost')}</div>`;
    h+=`<div class="noc-util">${hs.show?btn(`📊 ${hubLabel()}${hs.badge?` <span class="cnt red">${hs.badge}</span>`:''}`,'hubOpen',{},'ghost sm'):''}${btn(`🧭 ${tr('guide.nav_title')}`,'guideOpen',{},'ghost sm')}</div>`;
    // The introduction is for newcomers: once the network has grown or a few things have broken, it only costs a scroll.
    if(Object.keys(S.pops).length<6&&(S.stats.incidents||0)<3)h+=`<p class="lead">${tr('hud_and_panels.your_network_operations_center_every')}</p>`;
    h+=ddosPanel();
    const hot=S.links.filter(nocCongested).sort((a,b)=>(R.load[b.id]/capOf(b))-(R.load[a.id]/capOf(a)));
    const slow=Object.keys(S.pops).filter(latSlow).sort((a,b)=>R.latF[a]-R.latF[b]);
    const starve=Object.keys(S.pops).map(c=>[c,txStarved(c)]).filter(x=>x[1].length);
    const hotR=hotPorts(),icIss=(R.icIssues||[]);
    const peakA=opsOn()&&!NOC.win?hubPeakAlert():null;
    const issueCount=S.inc.filter(i=>i.type!=='ddos').length+hot.length+slow.length+starve.length+hotR.length+icIss.length+(peakA?1:0);
    const recent=logRecent();
    if(opsOn()&&!NOC.win)h+=hubBackButton('noc');
    if(recent.length&&issueCount>=2)h+=`<div class="noc-jump">${btn(tr('desk.notices',{n:recent.reduce((n,e)=>n+(e.n||1),0)}),'nocLog',{},'ghost sm desk-log')}</div>`;
    if(peakA){
      h+=`<div class="noc-peak"><div class="grow"><div class="nm">🌊 ${esc(omCorridor(peakA.k))} <span class="tag st">${pct(peakA.peak)}</span></div><div class="meta">${tr('ux.noc_peak_meta',{at:opsTideHH(peakA.from%24),h:peakA.hours,cap:fmtG(peakA.cap),n:peakA.count})}</div></div>${btn(tr('common.inspect'),'hubJump',{to:'hub',tab:'tide',id:peakA.l.id,source:'noc'},'sm')}</div>`;
    }
    h+=deskQueue({hot,slow,starve,ports:hotR,issues:icIss});
    // Incidents come first, the ones you can fix with one click at the top (#63): no scrolling past hot ports to replace an optic.
    for(const i of S.inc.filter(i=>i.type!=='ddos').sort((a,b)=>(b.cost?1:0)-(a.cost?1:0)||(b.impact||0)-(a.impact||0))){h+=`<div class="inc" data-event="${esc(i.id)}"><div class="nm">${incTitle(i.type)}</div><div class="meta">${esc(i.msg)}</div><div class="meta">${shipSea(i)?'🚢 '+esc(shipStatus(i)):trn('hud_and_panels.auto_fix_in_n_day',i.until-S.day)}${i.impact?` · ${tr('hud_and_panels.g_lost',{g:fmtG(i.impact)})}`:''}</div>${i.cost?`<div class="btns">${btn(`${esc(i.fix||tr('common.rush_repair'))} ${fmt$(i.cost)}`,'fixInc',{id:i.id},'red sm',S.cash<i.cost)}</div>`:''}</div>`;}
    if(S.grace&&S.grace.until>S.day&&R.graceNets)h+=`<div class="kv"><span>${tr('common.courtesy_route')}</span><b>${tr('hud_and_panels.n_networks_d_days_left',{n:R.graceNets,d:S.grace.until-S.day})}</b></div><p class="meta" style="margin:0 0 6px">${tr('hud_and_panels.reaches_networks_from_the_last')}</p>`;
    if(hot.length){h+=`<h3 class="noc-h">${btn(tr('common.congested_links')+' · '+hot.length+' ›','nocLinks',{},'ghost sm')}</h3>${S.te&&S.te.on?'':'<p class="meta" style="margin:0 0 4px">'+tr('hud_and_panels.raise_a_full_link_s_metric')+'</p>'}`+nocList('hot',hot,l=>`<div class="row"><div class="grow"><div class="nm">${cityName(l.a)} ⇄ ${cityName(l.b)}</div><div class="meta">${capName(l)} · ${tr('hud_and_panels.p_full',{p:pct((R.load[l.id]||0)/capOf(l))})}</div></div>${btn(tr('common.inspect'),'selLink',{id:l.id},'pink sm')}</div>`);}
    if(slow.length)h+=`<h3 class="noc-h">🐢 ${tr('common.slow_cities')}${nocCnt(slow)}</h3><p class="meta" style="margin:0 0 4px">${[slow.some(c=>!R.latFar[c].ho)&&tr('hud_and_panels.their_users_go_out_through_transit'),slow.some(c=>R.latFar[c].ho)&&tr('hud_and_panels.content_comes_from_a_far_hub')].filter(Boolean).join(' ')}</p>`+nocList('slow',slow,c=>{const f=R.latFar[c];return `<div class="row"><div class="grow"><div class="nm">${cityName(c)} → ${cityName(f.to)}</div><div class="meta">${tr('hud_and_panels.p_of_its_traffic_ms_ms',{p:pct(Math.min(1,f.share)),ms:Math.round(f.ms),sf:pct(R.latF[c])})}</div></div>${deskExitButton(f.ho?c:f.to)}</div>`;});
    if(starve.length)h+=`<h3 class="noc-h">🚪 ${tr('hud_and_panels.users_waiting_for_a_way_out')}${nocCnt(starve)}</h3><p class="meta" style="margin:0 0 4px">${tr('hud_and_panels.their_traffic_goes_out_through_full')}</p>`+nocList('starve',starve,([c,st])=>`<div class="row"><div class="grow"><div class="nm">${cityName(c)}</div><div class="meta">${tr('hud_and_panels.p_served_full_at',{p:pct(sfOf(R,c)),cities:st.map(x=>cityName(x)).join(', ')})}</div></div>${deskExitButton(st[0])}</div>`);
    if(icIss.length)h+=qoeNocIssuesHtml();
    if(hotR.length)h+=`<h3 class="noc-h">${tr('hud_and_panels.ports_caches_and_routers_running_hot')}${nocCnt(hotR)}</h3>`+nocList('ports',hotR,null,nocHot);
    if(!S.inc.length&&!hot.length&&!hotR.length&&!slow.length&&!starve.length&&!icIss.length&&!peakA)h+=`<p class="empty">${tr('hud_and_panels.all_systems_green_enjoy_it_while')}</p>`;
    // Put current problems before the event history and staffing offers, especially on a phone.
    h+=logSection();UI.logSeen=Date.now();
    h+=opsCard()+optxCard()+pstCard()+caiCard()+pieSpatCard()+mkCard()+hwCard();
    h+=`<div class="noc-kpis"><div class="nk"><span>${tr('qoe.title')}</span><b style="color:${R.qoe?qoeCol(R.qoe.score):'var(--eye)'}">${R.qoe?`${R.qoe.score} (${R.qoe.grade})`:'—'}</b></div><div class="nk"><span>${tr('hud_and_panels.incidents_so_far')}</span><b>${S.stats.incidents}</b></div><div class="nk"><span>${tr('hud_and_panels.survived_with_no_impact')}</span><b>${S.stats.survived}</b></div></div>`;
  }else{
    h+=netsTab();
  }
  if(h!==UI._lh){UI._lh=h;morph($('leftBody'),h);}
  if(S.tut!=null||hsGuideOn())coachGlow();
}
// Include the state badge and the active work order in panel templates before
// morphing. Appending either afterwards would leave the cached tree incomplete.
const panelClock=()=>` <span id="clockLabel">${clockLabel()}</span>`;
function renderPanel(){UI.previewLink=null;checkLayer();
  const P=$('panel');
  // a system of yours (85-sys-panel.js) given up or gone with a load, or another game's cable plan: nothing left to show
  if(S&&UI.sel&&(UI.sel.type==='sys'&&!sysGet(UI.sel.id)||UI.sel.type==='plan'&&!spDraft()))UI.sel=null;
  if(UI.hitStack&&(!S||!UI.sel||!UI.hitStack.some(x=>x.type===UI.sel.type&&x.id===UI.sel.id)))UI.hitStack=null;
  spTurn();
  if(!S||!UI.sel){P.hidden=true;return;}
  P.hidden=false;announceSelection();
  // Don't wipe a half-typed custom metric on the daily re-render.
  const fe=document.activeElement;if(fe&&fe.id==='metIn'&&UI.sel.type!=='city'&&fe.dataset.id===UI.sel.id)return;
  const scrollEl=$('panelBody').querySelector('.scroll');const st=scrollEl?scrollEl.scrollTop:0;
  const content=pzOn()?pzPanel(UI.sel):UI.sel.type==='city'?cityPanel(UI.sel.id):UI.sel.type==='sys'?sysSelPanel(UI.sel.id):UI.sel.type==='plan'?sysPlanPanel():UI.sel.type==='lp'?lpPanel(UI.sel.id):linkPanel(UI.sel.id);const html=content&&hubBackButton('map')+deskReturnButton()+content;if(!html){P.hidden=true;return;}if(html===UI._ph&&!P.hidden&&$('panelBody').firstChild)return;UI._ph=html;morph($('panelBody'),html);
  const ns=$('panelBody').querySelector('.scroll');if(ns)ns.scrollTop=st;
  if(S.tut!=null||hsGuideOn())coachGlow();
}
