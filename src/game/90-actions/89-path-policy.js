// Drafts live with the transient hub view. Revalidate against current real
// port ids, selected province and path at the time the order is placed.
function ocnPathDraft(v){
  const kind=v.pathKind||'home';
  if(v.path?.a!==v.a||v.path.kind!==kind){
    const live=S.hub.cnPath.rules.find(x=>x.a===v.a&&x.kind===kind);
    const first=String(S.transit.find(ocnPathPort)?.id||'');
    v.path={a:v.a,kind,period:'all',out:first,back:first,alt:'',ret:'',...live};
  }
  if(!v.path.out||!v.path.back){
    const first=S.transit.find(ocnPathPort)?.id||'';
    v.path.out||=first;v.path.back||=first;
  }
  return v.path;
}
const ocnPathTicket=x=>JSON.stringify([x.a,x.g,x.start,x.hops]);
function ocnPathAct(action,d={}){
  if(!opsOn()||!cnOk()||!d||S.lost)return false;
  const v=ocnView(),n=S.hub.cnPath;
  if(!n||!OCN_AT.has(v.a)||d.a!==v.a||!popUp(v.a))return false;
  const q=ocnPathDraft(v),valid=id=>S.transit.some(t=>t.id===id&&ocnPathPort(t));
  if(action==='cnPathDraft'){
    if(d.k==='kind'&&OCN_PATH_CLASSES.includes(d.v))v.pathKind=d.v;
    if(d.k==='g'&&[10,40,100].includes(+d.v))v.pathG=+d.v;
    if(d.k==='period'&&OCN_PATH_PERIODS.includes(d.v))q.period=d.v;
    if(['out','back','alt','ret'].includes(d.k)&&(valid(d.v)||!d.v&&['alt','ret'].includes(d.k)))q[d.k]=d.v;
    return false;
  }
  if(chFrozen())return false;
  if(action==='cnPathSave'||action==='cnPathClear'){
    if(d.kind!==q.kind)return false;
    const old=n.rules.find(x=>x.a===v.a&&x.kind===d.kind);
    if(action==='cnPathSave'){
      if(!valid(q.out)||!valid(q.back)||q.alt&&!valid(q.alt)||q.ret&&!valid(q.ret))return false;
      const next={...q,alt:q.alt===q.out?'':q.alt,ret:q.back===q.ret?'':q.ret};
      if(old)Object.assign(old,next);else n.rules.push(next);
      toast(tr('ux.cn_path_saved',{city:cityName(v.a)}),'good');
    }else{
      if(!old)return false;
      n.rules=n.rules.filter(x=>x!==old);
      toast(tr('ux.cn_path_cleared',{city:cityName(v.a)}),'');
    }
    v.path=null;
    return true;
  }
  if(action==='cnPathLease'){
    const x=ocnPathQuote(v.a,v.pathG||10);
    if(!x||d.ticket!==ocnPathTicket(x)||!spend(ocnPathTerms(x).setup))return false;
    n.leases.push(x);return true;
  }
  if(action==='cnPathEnd'){
    const x=n.leases.find(x=>x.a===v.a&&x.start===d.start);
    if(!x||!spend(ocnPathTerms(x).cost))return false;
    n.leases=n.leases.filter(y=>y!==x);return true;
  }
  return false;
}
