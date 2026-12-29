'use strict';
const {test, before} = require('node:test');
const assert = require('node:assert/strict');
let group;
before(async () => { group = await import('../worker/fed-alliance.js'); });

const BASE = 20000 * 86400, SLOT = 300, DAY = 288, MONTH = 8640;
const [A, B, C, D, E] = [...'ABCDE'].map(c => c.repeat(43));
const legs = [
  {seller: A, k: 'sin|tyo', rate: 300},
  {seller: B, k: 'mrs|sin', rate: 300},
  {seller: C, k: 'fra|mrs', rate: 300},
];
function fixture({dues = 0, members = [B, C]} = {}) {
  let n = 0;
  const ids = new Map([[A, 'userA'], [B, 'userB'], [C, 'userC'], [D, 'userD'], [E, 'userA']]);
  const money = new Map([...ids.keys()].map(k => [k, 1e8]));
  const lines = new Map(), sites = new Map(), records = [];
  const ctx = {
    s: {leases: []}, key: A, slot: BASE,
    owner: k => ids.get(k) || '',
    distinct: keys => keys.every(k => ids.has(k)) && new Set(keys.map(k => ids.get(k))).size === keys.length,
    site: (key, c) => sites.get(key + c),
    lines: key => [...lines].filter(([k]) => k.startsWith(key)).map(([, v]) => v),
    line: (key, k) => lines.get(key + k),
    free: (key, k) => (ctx.line(key, k)?.free || 0) - held(key, k, ctx.slot),
    capacity: (key, k, at = ctx.slot) => Math.min(1, (ctx.line(key, k)?.free || 0) / Math.max(1, held(key, k, at))),
    ref: () => 300, id: () => 'x' + ++n, funds: key => money.get(key),
    pay(key, amount, why) {
      assert.ok(money.has(key) && Number.isSafeInteger(amount));
      records.push({key, amount, why});
      money.set(key, money.get(key) + amount);
    },
  };
  function held(key, k, at) {
    return group.fxGroupHeld(ctx.s, key, k, at) + ctx.s.leases.reduce((g, p) =>
      g + (p.seller === key && p.k === k && p.from <= at && p.until > at ? p.g : 0), 0);
  }
  function line(key, k, g = 400, ms = 40, domains = ['pipe-' + key[0] + '-' + k]) {
    lines.set(key + k, {k, g, free: g, ms, domains, plants: [{kind: 'estate', id: 'old_1', g}]});
  }
  for (const x of ids.keys()) for (const c of ['tyo', 'sin', 'mrs', 'fra']) sites.set(x + c, {c, g: 600});
  for (const l of legs) line(l.seller, l.k);
  function cmd(key, op, data = {}, expected = '') {
    ctx.key = key;
    assert.equal(group.fxGroup(ctx, {op, id: 'x1', ...data}), expected, op + ' by ' + key[0]);
  }
  function view(key = A) {
    ctx.key = key;
    return group.fxGroupView(ctx);
  }
  function advance(n) {
    const from = ctx.slot;
    ctx.slot += n * SLOT;
    group.fxSettleGroup(ctx, from, ctx.slot);
  }
  function bid(args = {}) {
    cmd(A, 'tender', {legs, term: MONTH * 3, ms: 200, g: 400, ...args});
    return ctx.s.jobs.at(-1).id;
  }
  function sign(id, keys = [A, B, C], revision = 1) {
    for (const key of keys) cmd(key, 'confirm', {id, revision});
  }
  function venture(args = {}) {
    const plant = args.kind === 'cable' ? 'cable_1' : 'old_1';
    if (args.kind === 'cable') ctx.line(A, legs[0].k).plants = [{kind: 'cable', id: plant, g: 400}];
    cmd(A, 'venture', {kind: 'estate', k: legs[0].k, g: 400, plant,
      parts: [{key: A, share: 40}, {key: B, share: 60}], ...args});
    return ctx.s.assets.at(-1).id;
  }
  cmd(A, 'found', {name: 'Pacific', dues});
  for (const who of members) {
    cmd(A, 'invite', {who});
    cmd(who, 'join');
  }
  return {ctx, cmd, view, bid, sign, venture, advance, line, records, ids, money, sites};
}

