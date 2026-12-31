// Scoped orders, realistic delivery and the review ledger all run against the assembled game.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
function setup(opts = {}) {
  const g = load(opts);
  g.ev(`ACT.start({});if(UI.pendGame)ACT.pitchSkip();closeModal();S.cash=1e9;S.lvl=6;
    for(const x of GOALS)S.done[x.id]=0;
    ACT.launchBB({city:'fra'});S.pops.fra.bb.d=400;S.grace=null;
    ACT.buyTransit({city:'fra',net:'cog',tier:1});compute();S.cash=6000`);
  return g;
}

test('Frankfurt 400G separates useful, allowed and executable PNIs and only charges the reviewed subset', () => {
  const {ev,errors} = setup();
  const summary = () => JSON.parse(ev("JSON.stringify(procPniSummary('fra',pniRows('fra')))"));
  assert.deepEqual(summary(), {valuable:27,allowed:5,fit:5,buy:3,cost:5250});
  ev('S.cash=1e9');
  assert.deepEqual(summary(), {valuable:27,allowed:5,fit:5,buy:4,cost:7500});
  ev("S.cash=6000;ACT.procOpen({city:'fra',scope:'pni'})");
  assert.equal(ev('PROC.cart.size'),4);
  assert.equal(ev('PROC.basket.rows.filter(x=>x.code==="cash").length'),1);
  const before = ev('JSON.stringify(S)');
  ev('ACT.procView({op:"simulate"})');
  assert.equal(ev('JSON.stringify(S)'),before);
  assert.ok(ev('PROC.trial.m.served>R.served'));
  ev('window.buy=PROC.nonce;ACT.procBuy({nonce:buy});ACT.procBuy({nonce:buy})');
  assert.equal(ev('S.cash'),750);
  assert.equal(ev('S.pni.length'),3);
  assert.equal(ev('S.proc.log[0].cost'),5250);
  assert.equal(ev('PROC.cart.size'),1);
  assert.ok(Math.abs(ev('R.served') * .85 - 100) < 1e-6, 'before turn-up the IPT still carries 100G downstream');
  assert.deepEqual(errors,[]);
});

test('pending upgrades reserve slots, stale prices cannot charge, paid and long-lead PNIs disclose terms', () => {
  const {ev,errors} = setup({lang:'zh'});
  ev(`window.vdp={k:'p',c:'fra',id:'vdp',op:'buy',tier:1};window.a={...vdp,id:'dtk'};
    ACT.procOpen({a:vdp})`);
  assert.equal(ev('procQuote(vdp).fee'),8500);
  assert.equal(ev('procQuote(vdp).base'),8850);
  assert.match(ev("$('modalCard').textContent"),/对等费/);
  assert.doesNotMatch(ev("document.querySelector('.pc-detail').textContent"),/回本周期/);
  assert.equal(ev('procQuote({...a,tier:3}).code'),'device');
  ev("ACT.procSelect({a,op:'add'});ACT.procView({tab:'cart'});S.cash++;ACT.procBuy({nonce:PROC.nonce})");
  assert.equal(ev('S.pni.length'),0);
  assert.match(ev('PROC.notice'),/条件或价格已变/);
  ev("Math.random=()=>0.1;ACT.procBuy({nonce:PROC.nonce})");
  assert.ok(ev('S.pni[0].ready-S.day>=180'));
  assert.equal(ev('procQuote(a).code'),'waiting');
  ev("S.pni[0].ready=0;S.pni[0].up={n:7,tier:1,ready:500};S.cash=1e6;compute()");
  assert.equal(ev("procFree('fra')"),0);
  assert.equal(ev("procQuote({...a,id:'akm'}).code"),'ports');
  assert.ok(ev("pniQuote('fra','akm',1).why"));
  ev("ACT.lagT({id:S.transit[0].id,d:1})");
  assert.equal(ev('S.transit[0].n||1'),1);
  assert.deepEqual(errors,[]);
});

