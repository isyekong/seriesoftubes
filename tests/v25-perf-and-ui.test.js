// Regression tests for v2.5.1 click-lag elimination, worker save/route offload, T1 N-1 drill speed & resilience, and collapsible partner UI.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
const backbone = require('./t1-backbone');
const { advanceUntil, fedPage, joinGame, settle, URL1, NOW, rec, key, asn, box } = require('./helpers/fed');

test('non-routing clicks mid-day neither copy intraday observations nor trigger false compute()', () => {
  const { ev, errors } = load({ seed: 42 });
  ev(`ACT.start({});S.cash=1e9;ACT.launchBB({city:'fra'});ACT.buyTransit({city:'fra',net:'lvl',tier:1});
    ACT.buildPop({city:'ams'});ACT.launchBB({city:'ams'});opsStart();compute();after();`);
  ev(`S.hub.observed=null;UI.rk=routeKey();UI.rkR=R;acc=DAY_MS*0.5;
    window.__cn=0;const _c=compute;compute=function(){__cn++;return _c.apply(this,arguments);};`);
  // Non-routing actions after 12 game hours have elapsed: 0 compute(), 0 hubObserve()
  ev(`S.cash-=500;S.log.push({d:S.day,t:'note'});after()`);
  assert.equal(ev('__cn'), 0, 'non-routing click mid-day skips compute()');
  assert.equal(ev('S.hub.observed'), null, 'non-routing click mid-day keeps S.hub.observed null');
  // Real topology change mid-day: snapshots observed hours 0..11 once and routes once
  ev(`S.transit[0].pref='low';after()`);
  assert.equal(ev('__cn'), 1, 'real routing change runs compute() once');
  assert.equal(ev('S.hub.observed?.h'), 12, 'intraday hours frozen right before real reroute');
  // Subsequent non-routing click on the same day with S.hub.observed populated still skips compute()
  ev(`S.cash-=250;after()`);
  assert.equal(ev('__cn'), 1, 'non-routing click after intraday observation still skips compute()');
  assert.deepEqual(errors, []);
});

test('opsTideFinish packs directional series into a shared contiguous ArrayBuffer for worker transfer', () => {
  const { ev, errors } = load({ seed: 99 });
  ev(`ACT.start({});S.cash=1e9;ACT.launchBB({city:'fra'});ACT.buyTransit({city:'fra',net:'lvl',tier:1});
    ACT.buyTransit({city:'fra',net:'cog',tier:1});ACT.buildPop({city:'ams'});ACT.launchBB({city:'ams'});
    S.links.push({id:'l1',a:'fra',b:'ams',kind:'wave',tier:1,km:kmBetween('fra','ams'),sub:false,cable:null,mo:1000,trench:'t1',cut:0,day:0,ready:0});
    opsStart();compute();`);
  const tideBuffers = ev(`(()=>{
    const set=new Set();
    for(const rows of Object.values(R.tide.series))for(const a of Object.values(rows)){
      if(a.buffer)set.add(a.buffer);
      else if(Array.isArray(a))for(const v of a)if(v?.buffer)set.add(v.buffer);
    }
    return set.size;
  })()`);
  assert.ok(tideBuffers <= 4, `expected <= 4 shared ArrayBuffers across all tide series, got ${tideBuffers}`);
  assert.deepEqual(errors, []);
});