test('alliances require consent and unique accounts; officer, owner and IX permissions survive handover', () => {
  const {cmd, view, advance, ctx, sites, money} = fixture({dues: 300});
  cmd(B, 'invite', {who: D}, 'permission');
  cmd(A, 'invite', {who: E}, 'same_account');
  cmd(E, 'found', {name: 'Hidden', dues: 0}, 'same_account');
  cmd(D, 'join', {}, 'permission');
  assert.deepEqual(view(D).alliances, []);
  cmd(A, 'role', {role: 'officer', who: B});
  cmd(B, 'invite', {who: D});
  assert.equal(view(D).alliances[0].members[0].lines.length, 0);
  cmd(D, 'join');
  assert.deepEqual(view(D).alliances[0].members[0].lines, [{k: legs[0].k, g: 400, free: 400, ms: 40}]);
  cmd(B, 'role', {role: 'owner', who: B}, 'permission');
  cmd(A, 'ix', {c: 'sin', g: 600, pref: 'z'}, 'invalid');
  cmd(A, 'ix', {c: 'sin', g: 600, pref: 'low'});
  assert.equal(view().alliances[0].members[0].pref, 'low');
  cmd(B, 'ix', {c: 'tyo', g: 100}, 'conflict');
  cmd(B, 'ix', {c: 'sin', g: 601}, 'stock');
  cmd(B, 'ix', {c: 'sin', g: 300});
  cmd(B, 'ix', {c: 'sin', g: 600});
  sites.get(B + 'sin').g = 240;
  const port = view().alliances[0].members[1];
  assert.equal(port.g, 600);
  assert.equal(port.delivered, 240);
  advance(DAY);
  assert.equal(view().alliances[0].bank, 40);
  assert.equal(money.get(B), 1e8 - 10);
  cmd(A, 'leave', {}, 'permission');
  cmd(A, 'role', {role: 'owner', who: B});
  cmd(A, 'disband', {}, 'permission');
  cmd(A, 'leave');
  assert.equal(group.fxGroupSites(ctx.s, A, 'sin', ctx.slot), 0);
  cmd(B, 'disband');
  assert.equal(view(B).alliances.length, 0);
  for (const key of [A, B, C, D]) assert.equal(money.get(key), 1e8);
});

test('no stale signatures, impersonation, hidden fields or overselling when capacity moves before signature', () => {
  const {cmd, bid, sign, line, ctx, view} = fixture();
  const id = bid();
  sign(id, [A, C]);
  cmd(C, 'reprice', {id, revision: 1, leg: 0, rate: 320}, 'permission');
  cmd(A, 'reprice', {id, revision: 1, leg: 0, rate: 601}, 'price');
  cmd(A, 'reprice', {id, revision: 1, leg: 0, rate: 350});
  assert.deepEqual(view().jobs[0].signed, []);
  cmd(B, 'confirm', {id, revision: 1}, 'stale');
  sign(id, [C, B], 2);
  assert.equal(group.fxGroupHeld(ctx.s, A, legs[0].k, ctx.slot), 0);
  line(B, legs[1].k, 200);
  cmd(A, 'confirm', {id, revision: 2}, 'stock');
  assert.deepEqual(view(B).jobs[0].signed, [C, B]);
  line(B, legs[1].k);
  sign(id, [A], 2);
  assert.equal(group.fxGroupHeld(ctx.s, B, legs[1].k, ctx.slot), 400);
  cmd(A, 'confirm', {id, revision: 2}, 'stale');
  cmd(A, 'withdraw', {id}, 'stale');
  assert.equal(view(D).jobs.length, 0);
  const before = JSON.stringify(ctx.s);
  assert.doesNotMatch(JSON.stringify(view(B)), /userA|pipe-|Acc|domains|joined/);
  assert.equal(JSON.stringify(ctx.s), before);
});