test('city filters constrain transit preferences, IX requests, caches and PNI selection', () => {
  const {ev,errors} = setup();
  ev(`S.cash=1e9;window.n2=NETS.find(n=>n.id!=='cog'&&sellsAt(n,'fra')).id;
    ACT.buyTransit({city:'fra',net:n2,tier:0});ACT.buyIx({city:'fra',tier:0,signed:true});
    UI.netQ='AS'+NET.cog.asn;ACT.batchCityTPref({city:'fra',v:'high'});ACT.batchCityTCarry({city:'fra',on:1})`);
  assert.ok(ev("S.transit[0].carry&&S.transit[0].pref==='high'&&!S.transit[1].carry&&!S.transit[1].pref"));
  ev(`window.ixQuote=JSON.stringify(procIxChanges('fra'));UI.netQ='AS'+NET.akm.asn;
    ACT.batchCityIx({city:'fra',quote:ixQuote})`);
  assert.ok(ev("!S.rs.fra&&!Object.keys(S.peers).length"));
  ev("ACT.batchCityIx({city:'fra'});ACT.batchCityCache({city:'fra'})");
  assert.ok(ev("!S.rs.fra&&Object.keys(S.peers).every(x=>x.startsWith('akm@'))"));
  assert.ok(ev("S.caches.length>0&&S.caches.every(x=>x.net==='akm')"));
  assert.ok(ev("procCityPni('fra').every(x=>x.id==='akm')"));
  assert.deepEqual(errors,[]);
});

test('transit discounts, IX negotiation, real cache sizes and lower-speed offers agree with billing', () => {
  const {ev,errors} = setup();
  ev(`S.cash=1e8;S.rules.mods.push('contracts');S.transit[0].tm=36;
    window.T={k:'t',c:'fra',id:'cog',op:'lag'};window.C={k:'c',c:'fra',id:'akm',op:'buy'};compute()`);
  assert.equal(ev("procQuote(T).base"),ev("PORT[1].tmo*0.8"));
  assert.equal(ev('procQuote(C).cap'),100);
  ev("S.pops.fra.rgen=2;compute()");
  assert.equal(ev('procQuote(C).cap'),400);
  assert.match(ev("cacheRow('fra',NET.akm)"),/400G/);
  assert.equal(ev("procQuote({k:'ix',c:'fra',id:'fra',op:'buy',tier:1}).code"),'approval');
  ev(`window.orders=[T,C,{k:'ix',c:'fra',id:'fra~2',op:'buy',tier:1}];
    window.plan=procPlan(orders);window.paid=procExecute(orders,{},plan.key)`);
  assert.equal(ev("paid.done.length"),3);
  assert.equal(ev("paid.cost"),ev("plan.cost"));
  assert.ok(ev("S.rs['fra~2']&&S.transit[0].n===2&&cacheG(S.caches[0])===400"));
  ev("window.down=[{...T,op:'less'},{...C,op:'remove'},{...orders[2],op:'down'}];window.cheaper=procExecute(down,{},procPlan(down).key)");
  assert.equal(ev("cheaper.done.length"),3);
  assert.ok(ev("!S.caches.length&&S.ixp['fra~2']===0&&S.transit[0].n===1"));
  assert.deepEqual(errors,[]);
});

test('city selections survive navigation, budget limits and delivery sampling survive saves', () => {
  const {ev,errors} = setup();
  ev(`S.cash=1e8;ACT.buildPop({city:'ams'});ACT.procOpen({kind:'t',city:'fra'});
    ACT.procFilter({key:'query',v:'AS174'});
    ACT.procSelect({a:{k:'t',c:'fra',id:'cog',op:'lag'}});
    ACT.procFilter({key:'city',v:'ams'});ACT.procSelect({a:{k:'t',c:'ams',id:'cog',op:'buy',tier:1}});
    ACT.procView({tab:'cart'});ACT.procFilter({key:'upfront',v:'0'})`);
  assert.equal(ev('PROC.cart.size'),2);
  assert.equal(ev('PROC.basket.approved.length'),0);
  ev("ACT.procFilter({key:'upfront',v:''});ACT.procFilter({key:'monthly',v:'0'})");
  assert.equal(ev('PROC.basket.approved.length'),0);
  ev("ACT.procFilter({key:'monthly',v:''});ACT.procBuy({nonce:PROC.nonce})");
  assert.equal(ev("S.proc.log[0].items.length"),2);
  ev("for(let i=1;i<=32;i++){procDay(i);procDay(i)}");
  assert.equal(ev("S.proc.log[0].n"),30);
  ev("ACT.procView({tab:'review'})");
  assert.match(ev("$('modalCard').textContent"),/30\/30/);
  ev("window.safe=JSON.parse(JSON.stringify(packSave(S)));procSanitize(safe)");
  assert.equal(ev("safe.proc.log[0].n"),30);
  assert.deepEqual(errors,[]);
});

