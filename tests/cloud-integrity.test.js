const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

// No login or network required. Simulate ordinary saves and responses delayed across account switches.
function game(t, owner = 'A') {
  const { ev, dom, errors } = load({ gzip: true });
  const w = dom.window;
  t.after(() => { dom.window.close(); assert.deepEqual(errors, []); });
  const signIn = id => ev(id ? `cloudSetUser({id:'${id}', username:'${id}', displayName:'${id}'})` : 'cloudSetUser(null)');
  signIn(owner);
  const id = ev("UI.nm='North';ACT.start({});S.name='North';save(true);UI.slot");
  const calls = [];
  const response = { limit: false };
  const slots = new Map();
  w.fetch = async (url, opts = {}) => {
    const slotId = url.split('/').pop(), method = opts.method || 'GET';
    if (url === '/api/saves') return Response.json({ slots: [...slots.values()] });
    if (url === '/api/auth/logout') return Response.json({ ok: true });
    const meta = method === 'PUT' ? JSON.parse(Buffer.from(opts.headers['X-Sot-Meta'], 'base64url')) : {};
    calls.push({ method, slotId, meta });
    if (response.requested) response.requested();
    if (response.wait) await response.wait;
    const previous = slots.get(slotId);
    if (method === 'DELETE') {
      slots.delete(slotId);
      return Response.json({ ok: true });
    }
    if (method === 'GET') {
      return new Response(response.save, {
        headers: { 'X-Sot-Rev': String(previous.rev), 'X-Sot-Sha256': previous.sha256 },
      });
    }
    if (response.limit) return Response.json({ error: 'slot_limit_reached' }, { status: 400 });
    if (!previous && meta.expectedRev > 0) return Response.json({ error: 'slot_deleted' }, { status: 409 });
    if (previous && previous.rev !== meta.expectedRev) return Response.json({ cloud: previous, error: 'conflict' }, { status: 409 });
    const slot = { slotId, rev: (previous?.rev || 0) + 1, day: meta.day, name: meta.name, sha256: meta.sha256 };
    slots.set(slotId, slot);
    return Response.json({ slot });
  };
  return { ev, w, id, signIn, calls, response, slots };
}

test('a save from another account, or from a guest, needs explicit import before it can sync', async t => {
  const { ev, id, signIn, calls, slots } = game(t);
  await ev('cloudUpload(UI.slot)');
  await ev('ACT.cloudLogout()');
  signIn('B');
  calls.length = 0;
  slots.clear();
  assert.equal(ev('cloudSlotOwner(UI.slot)'), 'other');
  await ev('CLOUD.lastAutoAt=0;cloudOnLocalWrite(UI.slot,100);cloudOnPageHide()');
  assert.equal((await ev('cloudSyncAll(true)')).skipped, 1);
  await ev('ACT.cloudSyncSlot({id:UI.slot})');
  assert.equal(calls.length, 0);
  await ev('ACT.cloudSyncSlot({id:UI.slot})');
  assert.equal(calls.length, 1);
  assert.notEqual(calls[0].slotId, id, 'manual import copies the game without replacing its original owner');
  signIn('A');
  assert.equal(ev('cloudSlotOwner(UI.slot)'), 'mine');
  signIn(null);
  ev('ACT.start({});S.name="Guest";save(true)');
  signIn('C');
  calls.length = 0;
  slots.clear();
  assert.equal(ev('cloudSlotState(UI.slot)'), 'unlinked');
  await ev('cloudOnPageHide()');
  await ev('cloudSyncAll(true)');
  assert.equal(calls.length, 0);
  await ev('ACT.cloudSyncSlot({id:UI.slot});ACT.cloudSyncSlot({id:UI.slot})');
  assert.equal(ev('cloudSlotOwner(UI.slot)'), 'mine');
  assert.equal(calls[0].meta.name, 'Guest');
});

