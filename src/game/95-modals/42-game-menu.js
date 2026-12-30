// The network menu is also available offline. Leave the map, sound and save actions
// in place when the cloud state changes, even if focus is inside a disclosure.
const MENU_MARK={
  layers:'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
  search:'M15 15l6 6M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z',
  dismiss:'M6 6l12 12M18 6L6 18',
  undo:'M3 11l6-6m-6 6 6 6M3 11h12a5 5 0 0 1 0 10',
  alert:'M12 3l10 18H2zM12 9v5m0 3v.5',
  rename:'M15 5l4 4m-16 12 5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16Z',
  closeModal:'M6 5l12 7-12 7Z',
  toTitle:'M3 6V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18',
  newgame:'M12 4v16M4 12h16',
  hubOpen:'M3 20h18M5 16v-4h3v4zm6 0V4h3v12zm6 0V8h3v8z',
  tideMap:'M2 13c2.4-3.6 4.8-3.6 7.2 0s4.8 3.6 7.2 0 3.6-2.4 5.6-1M12 3v4m3-2.5L12 3 9 4.5',
  guideOpen:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.2 5.8-2.4 6-6 2.4 2.4-6z',
  opsOpen:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h2m4 0h12M8 4h4v4H8zm5 6h4v4h-4zM5 16h4v4H5z',
  procOpen:'M2 4h3l3 12h12l2-9H6M10 20h.1M18 20h.1M11 11h6',
  utilities:'M3 7h18v13H3zM8 7V4h8v3M3 12h18M9 11v3m6-3v3',
  nocWindow:'M3 4h18v13H3zM12 17v4m-4 0h8M6 11h3l2-4 3 7 2-3h2',
  puzzleMenu:'M3 4h6a3 3 0 1 0 6 0h5v6a3 3 0 1 1 0 6v5h-6a3 3 0 1 0-6 0H3v-5a3 3 0 1 1 0-6Z',
  scenarios:'M5 21V4M5 5c5-6 9 4 15-1v11c-6 5-10-5-15 1',
  fuOpen:'M3 20v-2c0-6 12-6 12 0v2M6 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 5a3 3 0 0 1 0 6M18 14q4 0 4 5',
  fuBoards:'M3 20v-9h6v9zm6 0V4h6v16zm6 0v-6h6v6z',
  settings:'M9 5l1-3h4l1 3 3 1 3 5-2 2v3l-3 3-2 3h-4l-1-3-3-1-3-5 2-2V8zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  help:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3h.01',
  share:'M8 10l8-5M8 14l8 5M3 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m0 14a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8q3 4 0 8m3-11q5 7 0 14',
  mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  exportSave:'M4 16v4h16v-4m-8-1V3M7 8l5-5 5 5',
  importPick:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
  xfer:'M3 7h17l-4-4m5 14H4l4 4',
  cloudOpen:'M6 20h12a5 5 0 0 0 1-10 7 7 0 0 0-14 0A5 5 0 0 0 6 20Z',
  device:'M5 3h12l4 4v14H3V3zM8 3v6h8V3M8 21v-7h8v7',
  next:'M9 6l6 6-6 6'
};
const menuIcon=k=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="${MENU_MARK[k]}"/></svg>`;
const menuAction=(a,l,cls='',title='')=>`<button class="mtile${cls?' '+cls:''}" data-act="${a}"${title?` title="${esc(title)}"`:''}>${menuIcon(a)}<span>${l}</span></button>`;
function soundTile(){
  return `<button class="mtile snd" data-act="mute" aria-pressed="${!UI.muted}">${menuIcon(UI.muted?'mute':'sound')}<span>${tr('common.sound')} <b class="mst">${UI.muted?tr('common.off'):tr('common.on')}</b></span></button>`;
}
function menuCloudRefresh(){
  const b=$('menuCloudState'),{state,label,detail}=cloudCurrentSave();
  b.dataset.state=state;b.title=detail;b.setAttribute('aria-label',detail);
  $('menuCloudAccount').textContent=CLOUD.user?.displayName||'';
  $('menuCloudLabel').textContent=state==='guest'?tr('cloud.auth_title'):tr('cloud.menu_title')+' · '+label;
}
function gameMenuHtml(){
  const failed=saveFailing(),backup=menuAction('exportSave',tr('common.export_save'));
  return `<div class="gm-head">
    <svg class="gm-brand" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" stroke="currentColor" stroke-width="3">
      <rect x="2" y="2" width="48" height="48" rx="14" fill="var(--sun)"/>
      <path d="M14 34V23q0-8 8-8h14M14 34h16q8 0 8-8V15" fill="none"/>
      <circle cx="14" cy="34" r="6" fill="var(--me)"/><circle cx="38" cy="15" r="6" fill="var(--t2)"/><circle cx="15" cy="19" r="4" fill="white"/>
    </svg>
    <div class="gm-id"><div><h2>${esc(S.name)}</h2><button data-act="rename" aria-label="${esc(tr('slots.rename_your_network'))}">${menuIcon('rename')}</button></div>
    <div class="gm-meta">AS${S.asn} · ${esc(dateStr(S.day))} · ${tierText()} · ${clockLabel(true)}</div></div>
    <button class="x" data-act="closeModal" aria-label="${esc(tr('common.close'))}">×</button>
  </div>
  ${failed?`<div class="gm-warning" role="alert"><p>${saveFailMsg()}</p>${backup}${UI.saveFail.full&&slotOthers().length?btn(tr('slots.free_up_space'),'slotSpace'):''}</div>`:''}
  <div class="gm-state">
    ${failed?'':`<span>${menuIcon('device')}${tr('menu.autosave')}</span>`}
    <button id="menuCloudState" data-act="cloudCurrentOpen" aria-haspopup="dialog">${menuIcon('cloudOpen')}<span id="menuCloudAccount"></span><span id="menuCloudLabel"></span>${menuIcon('next')}</button>
  </div>
  <div class="gm-actions">
    ${btn(menuIcon('closeModal')+tr('common.back_to_the_map'),'closeModal',{},'pink')}
    ${btn(menuIcon('toTitle')+tr('menu.switch'),'toTitle',{slots:1})}
    ${btn(menuIcon('newgame')+`<span>${tr('title.build_a_network')}<small>${tr('menu.keep')}</small></span>`,'newgame',{},'',false,tr('slots.new_keeps_current'))}
  </div>
  <div class="menu-tiles">
    <section><h3>${tr('menu.tools')}</h3>${hubEligible(S)?menuAction('hubOpen',hubLabel()):''}${menuAction('guideOpen',tr('guide.nav_title'))}${menuAction('procOpen',tr('proc.title'))}${menuAction('opsOpen',tr('ops.standing_orders'))}${menuAction('utilities',tr('utilities.title'))}
      ${LIVE?'':menuAction('nocWindow',tr('menu.noc_in_its_own_window'),'hide-sm',tr('noc.open_in_its_own_window'))}${menuAction('share',tr('common.share'))}
    </section>
    <section><h3>${tr('menu.play')}</h3>${fuMenuTile().map(([,l,a])=>menuAction(a,l)).join('')}${menuAction('scenarios',tr('common.scenarios'))}${menuAction('puzzleMenu',tr('puzzles.puzzles'))}</section>
  </div>
  <div class="gm-prefs">${menuAction('settings',tr('common.settings'))}${soundTile()}${menuAction('help',tr('common.how_to_play'))}</div>
  <details class="gm-more"><summary>${tr('menu.files')}</summary><div class="gm-files">${menuAction('cloudOpen',tr('cloud.account_btn'))}${failed?'':backup}${menuAction('importPick',tr('common.import_a_save'))}${menuAction('xfer',tr('transfer.send_to_another_device'))}</div></details>
  <details class="gm-more"><summary>${tr('menu.about')}<span>v${esc(APP_VERSION)}</span></summary>
    <div class="menu-plugs">${latestPlayerVersion()?`<button class="mplug" data-act="whatsNewShow">${tr('common.what_s_new_in_v',{v:esc(latestPlayerVersion())})}</button>`:''}
      <a class="mplug" href="${ISSUES}" target="_blank" rel="noopener">${tr('modal_and_names.found_a_bug_or_have_an')}</a>
      <a class="mplug" href="${APP_REPO}" target="_blank" rel="noopener">${tr('title.source_on_github')}</a>
      <a class="mplug" href="${UPSTREAM_REPO}" target="_blank" rel="noopener" title="fjaeckel/seriesoftubes">${tr('title.upstream_repo')}</a>
    </div>
  </details>`;
}
