const test = require('node:test');
const assert = require('node:assert/strict');
const { load: load0 } = require('./harness');

const open = [];
test.afterEach(() => {
  for (const p of open.splice(0)) {
    try { p.ev('pieGlobeClose();closeModal()'); } catch (e) {}
    p.dom.window.close();
  }
});
const load = () => { const p = load0(); open.push(p); return p; };

const setupPie = (ev) => {
  ev("ACT.modeSet({m:'sandbox'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.nextFail=1e9;S.nextEvent=1e9;");
  ev("for(const c of ['sin','nyc','lon'])if(!S.pops[c])ACT.buildPop({city:c});ACT.pieFound();ACT.pieFactory();ACT.piePad({city:'sin'});");
  ev("S.pie.rd.las=true;S.pie.stock=200;ACT.pieDish({city:'fra'});S.pie.lic.DE={state:'ok',until:1e6};compute();");
};

test('Pie Control polish: launch pad/date labels (#366), insured/laser queue badges (#367), and Dual-Array gateway (#371)', () => {
  const { ev, errors } = load();
  setupPie(ev);
  // Queue an insured + laser launch and check badges & launch button pad/date
  ev("ACT.pieIns({});ACT.pieTab({t:'crust'});ACT.pieOpen();");
  const crustHtml = ev("$('modalCard').innerHTML");
  assert.match(crustHtml, /Singapore|新加坡/, '#366 launch button displays selected launch pad');
  ev("ACT.pieLaunch({rk:'falcon',cr:'short'});");
  const qHtml = ev("$('modalCard').innerHTML");
  assert.ok(qHtml.includes('🛡️') && qHtml.includes('🔦'), '#367 launch queue displays insurance and laser badges');

  // #371 Dual-Array requires 16 antennas AND 2+ sites (or campus)
  ev("const d=S.pie.dishes[0];d.ant=PIE_ANT_MAX;compute();");
  assert.equal(ev("pieDishDualOk(S.pie.dishes[0])"), false, 'Blocked on single-site POP');
  ev("S.pops.fra.site2=true;compute();");
  assert.equal(ev("pieDishDualOk(S.pie.dishes[0])"), true, 'Eligible on 2-site mega-hub POP');
  const capBefore = ev("pieDishes().find(x=>x.city==='fra').g");
  const moBefore = ev("pieMo()");
  ev("ACT.pieDishDual({id:S.pie.dishes[0].id});compute();");
  assert.equal(ev("S.pie.dishes[0].array2"), true);
  assert.equal(ev("pieDishes().find(x=>x.city==='fra').g"), capBefore * 2, 'Dual-Array doubles dish throughput');
  assert.equal(ev("pieMo()"), moBefore + ev("PIE_DUAL_MO"), 'Dual-Array adds monthly operating rent');
  // Preserved across save sanitize
  ev("const copy=JSON.parse(JSON.stringify(S));sanitize(copy);window._a2=copy.pie.dishes[0].array2;");
  assert.equal(ev("window._a2"), true, 'array2 survives save sanitization');
  assert.deepEqual(errors, []);
});

test('Enlarged Orbital Globe UI supports Theater mode, Reset View, Crust layer filters, and live HUD without mutating #modal className', () => {
  const { ev, errors } = load();
  setupPie(ev);
  ev("S.pie.crusts.short.cohorts=[{n:1200,day:S.day,las:true}];S.pie.crusts.frozen.cohorts=[{n:400,day:S.day,las:true}];compute();");
  ev("ACT.pieOpen();");
  assert.equal(ev("$('modal').className"), 'pie', 'Modal keeps exact className pie');
  assert.ok(ev("!!document.querySelector('#modal .pghud')"), 'Live telemetry HUD overlay rendered');
  assert.ok(ev("!!document.querySelector('#modal .pgtip')"), 'Hover tooltip container rendered');

  // Theater expand mode toggles .pie-cols.pie-theater while keeping #modal.className === 'pie'
  ev("ACT.pieExpand({});");
  assert.equal(ev("$('modal').className"), 'pie');
  assert.ok(ev("!!document.querySelector('#modal .pie-cols.pie-theater')"), 'Theater layout activated on .pie-cols');

  // Crust layer filter hides selected shell in pieGlobeData
  const nAll = ev("pieGlobeData().crusts.length");
  ev("ACT.pieCrustVis({cr:'frozen'});");
  assert.equal(ev("pieGlobeData().crusts.length"), nAll - 1, 'Hiding frozen shell filters pieGlobeData');
  ev("ACT.pieCrustVis({cr:'frozen'});");
  assert.equal(ev("pieGlobeData().crusts.length"), nAll, 'Restoring frozen shell brings it back');

  // Globe available on Crusts and Bottlenecks tabs, and collapsible via pieGlobeToggle
  ev("ACT.pieTab({t:'crust'});");
  assert.ok(ev("!!document.querySelector('#modal .pgcv')"), 'Globe stays visible on Crusts tab');
  ev("ACT.pieGlobeToggle({});");
  assert.equal(ev("!!document.querySelector('#modal .pgcv')"), false, 'Globe hides cleanly on request');
  ev("ACT.pieGlobeToggle({});ACT.pieGlobeReset({});");
  assert.ok(ev("!!document.querySelector('#modal .pgcv')"), 'Globe restores cleanly');
  assert.deepEqual(errors, []);
});

