const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('Multi-link corridor tide aggregates parallel links in hubPeakAlert, Link Panel, Tomorrow Plan, and Operations Center', () => {
  const { dom, ev, errors } = load({ lang: 'zh', seed: 48, online: false });
  const d = dom.window.document;
  ev(`UI.pitched=true;UI.startCity='pek';ACT.start({});closeModal();S.cash=1e9;S.lvl=9;S.nextFail=S.nextEvent=1e9;
    S.cnLic.native=true;ACT.buildPop({city:'tsn'});closeModal();
    for(const c of ['pek','tsn'])S.pops[c].rgen=RG_TOP;
    S.links=[
      {a:'pek',b:'tsn',id:'w1',kind:'wave',tier:2,ready:0,km:120,cut:0,trench:'t1',mo:5600},
      {a:'pek',b:'tsn',id:'w2',kind:'wave',tier:2,ready:0,km:120,cut:0,trench:'t1',mo:5600},
    ];
    S.day=20;opsStart(false);compute();
    // Simulate Wave #1 pinned at 400G/400G (100%) by L2 while Wave #2 holds only 71G/400G (18%) -> corridor 471/800G (58.9%)
    R.tide.series.load.w1=new Array(24).fill(400);
    R.tide.series.load.w2=new Array(24).fill(71);
    const f=opsTideForecast(S.day+1);
    f.series.load.w1.fill(400);
    f.series.load.w2.fill(71);
    for(const s of [R.tide.series,f.series]){
      for(const id of ['w1','w2'])for(const dir of s.loadDir[id])dir.fill(s.load[id][0]);
    }
    HUB_ALERT.delete(R);`);

  // 1. Corridor aggregator computes exact sum: 471 / 800 Gbps (~58.9%)
  const cor = JSON.parse(ev("JSON.stringify((()=>{const x=opsCorridorTide('pek|tsn',R.tide);return {count:x.count,cap:x.cap,peak:Math.round(x.peak),u:+x.u.toFixed(3)};})())"));
  assert.equal(cor.count, 2);
  assert.equal(cor.cap, 800);
  assert.equal(cor.peak, 471);
  assert.ok(cor.u > 0.58 && cor.u < 0.60);

  // 2. hubPeakAlert must NOT falsely trigger on an L2-pinned wave when aggregated corridor is only 58.9%!
  assert.equal(ev('hubPeakAlert()'), null, 'no false 90%/100% map or NOC alert when aggregated corridor has headroom');

  // 3. Link Panel defaults to Corridor Aggregate (471 / 800 Gbps) and offers 1-click switch to Single Link without opening modal
  ev("ACT.selLink({id:'w1'})");
  const panelTxt = d.getElementById('panelBody').textContent;
  assert.match(panelTxt, /走廊聚合 · 2 条/, 'defaults to aggregated corridor heading');
  assert.match(panelTxt, /471 Gbps \/ 800 Gbps \(59%\)/, 'displays aggregated load/capacity and utilization');
  const swBtns = [...d.querySelectorAll('#panelBody .tide-sw button')];
  assert.equal(swBtns.length, 2, 'renders corridor vs single-link switcher');
  swBtns[1].click(); // switch to Single link
  assert.equal(ev("$('modal').hidden"), true, 'toggling view stays inline without popping Operations modal');
  const singleTxt = d.getElementById('panelBody').textContent;
  assert.match(singleTxt, /当前单线/, 'switches cleanly to single-link mode');
  assert.match(singleTxt, /400 Gbps \/ 400 Gbps \(100%\)/);
  assert.match(singleTxt, /仍有充足冗余/, 'explains L2-pinned wave has corridor headroom');
  // Toggle back to corridor
  d.querySelectorAll('#panelBody .tide-sw button')[0].click();
  assert.match(d.getElementById('panelBody').textContent, /走廊聚合 · 2 条/);

  // 4. When aggregated corridor genuinely exceeds 85% (e.g. 400 + 320 = 720 / 800G = 90%) for 3h, hubPeakAlert fires accurately
  ev(`const f=opsTideForecast(S.day+1);
    f.series.load.w1.fill(200); f.series.load.w2.fill(100);
    for(const h of [19,20,21]){f.series.load.w1[h]=400;f.series.load.w2[h]=320;}
    for(const id of ['w1','w2'])for(const dir of f.series.loadDir[id])for(let h=0;h<24;h++)dir[h]=f.series.load[id][h];
    HUB_ALERT.delete(R);`);
  const al = JSON.parse(ev('JSON.stringify((()=>{const a=hubPeakAlert();return a&&{k:a.k,count:a.count,cap:a.cap,hours:a.hours,peak:+a.peak.toFixed(2),from:a.from};})())'));
  assert.deepEqual(al, { k: 'pek|tsn', count: 2, cap: 800, hours: 3, peak: 0.9, from: 19 });

  // 5. NOC sidebar renders structured .noc-peak card, clean .noc-deck, .noc-util, and 3-column .noc-kpis
  ev("ACT.leftTab({t:'noc'})");
  assert.ok(d.querySelector('#leftBody .noc-deck'), 'NOC renders structured 2-col command deck');
  assert.ok(d.querySelector('#leftBody .noc-util'), 'NOC renders clean secondary utility strip');
  assert.ok(d.querySelector('#leftBody .noc-peak'), 'NOC renders structured corridor peak alert card');
  assert.match(d.querySelector('#leftBody .noc-peak').textContent, /90%/);
  assert.equal(d.querySelectorAll('#leftBody .noc-kpis .nk').length, 3, 'NOC footer renders 3-column KPI card');

  // 6. Deep-linking from multi-link corridor targets aggregated scope k/pek|tsn in Operations Center
  ev("ACT.hubJump({to:'hub',tab:'tide',id:'w1',source:'noc'})");
  assert.equal(ev('opsTideInspector().scope'), 'k/pek|tsn');
  assert.match(d.getElementById('modalCard').textContent, /走廊聚合 · 2 条链路 · 800 Gbps/);
  ev('closeModal()');
  assert.deepEqual(errors, []);
});