test('NOC compares alternatives without editing the network, templates and reminders require explicit action', () => {
  const {ev,errors,dom} = setup();
  dom.window.innerWidth=350;
  const before = ev("JSON.stringify(S)");
  ev(`ACT.procOpen({tab:'plan',city:'fra',problem:{k:'t',id:S.transit[0].id}});
    ACT.procView({op:'compare'})`);
  assert.ok(ev("['ix','c','t','p'].every(k=>PROC.comp.some(row=>row.item.k===k))"));
  assert.ok(ev("PROC.comp.some(row=>row.m&&row.m.served>100)"));
  assert.equal(ev('JSON.stringify(S)'),before);
  ev(`ACT.procView({tab:'policy'});ACT.procFilter({key:'goal',v:'serve'});ACT.procFilter({key:'upfront',v:'4000'});
    ACT.procPolicy({op:'save'});ACT.procPolicy({op:'apply',i:0});window.suggestion=procSuggestions(PROC)[0].a;ACT.procSnooze({a:suggestion,days:30})`);
  assert.ok(ev("!procSuggestions(PROC).some(r=>procKey(suggestion)===procKey(r.a))"));
  assert.equal(ev('S.proc.mute[0].until'),30);
  assert.equal(ev('S.cash'),6000);
  ev("ACT.procPolicy({op:'stop'})");
  assert.equal(ev('PROC.upfront'),null);
  assert.equal(ev('S.proc.policies.length'),1);
  assert.deepEqual(errors,[]);
});

test('the full Frankfurt budget buys all four, and stale detail quotes require another selection', () => {
  const {ev,errors} = setup({lang:'zh'});
  ev("S.cash=7500;window.first=procCityPni('fra')[0];ACT.procOpen({a:first})");
  ev("S.cash--;ACT.procSelect({a:first,op:'add'})");
  assert.equal(ev('PROC.cart.size'),0);
  assert.match(ev("PROC.notice"),/条件或价格已变/);
  ev("ACT.procSelect({a:first,op:'add'})");
  assert.equal(ev('PROC.cart.size'),1);
  ev("S.cash=7500;ACT.procOpen({city:'fra',scope:'pni'})");
  assert.equal(ev('PROC.basket.approved.length'),4);
  assert.equal(ev('PROC.basket.left'),0);
  assert.match(ev("document.querySelector('.pc-footer').textContent"),/\$7,500/);
  ev("ACT.procBuy({nonce:PROC.nonce})");
  assert.equal(ev('S.pni.length'),4);
  assert.equal(ev('S.cash'),0);
  assert.ok(Math.abs(ev('R.served') * .85 - 100) < 1e-6, 'before turn-up the IPT still carries 100G downstream');
  assert.equal(ev('PROC.cart.size'),0);
  assert.deepEqual(errors,[]);
});

test('connection batches obey the displayed text search and filter even when sent from the NOC window', () => {
  const {ev,errors} = setup();
  ev(`S.cash=1e9;window.n2=NETS.find(n=>n.id!=='cog'&&sellsAt(n,'fra')).id;
    ACT.buyTransit({city:'fra',net:n2,tier:0});UI.deskQuery={conn:netName(n2).toLowerCase()};
    ACT.connBatchPref({v:'high'});ACT.connBatchCarry({on:1})`);
  assert.ok(ev("S.transit[1].carry&&S.transit[1].pref==='high'&&!S.transit[0].carry&&!S.transit[0].pref"));
  ev("window.filter={q:netName('cog').toLowerCase(),f:{city:'fra'}};ACT.connBatchHot({review:1,filter})");
  assert.equal(ev('PROC.basket.rows.length'),1);
  assert.equal(ev('PROC.basket.rows[0].id'),'cog');
  assert.equal(ev('S.transit[0].n||1'),1);
  assert.deepEqual(errors,[]);
});

test('narrow-screen inspector restores focus, selected terms and scroll, and reopens a pending IX quote', () => {
  const {ev,errors,dom} = setup();
  dom.window.innerWidth=350;
  ev(`ACT.procOpen({city:'fra',kind:'t'});ACT.procFilter({key:'query',v:'AS174'});
    document.querySelector('.pc-list').scrollTop=37;
    document.querySelector('.pc-main').focus();document.activeElement.click()`);
  assert.ok(ev("document.activeElement.closest('.pc-detail')!==null"));
  ev("document.querySelector('.pc-detail').scrollTop=51;ACT.procSelect({a:PROC.detail,op:'add'})");
  assert.equal(ev("document.querySelector('.pc-detail').scrollTop"),51);
  ev("ACT.procView({op:'back'})");
  assert.equal(ev("document.querySelector('.pc-list').scrollTop"),37);
  assert.equal(ev("document.activeElement.className"),'pc-main');
  assert.equal(ev("$('procQuery').value"),'AS174');
  ev(`ACT.buyIx({city:'fra',tier:1});window.offer=S.dk.q;closeModal();
    ACT.procOpen({tab:'orders'});ACT.procFilter({key:'state',v:'approval'})`);
  assert.equal(ev("procCatalog(PROC,true).length"),1);
  ev("ACT.procView({op:'negotiate',a:procCatalog(PROC,true)[0].a})");
  assert.ok(ev("S.dk.q===offer&&!$('modal').hidden"));
  assert.deepEqual(errors,[]);
});


