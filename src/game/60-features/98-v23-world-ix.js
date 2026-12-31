/* ---------- Wave 3: Customer Physical Route Highlight (#60) & Self-Owned IX Remote Peering (#469) ---------- */

/* === 1. Main Map Customer Physical Route Highlighting (#60) === */
let CR_CACHE=null;

const custExitSketch=b=>!BIZ_T[b.type]?.l2&&!BIZ_T[b.type]?.fiber;
function custRouteInfo(bizId=UI&&UI.custRoute){
  if(!S||!R||!bizId)return null;
  const b=S.biz.find(x=>x.id===bizId);
  if(!b)return null;
  const nL=S.links.length;
  if(CR_CACHE&&CR_CACHE.S===S&&CR_CACHE.R===R&&CR_CACHE.id===bizId&&CR_CACHE.nL===nL)return CR_CACHE.v;
  const T=BIZ_T[b.type]||{};
  const linkIds=new Set(),edgeKeys=new Set(),cities=new Set();
  const endpoints=b.sites?b.sites.slice():b.city2?[b.city,b.city2]:[b.city];
  for(const c of endpoints)cities.add(c);
  let viaSky=false,pathNodes=null,latMs=null;

  if(T.fiber&&b.link){
    const l=S.links.find(x=>x.id===b.link);
    if(l){linkIds.add(l.id);edgeKeys.add(edgeKey(l));cities.add(l.a);cities.add(l.b);latMs=linkLat(l);}
  }else if(T.l2){
    const ek='l2:'+b.id;
    const sky=typeof pathSky==='function'?pathSky(b):null;
    if(sky){
      viaSky=true;
      for(const k of skyLegs(sky))edgeKeys.add(k);
    }
    if(R.efg){
      for(const l of S.links){
        if(linkDown(l))continue;
        const k=edgeKey(l);
        const m=R.efg[k];
        if(m&&m.get(ek)>0){linkIds.add(l.id);edgeKeys.add(k);cities.add(l.a);cities.add(l.b);}
      }
    }
    if(!b.sites&&b.city2&&typeof pathNow==='function'){
      const G=pinG();
      const p=pathNow(b,G);
      if(p&&p.length>=2){
        pathNodes=p;
        for(let i=1;i<p.length;i++){
          const k=hopKey(p[i-1],p[i]);
          edgeKeys.add(k);cities.add(p[i-1]);cities.add(p[i]);
        }
      }
    }
    // Match physical links on highlighted edgeKeys if none were tagged in R.efg (e.g. idle or pinned)
    if(edgeKeys.size){
      for(const l of S.links){
        if(!linkDown(l)&&edgeKeys.has(edgeKey(l))){linkIds.add(l.id);cities.add(l.a);cities.add(l.b);}
      }
    }
    if(R.l2lat&&Number.isFinite(R.l2lat[b.id]))latMs=R.l2lat[b.id];
  }else{
    // IP / Transit / Broadband / Cloud / Scrubbing customer: highlight shortest active backbone paths from b.city to egress POPs.
    const egress=new Set();
    for(const t of S.transit)if(!(t.down>S.day)&&popUp(t.city))egress.add(t.city);
    for(const x in S.ixp){const c=ixCity(x);if(popUp(c)&&ixCap(x)>0)egress.add(c);}
    for(const p of S.pni)if(pniOn(p)&&popUp(p.city))egress.add(p.city);
    const adj=new Map();
    for(const l of S.links){
      if(linkDown(l)||l.l2Only||!(capOf(l)>0))continue;
      if(!adj.has(l.a))adj.set(l.a,[]);
      if(!adj.has(l.b))adj.set(l.b,[]);
      adj.get(l.a).push(l);adj.get(l.b).push(l);
    }
    // Dijkstra from b.city along live IP-capable backbone to up to 3 nearest egress POPs
    const dist=new Map([[b.city,0]]),prev=new Map(),done=new Set();
    for(;;){
      let u=null,ud=Infinity;
      for(const [k,v] of dist)if(!done.has(k)&&v<ud){u=k;ud=v;}
      if(u===null)break;
      done.add(u);
      for(const l of adj.get(u)||[]){
        const v=l.a===u?l.b:l.a;
        const loadBias=(R.load&&R.load[l.id]>0.01)?1:1.35;
        const nd=ud+linkLat(l)*loadBias+0.5;
        if(nd<(dist.get(v)??Infinity)){dist.set(v,nd);prev.set(v,{u,l});}
      }
    }
    const targets=[...egress].filter(c=>c!==b.city&&dist.has(c)).sort((a,b2)=>dist.get(a)-dist.get(b2)).slice(0,3);
    for(const dst of targets){
      let cur=dst,guard=0;
      while(cur!==b.city&&prev.has(cur)&&guard++<32){
        const {u,l}=prev.get(cur);
        linkIds.add(l.id);edgeKeys.add(edgeKey(l));cities.add(cur);cities.add(u);
        cur=u;
      }
    }
    // The selection cost includes a load bias and cannot be shown as measured RTT.
  }

  let km=0;
  for(const k of edgeKeys){
    const l=S.links.find(x=>edgeKey(x)===k&&!linkDown(x));
    if(l)km+=l.km;
  }
  const pathText=pathNodes?pathNodes.map(c=>cityName(c)).join(' → '):endpoints.map(c=>cityName(c)).join(' ⇄ ');
  const v={id:b.id,name:bizName(b),type:b.type,estimate:custExitSketch(b),linkIds,edgeKeys,cities,endpoints,hops:edgeKeys.size,km:Math.round(km),latMs,viaSky,pathText};
  CR_CACHE={S,R,id:bizId,nL,v};
  return v;
}

