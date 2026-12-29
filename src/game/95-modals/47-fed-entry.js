// All entry points disclose the same public data. A server's own sharing policy is displayed beside it.
function fuVisibility(){
  return `<div class="entry-disclosure"><b>${tr('mpentry.visibility')}</b>
    <p class="meta">${tr('fedui.visible_here')} ${tr('mpentry.recent')} ${tr('mpentry.sync_separate')}</p></div>`;
}
function fuEntryHtml(v){
  if(v==='saves')return fuHead(fuIcon()+' '+tr('title.lobby'),tr('title.network_picker'),{v:'home'})+
    `<p class="meta">${tr('mpentry.per_save')}</p><div id="lobbyNetworks">${titleLobbyRows()}</div>
    <div class="btns">${btn(tr('title.online_new'),'titleOnlineNew',{},'pink big')}</div>`;
  if(v==='blocked'){
    const e=UI.fu.entry;if(!e)return fuHead('',tr('title.solo_only'));
    const mods=GAME_MODS.filter(m=>e.challenges?.includes(m)).map(m=>GAME_MOD_NAME[m]).join(' · ');
    const why=mods?tr('mpentry.locked',{mods}):e.mode==='sandbox'?tr('fedui.sandbox_and_open_gates_networks_play'):
      e.mode==='scenario'?tr('fedui.puzzles_scenarios_and_the_weekly_challenge'):tr('title.solo_note');
    return fuHead(fuIcon()+' '+tr('title.lobby'),tr('title.solo_only'),{v:'saves'})+
      `<div class="entry-ticket"><b>${esc(e.name||tr('common.unnamed_network'))}</b><p>${titleEntrySummary(e)}</p></div>
      <p class="why">${why}</p><p class="entry-hint">${tr('mpentry.copy_hint')}</p>
      <div class="btns">${btn(tr('mpentry.copy'),'titleCopy',{},'pink big')}
      ${fuHasRanked()?btn(tr('mpentry.rank_start'),'titleRanked',{},'ghost'):''}
      ${btn(tr('mpentry.switch'),'fuOpen',{v:'saves'},'ghost')}
      ${btn(tr('mpentry.solo'),'fuBlockedBack',{},'ghost')}</div>`;
  }
  if(v==='pause'){
    const last=S.fed?.servers.length===1,url=UI.fu.url,deals=S.fed?.deals.filter(d=>d.on).length||0;
    return fuHead(tr('title.lobby'),last?tr('mpentry.pause_question'):tr('mpentry.leave_question'),{v:'home'})+
      `${fuSaveBadge()}<p class="meta">${esc(fuSrvOf(url)?.name||url)}</p>
      <p class="entry-hint">${last?tr('mpentry.keep_identity'):tr('mpentry.other_servers')} ${fedIsSiteUrl(url)?tr('mpentry.keep_slot'):''}</p>
      ${last?`<p class="why">${tr('mpentry.suspend',{n:deals})}</p>`:''}
      <div class="btns">${btn(tr('fedui.keep_playing_together'),'fuOpen',{v:'home'},'ghost big')}
      ${btn(last?tr('mpentry.pause'):tr('mpentry.leave'),'fuPauseGo',{},'pink big')}</div>`;
  }
  return fuHead(tr('title.lobby'),tr('mpentry.paused'),{v:'home'})+fuSaveBadge()+fuPausedHtml();
}
function fuPausedHtml(){
  return `<div class="entry-ticket"><b>${tr('mpentry.paused')}</b><p>${tr('mpentry.keep_identity')}</p>
    <div class="btns">${btn(tr('mpentry.resume'),'fuResume',{},'pink')}
    ${btn(tr('mpentry.map'),'fuClose',{},'ghost')}</div></div>`;
}
function fuRecoveryHtml(){
  const st=fedStatus().servers.find(x=>x.state!=='connected'&&!x.cut);
  if(!st)return '';
  return `<div class="entry-ticket" role="status"><b>${tr('mpentry.reconnecting')}</b>
    <p>${tr('mpentry.still_active')}</p><div class="btns">
    ${btn(tr('common.try_again'),'fuRetry',{url:st.url},'ghost sm',st.state==='connecting')}
    ${btn(tr('mpentry.map'),'fuClose',{},'ghost sm')}</div></div>`;
}