test('multi-site commitments and mixed transit/PNI savings do not depend on the order of the basket', () => {
  const {ev,errors} = setup();
  ev(`S.rules.mods.push('economics');S.cash=1e9;ACT.buildPop({city:'ams'});
    window.ams={k:'t',c:'ams',id:'cog',op:'buy',tier:1};compute()`);
  assert.ok(ev('realEco()'));
  assert.equal(ev("procQuote(ams).commitG"),0);
  assert.equal(ev("procQuote(ams).commit"),0);
  ev(`S.pops.fra.rgen=3;compute();
    window.bigger={k:'t',c:'fra',id:'cog',tier:3,op:'buy'};
    window.pn=procCityPni('fra')[0];
    window.front=procPlan([bigger,pn]);window.back=procPlan([pn,bigger])`);
  assert.equal(ev('front.approved.length'),2);
  assert.equal(ev('back.approved.length'),2);
  assert.ok(ev("Math.abs(front.mo-back.mo)<1e-7"));
  assert.equal(ev('front.saved'),ev('back.saved'));
  assert.deepEqual(errors,[]);
});

test('typing an upfront limit preserves the focused field and browsing the cart keeps the catalog page', () => {
  const {ev,errors} = setup();
  ev(`ACT.procOpen({city:'fra',kind:'p'});ACT.procFilter({key:'state',v:'offer'});
    ACT.procView({op:'more'});ACT.procSelect({op:'all'});ACT.procView({tab:'cart'});
    window.field=$('proc-upfront');field.focus();
    for(const ch of '4500'){field.value+=ch;field.dispatchEvent(new Event('input',{bubbles:true}))}`);
  assert.ok(ev("field===document.activeElement&&field===$('proc-upfront')"));
  assert.equal(ev('PROC.upfront'),4500);
  assert.ok(ev('PROC.basket.cost>0&&PROC.basket.cost<=4500'));
  ev("ACT.procView({tab:'catalog'})");
  assert.equal(ev("PROC.state"),'offer');
  assert.equal(ev("PROC.limit"),42);
  assert.deepEqual(errors,[]);
});


test('an additional router goes before the blocked service it actually enables', () => {
  const {ev,errors} = setup();
  ev(`S.cash=1e9;S.transit[0].n=8;compute();
    window.item={k:'t',id:NETS.find(n=>n.id!=='cog'&&!n.fed&&sellsAt(n,'fra')).id,c:'fra',op:'buy',tier:1};
    ACT.procOpen({a:item});ACT.procSelect({a:item,op:'add'})`);
  assert.equal(ev('PROC.basket.rows[0].code'),'ports');
  ev(`ACT.procView({a:{k:'r',c:'fra',id:'fra',op:'router'}});ACT.procSelect({a:PROC.detail,op:'add'});
    ACT.procView({tab:'cart'});window.quote=PROC.basket`);
  assert.equal(ev('quote.approved.map(x=>x.k).join()'),'r,t');
  ev("ACT.procBuy({nonce:PROC.nonce})");
  assert.equal(ev('S.pops.fra.routers'),2);
  assert.equal(ev('S.transit.length'),2);
  assert.equal(ev('S.cash'),ev('1e9-quote.cost'));
  assert.deepEqual(errors,[]);
});


test('cross-city equipment shares only the spare actually on the shelf', () => {
  const {ev,errors} = setup();
  ev(`S.cash=1e9;ACT.buildPop({city:'ams'});S.pops.fra.rgen=1;S.pops.ams.rgen=1;
    shelfPut(1,1,S.day,0);compute();
    window.changes=['fra','ams'].map(c=>({k:'r',c,id:c,op:'router'}));
    window.estimate=procPlan(changes)`);
  assert.equal(ev('estimate.approved.length'),2);
  assert.equal(ev("estimate.approved[0].source"),'shelf');
  assert.notEqual(ev("estimate.approved[1].source"),'shelf');
  assert.equal(ev('shelfN(1)'),1);
  assert.ok(ev('estimate.approved[0].base<estimate.approved[1].base'));
  ev("window.checkout=procExecute(changes,{},estimate.key)");
  assert.equal(ev('checkout.done.length'),2);
  assert.equal(ev('checkout.cost'),ev('estimate.cost'));
  assert.equal(ev('shelfN(1)'),0);
  assert.deepEqual(errors,[]);
});