test('Expanded v2.0-v2.3 universal and context-aware goals show and complete accurately', () => {
  const { ev, errors } = load({ lang: 'zh', online: false });
  ev("UI.startCity='fra';ACT.start({});S.cash=1e9;S.lvl=12");
  const ids = () => JSON.parse(ev('JSON.stringify(goals().map(g=>g.id))'));
  const base = ids();
  assert.ok(base.includes('fab') && base.includes('myix') && base.includes('qoe') && base.includes('campus'), 'universal v2.3 goals present');
  assert.ok(!base.includes('ops_tide') && !base.includes('cn_hub') && !base.includes('pie_const'), 'context-gated goals hidden when inactive');

  // Universal goal checks
  assert.equal(ev("GOALS.find(g=>g.id==='campus').ok()"), false);
  ev("S.pops.fra.site2=true;S.pops.fra.sites=4;S.pops.fra.campus=1");
  assert.equal(ev("GOALS.find(g=>g.id==='campus').ok()"), true);

  // Dynamic ops enables ops_* goals
  ev('opsStart(false)');
  const withOps = ids();
  assert.ok(withOps.includes('ops_tide') && withOps.includes('ops_client') && withOps.includes('ops_emp'));
  assert.equal(ev("GOALS.find(g=>g.id==='ops_tide').ok()"), false);
  ev("S.hub.tide.band='night'");
  assert.equal(ev("GOALS.find(g=>g.id==='ops_tide').ok()"), true);

  // Mainland China POP enables cn_hub goal
  ev("S.pops.cgo={...S.pops.fra}");
  assert.ok(ids().includes('cn_hub'));

  // Pie rocket company enables pie_const & pie_dsn goals
  ev("S.mode='sandbox';S.rules.gates='open';S.pieV=1;pieInit();ACT.pieFound()");
  const withPie = ids();
  assert.ok(withPie.includes('pie_const') && withPie.includes('pie_dsn'));
  assert.equal(ev("GOALS.find(g=>g.id==='pie_const').ok()"), false);
  assert.equal(ev("GOALS.find(g=>g.id==='pie_dsn').ok()"), false);
  ev("S.pops.nyc={...S.pops.fra};S.pops.tok={...S.pops.fra};S.pie.dishes.push({id:'d1',city:'fra',ant:16,array2:true},{id:'d2',city:'nyc',ant:8},{id:'d3',city:'tok',ant:8});S.pie.rd.las=true;S.pie.rd.vband=true;");
  assert.equal(ev("GOALS.find(g=>g.id==='pie_const').ok()"), true);
  assert.equal(ev("GOALS.find(g=>g.id==='pie_dsn').ok()"), true);
  assert.deepEqual(errors, []);
});

test('Play Guide 6th Satellite & Deep Space tab, updated handbook, and How-to-Play glossary render cleanly in both tiers', () => {
  const { dom, ev, errors } = load({ lang: 'zh', online: false });
  const d = dom.window.document;
  ev("beginGame('GuideTest','fra',{mode:'sandbox'});closeModal()");
  assert.deepEqual(JSON.parse(ev('JSON.stringify(GUIDE_TABS)')), ['new', 'basics', 'china', 'ops', 'space', 'ui']);
  for (const tier of ['beginner', 'bgp']) {
    ev(`ACT.guideTier({v:${JSON.stringify(tier)}})`);
    for (const tab of ['new', 'basics', 'china', 'ops', 'space', 'ui']) {
      ev(`ACT.guideOpen({tab:${JSON.stringify(tab)}})`);
      const text = d.getElementById('modalCard').textContent;
      assert.doesNotMatch(text, /undefined|NaN|\b(?:ux|guide|space|ops4)\.[a-z0-9_]+/);
      assert.ok(d.querySelectorAll('#modalCard .guide-card').length >= 6, `${tier}/${tab} has rich guidance cards`);
    }
  }
  // Guide jump to Pie Control works in Sandbox
  ev("ACT.guideOpen({tab:'space'});ACT.guideJump({to:'pie'})");
  assert.equal(ev("$('modal').className"), 'pie');
  ev('closeModal()');

  // Help encyclopedia includes new v2.3 topics
  ev('ACT.help()');
  const topics = ev('document.querySelectorAll("#helpGl details").length');
  assert.ok(topics >= 71, `expected >=71 glossary topics, got ${topics}`);
  const helpText = d.getElementById('helpGl').textContent;
  assert.match(helpText, /走廊聚合潮汐/);
  assert.match(helpText, /企业循环授信/);
  assert.match(helpText, /深空测控网/);
  ev('ACT.helpClose()');
  assert.deepEqual(errors, []);
});
