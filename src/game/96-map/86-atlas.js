// The archive is an independent, immutable scene on the main Canvas. The
// simulator never receives a historical topology, camera or clock speed.
let HUB_ATLAS=null;
function hubAtlasEnd(){
  const m=HUB_ATLAS;
  if(!m)return;
  if(m.s===S)Object.assign(cam,m.camera);
  m.bar.remove();m.banner.remove();document.body.classList.remove('atlas-archive');HUB_ATLAS=null;FRAME.length=0;
}
function hubAtlasZoom(m,c){
  if(c&&isCity(c)){
    cam.x=CITY[c].x;cam.y=CITY[c].y;cam.z=clamp(6,ZMIN,ZMAX);
  }else{
    const sites=m.data.sites;
    if(!sites.length)return;
    const xs=sites.map(id=>CITY[id].x),ys=sites.map(id=>CITY[id].y);
    const a=Math.min(...xs),b=Math.max(...xs),y=Math.min(...ys),z=Math.max(...ys);
    cam.z=clamp(Math.min((CW-90)/Math.max(b-a,1),(CH-280)/Math.max(z-y,1)),ZMIN,4);
    cam.x=(a+b)/2;cam.y=(z+y)/2+Math.min(80,CH*.08)/cam.z;
  }
  FRAME.length=0;
}
const hubAtlasControl=(label,op,cls='sm ghost')=>btn(label,'hubAtlasView',{op},cls);
function hubAtlasSelect(op,label,list,value){
  return `<select aria-label="${esc(label)}" data-chg="hubAtlasView" data-args='${JSON.stringify({op})}'>${list.map(([k,v])=>
    `<option value="${esc(k)}"${String(k)===String(value)?' selected':''}>${esc(v)}</option>`).join('')}</select>`;
}
function hubAtlasMarkers(m){
  const labels=hubEventLabels(),byIndex=new Map(),list=[];
  const j=m.j;
  let n=0;
  for(const x of j.marks){
    while(n+1<m.count&&j.frames[n+1].d<=x.d)n++;
    if(j.frames[n]?.d!==x.d)continue;
    const label=hubMarkText(x,labels);
    if(!byIndex.has(n))byIndex.set(n,[]);
    byIndex.get(n).push(label);
    list.push([n,dateStr(x.d)+' · '+label]);
  }
  m.marks=byIndex;
  return list;
}
function hubAtlasControls(m){
  const {j,count,bar}=m,pick=hubAtlasSelect,act=hubAtlasControl;
  const periods=hubJournalPeriods().reverse().filter(i=>j.frames[i].base);
  const marks=count?hubAtlasMarkers(m):[];
  bar.innerHTML=`<div class="atlas-row atlas-nav"><div data-live>${pick('layer',tr('ops.map.layer'),Object.entries(hubLayers()),m.layer)}</div>
    <strong data-date></strong>
    ${pick('region',tr('ops.atlas.region'),[['all',tr('ops.atlas.world')],...Object.entries(REG)],m.data.region)}
    ${act(tr('ops.map.journal'),'details')}
    ${btn('×','hubAtlasView',{op:'exit'},'sm ghost',false,'',` aria-label="${tr('common.close')}"`)}</div>
    <div data-live class="atlas-row"><div class="hub-legend">${tr('ops.map.low')}<i></i>${tr('ops.map.high')}</div><span data-legend></span></div>
    <div data-picked></div>
    ${count?`<div class="atlas-row atlas-play">
      ${act(tr('ops.atlas.play'),'play','sm sun')}
      <input class="tide-seek" aria-label="${tr('ops.map.journal')}" type="range" min="0" max="${count}" value="${m.index}">
      ${pick('speed',tr('ops.atlas.speed'),[.5,1,2,4,8].map(n=>[n,n+'×']),m.speed)}
      ${act(tr('fedui.now'),'live')}</div>
      <div data-archive class="atlas-row">
        ${pick('year',tr('ops.atlas.history'),periods.map(i=>[i,tr('ops.empire.year',{y:cal(j.frames[i].d).y})]),m.index)}
        ${pick('chapter',tr('ops.atlas.milestones'),[['',tr('ops.atlas.milestones')],...marks],'')}
        ${act(tr('ops.atlas.compare'),'compare')}</div>`:''}`;
  m.banner.innerHTML=`<strong>${tr('ops.atlas.history')}</strong><div data-snapshot></div><div data-chapter aria-live="polite"></div>`;
  if(count)bar.querySelector('input').addEventListener('input',e=>{
    hubAtlasPause(m);hubAtlasSeek(j,count,+e.target.value);
  });
  hubAtlasCaption(m);
}
function hubAtlasPause(m){
  m.playing=false;m.elapsed=0;
  const b=m.bar.querySelector('.atlas-play .b');if(b)b.textContent=tr('ops.atlas.play');
}
function hubAtlasCaption(m){
  const {bar,h,data,index,count}=m,pick=k=>bar.querySelector(k)||m.banner.querySelector(k);
  document.body.classList.toggle('atlas-archive',!!h);m.banner.hidden=!h;
  pick('[data-date]').hidden=!h;
  for(const el of bar.querySelectorAll('[data-live]'))el.hidden=!!h;
  if(count){
    pick('input').value=index;
    pick('[data-archive]').hidden=!h;
  }
  pick('[data-snapshot]').textContent='';
  pick('[data-chapter]').textContent='';
  pick('[data-picked]').replaceChildren();
  if(!h){
    const {impact,region}=data;
    pick('[data-legend]').textContent=impact?hubImpactText(region==='all'?impact.global:impact.regions[region]):
      m.layer==='risk'?tr('ops.atlas.exposure'):m.layer==='market'&&data.trend.size?'↑ '+tr('ops.atlas.market'):
      m.layer==='margin'?fmt$(data.peak):m.layer==='traffic'?fmtG(data.peak):'';
    return;
  }
  pick('[data-date]').textContent=dateStr(h.d);
  const [year,mark]=pick('[data-archive]').querySelectorAll('select');
  let base=index;
  while(base>0&&!m.j.frames[base].base)base--;
  year.value=base;mark.value=m.marks.has(index)?index:'';
  const pin=m.pin,frame=data.net;
  const text=[frame.cities.size+' POP',frame.links.size+' '+tr('ops.atlas.lines'),fmtG(h.served),
    tr('common.revenue')+' '+fmt$(h.rev),tr('common.costs')+' '+fmt$(h.cost),tr('ops.atlas.cash')+' '+fmt$(h.cash)];
  if(pin){
    const delta=(v,fmt=n=>n)=>(v>=0?'+':'')+fmt(v);
    text.push('Δ '+dateStr(pin.d)+' · '+delta(frame.cities.size-pin.cities.size)+' POP · '+
      delta(frame.links.size-pin.links.size)+' '+tr('ops.atlas.lines')+' · '+delta(h.net-pin.net,fmt$));
  }
  pick('[data-snapshot]').textContent=text.join(' · ');
  const b=pick('[data-archive] .b');
  b.textContent=pin?tr('ops.atlas.unpin'):tr('ops.atlas.compare');
  b.setAttribute('aria-pressed',String(!!pin));
  pick('[data-chapter]').textContent=(m.marks.get(index)||[]).join('  ·  ');
}
function hubAtlasShow({layer,period=-1,region='all',index}={}){
  if(!opsOn()||!UI.started||S.lost||!own(hubLayers(),layer))return;
  const viewpoint=HUB_ATLAS&&!HUB_ATLAS.h&&period<0&&region===HUB_ATLAS.data.region?{...cam}:null;
  opsTideMapStop();hubAtlasEnd();closeModal();
  const j=S.journal,count=j?.frames.length||0;
  if(layer==='history'&&index===undefined&&period<0&&count)index=0;
  const data=hubAtlasData(layer,region,Number.isInteger(period)?period:-1,index),h=data.h;
  if(isPhone()||h){UI.sel=null;UI.leftOpen=false;UI.confirm=null;renderPanel();renderLeft();renderTabbar();}
  const bar=document.createElement('section'),banner=document.createElement('section');
  banner.id='hubAtlasTitle';
  bar.id='hubAtlasBar';bar.className='atlas-player';
  const u=hubDraft();u.layer=layer;u.period=h?period:-1;u.region=data.region;
  const m=HUB_ATLAS={s:S,data,h,layer:layer==='history'?'topology':layer,r:R,bar,banner,camera:{...cam},
    j,count,index:data.index??count,playing:false,elapsed:0,speed:1,pin:null,hit:null};
  if(viewpoint)Object.assign(cam,viewpoint);
  else if(data.sites.length&&(h||data.region!=='all'))hubAtlasZoom(m);
  hubAtlasControls(m);document.body.append(banner,bar);FRAME.length=0;
}
// Fixed high-water mark while the slider is open. Playback advances via
// deltas. Random seeks start from the nearest yearly checkpoint.
function hubAtlasSeek(j,count,i){
  const m=HUB_ATLAS;
  if(!m||!opsOn()||m.s!==S||S.journal!==j||m.count!==count||i<0||i>count||!Number.isInteger(i))return;
  const {region}=m.data;
  if(i===count){
    hubAtlasPause(m);m.pin=null;
    m.data=hubAtlasData(m.layer,region);m.h=null;m.r=R;
  }else{
    if(!m.h&&(UI.sel||UI.leftOpen)){
      UI.sel=null;UI.leftOpen=false;UI.confirm=null;renderPanel();renderLeft();renderTabbar();
    }
    let net;
    if(m.h&&i===m.index+1){net=m.data.net;journalApply(net,j.frames[i]);}
    else net=journalAt(j,i);
    m.data=hubHistoric(i,net,region);m.h=m.data.h;
  }
  m.index=i;m.hit=null;m.paths=null;
  hubAtlasCaption(m);FRAME.length=0;
}
function hubAtlasStep(dt){
  const m=HUB_ATLAS;
  if(!m?.playing||m.s!==S||!$('modal').hidden||document.hidden)return;
  m.elapsed+=Math.min(250,dt)*m.speed;
  const interval=m.marks.has(m.index)?1450:550;
  if(m.elapsed<interval)return;
  m.elapsed-=interval;
  if(m.index+1<m.count)hubAtlasSeek(m.j,m.count,m.index+1);
  if(m.index>=m.count-1)hubAtlasPause(m);
}
Object.assign(ACT,{
  hubAtlasView:({v,op,day})=>{
    const m=HUB_ATLAS;
    if(op==='mark'){
      const index=S?.journal?.frames.findLastIndex(f=>f.d===day);
      if(index>=0)hubAtlasShow({layer:'history',index});
      return;
    }
    if(!op||op==='layer')return hubAtlasShow({layer:v,region:m?.data.region});
    if(!m||m.s!==S)return;
    if(op==='exit'||op==='details'){
      hubAtlasEnd();if(op==='details'&&opsOn())hubOpen({tab:'atlas'});return;
    }
    if(op==='speed'&&[.5,1,2,4,8].includes(+v)){m.speed=+v;return;}
    if(op==='play'&&m.count){
      if(m.playing)return hubAtlasPause(m);
      if(m.index>=m.count-1){hubAtlasSeek(m.j,m.count,0);hubAtlasZoom(m);}
      m.playing=true;m.bar.querySelector('.atlas-play .b').textContent=tr('ops.atlas.pause');return;
    }
    if(op==='compare'&&m.h){
      const {net}=m.data;
      m.paths=null;m.pin=m.pin?null:{d:m.h.d,net:m.h.net,cities:new Map(net.cities),links:new Map(net.links)};
      hubAtlasCaption(m);FRAME.length=0;return;
    }
    if(op==='region'&&(v==='all'||own(REG,v))){
      m.data=m.h?hubHistoric(m.index,m.data.net,v):hubAtlasData(m.layer,v);
      m.paths=null;hubDraft().region=v;hubAtlasZoom(m);hubAtlasCaption(m);return;
    }
    if(op==='live'||op==='year'||op==='chapter'&&v!==''){
      hubAtlasPause(m);hubAtlasSeek(m.j,m.count,op==='live'?m.count:+v);
      if(op!=='live')hubAtlasZoom(m);
    }
  }
});
function hubAtlasInfo(c){
  const m=HUB_ATLAS;
  if(!m||m.h||m.s!==S||!opsOn())return '';
  if(m.r!==R){m.r=R;m.data=hubAtlasData(m.layer,m.data.region);}
  return own(m.data.detail,c)?hubKv(hubLayers()[m.layer],m.data.detail[c]):'';
}
const atlasPair=row=>row[1]<row[2]?row[1]+'|'+row[2]:row[2]+'|'+row[1];
const atlasRegion=(m,a,b)=>m.data.region==='all'||[a,b].some(c=>CITY[c].reg===m.data.region);
function hubArchivePaths(m){
  if(m.paths)return m.paths;
  const paths=new Map(),shapes=new Map();
  const add=row=>{
    const [id,a,b,,,index]=row;
    if(paths.has(id)||!atlasRegion(m,a,b))return;
    const p=m.j.paths?.[index];
    // Early journal rows only recorded the endpoints. A dotted connector
    // explicitly distinguishes these from measured physical trajectories.
    const key=p?.length?index:atlasPair(row);
    if(!shapes.has(key)){
      const pts=[];
      if(p?.length)for(let i=0;i<p.length;i+=2)pts.push([p[i]/64,p[i+1]/64]);
      else pts.push([CITY[a].x,CITY[a].y],[CITY[a].x+wrapDx(CITY[a].x,CITY[b].x),CITY[b].y]);
      shapes.set(key,{pts,box:ptsBox(pts),legacy:!p?.length});
    }
    paths.set(id,shapes.get(key));
  };
  for(const row of m.data.net.links.values())add(row);
  if(m.pin)for(const row of m.pin.links.values())add(row);
  return m.paths=paths;
}
function hubAtlasStroke(geometry,color,width,dash,ks){
  const {pts,box}=geometry;
  const offY=(box[1]-cam.y)*cam.z>CH/2+12||(box[3]-cam.y)*cam.z< -CH/2-12;
  if(offY)return;
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();
  for(const k of ks){
    if((box[0]+k*W-cam.x)*cam.z>CW/2+12||(box[2]+k*W-cam.x)*cam.z< -CW/2-12)continue;
    for(let i=0;i<pts.length;i++){
      const [x,y]=toS(pts[i][0],pts[i][1],k);
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }
  }
  ctx.stroke();
}
function hubAtlasTap(x,y){
  const m=HUB_ATLAS;
  if(!m?.h)return;
  hubAtlasPause(m);
  const ks=wideKs(),field=m.bar.querySelector('[data-picked]');
  let nearest=14,c;
  for(const id of m.data.sites)for(const k of ks){
    const [a,b]=toS(CITY[id].x,CITY[id].y,k),d=Math.hypot(a-x,b-y);
    if(d<nearest){c=id;nearest=d;}
  }
  if(c){
    const [,gen,n,ix,pni,down]=m.data.net.cities.get(c);
    m.hit={c};hubAtlasZoom(m,c);
    field.textContent=cityName(c)+' · '+n+' × '+RG[gen].n+(ix!==undefined?' · IX '+ix+' · PNI '+pni:'')+
      (down?' · '+tr('ops.atlas.outage'):'');
    return;
  }
  const list=[];
  for(const [id,g] of hubArchivePaths(m)){
    const d=linkHitDistance(x,y,13,g,ks);
    if(d<13&&m.data.net.links.has(id))list.push({id,d});
  }
  list.sort((a,b)=>a.d-b.d);
  if(!list.length){m.hit=null;field.replaceChildren();FRAME.length=0;return;}
  const i=(list.findIndex(a=>a.id===m.hit?.id)+1)%list.length;
  const {id}=list[i],row=m.data.net.links.get(id);
  const [,a,b,flags,cap,,sys,ch,pairs]=row;
  m.hit={id};FRAME.length=0;
  const title=cityName(a)+' ↔ '+cityName(b)+' · '+fmtG(cap)+' · '+id;
  const parts=[title];
  if(sys)parts.push(sys+' · '+ch+' λ'+(pairs?' · '+pairs+' FP':''));
  if(flags&8)parts.push(tr('ops.atlas.works'));
  if(flags&16)parts.push(tr('ops.atlas.outage'));
  if(list.length>1)parts.push((i+1)+' / '+list.length);
  field.textContent=parts.join(' · ');
}
function hubAtlasLedgerTap(x,y){
  const m=HUB_ATLAS;
  if(!m||m.h||!['margin','influence'].includes(m.layer))return false;
  const city=pickCity(x,y)?.id;
  if(city&&S.pops[city]){
    ACT.hubPanel({part:'ledger',city});return true;
  }
  const ml=mapLinks(S.day),ks=spanKs(ml.xs),hits=[];
  for(let i=0;i<ml.GM.length;i++){
    const d=linkHitDistance(x,y,12,ml.GM[i],ks);
    if(d<12)for(const l of ml.LG[i])hits.push({id:l.id,d});
  }
  if(!hits.length)return false;
  hits.sort((a,b)=>a.d-b.d);
  const n=UI.sel?.type==='link'?hits.findIndex(h=>h.id===UI.sel.id):-1;
  ACT.hubPanel({part:'ledger',id:hits[(n+1)%hits.length].id});return true;
}
function hubAtlasInk(f){
  return f<0?'#C6283E':f<.25?'#2463D1':f<.5?'#00B88B':f<.75?'#FAAE18':'#E93B77';
}
function hubAtlasDraw(ks){
  const m=HUB_ATLAS;if(!m)return;
  if(m.r!==R&&!m.h){m.r=R;m.data=hubAtlasData(m.layer,m.data.region);hubAtlasCaption(m);}
  const {h,sites,score,peak,net,lines,trend}=m.data;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  if(h){
    const paths=hubArchivePaths(m),wide=wideKs();
    if(m.pin)for(const [id,g] of paths)if(!net.links.has(id))hubAtlasStroke(g,'#C6283E',3,[3,4],wide);
    for(const [id,g] of paths){
      const row=net.links.get(id);
      if(!row)continue;
      const flags=row[3],selected=m.hit?.id===id;
      const color=selected?'#FF4F9A':flags&16?'#B3263D':m.pin&&!m.pin.links.has(id)?'#008C5F':
        flags&8?'#C87E11':flags&1?'#225EAE':'#24385F';
      hubAtlasStroke(g,color,selected?6:2.5,g.legacy?[2,5]:flags&24?[7,4]:[],wide);
    }
  }else if(['margin','traffic','works'].includes(m.layer)){
    const ml=mapLinks(S.day),wide=spanKs(ml.xs);
    for(let i=0;i<ml.GM.length;i++){
      const group=ml.LG[i],l=group[0];
      if(!atlasRegion(m,l.a,l.b))continue;
      const n=group.reduce((v,q)=>v+(lines[q.id]||0),0);
      if(!n)continue;
      const fraction=m.layer==='margin'?n/peak:m.layer==='traffic'?n/group.length:n;
      hubAtlasStroke(ml.GM[i],hubAtlasInk(fraction),3,m.layer==='works'?[8,4]:[],wide);
    }
  }
  ctx.setLineDash([]);
  for(const c of sites){
    const a=CITY[c],fraction=h?0:score[c]/peak,size=h?5:9+14*Math.abs(fraction);
    for(const k of ks){
      const [x,y]=toS(a.x,a.y,k);if(x< -32||x>CW+32||y< -32||y>CH+32)continue;
      ctx.globalAlpha=h?1:.54;
      ctx.fillStyle=h?net.cities.get(c)[5]?'#D52840':m.pin&&!m.pin.cities.has(c)?'#00B88B':'#FF4F9A':hubAtlasInk(fraction);
      ctx.strokeStyle='#182642';ctx.lineWidth=h?2:1;ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();ctx.stroke();
      if(h&&(sites.length<20||cam.z>=2)||trend?.has(c)){
        ctx.globalAlpha=1;ctx.fillStyle='#182642';ctx.font='800 12px sans-serif';ctx.textAlign='center';
        ctx.fillText(h?cityName(c):'↑',x,y-10);
      }
    }
  }
  ctx.restore();
}
