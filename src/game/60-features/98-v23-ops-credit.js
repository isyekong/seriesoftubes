/* ---------- Wave 4: Revolving Credit (#348), Broadband Wind-Down/Sale (#390),
   Multi-POP Anycast Scrubbers (#643), Staff Weekly Digest (#503),
   Mega-Hub Campus Expansion (#294/#337), & Vertical Integration Synergy (#653) ---------- */

/* === 1. Corporate Revolving Credit / Overdraft Buffer (#348) === */
const CREDIT_MIN_REV=100000,CREDIT_MUL=1.5,CREDIT_MAX=25000000,CREDIT_RATE=0.0005,CREDIT_GRACE=21;

function creditLimit(s=S,r=R){
  if(!s||s.mode==='sandbox'||pzOn()||rule('money')==='infinite')return 0;
  const rev=(r&&Number.isFinite(r.revMo))?r.revMo:0;
  if(rev<CREDIT_MIN_REV)return 0;
  const mult=(s.loanStrikes||0)>=2?0.5:1;
  return Math.min(CREDIT_MAX,Math.round(rev*CREDIT_MUL*mult));
}

function bankruptFloor(s=S,r=R){
  return Math.max(100000,creditLimit(s,r));
}

function creditDay(d){
  if(!S||S.mode==='sandbox'||pzOn())return;
  if(!S.credit||typeof S.credit!=='object')S.credit={grace:0,interest:0};
  const lim=creditLimit();
  if(S.cash<0&&lim>100000){
    const fee=Math.max(1,Math.round((-S.cash)*CREDIT_RATE));
    S.cash-=fee;
    S.credit.interest=(S.credit.interest||0)+fee;
    if(S.cash<-100000){
      S.credit.grace=(S.credit.grace||0)+1;
      const left=Math.max(0,CREDIT_GRACE-S.credit.grace);
      if(S.credit.grace===1){
        ntc('money',tr('ops4.credit_draw_toast',{used:fmt$(-S.cash),lim:fmt$(lim),days:CREDIT_GRACE}),'warn',[{l:tr('common.bank'),act:'bank',args:{}}]);
      }else if(S.credit.grace===15){
        ntc('money',tr('ops4.credit_urgent_toast',{left,used:fmt$(-S.cash),lim:fmt$(lim)}),'bad',[{l:tr('common.bank'),act:'bank',args:{}}]);
      }
    }else{
      S.credit.grace=0;
    }
  }else if(S.cash>=0){
    S.credit.grace=0;
  }
}

function creditExpired(){
  if(!S)return false;
  const floor=bankruptFloor();
  if(S.cash<-floor)return true;
  if(S.cash<-100000&&(S.credit&&S.credit.grace>CREDIT_GRACE))return true;
  return false;
}

function creditHudUpdate(){
  const hc=$('hCash');if(!hc||!hc.parentNode)return;
  let el=$('hCredit');
  const lim=S?creditLimit():0,show=!!(S&&!pzOn()&&S.cash<0&&lim>100000);
  if(!show){if(el)el.hidden=true;return;}
  if(!el){
    el=document.createElement('button');
    el.id='hCredit';
    el.className='v23-credit-pill';
    el.dataset.act='bank';
    el.dataset.args='{}';
    hc.parentNode.appendChild(el);
  }
  const used=-S.cash,grace=S.credit&&S.credit.grace|0,left=Math.max(0,CREDIT_GRACE-grace);
  el.hidden=false;
  el.classList.toggle('danger',used>lim*0.75||(S.cash<-100000&&left<=6));
  el.textContent=S.cash<-100000?tr('ops4.credit_hud_grace',{lim:fmt$(lim),left}):tr('ops4.credit_hud_ok',{lim:fmt$(lim)});
  el.title=tr('ops4.credit_hud_tip',{used:fmt$(used),lim:fmt$(lim),rate:(CREDIT_RATE*100).toFixed(2)+'%',left});
}