test('reject malformed, branching, looping and disconnected routes; bids expire or may be withdrawn', () => {
  const {cmd, bid, advance, view} = fixture();
  const tender = (patch, error = 'invalid') =>
    cmd(A, 'tender', {legs, term: MONTH, ms: 200, g: 400, ...patch}, error);
  for (const g of [0, -1, NaN, Infinity, 1.4, '5', 1e10]) tender({g});
  for (const k of ['ams|fra', 'sin|zzz', 'mrs|tyo', 'fra|mrs|tyo', 'mrs|fra']) {
    tender({legs: [legs[0], legs[1], {...legs[2], k}]});
  }
  tender({legs: [legs[0], legs[1], {...legs[2], seller: B}]}, 'same_account');
  tender({legs: [null, null]});
  tender({ms: 119}, 'latency');
  tender({legs: [legs[0], {...legs[1], rate: 149}]}, 'price');
  const one = bid();
  cmd(B, 'withdraw', {id: one}, 'permission');
  cmd(A, 'withdraw', {id: one});
  const id = bid();
  advance(7 * DAY);
  cmd(A, 'confirm', {id, revision: 1}, 'stale');
  assert.equal(view().jobs.length, 0);
});

test('Tokyo to Frankfurt pays on bottleneck and cumulative latency, including departed and normally offline members', () => {
  const {cmd, bid, sign, advance, line, ctx, view, money} = fixture();
  const id = bid({ms: 120});
  sign(id);
  advance(MONTH);
  assert.equal(view().jobs[0].paid, 360000);
  cmd(B, 'leave');
  assert.equal(view(B).jobs[0].id, id);
  cmd(A, 'disband', {}, 'conflict');
  line(B, legs[1].k, 200, 40);
  advance(MONTH);
  let job = view().jobs[0];
  assert.equal(job.delivered, 200);
  assert.equal(job.paid, 540000);
  assert.equal(job.legs[1].fine, 15000);
  assert.equal(job.legs[0].fine, 0);
  line(B, legs[1].k, 400, 160);
  ctx.s = JSON.parse(JSON.stringify(ctx.s));
  advance(MONTH);
  job = view(B).jobs[0];
  assert.equal(job.lat, 240);
  assert.equal(job.paid, 720000);
  assert.deepEqual(job.legs.map(l => l.fine), [0, 75000, 0]);
  for (const l of job.legs) assert.equal(money.get(l.seller), 1e8 + l.paid - l.fine);
  assert.equal(group.fxGroupHeld(ctx.s, B, legs[1].k, ctx.slot), 0);
  cmd(A, 'disband');
});

test('lease expiration changes the exact shared physical denominator mid-interval', () => {
  const {bid, sign, ctx, advance, view} = fixture();
  sign(bid());
  ctx.s.leases.push({seller: B, buyer: A, k: legs[1].k, g: 400, from: BASE, until: BASE + MONTH * SLOT});
  advance(2 * MONTH);
  assert.equal(view().jobs[0].paid, 540000);
  assert.equal(view().jobs[0].legs[1].fine, 15000);
});

test('actual outage gets time-limited NPC substitution; replay, reconnect and restart never mint money', () => {
  function run(batch) {
    const {bid, sign, ctx, advance, view, line, money} = fixture({dues: 600});
    sign(bid());
    line(B, legs[1].k, 0);
    for (const n of batch) advance(n);
    return {ctx, advance, view, line, money};
  }
  const one = run([DAY + 3]), many = run(Array(DAY + 3).fill(1));
  assert.deepEqual(one.view(), many.view());
  assert.deepEqual(one.money, many.money);
  const {ctx, advance, view, line, money} = one;
  let job = view().jobs[0];
  assert.equal(job.delivered, 0);
  assert.equal(job.legs[1].npc, false);
  assert.equal(job.legs[1].paid, 0);
  assert.equal(job.legs[1].fine + job.legs[1].covered, 4810);
  assert.equal(job.legs[0].paid, 4000);
  assert.equal(job.legs[0].fine, 0);
  const checkpoint = JSON.stringify(ctx.s);
  const sums = new Map(money);
  group.fxSettleGroup(ctx, BASE, ctx.slot);
  assert.equal(JSON.stringify(ctx.s), checkpoint);
  assert.deepEqual(money, sums);
  ctx.s = JSON.parse(checkpoint);
  line(B, legs[1].k);
  advance(MONTH);
  job = view().jobs[0];
  assert.equal(job.legs[1].paid, 120000);
  assert.equal(job.delivered, 400);
  const early = run([3]);
  assert.ok(early.view().jobs[0].legs[1].npc);
  early.advance(10);
  early.line(B, legs[1].k);
  early.advance(1);
  assert.equal(early.view().jobs[0].legs[1].npc, false);
});

