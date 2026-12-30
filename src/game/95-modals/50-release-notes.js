/* In-app notes stay short: at most NOTE_MAX changes, each cut to its first sentence. When anything was cut, a
   link leads to the full notes of this version on GitHub. The CHANGELOG and the GitHub release keep every word. */
const NOTE_MAX=5,NOTE_CH=140;
const releaseUrl=v=>RELEASE_PREVIEWS.includes(v)?APP_REPO+'/blob/'+RELEASE_REF+'/'+(LANG==='zh'?'CHANGELOG.zh-CN.md':'CHANGELOG.md'):APP_REPO+'/releases/tag/'+releaseTag(v);
const releaseTag=v=>own(RELEASE_TAGS,v)?RELEASE_TAGS[v]:'v'+v;
function slimNote(n){const m=String(n).match(/^(.+?[.!?])(\s|$)/);let t=m?m[1]:String(n);if(t.length>NOTE_CH)t=t.slice(0,NOTE_CH-1).replace(/\s+\S*$/,'')+'…';return t;}
const notesLong=ns=>ns.length>NOTE_MAX||ns.some(n=>slimNote(n)!==n);
// A release with a story tells it in full, then points to every change on GitHub.
const storyHtml=(ps,ver)=>`<div class="story">${ps.map(p=>`<p>${esc(p).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>')}</p>`).join('')}</div><p style="margin:6px 0 0"><a class="b pink sm" href="${esc(releaseUrl(ver))}" target="_blank" rel="noopener">${tr('release_notes.read_the_full_notes_on_github')}</a></p>`;
function notesHtml(ns,ver){if(RELEASE_STORY.length&&ver===APP_VERSION&&ns===RELEASE_NOTES)return storyHtml(RELEASE_STORY,ver);const more=Math.max(0,ns.length-NOTE_MAX);
  return `<ul class="notes">${ns.slice(0,NOTE_MAX).map(n=>`<li>${esc(slimNote(n))}</li>`).join('')}${more?`<li class="meta">${trn('release_notes.and_n_more_change',more)}</li>`:''}</ul>`+
    (notesLong(ns)?`<p style="margin:6px 0 0"><a class="b pink sm" href="${esc(releaseUrl(ver))}" target="_blank" rel="noopener">${tr('release_notes.read_the_full_notes_on_github')}</a></p>`:'');}
function newerVer(a,b){const x=String(a).split('.').map(Number),y=String(b).split('.').map(Number);for(let i=0;i<3;i++){if((x[i]||0)>(y[i]||0))return true;if((x[i]||0)<(y[i]||0))return false;}return false;}
function newerBranch(a,b){if(!a||!b||a===b)return false;const pa=String(a).match(/^([a-zA-Z_-]*)(.*)$/),pb=String(b).match(/^([a-zA-Z_-]*)(.*)$/);if(!pa||!pb||pa[1]!==pb[1])return false;const x=pa[2].split('.').map(Number),y=pb[2].split('.').map(Number);if(x.some(isNaN)||y.some(isNaN))return false;const n=Math.max(x.length,y.length);for(let i=0;i<n;i++){if((x[i]||0)>(y[i]||0))return true;if((x[i]||0)<(y[i]||0))return false;}return false;}
function pickWebUpdate(j,cur){
  if(!j||typeof j!=='object'||(!j.version&&!j.build))return null;
  const c=cur||{version:APP_VERSION,branch:APP_BRANCH,build:APP_BUILD,buildTs:APP_BUILD_TS};
  const hasV=!!j.version&&!!c.version&&!String(c.version).startsWith('__');
  if(hasV&&newerVer(c.version,j.version))return null;
  const upNew=hasV&&newerVer(j.version,c.version);
  const hasB=!!j.branch&&!!c.branch&&!String(c.branch).startsWith('__');
  if(!upNew&&hasB&&newerBranch(c.branch,j.branch))return null;
  const brNew=!upNew&&hasB&&newerBranch(j.branch,c.branch);
  const bTs=Number(j.buildTs)||0,cTs=Number(c.buildTs)||0;
  const bldNew=!upNew&&!brNew&&!!j.build&&!!c.build&&!String(c.build).startsWith('__')&&j.build!==c.build&&(!(bTs>0&&cTs>0)||bTs>cTs);
  if(!upNew&&!brNew&&!bldNew)return null;
  // Only legacy branch builds may provide an explicitly written branch announcement.
  const note=j.announce===false?'':(j.locales?.[LANG]?.[0]||j.notes?.[0]||'');
  return {kind:upNew?'upstream':brNew?'branch':'build',version:j.version||c.version,branch:j.branch||'',build:j.build||j.version,note:!upNew&&j.branch&&j.announce!==false?(j.branchNote||note):note};
}
// While the game is open, look for a newer release or commit build now and then and offer a reload.
function checkUpdate(force,silent){
  const manual=!!force&&!silent;
  const curId=APP_BUILD&&!APP_BUILD.startsWith('__')?APP_BUILD:APP_VERSION;
  const say=(m,kind)=>{UI.updMsg=m;refreshSettings();toast(esc(m),kind);};
  if(IS_DEV||location.protocol==='file:'||!window.fetch){if(manual)say(tr('release_notes.up_to_date',{b:curId}),'');return;}
  const now=Date.now();if(!force&&now-(UI.updChecked||0)<60000)return;UI.updChecked=now;
  if(LIVE)return appStoreCheck(now);
  fetch('/version.json?t='+now,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
    const u=pickWebUpdate(j);
    if(!u){if(manual)say(tr('release_notes.up_to_date',{b:curId}),'good');return;}
    if(!force&&UI.updLater&&UI.updLaterKey===u.build&&now-UI.updLater<2*3600*1000)return;
    UI.updAvailKey=u.build;if(UI.updMsg){UI.updMsg='';refreshSettings();}
    const upv=(j&&j.upstream)||u.version;
    const head=u.kind==='upstream'?tr('release_notes.series_of_tubes_v_is_out',{v:esc('v'+u.version+(u.build&&u.build!==u.version&&!u.build.startsWith(u.version+'+')?' · '+u.build:''))}):tr('release_notes.branch_update_is_out',{b:esc(u.build),v:esc(upv)});
    const top=u.note||'';
    $('update').innerHTML=`<div class="tx"><b>${head}</b>${top?`<br>${esc(top.length>120?top.slice(0,117)+'…':top)}`:''}<br><span class="meta">${tr('release_notes.your_game_is_saved_automatically')}</span></div>${btn(tr('common.reload_now'),'updateNow',{},'pink sm')}${btn(tr('common.later'),'updateLater',{},'ghost sm')}`;$('update').hidden=false;
  }).catch(()=>{if(manual)say(tr('release_notes.update_check_failed'),'bad');});
}

