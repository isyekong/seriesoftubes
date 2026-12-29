const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('the multiplayer rule follows company, difficulty and custom challenges before starting on a phone', () => {
  const { dom, ev, errors } = load({ lang: 'zh' });
  const d = dom.window.document;
  ev("window.innerWidth=390;showTitle();ACT.titleStep({s:'co'})");
  assert.equal(d.getElementById('entryMode').textContent, ev("tr('entry.multi')"));
  ev("UI.nm='My network';ACT.pickStart({city:'ams'});ACT.titleStep({s:'lvl'})");
  assert.equal(d.querySelector('[data-lv=relaxed] .entry-mode').textContent, ev("tr('entry.multi')"));
  ev("ACT.titleLv({l:'custom'});ACT.modeToggle({id:'economics'})");
  assert.equal(d.querySelector('[data-lv=custom] .entry-mode').textContent, ev("tr('entry.solo')"));
  ev("ACT.modeToggle({id:'economics'})");
  assert.equal(d.querySelector('[data-lv=custom] .entry-mode').textContent, ev("tr('entry.multi')"));
  ev("ACT.titleStep({s:'co'})");
  assert.equal(d.getElementById('entryMode').textContent, ev("tr('entry.multi')"));
  assert.equal(d.getElementById('nmIn').value, 'My network');
  assert.equal(d.getElementById('homeSel').value, 'ams');
  ev("ACT.titleStep({s:'lvl'});ACT.start({})");
  assert.equal(ev("S.name"), 'My network');
  assert.equal(ev("!!UI.pendGame"), false);
  assert.equal(d.querySelector('#modal .isteps'), null);
  ev("installOffer()");
  assert.ok(d.querySelector('#toasts [data-act="installHide"]'));
  ev("ACT.installHide();UI.pitched=false;installOffer()");
  assert.equal(ev("installCardOn()"), false);
  assert.deepEqual(errors, []);
});

test('title and account inventories share ordering, tags and search across renames and duplicate names', () => {
  const { dom, ev, errors } = load();
  const d = dom.window.document;
  ev(`cloudSetUser({id:'u',username:'u',displayName:'Player'});
    for(const [id,asn] of [['a',200001],['b',200002]]){
      localStorage.setItem(SLOT_K+id,JSON.stringify({v:1,name:'Blue',day:12,asn}));cloudSlotMetaSet(id,{userId:'u',rev:1});
    }
    CLOUD.slots=[{slotId:'a',name:'Renamed',asn:200001,rev:2,day:99},{slotId:'rem',name:'Cloud',rev:5,day:9,updatedAt:Date.now()}];
    showTitle()`);
  const rows = () => [...d.querySelectorAll('.entry-row:not([hidden])')].map(x => [x.dataset.slot, x.textContent]);
  const expected = rows();
  assert.equal(expected.length, 3);
  const search = q => {
    const field = d.getElementById('entrySearch');
    field.value = q;
    field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    return rows().map(r => r[0]);
  };
  assert.deepEqual(search('as 200002'), ['b']);
  assert.deepEqual(search('renamed'), ['a']);
  search('');
  ev('cloudListModal()');
  assert.deepEqual(rows(), expected);
  assert.deepEqual(search('Blue'), ['a','b']);
  assert.deepEqual(search('missing'), []);
  assert.equal(d.getElementById('entryEmpty').hidden, false);
  assert.deepEqual(errors, []);
});

test('the first company explains revenue and launch leaves the result visible without a welcome toast', () => {
  const { dom, ev, errors } = load({ lang: 'zh' });
  const d = dom.window.document;
  ev("window.innerWidth=390;window.__TUBES_TUT__=true;showTitle()");
  assert.equal(d.querySelector('.entry-doors').open, false);
  d.querySelector('.tbuild').click();
  assert.equal(d.querySelector('.tco.on .entry-first').textContent, ev("tr('entry.first')"));
  ev("ACT.titleStep({s:'lvl'});ACT.start({})");
  const coach = d.getElementById('coach');
  assert.equal(coach.dataset.step, '0');
  assert.equal(d.querySelector('#toasts .toast'), null);
  ev("$('panel').classList.add('full');ACT.launchBB({city:S.home})");
  assert.equal(coach.dataset.step, '1');
  assert.equal(d.getElementById('panel').classList.contains('full'), false);
  assert.ok(coach.textContent.includes(ev("fmt$(bbCost(S.home))")));
  assert.ok(coach.textContent.includes(ev("fmtG(S.pops[S.home].bb.d)")));
  assert.deepEqual(errors, []);
});

test('bottleneck practice is replayable in help without changing a real network', () => {
  const { dom, ev, errors } = load();
  const d = dom.window.document, click = s => d.querySelector('#modalCard [data-act=entryPractice]'+s).click();
  ev('showHelp()');
  click('');
  click('[data-args*=spare]');
  assert.equal(d.querySelector('.entry-practice .why').textContent, ev("tr('entry.spare')"));
  click('[data-args*=upgrade]');
  click('[data-args*=transit]');
  assert.match(d.querySelector('.entry-confirmed').textContent, /\+\$250/);
  click('');
  click('[data-args*=upgrade]');
  click('[data-args*=direct]');
  assert.match(d.querySelector('.entry-confirmed').textContent, /\+\$100/);
  ev("ACT.helpClose();ACT.start({});showHelp()");
  const before = ev('JSON.stringify(S)');
  click('');
  d.querySelector('.entry-practice [data-act=helpClose]').click();
  assert.equal(ev('JSON.stringify(S)'), before);
  assert.deepEqual(errors, []);
});

