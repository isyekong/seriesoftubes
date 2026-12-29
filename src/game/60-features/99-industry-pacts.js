// Every partnership is tied to a real ASN and the same service memory as
// quarterly customers. Wholesale and standby obligations share omRoutes.
const INDUSTRY_KINDS=['strategic','exclusive','exchange','colo','term','backup','sea'];
const industryCircuit=k=>['strategic','exchange','term','backup'].includes(k);
const industryReturn=k=>k==='exchange'||k==='backup';
const industryPeriod=k=>k==='term'||k==='sea'?1095:365;
const industryActive=x=>x.until>S.day;
const industryNet=id=>isNet(id)&&!NET[id].fed;
function industryPactClean(n,raw,s){
  for(const x of omArray(raw?.pacts,8)){
    if(!x||!industryNet(x.net)||!INDUSTRY_KINDS.includes(x.kind)||!isCity(x.a)||
       ![10,40,100].includes(x.g)||!Number.isSafeInteger(x.start)||x.start<0||x.start>s.day||
       x.until!==x.start+industryPeriod(x.kind)+1||x.until<=s.day||
       !Number.isSafeInteger(x.rate)||x.rate<1||x.rate>1e6||n.pacts.some(y=>y.net===x.net))continue;
    if(industryCircuit(x.kind)&&(!hubPair(x.a,x.b)||cnCity(x.a)!==cnCity(x.b)))continue;
    const back=industryReturn(x.kind);
    if(back&&(!hubPair(x.a,x.via)||x.via===x.b||cnCity(x.a)!==cnCity(x.via)||
      !journalKey(x.link)||n.pacts.some(y=>y.link===x.link)))continue;
    const days=int(x.days,0,s.day-x.start,0);
    n.pacts.push({net:x.net,kind:x.kind,a:x.a,b:industryCircuit(x.kind)?x.b:'',via:back?x.via:'',
      link:back?x.link:'',g:x.g,rate:x.rate,start:x.start,until:x.until,days,score:omNum(x.score,days),
      support:days>0&&x.support===true,safety:int(x.safety,0,s.day+7,0),surge:x.surge===true,sea:int(x.sea,0,100,0)});
  }
}
function industryPartner(id,c){
  return S.hub?.industry?.pacts.find(x=>x.net===id&&industryActive(x)&&(!c||x.a===c));
}
function industrySeaPartner(c){
  const x=opsOn()&&S.hub.industry?.pacts.find(x=>x.kind==='sea'&&x.a===c&&industryActive(x));
  return x&&popUp(c)&&!merged(x.net)&&!txGrudge(x.net)?x.net:'';
}
function industrySeaRfs(project){
  if(!opsOn()||!project.partner||!(project.share>0))return;
  const x=industryPartner(project.partner);
  if(!x||x.kind!=='sea'||!project.lands.includes(x.a))return;
  x.sea++;txDeliverySettle(x.net,1,x.rate,x.rate);
}
function industryTrusted(net){
  const e=S.tx?.m?.[net],h=e?.service;
  return industryNet(net)&&!merged(net)&&!txGrudge(net)&&!(h?.breach>S.day)&&
    (e?.md>=20||h?.periods>=2&&txDeliveryTrust(net)>=.88);
}
function industryContacts(c){
  const available=new Set();
  for(const p of S.pni)if(p.city===c&&pniOn(p))available.add(p.net);
  for(const t of S.transit)if(t.city===c&&!(t.down>S.day))available.add(t.net);
  for(const id of Object.keys(S.tx.m))if(industryTrusted(id)&&NET[id].pops.includes(c))available.add(id);
  return [...available].filter(id=>industryNet(id)&&!merged(id)&&(!cnCity(c)||NET[id].cn||NET[id].cnGw));
}
const industryId=x=>'partner_'+x.net;
function industryBook(){
  const a=[];
  for(const x of S.hub?.industry?.pacts||[])if(industryActive(x)&&industryCircuit(x.kind))
    a.push({id:industryId(x),k:hopKey(x.a,x.b),t:'firm',side:'sell',g:x.g,until:x.until});
  return a;
}
function industryFlows(){
  const a=[];
  for(const x of S.hub.industry.pacts)if(industryActive(x)&&industryCircuit(x.kind)&&
    (x.kind!=='backup'||x.surge)&&hubCanRun(x.a,x.b,'fast')&&!merged(x.net)){
    a.push({id:industryId(x),a:x.a,b:x.b,bw:x.g,kind:'fixed',name:netName(x.net),fast:x.kind==='strategic'});
  }
  return a;
}
// Reciprocal capacity is attached to one signed, separate, leased wave. It
// cannot survive the wave's removal, be relisted, or protect the same span.
function industrySupply(l){
  for(const x of S.hub?.industry?.pacts||[])if(x.link===l.id&&industryReturn(x.kind)&&industryActive(x)&&x.support&&
    (x.kind==='exchange'||x.surge)&&samePair(l,x.a,x.via)&&(!cnCity(x.a)||cnOk()))
    return Math.min(x.g,LT[l.tier].g*.25);
  return 0;
}
function industryBill(x,r){
  let service=0,unit=x.rate*x.g;
  const active=popUp(x.a)&&!merged(x.net)&&(!cnCity(x.a)||cnOk());
  if(active){
    if(industryCircuit(x.kind)){
      if(x.kind==='backup'&&!x.surge){
        const free=S.links.reduce((n,l)=>!linkDown(l)&&samePair(l,x.a,x.b)&&omPermitted(l)?
          n+Math.max(0,omBase(l)-(r.load[l.id]||0)):n,0);
        const room=c=>Math.max(0,(r.nodeCap[c]||0)-(r.nodeLoad[c]||0));
        service=clamp(Math.min(free,room(x.a),room(x.b))/x.g,0,1);
      }else{
        service=opsDelivered(r,industryId(x));
        if(hyper())service=Math.min(service,r.hubMedium?.[industryId(x)]?.owned||0);
      }
    }else if(x.kind==='exclusive'){
      let actual=0;
      for(const p of S.pni)if(p.city===x.a&&p.net===x.net&&pniOn(p))actual+=r.usePni[p.id]||0;
      service=Math.min(1,actual/x.g);
    }else if(x.kind==='colo'){
      service=(r.nodeLoad[x.a]||0)>0&&industrialHandoff(x.a,x.net)?sfOf(r,x.a):0;
      unit=Math.min(unit,popMo(x.a)*.4);
    }else service=landing(x.a)&&!txGrudge(x.net)?1:0;
  }
  const factor=x.kind==='exchange'||x.kind==='sea'?0:x.kind==='backup'&&!x.surge?.12:1;
  const support=x.kind==='sea'?.13:x.kind==='exchange'?.08:x.kind==='backup'?.10:.23;
  const fine=S.hub.strict?Math.max(0,.98-service)*.5:0;
  return {income:Math.round(unit*factor*service),cost:Math.round(unit*(support+fine)),service};
}
function industrialHandoff(c,net,pni=false){
  return S.pni.some(p=>p.city===c&&p.net===net&&pniOn(p))||
    !pni&&S.transit.some(t=>t.city===c&&t.net===net&&!(t.down>S.day));
}
function industryAgreements(n,r){
  // An operating PNI can also build a partnership without a quarterly bid.
  if(S.day%90===0){
    const net=new Set();
    for(const p of S.pni)if(industryNet(p.net)&&pniOn(p)&&(r.usePni[p.id]||0)>=1&&!net.has(p.net)){
      net.add(p.net);txDeliverySettle(p.net,sfOf(r,p.city),0,0);
    }
  }
  n.pacts=n.pacts.filter(industryActive);
  for(const x of n.pacts){
    const q=industryBill(x,r);
    x.days++;x.score+=q.service;x.support=q.service>=.98;
    if(x.kind==='backup'){
      if(x.support)x.safety=S.day+7;
      x.support=x.safety>=S.day;
      const crisis=S.links.some(l=>samePair(l,x.a,x.b)&&(linkDown(l)||r.load[l.id]>.9*omBase(l)));
      x.surge=crisis||omCrisis(hopKey(x.a,x.b))>0;
    }
    if(x.days%90===0||x.until===S.day+1)txDeliverySettle(x.net,x.score/x.days,x.rate,x.rate);
  }
}
