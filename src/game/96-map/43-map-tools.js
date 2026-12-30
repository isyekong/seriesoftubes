const LENS_NAMES={build:N_('lens.build'),flow:N_('common.traffic'),fault:N_('common.incidents'),trade:N_('lens.trade'),players:N_('partners.map')};
const LENS_MARK={build:'newgame',flow:'nocWindow',fault:'alert',trade:'fuOpen',players:'fuOpen'};
const MAP_LENSES=new WeakMap();
function mapLens(){
  if(!S||SPM||pzOn())return null;
  const lens=MAP_LENSES.get(S);
  if(lens?.mode==='players'&&!S.fed?.on){MAP_LENSES.delete(S);return null;}
  return lens||null;
}
function lensRelated(l,lens){
  if(!lens)return false;
  switch(lens.mode){
    case 'flow':return l.u>=.75;
    case 'fault':return l.cut||l.u>=.95;
    case 'build':return l.bld||l.dark;
    case 'players':return !!l.l.fsw;
    case 'trade':return l.vx||l.l.fwv||hasIxAt(l.l.a)&&hasIxAt(l.l.b);
  }
  return false;
}
let LENS_CACHE=null;
function lensLines(ML){
  const opt=mapLens(),id=!pzOn()&&UI.sel?.type==='link'?UI.sel.id:'';
  const cr=!pzOn()&&UI.custRoute?custRouteInfo(UI.custRoute):null;
  if(!opt&&!id&&!cr)return ML;
  if(LENS_CACHE?.base===ML&&LENS_CACHE.opt===opt&&LENS_CACHE.id===id&&LENS_CACHE.cr===cr)return LENS_CACHE;
  // Keep geometry and routing untouched. The two renderers use the same filtered looks.
  const looks=ML.looks.map((l,i)=>{
    if(cr){
      const hit=ML.LG[i].some(x=>cr.linkIds.has(x.id)||cr.edgeKeys.has(edgeKey(x)));
      if(hit)return {...l,col:l.cut?'#FF4D5E':'#00E5FF',w0:Math.max(l.w0+1.5,4.6),pk:Math.max(l.pk,6),quiet:false};
      return {...l,quiet:true,pk:0,col:'#8EA2B8',w0:1.4,df:false};
    }
    const show=id?ML.LG[i].some(x=>x.id===id):lensRelated(l,opt);
    if(show||l.cut)return l;
    return {...l,quiet:true,sl:l.sl||!!opt?.hide,hidden:!!opt?.hide,pk:0,col:'#A7B8CB',w0:1.5,df:false};
  });
  return LENS_CACHE={...ML,base:ML,opt,id,cr,looks};
}
function lensBar(){
  const el=$('lensBar');if(!el)return;
  el.hidden=!S||!UI.started||pzOn()||!!S.lost||!!SPM;
  if(el.hidden)return;
  const opt=mapLens(),q=planResume(),hs=hubHudSummary(),td=opsOn()&&hubUnlocked('tide'),tdOn=!!UI.tideMap,cr=UI.custRoute?custRouteInfo(UI.custRoute):null;
  const key=[opt?.mode,q?.a,q?.b,q?.tier,hs.show,hs.cls,hs.badge,td,tdOn,guideTourSeen(),cr?.id,cr?.hops,cr?.km].join(':');
  if(el._lensKey===key)return;
  el._lensKey=key;
  const act=(a,l,icon,args={},cls='',b=0)=>btn(menuIcon(icon)+(b?`<span class="lens-dot" aria-hidden="true"></span>`:''),a,args,'lens-icon '+cls,false,l,` aria-label="${esc(l)}"`);
  const h=(cr?custRouteBannerHtml():'')+(q?`<div class="lens-plan">${btn(`${esc(cityName(q.a))} → ${esc(cityName(q.b))}`,'planCompare',{a:q.a,b:q.b,tier:q.tier},'ghost sm')}${act('planDismiss',tr('common.close'),'dismiss')}</div>`:'')+
    `<div class="lens-nav">${hs.show?act('hubOpen',hs.tip||hubLabel(),'hubOpen',{},hs.cls==='ready'?'sun':hs.cls==='warn'?'pink':'',hs.badge):''}${td?act('lensTide',tr('ops.map.tide_map'),'tideMap',{},tdOn?'pink':''):''}${opt?act('lensReset',tr('lens.reset'),'undo'):''}${act('lensOpen',opt?tr(LENS_NAMES[opt.mode]):tr('lens.title'),opt?LENS_MARK[opt.mode]:'layers',{},opt?'pink':'')}${act('lensFind',tr('find.find_anything_slash'),'search')}</div>`;
  if(el._h!==h){el.innerHTML=h;el._h=h;}
}
function lensOpen(){
  const opt=mapLens(),on=opt?.mode;
  const tab=(k,l,act,args,hot)=>btn(`${menuIcon(k)} ${l}`,act,args,hot?'pink':'ghost',false,'',` aria-pressed="${!!hot}"`);
  const f=(k,l,v)=>btn(`${v?'✓':'○'} ${l}`,'lensToggle',{k},'ghost sm',false,'',` aria-pressed="${!!v}"`);
  openModal(`<div class="plan-heading"><h2>${tr('lens.title')}</h2><button class="x" data-act="closeModal" aria-label="${tr('common.close')}">×</button></div>
    <div class="lens-grid">${Object.keys(LENS_NAMES).filter(k=>k!=='players'||S?.fed?.on).map(k=>tab(LENS_MARK[k],tr(LENS_NAMES[k]),'lensSet',{k},k===on)).join('')}</div>
    ${opsOn()?`<div class="hub-actions">${hubUnlocked('tide')?opsBtn(tr('ops.map.tide_map'),'tideMap',{},'sm pink'):''}
    ${Object.entries(hubLayers()).map(([v,l])=>segB(l,'hubAtlasView',{v},HUB_ATLAS?.layer===v)).join('')}</div>`:
    hubEligible(S)?`<div class="guide-inline"><span>${tr('guide.lens_ops_hint')}</span>${btn(hubLabel(),'hubOpen',{},'sun sm')}</div>`:''}
    <p class="meta">${on==='players'?tr('partners.legend'):tr('lens.legend')}</p>
    ${on==='players'?btn(tr('partners.city_list'),'fpCities',{},'ghost'):''}
    <div class="btns">${f('caps',tr('common.capacity'),!opt?.caps)}${f('cables',tr('common.subsea_cables'),!opt?.cables)}${f('hide',tr('lens.others'),!opt?.hide)}</div>
    <div class="lens-grid">${btn(menuIcon('search')+tr('find.cities'),'lensFind',{},'ghost')}${btn(menuIcon('nocWindow')+tr('common.links'),'lensLinks',{},'ghost')}</div>
    <div class="btns">${opt?btn(tr('lens.reset'),'lensReset',{},'ghost'):''}${btn(tr('common.back_to_the_map'),'closeModal',{},'pink')}</div>`);
}
function lensSet(k,change){
  if(!S||pzOn()||!own(LENS_NAMES,k)||k==='players'&&!S.fed?.on)return;
  const prev=mapLens(),home=prev?.home||{x:cam.x,y:cam.y,z:cam.z};
  MAP_LENSES.set(S,{home,mode:k,caps:k==='trade'||k==='fault',cables:k!=='build',hide:k==='fault',...change});
  FRAME.length=0;lensBar();
}
Object.assign(ACT,{
 lensOpen:()=>{if(S&&!pzOn())lensOpen();},
 lensTide:()=>{if(!opsOn()||!hubUnlocked('tide'))return;if(UI.tideMap)ACT.tideExit();else ACT.hubDo({action:'tideMap',d:{}});},
 lensSet:({k})=>{if(k==='players')return ACT.fpPartnerMap();lensSet(k);closeModal();},
 lensToggle:({k})=>{
   if(!['caps','cables','hide'].includes(k))return;
   const prev=mapLens()||{mode:'build'};lensSet(prev.mode,{...prev,[k]:!prev[k]});lensOpen();
 },
 lensReset:()=>{const prev=mapLens();if(prev){Object.assign(cam,prev.home);MAP_LENSES.delete(S);FRAME.length=0;}closeModal();lensBar();},
 lensFind:()=>{closeModal();findOpen();},
 lensLinks:()=>{closeModal();if($('dash').hidden)ACT.dash();ACT.dashTab({k:'links'});}
});
// Hover, keyboard focus and a touch held on a candidate highlight the same geometry.
function lensPreview(e){
  const b=e.target.closest?.('[data-preview]');
  if(!b)return;
  UI.previewLink=/out|cancel|up/.test(e.type)?null:b.dataset.preview;
  FRAME.length=0;
}
for(const e of ['pointerover','pointerout','pointerdown','pointerup','pointercancel','focusin','focusout'])$('panel').addEventListener(e,lensPreview);
function lensOverlay(ML,ks){
  const p=planResume(),id=UI.previewLink,cr=!pzOn()&&UI.custRoute?custRouteInfo(UI.custRoute):null;
  if(!p&&!id&&!cr)return;
  const l=id&&S.links.find(x=>x.id===id);
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  const stroke=(pts,k,color,dash,w=4)=>{
    ctx.beginPath();
    for(let i=0;i<pts.length;i++){const [x,y]=toS(pts[i][0],pts[i][1],k);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
    ctx.strokeStyle='#1E2640';ctx.lineWidth=w+3;ctx.stroke();ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();ctx.setLineDash([]);
  };
  for(const k of ks){
    if(p){const a=CITY[p.a],b=CITY[p.b],m=CITY[p.mid]||a,x=a.x+wrapDx(a.x,m.x);
      stroke([[a.x,a.y],[x,m.y],[x+wrapDx(m.x,b.x),b.y]],k,'#FFEB82',[8,5]);}
    if(l)stroke(linkGeom(l,ML.PI.get(edgeKey(l))).pts,k,'#FF4F9A',[]);
    if(cr){
      for(let gi=0;gi<ML.LG.length;gi++){
        const hit=ML.LG[gi].some(x=>cr.linkIds.has(x.id)||cr.edgeKeys.has(edgeKey(x)));
        if(!hit)continue;
        ctx.beginPath();
        const pts=ML.GM[gi].pts;
        for(let i=0;i<pts.length;i++){const [x,y]=toS(pts[i][0],pts[i][1],k);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
        ctx.strokeStyle='rgba(0,229,255,.32)';ctx.lineWidth=13;ctx.stroke();
      }
      for(const c of cr.endpoints){
        const C=CITY[c];if(!C)continue;
        const [x,y]=toS(C.x,C.y,k);
        ctx.beginPath();ctx.arc(x,y,14,0,7);ctx.strokeStyle='#00E5FF';ctx.lineWidth=3;ctx.stroke();
        ctx.beginPath();ctx.arc(x,y,20,0,7);ctx.strokeStyle='rgba(0,229,255,.45)';ctx.lineWidth=2;ctx.stroke();
      }
    }
  }
  ctx.restore();
}