test('account recovery is informational, username rules persist, password visibility is per-field and focus returns', () => {
  const { dom, ev, errors } = load();
  const d = dom.window.document;
  ev('CLOUD.ready=true;showTitle();ACT.cloudOpen()');
  assert.equal(d.querySelectorAll('.cl-tabs button').length, 1);
  assert.equal(d.querySelectorAll('#clSubmit').length, 1);
  const help = d.querySelector('.entry-recovery');
  assert.ok(help.querySelector('a').href.endsWith('/issues/new'));
  assert.equal(help.querySelector('[data-act]'), null);
  d.querySelector('.cl-tabs button').click();
  assert.equal(d.getElementById('clUserHint').textContent, ev("tr('cloud.username_ph')"));
  d.getElementById('clUser').value = 'x';
  const toggle = d.querySelector('[aria-controls=clPass]');
  toggle.click();
  assert.equal(d.getElementById('clPass').type, 'text');
  assert.equal(d.getElementById('clPass2').type, 'password');
  toggle.click();
  assert.equal(d.getElementById('clPass').type, 'password');
  d.getElementById('clSubmit').click();
  assert.equal(d.activeElement.id, 'clUser');
  assert.equal(d.getElementById('clUserError').hidden, false);
  ev("ACT.cloudClose()");
  assert.equal(d.activeElement, d.querySelector('.title-account'));
  assert.deepEqual(errors, []);
});

test('transfer previews give size, version, mode and duplicate warning without releasing the original', async () => {
  const { dom, ev, errors } = load();
  const d = dom.window.document;
  const original = ev("ACT.start({});save(true);UI.slot");
  assert.ok(ev("parseSave(JSON.stringify({...packSave(S),day:10000001})).err"));
  assert.equal(ev('UI.slot'), original);
  await ev('xferPack(UI.slot).then(x=>{UI.xfer=x;openModal(xferHtml())})');
  assert.ok(d.querySelector('.entry-confirmed').textContent.includes(ev('slotSize(UI.xfer.bytes)')));
  ev("importAsk(parseSave(JSON.stringify({app:'series-of-tubes',S:packSave(S),version:'0.7'})))");
  assert.match(d.querySelector('.entry-confirmed').textContent, /0\.7/);
  assert.equal(d.querySelector('#modalCard .why').textContent, ev("tr('entry.duplicate')"));
  assert.equal(ev('UI.slot'), original);
  ev('ACT.importGo()');
  assert.notEqual(ev('UI.slot'), original);
  assert.equal(ev('slotIdx().length'), 2);
  assert.ok(d.getElementById('toasts').textContent.includes(ev("tr('entry.destination')")));
  assert.deepEqual(errors, []);
});

test('a loss explains recent outlays and a same-seed replay gets a fresh slot with the same rules', () => {
  const { ev, dom, errors } = load({ seed: 99 });
  const d = dom.window.document;
  ev("showTitle();ACT.titleStep({s:'co'});ACT.titleCo({k:'broker'});ACT.titleStep({s:'lvl'});ACT.start({})");
  const id = ev('UI.slot'), setup = () => ev("JSON.stringify([S.name,S.home,S.asn,S.charter,S.seed0,S.rules])");
  const before = setup(), draws = () => ev("JSON.stringify([Math.random(),Math.random(),Math.random()])"), first = draws();
  ev("ACT.entryRetry()");
  assert.equal(ev('UI.slot'), id, 'retry cannot discard a live network');
  ev("S.day=32;spend(14000);spend(13000);spend(10001);spend(90);ACT.launchBB({city:S.home});S.hist=[{d:2,rev:3000,cost:1000},{d:32,rev:1300,cost:6700}];S.lost=true;showLose()");
  assert.deepEqual(JSON.parse(ev("JSON.stringify(S.recentSpend.map(x=>x.c))")), [ev('bbCost(S.home)'), 10001, 13000]);
  const review = d.querySelector('#modalCard .entry-confirmed');
  assert.equal(review.querySelectorAll('li').length, 3);
  assert.match(review.textContent, /\$3\.0k → \$1\.3k/);
  assert.ok(review.textContent.includes(ev("tr('entry.trim')")));
  d.querySelector('[data-act=entryRetry]').click();
  assert.notEqual(ev('UI.slot'), id);
  assert.equal(setup(), before);
  assert.equal(draws(), first);
  assert.equal(ev('S.day'), 0);
  assert.equal(ev('S.recentSpend'), undefined);
  assert.equal(ev('slotIdx().some(x=>x.id!==UI.slot)'), false);
  assert.deepEqual(errors, []);
});

test('old unseeded saves never promise an identical replay and weekly replays keep their own week', () => {
  const { ev, errors } = load();
  ev("ACT.start({});delete S.seed0;S.lost=true;showLose()");
  assert.equal(ev("!!document.querySelector('[data-act=entryRetry]')"), false);
  ev("const w=weekly('2025-W13');beginGame('Week',w.city,{scn:w,seed:w.seed});S.lost=true;showLose();ACT.entryRetry()");
  assert.equal(ev('S.scn.key'), '2025-W13');
  assert.equal(ev('S.seed0'), 202513);
  assert.deepEqual(errors, []);
});