function custRouteBannerHtml(){
  const cr=custRouteInfo();
  if(!cr)return '';
  const meta=cr.estimate?tr('world3.cr_estimate'):cr.viaSky?tr('world3.cr_orbit'):cr.hops?tr('world3.cr_hops',{n:cr.hops,km:cr.km.toLocaleString()}):tr('world3.cr_local');
  const lat=Number.isFinite(cr.latMs)?` · ${cr.latMs.toFixed(1)} ms`:'';
  return `<div class="lens-plan v23-crbar">
    <span class="v23-crtxt">🗺️ <b>${esc(cr.name)}</b> <span class="meta">${esc(meta)}${lat}</span></span>
    ${btn(menuIcon('dismiss'),'custRouteClear',{},'lens-icon',false,tr('common.close'),` aria-label="${esc(tr('common.close'))}"`)}
  </div>`;
}

function custRouteBtn(b,cls='ghost sm'){
  if(!b||pzOn())return '';
  const on=UI&&UI.custRoute===b.id;
  return btn(on?tr('world3.cr_showing'):tr('world3.cr_btn'),'custRoute',{id:b.id},on?'pink sm':cls,false,custExitSketch(b)?tr('world3.cr_estimate'):tr('world3.cr_tip'));
}

/* === 2. Self-Owned IX Remote Peering Ports (#469) === */
const MYIX_REMOTE_MIN_FAB=2;
let IX_BB_CACHE=null;

function myIxBackboneOk(a,b){
  if(!S||!S.pops||!a||!b||a===b||!popUp(a)||!popUp(b))return false;
  if(cnCity(a)!==cnCity(b))return false;
  let dn=0;for(const l of S.links)if(linkDown(l))dn++;
  if(!IX_BB_CACHE||IX_BB_CACHE.S!==S||IX_BB_CACHE.R!==R||IX_BB_CACHE.d!==S.day||IX_BB_CACHE.n!==S.links.length||IX_BB_CACHE.dn!==dn){
    IX_BB_CACHE={S,R,d:S.day,n:S.links.length,dn,m:new Map()};
  }
  const k=a<b?a+'|'+b:b+'|'+a;
  if(IX_BB_CACHE.m.has(k))return IX_BB_CACHE.m.get(k);
  const adj=new Map();
  for(const l of S.links){
    if(linkDown(l)||l.l2Only||!(capOf(l)>0))continue;
    if(cnCity(l.a)!==cnCity(a)||cnCity(l.b)!==cnCity(a))continue;
    if(!adj.has(l.a))adj.set(l.a,[]);
    if(!adj.has(l.b))adj.set(l.b,[]);
    adj.get(l.a).push(l.b);adj.get(l.b).push(l.a);
  }
  const seen=new Set([a]),q=[a];
  let ok=false;
  for(let i=0;i<q.length;i++){
    const u=q[i];
    if(u===b){ok=true;break;}
    for(const v of adj.get(u)||[])if(!seen.has(v)&&popUp(v)){seen.add(v);q.push(v);}
  }
  IX_BB_CACHE.m.set(k,ok);
  return ok;
}

