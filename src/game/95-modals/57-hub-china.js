/* China desk. The site picker is shared by each view so a player inspecting one handoff
   can return to the same draft without hunting for the province again. */
function ocnNav(tab,label,cls='sm'){return opsBtn(label,'cnPage',{tab},cls);}
function ocnLicenseCard(){
  const t=opsT,cost=hyper()?HS_CN.lic:CN_LIC,days=leadDays(hyper()?HS_CN.days:CN_LIC_DAYS);
  if(cnOk())return '';
  const pending=S.cnLic?.state==='pending',locked=hyper()&&lvl()<HS_CN.lv;
  return `<section class="hub-banner"><h3>${t('进入中国大陆市场','Entering the mainland market')}</h3>
    <p>${hyper()?t('云服务商达到 7 级后可通过本地伙伴开设云区域。伙伴分得 35% 的项目收入，数据全程留在大陆内。','At level 7, open regions with a local partner. The partner keeps 35% of project revenue. Data stays on the mainland.'):
      t('通过合资公司取得运营许可，随后可建设节点和承接区域项目。','Open a joint venture to build sites and take on regional projects.')}</p>
    ${pending?t('预计批准','Expected approval')+' · '+dateStr(S.cnLic.ready):`
    ${hubKv(t('筹备时间','Lead time'),days+tr('ops.map.days'))}
    ${hubKv(t('合资公司固定费用','Joint venture overhead'),hubMo(CN_JV_MO))}
    ${opsBtn(t('申请许可','Apply')+' · '+fmt$(cost),'cnLicence',{},'sm pink',locked||S.cash<cost||!!chFrozen())}`}
  </section>`;
}
function ocnIntro(){
  const t=opsT;
  if(hyper())return t('将客户从接入点送至本地云区域。合同预留计算槽位，伙伴分得 35% 收入。','Serve a cloud front door from a mainland region. Each contract reserves compute slots. Your partner takes 35%.');
  if(broker())return t('用自建光纤承接区域运力。点亮容量达到合同量后，自建直达光纤实际承载的部分加收 30%。','Sell regional backhaul. Earn 30% extra on traffic carried by direct, owned fibre lit to the contracted capacity.');
  if(charter()==='boutique')return t('承接金融行情和游戏加速业务。单程时延超出承诺会降低履约率，远程算力合同免时延考核。','Carry price feeds and games. Excess one-way latency reduces delivery credit. Remote compute has no latency target.');
  return t('为当地客户提供专线回传。接入城市电信、联通、移动、广电每多接入一家达标运营商，收入增加 8%。','Provide private backhaul. Each additional qualifying Telecom, Unicom, Mobile or Broadnet handoff at the origin adds 8% to revenue.');
}
function ocnOffer(v){
  const t=opsT,p=OCN_AT.get(v.a),cn=S.hub.cn,now=cn.deals.find(x=>ocnKey(x.a)===p.id);
  const region=`<section class="hub-card">
    <div class="hub-row"><h3>${ocnRegionName(p)} · ${ocnKind(p.kind)}${OCN_AI_METROS.has(v.a)?' · '+t('算力枢纽','AI hub'):''}</h3><span class="hub-pill">${t('合作评级','Trust')} ${cn.trust[p.id]||0}/3</span></div>
    ${ocnStrategy(v.a)}<p class="hub-meta">${ocnIntro()}</p>
    ${now?`<p>${esc(ocnRouteLabel(now))} · ${fmtG(now.g)}</p>${ocnNav('book',t('管理现有合同','Manage active contract'))}`:''}`;
  if(now)return region+'</section>';
  if(cnPark(CITY[v.a]))return region+`<p>${t('这里是算力园区。选择业务城市，再将该园区设为交付地。','This is a compute campus. Pick a customer city, then choose this campus for delivery.')}</p></section>`;
  if(!ocnPoolOpen())v.west=false;
  const hosts=ocnTargets(v.a,v.west),reach=ocnReach(v.a);
  if(!hosts.includes(v.b))v.b=hosts.find(c=>reach.has(c)&&(!hyper()||hsLive(c)))||hosts[0];
  if(!hosts.length)return region+`<p>${t('当前地图没有符合条件的交付地。','No matching destination on this map.')}</p>${v.west?opsBtn(t('切回区域业务','Regional work'),'cnWest'):''}</section>`;
  const max=ocnMaxG(v.a);
  if(v.g>max)v.g=max;
  const x=ocnDraft(v),m=ocnTerms(x),k=x.job==='infer'?'infer':ocnKindOf(x),reason=ocnReason(x);
  const jobs=['local',...OCN_JOBS].filter(job=>ocnJobChoice(x.a,x.b,x.west,job)===job)
    .map(job=>[job,ocnJobName({...x,job})]);
  // Only an actual placement can tell how much of an order the broker's glass will carry.
  const dBonus=hyper()||charter()==='global'?1+.08*Math.max(0,ocnLines(ocnAccess(v.a,R),x.g)-1):1;
  const revenue=Math.round(m.gross*dBonus*(1-m.share));
  const sel=hosts.map(c=>[c,cityName(c)+(OCN_COMPUTE.has(c)?' · '+t('算力','Compute'):OCN_AI_METROS.has(c)?' · AI':'')+' · '+kmBetween(v.a,c)+' km'+(reach.has(c)?' ✓':'')]);
  let peak=0,when=S.day;
  for(let d=S.day+1;d<=S.day+OCN_TERM;d++){const rate=opsTideScale(v.a,k,d);if(rate>peak){peak=rate;when=d;}}
  const router=Math.min(nodeCap(x.a),nodeCap(x.b),x.via?nodeCap(x.via):Infinity);
  return `${region}
    <div class="hub-actions">${opsBtn(t('区域业务','Regional'),'cnWest',{},v.west?'sm':'sm sun',!v.west)}
      ${ocnPoolOpen()?opsBtn(t('东数西算','Remote compute'),'cnWest',{},v.west?'sm sun':'sm',v.west||OCN_COMPUTE.has(v.a)):`<span class="hub-meta">${t('精简地图改用城市云区域，挑战要求两地同时达标。','This compact map uses metro regions. Deliver in two at once to complete the challenge.')}</span>`}</div>
    <div class="hub-actions">${opsSelect(t('交付地 · ✓ 已连通','Destination · ✓ connected'),'cnHost',{},sel,v.b)}
    ${opsSelect(t('工作负载','Workload'),'cnJob',{},jobs,x.job)}
    ${ocnViaOk(x)?opsBtn((x.via?'✓ ':'')+tr('ops.pro.relay'),'cnRelay',{},x.via?'sm sun':'sm'):''}
    ${opsSelect(t('合同带宽','Contract volume'),'cnSize',{},OCN_SIZES.filter(g=>g<=max).map(g=>[g,fmtG(g)]),v.g)}</div>
    ${!v.west&&ocnAiAt(x.a,x.b)?`<p class="hub-meta">${t('郑州、成都、广州支持 AI 项目。训练可错峰，报价提高 10%，云服务商需双倍计算槽位。实时推理要求单程不超过 12 ms，报价提高 24%。','Zhengzhou, Chengdu and Guangzhou offer AI projects. Shiftable training pays 10% extra and takes twice the cloud slots. Interactive inference pays 24% extra for a 12 ms one-way target.')}</p>`:''}
    <div class="hub-row"><span class="hub-meta">${t('园区运行成本指数','Site cost index')} ${pct(ocnSiteIndex(ocnHostSite(x)))} · ${t('季度报价指数','Quarterly rate index')} ${pct(m.demand)}</span>
    <div class="hub-actions">${opsBtn(t('查看交付地','Visit destination'),'focus',{city:x.b},'sm ghost')}
    ${popUp(x.a)&&cnOk()?opsBtn(t('规划线路','Plan link'),'cnRoute',{a:x.a,b:x.b},'sm',!!chFrozen()):''}
    ${hyper()&&cnOk()&&!S.hs.cc.CN?opsBtn(t('上线云服务','Launch cloud')+' · '+fmt$(hsLic('CN')),'cnLaunch',{cost:hsLic('CN')},'sm',S.cash<hsLic('CN')||!!chFrozen()):''}</div></div>
  </section>
  <div class="hub-grid">
    <section class="hub-card"><h3>${ocnJobName(x)} · ${t('90 天','90 days')}</h3>
    ${hubKv(t('合同峰值预测','Forecast peak'),fmtG(x.g*peak))}
    <p class="hub-meta">${dateStr(when)} · ${t('含周末和节日波动','Includes weekend and event surges')}</p>
    ${!reason&&x.g*peak>router?`<p class="why">${t('预计峰值将超过端点路由器容量','Forecast exceeds endpoint router capacity')} · ${fmtG(router)}</p>`:''}
    ${m.ms?hubKv(t('单程时延上限','One-way budget'),m.ms+' ms'):''}
    ${m.jitter?hubKv(tr('ops.pro.jitter'),m.jitter+' ms'):''}
    ${m.slots?hubKv(t('计算槽位','Compute slots'),m.slots):''}
    ${hubKv(t('预计月收入','Monthly receipts'),fmt$(revenue))}
    ${broker()&&ocnLiveGlass(x)?hubKv(t('另计自建光纤加成上限','Extra fibre bonus up to'),hubMo(.3*m.gross)):''}
    ${hubKv(t('项目月成本','Monthly overhead'),fmt$(m.cost))}
    ${ocnCosts(x,m)}
    ${hubKv(t('满额履约月结余','Monthly margin at 100%'),fmt$(revenue-m.cost))}
    <p class="hub-meta">${t('共用线路与节点另计。预计收入已计入当前加成和分成。','Shared network costs excluded. Estimate includes current bonuses and partner share.')}</p></section>
    <section class="hub-card"><h3>${t('履约条款','Service terms')}</h3>
      <p>${t('每个省级市场限一单。90 天平均履约率达到 97% 可提高合作评级，获取更大订单和最高 15% 溢价。','One contract per provincial market. Average 97% over 90 days to unlock larger orders and a rate bonus of up to 15%.')}</p>
      ${S.hub.strict?`<p class="hub-meta">${t('低于 98% 时，缺口按合同基础单价的 40% 赔付。','Below 98%, pay 40% of the base rate on the shortfall.')}</p>`:''}
      ${reason?`<p class="why">${reason}</p>`:''}
      ${opsBtn(t('签约 · 开通费 ','Sign · setup ')+fmt$(m.setup),'cnSign',{ticket:ocnStamp(x)},'pink sm',!!reason)}
    </section>
  </div>`;
}
function ocnBook(v,only=''){
  const t=opsT,n=S.hub.cn;
  const list=n.deals.filter(x=>!only||ocnKey(x.a)===only).map(x=>{
    const row=ocnSettle(x,R),term=ocnTerms(x),data={a:x.a,start:x.start},end=v.confirm===x.a+'-'+x.start;
    return `<section class="hub-card">
      <div class="hub-row"><h3>${esc(ocnRouteLabel(x))}</h3><span class="hub-pill">${ocnJobName(x)} · ${fmtG(x.g)}</span></div>
      ${hubKv(t('已交付 / 今日需求','Carried / requested'),fmtG(row.carried)+' / '+fmtG(R.hubBw?.[ocnId(x.a)]||0))}
      ${hubKv(t('今日 / 合同履约率','Service today / term'),pct(row.quality)+' / '+(x.days?pct(ocnScore(x)):'—'))}
      ${broker()?hubKv(t('自建光纤承载 / 需求','Owned fibre / demand'),pct(ocnOwnShare(x,R))):''}
      ${term.ms?hubKv(t('单程 / 预算','One-way / target'),(Number.isFinite(row.ms)?row.ms.toFixed(1):'—')+' / '+term.ms+' ms'):''}
      ${term.jitter?hubKv(tr('ops.pro.jitter'),row.jitter.toFixed(2)+' / '+term.jitter+' ms'):''}
      ${row.extra?hubKv(tr('ops.pro.reward'),hubMo(row.extra)):''}
      ${hubKv(t('项目结余','Margin'),hubMo(row.income-row.cost))}
      ${row.credit?hubKv(t('已扣赔付','Credit deducted'),hubMo(row.credit)):''}
      <p class="hub-meta">${t('到期','Ends')} · ${dateStr(x.start+OCN_TERM)}</p>
      ${ocnReady(x)&&row.quality<row.del&&(!term.ms||row.ms<=term.ms)?`<p class="why">${t('接入端体验未达标，请检查当地端口负载与云区域容量。','Check handoff load and regional compute capacity. Access quality is below target.')}</p>`:''}
      ${!ocnReady(x)?`<p class="why">${t('服务暂停。检查两端节点、云接入点和区域可用性。','Service suspended. Check both sites, cloud entry and region availability.')}</p>`:''}
      ${ocnRecovery(x,row)}
      <div class="hub-actions">${opsBtn(t('查看线路起点','Origin'),'focus',{city:x.a},'ghost sm')}
      ${opsBtn(x.renew?t('✓ 自动续签','✓ Auto-renew'):t('到期不续签','No renewal'),'cnRenew',data,x.renew?'sm sun':'sm',!!chFrozen())}
      ${opsBtn(end?t('确认解约','Confirm exit'):t('解约','Terminate'),'cnEnd',data,end?'sm pink':'ghost sm',!!chFrozen())}</div>
      ${end?`<p class="why">${t('提前解约会降低一级合作评级，开通费不退。','Lose one trust level. The setup fee is not refunded.')}</p>`:''}</section>`;
  }).join('');
  if(only)return list;
  return `<section class="hub-card"><h3>${t('区域合同','Regional portfolio')}</h3><p>${t('自动续签要求到期日履约率至少 98%、全期平均至少 97%，且新报价能覆盖项目成本。免开通费。','Automatic renewal needs at least 98% on the last day, 97% over the term and a rate above operating cost. No new setup fee.')}</p>
   ${!list?ocnNav('offer',t('查看首份合同','Find a first contract'),'sm pink'):''}</section>
   <div class="hub-grid">${list}</div>
   ${n.history.length?`<section class="hub-card"><h3>${t('近期到期','Recent expiries')}</h3>${n.history.map(h=>hubKv(esc(ocnRouteLabel(h)),dateStr(h.end)+' · '+pct(h.q)+' · '+(h.renew?t('已续签','Renewed'):t('结束','Closed')))).join('')}</section>`:''}`;
}
function ocnBreakdown(p){
  const t=opsT,sources=Object.entries(R.tide?.sources['$'+p.id]||{}).sort((a,b)=>b[1]-a[1]).slice(0,3),nets=transitTop([p.id],3);
  if(!nets.length&&!sources.length)return '';
  return `<details><summary>${t('流量去向','Traffic detail')}</summary>
    <div class="hub-meta">${t('进入端口的来源城市','Source cities at the port')}</div>
    ${sources.map(([id,g])=>hubKv(esc(cityName(id)),fmtG(g))).join('')}
    <div class="hub-meta">${t('交付量最高的目的网络','Top networks reached')}</div>
    ${nets.map(([id,g])=>hubKv(esc(netName(id)),fmtG(g))).join('')}
    </details>`;
}
function ocnCarrier(v,net,lanes){
  const t=opsT,c=v.a,n=NET[net],p=S.transit.find(x=>x.city===c&&x.net===net),lane=lanes.get(net),offer=ocnPortOffer(c,net,v.tier);
  const label=net==='cn2'?(p&&premOn(p)?'CN2 GIA':'CN2 GT'):netName(net);
  const title=`${esc(label)} <small>AS${n.asn}</small>`;
  const strict=S.ev.gfw>S.day,loss=ocnTransitLoss(!!p&&premOn(p),strict,net);
  const data={city:c,net},freeze=!!chFrozen();
  let h='';
  if(lane)h+=lane.cap?hubKv([...lane.via].join(' + '),fmtG(lane.load)+' / '+fmtG(lane.cap)):`<p class="hub-meta">${net==='cgb'?t('可通过广电骨干网对等互联。','Peer via the Broadnet backbone.'):t('暂无可用直连。','No live handoff.')}</p>`;
  if(!lane)h+=hubKv(t('跨境损耗估计','Est. cross-border loss'),(100*loss).toFixed(2)+'%');
  if(p){
    const cap=p.down>S.day?0:liveCap(PORT[p.tier].g,c,p.site,p.n)*lagF(p);
    if(!lane)h+=hubKv(t('端口负载','Port load'),fmtG(R.useT[p.id]||0)+' / '+fmtG(cap));
    h+=hubKv(t('95 计费 / 费用','P95 / bill'),fmtG(R.p95[p.id]||0)+' · '+hubMo(transitMo(p,R.p95[p.id]||0)));
    h+=ocnBreakdown(p);
    if(!freeze)h+=opsSelect(t('转接选路','Transit policy'),'cnPrefer',data,Object.entries(PREF),p.pref||'normal');
    if(premCity(n,c)&&!premOnlyAt(n,c)){
      const next=!premOn(p),fee=etfPrem(p),armed=v.confirm==='port-'+p.id+'-'+fee;
      const delta=realEco()?txBill(S.transit.map(x=>x===p?{...p,premium:next}:x),R.p95)-txBill(S.transit,R.p95):
        transitMo({...p,premium:next},R.p95[p.id]||0,null)-transitMo(p,R.p95[p.id]||0,null);
      h+=`<p class="hub-meta">${esc(n.premName)} · ${(100*ocnTransitLoss(next,strict,net)).toFixed(2)}% · ${delta>=0?'+':''}${hubMo(delta)}</p>`;
      h+=opsBtn((armed?t('确认变更','Confirm change'):next?t('升级精品','Go premium'):t('恢复标准','Use standard'))+(fee?' · '+fmt$(fee):''),'cnPremium',{...data,next,fee},'sm',freeze||fee>S.cash);
    }
  }
  if(offer){
    h+=`<p class="hub-meta">${t('预计新增','Estimated change')} ${hubMo(offer.delta)}${termsOn()&&!offer.prev?t(' · 12 个月',' · 12 months'):''}</p>`;
    h+=opsBtn((offer.prev?t('扩容','Upgrade'):t('开通','Order'))+' '+PORT[v.tier].n+' · '+fmt$(offer.setup),'cnTransit',{...data,tier:v.tier,setup:offer.setup},'sm',offer.blocked||freeze||S.cash<offer.setup);
    if(offer.blocked)h+=`<p class="why">${t('检查路由器和剩余端口。','Check router and free port slots.')}</p>`;
  }
  return `<section class="hub-card"><h3>${title}</h3>${h}</section>`;
}
function ocnAccessPanel(v,inline=false){
  const t=opsT,c=v.a;
  if(!popUp(c)||!cnOk())return `<section class="hub-card">${t('在这座城市开通节点后，可以购买本地接入。','Open a live site here to order local access.')}</section>`;
  const lanes=ocnAccess(c,R),premium=OCN_PREM.filter(n=>sellsAt(NET[n],c));
  return ocnCampusPanel(c)+(inline?'':ocnPathPanel(v)+ocnTradePanel(v))+`<section class="hub-card">
    <div class="hub-row"><h3>${tr('ops.map.local_handoffs')}</h3><span class="hub-pill">${ocnLines(lanes)} / 4</span></div>
    <p class="hub-meta">${t('全球骨干网与云服务商的区域合同，每条达标线路需有至少合同量 10% 的可用端口容量。电信、联通、移动、广电中，每多接入一家达标运营商，收入增加 8%。共享 IX 按会话均摊估算。','For backbone and cloud contracts, each handoff needs live port capacity of at least 10% of the order. Each additional qualifying handoff among Telecom, Unicom, Mobile and Broadnet adds 8%. Shared IX estimates split by sessions.')}</p>
    ${opsSelect(t('新购或扩容端口','New or upgraded port'),'cnTier',{},PORT.map((p,i)=>[i,p.n]),v.tier)}
    <p class="hub-meta">${t('按当前 95 计费值估算月费变化，新流量另计。下单按钮显示开通费。','Estimates use current 95th percentiles, excluding new traffic. Order buttons show setup cost.')}</p></section>
    <div class="hub-grid">${OCN_ACCESS.map(n=>ocnCarrier(v,n,lanes)).join('')}</div>
    <section class="hub-card"><h3>${t('国际出口','International transit')}</h3>
      <p>${t('精品服务降低跨境损耗，优先级影响该端口的全部转接流量。','Premium service reduces cross-border loss. Preference applies to all transit on the port.')}</p>
      ${!premium.length?`<p class="hub-meta">${t('此处没有可购的国际骨干产品。查看开放的出口城市。','No international backbone products here. Explore a gateway city.')}</p>`:''}
      <div class="hub-actions">${Object.keys(CN_IGW).filter(g=>cityOn(g)&&g!==c).map(g=>opsBtn(esc(cityName(g)),'cnOrigin',{v:g},'ghost sm')).join('')}</div>
    </section><div class="hub-grid">${premium.map(n=>ocnCarrier(v,n,lanes)).join('')}</div>`;
}
function ocnDates(v){
  const t=opsT,labels={home:t('家宽','Homes'),update:t('下载','Downloads')};
  const events=opsChinaCalendar().map(e=>{
    const d=Math.max(S.day,e.from);
    const rows=Object.keys(e.profile).map(k=>[(labels[k]||ocnKind(k))+' · '+ocnEventPeak(v.a,k,d),opsChinaDemand(v.a,k,d)]).filter(([,v])=>v!==1);
    return `<section class="hub-card">
       <div class="hub-row"><h3>${e.name}</h3><span class="hub-pill">${e.from<=S.day?t('进行中','Live'):e.from-S.day+t(' 天后',' days away')}</span></div>
       <p class="hub-meta">${dateStr(e.from)} – ${dateStr(e.through)} · UTC+8</p>
       <div class="hub-actions">${e.focus.map(c=>opsBtn(esc(cityName(c)),'cnOrigin',{v:c},'ghost sm')).join('')}</div>
       ${rows.map(([k,val])=>hubKv(k,(val>=1?'+':'')+Math.round((val-1)*100)+'%')).join('')}</section>`;
  });
  return `<section class="hub-card"><h3>${esc(cityName(v.a))} · ${t('需求日历','Demand calendar')}</h3>
    <p>${t('显示相对平日的活动增幅，不含周末系数。春运期间核心城市的家庭和视频流量下降，其他地区上升。大促对华东、华南部分城市的影响更大。','Event changes before weekend effects. Travel shifts home and video demand away from major hubs. Shopping surges are largest in selected eastern and southern cities.')}</p>
    <p class="hub-meta">${tr('ops.pro.prepare')}</p>
    ${hubGo('tide')}</section>${ocnRecord()}<div class="hub-grid">${events.join('')}</div>`;
}
function ocnTrackPanel(){
  const t=opsT,n=S.hub.cn.track,level=n?.level||0;
  const tasks=ocnStages(R).map(([label,done,target,days],i)=>{
    const lead=i<level?'✓':i+1;
    const progress=i<level?t('已完成','Done'):(Math.min(done,target)+' / '+target);
    return hubKv(lead+' · '+label,progress+' · '+(i===level&&n?n.held+'/':'')+days+t(' 天',' d'));
  }).join('');
  return `<section class="hub-banner"><small>${t('职业挑战','Career challenge')} · ${level}/3</small>
    <h3>${ocnTrackTitle()}${level===3?' · '+t('达成','Completed')+' '+dateStr(n.finish):''}</h3>
    ${tasks}
    <p class="hub-meta">${t('依次完成三个阶段。连续达标天数中断后只重置当前进度。每阶段永久降低本存档区域项目运营成本 5%，不影响全球胜利目标。','Complete the stages in order. Missing a day only resets the current streak. Each stage cuts this network’s regional project costs by 5% permanently. Your main career win remains separate.')}</p>
    ${n?hubKv(t('已获成本减免','Cost reduction'),pct(ocnDiscount())):opsBtn(t('参加挑战','Start challenge'),'cnTrack',{},'sm pink')}
    </section>`;
}
function ocnMilestones(){
  const t=opsT,n=S.hub.cn,sites=ocnSites().filter(c=>popUp(c)),active=n.deals.filter(x=>ocnSettle(x,R).quality>=.98);
  const target=(k,z,need)=>hubKv(k,(z>=need?'✓ ':'')+Math.min(z,need)+' / '+need);
  const cache=new Set(S.caches.filter(x=>sites.includes(x.city)&&R.useCache[x.id]>0).map(x=>x.city));
  const role=hyper()?target(t('云区域 · 运行中','Live cloud regions'),sites.filter(hsLive).length,3):
    broker()?target(t('自建光纤履约','Owned-fibre projects'),active.filter(x=>ocnOwnShare(x,R)>=.98).length,3):
    charter()==='boutique'?target(t('低延迟履约','Low-latency contracts'),active.filter(x=>!x.west).length,3):
    target(t('本地缓存 · 有流量的城市','Active cache cities'),cache.size,3);
  const gates=new Set(S.transit.filter(x=>sites.includes(x.city)&&isCnIgw(x.city)&&premOn(x)&&R.useT[x.id]>0).map(x=>x.city));
  const west=800;
  return ocnAwardPanel()+ocnTrackPanel()+`<div class="hub-grid"><section class="hub-card"><h3>${t('网络建设','Network reach')}</h3>
    ${target(t('覆盖省级市场','Provincial reach'),new Set(sites.map(ocnKey)).size,new Set(ocnSites().map(ocnKey)).size)}
    ${target(t('三线接入城市','Triple-carrier cities'),sites.filter(c=>ocnPathTriple(ocnAccess(c,R))).length,3)}
    ${role}
    ${target(t('在用精品出口城市','Active premium gateways'),gates.size,2)}
    </section><section class="hub-card"><h3>${t('区域履约','Regional track record')}</h3>
    ${target(t('高信任市场 · 评级 3','Top-tier markets'),Object.values(n.trust).filter(x=>x===3).length,3)}
    ${target(t('履约率达 98% · 最长连续天数','Best 98% streak in days'),n.best,30)}
    ${target(t('春节直播周达标天数 · 累计','Spring Festival SLA days'),n.gala,7)}
    ${ocnPoolOpen()?target(t('东数西算 · 交付峰值 Gbps','Remote compute peak, Gbps'),n.west,west):''}
    <p class="hub-meta">${t('连续天数要求当天所有区域合同的履约率均达到 98%。','Every active regional contract must reach 98% each day for a streak.')}</p></section></div>`;
}
function opsChinaPanel(){
  const t=opsT,n=S.hub.cn,v=ocnView(),sites=ocnSites();
  if(!sites.length)return `<section class="hub-card">${t('当前地图未开放中国大陆市场。','No mainland markets are available on this map.')}</section>`;
  if(!sites.includes(v.a))v.a=sites[0];
  const m=['china','cnTrade','cnPath'].reduce((a,k)=>{
    const row=R.hubMoney?.[k];
    if(row){a.income+=row.income;a.cost+=row.cost;}
    return a;
  },{income:0,cost:0}),areas=new Set(sites.map(ocnKey)),live=new Set(sites.filter(c=>popUp(c)).map(ocnKey));
  const tabs=[['offer',t('项目','Projects')],['access',t('多线接入','Access')],['book',t('合同','Contracts')],['dates',t('活动','Calendar')],['goals',t('职业挑战','Challenge')+(n.track?' · '+n.track.level+'/3':'')]];
  const picker=sites.map(c=>{
    const name=cityName(c),market=ocnRegionName(OCN_AT.get(c));
    return [c,(S.pops[c]?'● ':'')+(name===market?name:market+' · '+name)+(cnPark(CITY[c])?t(' · 园区',' · Campus'):OCN_AI_METROS.has(c)?' · AI':'')];
  });
  return `<div class="hub-stats">${hubStat(t('已覆盖市场','Markets'),live.size+' / '+areas.size)}
    ${hubStat(t('生效合同','Contracts'),n.deals.length)}
    ${hubStat(t('项目月结余','Monthly margin'),fmt$(m.income-m.cost))}
    ${hubStat(t('连续达标','SLA streak'),n.run+t(' 天',' d'))}</div>
    ${ocnLicenseCard()}
    <section class="hub-card">
      ${isPhone()?'':`<div class="hub-actions">${tabs.map(([k,l])=>ocnNav(k,l,v.tab===k?'sm sun':'sm ghost')).join('')}</div>`}
      <div class="hub-actions">
        ${isPhone()?opsSelect(t('区域业务','Regional tools'),'cnPage',{},tabs,v.tab):''}
        ${['offer','access','dates'].includes(v.tab)?`
          ${opsSelect(t('城市 · ● 已建','City · ● POP'),'cnOrigin',{},picker,v.a)}
          ${opsBtn(t('地图定位','Locate'),'focus',{city:v.a},'sm ghost')}
          ${cnOk()&&!S.pops[v.a]?opsBtn(t('建设节点','Build POP')+' · '+fmt$(newPopCost(v.a)),'cnBuild',{city:v.a,cost:newPopCost(v.a)},'sm',S.cash<newPopCost(v.a)||!!chFrozen()):''}`:''}
      </div>
    </section>${v.tab==='offer'?ocnOffer(v):v.tab==='access'?ocnAccessPanel(v):v.tab==='dates'?ocnDates(v):v.tab==='book'?ocnBook(v):ocnMilestones()}`;
}
