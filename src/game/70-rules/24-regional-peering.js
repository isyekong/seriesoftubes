/* ---------- Regional peering policies & PNI pricing ----------
   Real carriers treat peering very differently across markets:
   - Chunghwa Telecom / HiNet (AS3462): mandatory high-fee paid PNI inside Taiwan, low-bar selective peering in the US.
   - Deutsche Telekom, Vodafone, Orange, Telstra, Singtel, Korean incumbents, e&, Telmex, Claro, Chinese intl arms:
     strict/expensive in their home market, significantly cheaper or more open at overseas hubs.
   - Cross-connect / PNI port prices also vary by market (EU/US baseline 1.0x, JP/HK/SG 1.15x, TW/KR/AU/ME/SA 1.3x, CN 1.5x).
   Lookup priority for any (network, city): city id > country code (cc) > region (reg) > network default. */
const PNI_CC_MUL={CN:1.5,TW:1.3,KR:1.3,AU:1.3,NZ:1.25,HK:1.15,MO:1.2,SG:1.15,JP:1.15,AE:1.3,SA:1.3,QA:1.3,BR:1.25,IN:1.2,ZA:1.2};
const PNI_REG_MUL={CN:1.5,OC:1.25,ME:1.3,AF:1.25,SA:1.25,AS:1.15,EU:1,AM:1};
function pniRegMul(city){
  if(!city)return 1;
  const c=ixCity(city),C=CITY[c];
  if(!C)return 1;
  if(C.cc&&PNI_CC_MUL[C.cc])return PNI_CC_MUL[C.cc];
  return PNI_REG_MUL[C.reg]||1;
}
function pniPortUnitMo(tier,city,g1){
  const base=g1?Math.round(PORT[0].pni/2):PORT[tier].pni;
  return Math.round(base*pniRegMul(city));
}
// Regional policy overrides per carrier id. Keys match city id, 2-letter country code (cc), or region code (reg).
const NET_REG_POL={
  cht:{
    TW:{pol:'paid',paidFee:8500,perG:28,freeLv:11,note:'TW'},
    US:{pol:'selective',minIx:2,minPni:6,paidFee:0,perG:0,note:'US'},
    HK:{pol:'selective',minIx:8,minPni:22,paidFee:0,perG:0},
    SG:{pol:'selective',minIx:8,minPni:22,paidFee:0,perG:0},
    JP:{pol:'selective',minIx:8,minPni:22,paidFee:0,perG:0}
  },
  ktt:{
    KR:{pol:'paid',paidFee:5500,perG:95},
    US:{pol:'paid',paidFee:2400,perG:18,freeLv:9},
    HK:{pol:'paid',paidFee:3600,perG:35,freeLv:10},
    JP:{pol:'paid',paidFee:3600,perG:35,freeLv:10}
  },
  skb:{
    KR:{pol:'paid',paidFee:4500,perG:115},
    US:{pol:'paid',paidFee:2000,perG:16,freeLv:9},
    HK:{pol:'paid',paidFee:3000,perG:38,freeLv:10}
  },
  lgu:{
    KR:{pol:'paid',paidFee:3500,perG:85},
    JP:{pol:'paid',paidFee:2200,perG:25,freeLv:9}
  },
  dtk:{
    DE:{pol:'paid',paidFee:10500,freeLv:6},
    NL:{pol:'paid',paidFee:6500,freeLv:5},
    GB:{pol:'paid',paidFee:6500,freeLv:5}
  },
  vdp:{
    DE:{pol:'paid',paidFee:8500,freeLv:7},
    GB:{pol:'paid',paidFee:8500,freeLv:7},
    NL:{pol:'paid',paidFee:5500,freeLv:6},
    IN:{pol:'paid',paidFee:5000,freeLv:6},
    ZA:{pol:'paid',paidFee:5000,freeLv:6},
    AE:{pol:'paid',paidFee:6000,freeLv:7}
  },
  tng:{
    FR:{pol:'paid',paidFee:7000,freeLv:8},
    EU:{pol:'selective',minIx:12,minPni:30,paidFee:0},
    AF:{pol:'selective',minIx:6,minPni:18,paidFee:0},
    ME:{pol:'selective',minIx:8,minPni:22,paidFee:0}
  },
  tsy:{
    AU:{pol:'paid',paidFee:7500,freeLv:9},
    US:{pol:'selective',minIx:5,minPni:15,paidFee:0},
    SG:{pol:'selective',minIx:8,minPni:22,paidFee:0},
    HK:{pol:'selective',minIx:8,minPni:22,paidFee:0}
  },
  sgt:{
    SG:{pol:'paid',paidFee:6000,freeLv:9},
    HK:{pol:'selective',minIx:8,minPni:22,paidFee:0},
    JP:{pol:'selective',minIx:10,minPni:25,paidFee:0},
    AU:{pol:'selective',minIx:8,minPni:22,paidFee:0}
  },
  kdi:{
    JP:{pol:'selective',minIx:12,minPni:35},
    US:{pol:'selective',minIx:4,minPni:12},
    HK:{pol:'selective',minIx:6,minPni:18},
    SG:{pol:'selective',minIx:6,minPni:18}
  },
  sbm:{
    JP:{pol:'selective',minIx:12,minPni:35},
    US:{pol:'selective',minIx:4,minPni:12},
    HK:{pol:'selective',minIx:6,minPni:18},
    SG:{pol:'selective',minIx:6,minPni:18}
  },
  ctg:{
    CN:{pol:'restrictive'},
    US:{pol:'paid',paidFee:9000,freeLv:11},
    HK:{pol:'paid',paidFee:7500,freeLv:11},
    SG:{pol:'paid',paidFee:7500,freeLv:11},
    JP:{pol:'paid',paidFee:8000,freeLv:11}
  },
  cug:{
    CN:{pol:'restrictive'},
    US:{pol:'selective',minIx:4,minPni:14},
    EU:{pol:'selective',minIx:5,minPni:16},
    HK:{pol:'selective',minIx:8,minPni:24}
  },
  cmi:{
    CN:{pol:'restrictive'},
    US:{pol:'selective',minIx:4,minPni:12},
    EU:{pol:'selective',minIx:5,minPni:15},
    HK:{pol:'selective',minIx:8,minPni:22}
  },
  ets:{
    AE:{pol:'paid',paidFee:8500,freeLv:9},
    EU:{pol:'paid',paidFee:4800,freeLv:8},
    SG:{pol:'paid',paidFee:5200,freeLv:8}
  },
  tmx:{
    MX:{pol:'paid',paidFee:7500,freeLv:8},
    US:{pol:'paid',paidFee:4200,freeLv:7}
  },
  clr:{
    US:{pol:'paid',paidFee:4000,freeLv:9},
    SA:{pol:'paid',paidFee:7000,freeLv:11}
  }
};
function netPolAt(netOrId,city){
  const n=typeof netOrId==='string'?NET[netOrId]:netOrId;
  if(!n)return {pol:'open',minIx:0,minPni:0,paidFee:0,perG:0,freeLv:0,reg:false};
  const base={pol:n.pol,minIx:n.minIx||0,minPni:n.minPni||0,paidFee:n.paidFee||0,perG:n.perG||0,freeLv:n.freeLv||0,reg:false};
  if(!city)return base;
  const c=ixCity(city),C=CITY[c];
  if(!C)return base;
  const tbl=n.regPol||NET_REG_POL[n.id];
  if(!tbl)return base;
  const ov=tbl[c]||tbl[C.cc]||tbl[C.reg];
  if(!ov)return base;
  return {
    pol:ov.pol!==undefined?ov.pol:base.pol,
    minIx:ov.minIx!==undefined?ov.minIx:base.minIx,
    minPni:ov.minPni!==undefined?ov.minPni:base.minPni,
    paidFee:ov.paidFee!==undefined?ov.paidFee:base.paidFee,
    perG:ov.perG!==undefined?ov.perG:base.perG,
    freeLv:ov.freeLv!==undefined?ov.freeLv:base.freeLv,
    reg:true
  };
}
const REG_POL_LAB={TW:'TW',US:'US',KR:'KR',JP:'JP',HK:'HK',SG:'SG',CN:'CN',DE:'DE',NL:'NL',GB:'GB',FR:'FR',AU:'AU',AE:'AE',MX:'MX',IN:'IN',ZA:'ZA',EU:'EU',AF:'AF',ME:'ME',SA:'SA'};
function netRegPolSummary(n){
  if(!n||n.fed)return '';
  const tbl=n.regPol||NET_REG_POL[n.id];
  if(!tbl)return '';
  const items=[];
  for(const [k,ov] of Object.entries(tbl)){
    const p=ov.pol||n.pol;
    const fee=ov.paidFee??n.paidFee??0,pg=ov.perG??n.perG??0;
    const tag=p==='paid'?`${npolL('paid')} ${fmt$(fee)}${pg?`+${fmt$(pg)}/G`:''}`:p==='selective'?`${npolL('selective')} ≥${ov.minPni??n.minPni??0}G`:npolL(p);
    items.push(`${REG_POL_LAB[k]||k}: ${tag}`);
  }
  return items.length?`<div class="meta">🌍 ${tr('peering_reg.policy_by_region',{list:items.slice(0,4).join(' · ')})}</div>`:'';
}
