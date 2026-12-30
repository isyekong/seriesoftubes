Object.assign(ACT,{
 randomName:()=>{const input=$('nmIn');if(input)input.value=UI.nm=randomNetworkName(input.value);},
 start:({solo=false}={})=>{if(UI.asnTxt&&!asnOk(+UI.asnTxt)){toast(tr('title.asn_not_usable'),'bad');if(!$('asnIn'))titleStep('co');const i=$('asnIn');if(i){i.classList.add('bad');i.focus();}return;}const nm=(($('nmIn')&&$('nmIn').value)||UI.nm||randomNetworkName()).slice(0,24),home=homeOk(UI.startCity)?UI.startCity:'fra';
   if(UI.tstep==='lvl'&&$('fsTog')?.getAttribute('aria-checked')==='true'&&fedIsSiteUrl(fsSel())){
     UI.onlineSetup={fromLevel:true,dynamic:$('dynamicMode')?.value,prev:{tstep:'lvl'},game:S,slot:UI.slot};
     return titleStep('server');
   }
   const setup=UI.onlineSetup,dynamic=$('dynamicMode')?.value??setup?.dynamic??'',review=!!setup&&UI.tstep==='server';
   if(setup&&(!review||setup.game!==S||setup.slot!==UI.slot))return;
   if(review&&!solo&&titleRankBlocked())return titleServerAction();
   if(review&&!solo&&!titleServerReady()){
     toast(fsOnline()?tr('title.pick_server_first'):tr('fedui.multiplayer_needs_a_connection'),'bad');return;
   }
   if(review&&!solo&&titleServerLogin()){
     ACT.cloudOpen({afterAuth:{act:'titleServer',setup:UI.onlineSetup}});return;
   }
   if(review&&!solo&&fedIsSiteUrl(fsSel())&&CLOUD.user){
     if(!fuAccount(fsSel())){titleServerAction();return;}
     if(fuSlotsFull(true,fsSel()))return ACT.fuOpen({v:'bindings',back:'setup',ranked:fedIsRankedUrl(fsSel())});
   }
   const fed=review&&solo?false:fsChoice();
   if(review&&!solo&&!fed){toast(tr('title.pick_server_first'),'bad');return;}
   const approval=review&&fed?cloudScope():null;
   if(review){UI.fs=null;UI.fu=null;UI.onlineSetup=null;UI.tstep=null;}
   if(UI.mode==='sandbox'){beginGame(nm,home,{mode:'sandbox',dynamic,rules:{chaos:own(CHAOS,UI.sbChaos)?UI.sbChaos:'none',mods:UI.mods.includes('compact')?['compact']:[]}});return;}
   // Picked on the title (UI.tco): the company is signed at start and the level stored. Without it, the classic start.
   const pr=NORMAL_PRESETS.includes(UI.preset)?UI.preset:'oncall',ch=own(CHARTERS,UI.tco)?UI.tco:undefined,mods=UI.mods.filter(m=>modOk(m,ch)),level=ch?diffOf(pr,mods,ch):undefined;
   if(ch)tMem({c:ch,l:level,h:home,p:pr,m:mods});
   beginGame(nm,home,{mode:'normal',dynamic,preset:pr,rules:{mods,level},charter:ch,fed,approval});},
 // The title's steps and their choices; choices toggle in place, so nothing typed or picked is lost.
 titleStep:({s})=>{if(['home','co','lvl','sb','server'].includes(s))titleStep(s);},
 titleCo:({k})=>{if(!own(CHARTERS,k))return;UI.tco=k;homeRefresh();document.querySelectorAll('.tco').forEach(b=>{const on=b.dataset.co===k;b.classList.toggle('on',on);b.setAttribute('aria-checked',on);});},
 titleLv:({l})=>{if(l==='custom')tCustom();else if(own(DIFF,l))tLvl(l);else return;tPaint();},
 modeSet:({m})=>{if(m!=='sandbox'&&m!=='normal')return;UI.mode=m;homeRefresh();},
 modeToggle:({id})=>{if(S)return;modeToggle(id);},
 presetSet:({p})=>{if(!NORMAL_PRESETS.includes(p))return;UI.preset=p;UI.mode='normal';},
 chaosSet:({c})=>{if(!own(CHAOS,c))return;UI.sbChaos=c;UI.mode='sandbox';document.querySelectorAll('.chs').forEach(b=>b.classList.toggle('on',b.dataset.chaos===c));},
 // Puzzles live in their own module; until it ships, the door says so.
 puzzleDoor:()=>{UI.nm=(($('nmIn')&&$('nmIn').value)||UI.nm||randomNetworkName()).slice(0,24);if(typeof ACT.puzzleMenu==='function')ACT.puzzleMenu();else toast(tr('title.puzzles_are_coming_soon'),'goal');},
 scenarios:()=>{UI.nm=(($('nmIn')&&$('nmIn').value)||UI.nm||(S&&S.name)||randomNetworkName()).slice(0,24);scenarioModal();},
 startScn:({id})=>{const sc=SCN.find(x=>x.id===id);if(!sc)return;beginGame(UI.nm||(S&&S.name)||randomNetworkName(),sc.city,{scn:sc});},
 // The published weekly scenario when it came, else the in-browser one.
 wsShare:()=>{if(!S||!S.scn||!S.scn.wk||!S.scn.done)return;const t=wsShareText(),copied=()=>toast(tr('puzzles.copied_paste_it_anywhere',{t:esc(t)}),'good');
   if(navigator.share&&isPhone()){navigator.share({text:t}).catch(()=>{});return;}try{navigator.clipboard.writeText(t).then(copied,()=>toast(esc(t),''));}catch(e){toast(esc(t),'');}track('wkscn_share');},
 startWeekly:()=>{const nm=UI.nm||(S&&S.name)||randomNetworkName();if(wsBegin(wsDef(),nm))return;const wk=weekly();beginGame(nm,wk.city,{scn:wk,seed:wk.seed});},
 pickStart:({city})=>{if(!homeOk(city))return;UI.startCity=city;const s=$('homeSel'),f=$('homeFilter');if(s){if(f&&f.value&&![...s.options].some(o=>o.value===city)){f.value='';s.innerHTML=homeOptionsHtml('');}s.value=city;}const q=$('homeQuick');if(q)q.querySelectorAll('[data-hq]').forEach(b=>{const on=b.dataset.hq===city;b.classList.toggle('sun',on);b.classList.toggle('ghost',!on);});const w=$('homeWhat');if(w)w.innerHTML=homeWhat();},
 pickHome:({v})=>{if(v)ACT.pickStart({city:v});else ACT.pickStart({city:'fra'});},
 // A new network gets its own slot once the player finishes setup.
 newgame:()=>slotExit(true),
 keepPlaying:()=>{closeModal();},
 exportSave:()=>exportSave(),
 importPick:()=>{let f=$('importIn');if(!f){f=document.createElement('input');f.type='file';f.accept='.json,.txt,application/json,text/plain';f.id='importIn';f.hidden=true;document.body.appendChild(f);f.addEventListener('change',()=>{importFile(f.files[0]);f.value='';});}f.click();},
 importGo:()=>{const source=UI.importing;if(!source)return;UI.importing=null;
   slotBeforeSwitch(id=>{
     // Validate before releasing the current slot or applying the imported camera and speed.
     const was=S;let nx,tier;
     try{nx=migrate(JSON.parse(JSON.stringify(source)));delete nx.sv;S=nx;compute();checkGoals();tier=tierLabel();}
     catch(e){nx=null;}
     S=was;if(S)compute();else R=emptyR();
     if(!nx){if(S)closeModal();else showTitle();renderAll();toast(tr('game_and_settings.import_failed_that_save_is_damaged'),'bad');sfx('err');return;}
     slotStoreImport(nx,tier,fresh=>{
       slotRelease(id);S=nx;slotNew(fresh);UI.confirm=null;$('bankBox').hidden=true;$('dash').hidden=true;UI.started=true;UI.sel=null;setSpeed(S.uiSpeed===undefined?1:S.uiSpeed);
       if(S.cam&&isFinite(S.cam.x))Object.assign(cam,S.cam);else{const h=CITY[S.home];if(h){cam.x=h.x;cam.y=h.y;}}
       closeModal();compute();renderAll();toast(`${tr('game_and_settings.welcome_back_name_imported_and_saved',{name:esc(S.name)})}<br>${tr('entry.destination')} · ${entryMode(S)} · ${dateStr(S.day)}`,'good',[{l:tr('title.network_details'),act:'cloudDetailOpen',args:{id:fresh}}]);guideReturningCheck();sfx('coin');track('game_import');
     },()=>{
       UI.importing=source;
       openModal(`<h2>${tr('common.import_a_save')}</h2><p role="alert">${tr('slots.import_not_stored')}</p>
         <div class="btns">${btn(tr('common.try_again'),'importGo',{},'pink big')}${btn(tr('common.cancel'),UI.started?'closeModal':'helpClose',{},'ghost')}</div>`);
     });
   });},
 menu:()=>{if(!S||!UI.started){showTitle();return;}if(pzOn()){pzMenu();return;}
   openModal(gameMenuHtml(),'game-menu');$('modalCard').scrollTop=0;menuCloudRefresh();},
 settings:()=>{UI.setOpen=true;UI.updMsg='';openModal(settingsHtml());},
 settingsClose:()=>{UI.setOpen=false;UI.updMsg='';if(!S||!UI.started)showTitle();else closeModal();},
 prefSet:({v})=>{const [k,b]=String(v).split(':');if(!own(PREF_DEF,k))return;setPref(k,b==='1');if(k==='borders'&&typeof WL!=='undefined')WL.key=null;UI.drawnAt=0;sfx('click');refreshSettings();},
 compactSet:({v})=>{if(!S||(S.mode!=='normal'&&S.mode!=='sandbox')||S.scn||(v!=='on'&&v!=='off'))return;
   const r=S.rules||(S.rules=makeRules(S.mode==='sandbox'?'sandbox':'oncall'));
   const ms=Array.isArray(r.mods)?r.mods.filter(m=>m!=='compact'):[];
   if(v==='on')ms.push('compact');r.mods=ms;
   if(UI.sel&&UI.sel.type==='city'&&!cityOn(UI.sel.id))UI.sel=null;
   UI.drawnAt=0;sfx('click');renderAll();save(true);refreshSettings();},
 // Notifications: f folds the topics open, p:preset, c:topic:level, z:topic (pause on trouble), m:topic (only log these,
 // from the toast itself: its toasts go, and an Undo puts the topic back as it was).
 ncSet:({v})=>{const [t,c,l]=String(v).split(':');
   if(t==='f')UI.ncOpen=!UI.ncOpen;
   else if(t==='p'&&own(NC_PRE,c)){PREFS.np=c;delete PREFS.nc;prefSave();}
   else if(t==='c'&&NCATS.includes(c))ncSetLevel(c,+l);
   else if(t==='z'&&NCATS.includes(c)){const z=!ncPause(c);PREFS.npz=PREFS.npz&&typeof PREFS.npz==='object'?PREFS.npz:{};PREFS.npz[c]=z;prefSave();}
   else if(t==='m'&&NCATS.includes(c)){const was=ncLevel(c);ncSetLevel(c,0);for(const e of document.querySelectorAll('#toasts .toast'))if(e.dataset.cat===c)toastDrop(e);
     toastShow(tr('toasts.nc_muted',{topic:esc(ncName(c))}),'',[{l:'↶ '+tr('puzzles.undo'),act:'ncSet',args:{v:'c:'+c+':'+was}}],null,6000);}
   else return;
   sfx('click');refreshSettings();},
 vpSet:({v})=>{diagOn(v==='on');refreshSettings();},
 resetAsk:()=>openModal(`<h2 style="font-size:26px">${tr('game_and_settings.start_a_new_network')}</h2><p class="tagline">${tr('slots.new_keeps_current')}</p><div class="btns">${btn(tr('common.start_a_new_network'),'newgame',{},'pink big')}${btn(tr('common.keep_playing'),'closeModal',{},'ghost big')}</div>`),
 whatsNewShow:()=>whatsNew(true,true),
 updateNow:()=>{
   if(UI.updateBusy)return;
   const s=S,id=UI.slot;UI.updateBusy=true;
   const go=()=>{UI.updateBusy=false;if(S!==s||UI.slot!==id)return;
     slotBeforeSwitch(saved=>{if(UI.slot===saved)location.reload();});
   };
   if('serviceWorker' in navigator&&navigator.serviceWorker.getRegistration){Promise.race([navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).catch(()=>{}),new Promise(r=>setTimeout(r,350))]).finally(go);}else go();},
 updateLater:()=>{$('update').hidden=true;UI.updLater=Date.now();UI.updLaterKey=UI.updAvailKey||null;},
 updateCheck:()=>{checkUpdate(true);},
 // The app's update is in the App Store: its page opens there (the app hands links that leave the game to iOS).
 appStoreOpen:()=>{if(UI.asUrl){save(true);window.open(UI.asUrl,'_blank','noopener');}$('update').hidden=true;},
 helpClose:()=>{if(UI.started)closeModal();else showTitle();},
});
