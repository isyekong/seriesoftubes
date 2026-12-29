// A lightweight vector atlas using the same projection as the playable map.
// It never re-runs routing while scrubbing the annual archive.
const hubLayers=()=>({
  traffic:opsT('流量','Traffic'),market:opsT('市场需求','Demand'),margin:opsT('商业收益','Earnings'),
  risk:opsT('网络风险','Risk'),rival:opsT('价格竞争','Competition'),works:opsT('工程建设','Works'),
  assets:opsT('设备老化','Equipment'),influence:opsT('区域影响力','Influence')
});
const hubEventLabels=()=>({
  migrate:opsT('开始接管','Takeover started'),merge:opsT('整合验收','Integration audited'),
  unit:opsT('成立子公司','Subsidiary established'),award:opsT('联合投标签约','Joint bid signed'),
  bid:opsT('联合项目验收','Joint project audited'),tech:opsT('技术投产','Technology online'),
  cable:opsT('海缆投产','Subsea launch'),hub:opsT('区域枢纽形成','Regional hub established')
});
let HUB_LAND='';
function hubAtlas(){
  const t=opsT,g=hubG(),u=hubDraft(),h=g.history[u.period],snap=h||hubSnapshot(R);
  const layer=h?'traffic':u.layer,legend=hubLayers(),ev=hubEventLabels(),score={},detail={},seen=new Set(snap.c);
  const regions=[...new Set(snap.c.map(c=>CITY[c].reg))].sort();
  const region=regions.includes(u.region)?u.region:'all';
  const sites=snap.c.filter(c=>region==='all'||CITY[c].reg===region);
  const palette=['#3184d2','#087d7c','#e2851d','#e24962'];
  for(const c of sites){score[c]=0;detail[c]='';}
  if(!h){
    const routes=omRoutes(),margin={},rev=(c,n)=>margin[c]=(margin[c]||0)+n/2;
    if(layer==='margin'){
      for(const z of omLedger(R).rows)for(const c of z.x.k.split('|'))rev(c,z.income-z.cost);
      for(const x of g.units){const a=hubUnitLedger(x,R);for(const c of [x.a,x.b])rev(c,a.income-a.cost);}
      for(const l of S.links)for(const c of [l.a,l.b])rev(c,-(l.mo||0));
    }
    for(const c of sites){
      let z=0;
      if(layer==='traffic'){z=R.nodeLoad[c]||0;detail[c]=fmtG(z);}
      if(layer==='market'||layer==='rival'){
        for(const v of routes.values())if(v.a===c||v.b===c){
          const p=omQuote(v);z+=layer==='market'?p.pool:p.war?p.war.cut:Math.max(0,1-p.index);
        }
        detail[c]=layer==='market'?fmtG(z):pct(Math.min(1,z));
      }
      if(layer==='margin'){const val=margin[c]||0;z=Math.max(0,val);detail[c]=hubMo(val);}
      if(layer==='risk'){
        const group=[...routes.values()].filter(v=>v.a===c||v.b===c);
        z=group.filter(v=>v.cap>0).length<2?1:Math.max(...group.map(v=>v.use));
        detail[c]=z===1?t('单点或满载','Single path or full'):pct(z);
      }
      if(layer==='works'){z=S.links.filter(l=>(l.a===c||l.b===c)&&l.ready>S.day).length;detail[c]=String(z);}
      if(layer==='assets'){z=hubPlant(c).age;detail[c]=(z/365).toFixed(1)+t(' 年',' yr');}
      if(layer==='influence'){z=hubAttract(c);detail[c]=pct(z);}
      score[c]=z;
    }
  }
  if(!HUB_LAND)HUB_LAND=COAST.map(pts=>`<path d="M${pts.map(([x,y])=>Math.round(x)+','+Math.round(y)).join('L')}Z"/>`).join('');
  let view=`0 0 ${W} ${H}`,unit=1;
  if(region!=='all'&&sites.length){
    const xs=sites.map(c=>CITY[c].x),ys=sites.map(c=>CITY[c].y),x=Math.min(...xs),y=Math.min(...ys);
    const dx=Math.max(...xs)-x,dy=Math.max(...ys)-y,w=Math.max(250,dx+90,2*dy+120);
    view=[x+(dx-w)/2,y+(dy-w/2)/2,w,w/2].join(' ');unit=w/W;
  }
  const peak=Math.max(1,...Object.values(score));
  let lines='',dots='';
  for(const k of snap.pairs){
    const [a,b]=k.split('|');if(!seen.has(a)||!seen.has(b))continue;
    if(region!=='all'&&CITY[a].reg!==region&&CITY[b].reg!==region)continue;
    const A=CITY[a],B=CITY[b],dx=B.x-A.x,shift=dx>W/2?-W:dx< -W/2?W:0;
    const line=offset=>`M${A.x+offset} ${A.y}L${B.x+shift+offset} ${B.y}`;
    lines+=line(0)+(shift?line(-shift):'');
  }
  const sorted=sites.sort((a,b)=>score[b]-score[a]);
  for(const c of sorted.slice().reverse()){
    const {x,y}=CITY[c],i=Math.min(3,Math.floor(4*score[c]/peak));
    dots+=`<circle cx="${x}" cy="${y}" r="${(7+i*3)*unit}" fill="${palette[i]}" stroke="white" stroke-width="${2*unit}"><title>${hubEscCity(c)} ${detail[c]}</title></circle>`;
  }
  const archive=[[-1,t('当前','Live')],...g.history.map((x,i)=>[i,dateStr(x.d)])];
  return `<section class="hub-card">
    <div class="hub-actions">${opsSelect(t('年度回放','Archive'),'period',{},archive,h?u.period:-1)}
    ${opsSelect(t('全球与区域','Region'),'region',{},[['all',t('全球','World')],...regions.map(k=>[k,k])],region)}
    ${h?'':opsSelect(t('图层','Layer'),'atlas',{},Object.entries(legend),layer)}</div>
    <svg class="hub-globe" role="img" aria-label="${esc(h?dateStr(h.d):legend[layer])}" viewBox="${view}" width="100%"><g fill="#aedf8b" stroke="#578266" stroke-width="${2*unit}">${HUB_LAND}</g>
    <path d="${lines}" stroke="#223e66" stroke-opacity=".72" stroke-width="${3*unit}" fill="none"/>${dots}</svg>
    <div class="hub-row"><b>${hubDate(snap.d)} · ${sites.length} POP</b>
    ${h?'':`<small>${t('低','Low')} ${palette.map(c=>`<i class="hub-dot" style="background:${c}"></i>`).join(' ')} ${t('高','High')}</small>`}</div>
    ${!h&&layer==='margin'?`<p class="hub-meta">${t('按两端均分市场销售和子公司毛利，减去线路月租。','Market and subsidiary margin, less span rental, split between endpoints.')}</p>`:''}
    ${!h&&layer==='influence'?`<p class="hub-meta">${t('持续履约且服务良好的城市会吸引更多产业。两端枢纽可将市场规模提升至 1.5 倍。','Well-served projects attract activity. Two mature hubs can raise local demand by up to 50%.')}</p>`:''}
    <div class="hub-stats">${hubStat(t('现金','Cash'),fmt$(snap.cash))} ${hubStat(t('全网月结余','Network margin'),fmt$(snap.net))} ${hubStat(t('交付流量','Served'),fmtG(snap.served))}</div>
    ${h?'':`<div class="hub-actions">${sorted.slice(0,6).map(c=>opsBtn(hubEscCity(c)+' · '+detail[c],'focus',{city:c})).join('')}</div>`}
  </section>
  <section class="hub-card"><h3>${t('网络年鉴','Network journal')}</h3>
  <p class="hub-meta">${t('启用后每年留存一张拓扑快照，最近 20 期可回放。','Keeps the last 20 annual topology snapshots from activation.')}</p>
    ${g.events.map(e=>hubKv(hubDate(e.d),ev[e.k]+(e.c?' · '+hubEscCity(e.c):''))).join('')}
    ${btn(tr('common.share'),'share',{},'sm')}</section>`;
}