test('city PNI rows disclose policy failures in place and keep the focused disclosure on redraw', () => {
  const {ev,errors,dom}=setup({lang:'zh'});
  dom.window.innerWidth=350;
  ev(`selectCity('fra');ACT.tab({t:'peer'});
    window.blocked=pniRows('fra').find(r=>!r.chk.ok&&r.chk.why&&!r.n.fed);
    UI.netQ='AS'+blocked.n.asn;renderPanel();
    window.heading=document.querySelector('[aria-controls="pni-offer-fra-'+blocked.n.id+'"]');
    window.body=$(heading.getAttribute('aria-controls'))`);
  assert.ok(ev("body.hidden&&heading.tagName==='BUTTON'&&heading.getAttribute('aria-expanded')==='false'"));
  assert.equal(ev("heading.closest('.pc-pni').querySelectorAll('[data-act=procOpen]').length"),0);
  ev("heading.focus();heading.click()");
  assert.ok(ev("$('modal').hidden&&!body.hidden&&heading.getAttribute('aria-expanded')==='true'"));
  assert.ok(ev("body.textContent.includes(blocked.chk.why)&&body.querySelector('[data-pni-choice]')===null"));
  ev("renderPanel()");
  assert.ok(ev("document.activeElement===heading&&UI.netQ==='AS'+blocked.n.asn"));
  ev("heading.click()");
  assert.ok(ev("body.hidden&&$('modal').hidden&&document.activeElement===heading"));
  assert.deepEqual(errors,[]);
});

test('city PNI size, price, stale selection, running budget and checkout are distinct interactions', () => {
  const {ev,errors,dom}=setup({lang:'zh'});
  dom.window.innerWidth=350;
  ev(`selectCity('fra');ACT.tab({t:'peer'});UI.netQ='AS'+NET.dtk.asn;renderPanel();
    document.querySelector('[aria-controls="pni-offer-fra-dtk"]').click();
    window.offer=()=>$('pni-spec-fra-dtk');window.toggle=()=>offer().querySelector('[data-pni-choice]');
    offer().querySelector('.pc-pni-sizes button').click();
    window.oldQuote=JSON.parse(toggle().dataset.args)`);
  assert.match(ev("offer().textContent"),/\$1,200/);
  assert.ok(ev("$('modal').hidden&&oldQuote.a.tier===-1"));
  ev('S.cash=0;ACT.procSelect(oldQuote)');
  assert.ok(ev("PROC.cart.size===0&&toggle().disabled"));
  ev("S.cash=6000;PROC.upfront=1000;renderPanel();toggle().focus();toggle().click()");
  assert.equal(ev("PROC.cart.size"),1);
  assert.equal(ev("S.cash"),6000);
  assert.ok(ev("document.activeElement===toggle()&&$('modal').hidden&&UI.netQ==='AS'+NET.dtk.asn"));
  assert.match(ev("offer().textContent"),/超出首付上限/);
  ev("offer().querySelector('[data-act=procOpen]').click()");
  assert.ok(ev("PROC.tab==='cart'&&PROC.basket.approved.length===0&&PROC.basket.rows[0].tier===-1"));
  ev("closeModal();toggle().click()");
  assert.ok(ev("PROC.cart.size===0&&S.pni.length===0&&$('modal').hidden"));
  assert.deepEqual(errors,[]);
});

test('city PNI changes use the same inline quote for an existing port without starting an upgrade', () => {
  const {ev,errors}=setup();
  ev(`ACT.pni({city:'fra',net:'dtk',tier:1});S.pni[0].ready=0;compute();
    ACT.inspectHot({city:'fra',k:'p',id:S.pni[0].id});
    window.offer=$('pni-spec-fra-dtk')`);
  assert.ok(ev("offer&&offer.textContent.includes('+1 LAG')&&offer.textContent.includes(tr('proc.title'))"));
  ev("offer.querySelector('[data-pni-choice]').click()");
  assert.ok(ev("PROC.cart.get('p|fra|dtk').op==='lag'&&!S.pni[0].up&&$('modal').hidden"));
  assert.deepEqual(errors,[]);
});

