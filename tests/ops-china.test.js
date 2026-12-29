const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
const { lit } = require('../scripts/lib/js-literal');

function mainland(t,role='global',strict=false){
  const h=load({lang:role==='global'?'zh':undefined});
  t.after(()=>{h.dom.window.close();assert.deepEqual(h.errors,[]);});
  const ev=h.ev;
  ev(`UI.tco=${lit(role)};UI.startCity=${lit(role==='hyper'?'fra':'sha')};ACT.start({});
    closeModal();S.cash=1e9;S.nextFail=S.nextEvent=1e6;S.lvl=8;
    window.desk=(action,d)=>ACT.hubDo({action,d});
    window.pop=c=>{if(!S.pops[c])ACT.buildPop({city:c});S.pops[c].rgen=RG_TOP;};
    window.join=(a,b,own=false)=>{pop(a);pop(b);const base={a,b,id:a+b,day:0,cut:0,ready:0,mo:1,trench:a+b,km:kmBetween(a,b)};
      S.links.push(own?{...base,kind:'df',sys:'lite',ch:['zr4'],pairs:1,own:true}:{...base,kind:'wave',tier:3});};
    window.order=(a,b,g=40,west=false)=>{const v=ocnView();Object.assign(v,{a,b,g,west});return opsChinaAct('cnSign',{ticket:ocnStamp(ocnDraft(v))});};
    window.step=days=>{for(let i=0;i<days;i++){S.day++;compute();hubDay(R);}};
    opsStart(${strict});compute()`);
  assert.equal(ev('charter()'),role);
  return ev;
}

test('Mainland markets use the existing map, regional demand calendar and normal port actions',t=>{
  const ev=mainland(t);
  assert.ok(ev('S.cnLic.native'));
  assert.equal(ev('OCN_REGIONS.length'),31);
  assert.ok(ev('CITIES.every(x=>!!x.cn===OCN_AT.has(x.id))'));
  assert.ok(ev("ocnKey('szx')===ocnKey('gzh')"));
  assert.ok(ev("opsChinaDemand('hgh','cache',dayOf(4,10,11))>2&&opsChinaDemand('hkg','cache',dayOf(4,10,11))===1"));
  assert.ok(ev("let e=opsChinaCalendar().find(x=>x.key==='travel');opsChinaDemand('sha','home',e.from)<1&&opsChinaDemand('csx','home',e.from)>1"));
  ev("S.ev.double11=dayOf(1,10,13);S.day=dayOf(1,10,11);compute();hubOpen({tab:'china'})");
  assert.equal(ev("opsChinaDemand('sha','home',S.day)"),1,'no duplicate legacy event');
  ev("for(const tab of ['access','book','dates','goals','offer'])desk('cnPage',{tab});desk('cnPage',{tab:'access'})");
  ev("desk('cnTransit',{city:'sha',net:'ctc',tier:1,setup:0})");
  assert.equal(ev('S.transit.length'),0);
  ev("for(const net of ['ctc','cun','cmb','cn2'])desk('cnTransit',{city:'sha',net,tier:1,setup:PORT[1].setup})");
  assert.equal(ev("ocnLines(ocnAccess('sha',R))"),3);
  ev("desk('cnPremium',{city:'sha',net:'cn2',next:true,fee:0});desk('cnPrefer',{city:'sha',net:'cn2',v:'high'})");
  assert.ok(ev("premOn(S.transit[3])&&S.transit[3].pref==='high'"));
  assert.ok(ev("ocnTransitLoss(true,false,'cn2')<gfwLoss(false,false,'cn2')"));
  ev("S.transit[0].down=S.day+5;compute()");
  assert.equal(ev("ocnLines(ocnAccess('sha',R))"),2,'down port is excluded');
});

