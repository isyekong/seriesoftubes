/* ---------- v2.3 Commercial QoL Suite (#425, #426, #427, #398, #399, #119, #377, #386) ----------
   Tier 1 transition impact previews & 1-click missing T1 peering, one-stop Fabric VXC bundling,
   parallel wave corridor batch operations, router fleet value audit & bulk swap, and multiplayer
   player-transit visibility. */

/* === 1. Tier 1 Transition Suite (#425, #426, #427) === */
// Isolated routing trial removing specific transit port ids (or all S.transit when ids is null).
function transitTrial(ids){
  if(!S||!R)return null;
  const rm=ids?S.transit.filter(t=>ids.includes(t.id)):S.transit.slice();
  if(!rm.length)return null;
  const save=S,live=R,hot=UI.hotMap,cache=TE_CACHE,gen=RW.gen;
  const rmSet=new Set(rm.map(t=>t.id));
  const monthlySave=rm.reduce((a,t)=>a+transitMo(t,(live.p95&&live.p95[t.id])||0),0);
  const etfTotal=rm.reduce((a,t)=>a+etfT(t),0);
  const reachBefore=live.reach||0;
  try{
    S=JSON.parse(JSON.stringify(save));
    S.transit=S.transit.filter(t=>!rmSet.has(t.id));
    compute();
    const reachAfter=R.reach||0;
    const lostNets=[];
    for(const n of NETS){
      if(n.fed)continue;
      if((live.reachable&&live.reachable[n.id])&&!(R.reachable&&R.reachable[n.id])){
        lostNets.push({id:n.id,share:NSH[n.id]||0,dem:(live.demTo&&live.demTo[n.id])||0});
      }
    }
    lostNets.sort((a,b)=>b.dem-a.dem||b.share-a.share);
    const affectedPops=[];
    for(const c in S.pops){
      const b0=(live.citySrv&&live.citySrv[c])||0,b1=(R.citySrv&&R.citySrv[c])||0;
      const drop=Math.max(0,b0-b1);
      if(drop>0.05)affectedPops.push({c,drop,before:b0,after:b1,sfAfter:sfOf(R,c)});
    }
    affectedPops.sort((a,b)=>b.drop-a.drop);
    const lostTwoup=[];
    const remUp=new Set(S.transit.map(t=>t.net)).size;
    if(remUp===1){
      for(const b of S.biz)if((b.reqs||[]).includes('twoup'))lostTwoup.push({id:b.id,name:bizName(b),city:b.city});
    }
    const lostG=affectedPops.reduce((a,x)=>a+x.drop,0);
    const safe=lostNets.length===0&&lostG<0.1&&lostTwoup.length===0&&reachAfter>=0.99;
    const independent=t1Independent(),cert=t1Service();
    const wouldBeTier1=!ids&&safe&&(t1Global()?t1Today()&&t1Held():isTier1());
    return {count:rm.length,ids:rm.map(t=>t.id),monthlySave,etfTotal,reachBefore,reachAfter,lostNets,affectedPops,lostTwoup,lostG,safe,wouldBeTier1,independent,cert};
  }finally{
    S=save;R=live;UI.hotMap=hot;TE_CACHE=cache;RW.gen=gen;
  }
}

