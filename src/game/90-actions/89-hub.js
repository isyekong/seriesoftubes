// Public read-only entry points and the player-operated order desk.
Object.assign(ACT,{
  hubOpen:({tab}={})=>hubOpen({tab}),
  openTideSpan:({id})=>{
    if(!opsOn()||!S.links.some(l=>l.id===id))return;
    const v=opsTideInspector();v.scope='l/'+id;v.when='today';
    hubOpen({tab:'tide'});
  },
  hubDo({action,d={},v}={}){
    if(!hubEligible(S)||S.lost||typeof action!=='string'||!d||typeof d!=='object')return;
    if(hubFrozen(action))return;
    if(v!==undefined)d={...d,v};
    if(action==='start'){if(opsStart(d.strict===true)){after();hubOpen();}return;}
    if(!opsOn())return;
    if(action==='go')return hubOpen({tab:d.tab||d.v});
    if(action==='focus')return ACT.findGo(d);
    const fn=action.startsWith('cn')?opsChinaAct:action.startsWith('tide')?opsTideAct:action.startsWith('market')?opsMarketAct:hubGroupAct;
    const result=fn(action,d);
    if(result==='map'||result==='handled')return;
    if(result===true)after();
    hubOpen({tab:UI.hubTab},true);
  }
});
