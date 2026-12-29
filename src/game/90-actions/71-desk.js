Object.assign(ACT,{
 waveReview:({id,tier})=>{
   const key=waveKey(id,tier);UI.waveCheck=UI.waveCheck===key?null:key;
   if(!$('dash').hidden)renderDash();else renderPanel();
 },
 dashMetric:({k})=>{
   if(!['delivery','qoe','mood'].includes(k))return;
   UI.deskMetric=UI.deskMetric===k?null:k;renderDash();
   const info=$('dashCard').querySelector('.desk-info');
   if(info&&info.scrollIntoView)info.scrollIntoView({block:'nearest'});
 },
 nocCause:({key})=>{UI.deskCause=UI.deskCause===key?null:key;renderLeft();},
 nocLinks:()=>{
   if(!S||pzOn())return;
   UI.infraCity='';UI.infraF='';UI.infraHot={...UI.infraHot,links:'noc'};listReset('links');
   if(UI.deskQuery)UI.deskQuery.links='';
   $('dash').hidden=false;ACT.dashTab({k:'links'});
 },
 dashPick:({k,v})=>{
   if(k==='due'){UI.kf={};UI.custSort='due';UI.custDir=1;if(UI.deskQuery)UI.deskQuery.cust='';listReset('cust');ACT.dashTab({k:'cust'});return;}
   if(k==='tab'){const menu=$('dashCard').querySelector('.dhead .desk-drop');if(menu)menu.value='';if(v)ACT.dashTab({k:v});return;}
   if(k==='city')return ACT.infraCity({v});
   if(k==='load'){
     if(!['','warm','hot','down','noc'].includes(v))return;
     UI.infraHot={...UI.infraHot,links:v};listReset('links');renderDash();return;
   }
   const field=String(v).slice(0,-1),dir=String(v).endsWith('+')?1:-1;
   if(k==='links'||k==='routers'){
     if(!(k==='links'?deskLinkSorts():RTR_SORT()).some(([s])=>s===field))return;
     UI.infraSort={...UI.infraSort,[k]:{k:field,d:dir}};
   }else if(k==='conn'&&['k','city','name','mo','use'].includes(field)){UI.connSort=field;UI.connDir=dir;}
   else if(k==='cust'&&['name','city','mo','bw','mood','risk','trend','due'].includes(field)){if(field==='risk')UI.kf={...UI.kf,f:'sad'};UI.custSort=field;UI.custDir=dir;}
   else return;
   listReset(k);renderDash();
 },
});
Object.assign(ACT,{
 deskBack:()=>deskRestore(),
 deskSearch:({k,v})=>{
   if(!['links','conn','cust','routers'].includes(k)||typeof v!=='string')return;
   const field=document.activeElement,typing=field?.dataset.deskQuery===k,pos=typing&&field.selectionStart;
   UI.deskQuery={...UI.deskQuery,[k]:v.slice(0,64)};listReset(k);renderDash();
   if(typing){const el=$('dashCard').querySelector('.desk-search');el?.focus({preventScroll:true});el?.setSelectionRange(pos,pos);}
 },
});
Object.assign(ACT,{
 deskPlan:({v})=>{const n=Number(v);if(!Number.isFinite(n))return;UI.deskPlan=clamp(Math.round(n),0,1e15);renderDash();},
});
Object.assign(ACT,{
 nocLog:()=>{UI.logKind=null;UI.logAll=true;ACT.leftTab({t:'noc'});$('noteLog')?.scrollIntoView?.({block:'start'});},
});