function transitImpactModal(opts){
  const all=!!(opts&&opts.all);
  const tOne=!all&&opts&&opts.id?S.transit.find(x=>x.id===opts.id):null;
  if(!all&&!tOne)return;
  const v=transitTrial(all?null:[tOne.id]);
  if(!v)return;
  const title=all?tr('qol.ti_title_all',{n:v.count}):tr('qol.ti_title_one',{net:esc(netName(tOne.net)),city:esc(cityName(tOne.city))});
  const cls=v.safe?'inc-ok':v.lostNets.length||v.lostG>5?'inc-bad':'inc-warn';
  const verdict=v.wouldBeTier1?tr('qol.ti_verdict_t1'):v.safe?tr('qol.ti_verdict_safe'):tr('qol.ti_verdict_risk');
  let h=`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div><div class="eyebrow">${tr('qol.ti_eyebrow')}</div><h2 style="font-size:24px">${title}</h2></div><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div>`;
  h+=`<div class="inc v23-impact ${cls}"><div class="nm">${verdict}</div>`;
  h+=`<div class="kv"><span>${tr('qol.ti_monthly_save')}</span><b style="color:var(--eye)">+${tr('common.price_mo',{price:fmt$(v.monthlySave)})}</b></div>`;
  if(v.etfTotal>0)h+=`<div class="kv"><span>${tr('qol.ti_etf_total')}</span><b style="color:var(--bad)">−${fmt$(v.etfTotal)}</b></div>`;
  h+=`<div class="kv"><span>${tr('qol.ti_reach_delta')}</span><b>${reachPct(v.reachBefore)} → ${reachPct(v.reachAfter)}</b></div>`;
  h+=`<div class="kv"><span>${tr('qol.ti_traffic_loss')}</span><b${v.lostG>0.05?' style="color:var(--bad)"':''}>${v.lostG>0.05?'−'+fmtG(v.lostG):'0 Gbps'}</b></div></div>`;
  if(t1Global())h+='<p class="meta"><b>'+tr('cert.title')+' · '+(v.independent?tr('cert.pass'):tr('cert.onhold'))+'</b><br>'+t1QualityLabel(v.cert)+'<br>'+t1ScaleLabel(v.cert)+'<br>'+tr('cert.test_after')+'</p>';
  if(v.lostNets.length){
    h+=`<h4 class="sub4">${trn('qol.ti_lost_nets',v.lostNets.length)}</h4>`;
    h+=v.lostNets.slice(0,6).map(x=>`<div class="kv"><span>${esc(netName(x.id))}</span><b>${x.dem>0.01?fmtG(x.dem):pct(x.share)}</b></div>`).join('');
    if(v.lostNets.length>6)h+=`<p class="meta">${trn('qol.ti_more_nets',v.lostNets.length-6)}</p>`;
  }
  if(v.affectedPops.length){
    h+=`<h4 class="sub4">${tr('qol.ti_affected_pops')}</h4>`;
    h+=v.affectedPops.slice(0,6).map(x=>`<div class="kv"><span>${esc(cityName(x.c))}</span><b style="color:var(--bad)">−${fmtG(x.drop)} (${pct(x.sfAfter)})</b></div>`).join('');
  }
  if(v.lostTwoup.length){
    h+=`<p class="why">${trn('qol.ti_lost_twoup',v.lostTwoup.length,{list:v.lostTwoup.slice(0,3).map(x=>esc(x.name)).join(', ')})}</p>`;
  }
  const cantPay=v.etfTotal>0&&S.cash<v.etfTotal;
  const goBtn=all
    ?btn(tr('qol.ti_confirm_all',{n:v.count}),'cancelAllTransit',{ok:1},v.safe?'pink':'red',cantPay)
    :btn(tr('qol.ti_confirm_one'),'cancelTransit',{id:tOne.id,ok:1},v.safe?'pink':'red',cantPay);
  h+=`<div class="btns" style="margin-top:12px">${goBtn}${btn(tr('common.cancel'),'closeModal',{},'ghost')}</div>`;
  openModal(h,'link-check');
}