test('shared-risk backup is refused; path-wide independent protection pays the actual standby operator', () => {
  const {cmd, line, bid, sign, ctx, advance, view} = fixture({members: [B, C, D]});
  const protectedLegs = legs.map(l => ({...l, backup: D}));
  for (const l of legs) line(D, l.k);
  line(D, legs[0].k, 400, 50, ctx.line(A, legs[0].k).domains);
  cmd(A, 'tender', {legs: protectedLegs, g: 400, ms: 200, term: MONTH}, 'conflict');
  line(D, legs[0].k, 400, 50);
  const id = bid({legs: protectedLegs});
  sign(id);
  assert.equal(view().jobs[0].from, 0);
  sign(id, [D]);
  assert.ok(view().jobs[0].protected);
  assert.equal(group.fxGroupHeld(ctx.s, D, legs[0].k, ctx.slot), 400);
  line(D, legs[0].k, 400, 50, ctx.line(C, legs[2].k).domains);
  assert.equal(view().jobs[0].protected, false, 'common duct on a different leg');
  line(D, legs[0].k, 400, 50);
  line(A, legs[0].k, 0, 0, []);
  advance(MONTH);
  const job = view(D).jobs[0];
  assert.equal(job.delivered, 400);
  assert.equal(job.legs[0].paid, 0);
  assert.equal(job.legs[0].backupPaid, 120000);
  assert.equal(job.legs[0].npc, false);
  assert.equal(job.paid, 360000);
  assert.equal(job.lat, 130);
});

test('dual estate bids, minimum shares, atomic equity checks and contractual exit without windfall', () => {
  const {cmd, venture, money, records, view, ctx, advance} = fixture();
  const k = legs[0].k;
  const proposal = {kind: 'estate', plant: 'old_1', k, g: 400, parts: [{key: A, share: 30}, {key: B, share: 60}]};
  cmd(A, 'venture', proposal, 'invalid');
  cmd(A, 'venture', {...proposal, parts: [{key: A, share: 90}, {key: A, share: 10}]}, 'same_account');
  cmd(A, 'venture', {...proposal, g: 1, parts: [{key: A, share: 99}, {key: B, share: 1}]}, 'invalid');
  const id = venture(), other = venture();
  cmd(A, 'invest', {id});
  cmd(B, 'invest', {id: other});
  money.set(A, 0);
  cmd(B, 'invest', {id}, 'funds');
  assert.equal(records.length, 0);
  assert.deepEqual(view().assets[0].signed, [A]);
  money.set(A, 1e8);
  cmd(B, 'invest', {id});
  cmd(A, 'invest', {id: other}, 'conflict');
  assert.deepEqual(view().ownEstates, ['old_1']);
  assert.deepEqual(view(B).ownEstates, []);
  assert.equal(view().assets[0].parts[1].delivered, 0);
  advance(1);
  const asset = view().assets[0];
  assert.equal(asset.price, 240000);
  assert.equal(view(B).assets[0].ms, 40);
  assert.deepEqual(view(B).assets[0].domains, ctx.line(A, k).domains);
  assert.deepEqual(view(C).assets[0].domains, []);
  assert.deepEqual(asset.parts.map(p => p.g), [160, 240]);
  assert.equal(group.fxGroupHeld(ctx.s, A, k, ctx.slot), 240);
  assert.equal(group.fxGroupSites(ctx.s, B, 'sin', ctx.slot), 240);
  assert.equal(group.fxGroupSites(ctx.s, B, 'tyo', ctx.slot), 240);
  assert.equal(money.get(A), 1e8 - asset.parts[0].amount);
  assert.equal(money.get(B), 1e8 - asset.parts[1].amount);
  cmd(A, 'divest', {id}, 'conflict');
  cmd(B, 'leave');
  assert.equal(view(B).assets[0].parts[1].g, 240);
  advance(MONTH);
  cmd(B, 'divest', {id});
  cmd(B, 'divest', {id}, 'stale');
  assert.equal(view(B).assets[0].parts[1].refund, 76800);
  assert.equal(group.fxGroupHeld(ctx.s, A, k, ctx.slot), 0);
  assert.equal(group.fxGroupSites(ctx.s, B, 'sin', ctx.slot), 0);
  assert.equal(group.fxGroupHeld(ctx.s, A, k, BASE), 240, 'historical slot still covered');
  cmd(A, 'divest', {id});
  assert.equal(view().assets[0].until, ctx.slot);
  assert.ok(money.get(B) < 1e8 && money.get(A) < 1e8);
  assert.equal(ctx.s.estates.length, 1);
  assert.equal(view(D).assets.length, 0);
});

