// Connectivity and cloud saves are independent. This chip never starts a multiplayer session.
const WORLD={counts:null,pulse:null,generation:0,view:null,sampledAt:0};
function worldRosterButton(){
  const c=WORLD.counts;
  return btn(`<span class="world-title">${tr('world.title')}</span> <span class="world-num" data-empty="${esc(tr('ux.world_roster_sub')+' ›')}">${c?tr('world.short',{online:c.online,total:c.total}):''}</span>`,'worldRoster',{},'ghost world-btn');
}
function worldLeagueButton(){return btn(tr('world.league'),'worldLeague',{},'ghost');}
function worldSetCounts(data){
  // A directory response or a lost connection supersedes any earlier HUD poll.
  const pending=WORLD.pulse;
  WORLD.pulse=null;
  pending?.abort();
  const valid=data&&navigator.onLine!==false&&[data.online,data.total].every(n=>Number.isSafeInteger(n)&&n>=0)&&data.online<=data.total;
  WORLD.counts=valid?{online:data.online,total:data.total}:null;
  WORLD.sampledAt=valid?Date.now():0;
  const label=valid?tr('world.short',WORLD.counts):'';
  const empty=tr('ux.world_roster_sub')+' ›';
  for(const el of document.querySelectorAll('.world-num')){el.textContent=label;el.dataset.empty=empty;}
  worldHud();
}
function worldHud(){
  const b=$('hWorld');if(!b)return;
  if(!S||!UI.started||S.lost||pzOn()){b.hidden=true;return;}
  const f=S.fed,st=f?.on?fedStatus():null;
  const state=!fedEligible()?'locked':!st?fedHasPriv(f)?'paused':'solo':st.state==='off'?'connecting':st.state;
  const official=st?.servers.some(s=>s.state==='connected'&&fedIsSiteUrl(s.url));
  const title=state==='connected'?official?f.ranked?tr('mpentry.ranked'):tr('world.official'):tr('world.connected'):state==='connecting'?tr('world.connecting'):
    state==='offline'?tr('world.reconnect'):state==='paused'?tr('world.paused'):state==='locked'?tr('world.locked'):tr('world.solo');
  const pending=fpPending(),count=WORLD.counts;
  const label=title+(pending?' · '+tr('world.pending',{n:pending}):'')+(count?' · '+tr('world.short',count):'');
  if(!b.hidden&&b.title===label&&b.dataset.state===state)return;
  b.hidden=false;b.dataset.state=state;b.title=label;b.setAttribute('aria-label',label);
  $('hWorldStatus').textContent=title;
  $('hWorldMini').textContent=count?count.online+'/'+count.total:'';
  $('hWorldOnline').textContent=count?tr('world.short',count):tr('fedui.multiplayer');
  $('hWorldPending').hidden=!pending;$('hWorldPending').textContent=pending||'';
}
addEventListener('offline',()=>worldSetCounts(null));
// A public population sample never sends a save or an account identifier.
async function worldPulse(){
  if(document.hidden||!CLOUD.ready||!CLOUD.configured||navigator.onLine===false||WORLD.pulse)return;
  const controller=WORLD.pulse=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{
    const r=await cloudApi('/api/mp/world?summary=1',{credentials:'omit',signal:controller.signal,cache:'no-store'});
    if(WORLD.pulse!==controller)return;
    WORLD.pulse=null;
    worldSetCounts(r.ok?r.data:null);
  }finally{clearTimeout(timer);if(WORLD.pulse===controller)WORLD.pulse=null;}
}
function worldBoot(){
  if(window.__TUBES_TEST__||fedWorker()||typeof fetch!=='function'||!/^https?:$/.test(location.protocol))return;
  let timer;
  const refresh=()=>{
    clearTimeout(timer);
    if(document.hidden)return;
    if(worldVisible()&&WORLD.view?.tab==='world'&&!WORLD.view.busy&&!$('worldSearch')?.matches(':focus'))worldLoad(true);
    else worldPulse();
    timer=setTimeout(refresh,60000);
  };
  document.addEventListener('visibilitychange',refresh);
  addEventListener('online',refresh);
  let pulseAfterStatus,connected=false;
  fedOn('status',st=>{
    worldHud();
    const active=st.servers.some(s=>s.state==='connected'&&fedIsSiteUrl(s.url));
    if(active!==connected){
      connected=active;
      clearTimeout(pulseAfterStatus);
      pulseAfterStatus=setTimeout(worldPulse,active?2000:500);
    }
  });
  fedOn('deal',worldHud);
  cloudBoot().then(refresh);
}
