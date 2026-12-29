// Both map renderers paint strategic overlays on the same 2D canvas.
let HUB_ATLAS=null;
function hubAtlasEnd(){
  if(!HUB_ATLAS)return;
  if(HUB_ATLAS.s===S)Object.assign(cam,HUB_ATLAS.camera);
  HUB_ATLAS.bar.remove();HUB_ATLAS=null;FRAME.length=0;
}
function hubAtlasShow({layer,period=-1,region='all'}={}){
  if(!opsOn()||!UI.started||S.lost||!own(hubLayers(),layer))return;
  const viewpoint=HUB_ATLAS&&!HUB_ATLAS.h&&period<0?{...cam}:null;
  opsTideMapStop();hubAtlasEnd();closeModal();
  const data=hubAtlasData(layer,region,Number.isInteger(period)?period:-1),h=data.h;
  if(isPhone()||h){UI.sel=null;UI.leftOpen=false;UI.confirm=null;renderPanel();renderLeft();renderTabbar();}
  const bar=document.createElement('section');
  bar.id='hubAtlasBar';
  const u=hubDraft();u.layer=layer;u.period=h?period:-1;u.region=data.region;
  HUB_ATLAS={s:S,data,h,layer,r:R,bar,camera:{...cam}};
  if(viewpoint)Object.assign(cam,viewpoint);
  else if(data.sites.length&&(h||data.region!=='all')){
    const xs=data.sites.map(c=>CITY[c].x),ys=data.sites.map(c=>CITY[c].y);
    const a=Math.min(...xs),b=Math.max(...xs),y=Math.min(...ys),z=Math.max(...ys);
    cam.x=(a+b)/2;cam.y=(z+y)/2;
    cam.z=clamp(Math.min((CW-90)/Math.max(b-a,1),(CH-250)/Math.max(z-y,1)),ZMIN,4);
  }
  const j=S.journal,frames=j?.frames,count=frames?.length||0;
  const cursor=h&&count?Math.max(0,frames.findLastIndex(f=>f.d<=h.d)):count;
  bar.innerHTML=`<div class="hub-actions">
    <b data-snapshot${h?'':' hidden'}>${h?hubDate(h.d)+' · '+data.sites.length+' POP · '+fmtG(h.served):''}</b>
    <label class="hub-select"${h?' hidden':''}><select aria-label="${tr('ops.map.layer')}" data-chg="hubAtlasView">${Object.entries(hubLayers()).map(([k,n])=>`<option value="${k}"${k===layer?' selected':''}>${n}</option>`).join('')}</select></label>
    ${btn(tr('ops.map.journal'),'hubAtlasView',{op:'details'},'sm ghost')}
    ${btn('×','hubAtlasView',{op:'exit'},'sm ghost',false,'',` aria-label="${tr('common.close')}"`)}</div>
    <div class="hub-legend"${h?' hidden':''}>${tr('ops.map.low')}<i></i>${tr('ops.map.high')}</div>
    ${count?`<div class="tide-controls"><input class="tide-seek" aria-label="${tr('ops.map.journal')}" type="range" min="0" max="${count}" value="${cursor}">
      ${btn(tr('netmap.live'),'hubAtlasView',{op:'live'},'sm ghost')}</div>`:''}`;
  if(count)bar.querySelector('input').addEventListener('input',e=>hubAtlasSeek(j,count,+e.target.value));
  document.body.appendChild(bar);FRAME.length=0;
}
// The scrubber takes a fixed high-water mark when opened. New events arriving
// at 8× must not move the frame under a player's finger or trigger a compute.
function hubAtlasSeek(j,count,i){
  const m=HUB_ATLAS;
  if(!m||!opsOn()||m.s!==S||S.journal!==j||i<0||i>count||!Number.isInteger(i))return;
  const {region}=m.data,snapshot=m.bar.querySelector('[data-snapshot]');
  if(i===count){
    m.data=hubAtlasData(m.layer,region);m.h=null;m.r=R;
  }else{
    if(!m.h&&UI.sel){UI.sel=null;UI.confirm=null;renderPanel();renderTabbar();}
    const f=j.frames[i],net=journalAt(j,i);
    const sites=[...net.cities.keys()].filter(c=>region==='all'||CITY[c].reg===region);
    const pairs=[...net.links.values()].map(([,a,b])=>a+'|'+b);
    m.h={d:f.d,served:f.served,pairs};
    m.data={h:m.h,sites,region,peak:1,score:{}};
    snapshot.textContent=dateStr(f.d)+' · '+sites.length+' POP · '+fmtG(f.served);
  }
  snapshot.hidden=!m.h;
  for(const el of m.bar.querySelectorAll('.hub-select,.hub-legend'))el.hidden=!!m.h;
  FRAME.length=0;
}
Object.assign(ACT,{
  hubAtlasView:({v,op})=>{
    if(op==='live'&&HUB_ATLAS){
      const slider=HUB_ATLAS.bar.querySelector('input');if(!slider)return;
      slider.value=slider.max;return hubAtlasSeek(S.journal,+slider.max,+slider.value);
    }
    if(op==='exit'||op==='details'){
      hubAtlasEnd();if(op==='details'&&opsOn())hubOpen({tab:'atlas'});return;
    }
    hubAtlasShow({layer:v,region:HUB_ATLAS?.data.region});
  }
});
function hubAtlasInfo(c){
  const m=HUB_ATLAS;
  if(!m||m.h||m.s!==S||!opsOn())return '';
  if(m.r!==R){m.r=R;m.data=hubAtlasData(m.layer,m.data.region);}
  return own(m.data.detail,c)?hubKv(hubLayers()[m.layer],m.data.detail[c]):'';
}
function hubAtlasDraw(ks){
  const m=HUB_ATLAS;if(!m)return;
  if(m.r!==R&&!m.h){m.r=R;m.data=hubAtlasData(m.layer,m.data.region);}
  const {h,sites,score,peak}=m.data;
  ctx.save();
  if(h){
    // Never paint a modern link or endpoint on top of an older network.
    const included=new Set(sites);
    ctx.lineWidth=3;ctx.strokeStyle='#263B71';ctx.beginPath();
    for(const route of h.pairs){
      const [a,b]=route.split('|');
      if(!included.has(a)&&!included.has(b))continue;
      const A=CITY[a],B=CITY[b];
      for(const k of ks){ctx.moveTo(...toS(A.x,A.y,k));ctx.lineTo(...toS(A.x+wrapDx(A.x,B.x),B.y,k));}
    }
    ctx.stroke();
  }
  for(const c of sites){
    const a=CITY[c],fraction=h?0:score[c]/peak,size=h?5:9+14*Math.abs(fraction);
    for(const k of ks){
      const [x,y]=toS(a.x,a.y,k);if(x< -32||x>CW+32||y< -32||y>CH+32)continue;
      ctx.globalAlpha=h?1:.53;
      ctx.fillStyle=h?'#FF4F9A':fraction<0?'#D52840':fraction<.25?'#2463D1':fraction<.5?'#00B88B':fraction<.75?'#FAAE18':'#E93B77';
      ctx.strokeStyle='#182642';ctx.lineWidth=h?2:1;ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();ctx.stroke();
      if(h&&(sites.length<20||cam.z>=2)){
        ctx.fillStyle='#182642';ctx.font='800 12px sans-serif';ctx.textAlign='center';ctx.fillText(cityName(c),x,y-10);
      }
    }
  }
  ctx.restore();
}