test('city PNI reductions disclose the smaller size or member count and wait for cart confirmation', () => {
  const {ev,errors}=setup();
  ev(`S.pops.fra.rgen=3;S.pni.push({id:'pt',city:'fra',net:'cog',tier:2,n:2});compute();
    window.showPort=()=>ACT.inspectHot({city:'fra',k:'p',id:'pt'});
    window.priceBox=()=>$('pni-spec-fra-cog');
    window.choices=op=>Array.from(priceBox().querySelectorAll('.pc-pni-sizes button'))
      .filter(b=>JSON.parse(b.dataset.args).a.op===op);
    window.port=()=>S.pni.find(p=>p.id==='pt');showPort()`);
  for(const [op,label,tier,n] of [['down',/Downgrade 100G/,1,2],['less',/− member 2 → 1/,1,1]]){
    assert.equal(ev("choices('"+op+"').length"),1);
    assert.match(ev("choices('"+op+"')[0].textContent"),label);
    const before=ev("JSON.stringify([port(),S.cash])");
    ev(`choices('${op}')[0].click();priceBox().querySelector('[data-pni-choice]').click()`);
    assert.equal(ev("PROC.cart.get('p|fra|cog').op"),op);
    assert.ok(ev("$('modal').hidden"));
    ev("priceBox().querySelector('[data-act=procOpen]').click()");
    assert.equal(ev("PROC.basket.approved[0].op"),op);
    assert.equal(ev("JSON.stringify([port(),S.cash])"),before);
    ev("document.querySelector('[data-act=procBuy]').click();closeModal();showPort()");
    assert.equal(ev('port().tier'),tier);
    assert.equal(ev('port().n'),n);
    assert.equal(ev("choices('"+op+"').length"),0);
    assert.ok(ev("!port().up&&PROC.cart.size===0"));
  }
  assert.deepEqual(errors,[]);
});


test('PNI review excludes metered peering from the no-fee shortcut after the fixed fee is waived', t => {
  const {ev,errors,dom}=setup();
  t.after(()=>dom.window.close());
  ev("S.cash=1e9;S.lvl=14;ACT.buildPop({city:'tpe'});ACT.launchBB({city:'tpe'});S.pops.tpe.bb.d=900;compute()");
  assert.ok(ev("peerOk('cht','pni','tpe').free&&pniVal('cht','tpe').worth"));
  assert.equal(ev("procCityPni('tpe').some(a=>a.id==='cht')"),false);
  ev("window.priced=procQuote({k:'p',c:'tpe',id:'cht',tier:1,op:'buy'})");
  assert.ok(ev("priced.ok&&!priced.fee&&priced.perG===28&&priced.usage>0"));
  assert.equal(ev("priced.base+priced.usage"),ev("pniMo({net:'cht',city:'tpe',tier:1},priced.g)"));
  assert.deepEqual(errors,[]);
});

test('PNI review never silently repeats a downgrade or member removal and notices replacement links', t => {
  const {ev,errors,dom}=setup();
  t.after(()=>dom.window.close());
  ev(`S.cash=1e8;S.pops.fra.rgen=3;S.pni.push({id:'pt',city:'fra',net:'dtk',tier:2,n:3});compute();
    window.pickChange=op=>procSetCart(procState(),procAvailable({k:'p',id:'dtk',c:'fra'}).find(a=>a.op===op));
    window.review=()=>ACT.procOpen({tab:'cart'})`);
  for(const [op,change] of [['down',"ACT.downP({id:'pt'})"],['less',"ACT.lagP({id:'pt',d:-1})"],['lag',"S.pni[0].id='new'"]]){
    ev("pickChange('"+op+"');"+change+";review()");
    const before=ev("JSON.stringify([S.pni,S.cash])");
    assert.equal(ev("PROC.basket.rows[0].code"),'stale',op);
    assert.equal(ev("PROC.basket.approved.length"),0);
    ev("document.querySelector('.pc-cart-row [data-act=procView]').click()");
    assert.ok(ev("document.querySelector('.pc-detail').textContent.includes(tr('proc.changed'))"));
    ev("ACT.procView({op:'back'})");
    ev("ACT.procBuy({nonce:PROC.nonce});closeModal()");
    assert.equal(ev("JSON.stringify([S.pni,S.cash])"),before);
  }
  ev("pickChange('less');review();ACT.procBuy({nonce:PROC.nonce})");
  assert.equal(ev("S.pni[0].n"),1);
  assert.deepEqual(errors,[]);
});