// Plan 1-click missing Tier 1 PNI orders (#427).
function t1PeerPlan(){
  if(!S||!R)return {orders:[],blocked:[],totalCost:0};
  const need=t1Need(),miss=need.filter(n=>t1Global()?!t1PniOk(n):!S.pni.some(p=>p.net===n.id&&pniOn(p)));
  const orders=[],blocked=[],usedExtra=new Map();
  let totalCost=0;
  for(const n of miss){
    const {needPops,needRegs}=t1PeerStatus(n);
    const existing=S.pni.filter(p=>p.net===n.id&&n.pops.includes(p.city)).map(p=>p.city);
    const cities=new Set(existing),regions=new Set(existing.map(t1Reg));
    if(t1Global()?cities.size>=needPops&&regions.size>=needRegs:existing.length)continue;
    const tier=Math.max(0,pniMin(n.id));
    const slotNeed=PORT_SLOT(tier);
    const shared=Object.keys(S.pops).filter(c=>n.pops.includes(c)&&popUp(c));
    if(!shared.length){blocked.push({net:n,why:tr('qol.t1_no_shared_pop')});continue;}
    let lastWhy='';
    for(const c of shared.sort((a,b)=>Number(regions.has(t1Reg(a)))-Number(regions.has(t1Reg(b)))||((R.cityDem&&R.cityDem[b])||0)-((R.cityDem&&R.cityDem[a])||0))){
      if(cities.has(c)||regions.has(t1Reg(c))&&cities.size+1>=needPops&&regions.size<needRegs)continue;
      const chk=peerOk(n.id,'pni',c);
      if(!chk.ok){lastWhy=chk.why;continue;}
      if(!portOk(c,tier)){lastWhy=tr('actions.your_router_can_t_take_a',{port:PORT[tier].n});continue;}
      const ex=usedExtra.get(c)||0;
      if(portsUsed(c)+ex+slotNeed>portsMax(c)+1e-9){lastWhy=tr('city_panel.every_port_is_taken_add_a');continue;}
      const cost=Math.round(1500+PORT[tier].setup/2);
      orders.push({net:n,city:c,tier,cost,slotNeed});
      usedExtra.set(c,ex+slotNeed);totalCost+=cost;
      cities.add(c);regions.add(t1Reg(c));
      if(!t1Global()||cities.size>=needPops&&regions.size>=needRegs)break;
    }
    if(!cities.size||t1Global()&&(cities.size<needPops||regions.size<needRegs))blocked.push({net:n,why:lastWhy||tr('qol.t1_not_eligible')});
  }
  return {orders,blocked,totalCost};
}

/* === 2. One-Stop Fabric Virtual Circuits (#398, #399) === */
// Smallest NNI port tier at city c that fits at least g Gbps (returns -1 if router cannot take any fitting tier).
function nniFitTier(c,g){
  for(let i=0;i<NNI.length;i++)if(portShown(i)&&NNI[i].g>=g&&portOk(c,i))return i;
  return -1;
}
// Shared fabrics that can connect a -> b (b must be on fabric; if no POP in b, b must have an IX).
function sharedFabrics(a,b){
  if(!S||!S.pops[a]||modeOn('autarky')||osOnly(a)||osOnly(b))return [];
  const remote=!S.pops[b];
  if(remote&&!CITY[b].ix)return [];
  return FABS.filter(f=>f.cities.includes(a)&&f.cities.includes(b));
}
// Quote a 1-click "Port(s) + VXC" bundle from POP a to b over fabric prov at VXC tier t.
function vxcBundleQuote(a,b,prov,t){
  const V=VXC[t],f=FAB[prov];
  if(!V||!f||!S.pops[a]||!f.cities.includes(a)||!f.cities.includes(b)||noTalk(a,b))return {ok:false,why:tr('common.not_happening')};
  const remote=!S.pops[b];
  if(remote&&!CITY[b].ix)return {ok:false,why:tr('common.not_happening')};
  const km=linkKm(a,b),sub=isSub(a,b),vMo=vxcMo(km,sub,t),g=V.g;
  const checkEnd=c=>{
    const pt=nniPort(c,prov);
    if(pt){
      const free=nniCap(pt)-nniUsed(c,prov);
      if(free+1e-9>=g)return {ok:true,act:'have',free,setup:0,addMo:0};
      const n=pt.n||1;
      for(let i=pt.tier+1;i<NNI.length;i++){
        if(!portShown(i)||!portOk(c,i))continue;
        if(lagCap(NNI[i].g,n)-nniUsed(c,prov)+1e-9>=g){
          const slots=(PORT_SLOT(i)-PORT_SLOT(pt.tier))*n;
          if(portsUsed(c)+slots<=portsMax(c)+1e-9)return {ok:true,act:'up',tier:i,setup:NNI[i].mo*n,addMo:(NNI[i].mo-NNI[pt.tier].mo)*n,free};
        }
      }
      if(n<LAG_MAX&&portOk(c,pt.tier)&&lagCap(NNI[pt.tier].g,n+1)-nniUsed(c,prov)+1e-9>=g&&portsUsed(c)+PORT_SLOT(pt.tier)<=portsMax(c)+1e-9){
        return {ok:true,act:'lag',tier:pt.tier,setup:NNI[pt.tier].mo,addMo:NNI[pt.tier].mo,free};
      }
      return {ok:false,why:tr('links.fabric_port_in_city_is_full',{city:cityName(c)}),free};
    }
    const ti=nniFitTier(c,g);
    if(ti<0)return {ok:false,why:tr('qol.fab_router_small',{city:cityName(c),g:V.n}),free:0};
    if(portsUsed(c)+PORT_SLOT(ti)>portsMax(c)+1e-9)return {ok:false,why:tr('qol.fab_no_router_ports',{city:cityName(c)}),free:0};
    return {ok:true,act:'buy',tier:ti,setup:NNI[ti].mo,addMo:NNI[ti].mo,free:0};
  };
  const endA=checkEnd(a);
  if(!endA.ok)return {ok:false,why:endA.why,endA};
  const endB=remote?{ok:true,act:'remote',free:1e9,setup:0,addMo:0}:checkEnd(b);
  if(!endB.ok)return {ok:false,why:endB.why,endA,endB};
  const portSetup=endA.setup+endB.setup,portMo=endA.addMo+endB.addMo;
  const totalNow=vMo+portSetup,totalMo=vMo+portMo;
  return {ok:true,endA,endB,vMo,portSetup,portMo,totalNow,totalMo,km,sub,remote,needsPort:endA.act!=='have'||(!remote&&endB.act!=='have')};
}

