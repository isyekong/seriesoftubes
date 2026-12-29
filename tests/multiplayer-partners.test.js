// Real game sheets and a simulated federation. No external server or test account is needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { advanceUntil, fedPage, joinGame, settle, until, URL1, NOW, rec, key, asn, box, sealRec, openRec, rid } = require('./helpers/fed');
const rate = (monthly) => ({ setup: 5000, ports: [{ mbps: 10000, monthly }, { mbps: 100000, monthly: monthly * 5 }], term: 90 });
function announce(name, monthly) {
  return rec(name, 'announce', NOW - 60, {
    name, asn: asn(key(name).pub), box: box(name), home: 'DE', day: 400, founded: 20000,
    pops: ['fra', 'ams', 'lon'], ix: ['fra'], cust: 30, mix: { content: 600, eyeball: 300, enterprise: 100 },
    traffic: { in: 40000, out: 90000 }, policy: 'open', rates: { pni: rate(monthly) },
    auto: { peering: 'auto', transit: 'auto', pni: 'review', swap: 'review', consortium: 'review', port: 'auto' }
  });
}
async function joined(t) {
  const p = fedPage(), node = p.net.node(URL1);
  t.after(() => p.dom.window.close());
  node.feed = [announce('Orchid', 1200), announce('Pine', 800)].map((r) => ({ rec: r, rcpt: [] }));
  assert.equal(await joinGame(p), null);
  p.ev(`S.fed.joined-=100;S.cash=1e8;ACT.launchBB({city:'fra'});ACT.buildPop({city:'ams'});
    window.vendor='${key('Orchid').pub}';window.otherVendor='${key('Pine').pub}';`);
  assert.ok(await advanceUntil(p, () => p.ev('S.fedn?.nets.length===2 && S.fedp?.mine.length>0'), { step: 1000, max: 60000 }));
  await p.ev('fedPlayRefresh()');
  await settle(5);
  p.ev('compute();closeModal()');
  return p;
}
const click = (p, sel) => p.ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const text = (p) => p.ev("$('modalCard').textContent");
const json = (p, expr) => JSON.parse(p.ev(`JSON.stringify(${expr})`));
test('Player lens shows real shared cities, keeps the city on the paid PNI and compares equal ports', async (t) => {
  const p = await joined(t);
  p.ev("ACT.fuOpen({v:'home'})");
  assert.ok(p.ev("!!$('modalCard').querySelector('[data-act=worldRoster]')"));
  click(p, '#modalCard [data-act=fpPartnerMap]');
  assert.equal(p.ev('mapLens().mode'), 'players');
  assert.equal(p.ev("fpPlaces().get('ams').length"), 2);
  p.ev("draw(performance.now());ACT.fpCities()");
  assert.match(text(p), /Amsterdam/);
  p.ev("ACT.fpPartnerMap({city:'ams'})");
  assert.equal(p.ev('UI.tab'), 'peer');
  assert.equal(p.ev("document.querySelectorAll('.partner-cities .partner-site').length"), 2);
  assert.equal(p.ev("pniRows('ams').some(r=>!!r.n.fed)"), false, 'never a computer-run order');
  await p.ev(`ACT.fpNet({key:vendor,deal:'pni',at:'ams'})`);
  assert.equal(p.ev("document.querySelector('.fp-focus').dataset.deal"), 'pni');
  assert.equal(p.ev("document.querySelector('.fp-focus select').value"), 'ams');
  assert.equal(p.ev("document.querySelector('.partner-compare .row b').textContent"), 'Pine');
  click(p, '.fp-focus [data-act=fpReq]');
  assert.equal(p.ev('S.fed.deals.length'), 0);
  assert.match(text(p), /Amsterdam/);
  p.ev('FEDN.ann.get(vendor).rec.body.rates.pni.ports[0].monthly+=100');
  await p.ev('ACT.fpProposalConfirm()');
  assert.equal(p.ev('S.fed.deals.length'), 0, 'a changed rate never commits at a new price');
  click(p, '.fp-focus [data-act=fpReq]');
  await p.ev('Promise.all([ACT.fpProposalConfirm(),ACT.fpProposalConfirm()])');
  assert.equal(p.ev('S.fed.deals.length'), 1);
  assert.equal(p.ev('S.fed.deals[0].terms.monthly'), 1300);
  assert.equal(p.ev('S.fed.deals[0].terms.at'), 'ams');
  assert.equal(p.ev('S.fed.deals[0].st'), 'wait');
  assert.equal(p.ev("!!document.querySelector('.fp-focus [data-act=fpReq]')"), false, 'pending terms cannot be requested twice');
  p.ev("ACT.fuOpen({v:'contracts'})");
  click(p, '#modalCard [data-act=fpEndReview]');
  click(p, '#modalCard .btns [data-act=fpProposalBack]');
  assert.equal(p.ev('S.fed.deals[0].st'), 'wait');
  click(p, '#modalCard [data-act=fpEndReview]');
  await p.ev('ACT.fpProposalConfirm()');
  assert.equal(p.ev('S.fed.deals[0].st'), 'over');
  assert.deepEqual(p.errors, []);
});
test('A friend link carries a public location and code, a code selects no server and a match never signs a deal', async (t) => {
  const p = await joined(t);
  p.ev("ACT.fpInvite({city:'ams'})");
  const link = p.ev("$('fpInviteLink').value"), params = new URLSearchParams(new URL(link).hash.slice(1));
  assert.deepEqual([...params.keys()], ['join', 'friend', 'city']);
  assert.equal(params.get('join'), URL1);
  assert.equal(params.get('friend'), p.ev('fedMe()'));
  assert.equal(params.get('city'), 'ams');
  assert.match(p.ev("$('fpCodeMine').value"), /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
  const guest = fedPage({ url: link });
  t.after(() => guest.dom.window.close());
  assert.equal(guest.ev('fuInv()'), URL1);
  assert.equal(guest.ev('fpIncoming.key'), p.ev('fedMe()'));
  assert.equal(guest.ev('fpIncoming.city'), 'ams');
  assert.equal(guest.ev('!!S?.fed?.on'), false);
  p.ev("$('fpInviteCode').value='000';ACT.fpInviteUse()");
  assert.equal(p.ev('UI.fu.v'), 'invite');
  p.ev("$('fpInviteCode').value=fpShortCode(vendor).toLowerCase();ACT.fpInviteUse()");
  assert.equal(p.ev("document.querySelectorAll('.partner-hub .partner-next [data-act=fpNet]').length"),1);
  assert.equal(p.ev('UI.fu.v'), 'home');
  assert.match(p.ev("document.querySelector('.partner-hub [role=status]').textContent"), /Orchid/);
  assert.deepEqual(json(p,'S.fed.servers'), [URL1]);
  assert.equal(p.ev('S.fed.deals.length'), 0);
  assert.deepEqual(p.errors, []);
  assert.deepEqual(guest.errors, []);
});
test('A seller can counter a reviewed PNI with a published port while the original closes on older clients', async (t) => {
  const p = await joined(t);
  p.ev(`fedTermsApply({pol:'open',rates:{pni:${JSON.stringify(rate(1200))}},auto:{pni:'review'}})`);
  assert.ok(await until(async () => (await settle(5), p.ev('!!S.fedp.mine[0].body.rates.pni'))));
  const mine = json(p, 'S.fedp.mine[0]'), me = p.ev('fedMe()');
  const offer = sealRec('Orchid', 'offer', p.net.now(), { to: me, deal: 'pni', basis: mine.id,
    terms: { at: 'fra', mbps: 10000, setup: 5000, monthly: 1200, term: 90 } }, me, mine.body.box);
  p.w.offer = offer;
  await p.ev(`(async()=>fedPlayDeal({id:'${rid(offer)}',rec:await fedOpenRec(S.fed,offer)}))()`);
  assert.equal(p.ev('S.fedp.rq.length'), 1);
  p.ev("ACT.fuOpen({v:'contracts'})");
  click(p, '#modalCard [data-act=fpCounter]');
  assert.match(text(p), /24 real hours/);
  const cash = p.ev('S.cash');
  await p.ev('ACT.fpProposalConfirm()');
  assert.equal(p.ev('S.fedp.rq.length'), 0);
  assert.equal(p.ev('S.fed.deals.length'), 0);
  assert.equal(p.ev('S.cash'), cash);
  const responses = json(p, "S.fed.out.filter(x=>x.kind==='decline')").map((r) => openRec('Orchid', r, me, mine.body.box));
  assert.deepEqual(responses, [{ reason: 'conditions', counter: { mbps: 10000, term: 180 } }, { reason: 'conditions' }]);
  assert.deepEqual(p.errors, []);
});
test('A revised price is a suggestion for 24 hours and must be reviewed even after reopening the save', async (t) => {
  const p = await joined(t);
  assert.equal(await p.ev("fedRequest(vendor,'pni',{at:'fra',mbps:10000,term:90})"), null);
  const mine = json(p, 'S.fedp.mine[0]'), me = p.ev('fedMe()');
  const info = { to: me, offer: p.ev('S.fed.deals[0].id'), reason: 'conditions' };
  // The normal decline can arrive before the suggestion.
  for (const body of [info, { ...info, counter: { mbps: 10000, term: 180 } }]) {
    p.w.answer = sealRec('Orchid', 'decline', p.net.now(), body, me, mine.body.box);
    await p.ev('(async()=>fedPlayDeal({id:await fedId(answer),rec:await fedOpenRec(S.fed,answer)}))()');
  }
  assert.equal(p.ev('S.fed.deals[0].st'), 'over');
  p.ev("S.fed.deals=[fedDealClean(S.fed.deals[0])];ACT.fuOpen({v:'contracts'})");
  assert.equal(p.ev('S.fed.deals[0].counter.until-fedNow()'), 86400);
  click(p, '#modalCard [data-act=fpCounterReview]');
  assert.match(text(p), /180/);
  assert.equal(p.ev('S.fed.deals.length'), 1);
  p.ev("ACT.fpProposalBack();FED.now=()=>__net.now()+86401;fuRender()");
  assert.equal(p.ev("!!document.querySelector('#modalCard [data-act=fpCounterReview]')"),false);
  assert.equal(p.ev('S.fed.deals.length'),1);
  assert.deepEqual(p.errors, []);
});
test('Mutual PNI starts only on confirmation and a live termination keeps routing until confirmed', async (t) => {
  const p = await joined(t);
  await p.ev("ACT.fpNet({key:vendor,deal:'peering',via:'pni',at:'ams'})");
  click(p, '.fp-focus [data-act=fpReq]');
  const cash = p.ev('S.cash');
  assert.equal(p.ev('S.fed.deals.length'), 0);
  assert.match(text(p), /10G/);
  await p.ev('ACT.fpProposalConfirm()');
  assert.equal(p.ev('S.fed.deals[0].st'), 'run');
  assert.equal(p.ev('S.fed.deals[0].terms.via'), 'pni');
  assert.deepEqual(json(p, 'S.fed.deals[0].terms.at'), ['ams']);
  assert.equal(p.ev('S.cash'), cash);
  p.ev("ACT.fuOpen({v:'contracts'})");
  click(p, '#modalCard [data-act=fpEndReview]');
  assert.match(text(p), /Traffic may move/);
  assert.equal(p.ev('S.fed.deals[0].on'), true);
  await p.ev('ACT.fpProposalConfirm()');
  assert.equal(p.ev('S.fed.deals[0].on'), false);
  assert.equal(p.ev('S.fed.deals[0].st'), 'over');
  p.ev("ACT.fpPartnerMap();fedLeave()");
  assert.equal(p.ev('mapLens()'), null);
  assert.equal(p.ev('fpPlaces()'), null);
  assert.deepEqual(p.errors, []);
});
test('Global players restores the same search, page, keyboard focus and position after comparing offers', async (t) => {
  const p = await joined(t);
  p.ev(`worldOnline=()=>true;
    cloudApi=async()=>({ok:true,status:200,data:{total:41,online:41,offline:0,page:1,pages:3,rows:[
      {key:vendor,asn:fedNetOf(vendor).asn,name:'Orchid',online:true,lastSeen:fedNow()}
    ]}});`);
  await p.ev('ACT.worldRoster()');
  await p.ev("$('worldSearch').value='Orch';ACT.worldFilter({filter:'online',page:1})");
  p.ev("$('modalCard').scrollTop=291");
  click(p, '.world-list [data-act=fpNet]');
  assert.equal(p.ev('fpShown()'), 'net:'+key('Orchid').pub);
  await p.ev("ACT.fpNet({key:otherVendor,deal:'pni',at:'ams'})");
  click(p, '#modalCard [data-act=fpBack]');
  assert.equal(p.ev('worldVisible()'), true);
  assert.equal(p.ev('WORLD.view.page'), 1);
  assert.equal(p.ev('WORLD.view.filter'), 'online');
  assert.equal(p.ev("$('worldSearch').value"), 'Orch');
  assert.equal(p.ev("$('modalCard').scrollTop"), 291);
  assert.equal(p.ev('document.activeElement.dataset.act'), 'fpNet');
  assert.equal(p.ev("JSON.parse(document.activeElement.dataset.args).key"), key('Orchid').pub);
  assert.deepEqual(p.errors, []);
});

test('Switching between ranked and casual saves separates cached partners and keeps community federation offline', async t => {
  const p = fedPage();
  t.after(() => p.dom.window.close());
  p.ev("ACT.start({});ACT.launchBB({city:'fra'})");
  for (const [name, relay, ranked] of [['Casual', 'official', false], ['Community', 'public', false], ['League', 'league', true]]) {
    const r = announce(name, 1200);
    p.w.__entry = {rec:r, id:rid(r)};
    await p.ev(`fedAnnPut(__entry, fedNow(), '${relay}', ${ranked})`);
  }
  // No server metadata or live socket is available when the next save opens.
  const rooms = async ranked => {
    p.ev(`S.fed={...fedNewState(),on:true,ranked:${ranked},key:{pub:'${key(ranked ? 'PlayerR' : 'PlayerC').pub}'},
      servers:[${ranked} ? fedRankedUrl() : fedSiteUrl()]};S.fedn=null;fedNetsSync();
      UI.fu={v:'glass'};fuRender()`);
    assert.equal(p.ev('FEDN.ann.size'), 0, 'old partner hints cleared before the rebuild');
    assert.equal(p.ev('FU.nets.size'), 0, 'the first paint cannot expose the previous room');
    await p.ev('fedPlayRefresh()');
    p.ev('fedNetsSync()');
    await p.ev('fuLoad()');
    const expected = ranked ? ['League'] : ['Casual', 'Community'];
    assert.deepEqual(json(p, 'S.fedn.nets.map(n=>n.name).sort()'), expected);
    assert.deepEqual(json(p, '[...FEDN.ann.values()].map(n=>n.rec.body.name).sort()'), expected);
    assert.deepEqual(json(p, '[...FU.nets.values()].map(n=>n.rec.body.name).sort()'), expected);
    assert.deepEqual(json(p, 'FEDN.ids.map(id=>NET[id].name).sort()'), expected);
  };
  await rooms(false);
  await rooms(true);
  await rooms(false);

  // The earlier preview kept only source IDs, without a room marker.
  const k = key('League').pub;
  await p.ev(`(async()=>{
    const cached=await fedGet('ann','${k}');delete cached.ranked;await fedPut('ann','${k}',cached);
    FED_SITE.info={url:fedSiteUrl(),ranked:{url:fedRankedUrl(),serverId:'league'}};
  })()`);
  assert.deepEqual(JSON.parse(await p.ev('fedNetworks().then(rows=>JSON.stringify(rows.map(n=>n.rec.body.name).sort()))')), ['Casual','Community']);
  await rooms(true);
  await p.ev(`fedLeft('${k}',fedNow(),true)`);
  assert.equal(await p.ev(`fedNetworks().then(rows=>rows.left.has('${k}'))`), true);
  assert.equal(await p.ev(`fedNetworks(fedNow(),false).then(rows=>rows.left.has('${k}'))`), false);
  assert.deepEqual(p.errors, []);
});

test('Lobby renders the fingerprint once beside last seen and treats the network name as text', async t => {
  const p = fedPage({lang:'zh'});
  t.after(() => p.dom.window.close());
  const name = '北方 & <em>光纤</em>';
  p.ev(`ACT.start({});S.name=${JSON.stringify(name)};
    S.fed={...fedNewState(),on:true,key:{pub:'8G5l'+'A'.repeat(39)},servers:[${JSON.stringify(URL1)}]};
    fuSeen(fedMe(),{t:fedNow()});ACT.fuOpen({v:'home'})`);
  const check = (selector, identity) => {
    const panel = p.w.document.querySelector('#modalCard ' + selector);
    const tags = panel.querySelectorAll('span.fu-fp');
    assert.equal(tags.length, 1);
    assert.equal(tags[0].textContent, '#f06e65');
    assert.match(tags[0].title, /^密钥指纹/);
    assert.doesNotMatch(panel.textContent, /<span|fu-fp|密钥指纹/);
    assert.ok(panel.querySelector(identity).textContent.includes(name));
    assert.equal(panel.querySelector('em'), null);
    return tags[0].parentElement.textContent;
  };
  assert.ok(check('.fu-where', '.fu-id').includes('#f06e65 · 上次在线 ' + p.ev('fuWhen(fedNow())')));
  await p.ev('fuLoad()');
  p.ev('fuSeen(fedMe(),{t:fedNow()-120});fuRender()');
  assert.ok(check('.fu-where', '.fu-id').includes('#f06e65 · 上次在线 ' + p.ev('fuWhen(fedNow()-120)')));
  p.ev('fuAskJoin(S.fed.servers[0])');
  await p.ev('fuLoad()');
  check('.fu-current', 'b');
  assert.deepEqual(p.errors, []);
});

test('a manual termination keeps the contract active until its notice can be queued', async t=>{
  const p=await joined(t);
  assert.equal(await p.ev("fedRequest(vendor,'peering',{at:'ams',via:'pni'})"),null);
  p.ev("ACT.fuOpen({v:'contracts'})");
  click(p,'#modalCard [data-act=fpEndReview]');
  p.ev('window.oldQueue=fedQueue;fedQueue=()=>false');
  await p.ev('ACT.fpProposalConfirm()');
  assert.equal(p.ev("S.fed.deals[0].st"),'run');
  assert.equal(p.ev("S.fed.deals[0].on"),true);
  p.ev('fedQueue=oldQueue');
  click(p,'#modalCard [data-act=fpEndReview]');
  await p.ev('Promise.all([ACT.fpProposalConfirm(),ACT.fpProposalConfirm()])');
  assert.equal(p.ev("S.fed.deals[0].st"),'over');
  assert.equal(p.ev("S.fed.out.filter(r=>r.kind==='decline').length"),1);
  assert.deepEqual(p.errors,[]);
});

test('a paid PNI quote rechecks cash after the asynchronous preparation of a request',async t=>{
  const p=await joined(t);
  await p.ev("ACT.fpNet({key:vendor,deal:'pni',at:'ams'})");
  click(p,'.fp-focus [data-act=fpReq]');
  p.ev(`window.originalSign=fedSignMine;fedSignMine=async(...args)=>{
    const record=await originalSign(...args);S.cash=0;return record;
  }`);
  await p.ev('ACT.fpProposalConfirm()');
  assert.equal(p.ev('S.fed.deals.length'),0);
  assert.equal(p.ev("S.fed.out.some(r=>r.kind==='offer')"),false);
  assert.deepEqual(p.errors,[]);
});

test('a pending PNI cannot be sold after its POP closes',async t=>{
  const p=await joined(t);
  p.ev(`fedTermsApply({pol:'open',rates:{pni:${JSON.stringify(rate(1200))}},auto:{pni:'review'}})`);
  assert.ok(await until(async ()=>(await settle(5),p.ev('!!S.fedp.mine[0].body.rates.pni'))));
  const mine=json(p,'S.fedp.mine[0]'),me=p.ev('fedMe()');
  const offer=sealRec('Orchid','offer',p.net.now(),{to:me,deal:'pni',basis:mine.id,
    terms:{at:'ams',mbps:10000,setup:5000,monthly:1200,term:90}},me,mine.body.box);
  p.w.offer=offer;
  await p.ev(`(async()=>fedPlayDeal({id:'${rid(offer)}',rec:await fedOpenRec(S.fed,offer)}))()`);
  assert.equal(p.ev('S.fedp.rq.length'),1);
  const cash=p.ev('S.cash');
  p.ev('delete S.pops.ams;compute()');
  const response=await p.ev('fedAcceptRq(S.fedp.rq[0].id)');
  assert.equal(response?.miss?.[0].l,'pop');
  assert.equal(p.ev('S.fed.deals.length'),0);
  assert.equal(p.ev('S.cash'),cash);
  assert.equal(p.ev('S.fedp.rq.length'),1);
  assert.deepEqual(p.errors,[]);
});

test('a full contract book never sends a request it would discard, but completed deals can be replaced',async t=>{
  const p=await joined(t);
  p.ev(`S.fed.deals=Array.from({length:FED_DEALS_MAX},(_,i)=>({
    id:'pending-'+i,key:otherVendor,st:'wait',deal:'pni',role:'buy',on:false,
    terms:{at:'ams',mbps:10000,setup:5000,monthly:800,term:90}
  }))`);
  const r=await p.ev("fedRequest(vendor,'pni',{at:'fra',mbps:10000,term:90})");
  assert.equal(r?.miss?.[0].l,'limit');
  assert.equal(p.ev("S.fed.out.some(r=>r.kind==='offer')"),false);
  p.ev("S.fed.deals[0].st='over'");
  assert.equal(await p.ev("fedRequest(vendor,'pni',{at:'fra',mbps:10000,term:90})"),null);
  assert.ok(p.ev("S.fed.deals.length===FED_DEALS_MAX&&S.fed.deals.at(-1).key===vendor"));
  assert.deepEqual(p.errors,[]);
});