test('an old request and its queued follow-up cannot update a newly signed-in account', async t => {
  const { ev, signIn, calls, response } = game(t);
  let release;
  response.wait = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { response.requested = resolve; });
  const pending = ev('cloudUpload(UI.slot)');
  const queued = ev('cloudOnPageHide()');
  await Promise.race([started, pending]);
  assert.equal(calls.length, 1);
  signIn('B');
  release();
  assert.equal((await pending).ok, false);
  assert.equal((await queued).ok, false);
  assert.equal(calls.length, 1);
  assert.equal(ev('CLOUD.slots.length'), 0);
  assert.equal(ev('cloudMetaLoad()[UI.slot].userId'), 'A');
  assert.equal(ev('CLOUD.syncing'), false);
});

test('keep both retries a rejected copy without replacing the original cloud save or creating extra slots', async t => {
  const { ev, id, slots, calls, response } = game(t);
  await ev('cloudUpload(UI.slot)');
  slots.set(id, { slotId: id, rev: 2, name: 'Remote', day: 55, sha256: 'other' });
  response.save = ev("JSON.stringify({...packSave(S),day:55,name:'Remote'})");
  ev("S.name='Local';S.day=40;save(true)");
  assert.equal((await ev('cloudUpload(UI.slot,{manual:true})')).conflict, true);
  response.limit = true;
  calls.length = 0;
  await ev("ACT.cloudResolve({choice:'both'})");
  assert.equal(ev('CLOUD.conflict.slotId'), id);
  assert.ok(ev('CLOUD.lastErr'));
  assert.equal(ev('S.name'), 'Local');
  assert.equal(slots.get(id).rev, 2);
  const copy = calls[0].slotId;
  assert.notEqual(id, copy);
  response.limit = false;
  await ev("ACT.cloudResolve({choice:'both'})");
  assert.equal(slots.size, 2);
  assert.equal(ev('slotIdx().length'), 2);
  assert.equal(slots.get(copy).name, 'Local');
  assert.equal(slots.get(id).rev, 2);
  assert.equal(ev('S.name'), 'Remote');
  assert.equal(ev('CLOUD.conflict'), null);
  assert.deepEqual(calls.filter(c => c.method === 'PUT').map(c => c.slotId), [copy, copy]);
});

test('deleting a remote save pauses uploads across logins and bulk sync until the player restores it', async t => {
  const { ev, signIn, calls, id, slots } = game(t);
  assert.equal(ev('cloudSlotOwner(UI.slot)'), 'mine');
  assert.equal((await ev('cloudSyncAll(true)')).synced, 1);
  ev('ACT.cloudDetailOpen({id:UI.slot});ACT.cloudDelAsk({id:UI.slot})');
  assert.equal(ev('CLOUD.view'), 'delete');
  assert.equal(calls.length, 1, 'opening the confirmation screen must not delete a save');
  await ev('ACT.cloudDelGo({id:UI.slot})');
  assert.equal(slots.size, 0);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'paused');
  signIn(null);
  signIn('A');
  await ev('CLOUD.lastAutoAt=0;cloudOnLocalWrite(UI.slot,100);cloudOnPageHide()');
  await ev('cloudSyncAll(true)');
  assert.deepEqual(calls.map(c => c.method), ['PUT', 'DELETE']);
  await ev('ACT.cloudSyncSlot({id:UI.slot})');
  assert.equal(slots.get(id).rev, 1);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'synced');
});

test('another device deleting a save pauses stale uploads and bulk sync until a deliberate re-upload', async t => {
  const { ev, id, calls, slots } = game(t);
  await ev('cloudUpload(UI.slot)');
  slots.delete(id);
  calls.length = 0;
  ev('S.day++;save(true)');
  const pending = ev('cloudOnPageHide()');
  const queued = ev('ACT.cloudSyncSlot({id:UI.slot})');
  assert.equal((await pending).error, 'slot_deleted');
  assert.equal((await queued).error, 'slot_deleted');
  assert.equal(ev('cloudSlotState(UI.slot)'), 'paused');
  await ev('cloudOnPageHide()');
  await ev('cloudSyncAll(true)');
  assert.equal(calls.length, 1);
  assert.equal(slots.size, 0);
  await ev('ACT.cloudSyncSlot({id:UI.slot})');
  assert.equal(calls.at(-1).meta.expectedRev, 0);
  assert.ok(slots.has(id));
  slots.delete(id);
  calls.length = 0;
  assert.equal((await ev('cloudSyncAll(true)')).skipped, 1);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'paused');
  assert.equal(calls.length, 0, 'the complete slot list already confirmed remote deletion');
});

