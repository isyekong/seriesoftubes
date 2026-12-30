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

test('auto cloud sync interval (5/10/15/30/60m) persists, renders in Cloud and Settings, and prevents high-speed day storms and brief tab-hide spam', async t => {
  const { ev, w, id, calls } = game(t);
  assert.equal(ev('CLOUD.intervalMin'), 10);
  ev('ACT.cloudInterval({m:30})');
  assert.equal(ev('CLOUD.intervalMin'), 30);
  assert.equal(w.localStorage.getItem('sot-cloud-interval'), '30');
  ev('ACT.cloudInterval({m:999})');
  assert.equal(ev('CLOUD.intervalMin'), 10, 'invalid interval falls back to default');
  ev('ACT.cloudInterval({m:15})');
  ev('ACT.cloudOpen({})');
  const cloudBtns = JSON.parse(ev("JSON.stringify([...document.querySelectorAll('#modalCard [data-act=cloudInterval]')].map(b=>JSON.parse(b.dataset.args).m))"));
  assert.deepEqual(cloudBtns, [5, 10, 15, 30, 60]);
  ev('ACT.settings()');
  const setBtns = JSON.parse(ev("JSON.stringify([...document.querySelectorAll('#modalCard [data-act=cloudInterval]')].map(b=>JSON.parse(b.dataset.args).m))"));
  assert.deepEqual(setBtns, [5, 10, 15, 30, 60]);
  ev('ACT.settingsClose()');

  // Initial sync completes; subsequent 50-day advance inside the 15-minute window must NOT trigger uploads.
  assert.ok((await ev('cloudUpload(UI.slot)')).ok);
  calls.length = 0;
  ev('S.day+=50;save(true)');
  assert.equal(ev('cloudSlotState(UI.slot)'), 'pending');
  assert.equal(calls.length, 0, 'game-day jump does not bypass configured minute interval');
  ev('cloudOnTabHide()');
  assert.equal(calls.length, 0, 'brief tab switch inside interval does not force an upload');

  // Once the 15-minute interval elapses, local write or tab hide triggers cleanly.
  ev(`CLOUD.lastAutoAtBySlot[${JSON.stringify(id)}]=Date.now()-16*60000;`);
  await ev('cloudOnTabHide()');
  assert.equal(calls.length, 1);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'synced');
});

test('idle pending saves, in-flight write races, unchanged zero-syncedAt metadata, and rate-limit retries all recover without manual sync', async t => {
  const { ev, w, id, calls, response } = game(t);
  w.__TUBES_CLOUD_TIMER__ = true;
  t.after(() => ev('cloudClearAutoTimer()'));

  assert.ok((await ev('cloudUpload(UI.slot)')).ok);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'synced');

  // 1. Unchanged hash with missing syncedAt must still clear pending instead of staying stuck.
  ev(`const m=cloudSlotMeta(${JSON.stringify(id)});cloudSlotMetaSet(${JSON.stringify(id)},{...m,syncedAt:0});`);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'pending');
  const unc = await ev('cloudUpload(UI.slot)');
  assert.equal(unc.ok, true);
  assert.equal(unc.unchanged, true);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'synced');

  // 2. Write landing during an in-flight upload leaves pending, and the background timer flushes it automatically once due.
  calls.length = 0;
  let release;
  response.wait = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { response.requested = resolve; });
  ev('S.day+=1;save(true)');
  const first = ev('cloudUpload(UI.slot)');
  await started;
  ev('S.day+=1;save(true)');
  response.wait = null; response.requested = null;
  release();
  assert.ok((await first).ok);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'pending', 'mid-flight local write leaves newer seq pending');
  assert.ok(ev('!!CLOUD.autoTimer'), 'background auto-sync timer is armed for the pending write');

  // Fast-forward slot base past the interval and re-schedule; the background timer uploads while idle/paused.
  ev(`CLOUD.lastAutoAtBySlot[${JSON.stringify(id)}]=Date.now()-cloudIntervalMs()-1000;cloudScheduleAuto();`);
  for (let i = 0; i < 60 && ev('cloudSlotState(UI.slot)') !== 'synced'; i++) {
    await new Promise(r => setTimeout(r, 15));
  }
  assert.equal(ev('cloudSlotState(UI.slot)'), 'synced', 'background timer cleared pending while idle');
  assert.equal(calls.length, 2);

  // 3. Transient 429 rate_limited arms backoff retry, whereas permanent quota_exceeded does not loop.
  const origFetch = w.fetch;
  w.fetch = async (url, opts = {}) => opts.method === 'PUT'
    ? Response.json({ error: 'rate_limited', retryAfter: 5 }, { status: 429 })
    : origFetch(url, opts);
  ev('S.day+=1;save(true)');
  const rl = await ev('cloudUpload(UI.slot)');
  assert.equal(rl.ok, false);
  assert.equal(rl.error, 'rate_limited');
  assert.ok(ev(`CLOUD.retryAt[${JSON.stringify(id)}]>Date.now()`), 'rate limit schedules backoff retry');
  assert.ok(ev('!!CLOUD.autoTimer'));

  w.fetch = async (url, opts = {}) => opts.method === 'PUT'
    ? Response.json({ error: 'quota_exceeded' }, { status: 413 })
    : origFetch(url, opts);
  const qf = await ev('cloudUpload(UI.slot)');
  assert.equal(qf.ok, false);
  assert.equal(qf.error, 'quota_exceeded');
  assert.equal(ev('CLOUD.autoTimer'), null, 'permanent quota error must not retry in a loop');
  w.fetch = origFetch;
});

