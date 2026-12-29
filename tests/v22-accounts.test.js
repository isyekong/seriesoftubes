const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function office(t){
  const g=load({seed:48}),{ev,dom}=g;
  t.after(()=>{dom.window.close();assert.deepEqual(g.errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e9;S.lvl=9;S.nextFail=S.nextEvent=1e9;
    ACT.buildPop({city:'par'});closeModal();S.rules.chaos='none';
    for(const c of ['fra','par'])S.pops[c].rgen=RG_TOP;
    window.owned=(id,o={})=>({a:'par',b:'fra',id,kind:'wave',tier:3,day:1,ready:0,km:475,cut:0,trench:id,mo:4000,...o});
    S.links=[owned('fp')];S.biz=[{type:'l2vpn',id:'cx',bw:90,rate:300,name:'Wired <b>Co</b>',city:'fra',city2:'par',reqs:[],mood:80,since:0,day:0,route:'normal'}];
    S.day=20;opsStart(false);compute();
    window.reconciles=()=>{
      const a=empireAccounting(),sum=k=>a.list.reduce((n,x)=>n+x[k],0);
      return a.rev===R.revMo&&a.cost===R.costMo&&sum('rev')===a.rev&&sum('cost')===a.cost&&
        Math.abs(sum('direct')+sum('allocatedRev')-R.revMo)<1e-5&&Math.abs(sum('directCost')+sum('allocated')-R.costMo)<1e-5&&
        a.list.every(x=>Number.isFinite(x.net)&&x.allocated>=-1e-5&&x.direct>=0&&x.idle>=0&&x.idle<=1);
    };`);
  return ev;
}
test('Undoing a PNI removal keeps later construction and its replay frame',t=>{
  const ev=office(t);
  // Settle the hand-built network’s goals and follow-on badges before offering Undo.
  ev(`after();after();S.pni.push({id:'p1',city:'fra',net:'ggl',tier:1,ready:0,n:1});after();
    window.historyOf=()=>journalAt(S.journal,S.journal.frames.length-1);
    window.before=JSON.stringify(S.journal);
    ACT.cancelPni({id:'p1'});`);
  assert.ok(ev("!!UI.undo&&historyOf().cities.get('fra')[4]===0"));
  ev('ACT.undo()');
  assert.ok(ev("before===JSON.stringify(S.journal)&&historyOf().cities.get('fra')[4]===1"));
  ev(`ACT.cancelPni({id:'p1'});S.links.push(owned('cross'));after();
    window.extra=S.journal.frames.at(-1);ACT.undo();`);
  assert.ok(ev("S.journal.frames.includes(extra)&&historyOf().links.has('cross')&&historyOf().cities.get('fra')[4]===1"));
});
test('City and span accounts reconcile after allocation, parallel links, outages and reload',t=>{
  const ev=office(t);
  assert.ok(ev('reconciles()'));
  assert.ok(ev(`window.asset=empireAccounting().lines.fp;asset.direct===R.rev.business&&asset.direct>0&&asset.load===90&&
    asset.months>0&&asset.value>0&&asset.age===19&&asset.customers.length===1&&asset.use===asset.load/capOf(S.links[0])`));
  ev("S.links.push(owned('df',{kind:'df',sys:'roadm',own:true,mo:0,ch:['zr4'],pairs:1}));S.loans=[];compute()");
  assert.ok(ev("reconciles()&&empireAccounting().lines.df.value>60000&&empireAccounting().lines.fp!==empireAccounting().lines.df"));
  ev('S.links[0].cut=99;compute()');
  assert.ok(ev("reconciles()&&empireAccounting().lines.fp.load===0&&empireAccounting().lines.fp.direct===0&&empireAccounting().lines.df.direct>0"));
  ev('S=JSON.parse(JSON.stringify(S));sanitize(S);compute()');
  assert.ok(ev("reconciles()&&empireAccounting().list.length===Object.keys(S.pops).length+S.links.length"));
});
test('Impact counts delivered services once, ranks against measured competitors and cannot be farmed by empty POPs',t=>{
  const ev=office(t);
  assert.ok(ev('window.first=empireImpact();first.global.n===90&&first.global.d>first.global.n&&first.global.rank>1&&first.regions.EU.n===90'));
  assert.ok(ev('first.cities.fra.n===45&&first.cities.par.n===45&&first.global.rivals.length>0&&first.global.share===90/first.global.d'));
  ev("ACT.buildPop({city:'ams'});closeModal();compute();window.second=empireImpact()");
  assert.ok(ev("first!==second&&second===empireImpact()&&second.global.share===first.global.share&&second.cities.ams.n===0"));
  ev(`window.peers=opsCompetitors('fra','par');S.hub.market.history=[{q:omQ(S.day)-1,rows:[{
    k:'fra|par',ids:peers.map(p=>p.id),units:peers.map(()=>100)}]}];compute();window.auction=empireImpact()`);
  assert.ok(ev("auction.global.orders===peers.length*100&&auction.global.share<second.global.share&&auction.cities.fra.orders===peers.length*50"));
  ev("S.links[0].cut=100;compute()");
  assert.ok(ev("empireImpact().global.n===0&&empireImpact().global.share===0"));
});
test('Detached removal reroutes for both a city and an individual span and leaves the live game untouched',t=>{
  const ev=office(t);
  ev("window.save=JSON.stringify(S);window.live=R;window.before=RW.gen;window.one=empireRemoval(null,'fp');window.site=empireRemoval('par')");
  assert.ok(ev("one.before===90&&one.after===0&&one.rev===-27000&&one.cost<0&&one.net<0"));
  assert.ok(ev("site.after===0&&site.fee>0&&site.cost<one.cost&&R===live&&save===JSON.stringify(S)&&RW.gen===before"));
  ev("S.links.push(owned('spare'));compute();window.backup=empireRemoval(null,'fp')");
  assert.ok(ev("backup.after===90&&backup.rev===0&&backup.cost===-4000&&backup.net===4000&&backup.affected[0].id==='spare'"));
  assert.equal(ev("empireRemoval(null,'not-a-line')"),null);
});
test('Report and side sheet drill into the chosen asset, escape customer text and dispatch a preview',t=>{
  const ev=office(t);
  assert.ok(ev("empireLedgerPanel().includes('hubPanel')"));
  ev("ACT.hubPanel({id:'fp',part:'ledger'})");
  assert.ok(ev(`hubPanelTab()==='ledger'&&$('panelBody').querySelector('[data-act="empireTrial"]')&&
    $('panelBody').innerHTML.includes('&lt;b&gt;Co&lt;/b&gt;')`));
  ev("ACT.empireTrial({id:'fp'})");
  assert.ok(ev("UI.hubDrawer.trial?.id==='fp'"));
  ev("S.day++;compute();renderPanel()");
  assert.ok(ev("UI.hubDrawer.trial.day===S.day-1&&$('panelBody').textContent.includes(dateStr(S.day-1))"));
  ev("ACT.hubPanel({city:'fra',part:'ledger'});ACT.empireTrial({city:'fra'})");
  assert.ok(ev("UI.hubDrawer.trial?.city==='fra'&&UI.tab==='cust'"));
});
test('IP customers contribute once and the traced spans earn their share in the worker and on the page',t=>{
  const ev=office(t);
  ev(`S.biz=[];S.caches=[];S.ixp={};S.pni=[];
    S.transit=[{city:'par',net:'cog',id:'tx',tier:3,hist:[]}];
    omBook().push({id:'mktCvideo',side:'client',k:'fra|par',t:'video',net:'nfx',cities:['fra','par'],cityPool:[100,0],
      g:25,rate:100,until:80,lat:0,unit:1,quality:0,days:0});
    compute();window.invoice=empireAccounting().lines.fp;`);
  assert.ok(ev("R.served>0&&Math.abs(empireImpact().global.n-R.served)<.00001&&R.hubMoney.market.income>0"));
  assert.ok(ev('invoice.transport>0&&invoice.allocatedRev>=invoice.transport-.00001&&invoice.customers.includes(netName("nfx"))&&reconciles()'));
  ev("{const {o,p}=rwPack(R);R=rwUnpack(o,p)}");
  assert.ok(ev("reconciles()&&Math.abs(empireAccounting().lines.fp.transport-invoice.transport)<.0001"));
});
test('Active submarine waves without city2 still count both endpoints, but no idle or cut spectrum contributes',t=>{
  const ev=office(t);
  ev(`S.links=[owned('df',{kind:'df',sub:true,sys:'roadm',own:true,mo:0,ch:['tp16'],pairs:1})];
    S.biz=[{type:'mwave',link:'df',id:'carrier',name:'Wave',slots:2,g:100,bw:1,city:'fra',rate:1000,reqs:[]}];
    compute();`);
  assert.ok(ev("reconciles()&&empireImpact().global.n===200&&empireService(R).par===100&&empireAccounting().lines.df.direct===1000"));
  ev("S.links[0].cut=S.day+1;compute()");
  assert.ok(ev("empireImpact().global.n===0&&empireAccounting().lines.df.direct===0&&reconciles()"));
});
