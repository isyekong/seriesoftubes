/* ---------- Find a network at a POP (#199) ----------
   The Transit and Peering tabs list every network that sells or peers there: dozens in a big city. One search box and a
   "connected only" switch filter all of them (transit, exchange members, PNIs, caches). View state only, never saved;
   it stays while you hop between POPs, and a Clear button says it is on. */
const netQ=()=>netQuery(UI.netQ);
const netFiltered=()=>!!netQ()||!!UI.netOnly||!!UI.netType||!!UI.netPol;
// on: connected to that network in this list (a transit port, a session, a PNI, a cache box). A number finds an AS.
function netKeep(n,on,city){const q=netQ();return (!q||nlHit(n,q))&&(!UI.netOnly||!!on)&&(!UI.netType||n.type===UI.netType)&&(!UI.netPol||(city?netPolAt(n,city).pol:n.pol)===UI.netPol);}
function netFilterHtml(){const peer=UI.tab==='peer',tp=UI.netType||'',pl=UI.netPol||'';
  const types=peer?[['t1',TYPE_L.t1],['t2',TYPE_L.t2],['cdn',TYPE_L.cdn],['eye',TYPE_L.eye]]:[['t1',TYPE_L.t1],['t2',TYPE_L.t2]];
  const pills=types.map(([k,l])=>btn(l,'netType',{t:k},tp===k?'sm':'ghost sm')).join('')+
    (peer?btn(tr('batch.open_pol'),'netPol',{p:'open'},pl==='open'?'sm':'ghost sm')+btn(tr('batch.sel_pol'),'netPol',{p:'selective'},pl==='selective'?'sm':'ghost sm')+
      btn('🌐 '+tr('batch.peering_mgr'),'pmOpen',{},'ghost sm')+btn('🏛️ '+tr('myix.tab'),'myIxOpen',{},'ghost sm')+(hyper()?'':btn('⚡ '+tr('batch.bulk_pni'),'pniAllOpen',{net:null},'ghost sm'))
      :btn('📋 '+tr('batch.all_conns'),'connOpen',{},'ghost sm'));
  return procCityLaunch(UI.sel?.id,peer)+`<div class="netf"><input type="search" id="netQ" class="t" value="${esc(UI.netQ||'')}" maxlength="40" autocomplete="off" placeholder="${esc(tr('net_filter.find_a_network'))}" aria-label="${esc(tr('net_filter.find_a_network'))}">
  <div class="btns">${btn(tr('net_filter.connected_only'),'netOnly',{},UI.netOnly?'green sm':'ghost sm',false,'',` aria-pressed="${!!UI.netOnly}"`)}${netFiltered()?btn(tr('net_filter.clear'),'netClear',{},'ghost sm'):''}</div></div><div class="bbar">${pills}</div>`;}
const netNone=()=>`<p class="empty">${tr('pni_list.nothing_matches')}</p>`;
// Typing redraws the panel. The morph swaps an input whose value changed, so the new box gets the focus and the caret back.
document.addEventListener('input',e=>{if(e.target.id!=='netQ'||!S)return;const at=e.target.selectionStart;ACT.netFind({q:e.target.value});
  const n=$('netQ');if(n&&n!==e.target){n.focus();try{n.setSelectionRange(at,at);}catch(err){}}});