test('Interplanetary & Deep-Space reserved architecture models Earth-Moon-Mars light time, Solar Conjunction, DSN readiness, and SOT_SPACE API', () => {
  const { ev, errors } = load();
  setupPie(ev);
  // Public extension API contract
  assert.equal(ev("typeof window.SOT_SPACE==='object' && window.SOT_SPACE.version==='1.0-reserved'"), true);
  assert.ok(ev("window.SOT_SPACE.listBodies().length >= 4"), 'Registers Earth, LEO, Moon, Mars');
  assert.equal(ev("window.SOT_SPACE.registerCelestialBody({id:'l4',kind:'relay',orbitAu:1.0,periodDays:365.256,phase0Deg:80})"), true);
  assert.ok(ev("!!window.SOT_SPACE.getBody('l4')"), 'Custom celestial bodies can be registered dynamically');

  // Lunar physics (~384,400 km, ~1.28s one-way, ~2.56s RTT, never in solar conjunction)
  const luna = JSON.parse(ev("JSON.stringify(spaceOrbitalState('luna', 100))"));
  assert.ok(luna.distKm > 355000 && luna.distKm < 410000, 'Lunar distance realistic: ' + luna.distKm);
  assert.ok(luna.oneWaySec > 1.15 && luna.oneWaySec < 1.4, 'Lunar light time ~1.28s: ' + luna.oneWaySec);
  assert.equal(luna.conjunction, false);

  // Martian orbital sweep across full 780-day synodic cycle hits both opposition and Solar Conjunction blackout
  const sweep = JSON.parse(ev(`JSON.stringify((()=>{
    let minKm=1e12,maxKm=0,conjDay=-1;
    for(let d=0;d<780;d++){
      const s=spaceOrbitalState('mars',d);
      if(s.distKm<minKm)minKm=s.distKm;
      if(s.distKm>maxKm)maxKm=s.distKm;
      if(s.conjunction&&conjDay<0)conjDay=d;
    }
    return {minKm,maxKm,conjDay};
  })())`));
  assert.ok(sweep.minKm < 105e6 && sweep.maxKm > 350e6, 'Mars swings across realistic AU distance range: ' + JSON.stringify(sweep));
  assert.ok(sweep.conjDay >= 0, 'Mars enters Solar Conjunction during 780-day synodic cycle');
  const blk = JSON.parse(ev(`JSON.stringify(spaceLinkBudget('mars', ${sweep.conjDay}, {mode:'optical'}))`));
  const rly = JSON.parse(ev(`JSON.stringify(spaceLinkBudget('mars', ${sweep.conjDay}, {mode:'optical',relay:true}))`));
  assert.equal(blk.ok, false, 'Direct Mars link blacks out during Solar Conjunction');
  assert.equal(blk.reason, 'solar_conjunction');
  assert.equal(rly.ok, true, 'L4/L5 optical relay bypasses Solar Conjunction blackout');
  assert.ok(rly.maxMbps > 0);

  // DSN 3-longitude readiness responds to player's real Earth dishes
  ev("ACT.pieDish({city:'nyc'});ACT.pieDish({city:'sin'});for(const d of S.pie.dishes)d.ant=8;S.pie.rd.vband=true;S.pie.rd.heavy=true;compute();");
  const dsn = JSON.parse(ev("JSON.stringify(spaceDsnReadiness(S))"));
  assert.equal(dsn.covered, 3, 'Americas (NYC), EMEA (FRA), APAC (SIN) cover all 3 DSN longitude sectors');
  assert.equal(dsn.score, 100, 'Full 3-sector DSN + lasers + V-band + heavy rocket hits 100% readiness');

  // S.space save schema survives sanitize round-trip
  ev("S.space={version:1,bodies:{mars:{surveyed:true}},relays:[{id:'r1',body:'mars',kind:'l4_opt'}],dtnBuffers:{mars:512},dsnSites:['fra','nyc','sin'],reserved:{dlc:1}};");
  ev("const copy=JSON.parse(JSON.stringify(S));sanitize(copy);window._sp=copy.space;");
  assert.equal(ev("window._sp.dtnBuffers.mars"), 512);
  assert.equal(ev("window._sp.relays.length"), 1);

  // Deep Space tab renders & scrubs epoch cleanly
  ev("ACT.pieOpen();ACT.pieTab({t:'space'});");
  assert.ok(ev("!!document.querySelector('#modal .sp-cv')"), 'Deep Space orbital canvas rendered');
  ev("ACT.pieSpaceBody({body:'luna'});ACT.pieSpaceMode({mode:'ka'});ACT.pieSpaceDay({v:120});");
  assert.equal(ev("UI.spaceBody"), 'luna');
  assert.equal(ev("UI.spaceMode"), 'ka');
  assert.equal(ev("UI.spaceDayOff"), 120);
  assert.deepEqual(errors, []);
});
