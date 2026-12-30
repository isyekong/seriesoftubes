const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('HUD, map bar, and left drawer prominently surface Operations Center and Play Guide', () => {
  const { dom, ev, errors } = load({ lang: 'zh' });
  const d = dom.window.document;
  ev('ACT.start({})');
  const hHub = d.getElementById('hHub');
  assert.equal(hHub.hidden, false, 'Operations Center chip is visible on HUD');
  assert.equal(hHub.classList.contains('ready'), true, 'unactivated save highlights #hHub as ready');
  assert.ok(d.querySelector('#lensBar [data-act="hubOpen"]'), 'floating map bar has Operations Center button');
  assert.ok(d.querySelector('#leftBody #guideQuickCard [data-act="hubOpen"]'), 'Goals drawer has Operations Center quick entry');
  assert.ok(d.querySelector('#leftBody #guideQuickCard [data-act="guideOpen"]'), 'Goals drawer has Play Guide quick entry');

  // Enabling Dynamic Operations updates HUD chip, left stage chips, and lensBar 24h Tide Map button
  ev('S.lvl=8;ACT.hubOpen();ACT.hubDo({action:"start",d:{}});closeModal();renderAll()');
  assert.equal(hHub.classList.contains('on'), true);
  assert.ok(d.querySelector('#lensBar [data-act="lensTide"]'), 'Tide Map shortcut appears on map bar once unlocked');
  assert.ok(d.querySelectorAll('#leftBody .guide-stages .gstage.on').length >= 2);

  // NOC tab also has direct Operations Center and Guide shortcuts
  ev('ACT.leftTab({t:"noc"})');
  assert.ok(d.querySelector('#leftBody [data-act="hubOpen"]'));
  assert.ok(d.querySelector('#leftBody [data-act="guideOpen"]'));

  // Scenarios hide #hHub cleanly
  ev('ACT.startScn({id:SCN[0].id})');
  assert.equal(d.getElementById('hHub').hidden, true);
  assert.deepEqual(errors, []);
});