function vxcLinkBody(a,b){
  const fabs=sharedFabrics(a,b);
  if(!fabs.length)return `<p class="empty" style="margin-top:10px">${tr('qol.fab_none_between',{a:esc(cityName(a)),b:esc(cityName(b))})}</p>`;
  const remote=!S.pops[b];
  let h=`<p class="lead" style="margin-top:8px">${tr('qol.fab_tab_lead')}</p>`;
  if(remote)h+=`<p class="note">${tr('fiber_modals.remote_peering_at_ix_discouraged',{ix:esc(CITY[b].ix)})}</p>`;
  for(const f of fabs){
    const pa=nniPort(a,f.id),pb=remote?null:nniPort(b,f.id);
    const fa=pa?Math.max(0,nniCap(pa)-nniUsed(a,f.id)):0,fb=pb?Math.max(0,nniCap(pb)-nniUsed(b,f.id)):0;
    const statusOf=(c,pt,fr,rem)=>rem?tr('qol.fab_remote_ix',{ix:esc(CITY[c].ix)}):pt?tr('qol.fab_port_ready',{city:esc(cityName(c)),port:lagName(pt.tier,pt.n),free:fmtG(fr)}):tr('qol.fab_port_missing',{city:esc(cityName(c))});
    h+=`<div class="panel2 v23-fabcard"><div class="row" style="border:0;padding:0"><span class="logo" style="--c:${f.col}">${initials(f)}</span><div class="grow"><div class="nm">${esc(f.name)}</div><div class="meta">${statusOf(a,pa,fa,false)} · ${statusOf(b,pb,fb,remote)}</div></div></div>`;
    h+=`<div class="tiers" style="margin-top:8px">`;
    for(let t=0;t<VXC.length;t++){
      const V=VXC[t],q=vxcBundleQuote(a,b,f.id,t);
      const act=q.ok&&!q.needsPort?'buyVxc':'buyVxcBundle';
      const args=JSON.stringify({a,b,prov:f.id,t});
      const subTxt=!q.ok?esc(q.why):q.needsPort?tr('qol.fab_bundle_sub',{now:fmt$(q.totalNow),mo:fmt$(q.totalMo)}):tr('qol.fab_instant_sub');
      const badge=q.ok&&q.needsPort?` <span class="tag st">${tr('qol.fab_plus_port')}</span>`:'';
      h+=`<button class="tierbtn" data-act="${act}" data-args='${args}'${!q.ok||S.cash<q.totalNow?' disabled':''}><span class="sz">${V.n}${badge}</span><span class="grow meta">${subTxt}</span><span class="pr num">${tr('common.price_mo',{price:fmt$(q.ok?q.totalMo:vxcMo(linkKm(a,b),isSub(a,b),t))})}</span></button>`;
    }
    h+=`</div></div>`;
  }
  return h;
}