function creditBankHtml(){
  if(!S||S.mode==='sandbox'||pzOn())return '';
  const lim=creditLimit(),used=Math.max(0,-S.cash),grace=(S.credit&&S.credit.grace)|0,left=Math.max(0,CREDIT_GRACE-grace);
  const pctUsed=lim>0?Math.min(100,Math.round(used/lim*100)):0;
  return `<div class="panel2 v23-credit-box">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <h3 style="margin:0">💳 ${tr('ops4.credit_title')}</h3>
      <span class="tag ${lim>0?(used>lim*0.75?'restrictive':used>0?'paid':'open'):'st'}">${lim>0?tr('ops4.credit_active',{lim:fmt$(lim)}):tr('ops4.credit_locked')}</span>
    </div>
    <p class="meta" style="margin:4px 0 6px">${lim>0?tr('ops4.credit_lead',{lim:fmt$(lim),rate:(CREDIT_RATE*100).toFixed(2)+'%',days:CREDIT_GRACE}):tr('ops4.credit_min_note',{min:fmt$(CREDIT_MIN_REV)})}</p>
    ${lim>0?`<div class="kv"><span>${tr('ops4.credit_drawn')}</span><b>${fmt$(used)} / ${fmt$(lim)} (${pctUsed}%)</b></div>
      <div class="bar ${pctUsed>=75?'bad':pctUsed>0?'warn':'me'}"><i style="width:${pctUsed}%"></i></div>
      <div class="kv"><span>${tr('ops4.credit_grace_lbl')}</span><b>${S.cash<-100000?tr('ops4.credit_grace_left',{left,max:CREDIT_GRACE}):tr('ops4.credit_grace_full',{max:CREDIT_GRACE})}</b></div>
      ${S.credit&&S.credit.interest?`<div class="meta">${tr('ops4.credit_interest_paid',{amt:fmt$(S.credit.interest)})}</div>`:''}`:''}
  </div>`;
}

/* === 2. Home Broadband Wind-Down & Competitor Divestiture (#390) === */
function bbDivestQuote(city){
  const p=S&&S.pops&&S.pops[city];
  if(!p||!p.bb||hyper()||pzOn())return null;
  const eye=Math.max(0.5,(R&&R.cityEye&&R.cityEye[city])||p.bb.d||0);
  const grossMo=eye*EYE_RATE*arpuOf(city);
  const cut=CITY[city].au&&!realEco()?AU_WHOLESALE:accessCut(city);
  const netMo=Math.max(0,grossMo*(1-cut));
  const mult=8+(hstr(city+String(S.asn||1))%6); // 8..13 months net revenue
  const price=Math.max(15000,Math.round(netMo*mult));
  let buyerName=tr('ops4.bb_local_buyer');
  let rivalIdx=-1;
  if(typeof rvOn==='function'&&rvOn()&&S.rv&&Array.isArray(S.rv.r)){
    const rvs=S.rv.r.map((x,i)=>({x,i})).filter(o=>o.x&&!o.x.out&&o.x.pops&&o.x.pops.includes(city));
    const pickR=rvs[0]||S.rv.r.map((x,i)=>({x,i})).find(o=>o.x&&!o.x.out);
    if(pickR&&RV_ROSTER[pickR.x.k]){buyerName=RV_ROSTER[pickR.x.k].n;rivalIdx=pickR.i;}
  }
  return {city,eye,netMo:Math.round(netMo),mult,price,buyerName,rivalIdx};
}

function bbDivestModal(city){
  const q=bbDivestQuote(city);if(!q)return;
  let h=`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div><div class="eyebrow">${esc(cityName(city))}</div><h2 style="font-size:24px">💰 ${tr('ops4.bb_sell_title')}</h2></div><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div>`;
  h+=`<p class="lead">${tr('ops4.bb_sell_lead',{buyer:esc(q.buyerName),city:esc(cityName(city)),price:fmt$(q.price)})}</p>`;
  h+=`<div class="kv"><span>${tr('common.eyeball_demand')}</span><b>${fmtG(q.eye)}</b></div>`;
  h+=`<div class="kv"><span>${tr('ops4.bb_net_mo')}</span><b>${tr('common.price_mo',{price:fmt$(q.netMo)})}</b></div>`;
  h+=`<div class="kv"><span>${tr('ops4.bb_buyout_val')}</span><b style="color:var(--eye)">+${fmt$(q.price)} (${q.mult}×)</b></div>`;
  h+=`<p class="note">${tr('ops4.bb_sell_note')}</p>`;
  h+=`<div class="btns" style="margin-top:12px">${btn(tr('ops4.bb_sell_confirm',{price:fmt$(q.price)}),'bbSellRival',{city,ok:1},'pink')}${btn(tr('common.cancel'),'closeModal',{},'ghost')}</div>`;
  openModal(h);
}

function bbControlsHtml(c,p){
  if(!p||!p.bb||hyper()||pzOn())return '';
  const wd=!!p.bb.windDown;
  const q=bbDivestQuote(c);
  return `${wd?`<p class="why">📉 ${tr('ops4.bb_winding_note')}</p>`:''}
    <div class="btns" style="margin-top:4px">
      ${btn(wd?tr('ops4.bb_resume_btn'):tr('ops4.bb_wind_btn'),'bbWindDown',{city:c},wd?'pink sm':'ghost sm')}
      ${q?btn(tr('ops4.bb_sell_btn',{price:fmt$(q.price)}),'bbSellRival',{city:c},'ghost sm'):''}
    </div>`;
}

