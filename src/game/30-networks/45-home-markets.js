/* Where each network's users live (#48). A network that sells to homes lists its home markets (cc, see W2), and that is
   where its eyeballs are. People mostly talk to people near them, so a POP's traffic to the networks that sell to homes
   goes mostly to the ones at home: a New York POP sends a lot to Comecast and little to Doitsche Telekomm, Frankfurt
   the other way round. Together those networks keep the share the city's table gives them; only how it splits between
   them follows geography. Content and carriers without home markets are everywhere and keep their shares.
   Routing is unchanged: traffic leaves at the nearest exit (hot potato), so an eyeball peered with in the cities its
   users are in takes that traffic off your backbone where it starts, and one peered with in two cities has it hauled
   there from everywhere else. */
const LOC_HOME=1,LOC_COR=0.42,LOC_REG=0.25,LOC_FAR=0.05,LOC_CDN_HOME=1.4,LOC_ECO_HOME=14,LOC_ECO_COR=4.5,LOC_ECO_REG=1.8;
// Same-region bilateral country corridors (neighboring / economic / linguistic hub ties within each continent).
const CC_CORRIDOR={
  CN:['HK','MO','TW','SG','JP','KR'],HK:['CN','TW','MO','SG','JP'],MO:['CN','HK','TW'],
  TW:['JP','HK','CN','SG','KR'],JP:['TW','KR','HK','SG','CN'],KR:['JP','TW','HK','SG','CN'],
  SG:['MY','ID','TH','VN','PH','HK','IN'],MY:['SG','ID','TH','HK'],ID:['SG','MY','TH'],
  TH:['SG','MY','VN','HK'],VN:['SG','HK','TH'],PH:['SG','HK','TW'],
  GB:['IE','NL','DE','FR'],IE:['GB','NL','DE','FR'],DE:['NL','FR','CH','AT','PL','GB'],FR:['DE','GB','BE','CH','ES','IT'],
  NL:['DE','GB','BE','FR'],BE:['NL','FR','DE','GB'],CH:['DE','FR','IT','AT'],AT:['DE','CH','IT'],
  SE:['NO','FI','DK','DE'],NO:['SE','DK','FI','GB'],FI:['SE','EE','DE'],DK:['SE','NO','DE'],
  US:['CA','MX'],CA:['US'],MX:['US'],
  BR:['AR','CL','CO','UY'],AR:['BR','CL','UY','PE'],CL:['AR','PE','BR'],CO:['BR','PE','EC'],
  IN:['SG','AE','LK','BD'],AU:['NZ'],NZ:['AU'],
  AE:['SA','IN','QA','OM','BH','KW'],SA:['AE','QA','KW','BH','OM'],QA:['AE','SA','BH','KW'],
  ZA:['KE','NG','ZW','BW','NA'],NG:['GH','ZA','KE'],KE:['ZA','TZ','UG'],EG:['LY','SD','MA','TN']
};
const CC_COR_SET=Object.fromEntries(Object.entries(CC_CORRIDOR).map(([k,v])=>[k,new Set(v)]));
const LOC_NIX=new Map(NETS.map((n,j)=>[n.id,j]));
// Per network index: its home countries, regions, and whether it is a local-market content/cloud network, or null (global).
let LOC_NET=null;
function locNets(){if(LOC_NET)return LOC_NET;const ccReg=new Map();
  for(const c of CITIES){let s=ccReg.get(c.cc);if(!s)ccReg.set(c.cc,s=new Set());s.add(c.reg);}
  LOC_NET=NETS.map(n=>{if(!n.cc)return null;const cc=new Set(Array.isArray(n.cc)?n.cc:[n.cc]),reg=new Set();for(const k of cc)for(const r of ccReg.get(k)||[])reg.add(r);return {cc,reg,cdn:n.type==='cdn',eco:!!n.eco};});
  return LOC_NET;}
// How strongly a city's traffic targets a country-scoped network: home country > regional corridor > same region > far away.
function locW(h,C){
  if(h.cc.has(C.cc))return h.eco?LOC_ECO_HOME:h.cdn?LOC_CDN_HOME:LOC_HOME;
  const cor=CC_COR_SET[C.cc];if(cor){for(const k of h.cc)if(cor.has(k))return h.eco?LOC_ECO_COR:LOC_COR;}
  if(h.reg.has(C.reg))return h.eco?LOC_ECO_REG:LOC_REG;
  return LOC_FAR;
}
/* A city's shares in table T (by network index), localised. Global networks without `cc` keep their exact share;
   country-scoped networks (eyeballs, local streaming, local cloud/IDCs) redistribute their combined pool by geography
   and same-region country corridors. Cached once per (table, city). */
const LOC_SH=new Map();
function locSh(T,c){let m=LOC_SH.get(T);if(!m)LOC_SH.set(T,m=new Map());let a=m.get(c);if(a)return a;
  const L=locNets(),C=CITY[c],NN=NETS.length;a=new Float64Array(NN);let g=0,gw=0;
  for(let j=0;j<NN;j++){const s=T[NETS[j].id]||0;if(!s)continue;const h=L[j];if(!h){a[j]=s;continue;}const v=s*locW(h,C);g+=s;gw+=v;a[j]=v;}
  if(gw>0){const f=g/gw;for(let j=0;j<NN;j++)if(L[j]&&a[j])a[j]*=f;}
  m.set(c,a);return a;}
/* Puzzles, Architect runs and scenarios (the weekly one too) are built and scored on the plain world shares: their
   reference builds and committed pars were made with them. There a city's split stays the table's. */
const LOC_PLAIN=new Map(),locOn=()=>!(S&&(S.mode==='puzzle'||S.pz||S.ar||S.scn));
function cityShares(T,c){if(locOn())return locSh(T,c);let a=LOC_PLAIN.get(T);if(!a)LOC_PLAIN.set(T,a=Float64Array.from(NETS,n=>T[n.id]||0));return a;}