function myIxRemoteMax(x){
  if(!S||!S.myIx||!S.myIx[x]||hyper()||modeOn('outcast'))return 0;
  const m=S.myIx[x];
  if((m.fab|0)<MYIX_REMOTE_MIN_FAB||!myIxDpiLive(x))return 0;
  return Math.max(4,Math.ceil(myIxMaxMem(x)/2));
}

function myIxRemoteFee(from,to,g){
  const portMul=g>=100?1.45:g>=40?1.15:0.85;
  const haul=Math.min(2500,Math.round(kmBetween(from,to)*0.18));
  return Math.round(MYIX_FEE*portMul+haul);
}

function myIxRemotePortG(n){
  const sh=n.share||0;
  return sh>=0.015?100:sh>=0.004?40:10;
}

function myIxRemoteList(x){
  const m=S&&S.myIx&&S.myIx[x];
  if(!m||!m.remote||typeof m.remote!=='object')return [];
  const c=ixCity(x),out=[];
  for(const id of Object.keys(m.remote)){
    const r=m.remote[id];
    if(!r||!NET[id]||!isCity(r.from))continue;
    const live=myIxBackboneOk(r.from,c)&&myIxDpiLive(x)&&popUp(c);
    out.push({id,from:r.from,g:r.g||10,rate:r.rate||MYIX_FEE,day:r.day||0,live});
  }
  return out;
}

function myIxRemoteLiveIds(x){
  const m=S&&S.myIx&&S.myIx[x];
  if(!m||!m.remote)return [];
  const c=ixCity(x),out=[];
  if(!popUp(c)||!myIxDpiLive(x))return out;
  for(const id of Object.keys(m.remote)){
    const r=m.remote[id];
    if(r&&NET[id]&&isCity(r.from)&&myIxBackboneOk(r.from,c))out.push(id);
  }
  return out;
}

function myIxRemoteIncome(x){
  return myIxRemoteList(x).reduce((a,r)=>a+(r.live?r.rate:0),0);
}

function myIxRemoteCands(x){
  const m=S&&S.myIx&&S.myIx[x];
  if(!m||myIxRemoteMax(x)<=0)return [];
  const c=ixCity(x),cn=cnCity(c),rem=m.remote||{};
  const livePops=Object.keys(S.pops).filter(p=>p!==c&&cnCity(p)===cn&&myIxBackboneOk(p,c));
  if(!livePops.length)return [];
  const popSet=new Set(livePops),out=[];
  for(const n of NETS){
    if(n.type==='t1'||n.fed||merged(n.id)||isProvCbn(n))continue;
    if(cn&&!n.cn)continue;
    if(m.members.includes(n.id)||rem[n.id])continue;
    if(myIxReach(n,c))continue;
    const hits=(n.pops||[]).filter(p=>popSet.has(p));
    if(!hits.length)continue;
    hits.sort((a,b)=>kmBetween(a,c)-kmBetween(b,c));
    const from=hits[0],g=myIxRemotePortG(n),rate=myIxRemoteFee(from,c,g);
    out.push({n,id:n.id,from,g,rate});
  }
  return out.sort((a,b)=>(b.n.share||0)-(a.n.share||0)||b.rate-a.rate);
}

function myIxRemoteDay(d){
  if(!S||!S.myIx||hyper()||modeOn('outcast'))return;
  for(const x in S.myIx){
    const m=S.myIx[x];
    const maxR=myIxRemoteMax(x);
    if(maxR<=0||m.remoteOn===false)continue;
    const cur=m.remote?Object.keys(m.remote).length:0;
    if(cur>=maxR)continue;
    if(m.rnext===undefined)m.rnext=d+12+Math.floor(Math.random()*10);
    if(d<m.rnext)continue;
    const cands=myIxRemoteCands(x);
    if(cands.length){
      const pickC=cands[Math.min(cands.length-1,Math.floor(Math.random()*Math.min(3,cands.length)))];
      if(!m.remote)m.remote={};
      m.remote[pickC.id]={from:pickC.from,g:pickC.g,rate:pickC.rate,day:d};
      if(typeof myIxBust==='function')myIxBust();
      if(typeof staffDigestAdd==='function')staffDigestAdd('IX',netName(pickC.n)+'@'+m.name,0);
      ntc('peer',tr('world3.rem_joined',{net:esc(netName(pickC.n)),ix:esc(m.name),from:esc(cityName(pickC.from)),fee:fmt$(pickC.rate)}),'good',[{l:tr('common.show_me'),act:'focusCity',args:{city:ixCity(x)}}]);
      sfx('coin');
    }
    m.rnext=d+14+Math.floor(Math.random()*14);
  }
}

