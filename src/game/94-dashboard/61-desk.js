// Dashboard controls shared by the main game and the second-screen NOC.
const deskDrop=(k,label,options,value)=>`<select class="desk-drop" aria-label="${esc(label)}" data-chg="dashPick" data-args='${esc(JSON.stringify({k}))}'>${options.map(([key,name])=>`<option value="${esc(key)}"${key===value?' selected':''}>${esc(name)}</option>`).join('')}</select>`;
function deskSort(k,entries,sk,d){
  const options=entries.flatMap(([v,l])=>[[v+'+',l+' ▲'],[v+'-',l+' ▼']]);
  return deskDrop(k,tr('desk.sort'),options,sk+(d>0?'+':'-'));
}
function deskLinkFilters(cities,city,ofK,hf){
  const options=[['',tr('common.load')],['noc',tr('desk.noc')],['warm','≥ 65%'],['hot','≥ 90%'],['down',tr('common.down')]];
  const load=deskDrop('load',tr('common.load'),options.map(([k,l])=>[k,k?l+' ('+ofK.filter(r=>k==='noc'?nocCongested(r.l):LH[k][1](r)).length+')':l]),hf);
  const loc=deskDrop('city',tr('common.city_906b'),[['',tr('common.all_cities')],...cities.map(c=>[c,cityName(c)])],city);
  const {k,d}=infraSortOf('links');
  return `<div class="desk-strip">${loc}${load}${deskSort('links',deskLinkSorts(),k,d)}</div>`;
}
const deskLinkSorts=()=>[['use',tr('common.load')],['cap',tr('common.capacity')],['name',tr('common.name')],['route',tr('common.route')]];
function deskDelivery(H){
  const days=H.slice(-30),n=days.length;
  const ratio=r=>r.dem>0?Math.min(1,r.srv/r.dem):1;
  const avg=n?days.reduce((a,r)=>a+ratio(r),0)/n:null;
  return {n,avg,txt:n?(avg*100).toFixed(1)+'%':'—',days,ratio};
}
function deskTiles(del){
  const q=R.qoe,st=custStats();
  const metric=(k,l,v,sub)=>`<button type="button" class="tile desk-metric" aria-expanded="${UI.deskMetric===k}" data-act="dashMetric" data-args='{"k":"${k}"}'><span class="lbl">${l} ›</span><span class="val">${v}</span><span class="sub">${sub}</span></button>`;
  return metric('delivery',tr('desk.daily',{n:del.n}),del.txt,tr('desk.ratio'))+
    metric('qoe',tr('qoe.title'),q?`<span style="color:${qoeCol(q.score)}">${q.score} (${q.grade})</span>`:'—',tr('desk.live')+(q?' · '+tr('qoe.sub_short',{r:q.reach,p:q.peer,l:q.lat}):''))+
    metric('mood',tr('common.happiness'),st.n?Math.round(st.avg)+'%':'—',tr('customers.weighted_by_what_they_pay')+' · '+tr('customers.unhappy_n',{n:st.unhappy}));
}
function deskMetricInfo(del){
  const k=UI.deskMetric;if(!k)return '';
  let h='';
  if(k==='delivery'){
    const days=del.days.slice().sort((a,b)=>del.ratio(a)-del.ratio(b));
    h=`<b>${tr('desk.daily',{n:del.n})}</b> · ${tr('desk.ratio')}<div class="desk-days">`+
      days.map(r=>`<div class="kv"><span>${dateStr(r.d)} · ${fmtG(r.srv)} / ${fmtG(r.dem)}</span><b>${pct(del.ratio(r))}</b></div>`).join('')+
      `</div><div class="btns">${btn(tr('common.congested_links'),'nocLinks',{},'sm')}${btn(tr('common.traffic'),'dashTab',{k:'traffic'},'ghost sm')}</div>`;
  }else if(k==='qoe'){
    const parts=q=>tr('qoe.sub_short',{r:q.reach,p:q.peer,l:q.lat})+' · '+tr('desk.stability')+' '+q.stab;
    h=`<b>${tr('desk.live')}</b> · ${R.qoe?parts(R.qoe):'—'}`+
      Object.entries(R.qoeCity||{}).sort((a,b)=>a[1].score-b[1].score).slice(0,5).map(([c,q])=>
        `<div class="row"><div class="grow"><b>${esc(cityName(c))} · ${q.score}/100</b><div class="meta">${parts(q)}</div></div>${btn(tr('common.inspect'),'popGo',{city:c},'ghost sm')}</div>`).join('')+
      `<div class="btns">${btn(tr('common.connections'),'dashTab',{k:'conn'},'sm')}${btn(tr('common.routers'),'dashTab',{k:'routers'},'ghost sm')}</div>`;
  }else if(k==='mood'){
    const st=custStats();
    h=`<b>${tr('common.customers')} · ${st.n}</b> · ${tr('customers.weighted_by_what_they_pay')}<div class="btns">${btn(tr('customers.unhappy_n',{n:st.unhappy})+' · '+tr('common.price_mo',{price:fmt$(st.risk)}),'custOpen',{sad:1},'sm')}</div>`;
  }
  return `<div class="panel2 desk-info">${h}</div>`;
}