test('PNI review separates catalog and inspector sizes and applies reserved router capacity to both quotes', t => {
  const {ev,errors,dom}=setup();
  t.after(()=>dom.window.close());
  ev(`S.cash=1e9;window.a={k:'p',c:'fra',id:'dtk',op:'buy',tier:-1};
    ACT.procOpen({a});ACT.procFilter({key:'query',v:'AS'+NET.dtk.asn});ACT.procView({a});
    window.catalogChoice=JSON.parse(document.querySelector('.pc-row').dataset.procChoice)`);
  assert.notEqual(ev("catalogChoice.tier"),-1);
  assert.equal(ev('procOfferChanged(PROC,catalogChoice)'),false);
  ev("S.cash-=1");
  assert.ok(ev("procOfferChanged(PROC,a)&&procOfferChanged(PROC,catalogChoice)"));
  ev(`S.transit[0].n=8;compute();procSetCart(PROC,a);procSetCart(PROC,{k:'r',id:'fra',c:'fra',op:'router'});
    ACT.procView({tab:'cart'});ACT.procView({a})`);
  assert.equal(ev("procQuote(a).code"),'ports');
  assert.equal(ev("PROC.basket.approved.length"),2);
  assert.equal(ev("document.querySelector('.pc-detail .why')"),null);
  assert.match(ev("document.querySelector('.pc-detail').textContent"),/\$1,200/);
  assert.doesNotMatch(ev("procPniInline(a,{ok:true})"),/class="why"/);
  ev("ACT.procView({op:'back'});window.original=PROC.basket.cost;ACT.procBuy({nonce:PROC.nonce})");
  assert.ok(ev("S.pni[0].g1&&S.pops.fra.routers===2&&S.proc.log[0].cost===original"));
  assert.deepEqual(errors,[]);
});

test('PNI review allows returning an existing member in a sold-out market and reprices an expired term', t => {
  const {ev,errors,dom}=setup();
  t.after(()=>dom.window.close());
  ev(`S.cash=1e8;ACT.buildPop({city:'ash'});
    S.pni.push({id:'pt',net:'msf',city:'ash',tier:1,n:2,tEnd:S.day+1});compute();
    window.less={k:'p',id:'msf',c:'ash',op:'less'};window.quote=procPlan([less])`);
  assert.equal(ev("procQuote({...less,op:'lag'}).code"),'policy');
  assert.ok(ev("quote.approved.length===1&&quote.cost>0"));
  const before=ev("S.cash");
  ev("S.day++;window.reprice=procExecute([less],{},quote.key)");
  assert.ok(ev("reprice.changed&&reprice.plan.cost===0&&S.pni[0].n===2"));
  ev("window.paid=procExecute([less],{},reprice.plan.key)");
  assert.ok(ev("paid.done.length===1&&!paid.cost&&S.pni[0].n===1"));
  assert.equal(ev("S.cash"),before);
  assert.deepEqual(errors,[]);
});

test('city PNI rows, batch bars, NOC connections and procurement inspector all support direct one-click execution', t => {
  const {ev,errors,dom}=setup({lang:'zh'});
  t.after(()=>dom.window.close());
  ev("S.cash=1e8;selectCity('fra');ACT.tab({t:'peer'})");
  assert.ok(ev("document.querySelector('#panelBody [data-act=batchCityPni]')!==null"));
  ev("UI.netQ='AS'+NET.dtk.asn;renderPanel()");
  assert.ok(ev("document.querySelector('.pc-pni-quick')!==null"));
  ev("document.querySelector('.pc-pni-quick').click()");
  assert.equal(ev("S.pni.length"),1);
  assert.equal(ev("S.pni[0].net"),'dtk');
  assert.ok(ev("$('modal').hidden"));
  ev(`S.pni[0].ready=0;compute();UI.netQ='';renderPanel();
    ACT.inspectHot({city:'fra',k:'p',id:S.pni[0].id});
    document.querySelector('#pni-spec-fra-dtk [data-pni-buy]').click()`);
  assert.ok(ev("S.pni[0].up?.n===2||S.pni[0].n===2"));
  assert.ok(ev("$('modal').hidden"));
  ev(`UI.netQ='AS'+NET.akm.asn;renderPanel();
    document.querySelector('[aria-controls="pni-offer-fra-akm"]').click();
    document.querySelector('#pni-spec-fra-akm [data-pni-buy]').click()`);
  assert.ok(ev("S.pni.some(p=>p.net==='akm')&&$('modal').hidden"));
  ev(`UI.netQ='';ACT.procOpen({city:'fra',kind:'t'});
    ACT.procView({a:{k:'t',c:'fra',id:'cog',op:'lag'}});
    document.querySelector('.pc-detail [data-act=procBuy]').click()`);
  assert.equal(ev("S.transit[0].n"),2);
  ev(`ACT.procView({op:'back'});ACT.procSelect({a:{k:'r',c:'fra',id:'fra',op:'router'},op:'add'});
    document.querySelector('.pc-footer [data-act=procBuy]').click()`);
  assert.equal(ev("S.pops.fra.routers"),2);
  assert.equal(ev("PROC.cart.size"),0);
  assert.deepEqual(errors,[]);
});