/* === 3. Parallel Waves Corridor Batch Operations (#119) === */
function corridorWaveInfo(a,b){
  const ws=pairLinks(a,b).filter(x=>x.kind==='wave'&&!fedWaveDeal(x));
  if(ws.length<2)return null;
  let nextTier=-1,upList=[],upCost=0,upDelta=0;
  for(let ti=1;ti<LT.length;ti++){
    if(!waveShown(ti))continue;
    const cand=ws.filter(w=>w.tier<ti&&!subWaveWhy(ti,w.km,w.sub)&&!soldOut(w.a,w.b,ti,w.cable,w.cnProv)&&waveOk(w.a,w.b,ti));
    if(cand.length){
      nextTier=ti;upList=cand;
      upCost=cand.reduce((s,w)=>s+waveQuote(w,ti).mo,0);
      upDelta=cand.reduce((s,w)=>s+(waveQuote(w,ti).mo-w.mo),0);
      break;
    }
  }
  return {ws,nextTier,upList,upCost,upDelta};
}

function corridorWaveBar(l){
  if(!l||l.kind!=='wave'||fedWaveDeal(l)||modeOn('autarky'))return '';
  const info=corridorWaveInfo(l.a,l.b);
  if(!info)return '';
  const others=info.ws.filter(w=>w.id!==l.id);
  const rmSave=others.reduce((s,w)=>s+w.mo,0),rmEtf=others.reduce((s,w)=>s+etfL(w),0);
  const rmKey='brm:'+edgeKey(l)+':'+l.id;
  let h=`<div class="v23-corridor"><div class="meta"><b>${tr('qol.corr_title',{n:info.ws.length})}</b></div><div class="btns">`;
  if(info.nextTier>=0){
    h+=btn(tr('qol.corr_up_all',{n:info.upList.length,wave:LT[info.nextTier].n,cost:fmt$(info.upCost)}),'batchUpWaves',{a:l.a,b:l.b,tier:info.nextTier},'sm',S.cash<info.upCost);
  }
  if(others.length){
    const soleDiverse=info.ws.length===2&&!sameTrench(others[0],l);
    if(soleDiverse){
      h+=`<span class="tag open" title="${esc(tr('ux.corr_diverse_tip'))}">🛡️ ${tr('ux.corr_diverse_tag')}</span>`;
    }else{
      const armed=UI.confirm===rmKey;
      const lbl=armed?etfSure(rmEtf,tr('qol.corr_rm_confirm',{n:others.length,save:fmt$(rmSave)})):tr('qol.corr_rm_others',{n:others.length,save:fmt$(rmSave)});
      h+=btn(lbl,'batchRmWaves',{a:l.a,b:l.b,keep:l.id,ok:armed?1:0},armed?'red sm':'ghost sm',armed&&rmEtf>0&&S.cash<rmEtf);
    }
  }
  h+=`</div></div>`;
  return h;
}

/* === 4. Router Hardware Value Audit & Fleet Bulk-Swap (#377) === */
// 36-month amortized monthly TCO and Gbps per $1,000/mo efficiency score.
function rtrAudit(g){
  const G=RG[g];
  if(!G)return null;
  const fullTco=i=>{
    const R0=RG[i];
    const mo=typeof routerMo==='function'?routerMo(i):(ROUTER_MO+R0.mo);
    const up=typeof routerCost==='function'?routerCost(i,1,0):(ROUTER_COST+R0.cost);
    return Math.max(1,mo+up/36);
  };
  const tco=fullTco(g);
  const gbpsPerK=Math.round(G.cap/(tco/1000));
  const cands=[];
  for(let i=0;i<RG.length;i++){
    if(i===g||!rgOpen(i)||!rgSup(i))continue;
    const N=RG[i];
    if(N.cls<G.cls||N.cap<G.cap)continue;
    const ntco=fullTco(i),ngpk=Math.round(N.cap/(ntco/1000));
    const better=(!rgSup(g))||(!rgNew(g)&&rgNew(i))||(ngpk>gbpsPerK*1.12)||(N.cls===G.cls+1&&N.cap>G.cap)||(N.cls>G.cls&&ngpk>=gbpsPerK*0.9);
    if(better)cands.push({g:i,ngpk,ntco,cls:N.cls});
  }
  cands.sort((a,b)=>(a.cls===G.cls?0:a.cls===G.cls+1?1:2)-(b.cls===G.cls?0:b.cls===G.cls+1?1:2)||b.ngpk-a.ngpk);
  return {tco:Math.round(tco),gbpsPerK,bestAlt:cands[0]||null};
}

