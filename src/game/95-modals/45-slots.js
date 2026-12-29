/* "Your networks" on the title screen: drawn from the index alone, so it stays instant however big the saves are. */
function slotAgo(t){const m=Math.max(0,Math.round((Date.now()-t)/60000));
  return m<1?tr('slots.just_now'):m<60?trn('notifications.n_min_ago',m):m<1440?trn('slots.n_h_ago',Math.round(m/60)):trn('slots.n_day_ago',Math.round(m/1440));}
const slotIcon=e=>e.broken?'🩹':e.mode==='scenario'?'🏆':e.mode==='sandbox'?'🏖️':(PRESETS[e.preset]||PRESETS.oncall).i;
// The network to continue: the most recent one that is not open in another window (or damaged).
function slotTop(list){return slotByAt(list).find(e=>!e.broken&&!slotBusy(e.id))||null;}
function slotLine(e){if(e.broken)return tr('slots.damaged_export_or_delete');
  const bits=[e.asn?'AS'+e.asn:'',e.name||e.gz?dateStr(e.day):''];if(e.mode==='scenario'&&e.scn)bits.push(esc(e.scn));else if(e.tier)bits.push(e.tier);
  return bits.filter(Boolean).join(' · ');}
// One inventory for the title and account views. Names can change and need not be unique.
function slotInventory(locals=slotIdx()){
  const rows=new Map(locals.map(local=>[local.id,{id:local.id,local,at:local.at}]));
  if(CLOUD.user)for(const remote of CLOUD.slots){
    const id=remote.slotId;if(!slotOkId(id))continue;
    const row=rows.get(id)||{id,at:remote.updatedAt};row.remote=remote;rows.set(id,row);
  }
  return slotByAt([...rows.values()]);
}
function entryMode(s){return s.mode==='sandbox'?tr('common.sandbox'):s.mode==='scenario'?tr('common.scenario'):tr('common.normal');}
function slotRow({id,local,remote},top){
  const e=local||remote,busy=slotBusy(id),nm=esc(e.name||tr('common.unnamed_network'));
  const state=cloudSlotState(id),review=['conflict','cloud_newer'].includes(state),at=local?local.at:remote.updatedAt;
  const main=UI.started||review||e.broken?'cloudDetailOpen':local?'cont':'cloudPullOpen';
  const when=at?slotAgo(at):'';
  const search=[local,remote].filter(Boolean).map(s=>(s.name||'')+' AS'+(s.asn||'')).join(' ').toLowerCase();
  const mode=e.broken?tr('slots.damaged_export_or_delete'):[entryMode(e),e.scn||e.tier,dateStr(e.day||0)].filter(Boolean).join(' · ');
  return `<div class="slot entry-row${!local?' cloud-only':''}${top?' top':''}${busy?' busy':''}${e.broken?' broken':''}" data-slot="${id}" data-search="${esc(search)}">
    <button class="slot-go" data-act="${main}" data-args='{"id":"${id}"}'>
      <i aria-hidden="true">${slotIcon(e)}</i><span class="sn"><b>${nm}</b>
        <small>${esc(mode)}</small>
        <span class="cl-tags">${cloudSaveTags(id)}${when?`<time>${when}</time>`:''}</span>
      </span></button>
    <button class="slot-more" data-act="cloudDetailOpen" data-args='{"id":"${id}"}' aria-label="${tr('slots.more_for_name',{name:nm})}">⋯</button>
  </div>`;
}
function slotListHtml(saved=slotInventory()){
  const top=saved.find(r=>r.local&&!r.local.broken&&!slotBusy(r.id));
  return saved.map(row=>slotRow(row,row===top)).join('');
}
function slotSearchHtml(){
  return `<input class="t entry-search" id="entrySearch" type="search" maxlength="48" autocomplete="off" aria-label="${tr('entry.search')}" placeholder="${tr('entry.search')}">
    <p class="note" id="entryEmpty" role="status" hidden>${tr('entry.no_results')}</p>`;
}
function slotFilter(input){
  const q=input.value.trim().toLowerCase().replace(/^as\s+(?=\d)/,'as');
  let matches=0;
  for(const row of $('modalCard').querySelectorAll('.entry-row')){
    row.hidden=!row.dataset.search.includes(q);if(!row.hidden)matches++;
  }
  $('entryEmpty').hidden=!q||!!matches;
}
document.addEventListener('input',e=>{if(e.target.id==='entrySearch')slotFilter(e.target);});
// Mount the empty container before the asynchronous cloud request starts.
function slotsHtml(){
  SLOT.html=slotListHtml();
  return `<details id="titleSlots"${SLOT.html?'':' hidden'}>
    <summary>${tr('cloud.all_saves')} <span id="titleSlotCount"></span></summary>
    ${slotSearchHtml()}
    <div class="slots" id="slotList">${SLOT.html}</div>
    ${btn(tr('title.network_details'),'cloudListOpen',{},'ghost')}
  </details>`;
}
function slotRefresh(){
  const el=$('slotList');
  if(el&&!UI.started){
    const h=slotListHtml();
    if(h!==SLOT.html){SLOT.html=h;el.innerHTML=h;$('titleSlots').hidden=!h;slotFilter($('entrySearch'));}
    $('titleSlotCount').textContent=el.childElementCount;
    const recent=$('titleResume'),html=titleResumeHtml();
    if(recent&&SLOT.recent!==html){SLOT.recent=html;recent.innerHTML=html;}
  }
  if($('lobbyNetworks'))titleLobbyRefresh();
}
function slotMenuHtml(id){const e=slotIdx().find(x=>x.id===id);if(!e)return '';const nm=esc(e.name||tr('common.unnamed_network'));
  const review=['conflict','cloud_newer'].includes(cloudSlotState(id));
  const cActs=CLOUD.user&&!e.broken&&!review?btn(tr('cloud.menu_title'),'cloudDetailOpen',{id},''):'';
  return `<div style="display:flex;align-items:center"><div class="grow"><div class="eyebrow">${slotIcon(e)} ${slotLine(e)}</div><h2 style="font-size:26px">${nm}</h2></div><button class="x" data-act="slotBack" aria-label="${tr('common.close')}">×</button></div>
  <p class="tagline">${e.at?tr('slots.last_played_ago',{ago:slotAgo(e.at)}):''}${e.size?' · '+tr('slots.size_on_this_device',{size:slotSize(e.size)}):''}</p>
  <div class="menu-list">${e.broken?btn(tr('slots.try_again'),'slotRetry',{id},'pink big'):review?btn(tr('title.network_details'),'cloudDetailOpen',{id},'pink big'):btn(tr('slots.continue_this_network'),'cont',{id},'pink big')}${cActs}${btn(tr('game_and_settings.export_save_download_a_file'),'slotExport',{id},'')}${e.broken?'':btn(tr('transfer.send_to_another_device'),'xfer',{id},'')}${btn(tr('slots.delete_this_network'),'slotDel',{id},'red')}${btn(tr('common.back'),'slotBack',{},'ghost')}</div>`;}