test('procurement center supports batch bandwidth selection in catalog, basket and policy templates', t => {
  const {ev,errors,dom}=setup({lang:'zh'});
  t.after(()=>dom.window.close());
  ev(`S.cash=1e9;S.pops.fra.rgen=2;S.pops.fra.routers=4;compute();
    ACT.procOpen({city:'fra',kind:'p'});
    ACT.procFilter({key:'state',v:'offer'});
    ACT.procFilter({key:'size',v:'2'})`);
  assert.ok(ev("procCatalog(PROC).length>0&&procCatalog(PROC).every(r=>r.a.tier===2)"));
  assert.match(ev("document.querySelector('.pc-row .pc-right').textContent"),/400G/);
  ev("ACT.procSelect({op:'all'})");
  assert.ok(ev("PROC.cart.size>0&&[...PROC.cart.values()].every(x=>x.tier===2&&x.op==='buy')"));
  // Switching catalog bandwidth and re-selecting updates already-picked items to the new port tier.
  ev("ACT.procFilter({key:'size',v:'1'});ACT.procSelect({op:'all'})");
  assert.ok(ev("[...PROC.cart.values()].every(x=>x.tier===1&&x.op==='buy')"));
  // 1G batch mode prices 1G-capable peers at $1,200 and policy-blocks non-1G peers instead of silently charging 10G/100G.
  ev("ACT.procSelect({op:'empty'});ACT.procFilter({key:'state',v:''});ACT.procFilter({key:'size',v:'-1'})");
  assert.equal(ev("procQuote({k:'p',c:'fra',id:'dtk',op:'buy',tier:-1}).cost"),1200);
  assert.equal(ev("procQuote({k:'p',c:'fra',id:'akm',op:'buy',tier:-1}).code"),'policy');
  // Cache/router service filters hide and clear port bandwidth.
  ev("ACT.procFilter({key:'kind',v:'c'})");
  assert.equal(ev("PROC.size"),'');
  assert.equal(ev("document.querySelector('select[data-args*=size]')"),null);
  // Basket batch bandwidth and per-row inline bandwidth keep router/cache items intact and preserve focus.
  ev(`ACT.procOpen({city:'fra',scope:'pni'});
    procSetCart(PROC,{k:'r',c:'fra',id:'fra',op:'router'});procDraw()`);
  assert.ok(ev("document.querySelector('.pc-inline-size select')!==null"));
  ev(`window.batchSel=document.querySelector('.pc-inline-size select');batchSel.focus();
    ACT.procFilter({key:'cartSize',v:'2'})`);
  assert.ok(ev("document.activeElement===document.querySelector('.pc-inline-size select')"));
  assert.equal(ev("PROC.cart.get('r|fra|fra').op"),'router');
  assert.ok(ev("[...PROC.cart.values()].filter(x=>x.k==='p').every(x=>x.tier===2)"));
  ev(`window.firstPni=[...PROC.cart.values()].find(x=>x.k==='p');
    ACT.procFilter({key:'item:'+procKey(firstPni),v:'buy:0'})`);
  assert.equal(ev("PROC.cart.get(procKey(firstPni)).tier"),0);
  assert.equal(ev("document.querySelector('.pc-inline-size select').value"),'');
  ev("ACT.procFilter({key:'cartSize',v:'auto'})");
  assert.equal(ev("document.querySelector('.pc-inline-size select').value"),'auto');
  const expectedCost=ev("PROC.basket.cost"),expectedCount=ev("PROC.basket.approved.length");
  ev("ACT.procBuy({nonce:PROC.nonce})");
  assert.equal(ev("S.proc.log[0].cost"),expectedCost);
  assert.equal(ev("S.proc.log[0].items.length"),expectedCount);
  // Policy templates persist and restore optional target bandwidth.
  ev(`ACT.procView({tab:'policy'});ACT.procFilter({key:'goal',v:'hot'});ACT.procFilter({key:'size',v:'2'});
    ACT.procPolicy({op:'save'});ACT.procPolicy({op:'stop'});ACT.procPolicy({op:'apply',i:0})`);
  assert.equal(ev("PROC.size"),'2');
  assert.deepEqual(errors,[]);
});