test('A province has one real circuit, no international fallback, and no payment on failure',t=>{
  const ev=mainland(t,'global',true);
  ev("join('gzh','sha');join('gzh','hkg');join('hkg','sha');join('szx','sha');compute()");
  assert.ok(ev("order('gzh','sha')"));
  assert.equal(ev("order('szx','sha')"),false,'same market');
  ev('compute()');
  assert.equal(ev('R.l2.cngzh'),40);
  assert.equal(ev('R.load.gzhsha'),40);
  assert.ok(ev('R.hubMoney.china.income>0&&S.biz.length===0'));
  ev("S.links[0].cut=20;compute()");
  assert.equal(ev('R.l2.cngzh||0'),0);
  assert.ok(ev("R.hubMoney.china.income===0&&ocnSettle(S.hub.cn.deals[0],R).credit>0"));
  ev("S.links[0].cut=0;S.hub.cn.deals[0].renew=true;S.day=89;Object.assign(S.hub.cn.deals[0],{days:89,score:89});step(1)");
  assert.ok(ev("S.hub.cn.deals[0].start===90&&S.hub.cn.history[0].renew&&S.hub.cn.trust.gzh===1"));
  ev("const s=JSON.parse(JSON.stringify(S));const x=s.hub.cn.deals[0];s.hub.cn.deals.push({...x,a:'szx'},{...x,b:'hkg'},{...x,g:1e8,a:'sha'},null);S=sanitize(s);compute()");
  assert.equal(ev('S.hub.cn.deals.length'),1);
  assert.ok(ev("R.hubMoney.china.income>0&&S.hub.cn.deals[0].a==='gzh'"));
});

test('Cloud entry requires the partner, launched service, live local region and free slots',t=>{
  const ev=mainland(t,'hyper');
  assert.ok(ev("['cgo','ctu','gzh'].every(c=>!hsSite(c))"));
  ev("S.lvl=6;hubOpen({tab:'china'});desk('cnLicence')");
  assert.equal(ev("S.cnLic.state"),'none');
  ev("S.lvl=7;desk('cnLicence')");
  assert.equal(ev("S.cnLic.state"),'pending');
  ev("S.cnLic.ready=S.day+1;closeModal();dayTick()");
  assert.ok(ev("['cgo','ctu','gzh'].every(c=>hsSite(c)&&!cnPark(CITY[c])&&hsGrid(c)>0)"));
  ev("S.rules.mods.push('compact')");
  assert.ok(ev("compactOn()&&['cgo','ctu','gzh'].every(c=>ocnSites().includes(c)&&ocnTargets('sha',false).includes(c))"));
  assert.ok(ev("!ocnPoolOpen()&&ocnStages(R)[1][2]===1"),'metro track without campuses');
  ev("S.rules.mods.pop();join('sha','zhy');ACT.buyTransit({city:'sha',net:'ctc',tier:2});ACT.hsRegion({city:'zhy'});S.hs.rg.zhy.ready=0;compute()");
  assert.equal(ev("order('sha','zhy',40,true)"),false);
  ev("opsChinaAct('cnLaunch',{cost:hsLic('CN')});compute()");
  assert.ok(ev("order('sha','zhy',40,true)"));
  ev('compute()');
  assert.equal(ev("hsSlotsUsed('zhy')"),1);
  assert.ok(ev("ocnSettle(S.hub.cn.deals[0],R).quality<.5"),'an overloaded front door reduces cloud credit');
  ev("S.links[0].tier=5;ACT.buyTransit({city:'sha',net:'ctc',tier:4});compute()");
  assert.ok(ev("opsDelivered(R,'cnsha')===1&&R.hubMoney.china.income===Math.round(.65*ocnTerms(S.hub.cn.deals[0]).gross)"));
  ev("S.hs.rg.zhy.ready=100;compute()");
  assert.equal(ev("R.hubMoney.china.income"),0);
  ev("S.hs.rg.zhy.ready=0;compute();opsChinaAct('cnEnd',{a:'sha',start:S.day})");
  assert.equal(ev("hsSlotsUsed('zhy')"),1);
  ev("opsChinaAct('cnEnd',{a:'sha',start:S.day});compute()");
  assert.equal(ev("hsSlotsUsed('zhy')"),0);
  ev("join('sha','cgo');ACT.hsRegion({city:'cgo'});S.hs.rg.cgo.ready=0;compute();ocnView().job='train'");
  assert.ok(ev("order('sha','cgo',200)"));
  assert.equal(ev("hsSlotsUsed('cgo')"),2,'training reserves twice the compute slots');
});

test('Boutique latency is measured and a failed day resets only the active career stage',t=>{
  const ev=mainland(t,'boutique');
  ev("join('sha','hgh');join('hgh','nkg');join('nkg','sha');compute();opsChinaAct('cnTrack');");
  assert.ok(ev("order('sha','hgh')&&order('hgh','nkg')&&order('nkg','sha')"));
  ev('step(4)');
  assert.ok(ev("S.hub.cn.track.level===1&&S.hub.cn.track.held===3"));
  ev("S.links.forEach(l=>l.km+=3000);step(1)");
  assert.ok(ev("S.hub.cn.track.level===1&&S.hub.cn.track.held===0&&ocnSettle(S.hub.cn.deals[0],R).quality<.98"));
  ev("S.links.forEach(l=>l.km-=3000);step(28);S=sanitize(JSON.parse(JSON.stringify(S)));compute()");
  assert.ok(ev("S.hub.cn.track.finish===33&&S.hub.cn.track.level===3&&Math.round(100*ocnDiscount())===15"));
  assert.equal(ev('!!S.won'),false);
});

