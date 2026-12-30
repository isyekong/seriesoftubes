/* ---------- Wave 4 Actions: Broadband Wind-Down/Sale (#390), Mega-Hub Campus (#294/#337), War Room Anycast (#643) ---------- */
Object.assign(ACT,{
 bbWindDown:({city})=>{
   const p=S&&S.pops&&S.pops[city];
   if(!p||!p.bb||hyper()||pzOn())return;
   p.bb.windDown=!p.bb.windDown;
   if(p.bb.windDown)p.boost=0;
   sfx('click');after();
   toast(p.bb.windDown?tr('ops4.bb_wind_started',{city:esc(cityName(city))}):tr('ops4.bb_wind_resumed',{city:esc(cityName(city))}),'');
 },
 bbSellRival:({city,ok})=>{
   const p=S&&S.pops&&S.pops[city];
   if(!p||!p.bb||hyper()||pzOn())return;
   if(!ok){bbDivestModal(city);return;}
   const q=bbDivestQuote(city);
   if(!q)return;
   S.cash+=q.price;
   p.bb=null;p.boost=0;
   closeModal();sfx('coin');after();
   toast(tr('ops4.bb_sold_toast',{city:esc(cityName(city)),buyer:esc(q.buyerName),price:fmt$(q.price)}),'good');
 },
 addCampus:({city})=>{
   const p=S&&S.pops&&S.pops[city];
   if(!p||pzOn()||siteN(p)<SITE_MAX)return;
   const n=campusCount(p);
   if(n>=CAMPUS_MAX||lvl()<CAMPUS_LVL)return;
   const cost=CAMPUS_COST[n];
   if(!spend(cost))return;
   p.campus=n+1;
   sfx('build');after();
   toast(tr('ops4.campus_built_toast',{city:esc(cityName(city)),n:p.campus,rt:rMax(city),pni:pniLagTop(p)}),'good');
 },
 wrAnycast:({id,city,all}={})=>{
   const f=wrCur(id);
   if(!f)return;
   const scs=wrScrubsOf(f);
   if(!scs.length){wrConPush([{k:'err',t:tr('wr.con_no_scrub')}]);renderAll();return;}
   if(all!==undefined&&all!==null){
     f.scOn=wrBool(all)?scs.map(s=>s.c):[scs[0].c];
   }else if(city&&scs.some(s=>s.c===city)){
     const cur=new Set(wrActiveScrubs(f).map(s=>s.c));
     if(cur.has(city)){if(cur.size>1)cur.delete(city);}else cur.add(city);
     f.scOn=scs.map(s=>s.c).filter(c=>cur.has(c));
   }
   const active=wrActiveScrubs(f);
   const totG=active.reduce((a,s)=>a+s.g,0);
   wrConPush([{k:'out',t:tr('ops4.anycast_con',{n:active.length,cap:fmtG(totG),cities:active.map(s=>wrCityNm(s.c)).join(', ')})}]);
   sfx('click');after();
 },
});
