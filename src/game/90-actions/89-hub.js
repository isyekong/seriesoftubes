// The modal, inspector and map all submit through the same validated action.
function hubSubmit({action,d={},v}={},inline=false){
  if(!hubEligible(S)||S.lost||typeof action!=='string'||!d||typeof d!=='object'||hubFrozen(action))return;
  if(v!==undefined)d={...d,v};
  if(action==='start'){if(opsStart(d.strict===true)){after();hubOpen();}return;}
  if(!opsOn())return;
  if(action==='go')return hubOpen({...d,tab:d.tab||d.v});
  if(['focus','purchase','noc','lobby'].includes(action))return hubTravel(action,d);
  if(action==='atlasMap')return hubAtlasShow(d);
  const fn=action.startsWith('tech')?techAct:action.startsWith('industry')?industryAct:
    action.startsWith('ocean')?oceanAct:/^ma[A-Z]/.test(action)?maAct:
    action.startsWith('major')?omMajorAct:action==='marketCombat'?omWarAct:action==='marketStandby'||action==='marketPin'||action==='marketPick'?omStandbyAct:
    action.startsWith('cnPath')?ocnPathAct:action.startsWith('cnTrade')?ocnTradeAct:
    action.startsWith('cn')?opsChinaAct:action.startsWith('tide')?opsTideAct:action.startsWith('market')?opsMarketAct:hubGroupAct;
  const card=$('modalCard'),orders=!$('modal').hidden&&$('modal').classList.contains('ops');
  const expanded=card.querySelector('[data-ops-plan]')?.open,top=card.scrollTop;
  const result=fn(action,d);
  if(result==='map'||result==='handled')return;
  if(result===true)after();
  if(result===true&&action==="maBuy")return maAfterBuy(d.id);
  if(inline){
    if(action==='cnOrigin'&&ocnView().a===d.v&&UI.sel?.id!==d.v){
      ACT.focusCity({city:d.v});
      if(S.pops[d.v]){UI.tab='cust';hubDrawPart('china');}
      return;
    }
    renderPanel();return;
  }
  if(orders)ACT.opsOpen();else hubOpen({tab:UI.hubSection||UI.hubTab},true);
  const policy=card.querySelector('[data-ops-plan]');
  if(expanded&&policy)policy.open=true;
  if(orders)card.scrollTop=top;
}
Object.assign(ACT,{
  hubOpen:({tab,city,id,contract}={})=>hubOpen({tab,city,id,contract}),
  openTideSpan:({id})=>{
    if(!opsOn()||!S.links.some(l=>l.id===id))return;
    opsTideInspector().when='today';
    hubTravel('hub',{tab:'tide',id});
  },
  hubDo:args=>hubSubmit(args),
  hubInline:args=>hubSubmit(args,true),
  hubJump:({to,...d})=>hubTravel(to,d),
  hubBack:()=>hubBack()
});
