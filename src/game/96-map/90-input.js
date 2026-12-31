/* ---------- hit tests & input ---------- */
function hitCity(x,y,r=26,ok=null){let best=null,bd=r*Math.max(iconScale(),0.65);const KS=visibleKs();const pz=pzOn();for(const C of CITIES){if(!cityOn(C.id))continue;if(pz&&!pzKind(C.id)||ok&&!ok(C.id))continue;for(const k of KS){const [sx,sy]=toS(C.x,C.y,k);const d=Math.hypot(sx-x,sy+4-y);if(d<bd){bd=d;best={id:C.id,sx,sy};}}}return best;}
// A tap on a city's icon picks the city; in the rest of its (generous) tap circle, a link right under the finger wins,
// or a short link between two close cities could not be picked at all (#126).
// On a city's own marker: that tap is for the city, whatever else is drawn close by.
const cityCore=(x,y)=>{const h=hitCity(x,y);return !!h&&Math.hypot(h.sx-x,h.sy+4-y)<=13*iconScale();};
function pickCity(x,y){const h=hitCity(x,y);if(!h)return null;if(Math.hypot(h.sx-x,h.sy+4-y)<=13*iconScale())return h;return hitLink(x,y)?null:h;}
// The link under (x,y) within 12 px: its id, or null; hitLinkAt also says how far (px).
function hitLink(x,y){const h=hitLinkAt(x,y);return h?h.id:null;}
// Reject whole off-cursor curves using the same world-space boxes as the renderer.
// Wrapped copies are checked independently. Segment distances remain in CSS pixels.
function linkHitDistance(x,y,bd,g,ks){
  const box=g.box,wx=(x-CW/2)/cam.z+cam.x,wy=(y-CH/2)/cam.z+cam.y,r=bd/cam.z;
  if(wy<box[1]-r||wy>box[3]+r)return bd;
  for(const k of ks){
    if(wx-k*W<box[0]-r||wx-k*W>box[2]+r)continue;
    let prev=null;
    for(const p of g.pts){
      const q=toS(p[0],p[1],k);
      if(prev)bd=Math.min(bd,segDist(x,y,prev,q));
      prev=q;
    }
  }
  return bd;
}
function hitLinkAt(x,y){
  if(!S)return null;
  const ml=lensLines(mapLinks(S.day)),ks=spanKs(ml.xs);
  let best=null,bd=12;
  for(let i=0;i<ml.LG.length;i++){
    if(ml.looks[i].hidden)continue;
    const d=linkHitDistance(x,y,bd,ml.GM[i],ks);
    if(d<bd){bd=d;best=ml.LG[i][0].id;}
  }
  return best&&{id:best,d:bd};
}
// All link groups under (x,y) within bd px, nearest first (ties keep link order).
function hitLinksAt(x,y,bd=12){
  if(!S)return [];
  const ml=lensLines(mapLinks(S.day)),ks=spanKs(ml.xs),out=[];
  for(let i=0;i<ml.LG.length;i++){
    if(ml.looks[i].hidden)continue;
    const d=linkHitDistance(x,y,bd,ml.GM[i],ks),grp=ml.LG[i];
    if(d<bd)out.push({id:grp[0].id,d,grp,seq:i});
  }
  return out.sort((a,b)=>a.d-b.d||a.seq-b.seq);
}
// Overlapping clickable links and cable systems within 4 px of the nearest hit under (x,y).
function mapTapStack(x,y){
  const ls=hitLinksAt(x,y),ss=S&&typeof ACT.sysOpen==='function'?sysHits(x,y,mapLinks(S.day)):[];
  if(!ls.length&&!ss.length)return [];
  const near=Math.min(ls.length?ls[0].d:Infinity,ss.length?ss[0].d:Infinity),lim=near+4;
  const cand=[],sysMulti=new Set();
  for(const h of ss){if(h.d>lim)continue;
    if(h.o.ids.size===1)cand.push({type:'link',id:[...h.o.ids][0],d:h.d,pri:0});
    else{cand.push({type:'sys',id:h.o.sid,seg:h.o.i,d:h.d,pri:0});sysMulti.add(h.o.sid);}}
  for(const h of ls){if(h.d>lim)continue;
    const l0=h.grp[0];if(l0&&l0.cs&&sysMulti.has(l0.cs))continue;
    for(const l of h.grp)cand.push({type:'link',id:l.id,d:h.d,pri:1});}
  cand.sort((a,b)=>a.d-b.d||a.pri-b.pri);
  const out=[],seen=new Set();
  for(const c of cand){const k=c.type+':'+c.id;if(!seen.has(k)){seen.add(k);out.push(c.type==='sys'?{type:c.type,id:c.id,seg:c.seg}:{type:c.type,id:c.id});}}
  const opt=mapLens();
  if(opt&&out.length>1){
    const scores=new Map();
    for(const x of ls)for(const l of x.grp)scores.set(l.id,lensRelated(linkLook([l],S.day),opt)?1:0);
    out.sort((a,b)=>(scores.get(b.id)||0)-(scores.get(a.id)||0));
  }
  return out;
}
function wrapCam(){cam.x=((cam.x%W)+W)%W;cam.y=clamp(cam.y,0,H);}
const ptrs=new Map();
let HOVER_RAF=0,HOVER_X=0,HOVER_Y=0;
function hoverUpdate(x,y){
  if(UI.drag)return;
  if(HUB_ATLAS?.h){UI.hover=null;cv.style.cursor='grab';return;}
  if(spPick()){spHover(x,y);return;}
  const h=S&&pickCity(x,y);UI.hover=h?h.id:null;
  cv.style.cursor=h?(rdmNode(h.id)?'crosshair':'pointer'):(hitLink(x,y)?'pointer':'grab');
}
cv.addEventListener('pointerdown',e=>{if(HOVER_RAF){cancelAnimationFrame(HOVER_RAF);HOVER_RAF=0;}audioInit();cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size>=2){if(!UI.drag||UI.drag.mode!=='pinch'){const [a,b]=[...ptrs.values()];UI.drag={mode:'pinch',d0:Math.hypot(a.x-b.x,a.y-b.y)||1,z0:cam.z};UI.snap=null;cv.classList.remove('linking');}return;}
  const hit=S&&!HUB_ATLAS?.h&&hitCity(e.clientX,e.clientY);
  if(hit&&rdmNode(hit.id)&&!spPick())UI.drag={mode:'maybeLink',from:hit.id,sx:e.clientX,sy:e.clientY,camx:cam.x,camy:cam.y,moved:false};
  else UI.drag={mode:'pan',sx:e.clientX,sy:e.clientY,camx:cam.x,camy:cam.y,moved:false};
});
cv.addEventListener('pointermove',e=>{
  if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const d=UI.drag;
  if(!d){
    if(window.__TUBES_TEST__||spPick()||HUB_ATLAS?.h){hoverUpdate(e.clientX,e.clientY);return;}
    HOVER_X=e.clientX;HOVER_Y=e.clientY;
    if(!HOVER_RAF)HOVER_RAF=requestAnimationFrame(()=>{HOVER_RAF=0;hoverUpdate(HOVER_X,HOVER_Y);});
    return;
  }
  if(d.mode==='pinch'){if(ptrs.size>=2){const [a,b]=[...ptrs.values()];const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;zoomAt(mx,my,clamp(d.z0*Math.hypot(a.x-b.x,a.y-b.y)/d.d0,ZMIN,ZMAX)/cam.z);}return;}
  const dx=e.clientX-d.sx,dy=e.clientY-d.sy;if(Math.hypot(dx,dy)>(e.pointerType==='touch'?11:6))d.moved=true;
  if(d.mode==='maybeLink'&&d.moved){d.mode='link';cv.classList.add('linking');}
  if(d.mode==='link'){d.cx=e.clientX;d.cy=e.clientY;const h=hitCity(e.clientX,e.clientY,40);UI.snap=h&&h.id!==d.from?h:null;renderHint();}
  else if(d.mode==='pan'&&d.moved){cam.x=d.camx-dx/cam.z;cam.y=d.camy-dy/cam.z;wrapCam();cv.style.cursor='grabbing';}
});
function endPtr(e){
  ptrs.delete(e.pointerId);const d=UI.drag;if(!d)return;
  if(d.mode==='pinch'){if(ptrs.size===0){UI.drag=null;UI.snap=null;cv.classList.remove('linking');}return;}
  if(HUB_ATLAS?.h){if(!d.moved)hubAtlasTap(e.clientX,e.clientY);cancelPtr(e);return;}
  if(d.mode==='link'){if(UI.snap&&UI.snap.id!==d.from){if(pzOn())pzLinkModal(d.from,UI.snap.id);else openLinkModal(d.from,UI.snap.id);sfx('click');}}
  // While the cable planner is open, a tap on the map is its pick (85-plan-picks.js).
  else if(!d.moved&&spPick())tapRun(()=>spTap(e.clientX,e.clientY));
  else if(!d.moved&&hubAtlasLedgerTap(e.clientX,e.clientY))sfx('click');
  else if(!d.moved&&oceanTap(e.clientX,e.clientY))sfx('click');
  else if(!d.moved&&MA_FOCUS&&maMapTap(e.clientX,e.clientY))sfx('click');
  else if(!d.moved&&S&&shipHit(e.clientX,e.clientY)&&!cityCore(e.clientX,e.clientY))tapRun(()=>shipTap(shipHit(e.clientX,e.clientY)));
  else if(!d.moved&&S&&mkOn()&&mkHit(e.clientX,e.clientY)){sfx('click');tapRun(()=>toast(modeOn('perseverance')?tr('chaos_monkey.tap_ride_out'):tr('chaos_monkey.tap_visit'),'',mkBananaActs()));}
  else if(!d.moved&&S){const h=pickCity(e.clientX,e.clientY);
    if(h){rememberMap();if(mapLens()?.mode==='players'&&S.pops[h.id])UI.tab='peer';selectCity(h.id);renderLeft();sfx('click');}
    else{const stack=mapTapStack(e.clientX,e.clientY);
      if(stack.length){rememberMap();
        const cur=UI.sel?stack.findIndex(x=>x.type===UI.sel.type&&x.id===UI.sel.id):-1;
        const pick=stack[cur>=0?(cur+1)%stack.length:0];
        UI.hitStack=stack.length>1?stack:null;
        if(pick.type==='sys')ACT.sysOpen({id:pick.id,seg:pick.seg});else selectLink(pick.id);
        sfx('click');
      }else{const rv=S.rv&&rvlHit(e.clientX,e.clientY,e.pointerType==='mouse'?8:16);if(rv)tapRun(()=>rvlTap(rv));else{UI.sel=null;UI.hitStack=null;renderPanel();renderLeft();}}}}
  UI.drag=null;UI.snap=null;cv.classList.remove('linking');cv.style.cursor='grab';renderHint();
}
// A cancelled pointer (scroll takeover, palm rejection, system gesture) is not a tap or a drop.
function cancelPtr(e){ptrs.delete(e.pointerId);if(ptrs.size)return;UI.drag=null;UI.snap=null;cv.classList.remove('linking');cv.style.cursor='grab';renderHint();}
cv.addEventListener('pointerup',endPtr);cv.addEventListener('pointercancel',cancelPtr);
// Dense regions (southern Brazil, the Benelux) need a close look: cities stop growing past 1.35×, so zooming spreads them out (#126).
const ZMIN=0.35,ZMAX=32;
function zoomAt(mx,my,f){const wx=cam.x+(mx-CW/2)/cam.z,wy=cam.y+(my-CH/2)/cam.z;cam.z=clamp(cam.z*f,ZMIN,ZMAX);cam.x=wx-(mx-CW/2)/cam.z;cam.y=wy-(my-CH/2)/cam.z;wrapCam();}
cv.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,Math.exp(-e.deltaY*0.0015));},{passive:false});
// A clicked button keeps focus, and Space would press it again (#381): Space presses only a button reached by keyboard.
let ptrBtn=null;addEventListener('pointerdown',e=>{ptrBtn=e.target.closest&&e.target.closest('button,a');},true);addEventListener('keydown',e=>{if(e.key==='Tab')ptrBtn=null;},true);
addEventListener('keydown',e=>{
  if(HUB_ATLAS?.h&&$('modal').hidden&&!e.target.closest('button,input,select,textarea')){
    if(e.key==='Escape'){hubAtlasEnd();e.preventDefault();return;}
    if(e.code==='Space'){ACT.hubAtlasView({op:'play'});e.preventDefault();return;}
    if(['0','1','2','3','4'].includes(e.key))return;
  }
  if(e.key==='Enter'&&e.target.id==='metIn'){ACT.metricSet({id:e.target.dataset.id});return;}if(e.target.closest&&e.target.closest('input,textarea,select,[contenteditable]')){if(e.key!=='Escape'||e.target.id==='findIn'||e.target.closest('#modal.pie'))return;e.target.blur();}if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.code==='Space'&&e.target.closest){const b=e.target.closest('button,a');if(b){if(b!==ptrBtn)return;e.preventDefault();b.blur();}}if(e.code==='Space'&&(!S||rule('clock'))&&!pzOn()&&!UI.clockLocked){e.preventDefault();playPause();}if(e.key==='0')ACT.speed({v:0.5});if(e.key==='1')ACT.speed({v:1});if(e.key==='2')ACT.speed({v:2});if(e.key==='3')ACT.speed({v:4});if(e.key==='4')ACT.speed({v:8});if(e.key==='Escape'&&viewBack())return;if(e.key==='Escape'&&$('modal').hidden&&!$('bankBox').hidden){ACT.bankClose();return;}if(e.key==='Escape'&&$('modal').hidden&&!$('dash').hidden){ACT.dashClose();return;}if(e.key==='Escape'){if(!$('modal').hidden){if(S&&UI.started&&!S.lost&&$('modal').className!=='charter')closeModal();}else ACT.closePanel();}});

