#!/usr/bin/env node
// Long-running balance check; optionally run one career in isolation:
// node scripts/ops-career.js broker 30
// node scripts/ops-career.js all 30
// node scripts/ops-career.js broker 30 --remarket
const assert=require('node:assert/strict');
const {open,routes}=require('./lib/empire-run');
const years=Number(process.argv[3]||20);
assert.ok(Number.isInteger(years)&&years>=1&&years<=30);
function run(k){
  const remarket=k==='broker'&&process.argv.includes('--remarket');
  const {ev,dom,errors}=open(k,remarket);
  const stamp=performance.now();
  try{
    const rows=[];
    for(let year=1;year<=years;year++){
      ev(`while(S.day+1<yearStart(${year}+1))advance()`);
      const a=JSON.parse(ev(`JSON.stringify(empirePublic(${year})[0])`));
      const cash=ev('Math.round(S.cash)');
      assert.equal(a.y,year);
      assert.equal(a.k,k);
      assert.equal(a.days,ev(`yearStart(${year}+1)-yearStart(${year})`)-(year===1?1:0));
      assert.ok(Math.abs(a.rev-a.cost-a.months.reduce((x,y)=>x+y,0))<=7);
      assert.ok(a.good<=a.days&&a.days>=364&&a.peak>=0&&a.rev>=0&&a.cost>=0);
      assert.ok(a.share===null||a.share>=0&&a.share<=1);
      assert.ok(ev('Object.values(R.load).every(x=>Number.isFinite(x)&&x>=0)'));
      assert.ok(ev('Math.abs(Object.values(R.hubMoney).reduce((n,x)=>n+x.income,0)-R.rev.hub)<1e-5'));
      if(year%5===0){
        const before=ev('JSON.stringify([S.cash,S.hub.empire.won,empirePublic(cal(S.day).y,true)])');
        ev('S=migrate(JSON.parse(JSON.stringify(S)));compute();compute();');
        assert.equal(ev('JSON.stringify([S.cash,S.hub.empire.won,empirePublic(cal(S.day).y,true)])'),before);
      }
      const row={k,year,rev:a.rev,cost:a.cost,margin:a.rev-a.cost,cash,peak:a.peak,good:a.good,
        contracts:a.contracts,events:ev('S.hub.world.count'),outages:a.faults,share:a.share};
      rows.push(row);console.log(JSON.stringify(row));
    }
    const recap={k,years,days:ev('S.day'),bytes:ev('new Blob([JSON.stringify(S)]).size'),earned:ev('S.hub.empire.won[charter()]||0'),
      ...JSON.parse(ev('JSON.stringify(stats)')),ms:Math.round(performance.now()-stamp)};
    console.log(JSON.stringify(recap));
    assert.deepEqual(errors,[]);
    if(years>=20){
      assert.ok(recap.late<=2*(years-10),'late game should not require constant modal dismissal');
      assert.ok(recap.earned>0&&recap.earned>=365+269,'earn the award over two actual service years');
      assert.ok(rows.at(-1).events>rows[0].events);
      assert.ok(new Set(rows.map(a=>a.margin)).size>years*.7);
      assert.ok(rows.every(a=>a.cash<1e11));
      if(remarket)assert.ok(recap.sold>0);
    }
    return rows;
  }finally{dom.window.close();}
}
const runs=process.argv[2]&&process.argv[2]!=='all'?[run(process.argv[2])]:routes.map(run);
if(runs.length>1&&years>=20){
  // Report concentration explicitly. The highest turnover route need not
  // have the best margin and different objectives need different networks.
  const leaders=new Set();
  for(const key of ['peak','margin','rev','good','contracts']){
    const first=Array.from({length:years},(_,i)=>runs.map(r=>r[i]).sort((a,b)=>b[key]-a[key])[0].k);
    if(key==='margin')assert.ok(new Set(first).size>1,'one strategy has led every annual operating margin');
    for(const name of first)leaders.add(name);
    console.log(JSON.stringify({key,first}));
  }
  assert.equal(leaders.size,routes.length,'each route should lead in at least one observed outcome');
}
