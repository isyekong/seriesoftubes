/* ---------- Wholesale (60-features/42-transit-market.js): the wholesale rule ---------- */
Object.assign(ACT,{
 // i: an index into TX_CUT. Applies to new prospects and renewals; a running term keeps its signed price.
 txCut:({i})=>{if(!txOn()||!Number.isInteger(i)||i<0||i>=TX_CUT.length)return;S.tx.cut=i;after();taRefresh();},
});
/* ---------- Transit Authority, the market's window (94-dashboard/57-transit-authority.js) ---------- */
Object.assign(ACT,{
 taOpen:({t}={})=>{if(!S||!txOn()||pzOn())return;UI.confirm=null;if(TA_TABS.includes(t))UI.taTab=t;UI._taT=null;taModal();},
 taTab:({t})=>{if(!TA_TABS.includes(t))return;UI.taTab=t;sfx('click');taModal();},
 // From a row to its city on the map.
 taGo:({city})=>{if(!isCity(city))return;closeModal();$('dash').hidden=true;ACT.focusCity({city});},
});
/* ---------- Wholesale disputes (60-features/48-peering-disputes.js): your depeer and your exceptions ---------- */
Object.assign(ACT,{
 // Depeer one network: its preview first, then ok.
 txDepeer:({net,ok})=>{const n=NET[net];if(!txDepCan(n))return;if(!ok){openModal(txDepModal(n,txDepPreview(net)));return;}
   closeModal();txDepGo(n);after();taRefresh();},
 // Pay a network for the traffic you send it over its ratio, or stop (stop).
 txSettle:({net,stop})=>{const n=NET[net];if(!txDisputesOn()||!n||!(stop?txSettled(net):txSettleQ(n)))return;if(stop)txSettleEnd(n);else txSettle(n);after();taRefresh();
   if($('t1Cert')&&!$('modal').hidden)openModal(t1Panel(),'t1-modal');},
 // clear: take an exception back (either kind); otherwise let in a network your policy turns away.
 txExcept:({net,clear})=>{const n=NET[net];if(!txOn()||!n)return;if(clear){if(!S.tx.ovr[net])return;txExceptOff(net);}
   else{if(!txLetCan(n))return;txLetGo(n);}
   after();taRefresh();},
 // Let in: an exception from every restrictive setting, from the network's panel or the declined list.
 txLetIn:({net})=>{const n=NET[net];if(!txLetCan(n))return;txLetGo(n);after();taRefresh();},
});
/* ---------- The policy card's settings (60-features/49-paid-peering.js) ---------- */
Object.assign(ACT,{
 // Any setting of S.tx.pp (TX_POL): at once when it ends nothing, else its preview first and then ok.
 txPol:({k,v,ok,ta})=>{if(!txOn()||typeof k!=='string'||!own(TX_POL,k))return;const x=txPolV(k,v);if(x===undefined||x===txPolCur(k))return;txPolGo({k,v:x},ok,ta);},
 // PearingDB: subscribe (on) or cancel.
 txPdb:({on,ta})=>ACT.txPol({k:'pdb',v:on?1:0,ta}),
 // A row of the card, folded or open on a phone.
 ppFold:({k})=>{if(typeof k!=='string'||!own(TX_POL,k))return;UI.fold=UI.fold||{};UI.fold['pp_'+k]=!UI.fold['pp_'+k];renderLeft();taRefresh();},
});
/* ---------- Requests: a network asks to peer or for a PNI (60-features/46-net-asks.js) ---------- */
Object.assign(ACT,{
 // yes: the session (an exception where your policy refuses it) or the PNI, ordered as by hand; no: it sulks for a while.
 txAsk:({id,yes})=>{if(!txOn())return;const a=S.tx.ask.find(x=>x.id===id);if(!a)return;txAskAnswer(a,yes===true||yes===1);after();taRefresh();},
});

// Opening a certification card is read-only. Only the explicit drill runs
// previews. Never reopen the modal if the player left while it was working.
Object.assign(ACT,{
  t1Open:({net,link,city}={})=>{
    if(!t1Global())return;
    if(link&&S.links.some(l=>l.id===link)){closeModal();ACT.selLink({id:link});return;}
    if(city&&isCity(city)){closeModal();ACT.focusCity({city});return;}
    if(net&&NET[net]){closeModal();ACT.netFocus({id:net});return;}
    openModal(t1Panel(),'t1-modal');
  },
  t1Test:async()=>{
    if(!t1Global()||T1_JOB||!S?.links.length)return;
    if(RW.job&&!RW.job.off)rwFinish();
    if(!R?.served)return;
    const owner=S,progress=job=>{
      const status=$('t1Progress');
      if(status&&owner===S)status.textContent=tr('cert.progress',{n:job.done,total:job.total});
    };
    let result;
    try{
      const pending=t1Drill(progress);
      if($('t1Cert')&&!$('modal').hidden)openModal(t1Panel(),'t1-modal');
      result=await pending;
    }finally{
      if(owner===S){
        if(result){saveSoon();renderHUD();renderLeft();}
        if($('t1Cert')&&!$('modal').hidden){
          openModal(t1Panel(),'t1-modal');
          if(!result&&$('t1Progress'))$('t1Progress').textContent=tr('cert.failed');
        }
      }
    }
  }
});