test('bulk sync reports a rejected save and a successful save separately', async t => {
  const { ev, w, calls, response } = game(t);
  ev("CLOUD.auto=false;ACT.start({});S.name='South';save(true)");
  response.limit = true;
  const fetch = w.fetch;
  w.fetch = (url, opts) => {
    if (calls.length) response.limit = false;
    return fetch(url, opts);
  };
  const summary = await ev('cloudSyncAll(true)');
  assert.equal(summary.ok, false);
  assert.equal(summary.failed, 1);
  assert.equal(summary.synced, 1);
  assert.equal(ev('CLOUD.lastErr'), ev("tr('cloud.err_slot_limit')"));
});

test('a cold offline start retries the account once when the browser comes online', async t => {
  const { ev, w } = game(t, null);
  w.__TUBES_CLOUD_TEST__ = true;
  w.fetch = async () => { throw new Error('offline'); };
  await ev('cloudBoot(true)');
  assert.equal(ev('CLOUD.offline'), true);
  assert.equal(ev('CLOUD.ready'), true);
  const calls = [];
  w.fetch = async url => {
    calls.push(url);
    return Response.json(url === '/api/auth/me'
      ? { user: { id: 'account', username: 'player', displayName: 'Player' } }
      : { slots: [{ slotId: 'remote', rev: 2, name: 'Remote', day: 2 }] });
  };
  w.dispatchEvent(new w.Event('online'));
  await ev('cloudBoot(true)');
  assert.deepEqual(calls, ['/api/auth/me', '/api/saves']);
  assert.equal(ev('CLOUD.user.id'), 'account');
  assert.equal(ev('CLOUD.offline'), false);
  assert.equal(ev('CLOUD.loading'), false);
  assert.equal(ev('CLOUD.slots[0].slotId'), 'remote');
});

test('reconnecting uploads a new linked save but bulk sync respects another window playing it', async t => {
  const { ev, w, calls, id, slots } = game(t);
  w.__TUBES_CLOUD_TEST__ = true;
  const fetch = w.fetch;
  w.fetch = (url, opts) => url === '/api/auth/me'
    ? Response.json({ user: { id: 'A', username: 'A', displayName: 'A' } })
    : fetch(url, opts);
  w.dispatchEvent(new w.Event('offline'));
  await ev('cloudOnPageHide()');
  assert.equal(calls.length, 0);
  w.dispatchEvent(new w.Event('online'));
  await ev('CLOUD.boot');
  await ev('CLOUD.inFlight.get(UI.slot)');
  assert.equal(slots.get(id).rev, 1);
  ev("localStorage.setItem(SLOT_HB+UI.slot,JSON.stringify({w:'other',t:Date.now()}))");
  assert.equal((await ev('cloudSyncAll(true)')).skipped, 1);
  assert.equal(calls.length, 1);
});

test('a cloud-only download finishing after starting another game stays on disk without changing games', async t => {
  const { ev, slots, response } = game(t);
  response.save = ev("JSON.stringify({...packSave(S),name:'Downloaded'})");
  slots.set('remote', { slotId: 'remote', name: 'Downloaded', rev: 1, day: 4, sha256: 'data' });
  ev("CLOUD.auto=false;ACT.toTitle()");
  await ev('cloudFetchSlots()');
  let release;
  response.wait = new Promise(resolve => { release = resolve; });
  const pending = ev("ACT.cloudPullOpen({id:'remote'})");
  const playing = ev("UI.nm='Another';ACT.start({});UI.slot");
  release();
  assert.ok((await pending).ok);
  assert.equal(ev('UI.slot'), playing);
  assert.equal(ev('S.name'), 'Another');
  assert.equal(ev("cloudSlotState('remote')"), 'synced');
});

