const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

// Exercise the same modal and delegated clicks as the title, without a server or a playable save.
function ui(lang) {
  const { dom, ev, errors } = load({ lang });
  const w = dom.window, d = w.document, get = id => d.getElementById(id);
  const action = name => d.querySelector(`#modalCard [data-act="${name}"]`);
  ev('CLOUD.ready=true');
  return { ev, errors, w, d, get, action };
}

test('registration errors stay by their field, keep input, and release it on close', async () => {
  const { ev, errors, w, d, get, action } = ui('zh');
  ev("cloudModal(); ACT.cloudAuthTab({t:'register'})");
  assert.equal(get('modalCard').querySelector('h2').textContent, ev("tr('cloud.signup_title')"));
  const password = get('clPass'), confirm = get('clPass2');
  get('clUser').value = 'Test1';
  get('clEmail').value = 'missing-domain';
  password.value = 'sample-only';
  confirm.value = 'sample-only';
  await w.eval('ACT.cloudAuthSubmit({})');
  const email = get('clEmail');
  assert.equal(d.activeElement, email);
  assert.equal(email.getAttribute('aria-invalid'), 'true');
  assert.equal(get(email.getAttribute('aria-describedby')).textContent, ev("tr('cloud.err_invalid_email')"));
  assert.equal(get('clPass'), password);
  assert.equal(get('clPass2'), confirm);
  assert.equal(confirm.value, password.value);
  email.value = 'test@example.org';
  email.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.notEqual(email.getAttribute('aria-invalid'), 'true');
  confirm.value = 'different';
  await w.eval('ACT.cloudAuthSubmit({})');
  assert.equal(d.activeElement, confirm);
  assert.equal(password.value, 'sample-only');
  assert.equal(get('clSubmit').disabled, false);
  action('cloudClose').click();
  assert.equal(get('clPass'), null);
  ev('cloudModal()');
  assert.equal(get('clPass').value, '');
  assert.deepEqual(errors, []);
});

test('a failed sign-in leaves the form editable and a delayed error does not reopen a dismissed form', async () => {
  const { ev, errors, w, get, action } = ui();
  ev('cloudModal()');
  get('clUser').value = 'user1';
  const input = get('clPass');
  input.value = 'sample-only';
  w.fetch = async () => Response.json({ error: 'invalid_credentials' }, { status: 401 });
  await w.eval('ACT.cloudAuthSubmit({})');
  assert.equal(input, get('clPass'));
  assert.equal(input.value, 'sample-only');
  assert.equal(get('clSubmit').disabled, false);
  assert.ok(get('modalCard').textContent.includes(ev("tr('cloud.err_invalid_credentials')")));
  let finish;
  w.fetch = () => new Promise(resolve => { finish = resolve; });
  const pending = w.eval('ACT.cloudAuthSubmit({})');
  assert.equal(get('clSubmit').disabled, true);
  action('cloudClose').click();
  finish(Response.json({ error: 'network' }, { status: 503 }));
  await pending;
  assert.equal(get('clUser'), null);
  assert.equal(ev('CLOUD.authBusy'), false);
  assert.deepEqual(errors, []);
});

test('account, all saves, save details and deletion are distinct steps', () => {
  const { ev, errors, action, get } = ui();
  ev(`CLOUD.user={id: 'viewer', username:'example', displayName:'Wide Network'};
    CLOUD.slots=[{slotId:'wan', name:'Metro East', rev:3, day:6, asn:211210, updatedAt:Date.now(), sizeBytes:20500}];
    CLOUD.quota={usedBytes:102400,maxBytes:67108864,maxSaveBytes:8388608};
    cloudModal()`);
  assert.match(get('modalCard').textContent, /64 MB/);
  assert.equal(action('cloudAdmin'), null);
  action('cloudListOpen').click();
  assert.match(get('modalCard').textContent, /Metro East/);
  assert.equal(action('cloudDelGo'), null);
  assert.equal(action('cloudDelAsk'), null);
  action('cloudDetailOpen').click();
  assert.ok(action('cloudPullOpen'));
  assert.ok(action('cloudSnaps'));
  assert.equal(action('cloudSyncSlot'), null);
  assert.equal(action('cloudDelGo'), null);
  action('cloudDelAsk').click();
  assert.match(get('modalCard').textContent, /Metro East/);
  assert.ok(action('cloudDelGo'));
  action('cloudDetailOpen').click();
  assert.equal(action('cloudDelGo'), null);
  assert.equal(ev('CLOUD.slots.length'), 1);
  assert.deepEqual(errors, []);
});

