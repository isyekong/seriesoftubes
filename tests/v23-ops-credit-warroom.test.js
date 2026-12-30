const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('Corporate revolving credit line protects high-revenue operators while preserving small-startup bankruptcy (#348)', () => {
  const { ev, errors } = load();
  ev("ACT.start({preset:'freeze'});S.nextFail=S.nextEvent=1e9;");
  // Day-0 startup (revMo < $100k) gets 0 credit line and goes bankrupt below -$100k
  assert.equal(ev("creditLimit()"), 0, 'Startup below $100k/mo revenue gets no revolving credit');
  ev("S.cash=-150000;");
  assert.equal(ev("creditExpired()"), true, 'Startup expires below -$100k');

  // High-revenue operator ($400k/mo revenue) gets $600k credit line and 21 grace days
  ev("S.cash=1e7;S.pops[S.home].rgen=4;S.pops[S.home].routers=4;S.biz.push({id:'big1',type:'dia',city:S.home,name:'MegaCorp',bw:1000,rate:400,reqs:[],mood:100,since:0});S.transit.push({id:'t1',city:S.home,net:'cog',tier:4,n:4,hist:[]});compute();");
  const lim = ev("creditLimit()");
  assert.ok(lim >= 500000, 'Revolving credit scales with 1.5x monthly revenue: ' + lim);
  ev("S.cash=-250000;creditDay(S.day+1);");
  assert.equal(ev("creditExpired()"), false, 'Within credit floor and grace period does not bankrupt');
  assert.ok(ev("S.credit.grace===1 && S.credit.interest>0"), 'Tracks grace days and overdraft interest');
  assert.match(ev("creditBankHtml()"), /250/);

  // Exceeding 21 grace days or breaching credit floor triggers expiry
  ev("S.credit.grace=22;");
  assert.equal(ev("creditExpired()"), true, 'Exceeding 21 grace days expires credit');
  ev("S.credit.grace=1;S.cash=-(bankruptFloor()+5000);");
  assert.equal(ev("creditExpired()"), true, 'Breaching credit floor triggers expiry immediately');
  assert.deepEqual(errors, []);
});