test('two-tier Beginner vs BGP mode adapts tutorial coach, regional China hints, Play Guide, and How-to-Play manual', () => {
  const { dom, ev, errors } = load({ lang: 'zh' });
  const d = dom.window.document;

  // Title setup step shows Beginner vs BGP tactile cards and Dynamic Operations mode cards
  ev("showTitle();ACT.titleStep({s:'co'});ACT.pickStart({city:'cgo'});ACT.titleStep({s:'lvl'})");
  assert.ok(d.getElementById('guideChoiceBox'), 'new-game setup renders experience tier choice');
  assert.equal(d.querySelectorAll('#guideChoiceBox .setup-card').length, 2, 'renders 2 tactile guide cards');
  assert.equal(d.querySelectorAll('#dynChoiceBox .setup-row').length, 3, 'renders 3 tactile dynamic mode cards');
  assert.equal(d.getElementById('dynamicMode').value, 'relaxed');
  ev('ACT.dynModeSet({v:"strict"})');
  assert.equal(d.getElementById('dynamicMode').value, 'strict');
  assert.ok(d.querySelector('#dynChoiceBox .setup-row.on[data-dyn-mode="strict"]'));
  ev('ACT.dynModeSet({v:"relaxed"})');
  assert.equal(ev('guideTier()'), 'beginner');
  ev('ACT.guideTier({v:"bgp"})');
  assert.equal(ev('guideTier()'), 'bgp');

  // Starting in Zhengzhou (Mainland China) with tutorial active adapts coach copy between BGP and Beginner
  ev('window.__TUBES_TUT__=true;localStorage.removeItem("sot-tut");ACT.start({})');
  const coach = d.getElementById('coach');
  assert.equal(coach.hidden, false);
  const bgpStep0 = coach.textContent;
  assert.match(bgpStep0, /ARPU|QoE/);
  assert.ok(coach.querySelector('[data-act="guideOpen"][data-args*="china"]'), 'Mainland China start shows regional guide shortcut on coach');

  ev('ACT.guideTier({v:"beginner"})');
  const begStep0 = coach.textContent;
  assert.notEqual(begStep0, bgpStep0, 'switching to Beginner updates coach copy immediately');

  // Advance to step 1 (Transit) and verify China gateway hint differs by tier
  ev('ACT.launchBB({city:"cgo"})');
  assert.equal(coach.dataset.step, '1');
  const begStep1 = coach.textContent;
  assert.match(begStep1, /七大国际出口局/);
  ev('ACT.guideTier({v:"bgp"})');
  assert.match(coach.textContent, /Customer Cone|P95/);

  // Zhengzhou city panel exposes regional Zhengzhou hub guidance and China handbook button
  assert.ok(d.querySelector('#panelBody [data-act="guideOpen"][data-args*="china"]'));
  assert.match(d.getElementById('panelBody').textContent, /CGO|12ms/);

  // Play Guide 5 tabs all render cleanly in both tiers without raw keys or undefined
  for (const tier of ['beginner', 'bgp']) {
    ev(`ACT.guideTier({v:${JSON.stringify(tier)}})`);
    for (const tab of ['new', 'basics', 'china', 'ops', 'ui']) {
      ev(`ACT.guideOpen({tab:${JSON.stringify(tab)}})`);
      const text = d.getElementById('modalCard').textContent;
      assert.doesNotMatch(text, /undefined|NaN|\bguide\.[a-z0-9_]+/);
      assert.ok(d.querySelectorAll('#modalCard .guide-card').length >= 4);
    }
  }

  // How-to-Play category filters and tier toggle work alongside search
  ev('ACT.help()');
  const totalTopics = ev('document.querySelectorAll("#helpGl details").length');
  assert.ok(totalTopics >= 65, 'expanded manual includes original + China + v2.0 topics');
  ev('ACT.helpCat({c:"ops"})');
  const opsShown = ev('[...document.querySelectorAll("#helpGl details")].filter(x=>!x.hidden).length');
  assert.ok(opsShown >= 10 && opsShown < totalTopics);
  ev('ACT.helpCat({c:"region"})');
  const regShown = ev('[...document.querySelectorAll("#helpGl details")].filter(x=>!x.hidden).length');
  assert.ok(regShown >= 7 && regShown < totalTopics);
  ev('ACT.helpCat({c:"all"})');
  assert.equal(ev('[...document.querySelectorAll("#helpGl details")].filter(x=>!x.hidden).length'), totalTopics);
  assert.deepEqual(errors, []);
});

test('returning players get dismissible v2.2 tour card and Operations Center tabs show dismissible contextual tips', () => {
  const { dom, ev, errors } = load({ lang: 'zh' });
  const d = dom.window.document;
  ev('localStorage.setItem("sot-tut","1");localStorage.removeItem("sot-guide-v22");ACT.start({});S.day=30;renderAll()');
  assert.ok(d.getElementById('guideTourCard'), 'returning player sees v2.2 tour card in Goals drawer');
  assert.equal(d.getElementById('hHubBadge').hidden, false, 'unactivated returning save badges #hHub');

  ev('ACT.guideTourHide()');
  assert.equal(d.getElementById('guideTourCard'), null, 'dismissing hides the tour card');
  assert.equal(ev('guideTourSeen()'), true);

  // Operations Center inline tip renders per tab and can be dismissed
  ev('S.lvl=10;opsStart(false);ACT.hubOpen({tab:"china"})');
  assert.ok(d.querySelector('#modalCard .guide-inline'), 'Operations Center tab shows inline contextual tip');
  ev('ACT.guideTipHide({k:"hub_china"})');
  assert.equal(d.querySelector('#modalCard .guide-inline'), null, 'dismissing hides that tab tip persistently');
  assert.deepEqual(errors, []);
});
