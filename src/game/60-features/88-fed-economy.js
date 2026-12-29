// An optional extension of the authenticated site relay. A nickname, a local
// clock or a connection to a second, unrelated relay grants no spending rights.
function fxSession(){
  const m=FED.live;
  if(!S?.fed?.on||!S.fed.key||S.fed.ranked||S.lost||!fedMine(m)||m.fed!==S.fed)return null;
  for(const c of m.conns.values())if(c.me&&c.phase==='ready'&&fedFeat(c,'economy1')&&fedIsSiteUrl(c.url))return c;
  return null;
}
function fxMine(){return S?.fed?.key?.pub||'';}
function fxRef(k){
  let h=17;
  for(const c of k)h=(h*31+c.charCodeAt(0))>>>0;
  return 100+h%401;
}
function fxSnapshot(){
  const t=fxTopology();
  if(!t)return null;
  while(fedSize(JSON.stringify(t))>18432&&t.lines.length)t.lines.pop();
  return t;
}
async function fxRequest(cmd){
  const c=fxSession(),save=S,key=fxMine();
  if(!c||!key)return {error:'offline'};
  try{
    const serial=c.fxNext=(c.fxNext||0)+1;
    const nonce=crypto.randomUUID().replace(/-/g,'');
    const query={m:'fx',v:1,key,slot:c.fxSlot??fedSlot(fedNow()),nonce,cmd,topology:fxSnapshot()};
    const reply=await fedAskRetry(c,query,true);
    if(c!==fxSession()||S!==save||key!==fxMine())return {error:'stale'};
    if(!reply||reply.m!=='fxview')return {error:reply?.code||'offline'};
    const view=JSON.parse(reply.parts.join(''));
    if(view.v!==1||view.key!==key||view.server!==c.srv||!Number.isSafeInteger(view.slot)||view.slot%FED_SLOT)return {error:'version'};
    if(serial<(c.fxAccepted||0)||!fxReceive(view))return {error:'stale'};
    c.fxSlot=view.slot;c.fxAccepted=serial;
    return {ok:true,view};
  }catch{return {error:'unavailable'};}
}
async function fxUpdate(){
  const reply=await fxRequest({op:'list'});
  if(reply?.ok)fedEmit('fxready');
  return reply;
}
