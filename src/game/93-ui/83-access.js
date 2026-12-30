// View navigation never writes UI.speed. A blocking sheet pauses the clock only
// while it is actually visible. The NOC can remain open with the clock running.
function clockLabel(stopped=modalStops()){
  if(!S||pzOn()||!rule('clock'))return '';
  // The second screen has no simulation clock of its own.
  const run=NOC.win?!!NOC.speed&&!NOC.gone:!stopped&&!!UI.speed;
  return `<span class="play-state ${run?'live':''}"><span aria-hidden="true">${run?'▶':'Ⅱ'}</span> ${run?tr('core.running'):tr('core.paused')}</span>`;
}
function updateClockLabels(){
  const card=$('clockLabel'),dash=$('dashClock');
  const sync=el=>{const html=clockLabel();if(el.innerHTML!==html)el.innerHTML=html;};
  if(card&&!$('panel').hidden)sync(card);
  if(dash&&!$('dash').hidden)sync(dash);
}
function announce(text){
  const el=$('operationStatus');if(el&&text&&text!==el.textContent)el.textContent=text;
}
function announceSelection(){
  const s=UI.sel;
  if(!s||!S||!UI.started)return;
  if(s.type==='city'&&isCity(s.id))announce(cityName(s.id));
  else if(s.type==='link'){
    const l=S.links.find(x=>x.id===s.id);
    if(l){
      const d=spanLoads([l],l.a),a=cityName(l.a),b=cityName(l.b);
      announce(`${a} → ${b} · ${fmtG(d[0])}, ${b} → ${a} · ${fmtG(d[1])} / ${fmtG(capOf(l))}`);
    }
  }
}
// Record only navigation choices, never an arbitrary form, payment, or rendered HTML.
let menuTrail=null,cloudTrail=[],mapOrigin=null;
function clearNavigation(){
  menuTrail=mapOrigin=DESK_ORIGIN=LENS_CACHE=null;HUB_TRAIL=[];
  cloudTrail=[];UI.pending=UI.workRoute=UI.previewLink=null;
}
function navigationClick(b){
  const k=b.dataset.act,modal=$('modal');
  if(!S||!UI.started)return;
  if(b.closest('#modal.game-menu')&&['settings','help','cloudCurrentOpen','cloudOpen','whatsNewShow','share','rename','fuOpen','utilities','procOpen'].includes(k)){
    menuTrail={game:S,k,scroll:$('modalCard').scrollTop};
  }
  if(modal.hidden||k==='menu'){menuTrail=null;cloudTrail=[];}
  if(b.closest('.cloud-dialog')&&CLOUD.view){
    const back={cloudListOpen:'list',cloudDetailOpen:'detail',cloudSnaps:'snaps',cloudProfileOpen:'profile',cloudPwOpen:'pw',cloudOpen:'main'}[k];
    if(back&&CLOUD.view!==back){
      const prev=cloudTrail.at(-1);
      if(prev?.view===back)cloudTrail.pop();
      else if(['main','list','detail'].includes(CLOUD.view)){
        if(cloudTrail.length>=5)cloudTrail.shift();
        cloudTrail.push({view:CLOUD.view,id:CLOUD.detailId,top:$('modalCard').scrollTop,user:CLOUD.user?.id});
      }
    }
  }
  if(!b.closest('#panel')&&['focusCity','selLink','dashLink','inspectHot','goConn','dashPop','popGo','findPick','findGo'].includes(k))rememberMap();
}
function rememberMap(){
  if(S&&!UI.sel)mapOrigin={game:S,x:cam.x,y:cam.y,z:cam.z};
}
function returnMap(){
  const o=mapOrigin;mapOrigin=null;
  if(o&&o.game===S){cam.x=o.x;cam.y=o.y;cam.z=o.z;}
}
function viewBack(){
  if(HUB_TRAIL.length&&hubBack())return true;
  if(worldVisible()){if(WORLD.view?.ask)ACT.worldCancel();else worldBack();return true;}
  if(!$('modal').hidden){
    if($('modal').classList.contains('cloud-dialog')){
      const prev=cloudTrail.pop();
      if(prev&&prev.user===CLOUD.user?.id){
        CLOUD.detailId=prev.id;CLOUD.view=prev.view;cloudRenderView();$('modalCard').scrollTop=prev.top;return true;
      }
      if(CLOUD.afterAuth||CLOUD.entryBack){ACT.cloudClose();return true;}
    }
    if(UI.onlineSetup){
      if(UI.fu?.v==='bindings'&&fuShown())ACT.fuClose();
      else if(UI.tstep==='server')titleStep(UI.onlineSetup.fromLevel?'lvl':'co');
      else titleJoinBack();
      return true;
    }
    const a=menuTrail;
    if(a?.game===S&&UI.started&&!S.lost&&!$('modal').classList.contains('game-menu')){
      menuTrail=null;cloudTrail=[];CLOUD.view=null;CLOUD.afterAuth=null;UI.setOpen=false;
      closeModal();ACT.menu();$('modalCard').scrollTop=a.scroll;
      if(byKeys)$('modalCard').querySelector(`[data-act="${a.k}"]`)?.focus({preventScroll:true});
      return true;
    }
    if(CLOUD.view&&$('modal').classList.contains('cloud-dialog')){ACT.cloudClose();return true;}
    return false;
  }
  if(!$('dash').hidden||!$('bankBox').hidden)return false;
  if(UI.sel&&DESK_ORIGIN?.s===S){returnMap();deskRestore();return true;}
  if(!UI.sel&&UI.leftOpen&&isPhone()){UI.leftOpen=false;renderLeft();return true;}
  return false;
}
function exactMoney(v){return '$'+Number(v).toLocaleString(LANG,{maximumFractionDigits:2});}
function exactStat(short,long){
  return `<details class="exact-stat"><summary>${short}</summary><span class="num">${esc(long)}</span></details>`;
}
function exactCapacity(load,cap){
  return exactStat(`${fmtG(load)} / ${fmtG(cap)}`,`${(load*1000).toLocaleString(LANG,{maximumFractionDigits:2})} / ${(cap*1000).toLocaleString(LANG,{maximumFractionDigits:2})} Mbps`);
}
// A modal stays reachable by keyboard after an in-place transition. The underlying
// clock, map shortcuts and browser shortcuts are left alone.
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.key!=='Tab'||e.altKey||e.ctrlKey||e.metaKey)return;
  const top=!$('modal').hidden?$('modalCard'):!$('bankBox').hidden?$('bankCard'):!$('dash').hidden?$('dashCard'):null;
  if(!top||top.getAttribute('aria-modal')==='false')return;
  const nodes=[...top.querySelectorAll('button:enabled,input:enabled,select:enabled,a[href],summary,textarea:enabled,[tabindex="0"]')].filter(b=>b.tabIndex>=0&&b.getClientRects().length);
  if(!nodes.length)return;
  const i=nodes.indexOf(document.activeElement);
  if(i<0||e.shiftKey&&i===0||!e.shiftKey&&i===nodes.length-1){
    e.preventDefault();nodes[e.shiftKey?nodes.length-1:0].focus();
  }
});
