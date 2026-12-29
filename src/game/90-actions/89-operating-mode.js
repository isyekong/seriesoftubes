Object.assign(ACT,{
  hubMode:({strict}={})=>{
    if(!opsOn()||S.lost||chFrozen()||typeof strict!=='boolean'||S.hub.strict===strict||S.day<S.hub.modeAt)return;
    S.hub.modeAt=S.day+90;
    S.hub.strict=strict;
    after();
    if(!$('modal').hidden&&$('modal').className==='hub')hubOpen({tab:'home'},true);
  }
});
