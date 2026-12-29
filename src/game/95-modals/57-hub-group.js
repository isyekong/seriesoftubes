const hubEscCity=c=>esc(cityName(c));
const hubPath=p=>p.map(hubEscCity).join(' → ');
const hubMaturity=()=>hubReady()?'':`<p class="note">${opsT('达到 8 级或建设 10 个节点后解锁资本项目。','Capital projects open at level 8 or ten sites.')}</p>`;
const hubGB=(v=hubSizes)=>v.map(x=>[x,fmtG(x)]);
const hubDate=d=>esc(dateStr(d));
function hubGroupPanel(tab){
  const t=opsT;
  if(tab==='atlas')return hubAtlas();
  if(tab==='plant')return hubEngineering();
  if(tab==='alliance')return hubJointPanel();
  const g=hubG(),q=hubTerms(),u=hubDraft(),b=R.hubMoney?.group;
  const tips={
    access:t('面向家庭晚高峰，周末需要额外余量。','Home traffic peaks in the evening and needs weekend headroom.'),
    edge:t('任一端部署缓存，合同收入增加 18%。','A cache at either end adds 18% to the contract.'),
    glass:t('需要同路由的已点亮光纤，云服务商仅能使用自有光纤。','Requires lit fibre on the span. Cloud providers must own it.'),
    compute:t('选择夜间或自动错峰，可获得 10% 调度溢价。','Night or automatic scheduling earns a 10% premium.'),
    fast:t('超过低延迟预算的业务只能收到四成费用。','Traffic over the latency target earns only 40%.')
  };
  const options=Object.keys(HUB_UNITS).map(k=>[k,hubUnit(k)+(k===hubMainUnit()?' ★':'')]);
  return `<div class="hub-stats">${hubStat(t('集团业务月结余','Group margin'),hubMo((b?.income||0)-(b?.cost||0)))}
    ${hubStat(t('子公司','Subsidiaries'),g.units.length+'/5')} ${hubStat(t('成功整合','Integrations'),g.wins)}</div>
    ${hubMaturity()}
    ${hubTakeoverPanel()}
    <section class="hub-card"><h3>${t('投资子公司','Fund a subsidiary')}</h3>
    <p class="hub-meta">${t('同类业务限一家。主营方向 ★ 投资与运营成本更低。每份合同至少经营 90 天。','One company per sector. Your speciality ★ costs less to start and operate. Minimum term 90 days.')}</p>
    <div class="hub-actions">${opsSelect(t('部门','Sector'),'unitKind',{},options,u.unit)}
      ${q.v?opsSelect(t('线路','Span'),'unitPair',{},q.eligible.map(v=>[v.k,omCorridor(v.k)]),q.v.k):''}
      ${opsSelect(t('承诺带宽','Commit'),'unitG',{},hubGB(),u.g)}</div>
    <p>${tips[u.unit]}</p>
    ${q.v?`${hubKv(t('可用余量','Headroom'),fmtG(q.v.spare))} ${hubKv(t('全额交付收入 / 运营成本','Full income / operating cost'),hubMo(q.price)+' / '+hubMo(q.cost))}
      ${q.k==='fast'?hubKv(t('时延预算','Latency budget'),latMaxOf(q.a,q.b)+' ms'):''}
      ${opsBtn(t('投资 ','Invest ')+fmt$(q.setup),'openUnit',{pair:q.v.k,k:q.k,g:q.g},'pink',!q.ok)}
      ${q.ok?'':`<small>${q.existing?t('已拥有该部门','Already established'):q.g>q.v.spare?t('带宽不足，请减少承诺或先扩容','Reduce the commitment or expand first'):S.cash<q.setup?t('资金不足','Insufficient cash'):''}</small>`}`:
        `<p>${t('尚无可用的自营线路。请先连接两个节点。','Connect two sites with an eligible span first.')}</p>`}</section>
    <div class="hub-grid">${g.units.map(x=>{const l=hubUnitLedger(x,R);return `<section class="hub-card"><h3>${hubUnit(x.k)} · ${fmtG(x.g)}</h3>${hubPath([x.a,x.b])}
      ${hubKv(t('交付','Delivery'),pct(l.service))} ${hubKv(t('月结余','Margin'),fmt$(l.income-l.cost))}
      ${hubKv(t('累计现金流','Cash flow to date'),fmt$(x.cash))}
      ${S.day-x.since<90?`<small>${t('可退出日期','Exit available')} ${hubDate(x.since+90)}</small>`:opsBtn(t('停止经营','Wind down'),'closeUnit',{k:x.k})}</section>`;}).join('')}</div>`;
}
function hubTakeoverPanel(){
  const t=opsT,g=hubG(),j=g.job,n=g.last;
  let h=n?`<p>${t('最近交割','Latest integration')} · ${hubDate(n.d)} · ${t('留存','Retained')} ${n.kept}/${n.n} · ${fmt$(n.cash)}</p>`:'';
  if(!j){
    const q=hubJobQuote();
    if(q){
      const offer=(full,l)=>opsBtn(l+' '+fmt$(hubJobPrice(q,full)),'acquire',{full,price:hubJobPrice(q,full),home:q.home},full?'pink sm':'sm',S.cash<hubJobPrice(q,full)||!!chFrozen());
      h+=`<h3>${hubEscCity(q.home)} · ${hubUnit(q.k)}</h3>
        ${q.rows.map(x=>hubKv(hubEscCity(x.c),fmtG(x.g))).join('')}
        ${hubKv(t('整合后预计月结余','Full service margin'),hubMo(q.price*.72))}
        <p>${t('每周可迁移一个站点。第 90 天验收，交付达 95% 的站点再经营一年。整体接管的老线路可双跑 45 天，每月租金为该站点收入的 115%。仅接客户时每站有 30 天迁移期。','Move one site each week. On day 90, sites at 95% delivery renew for a year. A full purchase includes 45 days of optional overlap at 115% of each site’s revenue. Customers alone allow 30 days to migrate each site.')}</p>
        <div class="hub-actions">${offer(true,t('整体接管','Buy estate'))} ${offer(false,t('仅接客户','Customers only'))}</div>`;
    }else h+=`<p>${t('每季度更新。需要一条至少 20G 的可用主营线路。','New listings each quarter. Requires an eligible primary span of 20G or more.')}</p>`;
  }else{
    const l=hubJobLedger(j,R),age=S.day-j.start;
    h+=`<h3>${hubEscCity(j.home)} · ${age>=90?t('运营期','Operating'):t('迁移期','Migration')}</h3>
      ${hubKv(age>=90?t('合同截止','Term ends'):t('验收日期','Review'),hubDate(j.start+(age>=90?455:90)))}
      ${hubKv(t('月结余','Margin'),fmt$(l.income-l.cost))}
      ${age<90?`<p class="hub-meta">${t('一次迁移一个站点，7 天后可再次操作。稳定后释放过渡租约以节省费用。','One site per 7 days. Release overlap leases when stable.')}</p>`:''}
      ${l.rows.map(({x,supplied,lease})=>{
        const ready=j.next<=S.day&&hubCanRun(j.home,x.c,j.k);
        const cut=keep=>opsBtn(keep?t('双跑','Dual run'):t('割接','Cut over'),'cutover',{c:x.c,keep},'sm',!ready);
        return `<div class="hub-item">${hubKv(hubEscCity(x.c)+' · '+fmtG(x.g),x.at==null?t('待迁移','Pending'):pct(supplied))}
          ${hubKv(t('累计履约','Term quality'),x.days?pct(x.score/x.days):'—')}
          <div class="hub-actions">${x.at===null?cut(false)+(lease?cut(true):'')+(j.next>S.day?hubDate(j.next):''):lease?opsBtn(t('释放旧线路','Release lease'),'release',{c:x.c}):''}
          ${opsBtn(t('查看节点','Inspect'),'focus',{city:x.c},'ghost sm')}</div></div>`;
      }).join('')}`;
  }
  return `<section class="hub-banner"><small>${t('资产出售 · 90 天旧网整合','90-day network takeover')}</small>${h}</section>`;
}
function hubJointPanel(){
  const t=opsT,g=hubG(),q=hubJointDraft(),u=hubDraft(),j=g.bid;
  const pick=(label,i,L)=>opsSelect(label,'bidCity',{i},L.map(c=>[c,cityName(c)]),q.p[i]);
  let h='';
  if(j){
    const l=hubBidLedger(j,R);
    h=`<h3>${hubPath(j.p)}</h3>
      ${hubKv(t('交付天数','Days delivered'),j.days+'/90')} ${hubKv(t('达标率','SLA'),j.days?pct(j.score/j.days):'—')}
      ${hubKv(t('当前时延 / 预算','Latency / target'),(Number.isFinite(l.ms)?l.ms.toFixed(1):'—')+' / '+l.lat.toFixed(1)+' ms')}
      ${hubKv(t('月结余','Margin'),hubMo(l.income-l.cost))}
      ${[0,1].map(i=>hubKv(hubPath(j.p.slice(i,i+2)),fmtG(R.l2['joint'+i]||0)+' / '+fmtG(j.g))).join('')}
      ${hubKv(t('玩家波长 / 临时救援段','Partner waves / rescues'),l.partners+' / '+l.npc)}`;
  }else if(q){
    h=`<h3>${t('跨区金融专线 · 90 天','Inter-regional trading circuit · 90 days')}</h3>
      <div class="hub-actions">${pick(t('起点','From'),0,q.outer)} ${pick(t('汇聚点','Via'),1,q.nodes)} ${pick(t('终点','To'),2,q.outer.filter(c=>c!==q.p[0]))}
      ${opsSelect(t('带宽','Capacity'),'bidG',{},hubGB(),u.bw)}</div>
      ${hubKv(t('两段合计时延预算','Combined latency budget'),q.lat.toFixed(1)+' ms')}
      ${hubKv(t('扣除预留后可用','After reserves'),fmtG(Math.max(0,q.limit)))}
      ${hubKv(t('满额月收入','Full monthly revenue'),fmt$(q.price))}
      <p>${t('基础成本为收入的 37%。加购救援服务需 9%，每段接管另收 25%。救援可恢复 98% 带宽，可能超时。','Base cost 37% of revenue. Standby cover costs 9%, plus 25% per rescue. Restores 98% capacity with a latency risk.')}</p>
      <div class="hub-actions">${opsBtn((u.rescue?'✓ ':'')+t('备用运营商','Backup carrier'),'bidBackup')}
      ${opsBtn(t('承接专线','Accept circuit'),'joint',{p:q.p.join('|'),g:q.g},'pink',!hubReady()||!(q.limit>=q.g)||!!chFrozen())}</div>`;
  }else h=t('需要三个由两段骨干线路连接的节点。','Connect three sites over two spans.');
  return `${hubMaturity()}<section class="hub-banner">${h}</section>
    <section class="hub-card"><h3>${t('跨运营商合作','Partner networks')}</h3>
    <p>${t('从联机运营商租用波长承建其中一段，也可自建两段。卖方通过波长合同收款，主承包方按最窄带宽与总时延结算，达标率 95% 即通过。双方可异步游戏。','Lease a leg from a player or build both. The seller earns the wave fee. The lead earns on the bottleneck and total latency, passing at 95%. Both can play asynchronously.')}</p>
    ${hubKv(t('验收通过','Passed'),g.bids)}
    ${g.lastBid?hubKv(hubDate(g.lastBid.d),pct(g.lastBid.q)+' · '+g.lastBid.partners+t(' 天协作',' partner days')):''}
    <div class="hub-actions">${opsBtn(t('联机大厅','Lobby'),'lobby')} ${opsBtn(t('运营商联盟','Alliances'),'league')}</div></section>`;
}
