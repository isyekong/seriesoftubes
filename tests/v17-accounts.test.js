const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function tender(t){
  const game=load({seed:31}),{ev,dom}=game;
  t.after(()=>{dom.window.close();assert.deepEqual(game.errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e10;S.lvl=16;S.nextFail=S.nextEvent=1e8;S.rules.chaos='none';
    S.day=88;S.biz=[];S.pops={};S.home='fra';
    for(const c of ['fra','par','nyc','bos'])S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    S.links=['fra|par','bos|nyc'].map((k,i)=>({id:'fp'+i,a:k.split('|')[0],b:k.split('|')[1],kind:'wave',tier:5,ready:0,km:500,mo:2000,trench:k,cut:0}));
    S.transit=['fra','nyc'].map((city,i)=>({id:'tx'+i,city,net:'cog',tier:3,down:0,hist:[]}));
    opsStart(false);compute();
    window.lots=()=>omLots(omRoutes(R,true));window.lot=k=>lots().find(o=>o.key===k);
    window.offer=(key,opts={})=>{
      const o=lot(key),ui=omView();Object.assign(ui,{request:100,bid:100,term:1,renew:false,service:'standard'},opts);
      const b=omBidDraft(o,ui),d={t:o.key,stamp:omBidStamp(o.key,b)};
      return omClientAct('marketBid',d)?d:null;
    };
    window.settle=d=>{S.day=d;compute();hubDay(R);};
    window.reload=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute();};`);
  return ev;
}

test('Eight sectors and two compatible extensions use real ASNs and independent regional orders',t=>{
  const ev=tender(t);
  assert.ok(ev("Object.keys(OM_SITES).length===10&&lots().every(x=>isNet(x.net)&&NET[x.net].asn&&x.cityPool.reduce((n,g)=>n+g,0)===x.pool)"));
  assert.ok(ev("lot('short_video').net==='bdc'&&lot('cloud').net==='amz'&&lot('office').net==='mlv'"));
  assert.ok(ev("offer('video',{request:50})&&offer('video~AM',{request:25})&&offer('ai',{request:100})"));
  ev('reload();settle(89);settle(89);reload()');
  assert.equal(ev('S.hub.market.history.length'),1);
  assert.ok(ev('omClients().length===3&&omBook().every(x=>x.net===OM_PARTNER[x.t])'));
  assert.equal(ev("omClients().find(x=>x.key==='video~AM').g"),25);
  assert.equal(ev("omClients().find(x=>x.key==='video').g"),50);
  assert.ok(ev('S.hub.market.history[0].rows.every(x=>x.g+x.units.reduce((n,g)=>n+g,0)+x.unmet===x.pool&&x.pool+x.major===x.total)'));
  assert.equal(ev('opsMarketFlows().length'),0);
  ev("settle(90);settle(91);settle(180);reload()");
  assert.ok(ev("S.tx.m.nfx.service.periods===1&&S.hub.market.history[0].rows.every(x=>x.stage==='lost')"));
  assert.ok(ev("(()=>{const h=S.hub.market.history[0];return Math.abs(h.rows.reduce((p,x)=>p+x.profit,0)-h.clientIncome+h.clientCost)<1e-6;})()"));
});

test('A reserved flagship takes capacity and its own ASN demand before ordinary awards',t=>{
  const ev=tender(t);
  const pool=ev("lot('video').pool"),stock=ev("omRoutes(R,true).get('fra|par').spare");
  ev(`S.hub.major.deals.push({k:'streaming',routes:['fra|par','bos|nyc','lax|tok'],share:50,rate:25,from:150,until:1200,dual:false});`);
  assert.equal(ev("lot('video').major"),800);
  assert.equal(ev("lot('video').pool"),pool-800);
  assert.equal(ev("omRoutes(R,true).get('fra|par').spare"),stock-896);
  assert.equal(ev("omClients().length"),0);
  assert.ok(ev("offer('video',{request:3200});settle(89);omClients()[0].g<=lot('video').pool"));
});

test('Equal-rate awards favor low jitter for finance and local caches for software distribution',t=>{
  const ev=tender(t);
  ev(`window.testAward=(key,opts)=>{const o=lot(key);return omAward(o,{g:1e5,rate:o.street},Infinity,opts);};`);
  assert.ok(ev("testAward('finance',{jitter:0}).score>testAward('finance',{jitter:14}).score+.3"));
  assert.ok(ev("testAward('update',{cache:1}).g>testAward('update',{cache:0}).g"));
  assert.ok(ev("testAward('game',{loss:0}).parts.loss>testAward('game',{loss:.25}).parts.loss"));
  assert.equal(ev("offer('finance',{service:'protected'})"),null);
});

test('Late edits, withdrawals and several settlement passes cannot replay an old bid',t=>{
  const ev=tender(t);
  ev("window.before=offer('ai');window.afterBid=offer('ai',{request:50,renew:true})");
  assert.equal(ev("omClientAct('marketWithdraw',before)"),false);
  assert.equal(ev("omClientAct('marketWithdraw',afterBid)"),true);
  ev("settle(89);reload()");
  assert.equal(ev("omClientAct('marketBid',afterBid)"),false);
  assert.ok(ev('!omBook().length&&!Object.keys(S.hub.market.bids).length'));
});

test('Discounted multi-quarter awards retain their price, allocation and expiry through new rounds',t=>{
  const ev=tender(t);
  assert.ok(ev("offer('ai',{term:8,service:'premium'})"));
  ev("settle(89);reload()");
  const held=ev('JSON.stringify(omBook().map(x=>[x.id,x.rate,x.g,x.until]))');
  assert.ok(ev("lot('ai').locked&&omBook()[0].until===omStart(9)&&omBook()[0].jitter>0"));
  assert.equal(ev("offer('ai',{request:50})"),null);
  ev('settle(90);settle(180);reload()');
  assert.equal(ev('JSON.stringify(omBook().map(x=>[x.id,x.rate,x.g,x.until]))'),held);
  assert.equal(ev('S.hub.market.history[0].rows[0].stage'),'locked');
});

test('A large outage loses the next round, then service can be earned back by a new offer',t=>{
  const ev=tender(t);
  assert.ok(ev("offer('ai')"));
  ev("settle(89);S.links[0].cut=190;settle(90);settle(91)");
  assert.equal(ev("omClients()[0].quality"),0);
  ev("S.links[0].cut=0;compute();offer('ai');settle(180)");
  assert.ok(ev("!omClients().length&&txDeliveryTrust('ggl')<.5"));
  ev("S.day=181;compute()");
  assert.ok(ev("lot('ai').stage==='return'&&!!offer('ai',{bid:75})"));
  ev('settle(272)');
  assert.ok(ev("omClients().some(x=>x.t==='ai')"));
});

test('Importing a legacy account infers the right industry without trusting a stale ASN',t=>{
  const ev=tender(t);
  ev(`omBook().push({id:'mktCbackup',t:'backup',net:'amz',side:'client',g:50,k:'fra|par',until:180,rate:25,quality:0,days:0});
    S.hub.market.bids.live={k:'fra|par',g:20,rate:14,q:1,auto:false};reload();`);
  assert.ok(ev("omClients()[0].net==='ovh'&&omClients()[0].key==='backup'&&lot('live').b.rate===14&&lot('live').net==='akm'"));
});

test('An automatic quote rechecks the shared cash floor at the deadline',t=>{
  const ev=tender(t);
  assert.ok(ev("offer('ai',{renew:true});settle(89);!!S.hub.market.bids.ai?.managed"));
  ev("settle(90);S.cash=S.ops.floor;settle(180);reload()");
  assert.ok(ev("!omClients().length&&opsPolicy().log.some(x=>x.side==='renew'&&x.why==='budget')"));
});

test('A regional pool stays balanced even when every reference operator withdraws',t=>{
  const ev=tender(t);
  ev(`offer('ai',{request:10});for(const x of opsCompetitors())x.balance.refit=200;
    settle(89);reload();`);
  assert.ok(ev("(()=>{const h=S.hub.market.history[0].rows[0];return h.unmet>0&&h.g===10&&h.g+h.unmet===h.pool&&h.units.every(g=>g===0);})()"));
});