function myIxRemotePanel(x){
  const m=S&&S.myIx&&S.myIx[x];
  if(!m||hyper()||modeOn('outcast'))return '';
  const maxR=myIxRemoteMax(x);
  if((m.fab|0)<MYIX_REMOTE_MIN_FAB){
    return `<div class="v23-rembox"><div class="meta">📡 ${tr('world3.rem_unlock_hint',{fab:MYIX_FAB[MYIX_REMOTE_MIN_FAB].n})}</div></div>`;
  }
  const list=myIxRemoteList(x),cands=myIxRemoteCands(x),inc=myIxRemoteIncome(x);
  const autoOn=m.remoteOn!==false;
  let h=`<div class="v23-rembox">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
      <b>📡 ${tr('world3.rem_title')}</b>
      <span class="meta">${tr('world3.rem_count',{n:list.length,max:maxR,rev:fmt$(inc)})}</span>
    </div>
    <div class="btns" style="margin-top:4px">
      ${btn(tr('world3.rem_recruit_btn',{n:cands.length}),'myIxRemoteOpen',{city:x},cands.length&&list.length<maxR?'pink sm':'ghost sm',!cands.length||list.length>=maxR)}
      ${segB(autoOn?tr('world3.rem_auto_on'):tr('world3.rem_auto_off'),'myIxRemoteAuto',{city:x},autoOn)}
    </div>`;
  if(list.length){
    for(const r of list.slice(0,4)){
      const n=NET[r.id];
      h+=`<div class="row" style="padding:4px 0"><div class="grow"><div class="nm">${esc(netName(n))} <span class="v23-remtag">${tr('world3.rem_from',{city:esc(cityName(r.from)),g:fmtCap(r.g)})}</span>${r.live?'':` <span class="tag restrictive">${tr('world3.rem_path_down')}</span>`}</div><div class="meta">${tr('common.price_mo',{price:fmt$(r.rate)})}</div></div>${btn(tr('common.remove'),'myIxRmRemote',{city:x,net:r.id},'ghost sm')}</div>`;
    }
    if(list.length>4)h+=`<div class="meta">${trn('world3.rem_more',list.length-4)}</div>`;
  }else{
    h+=`<div class="meta" style="margin-top:4px">${cands.length?tr('world3.rem_ready_hint',{n:cands.length}):tr('world3.rem_no_cands')}</div>`;
  }
  return h+`</div>`;
}

function myIxRemoteModal(x){
  const m=S&&S.myIx&&S.myIx[x];if(!m)return;
  const maxR=myIxRemoteMax(x),list=myIxRemoteList(x),cands=myIxRemoteCands(x),slots=Math.max(0,maxR-list.length);
  let h=`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div><div class="eyebrow">📡 ${esc(m.name)}</div><h2 style="font-size:24px">${tr('world3.rem_modal_title')}</h2></div><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div>`;
  h+=`<p class="lead">${tr('world3.rem_modal_lead',{city:esc(cityName(ixCity(x))),slots,max:maxR})}</p>`;
  if(!cands.length){
    h+=`<p class="empty">${tr('world3.rem_no_cands')}</p>`;
  }else{
    for(const q of cands.slice(0,20)){
      h+=`<div class="row">${logo(q.n)}<div class="grow"><div class="nm">${esc(netName(q.n))} <span class="v23-remtag">${tr('world3.rem_from',{city:esc(cityName(q.from)),g:fmtCap(q.g)})}</span></div><div class="meta">${TYPE_L[q.n.type]} · ${tr('common.price_mo',{price:fmt$(q.rate)})} · ${Math.round(kmBetween(q.from,ixCity(x))).toLocaleString()} km</div></div>${btn(tr('world3.rem_add_btn'),'myIxAddRemote',{city:x,net:q.id},'pink sm',slots<=0)}</div>`;
    }
  }
  h+=`<div class="btns" style="margin-top:12px">${btn(tr('common.close'),'closeModal',{},'ghost')}</div>`;
  openModal(h);
}
