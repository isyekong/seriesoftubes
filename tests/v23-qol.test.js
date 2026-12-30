// v2.3 Wave 2 Commercial QoL Suite (#425, #426, #427, #398, #399, #119, #338, #377, #386)
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const start = (ev, city = 'fra') => {
  ev(`ACT.pickStart({city:'${city}'});ACT.start();S.cash=5e8;S.lvl=12;S.stats.peak=10000;`);
};

test('Tier 1 transition suite: transit impact preview, bulk cancel, and 1-click missing T1 peering (#425-#427)', () => {
  const { ev, errors } = load();
  start(ev, 'fra');
  ev(`
    ACT.buildPop({city:'nyc'});
    ACT.buildPop({city:'lon'});
    ACT.buildPop({city:'sin'});
    ACT.buildPop({city:'sao'});
    ACT.buildPop({city:'syd'});
    for (const c of Object.keys(S.pops)) { S.pops[c].rgen = 6; S.pops[c].routers = 4; }
    ACT.buyTransit({city:'fra',net:'ntt',tier:1});
    ACT.buyTransit({city:'nyc',net:'cog',tier:1});
    ACT.launchBB({city:'fra'});
    compute();
  `);
  // Impact preview for cancelling all transit shows lost reach & monthly savings without mutating S.transit
  const trial = JSON.parse(ev('JSON.stringify(transitTrial(null))'));
  assert.equal(trial.count, 2);
  assert.ok(trial.monthlySave > 0);
  assert.ok(trial.lostNets.length > 0, 'cancelling transit without T1 peering reports lost networks');
  assert.equal(trial.safe, false);
  assert.equal(ev('S.transit.length'), 2, 'trial leaves live S.transit untouched');

  // Calling cancelAllTransit without ok opens impact preview modal instead of deleting transit
  ev('ACT.cancelAllTransit({})');
  assert.equal(ev("$('modal').hidden"), false);
  assert.equal(ev('S.transit.length'), 2);

  // One-click T1 peering orders PNIs with eligible missing Tier 1 networks
  const plan = JSON.parse(ev('JSON.stringify(t1PeerPlan())'));
  assert.ok(plan.orders.length > 0, 'eligible missing Tier 1 networks found');
  const pniBefore = ev('S.pni.length');
  ev('ACT.t1PeerAll()');
  assert.equal(ev('S.pni.length'), pniBefore + plan.orders.length, 'all eligible T1 PNIs ordered in one click');

  // Confirming cancelAllTransit removes all transit ports at once
  ev('ACT.cancelAllTransit({ok:1})');
  assert.equal(ev('S.transit.length'), 0);
  assert.deepEqual(errors, []);
});

test('One-stop Fabric virtual circuit tab in Link Modal & grouped New Circuit modal (#398, #399)', () => {
  const { ev, errors } = load();
  start(ev, 'fra');
  ev(`
    ACT.buildPop({city:'ams'});
    ACT.buildPop({city:'lon'});
    for (const c of Object.keys(S.pops)) { S.pops[c].rgen = 4; S.pops[c].routers = 2; }
    compute();
  `);
  // Link modal between fra and ams offers Fabric circuit 3rd tab
  ev("openLinkModal('fra','ams')");
  assert.ok(ev("!!document.querySelector('#modal [data-act=\"dfMode\"][data-args*=\"vxc\"]')"), 'Fabric tab present in Link Modal');
  ev("ACT.dfMode({m:'vxc'})");
  assert.ok(ev("document.querySelectorAll('#modal [data-act=\"buyVxcBundle\"]').length > 0"), 'one-click Port+Circuit bundle buttons rendered');

  // Execute 1-click Port+Circuit bundle: buys NNI ports at both ends and provisions VXC atomically
  const fabId = ev("sharedFabrics('fra','ams')[0].id");
  ev(`ACT.buyVxcBundle({a:'fra',b:'ams',prov:'${fabId}',t:1})`);
  assert.ok(ev(`!!nniPort('fra','${fabId}')`), 'source NNI port provisioned');
  assert.ok(ev(`!!nniPort('ams','${fabId}')`), 'dest NNI port provisioned');
  assert.equal(ev(`S.links.filter(l=>l.kind==='vxc'&&l.prov==='${fabId}').length`), 1, 'VXC link provisioned');

  // Open Fabric New Circuit modal from fra: groups ready POPs first, POPs needing port with inline buy second, remote IXs third
  ev(`openVxcModal({from:'fra',prov:'${fabId}'})`);
  const html = ev("$('modalCard').innerHTML");
  assert.ok(html.includes('v23-vxcsum'), 'top headroom summary bar present');
  assert.ok(html.includes('buyNniQuick'), 'inline Buy Port Here button present for lon POP without port');
  // Click inline buy port for lon and confirm modal stays open & updates
  ev(`ACT.buyNniQuick({city:'lon',prov:'${fabId}',tier:1,from:'fra'})`);
  assert.ok(ev(`!!nniPort('lon','${fabId}')`), 'inline buyNniQuick created NNI port at lon');
  assert.equal(ev("$('modal').hidden"), false, 'Fabric modal remains open after inline port purchase');
  assert.deepEqual(errors, []);
});

