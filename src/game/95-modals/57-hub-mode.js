function hubChoice(){
  return `<label class="f" for="dynamicMode">${tr('ops.growth')}</label>
  <select class="inp" id="dynamicMode"><option value="relaxed">${tr('ops.relaxed')}</option><option value="strict">${tr('ops.strict')}</option><option value="">${tr('ops.classic')}</option></select>
  <p class="note">${UI.mode==='sandbox'?tr('ops.sandbox_all'):tr('ops.unlock',{level:4,n:4})}</p>`;
}
function hubModeControls(){
  const h=S.hub,left=h.modeAt-S.day,days=hubGrace();
  return `<section class="hub-card"><h3>${tr('ops.growth')}</h3>
    ${days?hubKv(tr('ops.grace',{days}),fmt$(R.graceCredit||0)):''}
    <p class="hub-meta">${h.strict?tr('ops.strict_detail'):tr('ops.relaxed_detail')}</p>
    <div class="hub-actions">${btn(h.strict?tr('ops.relaxed'):tr('ops.strict'),'hubMode',{strict:!h.strict},'ghost sm',left>0||!!chFrozen())}
      <small>${left>0?tr('ops.switch_after',{days:left}):tr('ops.switch_note')}</small></div></section>`;
}
