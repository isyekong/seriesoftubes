const DYN_MODES=['relaxed','strict',''];
const dynChoiceVal=()=>DYN_MODES.includes(UI.dynMode)?UI.dynMode:'relaxed';
function guideSplitLabel(s){
  const parts=String(s||'').split(/\s*[·•]\s*/);
  return parts.length>1?[parts[0],parts.slice(1).join(' · ')]:[s,''];
}
function guideChoiceHtml(){
  const bgp=guideIsBgp();
  const [bT,bS]=guideSplitLabel(tr('guide.tier_beginner'));
  const [gT,gS]=guideSplitLabel(tr('guide.tier_bgp'));
  const card=(v,ico,bg,ttl,sub,desc,on)=>`<button type="button" class="setup-card${on?' on':''}" role="radio" aria-checked="${on}" data-act="guideTier" data-args='${JSON.stringify({v})}'>
    <span class="setup-card-top"><i class="setup-ico" aria-hidden="true" style="background:${bg}">${ico}</i><span class="setup-card-h"><b>${esc(ttl)}</b>${sub?`<em>${esc(sub)}</em>`:''}</span><span class="setup-chk" aria-hidden="true">${on?'✓':''}</span></span>
    <span class="setup-card-d">${esc(desc)}</span></button>`;
  return `<section id="guideChoiceBox" class="setup-sec">
    <div class="setup-hd"><span class="setup-ttl"><i aria-hidden="true">🧭</i><b>${tr('guide.tier_label')}</b></span><span class="setup-pill">${tr('guide.switch_anytime')}</span></div>
    <div class="setup-grid" role="radiogroup" aria-label="${esc(tr('guide.tier_label'))}">
      ${card('beginner','🌱','#C9F5D9',bT,bS,tr('guide.tier_beginner_note'),!bgp)}
      ${card('bgp','⚡','#D6EAFF',gT,gS,tr('guide.tier_bgp_note'),bgp)}
    </div></section>`;
}
function dynChoiceHtml(){
  const cur=dynChoiceVal();
  const row=(v,ico,bg,ttl,tag,tagCls,desc)=>{
    const on=cur===v;
    return `<button type="button" class="setup-row${on?' on':''}" role="radio" aria-checked="${on}" data-dyn-mode="${v}" data-act="dynModeSet" data-args='${JSON.stringify({v})}'>
      <i class="setup-ico" aria-hidden="true" style="background:${bg}">${ico}</i>
      <span class="setup-row-b"><span class="setup-row-h"><b>${esc(ttl)}</b>${tag?`<em class="setup-tag ${tagCls}">${esc(tag)}</em>`:''}</span><span class="setup-row-d">${esc(desc)}</span></span>
      <span class="setup-chk" aria-hidden="true">${on?'✓':''}</span></button>`;
  };
  return `<section id="dynChoiceBox" class="setup-sec">
    <input type="hidden" id="dynamicMode" value="${esc(cur)}">
    <div class="setup-hd"><span class="setup-ttl"><i aria-hidden="true">🌐</i><b>${tr('ops.growth')}</b></span><span class="setup-pill accent">${UI.mode==='sandbox'?tr('ops.sandbox_all'):tr('ops.unlock',{level:4,n:4})}</span></div>
    <p class="setup-sub">${tr('ops.growth_lead')}</p>
    <div class="setup-rows" role="radiogroup" aria-label="${esc(tr('ops.growth'))}">
      ${row('relaxed','🌤️','#B9F3D0',tr('ops.relaxed'),tr('ops.rec_tag'),'rec',tr('ops.relaxed_card'))}
      ${row('strict','⚖️','#FFE1A8',tr('ops.strict'),tr('ops.sla_tag'),'sla',tr('ops.strict_card'))}
      ${row('','🕰️','#DCE7F7',tr('ops.classic'),tr('ops.classic_tag'),'cls',tr('ops.classic_card'))}
    </div></section>`;
}
function hubChoice(){
  return `<div class="setup-extra">${guideChoiceHtml()}${dynChoiceHtml()}</div>`;
}
Object.assign(ACT,{
  dynModeSet:({v}={})=>{
    const cur=DYN_MODES.includes(v)?v:'relaxed';
    UI.dynMode=cur;
    sfx('click');
    const inp=$('dynamicMode');if(inp)inp.value=cur;
    const box=$('dynChoiceBox');
    if(box)box.querySelectorAll('[data-dyn-mode]').forEach(b=>{
      const on=b.dataset.dynMode===cur;
      b.classList.toggle('on',on);
      b.setAttribute('aria-checked',String(on));
      const chk=b.querySelector('.setup-chk');
      if(chk)chk.textContent=on?'✓':'';
    });
  }
});
function hubModeControls(){
  const h=S.hub,left=h.modeAt-S.day,days=hubGrace();
  return `<section class="hub-card"><h3>${tr('ops.growth')}</h3>
    ${days?hubKv(tr('ops.grace',{days}),fmt$(R.graceCredit||0)):''}
    <p class="hub-meta">${h.strict?tr('ops.strict_detail'):tr('ops.relaxed_detail')}</p>
    <div class="hub-actions">${btn(h.strict?tr('ops.relaxed'):tr('ops.strict'),'hubMode',{strict:!h.strict},'ghost sm',left>0||!!chFrozen())}
      <small>${left>0?tr('ops.switch_after',{days:left}):tr('ops.switch_note')}</small></div></section>`;
}

