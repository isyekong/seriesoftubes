/* ---------- Wave 3 Actions: Customer Physical Route Highlight (#60) & Self-Owned IX Remote Peering (#469) ---------- */
Object.assign(ACT,{
 custRoute:({id})=>{
   if(!S||pzOn())return;
   const b=S.biz.find(x=>x.id===id);
   if(!b)return;
   if(UI.custRoute===id){
     UI.custRoute=null;CR_CACHE=null;FRAME.length=0;lensBar();renderPanel();
     if(!$('dash').hidden)renderDash();
     return;
   }
   UI.custRoute=id;CR_CACHE=null;
   if(!$('dash').hidden)$('dash').hidden=true;
   const cr=custRouteInfo(id);
   if(cr&&cr.endpoints.length){
     let sx=0,sy=0;
     for(const c of cr.endpoints){sx+=CITY[c].x;sy+=CITY[c].y;}
     cam.x=sx/cr.endpoints.length;cam.y=sy/cr.endpoints.length;
     cam.z=Math.max(cam.z,cr.endpoints.length>1?0.8:1.5);
   }
   FRAME.length=0;lensBar();renderPanel();sfx('click');
   toast(cr?.estimate?tr('world3.cr_estimate'):tr('world3.cr_toast',{name:esc(bizName(b))}),'');
 },
 custRouteClear:()=>{
   if(!UI.custRoute)return;
   UI.custRoute=null;CR_CACHE=null;FRAME.length=0;lensBar();renderPanel();
   if(!$('dash').hidden)renderDash();
 },
 myIxRemoteOpen:({city})=>{
   if(!S||!S.myIx||!S.myIx[city]||myIxRemoteMax(city)<=0)return;
   myIxRemoteModal(city);
 },
 myIxAddRemote:({city,net})=>{
   if(!S||!S.myIx||!S.myIx[city]||!isNet(net))return;
   const m=S.myIx[city],maxR=myIxRemoteMax(city);
   if(maxR<=0)return;
   const cur=m.remote?Object.keys(m.remote).length:0;
   if(cur>=maxR){toast(tr('world3.rem_full'),'bad');sfx('err');return;}
   const cand=myIxRemoteCands(city).find(q=>q.id===net);
   if(!cand){toast(tr('world3.rem_ineligible'),'bad');sfx('err');return;}
   if(!m.remote)m.remote={};
   m.remote[net]={from:cand.from,g:cand.g,rate:cand.rate,day:S.day};
   if(typeof myIxBust==='function')myIxBust();
   sfx('coin');after();
   if(!$('modal').hidden)myIxRemoteModal(city);
   toast(tr('world3.rem_joined',{net:esc(netName(cand.n)),ix:esc(m.name),from:esc(cityName(cand.from)),fee:fmt$(cand.rate)}),'good');
 },
 myIxRmRemote:({city,net})=>{
   if(!S||!S.myIx||!S.myIx[city]||!S.myIx[city].remote||!S.myIx[city].remote[net])return;
   delete S.myIx[city].remote[net];
   if(!Object.keys(S.myIx[city].remote).length)delete S.myIx[city].remote;
   if(typeof myIxBust==='function')myIxBust();
   sfx('click');after();
 },
 myIxRemoteAuto:({city})=>{
   if(!S||!S.myIx||!S.myIx[city])return;
   S.myIx[city].remoteOn=S.myIx[city].remoteOn===false;
   sfx('click');renderPanel();
   if(!$('dash').hidden)renderDash();
 },
});