function fleetSwapPlan(fromG,toG,incSingle=false){
  if(!S||!RG[fromG]||!RG[toG]||fromG===toG||!rgOpen(toG))return null;
  const pops=Object.keys(S.pops).filter(c=>(S.pops[c].rgen||0)===fromG);
  const eligible=[],singleLive=[],blocked=[];
  let shLeft=shelfN(toG),totalNet=0,moDelta=0,capDelta=0,totalR=0;
  for(const c of pops){
    const p=S.pops[c],rt=p.routers||1;
    if(p.rupDay===S.day){blocked.push({c,why:tr('city_panel.new_routers_went_in_today_the')});continue;}
    const fitWhy=modelFits(c,toG);
    if(fitWhy){blocked.push({c,why:fitWhy});continue;}
    const isSingle=rt===1&&!popIdle(c);
    if(isSingle&&!incSingle){singleLive.push(c);continue;}
    const keep=S.rkeep&&!pzOn(),back=keep?0:popResale(p),sh=Math.min(shLeft,rt);
    shLeft-=sh;
    const gross=swapBuy(c,toG,0,sh);
    const net=gross-back;
    eligible.push({c,rt,net,isSingle});
    totalNet+=net;
    moDelta+=(RG[toG].mo-RG[fromG].mo)*rt;
    capDelta+=(RG[toG].cap-RG[fromG].cap)*rt;
    totalR+=rt;
  }
  return {fromG,toG,incSingle,eligible,singleLive,blocked,totalNet,moDelta,capDelta,totalR};
}

function fleetSwapModal(fromG,toG,incSingle=false){
  const plan=fleetSwapPlan(fromG,toG,incSingle);
  if(!plan)return;
  const F=RG[fromG],T=RG[toG],aF=rtrAudit(fromG),aT=rtrAudit(toG);
  const moSign=plan.moDelta>=0?'+':'−';
  const needCash=Math.max(0,plan.totalNet);
  let h=`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div><div class="eyebrow">${tr('qol.rtr_audit_title')}</div><h2 style="font-size:24px">${esc(F.n)} → ${esc(T.n)}</h2></div><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div>`;
  h+=`<div class="kv"><span>${tr('qol.rtr_eff_compare')}</span><b>${aF.gbpsPerK} → ${aT.gbpsPerK} Gbps/$k·mo</b></div>`;
  h+=`<div class="kv"><span>${tr('qol.rtr_pops_count')}</span><b>${tr('qol.rtr_pops_val',{pops:plan.eligible.length,routers:plan.totalR})}</b></div>`;
  h+=`<div class="kv"><span>${tr('qol.rtr_net_capex')}</span><b>${plan.totalNet<0?'+'+fmt$(-plan.totalNet):fmt$(plan.totalNet)}</b></div>`;
  h+=`<div class="kv"><span>${tr('qol.rtr_mo_delta')}</span><b>${moSign}${tr('common.price_mo',{price:fmt$(Math.abs(plan.moDelta))})}</b></div>`;
  h+=`<div class="kv"><span>${tr('qol.rtr_cap_gain')}</span><b style="color:var(--eye)">+${fmtG(plan.capDelta)}</b></div>`;
  if(plan.singleLive.length&&!incSingle){
    h+=`<p class="note">${trn('qol.rtr_single_skipped',plan.singleLive.length)} ${btn(tr('qol.rtr_include_single'),'bulkSwapModel',{from:fromG,to:toG,incSingle:1},'ghost sm')}</p>`;
  }else if(incSingle&&plan.eligible.some(x=>x.isSingle)){
    h+=`<p class="why">${tr('qol.rtr_single_warn')}</p>`;
  }
  if(plan.blocked.length){
    h+=`<p class="meta">${trn('qol.rtr_blocked_n',plan.blocked.length,{cities:plan.blocked.slice(0,4).map(x=>cityName(x.c)).join(', ')})}</p>`;
  }
  h+=`<div class="btns" style="margin-top:12px">${btn(tr('qol.rtr_confirm_swap',{n:plan.eligible.length}),'bulkSwapModel',{from:fromG,to:toG,incSingle:incSingle?1:0,ok:1},'pink',!plan.eligible.length||S.cash<needCash)}${btn(tr('common.cancel'),'closeModal',{},'ghost')}</div>`;
  openModal(h);
}

