// Multiplayer gameplay (60-features/89-fedplay-*.js): published terms, requests and deals with other players.
// Requests wait on WebCrypto, so these answer with a promise; what they did shows in the sheet and the NOC log.
const fpSay=r=>{if(r===null||r===undefined)return;if(r&&r.miss){toast(tr('fedplay.still_missing',{what:esc(fedMissText(r.miss))}),'bad');return;}
  toast(tr({stale:N_('partners.stale'),full:N_('fedplay.err_full'),cash:N_('fedplay.err_cash'),dup:N_('fedplay.err_dup'),quiet:N_('fedplay.miss_quiet'),gone:N_('fedplay.err_gone')}[r]||N_('fedplay.err_off')),'bad');};
// The gameplay sheet on screen, by its header's data-fp ("net:<key>", "terms", "cons"), or ''. UI.fpOpen is only the last
// one opened (× does not clear it), so an answer redraws what is shown: that sheet, or the Multimode sheet's list.
const fpShown=()=>{const e=!$('modal').hidden&&$('modalCard').firstElementChild;return e&&e.dataset.fp||'';};
const fpRe=()=>{const s=fpShown();if(s.startsWith('net:'))fedNetModal(s.slice(4));else if(s==='terms')fedTermsModal();else if(s==='cons')fedConsModal();else if(fuShown())fuRender();};
// A withdrawal or a newly expired offer can reach a sheet while the clock is stopped.
fedOn('review',()=>{if(fpShown().startsWith('net:')||fuShown()&&['home','contracts'].includes(UI.fu?.v))fpRe();});
function fpDo(p){
  const game=S,f=game?.fed;
  return Promise.resolve(p).then(r=>{
    if(S===game&&game?.fed===f){fpSay(r);fpRe();}
    return r;
  },e=>{console.error('[tubes] federation gameplay',e);});
}
Object.assign(ACT,{
 fpTerms:()=>{if(!S||!S.fed)return;UI.fpDraft=null;fedTermsModal();},
 // To the players card (the Networks tab), where players you cannot reach can be peered with.
 fpLost:()=>{if(!S||!S.fed)return;if(!$('modal').hidden)closeModal();$('dash').hidden=true;UI.nf='all';UI.netFocus=null;UI.sel=null;renderPanel();if(!isPhone())ACT.leftTab({t:'nets'});else if(!(UI.leftOpen&&UI.left==='nets'))ACT.phoneTab({t:'nets'});const c=document.querySelector('#leftBody .fp-card');if(c&&c.scrollIntoView)c.scrollIntoView({block:'start'});},
 fpEdit:({f,v}={})=>{if(!S||!S.fed)return;fedTermsEdit(f,v);fedTermsModal();},
 fpTermsSave:()=>{if(!S||!S.fed||!UI.fpDraft)return;const r=fedTermsApply(UI.fpDraft);UI.fpDraft=null;closeModal();toast(tr('fedplay.terms_saved'),'good');after();return fpDo(r);},
 fpTermsSet:({terms}={})=>{if(!S||!S.fed)return;let t;try{t=JSON.parse(String(terms));}catch(e){toast(tr('fedplay.err_off'),'bad');return;}after();return fpDo(fedTermsApply(t));},
 fpRpki:({on}={})=>{if(!S||!S.fed)return;fedP().rpki=on!==false;after();return fpDo(fedAnnounceMaybe(true).then(()=>null));},
 // A network picked in the looking glass that is not a place in this game yet becomes one first (FEDN.pin, at most 8).
 // at and deal (port or cofound): open it with that request picked and first (exchanges run by players, an exchange's panel).
 // Opened from the Multimode sheet it has a Back to it, where it was (UI.fpBack); rv (a requester in its list, then Next)
 // goes through what waits for review one network after another, in the list's order as it was tapped.
 fpNet:async({key,at,deal,rv,via,mbps,term}={})=>{if(!S||!S.fed||FdK(key))return;
   const game=S,f=S.fed,page=UI.fu,modal=fpShown();
   const prev=UI.fpBack,top=$('modalCard').scrollTop,roster=worldVisible()&&WORLD.view?.tab==='world'?WORLD.view:null;
   // The selected network can change while comparing quotes. Back still returns to the original search or review queue.
   let b=null;
   if(roster)b={roster,top,owner:CLOUD.user,selected:key,query:$('worldSearch')?.value};
   else if(fuShown()&&['home','contracts'].includes(page?.v))b={v:page.v,top,rv:!!rv,order:rv&&S.fedp?[...new Set(S.fedp.rq.map(q=>q.rec.key))]:[]};
   else if(prev&&modal==='net:'+prev.key&&(rv||!prev.rv))b=prev;
   if(!fedNetOf(key)){
     FEDN.pin.delete(key);FEDN.pin.add(key);if(FEDN.pin.size>8)FEDN.pin.delete(FEDN.pin.values().next().value);
     await fedPlayRefresh();
     if(game!==S||game.fed!==f||!f.on||page!==UI.fu||modal!==fpShown())return;
     if(roster&&(!worldVisible()||roster!==WORLD.view||b.owner!==CLOUD.user))return;
     if(!fedNetOf(key))return fpSay('quiet');
   }
   const d=['cofound','edge','onramp','peering','pni'].includes(deal)?deal:'port';UI.fpSel=at&&own(CITY,at)?{[d+'.at']:at}:{};UI.fpFocus=at&&own(CITY,at)?d:null;
   if(d==='peering'&&via==='pni')UI.fpSel['peering.via']='pni';
   if(d==='pni'){
     if(mbps)UI.fpSel['pni.mbps']=mbps;
     if(term)UI.fpSel['pni.term']=term;
   }
   UI.fpBack=b?{...b,key}:null;
   fedNetModal(key);$('modalCard').scrollTop=0;
   if(!rv&&UI.fpFocus&&['peering','pni'].includes(UI.fpFocus))$('modalCard').querySelector('.fp-focus')?.scrollIntoView?.({block:'center'});},
 fpBack:()=>{
   const b=UI.fpBack;UI.fpBack=null;
   if(!b||!S?.fed)return;
   if(b.roster){
     const v=b.roster;
     if(v!==WORLD.view||v.game!==S||v.slot!==UI.slot||b.owner!==CLOUD.user)return ACT.worldRoster();
     // A background refresh can have completed while the comparison sheet was open.
     worldRender();
     if($('worldSearch')&&b.query!==undefined)$('worldSearch').value=b.query;
     $('modalCard').scrollTop=b.top;
     const btn=[...$('modalCard').querySelectorAll('[data-act="fpNet"]')].find(el=>JSON.parse(el.dataset.args).key===b.selected);
     btn?.focus({preventScroll:true});
     if(v.busy)return worldLoad(true);
     return;
   }
   ACT.fuOpen({v:b.v||'home'});if(fuShown())$('modalCard').scrollTop=b.top;
 },
 fpPick:({f,v}={})=>{
   if(fuShown()&&UI.fu?.v==='invite'){
     if(f==='invite.url'&&S?.fed?.servers.includes(v))UI.fu.inviteUrl=v;
     if(f==='invite.city'&&S?.pops[v])UI.fu.inviteCity=v;
     fuRender();return;
   }
   if(!S||!UI.fpOpen||!/^(peering|transit|pni|port|swap|wave|cons|cofound|edge|onramp)\.(via|at|mbps|term|a|b|pairs|members|share|nodes)$/.test(String(f)))return;
   UI.fpSel=UI.fpSel||{};UI.fpSel[f]=String(v);
   const before=document.activeElement,restore=before?.dataset?.chg==='fpPick'&&before.dataset.args;
   fpRe();
   if(restore)[...$('modalCard').querySelectorAll('[data-chg="fpPick"]')].find(el=>el.dataset.args===restore)?.focus({preventScroll:true});},
 fpReq:({key,deal,via,at,mbps,term,share,nodes,review}={})=>{
   if(!S?.fed||typeof key!=='string')return;
   const o={via,at,mbps:+mbps||0,term:+term||0,share:+share||0,nodes:+nodes||0};
   if(review)return fpRequestReview(key,String(deal),o);
   return fpDo(fedRequest(key,String(deal),o));},
 fpRenew:({id,review}={})=>{const d=S&&S.fed&&S.fed.deals.find(x=>x.id===id);if(!d||d.role==='sell'||d.deal==='cofound')return;const T=d.terms;
   const o={via:T.via,at:Array.isArray(T.at)?T.at[0]:T.at||(T.take&&T.take.a+'|'+T.take.b)||(T.gbps&&T.a+'|'+T.b),mbps:T.mbps||(T.take&&T.take.mbps)||(T.gbps&&T.gbps*1000),nodes:T.nodes,term:T.term},prev=d.st==='run'&&d.end!==null?d:null;
   if(review)return fpRequestReview(d.key,d.deal,o,prev);
   return fpDo(fedRequest(d.key,d.deal,o,prev));},
 fpEnd:({id}={})=>{const d=S?.fed?.deals.find(x=>x.id===id&&x.st!=='over');if(d)return fpDo(fedEndRequested(d,d.st));},
 fpAccept:({id}={})=>fpDo(fedAcceptRq(id)),
 fpDecline:({id}={})=>fpDo(fedDeclineRq(id)),
 // Requests to review: the Multimode sheet, where what waits for an answer comes first (else the dashboard's list).
 fpQueue:({id}={})=>fpReviewOpen(id),
 // The terms of a request, the rest of a list of players: view state only.
 fpFold:({k}={})=>{if(!S||!S.fed||typeof k!=='string'||k.length>40)return;UI.fpo=UI.fpo||{};UI.fpo[k]=!UI.fpo[k];
   if(fuShown())fuRender();if(!$('dash').hidden)renderDash();renderLeft();},
 fpCons:()=>{if(!S||!S.fed)return;UI.fpSel={};fedConsModal();},
 fpConsNew:({a,b,pairs,members}={})=>fpDo(fedConsNew(a,b,+pairs||1,+members||3)),
 fpConsJoin:({id}={})=>fpDo(fedConsJoin(id)),
});
function fpPending(){return S?.fed?.on?S.fedp?.rq?.length||0:0;}
function fpReviewOpen(id){
  if(!S?.fed)return;
  const q=S.fedp?.rq?.find(x=>x.id===id);
  if(q&&fedNetOf(q.rec.key)){
    const open=ACT.fpNet({key:q.rec.key,rv:true});
    const row=[...$('modalCard').querySelectorAll('[data-review]')].find(el=>el.dataset.review===q.id);
    row?.scrollIntoView?.({block:'center'});
    return open;
  }
  if(fuCan()){ACT.fuOpen({v:'home'});return;}
  const d=$('dash');UI.dtab='overview';if(d.hidden)d.hidden=false;renderDash();
}
