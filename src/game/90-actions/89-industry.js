// One draft is shared by the capital page and city inspector. All monetary
// fields are recomputed before a confirmation can affect the simulation.
const INDUSTRY_VIEWS=new WeakMap();
function industryView(){
  let v=INDUSTRY_VIEWS.get(S);
  if(!v){
    v={a:S.home,b:'',net:'',kind:'strategic',g:10,via:''};
    INDUSTRY_VIEWS.set(S,v);
  }
  return v;
}
function industryCorridors(a){
  return [...omRoutes().values()].filter(v=>v.base>0&&(v.a===a||v.b===a)&&cnCity(v.a)===cnCity(v.b)&&
    (!hyper()||CITY[v.a].cc===CITY[v.b].cc)&&!noTalk(v.a,v.b)).map(v=>({...v,to:v.a===a?v.b:v.a}));
}
function industryOptions(v){
  const a=v.a,nets=industryContacts(a).sort((x,y)=>Number(industryTrusted(y))-Number(industryTrusted(x)));
  const paths=industryCorridors(a),b=paths.find(t=>t.to===v.b)||paths[0];
  const back=paths.filter(z=>z.to!==b?.to&&z.wave&&LT[z.wave.tier].g>=v.g*4&&
    !S.hub.industry.pacts.some(x=>industryActive(x)&&x.link===z.wave.id));
  const via=back.find(t=>t.to===v.via)||back[0];
  return {nets,paths,back,via,b,net:nets.includes(v.net)?v.net:nets[0]};
}
function industryQuote(v,options=industryOptions(v)){
  const {net,b,via}=options,{a,g,kind}=v,circuit=industryCircuit(kind),back=industryReturn(kind);
  if(!hubUnlocked('division')||!popUp(a)||cnCity(a)&&!cnOk()||![10,40,100].includes(g)||
    !INDUSTRY_KINDS.includes(kind)||!net||!industryTrusted(net))return {reason:tr('ops.industry.trust')};
  const contracts=S.hub.industry.pacts.filter(industryActive);
  if(contracts.length>=8||contracts.some(x=>x.net===net||x.a===a&&(kind==='exclusive'||x.kind==='exclusive'||kind==='sea'&&x.kind===kind)))
    return {reason:tr('ops.industry.conflict')};
  if(circuit&&(!b||b.sale<g)||back&&!via)return {reason:tr('ops.industry.room')};
  if(kind==='sea'&&!landing(a)||kind==='exclusive'&&!industrialHandoff(a,net,true)||
    kind==='colo'&&!industrialHandoff(a,net))return {reason:tr('ops.industry.local')};
  const street=circuit?omQuote(b).spot:70;
  const rate=clamp(Math.round(street*(kind==='term'?.87:kind==='exclusive'?1.1:1)),1,1e6);
  const x={a,net,kind,b:circuit?b.to:'',g,via:back?via.to:'',link:back?via.wave.id:'',
    rate,start:S.day,until:S.day+industryPeriod(kind)+1,days:0,score:0,support:false,safety:0,surge:false,sea:0};
  const fee=Math.round(g*rate*.4);
  return {x,fee,ticket:JSON.stringify(x),reason:S.cash<fee?tr('ops.policy.cash'):''};
}
function industryPenalty(x){
  return Math.round(x.rate*x.g*clamp((x.until-S.day)/90,0,2)*.5);
}
function industryAct(action,d){
  if(!opsOn()||S.lost||chFrozen()||!d)return false;
  const v=industryView(),n=S.hub.industry;
  if(action==='industryPick'){
    if(d.k==='a'&&isCity(d.v)&&S.pops[d.v]){v.a=d.v;v.net=v.b=v.via='';}
    if(d.k==='net'&&industryNet(d.v))v.net=d.v;
    if(d.k==='kind'&&INDUSTRY_KINDS.includes(d.v))v.kind=d.v;
    if(d.k==='g'&&[10,40,100].includes(+d.v))v.g=+d.v;
    if((d.k==='b'||d.k==='via')&&isCity(d.v))v[d.k]=d.v;
    return false;
  }
  if(action==='industrySign'){
    if(!S.pops[v.a])return false;
    const q=industryQuote(v);
    if(!q.x||q.reason||!q.ticket||q.ticket!==d.ticket||!spend(q.fee))return false;
    n.pacts.push(q.x);return true;
  }
  if(action==='industryExit'){
    const x=industryPartner(d.net);
    if(!x||x.start!==d.start||d.fee!==industryPenalty(x)||!spend(d.fee))return false;
    n.pacts=n.pacts.filter(y=>y!==x);
    txDeliverySettle(x.net,0,x.rate,x.rate);
    // Following a breach a solvent rival can finance a bypass. Use its
    // real treasury and the same detour memory as the corridor price war.
    if(x.b){
      const rival=opsCompetitors(x.a,x.b).find(q=>q.id==='net:'+x.net&&!q.down&&q.balance.cash>=d.fee);
      if(rival){
        rival.balance.cash-=d.fee;
        txMSet(x.net,e=>{
          const service=e.service||(e.service=txDeliveryNew());
          service.detour={k:hopKey(x.a,x.b),id:rival.id,ready:S.day+30,until:S.day+395};
        });
      }
    }
    return true;
  }
  return false;
}
