const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('Cut 1: Deduplicated Plant/Ocean/Lab, sorted Empire report, capped Market sizes, solo hiding, and toast feedback', () => {
  const { dom, ev, errors } = load({ lang: 'zh', seed: 91, online: false });
  const d = dom.window.document;
  ev(`UI.pitched=true;UI.startCity='sha';ACT.start({});closeModal();
    S.mode='sandbox';S.rules.gates='open';S.cash=2e10;S.lvl=20;S.day=120;S.nextFail=S.nextEvent=1e9;
    ACT.buildPop({city:'hkg'});ACT.buildPop({city:'tok'});closeModal();
    for(const c of ['sha','hkg','tok'])S.pops[c].rgen=RG_TOP;
    S.links=[
      {a:'hkg',b:'tok',id:'w1',kind:'wave',tier:1,ready:0,km:2900,cut:0,trench:'t1',mo:9000},
      {a:'hkg',b:'tok',id:'w2',kind:'wave',tier:1,ready:0,km:2900,cut:0,trench:'t2',mo:9000},
    ];
    opsStart(false);compute();`);

  // 1. Engineering/Plant tab: single unified subsea card (#oceanDesk), collapsible neutral lab drawer, no duplicate subsea card
  ev("ACT.hubOpen({tab:'plant'})");
  const plantCard = d.getElementById('modalCard');
  assert.equal(plantCard.querySelectorAll('[data-hub-target="ocean"]').length, 1, 'single subsea target wrapper');
  assert.ok(plantCard.querySelector('#oceanDesk'), 'unified #oceanDesk present');
  assert.equal(plantCard.querySelectorAll('details.lab-drawer').length, 1, 'lab panel is a collapsible neutral drawer');
  assert.equal(plantCard.querySelector('details.lab-drawer').open, false, 'lab drawer starts collapsed when idle');
  assert.match(plantCard.textContent, /安全沙盒模拟|不消耗资金/, 'lab sandbox disclaimer shown');

  // 2. Bandwidth Market: omSizeOptionsFor caps 100G corridor sell tiers to <= 100G (no 400G-12.8T noise)
  const opts = JSON.parse(ev('JSON.stringify(omSizeOptionsFor({base:100,stock:100}, false, 100))'));
  assert.ok(opts.every(([g]) => g <= 100), 'sell tiers capped to corridor capacity');
  assert.ok(opts.length >= 4 && opts.some(([g]) => g === 100));

  // 3. Report / Empire archive: years sorted chronologically and no raw 30-year number dump
  ev(`const mkY=(y,good)=>({y,k:'global',days:365,good,rev:1e7*y,cost:4e6*y,peak:200*y,nodes:3,links:2,contracts:1,faults:0,market:true,share:.1,rank:2,start:0,end:11,months:new Array(12).fill(5e5*y)});
    S.hub.empire.years=[mkY(3,340),mkY(1,365),mkY(2,355)];
    ACT.hubOpen({tab:'report'});`);
  const repTxt = d.getElementById('modalCard').textContent;
  assert.ok(repTxt.indexOf('第 1 年') < repTxt.indexOf('第 2 年') && repTxt.indexOf('第 2 年') < repTxt.indexOf('第 3 年'), 'years sorted chronologically');
  assert.doesNotMatch(repTxt, /365 · 355 · 340/, 'raw unlabeled number dump replaced with formatted summary');

  // 4. Solo mode hides online lobby/league buttons in Alliance tab; Group tab shows informative M&A status when no listings exist
  ev("ACT.hubOpen({tab:'alliance'})");
  const alCard = d.getElementById('modalCard');
  assert.equal(alCard.querySelector('[data-args*="\\"action\\":\\"lobby\\""]'), null, 'lobby button hidden in solo mode');
  assert.equal(alCard.querySelector('[data-args*="\\"action\\":\\"league\\""]'), null, 'league button hidden in solo mode');
  assert.match(alCard.textContent, /单人模式/, 'explains solo alliance behavior');
  ev("S.hub.ma.offers=[];S.hub.ma.cases=[];ACT.hubOpen({tab:'group'})");
  assert.match(d.getElementById('modalCard').textContent, /当前暂无挂牌待售的运营商资产/, 'shows M&A status card even before listings appear');

  // 5. China tab: deduplicated Career Challenges + Path Policy missing-port guidance + pre-sign access warning
  ev("ACT.hubOpen({tab:'china'});ACT.hubDo({action:'cnPage',d:{tab:'goals'}});");
  const cnGoalsTxt = d.getElementById('modalCard').textContent;
  assert.doesNotMatch(cnGoalsTxt, /网络触达|区域成绩单/, 'removed duplicate milestone cards');
  ev("ACT.hubDo({action:'cnPage',d:{tab:'access'}});");
  assert.match(d.getElementById('modalCard').textContent, /国际出口转接端口/, 'missing-port guidance shown when no CN international ports exist');

  // 6. Corridor wave bar protects 2-wave diverse pair instead of suggesting batch retire
  ev("closeModal();ACT.selLink({id:'w1'})");
  const linkTxt = d.getElementById('panelBody').textContent;
  assert.match(linkTxt, /异路由冗余保护中/, '2 diverse waves show protection badge');
  assert.equal(d.querySelector('#panelBody [data-act="batchRmWaves"]'), null, 'does not offer batch retire on sole backup pair');

  // 7. Inline Tomorrow Schedule in Link Panel has single 24h chart (no duplicate) and local timezone label
  ev("ACT.hubPanel({id:'w1',part:'compare'})");
  assert.equal(d.querySelectorAll('#panelBody .tide-compact i').length, 24, 'single 24h bar chart in Link Panel');
  assert.match(d.getElementById('panelBody').textContent, /UTC[+-]\d+/, 'displays local timezone alongside UTC');

  // 8. Pie Control Deep Space tab omits raw dev internals while keeping window.SOT_SPACE API intact
  ev("S.pieV=1;pieInit();ACT.pieFound();ACT.pieOpen({});ACT.pieTab({t:'space'});");
  const spTxt = d.getElementById('modalCard').textContent;
  assert.doesNotMatch(spTxt, /window\.SOT_SPACE|S\.space|RFC 9171/, 'no developer internals or RFC numbers in player UI');
  assert.match(spTxt, /深空激光|Ka 频段射频/, 'localized link tech buttons');
  assert.equal(ev('window.SOT_SPACE.version'), '1.0-reserved', 'reserved JS API preserved');
  ev('closeModal()');
  assert.deepEqual(errors, []);
});

