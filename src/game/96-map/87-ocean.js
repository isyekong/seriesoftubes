// Construction and commissioning live on the real, wrapped cable paths.
// Keep hit geometry in screen space, clear it when changing maps or saves.
const OCEAN_HITS=[];
function oceanVisible(){
  return opsOn()&&UI.started&&S.hub.ocean&&!SPM&&!MA_FOCUS&&!HUB_ATLAS&&!LAB_MAP&&!TIDE_MAP&&!S.lost;
}
function oceanDraw(ks,now){
  OCEAN_HITS.length=0;
  if(!oceanVisible())return;
  const items=oceanMap(S.day+(typeof acc==='number'?acc/DAY_MS:0));
  if(!items.length)return;
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  for(const {p,phase,progress,x,y} of items){
    const live=phase==='live',flash=live&&S.day-p.rfs<5,animated=flash&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if(live){
      for(const l of oceanLinks(p)){
        if(linkDown(l))continue;
        const g=linkGeom(l);
        for(const k of ks){
          const box=g.box||(g.box=ptsBox(g.pts));
          if((box[2]+k*W-cam.x)*cam.z+CW/2<0||(box[0]+k*W-cam.x)*cam.z+CW/2>CW)continue;
          ctx.beginPath();
          for(let i=0;i<g.pts.length;i++){
            const pt=g.pts[i],[u,v]=toS(pt[0],pt[1],k);
            if(!i)ctx.moveTo(u,v);else ctx.lineTo(u,v);
          }
          ctx.globalAlpha=flash?.9:.62;ctx.strokeStyle=p.color;ctx.lineWidth=flash?5:2;ctx.stroke();
          if(animated){
            ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.setLineDash([12,36]);
            ctx.lineDashOffset=-now*.055;ctx.stroke();ctx.setLineDash([]);
          }
        }
      }
      ctx.globalAlpha=1;
    }
    if(live&&!flash)continue;
    for(const k of ks){
      const [sx,sy]=toS(x,y,k);
      if(sx<0||sx>CW||sy<0||sy>CH)continue;
      // Position the project badge beside its vessel. Near a landing, avoid
      // covering the city's own name and icon.
      const cx=clamp(sx+36,18,CW-18),cy=clamp(sy-25,18,CH-18);
      if(OCEAN_HITS.some(h=>Math.hypot(cx-h.x,cy-h.y)<32))continue;
      if(phase==='survey')shipSprite(sx,sy,1,.82,p.color,now,'work');
      ctx.beginPath();ctx.arc(cx,cy,14,0,Math.PI*2);ctx.fillStyle='#182641';ctx.fill();
      ctx.beginPath();ctx.arc(cx,cy,13,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.max(.035,progress));
      ctx.lineWidth=3;ctx.strokeStyle=p.color;ctx.stroke();
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.font='900 15px Nunito, sans-serif';
      ctx.fillText(p.emblem,cx,cy);
      OCEAN_HITS.push({x:cx,y:cy,id:p.id,state:S});
      if(phase==='survey')OCEAN_HITS.push({x:sx,y:sy,id:p.id,state:S});
    }
  }
  ctx.restore();
}
function oceanTap(cx,cy){
  if(!OCEAN_HITS.length||!oceanVisible())return false;
  const r=cv.getBoundingClientRect();
  const hit=OCEAN_HITS.find(h=>h.state===S&&Math.hypot(cx-r.left-h.x,cy-r.top-h.y)<=18);
  if(!hit||!oceanProjects().some(p=>p.id===hit.id))return false;
  ACT.oceanOpen({id:hit.id});return true;
}
