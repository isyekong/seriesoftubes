const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function setup(t){
  const h=load({seed:58,lang:'zh'}),{ev,dom}=h;
  t.after(()=>{dom.window.close();assert.deepEqual(h.errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e9;S.day=400;S.lvl=21;S.nextFail=S.nextEvent=1e9;
    S.home='fra';S.biz=[];S.links=[];S.transit=[];S.pops={};S.caches=[];S.pni=[];S.ixp={};
    window.site=c=>S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    window.wire=(a,b,sub=false)=>{if(!S.pops[a])site(a);if(!S.pops[b])site(b);
      S.links.push({a,b,id:a+b,sub,kind:'wave',tier:4,km:kmBetween(a,b),mo:5000,ready:0,cut:0,trench:a+b});};
    window.carrier=(city,net='cog')=>S.transit.push({city,net,id:'t'+city,tier:5,down:0,hist:[]});
    wire('fra','par');wire('fra','ams');carrier('fra');carrier('par');compute();opsStart(true);compute();
    window.n=()=>S.hub.industry;
    window.tick=()=>{S.day++;compute();industryDay(R);compute();};
    window.reload=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute();};
    window.trust=net=>{txDeliverySettle(net,1,100,100);txDeliverySettle(net,1,100,100);};
    window.pact=()=>n().pacts[0];
    window.plan=(kind='exchange')=>industryQuote(Object.assign(industryView(),{a:'fra',net:'cog',b:'par',via:'ams',g:40,kind}));
    window.sign=q=>industryAct('industrySign',{ticket:q.ticket});
    window.exitPact=()=>({net:pact().net,start:pact().start,fee:industryPenalty(pact())});`);
  return ev;
}

test('A migrating enterprise moves real IP ingress with no duplicated demand or income',t=>{
  const ev=setup(t);
  ev(`n().firms=[{a:'fra',c:'fra',base:24,extra:6,since:0,moves:0}];
    n().sites.fra={score:.1,target:.1,days:0,moves:0,links:100,quality:.8};
    n().sites.par={score:.9,target:.9,days:390,moves:0,links:10000,quality:1};
    compute();window.before=R.demand;window.contract=JSON.stringify(industryTotals())`);
  assert.ok(ev("R.industry instanceof Float64Array&&R.industry[CIDX.fra]===30&&R.cityDem.fra>0&&R.cityDem.par===0"));
  ev("industryMigrate(n());compute()");
  assert.ok(ev("n().firms[0].c==='par'&&R.industry[CIDX.par]===30&&R.cityDem.fra===0&&Math.abs(before-R.demand)<.0001"));
  assert.ok(ev("n().log.length===1&&industryTotals().total===30&&industryTotals().growth===6&&R.hubMoney.industry.income>0"));
  ev("reload();industryMigrate(n());compute()");
  assert.ok(ev("n().log.length===1&&n().firms.length===1&&R.industry[CIDX.par]===30"));
  ev("S.transit=[];compute()");
  assert.equal(ev("R.hubMoney.industry.income"),0);
  assert.ok(ev("!industryZone('cgo','hkg')&&!industryZone('fra','par',{charter:'hyper'})"));
});

test('Ten years of Jakarta landings, backbone and sustained delivery lead to a global hub. Neglect reverses it',t=>{
  const ev=setup(t);
  ev(`site('jkt');S.pops.jkt.bb={d:150};carrier('jkt');
    window.years=nYears=>{for(let i=0;i<52*nYears;i++){
      S.day+=7;
      if(!(i%13))compute();
      industryWeek(n(),R);
      if(i%13===12){industryAdd(n(),R,i%52===51);industryMigrate(n());}
    }};
    years(10);window.control=industryRank('jkt');
    for(const c of ['sin','per','hkg','tok','bom'])wire('jkt',c,true);
    years(10);compute()`);
  assert.ok(ev("control===0&&industryRank('jkt')===3&&industryLocation('jkt').days>=3650-20"));
  assert.ok(ev("n().firms.some(x=>x.a==='jkt'&&x.extra>0)&&industryTotals().growth>0"));
  ev("S.links=S.links.filter(l=>l.a!=='jkt');years(6)");
  assert.equal(ev("industryRank('jkt')"),0);
});

test('Only established ASN relationships can exchange capacity. Counterpart waves cannot be resold',t=>{
  const ev=setup(t);
  assert.ok(ev("plan().reason&&!sign(plan())"));
  ev("trust('cog');window.q=plan();window.free=omRoutes().get('ams|fra').stock;window.before=S.cash");
  assert.ok(ev("q.x&&sign(q)&&!sign(q)&&S.cash===before-q.fee"));
  ev("compute()");
  assert.ok(ev("R.hubBw[industryId(pact())]===40&&omRoutes().get('fra|par').sold===40&&opsMarketSupply(S.links[1])===0"));
  ev("tick();reload()");
  assert.ok(ev("opsMarketSupply(S.links[1])===40&&omRoutes().get('ams|fra').stock===free&&omRoutes().get('ams|fra').cap===free+40"));
  ev("window.exit=exitPact();window.balance=S.cash");
  assert.ok(ev("!industryAct('industryExit',{...exit,fee:0})&&industryAct('industryExit',exit)&&!industryAct('industryExit',exit)"));
  ev("compute()");
  assert.ok(ev("S.cash===balance-exit.fee&&!opsMarketSupply(S.links[1])&&omRoutes().get('fra|par').sold===0&&!industryTrusted('cog')"));
});

test('Long-term commitments require actual delivery, stop on expiry and cannot consume phantom capacity',t=>{
  const ev=setup(t);
  ev("trust('cog');window.q=plan('term');window.html=industryPanel('fra')");
  assert.ok(ev("html.includes('industrySign')&&sign(q)"));
  ev("tick()");
  assert.ok(ev("pact().until===q.x.start+1096&&R.hubMoney.industry.income>0&&R.load.frapar>=40"));
  ev("S.links[0].cut=S.day+10;tick()");
  assert.equal(ev("R.hubMoney.industry.income"),0);
  ev("S.day=pact().until-1;tick()");
  assert.ok(ev("!pact()&&!industryFlows().length&&!industryBook().length"));
});

test('Mutual restoration keeps standby stock separate and exercises only against a real outage',t=>{
  const ev=setup(t);
  ev("trust('cog')");
  assert.ok(ev("sign(plan('backup'))"));
  ev("tick()");
  assert.ok(ev("!industryFlows().length&&omRoutes().get('fra|par').sold===40&&!opsMarketSupply(S.links[1])"));
  ev("S.links[0].cut=S.day+3;tick()");
  assert.ok(ev("pact().surge&&industryFlows().length===1&&opsMarketSupply(S.links[1])===40"));
  ev("tick();tick()");
  assert.ok(ev("!pact().surge&&!opsMarketSupply(S.links[1])"));
});

test('Disabled operations have no synthetic business demand or fee, and growth survives a restart',t=>{
  const ev=setup(t);
  ev(`n().firms=[{a:'fra',c:'fra',base:20,extra:4,since:1,moves:0}];reload();
    window.n1=industryTotals().total;window.live=S.hub;S.hub=null;compute()`);
  assert.ok(ev("n1===24&&!R.industry&&!R.hubMoney&&R.demand===0"));
});

test('Exclusive interconnect bills observed PNI traffic and prevents conflicting local deals',t=>{
  const ev=setup(t);
  ev(`S.pni=[{id:'pn',city:'fra',net:'nfx',tier:2,ready:0}];S.pops.fra.bb={d:500};compute();
    trust('nfx');trust('cog');Object.assign(industryView(),{a:'fra',net:'nfx',kind:'exclusive',g:10});`);
  assert.ok(ev("sign(industryQuote(industryView()))"));
  ev("compute()");
  assert.ok(ev("R.usePni.pn>0&&R.hubMoney.industry.income>0&&!plan('strategic').x"));
  ev("S.pni=[];compute()");
  assert.equal(ev("R.hubMoney.industry.income"),0);
});

test('Shared facilities require local service. Sea ventures increase the consortium’s financing share',t=>{
  const ev=setup(t);
  ev("trust('cog');S.pops.fra.bb={d:300};compute()");
  assert.ok(ev("sign(plan('colo'))"));
  ev("compute()");
  assert.ok(ev("R.hubMoney.industry.income>0&&R.hubMoney.industry.income<=popMo('fra')*.4+.5"));
  ev("S.transit=S.transit.filter(t=>t.city!=='fra');compute()");
  assert.equal(ev("R.hubMoney.industry.income"),0);
  ev(`site('nyc');carrier('nyc','att');trust('att');compute();
    Object.assign(industryView(),{a:'nyc',net:'att',kind:'sea',g:10});`);
  assert.ok(ev("sign(industryQuote(industryView()))&&industrySeaPartner('nyc')==='att'&&oceanPartner({lands:['nyc','lon']}).share===.25"));
  ev("industrySeaRfs({id:'sea',partner:'att',lands:['nyc','lon'],share:.25});reload()");
  assert.equal(ev("industryPartner('att').sea"),1);
});

test('A strategic route consumes firm stock and can only be signed once per ASN',t=>{
  const ev=setup(t);
  ev("trust('cog');window.q=plan('strategic')");
  assert.ok(ev("sign(q)&&!sign(q)"));
  ev("tick()");
  assert.ok(ev("R.load.frapar>=40&&pact().support&&industryPartner('cog').days===1"));
  ev("reload();industryDay(R)");
  assert.equal(ev("pact().days"),1);
});
