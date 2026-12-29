// Draw only in the player lens. Reuse visible positions, wrapped copies and the label collision grid.
function fpMapSites(vis,far,scale,rects,dots,limit){
  const by=fpPlaces();if(!by?.size)return;
  let left=limit;
  for(const {C,sx,sy,dem} of vis){
    const n=by.get(C.id)?.length;if(!n)continue;
    const ownPop=!!S.pops[C.id],col=ownPop?'#00AC8C':'#945CE0',tiny=far||dem;
    const r=tiny?(ownPop?11:8):Math.max(14,16*scale);
    dot(sx,sy,r+3,col,.3);
    stamp('player-ring-'+col,42,42,21,21,r/18,sx,sy,g=>{
      g.beginPath();g.arc(0,0,18,0,Math.PI*2);
      g.lineWidth=4;g.strokeStyle='#ffffff';g.stroke();
      g.lineWidth=2.5;g.strokeStyle=col;g.stroke();
    });
    if(dem||left<=0)continue;
    const w=n>=100?35:n>=10?28:22,x=sx+r+w/2+3,y=sy-2,box={x:x-w/2-2,y:y-12,w:w+4,h:24};
    if(rects.hits(box)||dots.hits(box))continue;
    rects.push(box);left--;
    pill(String(n),'800 11px "Baloo 2", sans-serif',w,17,8,'#fff','#1E2640',col,2,x,y,1);
  }
}