const slotSize=n=>n>=1e6?(n/1e6).toFixed(1)+' MB':Math.max(1,Math.round(n/1e3))+' kB';
function slotBusyModal(id){const e=slotIdx().find(x=>x.id===id),nm=esc(e&&e.name||tr('common.unnamed_network'));
  openModal(`<div class="eyebrow">🪟 ${tr('slots.two_windows_one_network')}</div><h2 style="font-size:26px">${tr('slots.name_is_open_in_another_window',{name:nm})}</h2>
  <p class="tagline">${tr('slots.only_one_window_can_play_a')}</p><div class="btns">${btn(tr('slots.switch_to_that_window'),'slotSwitch',{id},'pink big')}${btn(tr('slots.take_over_here'),'slotTake',{id},'big')}${btn(tr('slots.your_networks'),'slotBack',{},'ghost')}</div>`);}
// Shown in the window that stepped aside: calm, and nothing here writes.
function slotLostModal(id,name,why){const nm=esc(name||tr('common.unnamed_network'));
  openModal(`<div class="eyebrow">🪟 ${tr('slots.two_windows_one_network')}</div><h2 style="font-size:26px">${why==='newer'?tr('slots.name_was_saved_in_another_window',{name:nm}):tr('slots.name_opened_in_another_window',{name:nm})}</h2>
  <p class="tagline">${why==='newer'?tr('slots.this_window_stopped_saving_so_it'):tr('slots.this_window_stepped_aside_so_the')}</p><div class="btns">${btn(why==='newer'?tr('slots.load_the_newest_version'):tr('slots.take_it_back_here'),why==='newer'?'cont':'slotTake',{id},'pink big')}${btn(tr('slots.your_networks'),'slotBack',{},'ghost big')}</div>`);}
const slotOthers=()=>slotIdx().filter(e=>e.id!==UI.slot);
// Out of room: which other networks take space, with export and delete right there.
function slotSpaceHtml(){const l=slotOthers().sort((a,b)=>b.size-a.size);
  return `<div style="display:flex;align-items:center"><div class="grow"><div class="eyebrow">💾 ${tr('slots.storage_on_this_device')}</div><h2 style="font-size:26px">${tr('slots.free_up_space')}</h2></div><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div>
  <p class="tagline">${tr('slots.your_other_networks_share_this_browser')}</p>
  ${l.length?l.map(e=>`<div class="ibx space"><div class="grow"><b>${slotIcon(e)} ${esc(e.name||tr('common.unnamed_network'))}</b><div class="meta">${slotSize(e.size)}${e.at?' · '+slotAgo(e.at):''}</div></div><div class="btns">${btn(tr('common.export_save'),'slotExport',{id:e.id},'ghost sm')}${btn(tr('slots.delete'),'slotDel',{id:e.id,back:'space'},'red sm')}</div></div>`).join(''):`<p class="note">${tr('slots.no_other_networks_here')}</p>`}
  <div class="btns" style="margin-top:10px">${btn(tr('common.back_to_the_map'),'closeModal',{},'pink big')}</div>`;}