test('a funded cable has real end ports, losses and no duplicate claims against leases or alliance IX', () => {
  const {cmd, venture, line, ctx, sites, view, advance} = fixture();
  const k = legs[0].k;
  const id = venture({kind: 'cable'});
  cmd(A, 'invest', {id});
  ctx.s.leases.push({seller: C, buyer: B, k, g: 400, from: BASE, until: BASE + DAY * SLOT});
  cmd(B, 'invest', {id}, 'sites');
  ctx.s.leases[0].g = 300;
  cmd(B, 'invest', {id});
  assert.equal(view(B).assets[0].parts[1].delivered, 0);
  assert.equal(group.fxGroupHeld(ctx.s, A, k, BASE), 240);
  advance(12);
  cmd(B, 'ix', {c: 'sin', g: 61}, 'stock');
  cmd(B, 'ix', {c: 'sin', g: 60});
  assert.equal(group.fxGroupSites(ctx.s, B, 'sin', BASE), 600);
  sites.get(B + 'sin').g = 300;
  assert.equal(group.fxGroupPortRate(ctx, B, 'sin', BASE), 0.5);
  assert.equal(view(B).assets[0].parts[1].delivered, 120);
  assert.equal(view(B).alliances[0].members[1].delivered, 30);
  ctx.line(A, k).plants[0].g = 60;
  assert.equal(view(B).assets[0].parts[1].delivered, 60);
  line(A, k, 400);
  assert.equal(view(B).assets[0].parts[1].delivered, 0, 'a parallel estate is not the contracted cable');
  ctx.line(A, k).plants = [{id: 'cable_1', kind: 'cable', g: 400}];
  sites.delete(B + 'tyo');
  assert.equal(view(B).assets[0].parts[1].delivered, 0);
});

test('site partnership shares finite port capacity, can shrink on faults, expires exactly and refunds cannot repeat', () => {
  const {cmd, venture, sites, ctx, view, advance} = fixture();
  const id = venture({kind: 'site', c: 'sin', g: 500});
  cmd(A, 'invest', {id}); cmd(B, 'invest', {id});
  assert.equal(group.fxGroupSites(ctx.s, A, 'sin', BASE), 300);
  cmd(A, 'ix', {c: 'sin', g: 301}, 'stock');
  cmd(A, 'ix', {c: 'sin', g: 300});
  advance(6);
  sites.get(A + 'sin').g = 180;
  assert.equal(view(B).assets[0].parts[1].delivered, 90);
  assert.equal(view(A).alliances[0].members[0].delivered, 90);
  advance(3 * MONTH);
  assert.equal(group.fxGroupSites(ctx.s, A, 'sin', ctx.slot), 300);
  assert.equal(view(B).assets[0].parts[1].delivered, 0);
  cmd(B, 'divest', {id}, 'stale');
});

