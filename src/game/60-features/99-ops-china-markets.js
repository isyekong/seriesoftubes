/* China operations use only existing POPs. Each province has one buying group, even if several
   cities can host it. A campus is a valid destination but not a second pool of end users. */
const OCN_REGIONS=[
  ['北京','Beijing','finance','pek'],['天津','Tianjin','office','tsn'],['河北','Hebei','backup','sjw zjk'],
  ['山西','Shanxi','ai','tyn'],['内蒙古','Inner Mongolia','ai','het'],['辽宁','Liaoning','office','she'],
  ['吉林','Jilin','office','cgq'],['黑龙江','Heilongjiang','backup','hrb'],['上海','Shanghai','finance','sha'],
  ['江苏','Jiangsu','office','nkg'],['浙江','Zhejiang','cache','hgh ngb'],['安徽','Anhui','ai','hfe'],
  ['福建','Fujian','live','foc xmn'],['江西','Jiangxi','backup','khn'],['山东','Shandong','office','jin qdo'],
  ['河南','Henan','cache','cgo'],['湖北','Hubei','cache','wuh'],['湖南','Hunan','video','csx'],
  ['广东','Guangdong','live','gzh szx swa'],['广西','Guangxi','live','nng'],['海南','Hainan','video','hak'],
  ['重庆','Chongqing','game','ckg'],['四川','Sichuan','game','ctu'],['贵州','Guizhou','ai','kwe gya'],
  ['云南','Yunnan','live','kmg'],['西藏','Tibet','backup','lxa'],['陕西','Shaanxi','cache','xiy'],
  ['甘肃','Gansu','backup','lhw'],['青海','Qinghai','backup','xnn'],['宁夏','Ningxia','ai','inc zhy'],
  ['新疆','Xinjiang','office','urc']
].map(([zh,en,kind,ids])=>{const cities=ids.split(' ');return {zh,en,kind,cities,id:cities[0]};});
const OCN_AT=new Map(OCN_REGIONS.flatMap(p=>p.cities.map(c=>[c,p])));
// Relative monthly site costs. These are market mechanics for contracted workloads, not changes
// to the cost of an existing POP. A local site costs more but sends far less along the backbone.
const OCN_COMPUTE=new Map([['gya',.45],['zhy',.42],['zjk',.64],['het',.51],['inc',.55],['kwe',.59],['lhw',.63],['xnn',.6]]);
// These metros support both local inference and scheduled training. Unlike the lower-cost
// remote campuses, they remain eligible to originate a separate east-to-west tender.
const OCN_AI_METROS=new Map([['cgo',.78],['ctu',.80],['gzh',.92]]);
const OCN_HUBS=new Set(['pek','sha','szx','hgh',...OCN_AI_METROS.keys()]);
const ocnSiteIndex=c=>OCN_COMPUTE.get(c)||OCN_AI_METROS.get(c)||1;
const ocnAiAt=(a,b)=>OCN_AI_METROS.has(a)||OCN_AI_METROS.has(b);
const ocnJobChoice=(a,b,west,job)=>!west&&ocnAiAt(a,b)&&['train','infer'].includes(job)?job:'local';
const ocnRegionName=p=>opsT(p.zh,p.en);
const ocnKind=k=>({
  finance:opsT('金融行情','Market data'),office:opsT('工业互联','Industrial WAN'),game:opsT('游戏加速','Gaming'),
  video:opsT('视频分发','Streaming'),ai:opsT('算力互联','Compute fabric'),backup:opsT('异地备份','Off-site backups'),
  live:opsT('直播电商','Live commerce'),cache:opsT('区域分发','Regional CDN')
})[k];
// Calendar without game RNG. The spring break moves across late January and February in the
// fictional game years. Windows use [from,through] and deliberately never straddle 31 December.
let OCN_CAL=null;
function ocnYear(y){
  if(OCN_CAL&&OCN_CAL.y===y)return OCN_CAL;
  const all=[],days=new Array(yearStart(y+1)-yearStart(y)),base=yearStart(y);
  const add=(key,zh,en,from,n,profile,target)=>{
    const event={key,zh,en,from,through:from+n-1,profile,target};
    all.push(event);for(let i=from;i<from+n;i++)days[i-base]=event;
  };
  const spring=dayOf(y,0,22)+(y*19%29);
  add('travel','春运返乡','Spring travel',spring-5,5,{home:1.38,video:1.3,office:.76},'travel');
  add('gala','春节直播周','Spring Festival',spring,7,{home:1.42,video:1.6,live:2.1,game:1.45,office:.72});
  add('update','新游首发','Game release',dayOf(y,3,10),4,{home:1.24,update:2.3,game:1.85,cache:1.48});
  add('aiforum','算力协作周','AI compute week',dayOf(y,4,17),5,{ai:1.75,office:1.18,cache:1.28},'ai');
  add('618','618 大促','June shopping festival',dayOf(y,5,16),4,{home:1.3,live:1.8,office:1.8,cache:1.95,finance:1.55},'sales');
  add('summer','暑期娱乐','Summer break',dayOf(y,6,1),58,{home:1.12,game:1.36,video:1.24});
  add('school','开学季','Back to school',dayOf(y,7,29),9,{home:1.15,office:1.35,update:1.45,cache:1.15});
  add('final','全国电竞总决赛','Esports finals',dayOf(y,8,23),3,{home:1.3,live:2.2,game:1.7,video:1.48});
  add('11','双十一','Singles’ Day',dayOf(y,10,9),5,{home:1.4,live:2.05,office:2.2,cache:2.15,finance:1.8},'sales');
  add('archive','年度数据归档','Year-end archiving',dayOf(y,11,24),7,{backup:1.9,ai:1.55,office:1.14},'compute');
  return OCN_CAL={all,days,base,y};
}
function opsChinaCalendar(day=S.day){
  const y=cal(day).y;
  return ocnYear(y).all.filter(e=>e.through>=day).concat(ocnYear(y+1).all).slice(0,10)
    .map(e=>({...e,name:opsT(e.zh,e.en)}));
}
function ocnEvent(day){
  const cald=OCN_CAL&&day>=OCN_CAL.base&&day<OCN_CAL.base+OCN_CAL.days.length?OCN_CAL:ocnYear(cal(day).y);
  return cald.days[day-cald.base];
}
function opsChinaDemand(c,kind,day){
  if(!OCN_AT.has(c)||!opsOn())return 1;
  const e=ocnEvent(day);if(!e||!own(e.profile,kind))return 1;
  if(e.key==='11'&&kind==='home'&&S.ev.double11>day&&day>=S.day)return 1; // already applied in compute()
  if(e.target==='travel'&&OCN_HUBS.has(c)&&kind!=='office')return .78;
  const v=e.profile[kind];
  if(e.target==='ai'&&!OCN_AI_METROS.has(c))return 1+(v-1)*.25;
  if(e.target==='sales'&&!['hgh','sha','szx','gzh','nkg','ngb'].includes(c)||
     e.target==='compute'&&!OCN_COMPUTE.has(c))return 1+(v-1)*.48;
  return v;
}

