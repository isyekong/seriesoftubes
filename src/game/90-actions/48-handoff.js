// A preference per partner covers both IX sessions and direct ports to that partner.
function handoffChoice(n){
  if(!n||n.fed||!DOWN[n.id]?.length)return '';
  const net=n.id,cold=!!S.coldPeer?.[net];
  return `<div class="btns"><span class="meta">${tr('handoff.routes')}</span>
    ${segB(tr('handoff.hot'),'handoffPolicy',{net,cold:false},!cold)}
    ${segB(tr('handoff.cold'),'handoffPolicy',{net,cold:true},cold)}</div>
    <div class="meta">${cold?tr('handoff.cold_help'):tr('handoff.hot_help')}</div>`;
}
Object.assign(ACT,{
 handoffPolicy:({net,cold})=>{
   if(typeof net!=='string'||typeof cold!=='boolean'||!own(NET,net)||NET[net].fed||!DOWN[net]?.length)return;
   S.coldPeer||={};
   if(cold)S.coldPeer[net]=true;else delete S.coldPeer[net];
   sfx('click');after();
 }
});