test('an asynchronous drill records the failed segment, genuine added service and no inventory or billing changes', () => {
  const {cmd, bid, sign, advance, line, ctx, view, records} = fixture({members: [B, C, D]});
  const id = bid();
  sign(id);
  const k = legs[0].k;
  const before = group.fxGroupHeld(ctx.s, A, k, ctx.slot);
  cmd(A, 'drill', {id, leg: 0});
  const challenge = view().challenges[0];
  assert.equal(challenge.before, 0);
  assert.deepEqual(challenge.segments.map(l => l.g), [0, 400, 400]);
  cmd(A, 'assist', {id: challenge.id, k}, 'permission');
  line(B, k, 100, 40, ctx.line(A, k).domains);
  cmd(B, 'assist', {id: challenge.id, k}, 'conflict');
  line(B, k, 180);
  cmd(B, 'assist', {id: challenge.id, k});
  cmd(B, 'assist', {id: challenge.id, k}, 'conflict');
  assert.equal(records.length, 0);
  assert.equal(ctx.free(B, k), 180);
  advance(2 * DAY);
  const balance = records.length;
  line(D, k, 400);
  cmd(D, 'assist', {id: challenge.id, k});
  const recap = view(B).challenges[0];
  assert.equal(recap.after, 400);
  assert.deepEqual(recap.helpers, [{key: B, g: 180}, {key: D, g: 220}]);
  assert.equal(records.length, balance);
  assert.equal(group.fxGroupHeld(ctx.s, A, k, ctx.slot), before);
  assert.equal(ctx.free(D, k), 400);
  advance(5 * DAY);
  cmd(C, 'assist', {id: challenge.id, k}, 'stale');
});

test('typed plant, approval-time capacity, UTC commissioning and ownership history all bind to the same asset', () => {
  const {cmd, ctx, view, advance, money} = fixture();
  const k = legs[0].k, l = ctx.line(A, k);
  const form = {kind: 'cable', k, plant: 'sea1', g: 400,
    parts: [{key: A, share: 30}, {key: B, share: 70}]};
  cmd(A, 'venture', form, 'stock');
  cmd(A, 'venture', {...form, plant: 'old_1'}, 'stock');
  cmd(A, 'venture', {...form, plant: ''}, 'invalid');
  l.plants = [{kind: 'cable', id: 'sea1', g: 400}];
  cmd(A, 'venture', form);
  const id = view().assets[0].id;
  cmd(B, 'invest', {id});
  l.plants[0].g = 200;
  cmd(A, 'invest', {id}, 'stock');
  assert.equal(money.get(B), 1e8);
  l.plants[0].g = 400;
  cmd(A, 'invest', {id});
  assert.equal(view().assets[0].ready, BASE + 3600);
  cmd(A, 'venture', form, 'conflict');
  advance(11);
  assert.equal(view(B).assets[0].parts[1].delivered, 0);
  advance(1);
  assert.equal(view(B).assets[0].parts[1].delivered, 280);
  l.plants[0].id = 'parallel1';
  assert.equal(view(B).assets[0].parts[1].delivered, 0);
  l.plants[0].id = 'sea1';
  advance(3 * MONTH);
  assert.equal(view(B).assets[0].parts[1].delivered, 0);
  assert.equal(group.fxGroupHeld(ctx.s, A, k, ctx.slot), 0);
});

test('a withdrawn consortium cannot sell an estate twice, including after the recap ages out', () => {
  const {cmd, ctx, venture, view, advance} = fixture();
  const id = venture();
  cmd(A, 'invest', {id}); cmd(B, 'invest', {id});
  cmd(B, 'divest', {id}); cmd(A, 'divest', {id});
  assert.equal(view(B).assets[0].parts[1].refund, 115200);
  advance(MONTH + 1);
  ctx.s = JSON.parse(JSON.stringify(ctx.s));
  assert.deepEqual(view(A).assets, []);
  assert.deepEqual(view(A).ownEstates, ['old_1']);
  cmd(A, 'venture', {kind: 'estate', k: legs[0].k, plant: 'old_1', g: 400,
    parts: [{key: A, share: 40}, {key: C, share: 60}]}, 'conflict');
});