test('overwriting this device requires confirmation of the displayed version and keeps a local restore point', async t => {
  const { ev, slots, id, calls, response } = game(t);
  await ev('cloudUpload(UI.slot)');
  slots.set(id, { slotId: id, rev: 2, name: 'Remote', day: 40, sha256: 'remote' });
  ev("S.name='Branch'; S.day=20; save(true)");
  await ev('cloudUpload(UI.slot,{manual:true})');
  ev('ACT.cloudConflictOpen()');
  calls.length = 0;
  await ev("ACT.cloudResolve({choice:'cloud'})");
  assert.ok(ev("!!$('clConfirm')"));
  assert.equal(calls.length, 0);
  slots.set(id, { slotId: id, rev: 3, name: 'Latest', day: 70, sha256: 'updated' });
  response.save = ev("JSON.stringify({...packSave(S),day:70,name:'Latest'})");
  await ev("ACT.cloudResolve({choice:'cloud'})");
  assert.equal(ev('S.name'), 'Branch');
  assert.equal(ev('CLOUD.conflict.cloud.rev'), 3);
  assert.equal(ev('slotIdx().length'), 1);
  await ev("ACT.cloudResolve({choice:'cloud'})");
  await ev("ACT.cloudResolve({choice:'cloud'})");
  assert.equal(ev('S.name'), 'Latest');
  const copy = ev('slotIdx().find(e=>e.id!==UI.slot).id');
  assert.equal(ev("cloudSlotOwner('" + copy + "')"), 'paused');
  const restore = await ev("cloudReadLocalJson('" + copy + "')");
  assert.equal(JSON.parse(restore.txt).name, 'Branch');
  assert.equal(calls.filter(c => c.method === 'PUT').length, 0);
});

test('a failed restore index or ownership write preserves the previous save and revision', async t => {
  const { ev, slots, response, id } = game(t);
  await ev('cloudUpload(UI.slot)');
  slots.set(id, { slotId: id, rev: 2, name: 'Remote', day: 55, sha256: 'other' });
  response.save = ev("JSON.stringify({...packSave(S),day:55,name:'Remote'})");
  const state=()=>ev("JSON.stringify([S.name,slotRaw(UI.slot),slotIdx(),cloudSeq(UI.slot),cloudSlotMeta(UI.slot)])");
  const before=state();
  for(const key of ['SLOT_IX','CLOUD_META_K']){
    const out=await ev(`(async()=>{
      const orig=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k===${key})throw new DOMException('full','QuotaExceededError');
        orig.call(this,k,v);
      };
      try{return await cloudDownload(UI.slot);}finally{Storage.prototype.setItem=orig;}
    })()`);
    assert.equal(out.ok,false,key);
    assert.ok(state()===before,key+' failure must leave the last working copy usable');
  }
  assert.ok((await ev('cloudDownload(UI.slot)')).ok);
  assert.equal(ev('S.name'),'Remote');
});

test('a late snapshot copy or logout cannot reopen the account sheet over multiplayer', async t => {
  const { ev, w, id }=game(t);
  const remote=ev("({...packSave(S),name:'Historic'})");
  const fetch=w.fetch;
  let release;
  w.fetch=(url,...args)=>url==='/api/saves/'+id+'?rev=3'||url==='/api/auth/logout'
    ?new Promise(resolve=>{release=resolve;}):fetch(url,...args);
  ev("CLOUD.snapsFor=UI.slot;CLOUD.snaps=[{rev:3,day:1}];cloudSnapsModal()");
  const copy=ev('ACT.cloudSnapRestore({id:UI.slot,asNew:true,rev:3})');
  ev("ACT.cloudClose();ACT.fuOpen({v:'saves'})");
  release(Response.json(remote,{headers:{'x-sot-rev':'3'}}));
  await copy;
  assert.equal(ev('slotIdx().length'),2);
  assert.ok(ev("fuShown()&&UI.fu.v==='saves'"));
  ev("ACT.fuClose();cloudModal()");
  const logout=ev('ACT.cloudLogout()');
  ev("ACT.cloudClose();ACT.fuOpen({v:'saves'})");
  release(Response.json({ok:true}));
  await logout;
  assert.equal(ev('CLOUD.user'),null);
  assert.ok(ev("fuShown()&&UI.fu.v==='saves'"));
});
