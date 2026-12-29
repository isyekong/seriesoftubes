const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
const { lit } = require('../scripts/lib/js-literal');

function region(t,role='global'){
  const h=load({lang:'zh'});
  t.after(()=>{ h.dom.window.close();assert.deepEqual(h.errors,[]); });
  const ev=h.ev;
  ev(`UI.tco=${lit(role)};UI.startCity=${lit(role==='hyper'?'fra':'sha')};ACT.start({});
    closeModal();S.cash=1e9;S.nextFail=S.nextEvent=1e6;S.lvl=8;
    opsStart(true);
    window.wire=(a,b,tier=5,glass=false)=>{
      for(const city of [a,b]){if(!S.pops[city])ACT.buildPop({city});S.pops[city].rgen=RG_TOP;}
      const link={a,b,id:a+b,day:0,cut:0,ready:0,mo:1,trench:a+b,km:kmBetween(a,b)};
      S.links.push(glass?{...link,kind:'df',sys:'lite',ch:['zr4'],pairs:1,own:true}:{...link,kind:'wave',tier});
    };
    window.sign=(a,b,job='local',g=40,via='',west=false)=>{
      const v=ocnView();Object.assign(v,{a,b,g,via,job,west});
      return opsChinaAct('cnSign',{ticket:ocnStamp(ocnDraft(v))});
    };
    window.tickCN=()=>{S.day++;compute();opsChinaDay(R);};
    window.cnOrder=()=>S.hub.cn.deals[0];
    window.cnBill=()=>ocnSettle(cnOrder(),R);
    window.reopen=()=>{S=sanitize(JSON.parse(JSON.stringify(S)));compute();};
    compute();`);
  assert.equal(ev('charter()'),role);
  return ev;
}

test('31 markets share volume across cities, sectors and years without POP multiplication',t=>{
  const ev=region(t);
  assert.ok(ev(`OCN_REGIONS.length===31&&OCN_REGIONS.every(p=>p.cities.every(c=>{
    const m=ocnProfile(c);return m.id===p.id&&NET[m.net]&&m.rate>0&&m.gate>0&&m.pool>=40&&
      m.growth>1&&ocnProfile(c,365).pool>m.pool&&m.pool===ocnProfile(p.id).pool;
  }))`));
  ev("window.available=ocnProvinceRoom('szx');wire('gzh','sha');wire('szx','sha');compute()");
  assert.ok(ev("ocnProvinceRoom('gzh')===available&&sign('gzh','sha','cdn',200)"));
  assert.ok(ev("ocnProvinceRoom('szx')===available-200&&!sign('szx','sha','game',200)"));
  ev("S.hub.cnTrade.deals.push({a:'szx',net:'cer',b:'sha',g:40,start:S.day})");
  assert.equal(ev("ocnProvinceRoom('gzh')"),ev('available-240'));
});

test('seven cost components cover seven workloads, remote compute wins only for suitable loads',t=>{
  const ev=region(t);
  ev(`window.plan={a:'cgo',b:'zhy',g:200,start:S.day,west:true};
    window.tco=job=>{const x={...plan,job};return [ocnTotal(ocnCost(x,x.a,0)),ocnTerms(x).cost];};`);
  assert.ok(ev(`OCN_JOBS.length===7&&OCN_JOBS.every(job=>{
    const m=ocnTerms({...plan,job});
    return Object.keys(m.items).length===7&&Object.values(m.items).every(z=>z>0)&&m.cost===ocnTotal(m.items);
  })`));
  assert.ok(ev("tco('train')[0]>tco('train')[1]&&tco('infer')[0]<tco('infer')[1]"));
  assert.ok(ev("tco('finance')[0]<tco('finance')[1]"));
});

test('Zhengzhou, Chengdu and Guangzhou retain first-tier AI orders. Compute week pays for delivered demand',t=>{
  const ev=region(t);
  assert.ok(ev(`['cgo','ctu','gzh'].every((c,i)=>CITY[c].P===[2000,1650,2300][i]&&
    MEGA.some(m=>m.c===c&&m.w===2)&&ocnMaxG(c)===800&&own(HS_SITES,c))`));
  ev(`window.events=opsChinaCalendar();window.week=events.find(e=>e.key==='aiforum');
    S.day=week.from-1;wire('cgo','zhy');compute();`);
  assert.ok(ev("new Set(events.map(e=>e.key)).size===10&&events.every(e=>e.focus.length>0)"));
  assert.ok(ev("sign('cgo','zhy','train',200,'',true)"));
  ev("tickCN()");
  assert.equal(ev("R.hubBw.cncgo"),350);
  assert.ok(ev("cnBill().carried===350&&cnBill().extra>0&&R.hubMoney.china.income===cnBill().income"));
  ev("opsChinaDay(R);reopen();opsChinaDay(R)");
  assert.ok(ev("cnOrder().days===1&&S.hub.cn.events[0].days===1&&S.hub.cn.events[0].served===350"));
  ev('while(S.day<week.through)tickCN()');
  assert.ok(ev("S.hub.cn.trust.cgo===1&&S.hub.cn.west===350&&S.hub.cn.events[0].bonus>0"));
  ev('reopen()');
  assert.ok(ev("S.hub.cn.events[0].lost===0&&cnOrder().job==='train'&&cnOrder().west"));
});

