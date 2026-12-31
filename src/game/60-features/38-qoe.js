/* ---------- Unified User Experience (QoE, 0-100) ----------
   Combines four measurable dimensions for every active POP and network-wide:
   1. Reachability & Delivery (35%): internet reach, served bandwidth ratio, packet loss / GFW / evening congestion
   2. Carrier Interconnect & Peering (25%): direct peering/cache ratio, T1/T2 regional peering quality, absence of detours
   3. Latency (25%): backhaul + CDN handoff latency (R.latF) and carrier peering detour RTT
   4. Stability (15%): POP uptime, DDoS, router headroom, link cuts/degradation, port saturation
   Gameplay effect:
   - Normal mode: mild broadband growth bonus/drag (0.85x..1.12x) and mild B2B mood drift
   - Real economics: carrier interconnect penalty also feeds into reputation ceiling (repAim) */
const QOE_W={reach:0.35,peer:0.25,lat:0.25,stab:0.15};
function qoeGrade(s){return s>=90?'A+':s>=82?'A':s>=72?'B':s>=58?'C':'D';}
function qoeCol(s){return s>=80?'var(--eye)':s>=62?'var(--warn)':'var(--bad)';}
function qoeBarCls(s){return s>=80?'me':s>=62?'warn':'bad';}
// Compute per-city and network-wide QoE from routing output R2 (pure JS, route-worker safe).
function computeQoe(R2){
  const pops=Object.keys(S.pops||{});
  if(!pops.length){R2.qoe={score:100,reach:100,peer:100,lat:100,stab:100,grade:'A+'};R2.qoeCity={};R2.icIssues=[];return;}
  const NC=CITIES.length,flc=R2.flc,graph=routeCones();
  const dirG=new Float64Array(NC),trG=new Float64Array(NC),icBadG=new Float64Array(NC),icRttSum=new Float64Array(NC),icPenW=new Float64Array(NC),qShortSum=new Float64Array(NC);
  const issueMap=new Map(),cityTopIssue=new Array(NC);
  // Pre-cache carrier quality and interconnect arrays per transit exit index
  if(flc&&flc.NF>0){
    const {NF,FCI,FNJ,FGT,FGI,FGP,FGH,FTI,E}=flc;
    const eIc=new Array(E.length),eRegQ=new Float64Array(E.length).fill(1);
    for(let k=0;k<E.length;k++){
      const e=E[k];
      if(e&&e.k==='t'){eIc[k]=icArrays(e.city,e.net,graph);eRegQ[k]=carrierRegQuality(e.net,e.city);}
    }
    for(let i=0;i<NF;i++){
      const ci=FCI[i],j=FNJ[i],gt=FGT[i],gp=FGI[i]+FGP[i]+FGH[i];
      if(gp>0)dirG[ci]+=gp;
      if(gt>0){
        trG[ci]+=gt;
        const ti=FTI[i];
        if(ti>=0){
          const e=E[ti],ic=eIc[ti];
          qShortSum[ci]+=gt*(1-eRegQ[ti]);
          if(ic&&ic.kind[j]>0){
            const rtt=ic.ms[j]*2,sev=ic.kind[j]===1?Math.min(1,0.45+rtt/260):Math.min(1,0.35+ic.loss[j]*8);
            icBadG[ci]+=gt;icRttSum[ci]+=gt*rtt;icPenW[ci]+=gt*sev;
            const info=ic.info?ic.info[j]:carrierIcBetween(e.net,NET_IDS[j],e.city,graph);
            if(info){
              const ik=e.city+'|'+e.net+'|'+info.key;
              let rec=issueMap.get(ik);
              if(!rec)issueMap.set(ik,rec={city:e.city,carrier:e.net,peer:info.peer,via:info.via,kind:info.kind,ms:info.ms*2,loss:info.loss,key:info.key,g:0});
              rec.g+=gt;
              const ct=cityTopIssue[ci];
              if(!ct||rec.g>ct.g)cityTopIssue[ci]=rec;
            }
          }
        }
      }
    }
  }
  // Add cached traffic per city into directG (approx from R2.useCache)
  for(const x of S.caches){const u=(R2.useCache&&R2.useCache[x.id])||0;if(u>0&&CIDX[x.city]!==undefined)dirG[CIDX[x.city]]+=u;}
  const lBadByCi=new Int32Array(NC),tPenByCi=new Int32Array(NC),tQSumByCi=new Float64Array(NC),tQCntByCi=new Int32Array(NC);
  for(const l of S.links)if(l.cut>S.day||l.deg>S.day){
    const ai=CIDX[l.a],bi=CIDX[l.b];
    if(ai!==undefined)lBadByCi[ai]+=12;
    if(bi!==undefined&&bi!==ai)lBadByCi[bi]+=12;
  }
  for(const t of S.transit){
    const ci=CIDX[t.city];if(ci===undefined)continue;
    if(t.down>S.day)tPenByCi[ci]+=18;
    else{
      const cp=lagCap(PORT[t.tier].g,t.n);
      if(cp>0&&(R2.useT[t.id]||0)/cp>=0.95)tPenByCi[ci]+=12;
      tQSumByCi[ci]+=1-carrierRegQuality(t.net,t.city);
      tQCntByCi[ci]++;
    }
  }
  const vp=typeof verticalProfile==='function'?verticalProfile(S,R2):null;
  const vCities=vp&&vp.active&&typeof verticalContentCities==='function'?verticalContentCities(S):null;
  const rSolo=scnRule('local')?1:clamp(R2.reach||0,0,1);
  const ddosCities=new Set(ddosAll().map(a=>a.city));
  const qoeCity={};
  let wSum=0,sSum=0,rSum=0,pSum=0,lSum=0,stSum=0;
  for(const c of pops){
    const ci=CIDX[c],up=popUp(c)&&!(R2.untethered&&R2.untethered[c]);
    const dem=R2.cityDem[c]||0,srv=R2.citySrv[c]||0;
    const deliv=dem>1e-6?clamp(srv/dem,0,1):(up?1:0);
    const eve=(R2.eve&&R2.eve[c])||0,wr=dem>1e-6&&R2.wrLoss&&R2.wrLoss[c]?clamp(R2.wrLoss[c]/dem,0,0.5):0;
    const reach=up?Math.round(clamp((0.30*rSolo+0.70*deliv)*(1-0.5*eve-wr)*100,0,100)):0;
    const totFlow=dirG[ci]+trG[ci];
    const peerRatio=totFlow>1e-6?clamp(dirG[ci]/totFlow,0,1):(R2.peerShare||0);
    const icShare=totFlow>1e-6?clamp(icPenW[ci]/totFlow,0,0.6):0;
    const qShort=totFlow>1e-6?clamp(qShortSum[ci]/totFlow,0,0.5):0;
    // Also factor transit port regional quality even before high traffic
    const portQPen=totFlow<=1e-6&&tQCntByCi[ci]>0?tQSumByCi[ci]/tQCntByCi[ci]*0.6:0;
    const peer=up?Math.round(clamp(62+38*peerRatio-62*icShare-26*(qShort+portQPen),0,100)):0;
    const avgIcRtt=totFlow>1e-6?icRttSum[ci]/totFlow:0;
    const lf=R2.latF&&R2.latF[c]!==undefined?R2.latF[c]:1;
    // In realEco(), hoArrays already folded carrier IC into lf; in normal mode add smooth RTT drag
    const icLatDrag=realEco()?0:clamp(avgIcRtt/380,0,0.32);
    const lat=up?Math.round(clamp((lf-icLatDrag)*100,0,100)):0;
    let stab=up?100:0;
    if(up){
      if(ddosCities.has(c))stab-=28;
      const nl=R2.nodeLoad[c]||0,nc=R2.nodeCap[c]||1;
      if(nl>=nc*0.95)stab-=24;else if(nl>=nc*0.85)stab-=10;
      stab-=Math.min(28,lBadByCi[ci]);
      stab-=tPenByCi[ci];
      stab=Math.round(clamp(stab,0,100));
    }
    const vBonus=vp&&typeof qoeVerticalBonus==='function'?qoeVerticalBonus(c,vp,vCities):0;
    const score=up?Math.round(clamp(QOE_W.reach*reach+QOE_W.peer*peer+QOE_W.lat*lat+QOE_W.stab*stab+vBonus,0,100)):0;
    const icCapPenalty=clamp(icShare*0.14,0,0.10);
    qoeCity[c]={score,grade:qoeGrade(score),reach,peer,lat,stab,peerRatio,icG:+icBadG[ci].toFixed(2),avgIcRtt:Math.round(avgIcRtt),icCapPenalty,topIssue:cityTopIssue[ci]||null};
    const w=Math.max(1,dem);
    wSum+=w;sSum+=score*w;rSum+=reach*w;pSum+=peer*w;lSum+=lat*w;stSum+=stab*w;
  }
  const score=wSum>0?Math.round(sSum/wSum):100;
  R2.qoe={score,grade:qoeGrade(score),reach:Math.round(rSum/wSum),peer:Math.round(pSum/wSum),lat:Math.round(lSum/wSum),stab:Math.round(stSum/wSum)};
  R2.qoeCity=qoeCity;
  R2.icIssues=[...issueMap.values()].filter(x=>x.g>=0.05).sort((a,b)=>b.g-a.g).slice(0,12);
}
// Gameplay hooks (Answer A2): mild effect in Normal mode; reputation ceiling drag in Real Economics.
function qoeGrowthMul(c){
  if(!S||pzOn()||S.scn||realEco()||!R||!R.qoeCity||!R.qoeCity[c])return 1;
  const q=R.qoeCity[c].score;
  if(q>=85)return 1+(q-85)*0.008; // up to 1.12x
  if(q<70)return Math.max(0.85,1-(70-q)*0.004); // down to 0.85x
  return 1;
}
function qoeMoodDelta(c){
  if(!S||pzOn()||S.scn||realEco()||!R||!R.qoeCity||!R.qoeCity[c])return 0;
  const q=R.qoeCity[c].score;
  return q>=86?0.35:q<55?-0.35:0;
}
function qoeIcRepDrag(c){
  if(!realEco()||!R||!R.qoeCity||!R.qoeCity[c])return 0;
  return R.qoeCity[c].icCapPenalty||0;
}
// UI snippets for City Panel, Left NOC tab, and NOC Dashboard Overview.
function qoeFactHtml(c){
  const q=R&&R.qoeCity&&R.qoeCity[c];if(!q||pzOn())return '';
  const cls=q.score>=80?'mine':q.score>=62?'':'bad';
  return `<span class="fact ${cls}" title="${esc(tr('terms.qoe'))} ${esc(tr('qoe.tip',{r:q.reach,p:q.peer,l:q.lat,s:q.stab}))}">✨ QoE ${q.score} (${q.grade})</span>`;
}
function qoeIssueLine(x){
  return x.kind==='detour'?tr('ic.issue_detour',{carrier:netName(x.carrier),peer:netName(x.peer),via:cityName(x.via),ms:Math.round(x.ms),g:fmtG(x.g)})
    :tr('ic.issue_congested',{carrier:netName(x.carrier),peer:netName(x.peer),p:Math.round(x.loss*100),g:fmtG(x.g)});
}
function qoeCityCardHtml(c){
  const q=R&&R.qoeCity&&R.qoeCity[c];if(!q||pzOn())return '';
  const sub=(l,v)=>`<div class="kv"><span>${l}</span><b>${v}/100</b></div><div class="bar ${qoeBarCls(v)}"><i style="width:${v}%"></i></div>`;
  const iss=(R.icIssues||[]).filter(x=>x.city===c).slice(0,2);
  return `<section><h3>✨ ${tr('qoe.title')} <span class="tag ${q.score>=80?'open':q.score>=62?'selective':'restrictive'}">${q.score} · ${q.grade}</span></h3>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 12px">
      <div>${sub(tr('qoe.reach'),q.reach)}</div>
      <div>${sub(tr('qoe.peer'),q.peer)}</div>
      <div>${sub(tr('qoe.lat'),q.lat)}</div>
      <div>${sub(tr('qoe.stab'),q.stab)}</div>
    </div>
    ${iss.length?iss.map(x=>`<p class="why" style="margin:6px 0 0">⚠️ ${esc(qoeIssueLine(x))}</p>`).join(''):`<p class="note" style="margin:6px 0 0">${realEco()?tr('qoe.note_eco'):tr('qoe.note_normal')}</p>`}
  </section>`;
}
function qoeNocIssuesHtml(){
  const iss=(R&&R.icIssues)||[];if(!iss.length)return '';
  return `<h3 style="font-size:15px;margin:6px 0 4px">🔀 ${tr('ic.noc_title')} <span class="meta">${iss.length}</span></h3>`+
    iss.slice(0,5).map(x=>`<div class="row"><div class="grow"><div class="nm">${esc(cityName(x.city))} · ${esc(netName(x.carrier))} ↔ ${esc(netName(x.peer))}</div><div class="meta">${esc(qoeIssueLine(x))}</div></div>${deskExitButton(x.city,x.carrier)}</div>`).join('');
}