/* === 3. Mega-Hub Campus Expansion Wings (#294/#337) === */
const CAMPUS_MAX=2,CAMPUS_LVL=10,CAMPUS_COST=[12000000,28000000],CAMPUS_MO=[250000,550000];

function campusCount(p){
  if(!p||!p.site2||siteN(p)<SITE_MAX)return 0;
  return Math.max(0,Math.min(CAMPUS_MAX,p.campus|0));
}

function campusMo(p){
  const n=campusCount(p);let m=0;
  for(let i=0;i<n;i++)m+=CAMPUS_MO[i];
  return m;
}

function campusAddBtn(c){
  const p=S&&S.pops&&S.pops[c];
  if(!p||pzOn()||siteN(p)<SITE_MAX)return '';
  const n=campusCount(p);
  if(n>=CAMPUS_MAX)return `<p class="meta">🏛️ ${tr('ops4.campus_maxed',{n,rt:rMax(c),pni:pniLagTop(p)})}</p>`;
  const cost=CAMPUS_COST[n],mo=CAMPUS_MO[n],locked=lvl()<CAMPUS_LVL;
  return `<div class="v23-rembox"><div class="meta">🏛️ ${tr('ops4.campus_pitch',{n:n+1,rt:RMAX,pni:PNI_LAG_MAX})}</div>
    <div class="btns" style="margin-top:4px">${btn(locked?tr('ops4.campus_lvl_btn',{lv:CAMPUS_LVL}):tr('ops4.campus_add_btn',{n:n+1,cost:fmt$(cost),mo:fmt$(mo)}),'addCampus',{city:c},'sm',locked||S.cash<cost)}</div></div>`;
}

/* === 4. Vertical Integration On-Net Synergy & Antitrust Friction (#653) === */
function verticalProfile(s=S,r=R){
  if(!s||pzOn())return {active:false,bbCities:0,contentUnits:0,offloadPct:0,qoeBonus:0,antitrust:false,surcharge:0};
  const bbCities=Object.values(s.pops||{}).filter(p=>!!p.bb).length+(s.hub?.group?.units?.filter(u=>u.k==='access').length||0);
  const divContent=(s.hub?.group?.units||[]).filter(u=>u.k==='edge'||u.k==='compute').length;
  const cacheContent=Math.floor((s.caches||[]).length/4);
  const contentUnits=divContent+cacheContent+(hyper()?2:0);
  const active=bbCities>=2&&contentUnits>=1;
  const offloadPct=active?Math.min(0.15,0.05+0.025*Math.min(4,contentUnits)):0;
  const qoeBonus=active?Math.min(6,2+contentUnits):0;
  const served=(r&&r.served)||0;
  const antitrust=active&&(served>=1200||((s.hub?.group?.units||[]).length>=3));
  const surcharge=antitrust?Math.min(0.20,0.08+0.03*Math.min(4,contentUnits)):0;
  return {active,bbCities,divContent,contentUnits,offloadPct,qoeBonus,antitrust,surcharge};
}

function verticalContentCities(s=S){
  const set=new Set();
  for(const x of s?.caches||[])if(x.city)set.add(x.city);
  for(const u of s?.hub?.group?.units||[])if(u.k==='edge'||u.k==='compute'){if(u.a)set.add(u.a);if(u.b)set.add(u.b);}
  return set;
}
function qoeVerticalBonus(c,v=verticalProfile(),contentSet=null){
  if(!v.active)return 0;
  const p=S&&S.pops&&S.pops[c];
  if(!p)return 0;
  const localContent=contentSet?contentSet.has(c):(S.caches||[]).some(x=>x.city===c)||(S.hub?.group?.units||[]).some(u=>(u.k==='edge'||u.k==='compute')&&(u.a===c||u.b===c));
  return localContent||p.bb?v.qoeBonus:Math.floor(v.qoeBonus/2);
}

function verticalCardHtml(){
  const v=verticalProfile();
  return `<section class="hub-card">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
      <h3 style="margin:0">🔗 ${tr('ops4.vert_title')}</h3>
      <span class="tag ${v.antitrust?'paid':v.active?'open':'st'}">${v.antitrust?tr('ops4.vert_antitrust'):v.active?tr('ops4.vert_synergy'):tr('ops4.vert_inactive')}</span>
    </div>
    <p class="hub-meta">${v.active?tr('ops4.vert_active_desc',{off:pct(v.offloadPct),qoe:v.qoeBonus}):tr('ops4.vert_inactive_desc')}</p>
    ${hubKv(tr('ops4.vert_eyeballs'),String(v.bbCities))}
    ${hubKv(tr('ops4.vert_content'),String(v.contentUnits))}
    ${v.active?hubKv(tr('ops4.vert_offload'),'−'+pct(v.offloadPct)+' · +'+v.qoeBonus+' QoE'):''}
    ${v.antitrust?`<p class="why" style="margin-top:4px">⚖️ ${tr('ops4.vert_friction_note',{pct:pct(v.surcharge)})}</p>`:''}
  </section>`;
}

