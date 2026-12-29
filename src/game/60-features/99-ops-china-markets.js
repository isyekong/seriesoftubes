/* China operations use only existing POPs. Each province has one buying group, even if several
   cities can host it. A campus is a valid destination but not a second pool of end users. */
const OCN_REGIONS=[
  [N_('ops.province.beijing'),'finance','pek'],[N_('ops.province.tianjin'),'office','tsn'],[N_('ops.province.hebei'),'backup','sjw zjk'],
  [N_('ops.province.shanxi'),'ai','tyn'],[N_('ops.province.inner_mongolia'),'ai','het'],[N_('ops.province.liaoning'),'office','she'],
  [N_('ops.province.jilin'),'office','cgq'],[N_('ops.province.heilongjiang'),'backup','hrb'],[N_('ops.province.shanghai'),'finance','sha'],
  [N_('ops.province.jiangsu'),'office','nkg'],[N_('ops.province.zhejiang'),'cache','hgh ngb'],[N_('ops.province.anhui'),'ai','hfe'],
  [N_('ops.province.fujian'),'live','foc xmn'],[N_('ops.province.jiangxi'),'backup','khn'],[N_('ops.province.shandong'),'office','jin qdo'],
  [N_('ops.province.henan'),'cache','cgo'],[N_('ops.province.hubei'),'cache','wuh'],[N_('ops.province.hunan'),'video','csx'],
  [N_('ops.province.guangdong'),'live','gzh szx swa'],[N_('ops.province.guangxi'),'live','nng'],[N_('ops.province.hainan'),'video','hak'],
  [N_('ops.province.chongqing'),'game','ckg'],[N_('ops.province.sichuan'),'game','ctu'],[N_('ops.province.guizhou'),'ai','kwe gya'],
  [N_('ops.province.yunnan'),'live','kmg'],[N_('ops.province.tibet'),'backup','lxa'],[N_('ops.province.shaanxi'),'cache','xiy'],
  [N_('ops.province.gansu'),'backup','lhw'],[N_('ops.province.qinghai'),'backup','xnn'],[N_('ops.province.ningxia'),'ai','inc zhy'],
  [N_('ops.province.xinjiang'),'office','urc']
].map(([label,kind,ids])=>{const cities=ids.split(' ');return {label,kind,cities,id:cities[0]};});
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
const OCN_JOBS=['train','infer','game','finance','transcode','backup','cdn'];
function ocnJobChoice(a,b,west,job){
  if(!OCN_JOBS.includes(job))return 'local';
  if((job==='train'||job==='infer')&&!ocnAiAt(a,b)&&!OCN_COMPUTE.has(b))return 'local';
  return job;
}
const ocnRegionName=p=>tr(p.label);
const ocnKind=k=>({
  finance:tr('ops.extra.market_data'),office:tr('ops.extra.industrial_wan'),game:tr('ops.extra.gaming'),
  video:tr('ops.extra.streaming'),ai:tr('ops.extra.compute_fabric'),backup:tr('ops.extra.off_site_backups'),
  live:tr('ops.extra.live_commerce'),cache:tr('ops.extra.regional_cdn')
})[k];
// Calendar without game RNG. The spring break moves across late January and February in the
// fictional game years. Windows use [from,through] and deliberately never straddle 31 December.
let OCN_CAL=null;
function ocnYear(y){
  if(OCN_CAL&&OCN_CAL.y===y)return OCN_CAL;
  const all=[],days=new Array(yearStart(y+1)-yearStart(y)),base=yearStart(y);
  const add=(key,label,from,n,profile,target)=>{
    const event={key,label,from,through:from+n-1,profile,target};
    all.push(event);for(let i=from;i<from+n;i++)days[i-base]=event;
  };
  const spring=dayOf(y,0,22)+(y*19%29);
  add('travel',N_('ops.festival.travel'),spring-5,5,{home:1.38,video:1.3,office:.76},'travel');
  add('gala',N_('ops.festival.gala'),spring,7,{home:1.42,video:1.6,live:2.1,game:1.45,office:.72});
  add('update',N_('ops.festival.update'),dayOf(y,3,10),4,{home:1.24,update:2.3,game:1.85,cache:1.48});
  add('aiforum',N_('ops.festival.aiforum'),dayOf(y,4,17),5,{ai:1.75,office:1.18,cache:1.28},'ai');
  add('618',N_('ops.festival.sale'),dayOf(y,5,16),4,{home:1.3,live:1.8,office:1.8,cache:1.95,finance:1.55},'sales');
  add('summer',N_('ops.festival.summer'),dayOf(y,6,1),58,{home:1.12,game:1.36,video:1.24});
  add('school',N_('ops.festival.school'),dayOf(y,7,29),9,{home:1.15,office:1.35,update:1.45,cache:1.15});
  add('final',N_('ops.festival.final'),dayOf(y,8,23),3,{home:1.3,live:2.2,game:1.7,video:1.48});
  add('11',N_('ops.festival.singles'),dayOf(y,10,9),5,{home:1.4,live:2.05,office:2.2,cache:2.15,finance:1.8},'sales');
  add('archive',N_('ops.festival.archive'),dayOf(y,11,24),7,{backup:1.9,ai:1.55,office:1.14},'compute');
  return OCN_CAL={all,days,base,y};
}
function opsChinaCalendar(day=S.day){
  const y=cal(day).y;
  return ocnYear(y).all.filter(e=>e.through>=day).concat(ocnYear(y+1).all).slice(0,10)
    .map(e=>({...e,name:tr(e.label),focus:OCN_EVENT_CITIES[e.key].filter(cityOn)}));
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
const OCN_ACCESS=['ctc','cun','cmb','cgb'],OCN_PREM=['ctg','cug','cn2','cui','cmi','cm2'];
const ocnAccess=(c,r)=>ocnPathAccess(c,r);
const ocnLines=(lanes,g=0)=>ocnPathLines(lanes,g);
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
  return premium&&net!=='ctg'&&net!=='cug'&&OCN_PREM.includes(net)?base*.55:base;
}
// Representative markets for preparation. The city picker and peak hour
// both follow the customer's actual profile, including night scheduling.
const OCN_EVENT_CITIES={
  travel:['csx','sjw','nng'],gala:['pek','sha','cgo'],update:['ctu','szx','ckg'],
  aiforum:['cgo','ctu','gzh'],618:['hgh','sha','gzh'],summer:['ctu','csx','gzh'],
  school:['wuh','nkg','xiy'],final:['sha','ctu','szx'],11:['hgh','ngb','szx'],archive:['zhy','gya','het']
};
function ocnEventPeak(c,k,d){
  const curve=opsTideCurve(c,k,d);
  const h=curve.indexOf(Math.max(...curve));
  return String(opsTideLocal(c,h,d).hour).padStart(2,'0')+':00';
}
