// One overlay on the live map, with the same world geometry for paint and tap.
// Batch selection is transient. Operational state and the ninety-day deadline
// continue to advance even when the overlay is closed.
let MA_FOCUS=null;
const MA_INK={green:'#03CE82',orange:'#FFA31A',red:'#FE3658',blue:'#3382FE'};
const maMapOn=()=>!!(MA_FOCUS&&S&&MA_FOCUS.s===S&&UI.started&&!S.lost&&opsOn()&&
  !SPM&&!TIDE_MAP&&!HUB_ATLAS&&maGet(MA_FOCUS.id));
function maMapEnd(){
  if(!MA_FOCUS)return;
  MA_FOCUS.bar.remove();MA_FOCUS=null;FRAME.length=0;
}
function maAfterBuy(id){
  const p=maGet(id);
  if(p)maShow(p,maView().id===id?maView().c:'');
}
function maShow(p,c){
  if(!p?.mode||!maGet(p.id)||!opsOn()||S.lost)return;
  opsTideMapStop();hubAtlasEnd();maMapEnd();closeModal();
  const x=p.rows.find(x=>x.c===c)||p.rows.find(x=>maColor(p,x,R)==='red')||p.rows[0];
  const bar=document.createElement('div');bar.id='maMapBar';
  bar.innerHTML=`<div class="hub-actions">${btn(tr('ops.ma.map')+' · '+hubEscCity(p.home),'maBar',{id:p.id},'ghost sm')}
    ${btn('×','maBar',{id:p.id,exit:1},'sm ghost',false,'',` aria-label="${tr('common.close')}"`)}</div>
    <div class="ma-key">${Object.keys(MA_INK).map(maFlag).join('')}</div>`;
  document.body.appendChild(bar);
  MA_FOCUS={id:p.id,s:S,r:null,bar};
  maMapInspect(p,x,true);
}
function maMapInspect(p,x,first=false){
  Object.assign(maView(),{id:p.id,c:x.c,review:null});
  const city=S.pops[x.c]?x.c:S.pops[p.home]?p.home:null;
  if(city){
    UI.tab='cust';
    ACT.hubPanel({city,part:'group',contract:p.id});
  }else if(!first)maOpen(p.id,x.c);
  if(first){
    const a=CITY[p.home],b=CITY[x.c],dx=wrapDx(a.x,b.x),dy=b.y-a.y;
    const w=CW*(isPhone()?.8:.44),h=CH*(isPhone()?.35:.67);
    cam.z=clamp(Math.min(3.3,w/(Math.abs(dx)+24),h/(Math.abs(dy)+24)),ZMIN,ZMAX);
    cam.x=a.x+dx/2;cam.y=(a.y+b.y)/2+(isPhone()&&city?CH*.12/cam.z:0);
    wrapCam();
  }
  FRAME.length=0;
}
function maMapData(){
  const m=MA_FOCUS;
  if(!maMapOn())return null;
  if(m.r===R&&m.day===S.day)return m;
  m.r=R;m.day=S.day;
  const p=maGet(m.id),links=new Map(S.links.map(l=>[l.id,l])),spans=[],sites=new Map();
  for(const l of S.links){
    if(l.ma)continue;
    const bad=linkDown(l)||!(capOf(l)>0)||(R.load[l.id]||0)>capOf(l);
    spans.push({color:bad?'red':'green',geom:linkGeom(l)});
  }
  for(const c of Object.keys(S.pops))if(!S.pops[c].ma)sites.set(c,popUp(c)?'green':'red');
  const levels={green:0,blue:1,orange:2,red:3};
  for(const x of p.rows){
    if(x.removed&&!maCustomer(p,x))continue;
    const color=maColor(p,x,R);
    for(const c of [p.home,x.c])if(!sites.has(c)||levels[color]>levels[sites.get(c)])sites.set(c,color);
    const old=x.extra||links.get(x.link);
    if(old&&!x.removed)spans.push({x,color,geom:linkGeom(old)});
    if(x.at!==null){
      const flow=R.hubFlows?.find(f=>f.id===maPlantId(p,x,'new'));
      for(const id of flow?.strands||[]){
        const l=links.get(id);
        if(l&&l!==old)spans.push({x,color,geom:linkGeom(l),fresh:true});
      }
    }
  }
  for(const {geom:g} of spans)if(!g.box)g.box=ptsBox(g.pts);
  m.spans=spans;m.sites=sites;m.p=p;return m;
}
function maMapDraw(ks){
  const m=maMapData();if(!m)return;
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  for(const {geom:g,color,x,fresh} of m.spans){
    const b=g.box;
    if((b[3]-cam.y)*cam.z+CH/2< -20||(b[1]-cam.y)*cam.z+CH/2>CH+20)continue;
    ctx.beginPath();let seen=false;
    for(const k of ks){
      if((b[2]+k*W-cam.x)*cam.z+CW/2< -20||(b[0]+k*W-cam.x)*cam.z+CW/2>CW+20)continue;
      seen=true;
      for(let i=0;i<g.pts.length;i++){
        const q=g.pts[i],sx=(q[0]+k*W-cam.x)*cam.z+CW/2,sy=(q[1]-cam.y)*cam.z+CH/2;
        if(i)ctx.lineTo(sx,sy);else ctx.moveTo(sx,sy);
      }
    }
    if(!seen)continue;
    ctx.globalAlpha=x?1:.86;
    ctx.setLineDash(fresh?[8,5]:[]);
    if(x){ctx.lineWidth=9;ctx.strokeStyle='#122344';ctx.stroke();}
    ctx.lineWidth=x?5:3;ctx.strokeStyle=MA_INK[color];ctx.stroke();
  }
  ctx.setLineDash([]);ctx.globalAlpha=1;
  for(const [c,color] of m.sites){
    const a=CITY[c],r=color==='green'?11:17;
    for(const k of ks){
      const [x,y]=toS(a.x,a.y,k);
      if(x< -24||x>CW+24||y< -24||y>CH+24)continue;
      ctx.beginPath();ctx.arc(x,y-3,r,0,Math.PI*2);
      ctx.lineWidth=7;ctx.strokeStyle='#122344';ctx.stroke();
      ctx.lineWidth=4;ctx.strokeStyle=MA_INK[color];ctx.stroke();
    }
  }
  ctx.restore();
}
function maMapTap(sx,sy){
  const m=maMapData();if(!m)return false;
  const hit=hitCity(sx,sy,24,c=>m.sites.has(c)&&maPresent(m.p,c));
  let row=hit&&m.p.rows.find(x=>x.c===hit.id),near=12;
  if(!row&&hit?.id===m.p.home)row=m.p.rows.find(x=>x.c===maView().c)||m.p.rows[0];
  if(!row){
    const ks=visibleKs();
    for(const {geom,x} of m.spans)if(x){
      const d=linkHitDistance(sx,sy,near,geom,ks);
      if(d<near){row=x;near=d;}
    }
  }
  if(!row)return false;
  maMapInspect(m.p,row);return true;
}
Object.assign(ACT,{
  maBar:({id,exit})=>{
    if(!maMapOn()||id!==MA_FOCUS.id)return;
    if(exit){maMapEnd();renderPanel();return;}
    maOpen(id,maView().c);
  }
});