// Diagnostics use the same outage and LAG rules as the routes. A purchased but inactive port
// is not a live domestic handoff. Premium gateway transit is not a fourth domestic carrier.
const OCN_ACCESS=['ctc','cun','cmb','cgb'],OCN_PREM=['cn2','cui','cmi','cm2'];
function ocnAccess(c,r){
  const lanes=new Map(OCN_ACCESS.map(id=>[id,{id,cap:0,load:0,via:new Set()}]));
  if(!popUp(c))return lanes;
  function add(id,cap,load,via){
    const v=lanes.get(id);if(!v||!(cap>0))return;
    v.cap+=cap;v.load+=load||0;v.via.add(via);
  }
  for(const t of S.transit)if(t.city===c&&!(t.down>S.day))add(t.net,liveCap(PORT[t.tier].g,c,t.site,t.n)*lagF(t),r.useT[t.id],'IP');
  for(const p of S.pni)if(p.city===c&&pniOn(p)&&(!txOn()||txPniUse(p)))
    add(p.net,liveCap(pniG(p),c,p.site,p.n)*lagF(p)*(p.sacrif?.5:1),r.usePni[p.id],'PNI');
  for(const x of ixIdsIn(c))if(S.ixp[x]!==undefined&&!(S.ev.ixdown&&S.ev.ixdown[x]>S.day)&&!isRemote(x)){
    const peers=ixSessions(x);
    // Split shared capacity and existing load across the sessions, never count the full IX four times.
    for(const id of OCN_ACCESS)if(peers.has(id))add(id,ixCap(x)/peers.size,(r.useIx[x]||0)/peers.size,'IX');
  }
  return lanes;
}
const ocnLines=(lanes,g=0)=>OCN_ACCESS.slice(0,3).filter(id=>lanes.get(id).cap>=Math.max(1,g*.1)).length;
// Read the active domestic topology for quoting. Delivery and settlement both come from actual
// reserved L2 flows in compute(), including congestion, outages and other customers' claims.
function ocnReach(a){
  const adj=new Map(),seen=new Set([a]),todo=[a];
  for(const l of lpAll()){
    if(!OCN_AT.has(l.a)||!OCN_AT.has(l.b)||!popUp(l.a)||!popUp(l.b)||l.noL2||linkDown(l)||!(capOf(l)>0))continue;
    for(const [x,y] of [[l.a,l.b],[l.b,l.a]]){if(!adj.has(x))adj.set(x,[]);adj.get(x).push(y);}
  }
  for(const x of todo)if(adj.has(x))for(const y of adj.get(x))if(!seen.has(y)){seen.add(y);todo.push(y);}
  return seen;
}
// Regular CN2 / 9929 / CMIN2 already have their low-loss profile. The additional premium
// surcharge now buys a priority class. Keep all existing games outside Operations unchanged.
function ocnTransitLoss(premium,strict,net){
  const base=gfwLoss(premium,strict,net);
  return premium&&OCN_PREM.includes(net)?base*.55:base;
}