/* === 5. Multiplayer Player-Transit Visibility (#386) === */
function fedCityTransitHtml(c){
  if(!S||!S.fed||!S.fed.on)return '';
  const deals=(S.fed.deals||[]).filter(d=>d.deal==='transit'&&d.role==='buy'&&d.st==='run'&&d.terms&&Array.isArray(d.terms.at)&&d.terms.at.includes(c));
  const sellers=(S.fedn&&S.fedn.nets||[]).filter(s=>{
    if(!s.pops||!s.pops.includes(c))return false;
    const a=FEDN.ann&&FEDN.ann.get(s.k),B=a&&a.rec&&a.rec.body;
    return !!(B&&B.rates&&B.rates.transit&&!deals.some(d=>d.key===s.k));
  });
  if(!deals.length&&!sellers.length)return '';
  let h=`<section class="v23-fedtx"><h3>🌐 ${tr('qol.fed_tx_city_title')}</h3>`;
  for(const d of deals){
    const n=fedNetOf(d.key),nm=n?n.name:d.name||d.key.slice(0,8);
    const cap=(d.terms.mbps||1000)/1000,mo=Math.round(cap*(d.terms.perGbps||0));
    h+=`<div class="row"><div class="grow"><div class="nm">${esc(nm)} <span class="tag fp-d">${tr('qol.fed_tx_badge')}</span></div><div class="meta">${fmtG(cap)} · ${tr('common.price_mo',{price:fmt$(mo)})} · ${esc(fedDealState(d))}</div></div>${btn(tr('fedplay.deals'),'fpNet',{key:d.key,focus:'transit'},'ghost sm')}</div>`;
  }
  for(const s of sellers.slice(0,4)){
    const a=FEDN.ann.get(s.k),rt=a.rec.body.rates.transit;
    h+=`<div class="row"><div class="grow"><div class="nm">${esc(s.name)} <span class="meta">AS${s.asn}</span></div><div class="meta">${tr('fedplay.rate_transit',{price:fmt$(rt.perGbps),n:rt.term})}</div></div>${btn(tr('common.request'),'fpNet',{key:s.k,focus:'transit'},'sm')}</div>`;
  }
  h+=`</section>`;
  return h;
}

function fedConnTransitRows(){
  if(!S||!S.fed||!S.fed.on||!Array.isArray(S.fed.deals))return [];
  const out=[];
  for(const d of S.fed.deals){
    if(d.deal!=='transit'||d.role!=='buy'||d.st!=='run'||!d.terms)continue;
    const n=fedNetOf(d.key),nm=(n?n.name:d.name||d.key.slice(0,8));
    const cap=(d.terms.mbps||1000)/1000,mo=Math.round(cap*(d.terms.perGbps||0));
    const cities=Array.isArray(d.terms.at)&&d.terms.at.length?d.terms.at:[Object.keys(S.pops)[0]].filter(Boolean);
    for(const city of cities){
      if(!CITY[city])continue;
      out.push({k:'t',id:'fed:'+d.id+':'+city,fedKey:d.key,fedDeal:d.id,city,net:null,name:nm+' ('+tr('qol.fed_tx_badge')+')',port:fmtG(cap),cap,use:0,mo:Math.round(mo/cities.length),down:false,low:false,note:fedDealState(d),mine:false});
    }
  }
  return out;
}