test('interactive rwActRoute coalesces rapid topology clicks in the route worker without blocking the page', async () => {
  const page = load({ seed: 77 }), worker = load({ seed: 77 });
  page.dom.window.structuredClone = worker.dom.window.structuredClone = globalThis.structuredClone;
  const { ev } = page;
  ev(`ACT.start({});S.cash=1e9;ACT.launchBB({city:'fra'});ACT.buyTransit({city:'fra',net:'lvl',tier:1});
    ACT.buyTransit({city:'fra',net:'cog',tier:1});closeModal();compute();UI.rk=routeKey();UI.rkR=R;`);
  ev(`window.__q=[];window.__mainCompute=0;const _c=compute;compute=function(){__mainCompute++;return _c.apply(this,arguments);};
    window.__TUBES_TEST__=false;RW.lastMs=120;
    rwOn=()=>!RW.dead;rwStart=()=>RW.w||(RW.w={postMessage:m=>__q.push(structuredClone(m)),terminate(){__q.length=0;}});`);
  worker.ev('window.__out=[];window.postMessage=m=>{__out.push(structuredClone(m));};');

  // Three rapid topology edits before the worker finishes the first one:
  ev(`S.transit[0].pref='low';after();S.transit[1].pref='high';after();S.transit[0].pref='high';after();`);
  assert.equal(ev('__mainCompute'), 0, 'no synchronous compute() on the main thread');
  assert.equal(ev('__q.filter(m=>m.seq!==undefined).length'), 1, 'only one worker route in flight while rapid clicks coalesce');

  // Pump worker messages (at most 2 worker routings total for 3 rapid clicks)
  let routedInWorker = 0;
  for (let step = 0; step < 10 && (ev('__q.length') || worker.ev('__out.length')); step++) {
    while (ev('__q.length')) {
      const m = ev('__q.shift()');
      if (m.seq !== undefined) routedInWorker++;
      worker.dom.window.__m = m;
      worker.ev('rwServe(__m)');
    }
    while (worker.ev('__out.length')) {
      page.dom.window.__a = worker.ev('__out.shift()');
      ev('rwMsg(__a)');
    }
    await new Promise((r) => setImmediate(r));
  }
  ev('save(true);window.__TUBES_TEST__=true;');
  assert.equal(routedInWorker, 2, 'second & third clicks coalesced into a single follow-up worker route');
  assert.equal(ev('UI.rk===routeKey()&&UI.rkR===R'), true, 'route cache synced to final worker R');
  page.dom.window.close(); worker.dom.window.close();
  assert.deepEqual([...page.errors, ...worker.errors], []);
});

test('T1 N-1 signature ignores L2 customer deal churn, pins worker snapshot once, skips 0-load domains, and keeps drill result if topology moves mid-drill', async () => {
  const page = load(), worker = load(), { ev } = page;
  page.dom.window.structuredClone = worker.dom.window.structuredClone = globalThis.structuredClone;
  backbone(ev, false);
  // Add an unused spur link with 0 traffic load to verify 0-load domain fast-skip
  ev(`S.pops.zrh={day:0,bb:null,boost:0,down:0,routers:2,rgen:7,gen:true};
    S.links.push({id:'lzrh',a:'fra',b:'zrh',kind:'wave',tier:2,km:kmBetween('fra','zrh'),sub:false,cable:null,mo:0,trench:'tzrh',cut:0,day:0,ready:0});
    compute();`);
  assert.equal(ev('R.load.lzrh||0'), 0, 'spur link carries 0 Gbps');

  const sig0 = ev('t1Signature()');
  // Customer L2 deal churn does NOT invalidate t1Signature()
  ev(`S.biz.push({id:'l2new',name:'Bank L2',type:'l2vpn',city:'fra',city2:'ams',bw:10,rate:5000,reqs:[],mood:100,since:S.day,route:'normal'});compute();`);
  assert.equal(ev('t1Signature()'), sig0, 'new customer L2 contract does not invalidate T1 resilience signature');

  // Pin worker snapshot across domains: only first preview message carries S
  ev(`window.__q=[];rwOn=()=>true;rwStart=()=>({postMessage:m=>__q.push(structuredClone(m))});`);
  worker.ev(`window.__wc=0;const _wc=compute;compute=function(){__wc++;return _wc.apply(this,arguments);};
    window.postMessage=m=>{window.__out=structuredClone(m);};`);

  const totalDomains = ev('t1Domains().length');
  const pending = ev('t1Drill()');
  let sentFullS = 0;
  for (let i = 0; i < totalDomains; i++) {
    if (ev('!!__q[0].S')) sentFullS++;
    // Simulate clock/topology moving right before the final domain completes
    if (i === totalDomains - 1) ev('S.pops.fra.routers++;compute();');
    worker.dom.window.__m = ev('__q.shift()');
    worker.ev('rwServe(__m)');
    page.dom.window.__ans = worker.ev('__out');
    ev('rwMsg(__ans)');
    await new Promise((r) => setImmediate(r));
  }
  const res = await pending;
  assert.equal(sentFullS, 1, 'snapshot S cloned only once on the first preview message');
  assert.ok(worker.ev('__wc') < totalDomains, '0-load spur domain skipped full compute() in worker');
  assert.ok(res && res.rate >= 0.85, 'completed drill returns valid result instead of null even when topology moved mid-drill');
  assert.equal(ev('__q.length'), 1, 'follow-up background t1AutoDrill automatically queued for the updated topology');
  // Drain the follow-up auto-drill cleanly
  while (ev('__q.length')) {
    worker.dom.window.__m = ev('__q.shift()');
    worker.ev('rwServe(__m)');
    page.dom.window.__ans = worker.ev('__out');
    ev('rwMsg(__ans)');
    await new Promise((r) => setImmediate(r));
  }
  assert.ok(ev('t1Resilience()>=0.85'), 'auto-drill refreshed resilience to current topology');
  page.dom.window.close(); worker.dom.window.close();
  assert.deepEqual([...page.errors, ...worker.errors], []);
});