test('guests can manage a damaged local save without logging in or uploading', () => {
  const { ev, errors, action } = ui();
  ev(`localStorage.setItem(SLOT_K+'lost','broken');slotIdx(true);ACT.cloudListOpen()`);
  assert.ok(action('importPick'));
  assert.equal(action('cloudSyncAll'), null);
  action('cloudDetailOpen').click();
  assert.ok(action('slotRetry'));
  assert.ok(action('slotExport'));
  assert.equal(action('cloudSyncSlot'), null);
  assert.equal(action('cloudDelAsk'), null);
  assert.deepEqual(errors, []);
});

test('password changes retain the fields for corrections and discard them on dismissal in-game', async () => {
  const { ev, errors, w, d, get, action } = ui('zh');
  ev("UI.nm='Demo A';ACT.start({});cloudSetUser({id:'viewer',username:'example',displayName:'Test'});cloudModal()");
  action('cloudPwOpen').click();
  const current = get('clCurPw'), next = get('clNewPw');
  current.value = 'before-sample';
  next.value = 'after-sample';
  get('clNewPw2').value = 'different';
  await ev('ACT.cloudPwSubmit()');
  assert.equal(d.activeElement, get('clNewPw2'));
  assert.equal(get('clNewPw'), next);
  get('clNewPw2').value = next.value;
  w.fetch = async () => Response.json({ error: 'invalid_credentials' }, { status: 400 });
  await ev('ACT.cloudPwSubmit()');
  assert.equal(d.activeElement, current);
  assert.equal(next.value, 'after-sample');
  assert.equal(get('clSubmit').disabled, false);
  ev('closeModal()');
  assert.equal(get('clCurPw'), null);
  assert.equal(get('clNewPw'), null);
  assert.deepEqual(errors, []);
});

test('guest, paused and occupied saves have distinct actions and no automatic bulk upload', () => {
  const { ev, errors, action, get } = ui('zh');
  ev(`localStorage.setItem(SLOT_K+'demo',JSON.stringify({v:1,name:'Guest',day:12}));slotIdx(true);
    cloudSetUser({id:'viewer',username:'example'});cloudListModal()`);
  assert.equal(action('cloudSyncAll'), null);
  action('cloudDetailOpen').click();
  assert.equal(action('cloudSyncSlot').textContent, ev("tr('cloud.link_btn')"));
  action('cloudSyncSlot').click();
  assert.equal(ev("cloudSlotOwner('demo')"), 'guest');
  assert.equal(ev('UI.confirm'), 'bind:viewer:demo');
  assert.match(get('clConfirm').textContent, /@example/);
  action('cloudCancelConfirm').click();
  assert.equal(ev('UI.confirm'), null);
  assert.equal(get('clConfirm'), null);
  ev("cloudSlotMetaSet('demo',{userId:'viewer',paused:true});cloudListModal()");
  assert.equal(action('cloudSyncAll'), null);
  action('cloudDetailOpen').click();
  assert.equal(action('cloudSyncSlot').textContent, ev("tr('cloud.relink_btn')"));
  ev("cloudSlotMetaSet('demo',{userId:'viewer',rev:0});cloudListModal()");
  assert.ok(action('cloudSyncAll'));
  ev("localStorage.setItem(SLOT_HB+'demo',JSON.stringify({w:'another',t:Date.now()}))");
  action('cloudDetailOpen').click();
  assert.ok(get('modalCard').textContent.includes(ev("tr('slots.open_in_another_window')")));
  assert.ok(action('slotExport'));
  assert.equal(action('slotDel').disabled, true);
  assert.equal(action('cloudSyncSlot').disabled, true);
  assert.deepEqual(errors, []);
});