/* === 5. Staff Weekly Digest Reports (#503) === */
function staffDigestOn(){
  return typeof pref==='function'?pref('staffDigest'):true;
}

function staffDigestAdd(dept,summary,spend=0){
  if(!S)return;
  const w=Math.floor((S.day||0)/7);
  if(!S.staffWk||S.staffWk.w!==w)S.staffWk={w,n:0,spend:0,by:{},last:S.staffWk&&S.staffWk.last||null};
  S.staffWk.n++;
  S.staffWk.spend+=Math.round(spend||0);
  const b=S.staffWk.by[dept]||(S.staffWk.by[dept]={n:0,sample:[]});
  b.n++;
  if(summary&&b.sample.length<3&&!b.sample.includes(summary))b.sample.push(String(summary).slice(0,80));
}

function staffDigestDay(d){
  if(!S||pzOn())return;
  const w=Math.floor(d/7);
  if(!S.staffWk){S.staffWk={w,n:0,spend:0,by:{},last:null};return;}
  if(S.staffWk.w===w)return;
  const prev=S.staffWk;
  if(prev.n>0&&staffDigestOn()){
    const parts=Object.entries(prev.by||{}).map(([k,v])=>`${k}×${v.n}`);
    const line=tr('ops4.digest_line',{n:prev.n,parts:parts.join(' · '),spend:prev.spend?fmt$(prev.spend):tr('common.none')});
    logNote(`<b>📋 ${esc(tr('ops4.digest_title'))}</b> ${esc(line)}`,'',[],{a:'ops'});
    S.staffWk={w,n:0,spend:0,by:{},last:{w:prev.w,n:prev.n,spend:prev.spend,line}};
  }else{
    S.staffWk={w,n:0,spend:0,by:{},last:prev.last||null};
  }
}

function staffDigestHtml(){
  if(!S||!S.staffWk)return '';
  const cur=S.staffWk,last=cur.last;
  if(!cur.n&&!last)return '';
  return `<div class="panel2" style="margin-top:8px"><div class="kv"><span>📋 ${tr('ops4.digest_title')}</span><b>${cur.n?tr('ops4.digest_this_wk',{n:cur.n}):tr('ops4.digest_quiet')}</b></div>${last?`<div class="meta">${esc(last.line)}</div>`:''}</div>`;
}

/* === 6. War Room Multi-POP Anycast Scrubber Helpers (#643) === */
function wrScrubsOf(f){
  if(!f||!f.x)return [];
  if(Array.isArray(f.x.scs)&&f.x.scs.length)return f.x.scs;
  return f.x.sc?[f.x.sc]:[];
}

function wrActiveScrubs(f){
  const all=wrScrubsOf(f);
  if(!all.length)return [];
  if(Array.isArray(f.scOn)&&f.scOn.length){
    const hit=all.filter(s=>f.scOn.includes(s.c));
    if(hit.length)return hit;
  }
  return [all[0]];
}

function wrAnycastHtml(f){
  const all=wrScrubsOf(f);
  if(all.length<2)return '';
  const on=new Set(wrActiveScrubs(f).map(s=>s.c));
  const totG=all.filter(s=>on.has(s.c)).reduce((a,s)=>a+s.g,0);
  const allOn=on.size===all.length;
  return `<div class="v23-anycast">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
      <b>🌐 ${tr('ops4.anycast_title')}</b>
      <span class="meta">${tr('ops4.anycast_pool',{n:on.size,tot:all.length,cap:fmtG(totG)})}</span>
    </div>
    <div class="wrchips" style="margin-top:4px">
      ${all.map(s=>`<button class="wrchip${on.has(s.c)?' on':''}" data-act="wrAnycast" data-args="${esc(JSON.stringify({id:f.id,city:s.c}))}" aria-pressed="${on.has(s.c)}">${esc(wrCityNm(s.c))} <small>${fmtG(s.g)}</small></button>`).join('')}
      ${btn(allOn?tr('ops4.anycast_primary'):tr('ops4.anycast_all'),'wrAnycast',{id:f.id,all:allOn?0:1},allOn?'ghost sm':'pink sm')}
    </div>
  </div>`;
}
