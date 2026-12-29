// Keep the label budget in CSS pixels. Count visible curves, not links on other continents.
// Changing the pan does not change the order of two equally important places.
function mapDensity(n,z,w,h){
  const area=Math.max(180,w-(w>760&&UI.leftOpen?320:0)-(w>760&&UI.sel?340:0))*Math.max(180,h-152);
  const world=z<(w<=760?.95:.72),regional=z<(w<=760?3.2:2.25);
  const dense=!pzOn()&&!SPM&&n>Math.max(18,area/(world?13500:regional?6900:2900));
  return {dense,compact:dense&&regional,world,area,labels:Math.ceil(area/(world?53000:regional?24500:10400)),
    pills:world?0:Math.ceil(area/(regional?48000:13000))};
}
function mapPriorities(vis,plan,selId){
  const focus=new Set(),adj=new Set(),s=UI.sel;
  if(s?.type==='city')focus.add(s.id);
  if(selId){const l=S.links.find(x=>x.id===selId);if(l){focus.add(l.a);focus.add(l.b);}}
  if(UI.snap)focus.add(UI.snap.id);
  if(UI.drag?.from)focus.add(UI.drag.from);
  if(focus.size)for(const l of S.links){
    if(focus.has(l.a))adj.add(l.b);
    if(focus.has(l.b))adj.add(l.a);
  }
  for(const v of vis){
    const c=v.C.id,p=S.pops[c];
    v.rank=focus.has(c)?0:CM.inc.has(c)||p&&p.down>S.day?1:UI.hover===c?2:adj.has(c)?3:
      plan.lens==='trade'&&hasIxAt(c)||c===S.home?4:p?5:6;
  }
  vis.sort((a,b)=>a.rank-b.rank||b.C.P-a.C.P);
}
// Place capacities only after city labels and incident markers have claimed their space.
function mapCapLabels(list,plan,rects,dots){
  list.sort((a,b)=>b.u-a.u);
  let left=plan.pills;
  for(const {x,y,t,tw,col} of list){
    if(!left)break;
    const r={x:x-tw/2-5,y:y-13,w:tw+10,h:26};
    if(rects.hits(r)||dots.hits(r))continue;
    rects.push(r);left--;
    pill(t,'800 11px "Baloo 2", sans-serif',tw,17,8,'#fff','#1E2640',col,2,x,y,1.5);
  }
}