test('Cut 2 & 3: Setup flow, Day 1 Zhengzhou hierarchy, dynamic preset gating, Bank consistency, tab scroll reset, and China copy', () => {
  const { dom, ev, errors } = load({ lang: 'zh', seed: 12, online: false });
  const d = dom.window.document;

  // 1. Title screen Global Players bar never blank + Chinese network name in zh
  ev('showTitle()');
  const rosterNum = d.querySelector('.title-roster .world-num');
  assert.equal(rosterNum.textContent, '', 'offline .world-num textContent stays empty for network-state contracts');
  assert.match(rosterNum.dataset.empty || '', /榜单与赛季/, 'title roster offline subtitle populated via data-empty');
  const zhName = ev('randomNetworkName()');
  assert.match(zhName, /[\u4e00-\u9fff]/, 'Chinese network name generator active in zh locale');

  // 2. Setup wizard: step 1/2 (co) with searchable HQ filter & quick-hub pills -> step 2/2 (lvl)
  ev("ACT.titleStep({s:'co'})");
  assert.match(d.getElementById('modalCard').textContent, /第 1\/2 步/, 'solo setup uses 2-step counter');
  assert.ok(d.getElementById('homeFilter'), 'searchable HQ filter input rendered');
  assert.ok(d.querySelectorAll('#homeQuick button').length >= 5, 'quick-hub shortcut pills rendered');
  ev("ACT.pickStart({city:'cgo'})");
  assert.equal(ev('UI.startCity'), 'cgo');
  assert.ok(d.querySelector('#homeQuick button.sun[data-hq="cgo"]'), 'quick-hub pill highlights selected city');
  ev("ACT.titleStep({s:'lvl'})");
  assert.match(d.getElementById('modalCard').textContent, /第 2\/2 步/, 'step 2/2 on difficulty screen');

  // 3. Start Regular Zhengzhou with preset Dynamic Ops -> Day 1 hierarchy & no double mode prompt
  ev("UI.dynamicMode='relaxed';ACT.start({});closeModal();selectCity('cgo');");
  const cgoPanel = d.getElementById('panelBody');
  const cgoHtml = cgoPanel.innerHTML;
  const bbIdx = cgoHtml.indexOf('launchBB');
  const cnIdx = cgoHtml.indexOf('china.traffic_mix');
  const gfwIdx = cgoPanel.textContent.indexOf('防火墙');
  const bbTxtIdx = cgoPanel.textContent.indexOf('开通');
  assert.ok(bbIdx > 0 && bbTxtIdx >= 0 && (gfwIdx < 0 || bbTxtIdx < gfwIdx), 'Home Broadband CTA placed above China specialty section on Day 1');
  assert.equal(cgoPanel.querySelector('[data-act="hubOpen"][data-args*="china"]'), null, 'Lv1 Zhengzhou hides premature China Ops button');
  const ixFold = cgoPanel.querySelector('details.note');
  assert.ok(ixFold && !ixFold.open && /IX|牌照/.test(ixFold.textContent), 'Lv4 China IX License collapsed in details at Lv1');

  // 4. Transit tab labels domestic vs international Chinese carriers clearly & tab switch resets scrollTop
  const sc = d.querySelector('#panelBody .scroll');
  if (sc) sc.scrollTop = 220;
  ev("ACT.tab({t:'up'})");
  const scAfter = d.querySelector('#panelBody .scroll');
  if (scAfter) assert.equal(scAfter.scrollTop, 0, 'ACT.tab resets panel scrollTop to 0');
  const trTxt = d.getElementById('panelBody').textContent;
  assert.match(trTxt, /国内骨干/, 'domestic China transit badge shown');

  // 5. Clicking Operations Center at Lv1 with preset S.dynamic='relaxed' shows auto-unlock card (not duplicate mode picker)
  ev("ACT.hubOpen({})");
  const hubTxt = d.getElementById('modalCard').textContent;
  assert.match(hubTxt, /已预设「轻松经营」/, 'shows preset auto-unlock card');
  assert.match(hubTxt, /公司等级/, 'shows Lv/4 progress');
  ev('closeModal()');

  // 6. Bank badge & Bank modal share liveLoanOffers() filtering expired offers identically
  ev("const bk=Object.keys(BANKS)[0];S.loanOffers=[{id:'old',exp:S.day-1,bank:bk,amt:1e6,rate:0.08,term:12},{id:'live',exp:S.day+10,bank:bk,amt:2e6,rate:0.06,term:12}];renderHUD();");
  assert.equal(ev('liveLoanOffers().length'), 1, 'liveLoanOffers filters out expired offers');
  assert.equal(d.getElementById('hBank').textContent, '1', 'HUD bank badge matches live offer count');

  // 7. Native China domestic link modal uses native dark fiber copy (never calls domestic player "foreign network")
  ev("S.cnLic.native=true;S.lvl=8;S.cash=1e9;ACT.buildPop({city:'pek'});closeModal();UI.lmode='df';openLinkModal('cgo','pek');");
  const lmTxt = d.getElementById('modalCard').textContent;
  assert.match(lmTxt, /本土运营商|暂未开放自建暗纤|国内自建光缆|基础电信/, 'uses native China dark fiber copy');
  assert.doesNotMatch(lmTxt, /境外网络暂不可/, 'does not mislabel native China operator as foreign');
  ev('closeModal()');
  assert.deepEqual(errors, []);
});