test('the conflict screen compares both saves and leads with keeping both', () => {
  const { ev, errors, action, get } = ui('zh');
  ev(`localStorage.setItem(SLOT_K+'demo',JSON.stringify({v:1,name:'Local save',day:12}));slotIdx(true);
    cloudSetUser({id:'viewer',username:'example'});
    cloudSlotMetaSet('demo',{userId:'viewer',rev:1});
    CLOUD.slots=[{slotId:'demo',name:'Remote save',day:24,rev:2}];
    ACT.cloudDetailOpen({id:'demo'})`);
  assert.equal(action('cloudSyncSlot'), null);
  assert.equal(action('cloudPullOpen'), null);
  action('cloudConflictSlot').click();
  assert.match(get('modalCard').textContent, /Local save/);
  assert.match(get('modalCard').textContent, /Remote save/);
  const choices = [...get('modalCard').querySelectorAll('[data-act="cloudResolve"]')];
  assert.deepEqual(choices.map(b => JSON.parse(b.dataset.args).choice), ['both', 'local', 'cloud']);
  assert.equal(choices[0].closest('details'), null);
  assert.ok(choices.slice(1).every(b => b.closest('details:not([open])')));
  ev("const list=slotIdx();Object.assign(list[0],{name:'Updated local',seq:7});slotIdxPut(list);cloudConflictModal()");
  assert.match(get('modalCard').textContent, /Updated local/);
  assert.doesNotMatch(get('modalCard').textContent, /Local save/);
  ev('showTitle()');
  assert.equal(get('slotList').querySelector('.slot-go').dataset.act, 'cloudDetailOpen');
  get('slotList').querySelector('.slot-more').click();
  assert.ok(action('cloudConflictSlot'));
  action('slotDel').click();
  action('slotDelGo').click();
  assert.equal(ev('CLOUD.conflict'), null);
  assert.equal(ev("cloudSlotState('demo')"), 'cloud_only');
  get('slotList').querySelector('.slot-more').click();
  assert.ok(action('cloudPullOpen'));
  assert.deepEqual(errors, []);
});

test('a failed deletion keeps the confirmation visible and does not discard the save', async () => {
  const { ev, errors, action, w, get } = ui('zh');
  ev(`cloudSetUser({id:'viewer',username:'example'});
    CLOUD.slots=[{slotId:'demo',name:'Remote save',day:24,rev:2}];
    ACT.cloudDetailOpen({id:'demo'})`);
  action('cloudDelAsk').click();
  assert.ok(get('modalCard').textContent.includes(ev("tr('cloud.delete_only_copy')")));
  w.fetch = async () => Response.json({ error: 'rate_limited' }, { status: 429 });
  await ev("ACT.cloudDelGo({id:'demo'})");
  assert.equal(ev('CLOUD.view'), 'delete');
  assert.equal(ev('CLOUD.slots.length'), 1);
  assert.ok(get('modalCard').textContent.includes(ev("tr('cloud.err_rate_limited')")));
  assert.equal(action('cloudDelGo').disabled, false);
  w.fetch = async () => Response.json({ ok: true });
  await ev("ACT.cloudDelGo({id:'demo'})");
  assert.equal(ev('CLOUD.view'), 'list');
  assert.equal(ev('CLOUD.slots.length'), 0);
  assert.equal(ev('CLOUD.lastErr'), '');
  assert.deepEqual(errors, []);
});

