/* ---------- v2.3 Commercial QoL Actions (#425, #426, #427, #398, #399, #119, #377) ---------- */
Object.assign(ACT,{
 transitImpact:({id,all}={})=>{
   if(!S)return;
   if(all)transitImpactModal({all:true});
   else if(id)transitImpactModal({id});
 },
 cancelAllTransit:({ok}={})=>{
   if(!S||!S.transit.length)return;
   if(!ok){transitImpactModal({all:true});return;}
   const v=transitTrial(null);
   if(v&&v.etfTotal>0&&!etfPay(v.etfTotal))return;
   const n=S.transit.length,save=v?v.monthlySave:0;
   S.transit=[];UI.confirm=null;closeModal();sfx('build');after();
   toast(tr('qol.cancel_all_done',{n,save:fmt$(save)}),'good');
 },
 t1PeerAll:()=>{
   if(!S)return;
   const plan=t1PeerPlan();
   if(!plan.orders.length){
     toast(plan.blocked.length?tr('qol.t1_none_ready',{why:esc(plan.blocked[0].why)}):tr('qol.t1_all_done'),'');
     return;
   }
   let placed=0,spent=0;
   for(const o of plan.orders){
     if(S.cash<o.cost)break;
     if(!portOk(o.city,o.tier)||!portGate(o.city,PORT_SLOT(o.tier)))continue;
     if(!spend(o.cost,'pni',o.city))break;
     const lead=pniLead(o.net.id);
     S.pni.push({id:uid(),city:o.city,net:o.net.id,tier:o.tier,ready:S.day+lead,...termOf('pni')});
     placed++;spent+=o.cost;
   }
   if(!placed){toast(tr('interface.not_enough_cash_wait_for_revenue'),'bad');sfx('err');return;}
   sfx('build');after();
   const rem=plan.orders.length-placed+plan.blocked.length;
   toast(rem?tr('qol.t1_peer_partial',{n:placed,cost:fmt$(spent),left:rem}):tr('qol.t1_peer_done',{n:placed,cost:fmt$(spent)}),'good');
 },
 buyVxcBundle:({a,b,prov,t})=>{
   if(!S||modeOn('autarky'))return;
   t=+t;
   const q=vxcBundleQuote(a,b,prov,t);
   if(!q.ok){toast(esc(q.why),'bad');sfx('err');return;}
   if(S.cash<q.totalNow){toast(tr('interface.not_enough_cash_wait_for_revenue'),'bad');sfx('err');return;}
   const applyEnd=(c,e)=>{
     if(e.act==='have'||e.act==='remote')return true;
     const pt=nniPort(c,prov);
     if(e.act==='buy'){
       if(!portGate(c,PORT_SLOT(e.tier))||!spend(e.setup))return false;
       S.nni.push({id:uid(),city:c,prov,tier:e.tier,...termOf('nni')});
       return true;
     }
     if(e.act==='up'&&pt){
       const n=pt.n||1;
       if(!portGate(c,(PORT_SLOT(e.tier)-PORT_SLOT(pt.tier))*n)||!spend(e.setup))return false;
       pt.tier=e.tier;return true;
     }
     if(e.act==='lag'&&pt){
       const n=(pt.n||1)+1;
       if(!portGate(c,PORT_SLOT(pt.tier))||!spend(e.setup))return false;
       pt.n=n;return true;
     }
     return false;
   };
   if(!applyEnd(a,q.endA)||!applyEnd(b,q.endB))return;
   if(!spend(q.vMo))return;
   S.links.push({id:uid(),a,b,kind:'vxc',prov,vt:t,km:q.km,sub:q.sub,mo:q.vMo,cut:0,day:S.day,...termOf('vxc')});
   closeModal();sfx('build');
   toast(tr('qol.fab_bundle_done',{vxc:VXC[t].n,fab:esc(FAB[prov].name),a:cityName(a),b:cityName(b)}),'good');
   if(!S.pops[b])selectCity(b);
   after();
 },
 buyNniQuick:({city,prov,tier,from,to})=>{
   tier=+tier;
   if(!S||!NNI[tier]||!isCity(city)||!own(FAB,prov)||!S.pops[city])return;
   ACT.buyNni({city,prov,tier});
   if(from||to)openVxcModal({from,to,prov});
 },
 batchUpWaves:({a,b,tier})=>{
   if(!S||modeOn('autarky'))return;
   tier=+tier;
   if(!LT[tier]||!waveShown(tier))return;
   const cands=pairLinks(a,b).filter(w=>w.kind==='wave'&&!fedWaveDeal(w)&&w.tier<tier&&!subWaveWhy(tier,w.km,w.sub)&&!soldOut(w.a,w.b,tier,w.cable,w.cnProv)&&waveOk(w.a,w.b,tier));
   if(!cands.length)return;
   let n=0,spent=0;
   for(const w of cands){
     const q=waveQuote(w,tier);
     if(S.cash<q.mo)break;
     if(!spend(q.mo,'link',w.a,w.b))break;
     w.mo=q.mo;w.tier=tier;n++;spent+=q.mo;
   }
   if(!n){toast(tr('interface.not_enough_cash_wait_for_revenue'),'bad');sfx('err');return;}
   sfx('build');after();
   toast(tr('qol.corr_up_done',{n,wave:LT[tier].n,cost:fmt$(spent)}),'good');
 },
 batchRmWaves:({a,b,keep,ok})=>{
   if(!S)return;
   const others=pairLinks(a,b).filter(w=>w.kind==='wave'&&!fedWaveDeal(w)&&w.id!==keep&&!(S.fed?.fx&&fxLocked(w))&&!w.ma);
   if(!others.length)return;
   const rmKey='brm:'+edgeKey({a,b})+':'+(keep||'');
   if(!ok&&UI.confirm!==rmKey){UI.confirm=rmKey;renderPanel();return;}
   const etf=others.reduce((s,w)=>s+etfL(w),0);
   if(etf>0&&!etfPay(etf))return;
   const ids=new Set(others.map(w=>w.id)),save=others.reduce((s,w)=>s+w.mo,0);
   S.links=S.links.filter(l=>!ids.has(l.id));
   trHand(others);prunePairMet();
   UI.confirm=null;sfx('build');after();
   toast(tr('qol.corr_rm_done',{n:others.length,save:fmt$(save)}),'good');
 },
 bulkSwapModel:({from,to,incSingle,ok})=>{
   from=+from;to=+to;incSingle=!!incSingle;
   if(!S||!RG[from]||!RG[to]||from===to||!rgOpen(to))return;
   if(!ok){fleetSwapModal(from,to,incSingle);return;}
   const plan=fleetSwapPlan(from,to,incSingle);
   if(!plan||!plan.eligible.length)return;
   let done=0,netTot=0;
   for(const item of plan.eligible){
     const c=item.c,p=S.pops[c];if(!p||(p.rgen||0)!==from||p.rupDay===S.day)continue;
     const rt=p.routers||1,keep=S.rkeep&&!pzOn(),back=keep?0:popResale(p),sh=Math.min(shelfN(to),rt),used=buyUsed(to,0),net=swapNet(c,to,0);
     if(net>0&&S.cash<net)break;
     if(net>0)S.cash-=net;else if(net<0)S.cash-=net;
     if(keep)shelfPut(from,rt,rBorn(p),Math.min(p.ru||0,rt));
     const t=sh?shelfTake(to,sh):{d:0,u:0};
     p.rday=Math.round((t.d*sh+(rt-sh)*(used?S.day-USED_AGE:S.day))/rt);
     p.ru=t.u+(used?rt-sh:0);p.rgen=to;p.rupDay=S.day;
     if(rt===1&&!popIdle(c)){const sl=slowBoot(c),dd=sl?3:1;p.down=Math.max(p.down||0,S.day+dd);addInc({type:'maint',ref:c,until:S.day+dd,msg:tr('routing_and_routers.swapping_the_only_router_in_city_d5b5',{city:cityName(c),model:RG[to].n}),cost:0});}
     done++;netTot+=net;
   }
   closeModal();
   if(!done){toast(tr('interface.not_enough_cash_wait_for_revenue'),'bad');sfx('err');return;}
   sfx('build');after();
   toast(tr('qol.rtr_swap_done',{n:done,model:esc(RG[to].n),cost:netTot<0?'+'+fmt$(-netTot):fmt$(netTot)}),'good');
 },
});
