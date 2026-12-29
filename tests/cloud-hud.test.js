const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

function hud(t, signedIn = true) {
  const { ev, dom, errors } = load({ gzip: true, lang: 'zh' });
  const w = dom.window, button = w.document.getElementById('hCloud');
  t.after(() => assert.deepEqual(errors, []));
  const login = () => ev("cloudSetUser({id:'user',username:'player',displayName:'Demo'})");
  assert.equal(button.hidden, true);
  if (signedIn) login();
  const id = ev("CLOUD.ready=true;UI.nm='Network';ACT.start({});save(true);UI.slot");
  assert.equal(button.hidden, false);
  const check = (state, key = 'cloud.st_' + state) => {
    assert.equal(button.dataset.state, state);
    assert.equal(button.textContent.trim(), ev(`tr('${key}')`));
    assert.equal(button.title, ev('cloudCurrentSave().detail'));
    assert.equal(button.getAttribute('aria-label'), button.title);
    assert.ok(button.title.includes(button.textContent.trim()));
    assert.ok(button.querySelector('#hCloudMark').getAttribute('d'));
  };
  return { ev, w, login, button, id, check };
}

test('the current save button takes guests to sign-in and players to the active network', t => {
  const { ev, w, button, login, id, check } = hud(t, false);
  check('guest');
  button.click();
  assert.equal(ev('CLOUD.view'), 'main');
  assert.ok(w.document.getElementById('clUser'));
  ev('ACT.cloudClose()');
  login();
  check('unlinked');
  w.fetch = async () => Response.json({ slots: [] });
  button.click();
  assert.equal(ev('CLOUD.view'), 'detail');
  assert.equal(ev('CLOUD.detailId'), id);
  ev('ACT.cloudClose();cloudSetUser(null);CLOUD.configured=false;cloudRefreshUi()');
  check('local_only');
  ev('ACT.toTitle()');
  assert.equal(button.hidden, true);
});

test('the HUD follows local saves, sync, cloud revisions, conflict and paused or offline state without a clock tick', async t => {
  const { ev, w, id, check } = hud(t);
  check('local_only');
  w.fetch = async () => Response.json({ slot: { slotId: id, rev: 1, sha256: 'a' } });
  const pending = ev('cloudUpload(UI.slot)');
  check('syncing');
  assert.equal((await pending).ok, true);
  check('synced');
  ev('CLOUD.slots[0].rev++;cloudRefreshUi()');
  check('cloud_newer');
  ev('S.day++;save(true)');
  check('conflict');
  ev('CLOUD.slots[0].rev--;cloudRefreshUi()');
  check('pending');
  ev('cloudPauseSlot(UI.slot);cloudRefreshUi()');
  check('paused');
  ev('ACT.menu()');
  const menu = w.document.getElementById('menuCloudState');
  assert.equal(menu.dataset.state, 'paused');
  w.dispatchEvent(new w.Event('offline'));
  check('offline', 'fedui.offline');
  assert.equal(menu.dataset.state, 'offline');
  assert.equal(menu.title, ev('cloudCurrentSave().detail'));
  ev('CLOUD.offline=false;CLOUD.loading=true;cloudRefreshUi()');
  check('loading', 'fedui.loading');
});

test('upload errors survive other syncs, are isolated to their own slot and clear on retry', async t => {
  const { ev, w, id, check, button } = hud(t);
  w.fetch = async () => Response.json({ error: 'quota_exceeded' }, { status: 400 });
  assert.equal((await ev('cloudUpload(UI.slot)')).ok, false);
  check('error');
  assert.ok(button.title.includes(ev("tr('cloud.err_quota_exceeded')")));
  ev('cloudSetAuto(false)');
  assert.ok(button.title.includes(ev("tr('cloud.auto_sync_label')")));
  ev("CLOUD.lastErr='';CLOUD.syncSlot='elsewhere';cloudRefreshUi()");
  check('error');
  w.fetch = async () => Response.json({ slot: { slotId: id, rev: 1, sha256: 'a' } });
  assert.ok((await ev('cloudUpload(UI.slot)')).ok);
  check('synced');
  ev("CLOUD.lastErr='unrelated';CLOUD.uploadErrors.set('elsewhere','quota_exceeded');cloudRefreshUi()");
  check('synced');
  ev("cloudSetUser({id:'other',username:'other',displayName:'Other'})");
  check('unlinked');
});

test('routine HUD repaints do not re-read the slot index or cloud metadata', t => {
  const { ev, w } = hud(t);
  const reads = [], get = w.Storage.prototype.getItem;
  w.Storage.prototype.getItem = function (key) {
    if (key === 'sot-cloud-meta' || key === 'sot-slots') reads.push(key);
    return get.call(this, key);
  };
  ev('renderHUD(); renderHUD(); renderHUD()');
  assert.deepEqual(reads, []);
});
