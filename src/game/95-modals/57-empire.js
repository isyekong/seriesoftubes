// Sharing is local and opt-in. Build each image from numeric totals, never
// serialize the live save, HTML, connection list, customer or network names.
const EMPIRE_PROOF={
  global:N_('ops.empire.global'),boutique:N_('ops.empire.boutique'),
  hyper:N_('ops.empire.hyper'),broker:N_('ops.empire.broker')
};
function empirePanel(){
  const e=S.hub.empire,k=charter(),won=e.won[k],cur=e.years.at(-1),a=e.years.at(-2);
  return `<section class="hub-card"><h3>${won?'🏆 ':''}${tr(CHARTERS[k].n)} · ${tr('ops.empire.goal')}</h3>
    <p>${tr(EMPIRE_PROOF[k])}</p>
    ${hubKv(tr('ops.empire.streak'),won?'★ '+dateStr(won):[a,cur].filter(Boolean).map(x=>tr('ops.empire.year',{y:x.y})+' · '+x.good+'/'+EMPIRE_DAYS).join(' → ')||'0/'+EMPIRE_DAYS)}
    ${hubGo('report',tr('ops.empire.report'))}</section>`;
}
function empirePublic(y,career=false){
  const e=S.hub.empire;
  const years=e.years.filter(a=>career?a.y<=y&&a.y>y-30:a.y===y);
  return years.map(a=>({y:a.y,k:a.k,days:a.days,good:a.good,rev:Math.round(a.rev),cost:Math.round(a.cost),
    peak:Math.round(a.peak),nodes:a.nodes,links:a.links,contracts:a.contracts,faults:a.faults,
    share:a.market?a.share:null,rank:a.rank,award:!!e.won[a.k]&&cal(e.won[a.k]).y===a.y,
    start:a.start,end:a.end,months:a.months.slice(a.start,a.end+1).map(Math.round)}));
}
function empireArt(rows,career){
  if(!rows.length)return '';
  const last=rows.at(-1),first=rows[0],sum=k=>rows.reduce((s,a)=>s+a[k],0);
  const title=career?tr('ops.empire.story'):tr('ops.empire.report');
  const year=a=>tr('ops.empire.year',{y:a.y});
  const vals=career?rows.map(a=>a.rev-a.cost):last.months;
  const lo=Math.min(0,...vals),hi=Math.max(0,...vals),range=Math.max(1,hi-lo);
  const left=40,right=920,step=(right-left)/Math.max(1,vals.length-1);
  const py=v=>Math.round(510-100*(v-lo)/range);
  const pts=vals.map((v,i)=>[Math.round(left+i*step),py(v)]);
  const text=(x,y,t,size=23,col='#d3e3ff')=>`<text x="${x}" y="${y}" fill="${col}" font-size="${size}">${esc(t)}</text>`;
  const field=(i,k,v)=>{const x=40+305*(i%3),y=174+94*Math.floor(i/3);
    return text(x,y,k,19)+text(x,y+38,v,30,'white');};
  const series=rows.some(a=>a.award)?'★ ':'';
  const span=year(first)+(first===last?'':' → '+year(last));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1200" viewBox="0 0 960 600" role="img" aria-label="${esc(title)}" font-family="sans-serif" font-weight="bold">
    <rect width="960" height="600" fill="#16213f" rx="24"/>
    ${text(40,55,title,32,'#ffca42')}${text(40,101,span+'   ·   '+series+tr(CHARTERS[last.k].n)+'   ·   '+sum('days')+tr('ops.map.days'))}
    <path d="M40 126H920" stroke="#52729b"/>
    ${field(0,tr('common.revenue'),fmt$(sum('rev')))}${field(1,tr('common.costs'),fmt$(sum('cost')))}${field(2,tr('ops.empire.margin'),fmt$(sum('rev')-sum('cost')))}
    ${field(3,tr('common.pops')+' / '+tr('common.links'),last.nodes+' / '+last.links)}
    ${field(4,tr('ops.empire.demand'),last.contracts+' · '+fmtG(Math.max(...rows.map(a=>a.peak))))}
    ${field(5,tr('ops.empire.faults'),sum('faults'))}
    ${text(40,375,tr('ops.empire.margin')+' · '+fmt$(lo)+' … '+fmt$(hi),20)}
    <path d="M40 ${py(0)}H920" stroke="#729ac9" stroke-dasharray="6 6"/>
    <polyline points="${pts.map(p=>p.join(',')).join(' ')}" stroke="#49edca" stroke-width="5" stroke-linejoin="round" fill="none"/>
    ${pts.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="6" fill="#49edca"/>`).join('')}
    ${text(40,556,career?span:MONTHS[last.start]+' → '+MONTHS[last.end],20)}
    ${text(550,556,tr('ops.empire.share')+' · '+(last.share===null?'—':pct(last.share)+'   #'+last.rank),20,'#ffca42')}</svg>`;
}
const EMPIRE_SELECTION=new WeakMap();
function empireArchive(){
  const e=S.hub.empire;
  if(!e.years.length)return '';
  const sortedYears=e.years.slice().sort((x,y)=>x.y-y.y);
  const selected=EMPIRE_SELECTION.get(e),a=sortedYears.find(x=>x.y===selected?.y)||sortedYears.at(-1);
  const career=!!selected?.career,rows=empirePublic(a.y,career).sort((x,y)=>x.y-y.y);
  const award=e.won[a.k];
  const data={y:a.y,career};
  const passed=rows.filter(o=>o.good>=EMPIRE_DAYS).length;
  const bestGood=Math.max(0,...rows.map(o=>o.good));
  const streakVal=career?tr('ux.empire_career_stat',{pass:passed,total:rows.length,best:bestGood,need:EMPIRE_DAYS}):
    `${a.good} / ${EMPIRE_DAYS}${tr('ops.extra.d')}`;
  return `<section class="hub-card"><div class="hub-actions">
    ${[false,true].map(c=>btn(c?tr('ops.empire.story'):tr('ops.empire.report'),'empireChoose',{y:a.y,career:c},c===career?'sun sm':'ghost sm')).join('')}
    <label class="hub-select">${tr('ops.empire.through')}<select data-chg="empireChoose" data-args="${esc(JSON.stringify({career}))}">
    ${sortedYears.map(o=>`<option value="${o.y}"${a===o?' selected':''}>${tr('ops.empire.year',{y:o.y})}</option>`).join('')}</select></label></div>
    <div class="empire-preview"><img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(empireArt(rows,career))}"
      data-year="${a.y}" data-story="${+career}" alt="${esc(career?tr('ops.empire.story'):tr('ops.empire.report'))}"></div>
    ${hubKv(tr('ops.empire.streak'),streakVal)}
    ${award&&cal(award).y<=a.y?hubKv(tr(CHARTERS[a.k].n),'★ '+dateStr(award)):''}
    <p class="hub-meta">${tr('ops.empire.privacy')}</p>
    <div class="hub-actions">${btn(tr('common.download_png'),'empireShare',data,'pink sm')}${btn('JSON','empireShare',{...data,json:true},'ghost sm')}</div></section>`;
}
