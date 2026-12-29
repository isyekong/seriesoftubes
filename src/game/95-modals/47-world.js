// Real-time presence is read on demand. The single-player simulation never reads WORLD.
FU_NOS.push('worldRoster','worldLeague','worldBack','worldRefresh','worldLogin','worldSeason','worldFilter','worldRealm');
const worldVisible=()=>!$('modal').hidden&&$('modal').classList.contains('world-screen');
// Another tab may sign out or change accounts while a confirmation is open.
function worldResetAccount(){
  WORLD.generation++;
  if(!WORLD.view)return;
  const v=WORLD.view;
  Object.assign(v,{ask:null,owner:null,data:null,busy:false,saving:false,query:'',page:0,filter:'all',err:''});
  if(!worldVisible())return; // Preserve the return path from the login modal.
  $('worldSearch')?.blur();
  worldRender();
  queueMicrotask(()=>{if(v===WORLD.view&&worldVisible())worldLoad();});
}
function worldOpen(tab){
  const old=worldVisible()&&WORLD.view;
  WORLD.view={tab,origin:old?old.origin:fuShown()?'center':UI.started?'map':UI.tstep,
    game:S,slot:UI.slot,ranked:!!S?.fed?.ranked,filter:'all',query:'',page:0,data:null,prev:false,err:'',busy:false};
  return worldLoad();
}
function worldBack(){
  const v=WORLD.view;
  WORLD.view=null;
  if(v?.origin==='center'&&v.game===S)return ACT.fuOpen({v:'home'});
  if(!UI.started)return v?.origin==='lobby'?titleLobby():showTitle();
  closeModal();
}
function worldError(code){
  return code==='connect'?tr('world.need'):code==='taken'?tr('world.taken'):code==='members'?tr('world.members'):
    code==='full'?tr('world.full'):code==='stale'?tr('world.stale'):code==='rate_limited'?tr('cloud.err_rate_limited'):tr('world.error');
}
async function worldLoad(quiet=false,change=null){
  const v=WORLD.view,owner=CLOUD.user;
  if(!v||v.game!==S||v.slot!==UI.slot||v.saving)return;
  const id=++WORLD.generation,ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
  v.busy=true;v.err='';v.saving=!!change;
  if(!quiet)worldRender();
  const opt={signal:ctl.signal,cache:'no-store'};
  if(change)Object.assign(opt,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)});
  const path=v.tab==='world'?'/api/mp/world?'+new URLSearchParams({q:v.query,page:String(v.page),filter:v.filter}):'/api/mp/league?prev='+(v.prev?1:0)+(v.ranked?'&ranked=1':'');
  let r;
  try{r=await cloudApi(path,opt);}finally{clearTimeout(timer);}
  if(id!==WORLD.generation||v!==WORLD.view||v.game!==S||v.slot!==UI.slot||!worldVisible())return;
  v.busy=v.saving=false;
  if(owner!==CLOUD.user){v.data=null;v.ask=null;return worldLoad();}
  if(r.status===401)v.data={guest:true,...WORLD.counts,offline:WORLD.counts?WORLD.counts.total-WORLD.counts.online:undefined};
  else if(!r.ok||!Array.isArray(v.tab==='world'?r.data?.rows:r.data?.leaders))v.err=worldError(r.data?.error);
  else{
    v.data=r.data;
    if(v.tab==='world'){worldSetCounts(r.data);v.page=r.data.page||0;}
    else if(change){
      announce(tr('world.updated'));
      if(change.action==='enter'&&FED.live&&fedMine(FED.live))FED.live.bodyAt=0;
    }
  }
  worldRender();
}
function worldOnline(ranked=WORLD.view?.ranked){
  return S?.fed?.on&&fedStatus().servers.some(s=>s.state==='connected'&&fedIsSiteUrl(s.url)&&fedIsRankedUrl(s.url)===!!ranked);
}
// Connection state can change while a confirmation is on screen. Cancel the question
// on disconnect and require a fresh decision after the connection is restored.
fedOn('status',()=>{
  const v=WORLD.view;
  if(!v||!worldVisible()||v.game!==S||v.slot!==UI.slot||!v.data||v.data.guest||v.saving)return;
  if(v.tab==='league'&&!v.prev){
    if(!worldOnline(v.ranked))v.ask=null;
    else if(!v.ask&&!v.busy)return worldLoad();
  }
  worldRender();
});
function worldName(p){
  if(!p.asn)return '—';
  return FU.hideNames.has(p.key)||S?.fed?.muted?.includes(p.key)?'AS'+p.asn:esc(fedSafeName(p.name));
}
function worldNetwork(p,rank=false){
  if(!p||FdK(p.key)&&!(rank&&p.asn===0&&WORLD.view?.prev)||typeof p.name!=='string'||!Number.isSafeInteger(p.asn))return '';
  // A public save can carry another player's network ID. The directory and the
  // season each identify this account independently of the currently loaded save.
  const mine=rank?p.key===WORLD.view.data.mine:p.mine===true;
  const status=rank&&WORLD.view?.prev?'':p.online?tr('world.online'):rank?tr('world.offline'):tr('world.seen',{time:fuWhen(p.lastSeen)});
  const action=!rank&&!mine&&p.key!==fedMe()&&worldOnline(p.ranked)&&!S.fed.muted.includes(p.key)&&FEDN.ann.has(p.key)?
    btn(tr('world.coop'),'fpNet',{key:p.key},'ghost sm'):'';
  return `<li class="world-row${mine?' mine':''}">${rank?`<span class="world-rank num">#${p.rank}</span>`:''}
    <div class="world-id"><strong>${worldName(p)}</strong> ${mine?`<span class="tag">${tr('world.me')}</span>`:''}
    <div class="meta num">${p.asn?'AS'+p.asn:''}${rank?'':' · '+(p.ranked?tr('mpentry.ranked'):tr('mpentry.casual'))}${status?' · ':''}<span class="${p.online?'world-on':''}">${status?p.online?'●':'○':''} ${esc(status)}</span></div>
    ${rank?`<span class="meta">${tr('world.record',{n:p.days,m:p.partners})}</span>`:''}</div>
    ${rank?`<b class="world-score num">${tr('world.points',{n:p.score})}</b>`:action}</li>`;
}
function worldList(v,d){
  const totals=`<div class="world-totals">${[['all',tr('world.all'),d.total],['online',tr('world.online'),d.online],['offline',tr('world.offline'),d.offline]].map(([k,l,n])=>
    btn(`<strong class="num">${Number.isSafeInteger(n)?n:'—'}</strong><span>${l}</span>`,'worldFilter',{filter:k},v.filter===k?'active':'ghost',!!d.guest,'',`aria-pressed="${v.filter===k}"`)).join('')}</div>`;
  if(d.guest)return totals+worldSignIn();
  const visible=d.rows.filter(p=>!S?.fed?.muted?.includes(p.key));
  return totals+`<p class="meta">${tr('world.scope')}</p>
  <div class="world-search"><input id="worldSearch" class="t" maxlength="48" type="search" enterkeyhint="search" autocomplete="off" placeholder="${tr('world.hint')}" aria-label="${tr('world.hint')}" value="${esc(v.query)}">
  ${btn(tr('world.search'),'worldFilter',{},'sm')}</div>
  <ul class="world-list">${visible.map(p=>worldNetwork(p)).join('')}</ul>
  ${!visible.length&&!v.busy&&!v.err?`<p class="world-empty">${d.total?tr('world.empty'):tr('world.first')}</p>`:''}
  ${d.pages>1?`<div class="world-pager">${btn('‹','worldFilter',{page:d.page-1},'ghost',d.page===0,tr('world.prev'))}
  <span class="num">${d.page+1} / ${d.pages}</span>${btn('›','worldFilter',{page:d.page+1},'ghost',d.page+1>=d.pages,tr('world.next'))}</div>`:''}
  ${!S?.fed?.on?`<div class="btns">${btn(tr('world.join'),'fuEntry',{},'pink')}</div>`:''}`;
}
function worldSignIn(){return `<div class="world-empty">${tr('world.guest')}<div class="btns">${btn(tr('world.login'),'worldLogin',{},'pink')}</div></div>`;}
function worldLeagueHtml(v,d){
  if(d.guest)return worldSignIn();
  const can=worldOnline(v.ranked)&&!S.fed.ai&&fedEligible(),me=d.me,eligible=can&&me?.key===fedMe()&&!v.prev;
  const decision=(label,action,team='',cls='ghost sm')=>btn(label,'worldDecision',{action,team},cls,v.busy);
  const teams=[...d.teams];if(d.team&&!teams.some(t=>t.key===d.team.key))teams.push(d.team);
  const goal=me?.partners>=3?tr('world.achieved'):tr('world.goal',{n:3-(me?.partners||0)});
  const rep=me?me.partners>=3&&me.days>=7?tr('world.trusted'):me.partners>0?tr('world.partner'):tr('world.new'):'';
  const primary=v.prev?'':!can?`<p class="meta">${tr('world.need')}</p>`:d.mine&&d.mine!==fedMe()?`<p class="meta">${tr('world.taken')}</p>`:
    !me?decision(tr('world.enroll'),'enter','','pink'):me.team?decision(tr('world.leave'),'leave'):decision(tr('world.found'),'team',me.key,'pink');
  const utc=day=>new Date(day*86400000).toLocaleDateString(LANG,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  return `<div class="world-tabs realm">${btn(tr('mpentry.casual'),'worldRealm',{ranked:false},v.ranked?'ghost':'active',v.saving)}
    ${btn(tr('mpentry.ranked'),'worldRealm',{ranked:true},v.ranked?'active':'ghost',v.saving)}</div>
    <div class="world-card"><h3>${v.prev?tr('world.prev_season'):tr('world.season')}</h3>
    <p class="meta">${utc(d.season)} – ${utc(d.season+27)} · UTC · ${tr('world.entrants',{n:d.total})}</p>
    <p>${tr('world.rules')}</p>${primary}
    ${me?`<div class="world-progress"><b>#${me.rank} · ${tr('world.points',{n:me.score})} · ${rep}</b><p>${tr('world.record',{n:me.days,m:me.partners})} · ${goal}</p>
      <progress value="${Math.min(3,me.partners)}" max="3" aria-label="${tr('world.goal_title')}"></progress></div>`:''}</div>
    <h3>${tr('world.alliances')}</h3><p class="meta">${tr('world.team_rules')}</p>
    <ul class="world-list">${teams.map(t=>`<li class="world-row${t.key===me?.team?' mine':''}"><div class="world-id"><b>${worldName(t)} · ${t.members.length}/5</b>
      <div class="meta">${t.members.map(worldName).join(' · ')}</div></div><b>${tr('world.points',{n:t.score})}</b>
      ${eligible&&!me.team&&t.members.length<5?decision(tr('world.join_team'),'team',t.key):''}</li>`).join('')}</ul>
    ${!teams.length?`<p class="meta">${tr('world.no_team')}</p>`:''}
    <h3>${tr('world.board')}</h3>
    <ul class="world-list">${d.leaders.map(p=>worldNetwork(p,true)).join('')}</ul>
    ${!d.total?`<p class="meta">${tr('world.no_scores')}</p>`:''}
    <div class="btns">${btn(v.prev?tr('world.season'):tr('world.prev_season'),'worldSeason',{},'ghost',v.busy)}</div>`;
}
function worldRender(){
  const v=WORLD.view,world=v.tab==='world',d=v.data,old=worldVisible(),top=old?$('modalCard').scrollTop:0;
  const focused=old?document.activeElement:null,search=focused?.id==='worldSearch'?{q:focused.value,i:focused.selectionStart}:null;
  let body='';
  const target=v.ask?.action==='team'?d?.teams.find(t=>t.key===v.ask.team):null;
  if(v.ask)body=`<div class="world-card"><h3>${esc(S.name)}${target?' → '+worldName(target)+' · '+target.members.length+'/5':''}</h3><p>${v.ask.action==='enter'?tr('world.confirm'):v.ask.action==='leave'?tr('world.leave_note'):tr('world.team_note')}</p>
    <div class="btns">${btn(tr('common.back'),'worldCancel',{},'ghost')}${btn(tr('world.accept'),'worldAccept',{},'pink')}</div></div>`;
  else{
    if(v.err)body+=`<div class="why" role="alert">${v.err}</div>`;
    if(v.busy)body+=`<p role="status">${tr('fedui.loading')}</p>`;
    if(d)body+=world?worldList(v,d):worldLeagueHtml(v,d);
  }
  openModal(`<div class="world-panel"><div class="world-head"><button class="x" data-act="worldBack" aria-label="${tr('common.back')}">‹</button>
    <div class="world-id"><div class="eyebrow">${tr('world.official')}</div><h2>${world?tr('world.title'):tr('world.league')}</h2></div>
    ${btn(tr('world.refresh'),'worldRefresh',{},'sm ghost',v.busy||!!v.ask)}</div>
    ${!v.ask?`<div class="world-tabs">${btn(tr('world.title'),'worldRoster',{},world?'active':'ghost',v.saving)}
      ${btn(tr('world.league'),'worldLeague',{},!world?'active':'ghost',v.saving)}</div>`:''}${body}</div>`,'world-screen');
  $('modalCard').scrollTop=v.ask?0:top;
  if(search&&$('worldSearch')){const el=$('worldSearch');el.value=search.q;el.focus({preventScroll:true});el.setSelectionRange(search.i,search.i);}
  else if(focused?.dataset?.act)Array.from($('modalCard').querySelectorAll('button')).find(b=>b.dataset.act===focused.dataset.act&&b.dataset.args===focused.dataset.args)?.focus({preventScroll:true});
}
Object.assign(ACT,{
  worldRoster:()=>worldOpen('world'),worldLeague:()=>worldOpen('league'),worldBack,
  worldRealm:({ranked})=>{const v=WORLD.view;if(!v||v.saving)return;v.ranked=!!ranked;v.data=null;return worldLoad();},
  worldRefresh:()=>worldLoad(),worldLogin:()=>ACT.cloudOpen({afterAuth:{act:'world',game:S,slot:UI.slot}}),
  worldSeason:()=>{const v=WORLD.view;v.prev=!v.prev;v.data=null;return worldLoad();},
  worldFilter:({filter,page}={})=>{
    const v=WORLD.view;if(v.saving)return;
    const query=($('worldSearch')?.value||'').trim();
    // A changed search entered while paging starts at its first match. Never
    // display the old rows beneath a different filter, even on a failed request.
    const nextPage=query!==v.query&&!filter?0:page||0,nextFilter=filter||v.filter;
    const moved=query!==v.query||nextFilter!==v.filter||nextPage!==v.page;
    if(moved){
      v.query=query;v.filter=nextFilter;v.page=nextPage;
      v.data={...v.data,rows:[],pages:1};
      $('modalCard').scrollTop=0;
    }
    return worldLoad(!moved);
  },
  worldDecision:({action,team})=>{const v=WORLD.view;if(v.busy||v.prev)return;
    if(!worldOnline())return worldRender();
    v.ask={action,team,season:v.data.season,key:fedMe()};v.owner=CLOUD.user;worldRender();},
  worldCancel:()=>{WORLD.view.ask=null;worldRender();},
  worldAccept:()=>{const v=WORLD.view,change=v.ask;if(!change||v.game!==S||change.key!==fedMe())return;
    v.ask=null;if(v.owner!==CLOUD.user||!worldOnline())return worldLoad();return worldLoad(false,change);}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.id==='worldSearch'){e.preventDefault();ACT.worldFilter();}});