test('Home broadband graceful wind-down and one-time divestiture buyout work without reputation hit (#390)', () => {
  const { ev, errors } = load();
  ev("ACT.start({});S.cash=1e9;S.lvl=10;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  ev("ACT.buildPop({city:'ams'});ACT.launchBB({city:'fra'});ACT.launchBB({city:'ams'});S.pops.fra.bb.d=12;S.pops.ams.bb.d=10;compute();");

  // Wind down Frankfurt cleanly
  ev("ACT.bbWindDown({city:'fra'});");
  assert.equal(ev("S.pops.fra.bb.windDown"), true);
  const d0 = ev("S.pops.fra.bb.d");
  ev("dayTick();compute();");
  assert.ok(ev("S.pops.fra.bb.d") < d0, 'Broadband demand drains smoothly during wind-down');
  // Drain to completion
  ev("S.pops.fra.bb.d=0.6;dayTick();compute();");
  assert.equal(ev("S.pops.fra.bb"), null, 'Completed wind-down removes broadband cleanly');

  // Divest Amsterdam broadband to a buyer/rival
  const cash0 = ev("S.cash");
  const q = JSON.parse(ev("JSON.stringify(bbDivestQuote('ams'))"));
  assert.ok(q.price >= 15000, 'Valid buyout valuation computed');
  ev("ACT.bbSellRival({city:'ams'});");
  assert.equal(ev("$('modal').hidden"), false, 'Confirmation modal opens without ok');
  ev("ACT.bbSellRival({city:'ams',ok:1});");
  assert.equal(ev("S.pops.ams.bb"), null, 'Amsterdam broadband divested');
  assert.equal(ev("S.cash"), cash0 + q.price, 'Cash credited with buyout price');
  assert.deepEqual(errors, []);
});

test('Mega-Hub Campus Expansion unlocks past 4 sites at level 10+ and expands router & PNI LAG limits (#294, #337)', () => {
  const { ev, errors } = load();
  ev("ACT.start({});S.cash=2e8;S.lvl=12;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  ev("S.pops.fra.site2=true;S.pops.fra.sites=4;compute();");
  const r0 = ev("rMax('fra')"), p0 = ev("pniLagTop(S.pops.fra)"), mo0 = ev("siteMo(S.pops.fra)");
  assert.equal(r0, 64, '4 sites give 64 routers');
  assert.equal(p0, 64, '4 sites give 64x PNI LAG');
  ev("ACT.addCampus({city:'fra'});");
  assert.equal(ev("S.pops.fra.campus"), 1);
  assert.equal(ev("rMax('fra')"), r0 + 16, 'Campus wing adds +16 routers');
  assert.equal(ev("pniLagTop(S.pops.fra)"), p0 + 32, 'Campus wing adds +32 PNI LAG');
  assert.equal(ev("siteMo(S.pops.fra)"), mo0 + 250000, 'Campus wing adds monthly rent');
  // Survives save/sanitize round-trip even with >64 routers
  ev("S.pops.fra.routers=72;const saved=JSON.parse(JSON.stringify(S));sanitize(saved);window._rt=saved.pops.fra.routers;window._cm=saved.pops.fra.campus;");
  assert.equal(ev("window._cm"), 1);
  assert.equal(ev("window._rt"), 72, 'Sanitize keeps campus router count intact');
  assert.deepEqual(errors, []);
});

test('War Room Multi-POP Anycast Scrubber pool sums capacity and distributes backhaul proportionally (#643)', () => {
  const { ev, errors } = load();
  ev("ACT.modeToggle({id:'scrubshift'});ACT.start({});S.cash=1e9;S.lvl=10;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  ev("ACT.buildPop({city:'ams'});S.links.push({id:'l1',a:'fra',b:'ams',kind:'wave',sub:false,tier:4,km:400,cut:0,mo:1000});");
  ev("S.transit.push({id:'t1',city:'fra',net:'cog',tier:4,n:2,hist:[]},{id:'t2',city:'ams',net:'cog',tier:4,n:2,hist:[]});");
  ev("S.scrubs=[{city:'fra',tier:0},{city:'ams',tier:0}];");
  ev("S.biz.push({id:'b1',type:'host',city:'fra',name:'GameHost',bw:20,rate:200,reqs:[],mood:100,since:0});");
  ev("S.ev.ddos={id:'atk1',tgt:'b1',city:'fra',vec:'ntp',gbps:160,start:0,until:5,wrq:1};compute();wrNews();");
  assert.equal(ev("S.wr.f.length"), 1, 'War Room fight opened');
  assert.equal(ev("S.wr.f[0].x.scs.length"), 2, 'Both scrubbing POPs captured in fight snapshot');
  // Engage divert with single primary POP (100G) vs both POPs (200G pooled)
  ev("const f=S.wr.f[0];f.dv=0;S.wr.clk=WR_DIV_S+5;window._r1=wrEval(f);");
  assert.equal(ev("window._r1.sc.cap"), 100, 'Single primary scrubber provides 100G');
  ev("ACT.wrAnycast({id:'atk1',all:true});window._r2=wrEval(S.wr.f[0]);");
  assert.equal(ev("window._r2.sc.cap"), 200, 'Anycast pool sums both scrubbers to 200G');
  assert.ok(ev("window._r2.sc.fac > window._r1.sc.fac"), 'Pooling scrubbers eliminates capacity clipping');
  assert.match(ev("wrAnycastHtml(S.wr.f[0])"), /Anycast|清洗/);
  // Sanitize preserves multi-POP scrubber selection
  ev("const copy=JSON.parse(JSON.stringify(S));sanitize(copy);window._scon=copy.wr.f[0].scOn.join(',');");
  assert.equal(ev("window._scon"), 'fra,ams');
  assert.deepEqual(errors, []);
});

test('Staff weekly digest bundles routine staff items and Vertical Integration grants on-net QoE & offload (#503, #653)', () => {
  const { ev, errors } = load();
  ev("ACT.start({});S.cash=1e9;S.lvl=12;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  // Staff digest
  ev("S.day=3;staffDigestAdd('Sales','NANOG 99',5000);staffDigestAdd('IX','Cloudflare@MyIX',0);");
  assert.equal(ev("S.staffWk.n"), 2);
  ev("S.day=8;staffDigestDay(8);");
  assert.ok(ev("S.staffWk.last && S.staffWk.last.n===2"), 'Weekly digest rolled up into last summary');
  assert.ok(ev("S.log.some(e=>e.t.includes('2'))"), 'Digest posted to NOC log');

  // Vertical integration synergy
  ev("ACT.buildPop({city:'ams'});ACT.launchBB({city:'fra'});ACT.launchBB({city:'ams'});S.pops.fra.bb.d=20;S.pops.ams.bb.d=20;");
  ev("S.caches=[{id:'c1',city:'fra',net:'nfx',site:'a'},{id:'c2',city:'fra',net:'ggl',site:'a'},{id:'c3',city:'ams',net:'nfx',site:'a'},{id:'c4',city:'ams',net:'ggl',site:'a'}];compute();");
  const vp = JSON.parse(ev("JSON.stringify(verticalProfile())"));
  assert.equal(vp.active, true, 'Vertical synergy active with 2 broadband cities + 4 caches');
  assert.ok(vp.qoeBonus >= 3 && ev("qoeVerticalBonus('fra')") >= 3, 'Vertical QoE bonus applied');
  assert.match(ev("verticalCardHtml()"), /QoE/);
  assert.deepEqual(errors, []);
});