test('City partner networks section collapses on 4+ POPs by default, sits below filter/procurement bar, and unfolds cleanly', async (t) => {
  const p = fedPage({ lang: 'zh' }), node = p.net.node(URL1);
  t.after(() => p.dom.window.close());
  const rate = (monthly) => ({ setup: 5000, ports: [{ mbps: 10000, monthly }], term: 90 });
  const ann = (name, monthly) => rec(name, 'announce', NOW - 60, {
    name, asn: asn(key(name).pub), box: box(name), home: 'DE', day: 400, founded: 20000,
    pops: ['fra', 'ams', 'lon', 'par'], ix: ['fra'], cust: 20, mix: { content: 600, eyeball: 300, enterprise: 100 },
    traffic: { in: 40000, out: 90000 }, policy: 'open', rates: { pni: rate(monthly) },
    auto: { peering: 'auto', transit: 'auto', pni: 'review', swap: 'review', consortium: 'review', port: 'auto' }
  });
  node.feed = [ann('MoNet', 900), ann('LastMile', 1100)].map((r) => ({ rec: r, rcpt: [] }));
  assert.equal(await joinGame(p), null);
  p.ev(`S.fed.joined-=100;S.cash=1e9;
    for(const c of ['ams','lon','par'])ACT.buildPop({city:c});
    window.lastKey='${key('LastMile').pub}';`);
  assert.ok(await advanceUntil(p, () => p.ev('S.fedn?.nets.length===2 && S.fedp?.mine.length>0'), { step: 1000, max: 60000 }));
  await p.ev('fedPlayRefresh()');
  await settle(5);
  assert.equal(await p.ev("fedRequest(lastKey,'peering',{at:'ams',via:'pni'})"), null);
  p.ev(`closeModal();UI.tab='peer';selectCity('ams');`);

  // On 4+ POPs outside player map lens: collapsed by default, filter & procurement bar sits BEFORE .partner-cities
  assert.equal(p.ev("document.querySelector('section.partner-cities').classList.contains('on')"), false, 'collapsed by default on 4+ POPs');
  assert.equal(p.ev("document.querySelectorAll('.partner-cities .partner-site').length"), 0, 'collapsed section hides rows');
  const orderOk = p.ev(`(()=>{
    const kids=[...$('panel').querySelectorAll('[data-act=procOpen], #netQ, section.partner-cities')];
    return kids.length===3 && kids[2].matches('section.partner-cities');
  })()`);
  assert.equal(orderOk, true, 'procurement launcher and network filter render above partner-cities section');

  // Unfold by clicking the accordion header
  p.ev(`document.querySelector('section.partner-cities .psb').click()`);
  assert.equal(p.ev("document.querySelector('section.partner-cities').classList.contains('on')"), true, 'unfolds on click');
  assert.equal(p.ev("document.querySelectorAll('.partner-cities .partner-site').length"), 2, 'renders compact partner rows');
  assert.match(p.ev("document.querySelector('.partner-cities').textContent"), /履行中.*我的合约/s, 'shows active tag and My contracts button instead of Deal');
  assert.deepEqual(p.errors, []);
});