test('Cable broker earns the glass bonus only with a live, adequately lit owned span',t=>{
  const ev=mainland(t,'broker');
  ev("join('sha','hgh',true);compute();opsChinaAct('cnTrack')");
  assert.ok(ev("order('sha','hgh',200)"));
  ev('step(8)');
  assert.ok(ev("R.hubMoney.china.income===Math.round(ocnTerms(S.hub.cn.deals[0]).gross*1.3)&&S.hub.cn.track.level===2"));
  ev("S.links[0].standby=true;join('sha','hgh');S.links[1].id='lease';compute()");
  assert.ok(ev("ocnOwnShare(S.hub.cn.deals[0],R)===0&&R.hubMoney.china.income===ocnTerms(S.hub.cn.deals[0]).gross"),'a standby span does not earn a glass premium');
  ev("S.links[1].tier=1;compute()");
  assert.ok(ev("ocnOwnShare(S.hub.cn.deals[0],R)===.5&&R.hubMoney.china.income===Math.round(1.15*ocnTerms(S.hub.cn.deals[0]).gross)"),'half the traffic earns half the premium');
  ev("S.links.pop();S.links[0].own=false;compute()");
  assert.ok(ev("R.hubMoney.china.income===ocnTerms(S.hub.cn.deals[0]).gross"));
});

test('Zhengzhou, Chengdu and Guangzhou offer AI training and latency-sensitive inference alongside westbound work',t=>{
  const ev=mainland(t);
  assert.ok(ev("CITY.cgo.P===2000&&['cgo','ctu','gzh'].every(c=>MEGA.some(m=>m.c===c&&m.w===2)&&ocnMaxG(c)===800)"));
  assert.ok(ev("ocnSiteIndex('zhy')<ocnSiteIndex('cgo')&&ocnTargets('cgo',true).includes('zhy')"));
  assert.ok(ev("opsChinaDemand('cgo','game',dayOf(4,6,8))>1&&opsChinaDemand('cgo','ai',dayOf(4,4,18))===1.75"));
  ev("S.day=dayOf(4,4,18);join('cgo','pek');S.links[0].tier=5;compute();hubOpen({tab:'china'});desk('cnOrigin',{v:'cgo'});desk('cnHost',{v:'pek'});desk('cnSize',{v:'800'});desk('cnJob',{v:'train'})");
  assert.equal(ev("ocnView().job"),'train');
  ev("window.ticket=ocnStamp(ocnDraft(ocnView()));desk('cnJob',{v:'infer'});desk('cnSign',{ticket})");
  assert.equal(ev("S.hub.cn.deals.length"),0,'cannot sign stale training terms');
  assert.ok(ev("ocnTerms(ocnDraft(ocnView())).ms===12&&ocnKindOf(ocnDraft(ocnView()))==='office'"));
  ev("desk('cnJob',{v:'train'});desk('cnSign',{ticket})");
  assert.equal(ev("R.hubBw.cncgo"),1400);
  assert.equal(ev('R.load.cgopek'),1400);
  ev("S=sanitize(JSON.parse(JSON.stringify(S)));compute()");
  assert.ok(ev("S.hub.cn.deals[0].job==='train'&&R.load.cgopek===1400"));
});

test('retiring a POP suspends service and preserves contract costs across reloads',t=>{
  const ev=mainland(t,'global',true);
  ev("join('gzh','sha');compute()");
  assert.ok(ev("order('gzh','sha',200)"));
  ev("decommission(['gzh']);compute()");
  const cost=ev('R.hubMoney.china.cost');
  assert.ok(cost>0);
  ev("S=migrate(JSON.parse(JSON.stringify(S)));compute();hubOpen({tab:'china'});desk('cnPage',{tab:'book'})");
  assert.equal(ev("S.hub.cn.deals.length"),1);
  assert.equal(ev("R.hubMoney.china.income"),0);
  assert.equal(ev("R.hubMoney.china.cost"),cost);
});