test('after reconnecting, a guest keeps the current registration form until the account changes', async () => {
  const { ev, errors, get, w } = ui('zh');
  ev("cloudModal();ACT.cloudAuthTab({t:'register'})");
  const password = get('clPass');
  password.value = 'sample-only';
  w.__TUBES_CLOUD_TEST__ = true;
  w.fetch = async () => Response.json({ configured: true, user: null });
  await ev('CLOUD.offline=true;cloudBoot(true)');
  assert.equal(get('clPass'), password);
  assert.equal(password.value, 'sample-only');
  ev("cloudSetUser({id:'viewer',username:'example'});cloudRefreshUi(true)");
  assert.equal(get('clPass'), null);
  assert.match(get('modalCard').textContent, /example/);
  assert.deepEqual(errors, []);
});

test('display name edits validate in place and update the account and title without changing saves', async () => {
  const { ev, errors, d, w, get, action } = ui('zh');
  ev(`cloudSetUser({id:'viewer',username:'example',displayName:'Name A'},{usedBytes:1234});
    CLOUD.slots=[{slotId:'demo',name:'Remote save',day:24,rev:2}];cloudModal()`);
  action('cloudProfileOpen').click();
  const field = get('clProfile');
  assert.equal(field.value, 'Name A');
  const requests = [];
  w.fetch = async (path, options) => {
    const data = JSON.parse(options.body);
    requests.push([path, options.method, data]);
    if (requests.length === 1) return Response.json({ error: 'invalid_display_name' }, { status: 400 });
    return Response.json({ user: { id: 'viewer', username: 'example', displayName: data.displayName } });
  };
  field.value = '  ';
  await ev('ACT.cloudProfileSubmit()');
  assert.equal(requests.length, 0);
  assert.equal(d.activeElement, field);
  field.value = 'Name B';
  await ev('ACT.cloudProfileSubmit()');
  assert.equal(get('clProfile'), field);
  assert.equal(field.value, 'Name B');
  assert.equal(get('clProfileError').textContent, ev("tr('cloud.err_invalid_display_name')"));
  assert.equal(get('clSubmit').disabled, false);
  field.value = '  Name    C  ';
  await ev('ACT.cloudProfileSubmit()');
  assert.deepEqual(requests[1], ['/api/auth/profile', 'POST', { displayName: 'Name C' }]);
  assert.equal(get('modalCard').querySelector('h2').textContent, 'Name C');
  assert.equal(ev('CLOUD.quota.usedBytes'), 1234);
  assert.equal(ev('CLOUD.slots[0].slotId'), 'demo');
  action('cloudClose').click();
  assert.match(get('cloudTitleBar').textContent, /Name C/);
  assert.deepEqual(errors, []);
});

test('a late display name response cannot overwrite a different account', async () => {
  const { ev, errors, w, get, action } = ui();
  ev("cloudSetUser({id:'first',username:'alpha',displayName:'Name A'});cloudModal()");
  action('cloudProfileOpen').click();
  get('clProfile').value = 'Name B';
  let finish;
  w.fetch = () => new Promise(resolve => { finish = resolve; });
  const pending = ev('ACT.cloudProfileSubmit()');
  assert.equal(get('clSubmit').disabled, true);
  ev("cloudSetUser({id:'second',username:'bravo',displayName:'Name C'});cloudRefreshUi(true)");
  finish(Response.json({user:{id:'first',username:'alpha',displayName:'Name B'}}));
  await pending;
  assert.equal(ev('CLOUD.user.id'), 'second');
  assert.equal(get('modalCard').querySelector('h2').textContent, 'Name C');
  assert.deepEqual(errors, []);
});

test('an in-place restore asks next to the selected snapshot and can be canceled', () => {
  const { ev, errors, action, get } = ui('zh');
  ev(`cloudSetUser({id:'viewer',username:'example'});
    CLOUD.snapsFor='demo';CLOUD.snaps=[{rev:4,name:'Saved network',sizeBytes:3000}];cloudSnapsModal()`);
  get('modalCard').querySelector('[data-act=cloudSnapRestore].ghost').click();
  assert.match(get('clConfirm').textContent, /v4/);
  action('cloudCancelConfirm').click();
  assert.equal(ev('UI.confirm'), null);
  assert.equal(get('clConfirm'), null);
  assert.deepEqual(errors, []);
});