test('Parallel waves corridor batch upgrade & batch decommission (#119)', () => {
  const { ev, errors } = load();
  start(ev, 'fra');
  ev(`
    ACT.buildPop({city:'ams'});
    S.pops.fra.rgen = 6; S.pops.ams.rgen = 6;
    S.pops.fra.routers = 4; S.pops.ams.routers = 4;
    UI.pending = {a:'fra',b:'ams'}; ACT.buildLink({tier:0});
    UI.pending = {a:'fra',b:'ams'}; ACT.buildLink({tier:0});
    UI.pending = {a:'fra',b:'ams'}; ACT.buildLink({tier:0});
    compute();
  `);
  assert.equal(ev("pairLinks('fra','ams').filter(l=>l.kind==='wave').length"), 3);
  const keepId = ev("pairLinks('fra','ams')[0].id");
  ev(`ACT.selLink({id:'${keepId}'})`);
  assert.ok(ev("$('panelBody').innerHTML.includes('v23-corridor')"), 'corridor batch bar rendered on link panel');

  // Batch upgrade all 3 parallel waves from 10G (tier 0) to 100G (tier 1)
  ev("ACT.batchUpWaves({a:'fra',b:'ams',tier:1})");
  assert.equal(ev("pairLinks('fra','ams').every(l=>l.tier===1)"), true, 'all 3 waves upgraded to tier 1');

  // Batch decommission other 2 waves keeping keepId
  ev(`ACT.batchRmWaves({a:'fra',b:'ams',keep:'${keepId}',ok:1})`);
  assert.equal(ev("pairLinks('fra','ams').length"), 1);
  assert.equal(ev("pairLinks('fra','ams')[0].id"), keepId);
  assert.deepEqual(errors, []);
});

test('Router hardware value audit and fleet bulk-swap (#377)', () => {
  const { ev, errors } = load();
  start(ev, 'fra');
  ev(`
    ACT.buildPop({city:'ams'});
    ACT.buildPop({city:'lon'});
    for (const c of ['fra','ams','lon']) { S.pops[c].rgen = 0; S.pops[c].routers = 2; }
    compute();
  `);
  const au = JSON.parse(ev('JSON.stringify(rtrAudit(0))'));
  assert.ok(au.gbpsPerK > 0, 'efficiency metric computed');
  assert.ok(au.bestAlt && au.bestAlt.g > 0, 'better model suggested for starter router');
  const target = au.bestAlt.g;

  // Bulk swap modal opens on !ok
  ev(`ACT.bulkSwapModel({from:0,to:${target}})`);
  assert.equal(ev("$('modal').hidden"), false);
  // Confirm swaps all 3 POPs atomically
  ev(`ACT.bulkSwapModel({from:0,to:${target},ok:1})`);
  assert.equal(ev(`['fra','ams','lon'].every(c=>S.pops[c].rgen===${target})`), true, 'all 3 POPs swapped to target model');
  assert.deepEqual(errors, []);
});

test('Multiplayer player-transit appears in city Transit tab and NOC Connections (#386)', () => {
  const { ev, errors } = load();
  start(ev, 'fra');
  ev(`
    S.fed = { on: true, deals: [{ id: 'd1', key: 'pub123', name: 'PlayerNet', deal: 'transit', role: 'buy', st: 'run', start: 0, end: Date.now() + 86400e3 * 30, terms: { at: ['fra'], mbps: 100000, perGbps: 80, term: 30 } }] };
    compute();
  `);
  const rows = JSON.parse(ev('JSON.stringify(fedConnTransitRows())'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].city, 'fra');
  assert.equal(rows[0].cap, 100);
  assert.ok(ev("conns().some(r=>r.fedDeal==='d1')"), 'player transit included in NOC conns()');
  assert.ok(ev("fedCityTransitHtml('fra').includes('PlayerNet')"), 'player transit rendered in city Transit tab');
  assert.deepEqual(errors, []);
});
