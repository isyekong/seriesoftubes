// A temporary map overlay. It owns neither the game clock nor the camera.
// Keying expensive geometry/flow inspection to the route result keeps scrubbing
// independent of network size and avoids touching the route worker.
let TIDE_MAP=null;
function opsTideMapStop(){
  if(!TIDE_MAP)return;
  clearInterval(TIDE_MAP.timer);
  TIDE_MAP.el.remove();TIDE_MAP=null;FRAME.length=0;
}
function opsTideMapValid(){
  return TIDE_MAP&&TIDE_MAP.s===S&&UI.started&&opsOn()&&R.tide&&!S.lost&&!SPM&&TIDE_MAP.lens===mapLens();
}
function opsTideMapStart(){
  opsTideMapStop();hubAtlasEnd();
  // The map may be launched from a link inspector or a phone goals sheet.
  // Dismiss that sheet so the forecast controls remain reachable.
  if(isPhone()&&(UI.sel||UI.leftOpen)){
    UI.sel=null;UI.leftOpen=false;UI.confirm=null;
    renderPanel();renderLeft();renderTabbar();
  }
  const el=document.createElement('section'),v=opsTideInspector();
  el.id='tideBar';el.setAttribute('aria-label',tr('ops.map.tide_map'));
  el.innerHTML=`<div class="tide-cap"><output></output>
    <button type="button" data-act="tideExit" aria-label="${tr('common.close')}">×</button></div>
    <div class="tide-horizon">
      ${[['today',tr('ops.map.today')],['next',tr('ops.map.tomorrow')],['weekend',tr('ops.map.weekend')]].map(([k,n])=>segB(n,'tideDisplay',{k},v.when===k)).join('')}
      ${segB(tr('ops.map.day_night'),'tideDisplay',{k:'shade'},v.shade)}
    </div>
    <div class="tide-controls">
      ${btn(tr('ops.extra.live_3'),'tideLive',{},'sm ghost')}${btn(tr('ops.extra.replay'),'tideReplay',{},'sm')}${opsTideSeek(v.hour)}${btn(tr('ops.extra.inspect_3'),'tideReturn',{},'sm ghost')}
    </div>`;
  document.body.appendChild(el);
  const ref=v.scope.slice(2);
  const c=v.scope.startsWith('l/')?S.links.find(l=>l.id===ref)?.a:v.scope.startsWith('p/')?S.transit.find(l=>l.id===ref)?.city:ref;
  TIDE_MAP={s:S,place:isCity(c)?c:S.home,lens:mapLens(),el,timer:0,slider:el.querySelector('input'),out:el.querySelector('output')};
  el.addEventListener('input',e=>{
    if(!opsTideMapValid())return opsTideMapStop();
    if(e.target!==TIDE_MAP.slider)return;
    if(TIDE_MAP.timer)ACT.tideReplay();
    if(TIDE_MAP.live)ACT.tideLive();
    v.hour=clamp(+e.target.value,0,23);FRAME.length=0;
    opsTideMapRead(v);
  });
  opsTideMapRead(v);FRAME.length=0;
}
function opsTideMapRead(v){
  const m=TIDE_MAP;
  if(!m)return;
  const n=m.plot?.total[v.hour],local=v.hour+opsTideZone(m.place);
  const txt=dateStr(opsTideDate(v))+' · '+opsTideHH(v.hour)+' UTC · '+cityName(m.place)+' '+opsTideHH((local+24)%24)+
    (local<0?' (−1)':local>=24?' (+1)':'')+(n!=null?' · '+fmtG(n):'');
  if(m.out.textContent!==txt)m.out.textContent=txt;
  m.slider.value=String(v.hour);
}
function tideDisplayButtons(m,v){
  for(const b of m.el.querySelectorAll('[data-act=tideDisplay]')){
    const {k}=JSON.parse(b.dataset.args),on=k==='shade'?v.shade:k===v.when;
    b.className=on?'b pink sm':'b ghost sm';b.setAttribute('aria-pressed',String(on));
  }
}
Object.assign(ACT,{
  tideDisplay:({k})=>{
    if(!opsTideMapValid()||!['today','next','weekend','shade'].includes(k))return;
    const m=TIDE_MAP,v=opsTideInspector();
    if(k==='shade')v.shade=!v.shade;
    else{if(m.live)ACT.tideLive();v.when=k;m.r=null;}
    tideDisplayButtons(m,v);opsTideMapRead(v);FRAME.length=0;
  },
  tideLive:()=>{
    if(!opsTideMapValid())return opsTideMapStop();
    const m=TIDE_MAP;
    if(m.timer)ACT.tideReplay();
    m.live=!m.live;
    if(m.live){opsTideInspector().when='today';m.r=null;tideDisplayButtons(m,opsTideInspector());}
    m.el.querySelector('[data-act=tideLive]').className=m.live?'b pink sm':'b ghost sm';
    FRAME.length=0;
  },
  tideReplay:()=>{
    if(!opsTideMapValid())return opsTideMapStop();
    const m=TIDE_MAP,v=opsTideInspector(),b=m.el.querySelector('[data-act=tideReplay]');
    if(m.live)ACT.tideLive();
    if(m.timer){
      clearInterval(m.timer);m.timer=0;b.textContent=tr('ops.extra.replay');
    }else{
      b.textContent=tr('ops.atlas.pause');
      m.timer=setInterval(()=>{
        if(!opsTideMapValid())return opsTideMapStop();
        if(document.hidden||!$('modal').hidden)return;
        v.hour=(v.hour+1)%24;opsTideMapRead(v);FRAME.length=0;
      },550);
    }
  },
  tideExit:opsTideMapStop,
  tideReturn:()=>{opsTideMapStop();if(opsOn())hubOpen({tab:'tide'});}
});
function opsTideShade(h,ks){
  // Equirectangular longitude. Fade dawn and dusk over two hours rather than
  // drawing a hard line through the cities that straddle a time zone.
  const w=W*cam.z;
  for(const k of ks){
    const x=(k*W-cam.x)*cam.z+CW/2,g=ctx.createLinearGradient(x,0,x+w,0);
    for(let j=0;j<=24;j++){
      const local=(h+12+j)%24,opacity=.35*clamp((Math.abs(local-12)-5)/2,0,1);
      g.addColorStop(j/24,'rgba(14,24,81,'+opacity+')');
    }
    ctx.fillStyle=g;ctx.fillRect(x,0,w,CH);
  }
}
function opsTideMap(ML,ks){
  if(!opsTideMapValid()){opsTideMapStop();return ML;}
  const m=TIDE_MAP,v=opsTideInspector();
  if(m.live&&UI.speed){
    const tick=clamp(Math.floor(acc*24/DAY_MS),0,23);
    if(tick!==v.hour){v.hour=tick;opsTideMapRead(v);}
  }
  const h=v.hour;
  if(m.r!==R||m.ml!==ML){
    m.r=R;m.ml=ML;m.hour=-1;
    const d=opsTideDate(v),p=m.plot=opsTidePlot(d);
    m.spans=ML.LG.map(group=>{
      const a=opsTideHours();
      for(const l of group)opsTideAdd(a,p.span(l),1);
      return a;
    });
    m.sites=Object.entries(p.cities).map(([c,a])=>[CITY[c],a,Math.max(...a)]);
    opsTideMapRead(v);
  }
  ctx.save();
  try{
    if(v.shade)opsTideShade(h,ks);
    for(const [city,curve,peak] of m.sites){
      if(!peak||!city)continue;
      const f=curve[h]/peak,r=7+f*Math.min(28,6+Math.log1p(curve[h])*2);
      ctx.fillStyle=f>.85?'rgba(255,182,38,.42)':'rgba(43,122,255,.25)';
      ctx.strokeStyle=f>.85?'#FFC536':'#2463D1';ctx.lineWidth=1.5;
      for(const k of ks){
        const [x,y]=toS(city.x,city.y,k);if(x<-r||x>CW+r||y<-r||y>CH+r)continue;
        ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();ctx.stroke();
      }
    }
  }finally{ctx.restore();}
  if(m.hour!==h){
    const looks=ML.looks.map((l,i)=>{
      if(!l.cap||l.cut||l.bld||l.dark)return {...l,quiet:true};
      const load=m.spans[i][h],u=load/l.cap;
      return {...l,load,u,quiet:true,w0:2+6*Math.min(1,u),col:utilCol(u),pk:load>.01?clamp(Math.round(2+u*8),2,10):0};
    });
    m.hour=h;
    m.frame={...ML,looks,sys:sysMapLines(ML.LG,looks,ML.GM)};
  }
  return m.frame;
}