test('Chinese compute week has an opportunity cost on undersized circuits',t=>{
  const ev=region(t);
  ev(`window.week=opsChinaCalendar().find(e=>e.key==='aiforum');
    S.day=week.from-1;wire('cgo','zhy',1);S.hub.cn.trust.cgo=1;compute();`);
  assert.ok(ev("sign('cgo','zhy','train',200,'',true)"));
  ev('while(S.day<week.through)tickCN()');
  assert.ok(ev("S.hub.cn.events[0].lost>0&&!S.hub.cn.events[0].bonus&&!S.hub.cn.trust.cgo"));
  assert.ok(ev("cnBill().credit>0&&cnBill().quality<.98"));
});

test('Zhengzhou relay charges once for the weaker leg, survives reload and can be repaired',t=>{
  const ev=region(t);
  ev("wire('sha','cgo');wire('cgo','wuh');compute();opsChinaAct('cnOrigin',{v:'sha'});opsChinaAct('cnCampus',{city:'sha'})");
  assert.ok(ev("ocnCampusPanel('sha').includes('cnSign')"));
  assert.ok(ev("sign('sha','wuh','cdn',200,'cgo')"));
  ev("tickCN();reopen()");
  assert.ok(ev("cnOrder().via==='cgo'&&R.load.shacgo===R.load.cgowuh&&R.l2.cnsha===R.l2.cnshaV"));
  assert.equal(ev("R.hubMoney.china.income"),ev("cnBill().income"));
  ev("S.links[1].cut=30;tickCN()");
  assert.ok(ev("cnBill().carried===0&&R.hubMoney.china.income===0&&R.hubMoney.china.cost>0"));
  ev(`wire('sha','wuh');compute();
    window.before=S.cash;window.x=cnOrder();window.fix=ocnMoveOptions(x).find(z=>z.b==='wuh');
    window.ticket={a:x.a,start:x.start,ticket:ocnMoveTicket(x,fix)};
  `);
  assert.ok(ev("opsChinaAct('cnMove',ticket)&&!opsChinaAct('cnMove',ticket)"));
  ev("compute()");
  assert.ok(ev("!x.via&&x.days===2&&cnBill().quality===1&&before-S.cash===ocnMoveFee(x)"));
  assert.ok(ev("!sign('cgo','wuh','cdn',40,'hkg')"));
});

test('Zhengzhou inference bills one host, targets 12 ms, and accounts for measured jitter',t=>{
  const ev=region(t,'boutique');
  ev("wire('cgo','wuh',3);compute()");
  assert.ok(ev("sign('cgo','wuh','infer',200)"));
  ev("tickCN()");
  assert.ok(ev("ocnHostSite(cnOrder())==='cgo'&&ocnTerms(cnOrder()).ms===12&&cnBill().quality>=.98"));
  ev("S.links[0].km+=3500;tickCN()");
  assert.ok(ev("cnBill().ms>12&&cnBill().quality<.98"));
  ev("S.links[0].km-=3500;S.links[0].tier=1;tickCN()");
  assert.ok(ev("cnBill().jitter>0&&cnBill().quality<.98"));
});

for(const role of ['global','boutique','broker','hyper'])test(role+' regional SLA can recover and renew without resetting past failures',t=>{
  const ev=region(t,role);
  if(role==='hyper')ev(`opsChinaAct('cnLicence');S.cnLic.ready=S.day+1;dayTick()`);
  ev(`wire('sha','cgo',5,broker());compute();`);
  if(role==='hyper')ev(`ACT.buyTransit({city:'sha',net:'ctc',tier:5});ACT.hsRegion({city:'cgo'});
    S.hs.rg.cgo.ready=0;compute();opsChinaAct('cnLaunch',{cost:hsLic('CN')});compute();`);
  assert.ok(ev("sign('sha','cgo','train',40)"));
  ev("cnOrder().renew=true;tickCN()");
  if(role==='hyper')assert.ok(ev("hsSlotsUsed('cgo')===2&&ocnTerms(cnOrder()).share===.35"));
  if(role==='broker')assert.equal(ev("ocnOwnShare(cnOrder(),R)"),1);
  ev("S.links.find(l=>l.id==='shacgo').cut=S.day+2;tickCN()");
  assert.equal(ev("cnBill().income"),0);
  ev("tickCN();reopen()");
  assert.ok(ev("cnBill().quality>=.98&&cnOrder().days===3&&ocnScore(cnOrder())<1"));
  ev("while(S.day<cnOrder().start+89)tickCN();tickCN()");
  assert.ok(ev("S.hub.cn.history[0].renew&&cnOrder().job==='train'&&cnOrder().days===0&&opsPolicy().rent>0"));
});
