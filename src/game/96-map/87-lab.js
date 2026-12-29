// Overlay from a completed trial. The real equipment can still be inspected
// and upgraded. Retesting creates another isolated run using the new network.
let LAB_MAP=null;
function labEnd(){
  if(!LAB_MAP)return;
  LAB_MAP.bar.remove();LAB_MAP=null;
}
function labShow(a){
  if(!opsOn()||!a.exposure||!UI.started||S.lost)return;
  labEnd();maMapEnd();opsTideMapStop();hubAtlasEnd();closeModal();
  const bar=document.createElement('section');bar.id='hubAtlasBar';
  const head=document.createElement('div');head.className='hub-actions';
  head.innerHTML='<b>'+esc(tr(LAB_NAMES[a.k]))+' · '+pct(a.retained)+'</b>'+
    btn(tr('ops.lab.again'),'labReturn',{repeat:true},'sm pink')+
    btn(tr('common.close'),'labReturn',{},'sm');
  bar.appendChild(head);document.body.appendChild(bar);
  const lost=new Set(a.ids),extra=new Set(a.rerouted.map(x=>x.id));
  for(const l of S.links)if(a.down.includes(l.a)||a.down.includes(l.b))lost.add(l.id);
  const nodes=new Set([...a.down,...a.ix.map(ixCity),...a.scores.map(([c])=>c)]);
  if(a.landing)nodes.add(a.landing);
  for(const t of S.transit)if(a.upstream.includes(t.id))nodes.add(t.city);
  LAB_MAP={s:S,bar,a,lost,extra,nodes};
}
function labDraw(ks){
  if(!LAB_MAP)return;
  const {s,lost,extra,nodes}=LAB_MAP;
  if(s!==S||!opsOn()||!UI.started||S.lost||HUB_ATLAS||TIDE_MAP||MA_FOCUS||SPM)return labEnd();
  ctx.save();ctx.lineWidth=5;ctx.globalAlpha=.92;
  for(const l of S.links){
    if(!lost.has(l.id)&&!extra.has(l.id))continue;
    const g=linkGeom(l);
    ctx.strokeStyle=lost.has(l.id)?'#ff315d':'#ffb20f';
    ctx.setLineDash(lost.has(l.id)?[8,5]:[]);
    ctx.beginPath();
    for(const k of ks)for(let i=0;i<g.pts.length;i++){
      const [x,y]=toS(g.pts[i][0],g.pts[i][1],k);
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);ctx.strokeStyle='#ff315d';
  for(const c of nodes)for(const k of ks){
    const [x,y]=toS(CITY[c].x,CITY[c].y,k);
    ctx.beginPath();ctx.arc(x,y,19,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
}
Object.assign(ACT,{labReturn:({repeat}={})=>{
  if(!LAB_MAP)return;
  const {s,a}=LAB_MAP;labEnd();
  if(repeat&&s===S&&opsOn()){hubGroupAct('stress',{k:a.k,target:a.target});hubOpen({tab:'plant'});}
}});