test('cloud uploads pack, gzip and hash off the main thread when the route worker is available', async t => {
  const { ev, w, calls } = game(t);
  const worker = load({ gzip: true });
  t.after(() => { worker.dom.window.close(); assert.deepEqual(worker.errors, []); });
  w.structuredClone = globalThis.structuredClone;
  worker.dom.window.structuredClone = globalThis.structuredClone;
  ev("window.__q=[];window.__pk=0;const pk=packBiz;packBiz=b=>{__pk++;return pk(b);};rwOn=()=>!RW.dead;rwStart=()=>RW.w||(RW.w={postMessage:m=>__q.push(structuredClone(m)),terminate(){__q.length=0;}});");
  worker.ev("window.__out=[];window.postMessage=(m)=>{__out.push(structuredClone(m));};");
  ev('S.day+=3;S.cash=987654;');
  const up = ev('cloudUpload(UI.slot,{manual:true})');
  for (let i = 0; i < 100; i++) {
    while (ev('__q.length')) { worker.dom.window.__m = ev('__q.shift()'); worker.ev('rwServe(__m)'); }
    while (worker.ev('__out.length')) { w.__a = worker.ev('__out.shift()'); ev('rwMsg(__a)'); }
    if (calls.length) break;
    await new Promise(r => setTimeout(r, 10));
  }
  const res = await up;
  assert.equal(res.ok, true);
  assert.equal(ev('__pk'), 0, 'active save serialized in worker instead of blocking the main thread');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].meta.cash, 987654);
});

test('a keepalive upload committed by the server before page reload reconciles to synced instead of false conflict', async t => {
  const { ev, w, id, slots } = game(t);
  assert.ok((await ev('cloudUpload(UI.slot)')).ok);
  assert.equal(ev('cloudSlotState(UI.slot)'), 'synced');

  // Simulate pagehide keepalive upload: server commits rev 2, but the tab unloads before the response arrives.
  const origFetch = w.fetch;
  w.fetch = async (url, opts = {}) => {
    if (opts.method === 'PUT') {
      const meta = JSON.parse(Buffer.from(opts.headers['X-Sot-Meta'], 'base64url'));
      slots.set(id, { slotId: id, rev: 2, day: meta.day, name: meta.name, sha256: meta.sha256, updatedAt: Date.now() });
      throw new TypeError('page unloading');
    }
    return origFetch(url, opts);
  };
  ev('S.day+=2;save(true)');
  const lost = await ev('cloudOnPageHide()');
  assert.equal(lost.ok, false);
  w.fetch = origFetch;

  // Next boot refreshes /api/saves: matching pendingSha reconciles cleanly to synced (no false conflict).
  await ev('cloudFetchSlots()');
  assert.equal(ev('cloudSlotState(UI.slot)'), 'synced');
  assert.equal(ev(`cloudSlotMeta(${JSON.stringify(id)}).rev`), 2);
  assert.equal(ev(`cloudSlotMeta(${JSON.stringify(id)}).pendingSha`), undefined);
});