/* The app updates through the App Store, not by reloading (its /version.json is the copy it carries). It asks Apple's
   public lookup which version the App Store has, at most every 6 hours, and offers the App Store when that is newer,
   with the first line of its "What's New". */
const AS_LOOKUP='https://itunes.apple.com/lookup?bundleId=es.seriesoftub.game',AS_EVERY=6*3600*1000;
// What the lookup says, as {v, note, url} when the App Store has a newer version than this one, else null. Only a
// link to apps.apple.com is kept: the button opens it outside the game.
function appStorePick(j,cur){const r=j&&Array.isArray(j.results)?j.results[0]:null;if(!r||typeof r.version!=='string'||!/^\d+(\.\d+){0,2}$/.test(r.version)||!newerVer(r.version,cur))return null;
  let url='';try{const u=new URL(String(r.trackViewUrl||''));if(u.protocol==='https:'&&/^apps\.apple\.com$/.test(u.hostname))url=u.href;}catch(e){}
  const note=String(r.releaseNotes||'').split('\n').map(l=>l.replace(/^[\s•*\-–]+/,'').trim()).find(l=>l)||'';
  return url?{v:r.version,note,url}:null;}
function appStoreCheck(now){
  if(now-(UI.asChecked||0)<AS_EVERY)return;UI.asChecked=now;
  const cc=(String(navigator.language||'').split('-')[1]||'').toLowerCase();
  fetch(AS_LOOKUP+(/^[a-z]{2}$/.test(cc)?'&country='+cc:''),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
    const a=appStorePick(j,APP_VERSION);if(!a)return;if(UI.updLater&&Date.now()-UI.updLater<AS_EVERY)return;UI.asUrl=a.url;
    $('update').innerHTML=`<div class="tx"><b>${tr('release_notes.series_of_tubes_v_is_out',{v:esc(a.v)})}</b>${a.note?`<br>${esc(slimNote(a.note))}`:''}<br><span class="meta">${tr('release_notes.your_game_is_saved_automatically')}</span></div>${btn(tr('release_notes.update_in_the_app_store'),'appStoreOpen',{},'pink sm')}${btn(tr('common.later'),'updateLater',{},'ghost sm')}`;$('update').hidden=false;
  }).catch(()=>{});
}
// The notes language is local to this window. The version selector only
// offers releases from this edition and never switches the game itself.
const releaseLanguages=data=>Object.keys(data).filter(k=>own(LANGS,k)&&data[k].length);
const releaseEdition=v=>v===APP_VERSION?RELEASE_LOCALES:RELEASE_ARCHIVE[v];
function releaseOptions(data,preferred){
  const list=releaseLanguages(data);
  const lang=list.includes(preferred)?preferred:list.includes('en')?'en':list[0];
  return list.map(k=>`<option lang="${k}" value="${k}"${lang===k?' selected':''}>${esc(LANGS[k])}</option>`).join('');
}
// An engineering-only release can still show the last available player notes on request.
const latestPlayerVersion=()=>RELEASE_NOTES.length||RELEASE_STORY.length||Object.keys(RELEASE_LOCALES).length?APP_VERSION:Object.keys(RELEASE_ARCHIVE)[0];
function releasePicker(){
  const v=latestPlayerVersion(),data=releaseEdition(v)||{},list=releaseLanguages(data);
  if(!list.length)return notesHtml(RELEASE_NOTES,APP_VERSION);
  const lang=list.includes(LANG)?LANG:'en',older=Object.keys(RELEASE_ARCHIVE).filter(k=>k!==v);
  return `<div class="release-langs">${older.length?`<label>${tr('release_notes.version_label')}
    <select class="pick" id="releaseEdition">${[v,...older].map(v=>`<option value="${esc(v)}">v${esc(v)}</option>`).join('')}</select></label>`:''}
    <label>${tr('common.language')}
    <select class="pick" id="releaseLanguage">${releaseOptions(data,lang)}</select></label></div>
    <div id="releaseBody" aria-live="polite">${releaseContent(lang,v)}</div>`;
}
function releaseContent(k,v){
  const notes=releaseEdition(v)[k],full=k==='zh'?'CHANGELOG.zh-CN.md':'CHANGELOG.md';
  const items=a=>a.map(n=>`<li>${esc(n.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g,'$1').replace(/`/g,''))}</li>`).join('');
  // The original 1.0.0 did not have a GitHub tag. Its notes live in both changelogs.
  return `<ul class="notes" lang="${k}">${items(notes.slice(0,NOTE_MAX))}</ul>
    ${notes.length>NOTE_MAX?`<details class="gm-more"><summary>${trn('release_notes.and_n_more_change',notes.length-NOTE_MAX)}</summary>
    <ul class="notes" lang="${k}">${items(notes.slice(NOTE_MAX))}</ul></details>`:''}
    <div class="btns"><a class="b ghost sm" href="${APP_REPO}/blob/${esc(v==='1.0.0'?'cn_test':RELEASE_PREVIEWS.includes(v)?RELEASE_REF:releaseTag(v))}/${full}" target="_blank" rel="noopener">${tr('common.full_changelog')}</a>
    ${v==='1.0.0'||RELEASE_PREVIEWS.includes(v)?'':`<a class="b ghost sm" href="${APP_REPO}/releases/tag/${esc(releaseTag(v))}" target="_blank" rel="noopener">${tr('release_notes.read_the_full_notes_on_github')}</a>`}</div>`;
}
document.addEventListener('change',e=>{
  const el=e.target;
  if(!['releaseEdition','releaseLanguage'].includes(el.id)||!$('releaseBody'))return;
  const v=$('releaseEdition')?.value||latestPlayerVersion(),pick=$('releaseLanguage');
  if(v!==APP_VERSION&&!own(RELEASE_ARCHIVE,v))return;
  const data=releaseEdition(v);
  if(el.id==='releaseEdition')pick.innerHTML=releaseOptions(data,pick.dataset.preferred||LANG);
  else pick.dataset.preferred=pick.value;
  if(!own(data,pick.value))return;
  $('releaseHeading').textContent=tr('title.new_in_series_of_tubes_v',{v});
  $('releaseBody').innerHTML=releaseContent(pick.value,v);
  nameModal();
});
