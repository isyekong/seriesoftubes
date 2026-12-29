#!/usr/bin/env node
// Reproduce the seasonal comparison in one process, with the same seed and
// original pre-Operations save each time. No random faults in this control.
const {load}=require('../tests/harness');
const huge=require('../tests/fixtures/huge-network.json');
const old=require('../tests/fixtures/operations-14.json');
const assert=require('node:assert/strict');
function run(mode,speed,large){
  const fixture=large?huge:old,days=large?4:90;
  const saved=JSON.stringify(fixture);
  const {ev,dom,errors}=load({seed:5219});
  try{
    dom.window.source=saved;
    ev(`S=migrate(JSON.parse(window.source));if(${large})S.day=29;
      UI.started=true;UI.pitched=true;UI.speed=${speed};
      S.nextFail=S.nextEvent=1e9;S.rules.chaos='none';S.chartSet=true;S.rng=100042;closeModal();
      compute();${mode==='off'?'':'opsStart('+(mode==='strict')+');compute();'}
      if(!${large}&&opsOn()){
        const v=omRoutes().get('fra|par');
        const q=omFill(v,{t:'meter',g:30,rate:omQuote(v).spot});
        if(!q.g||!omPlace(v,q))throw Error('Benchmark contract refused');
        compute();
      }
      window.__reseed(5219);acc=0;`);
    const pops=ev('Object.keys(S.pops).length'),links=ev('S.links.length'),start=ev('S.day');
    if(large)assert.ok(pops>=150&&links>=600);
    const stats=[],times=[];
    for(let i=0;i<days;i++){
      const t=performance.now();
      ev(`UI.speed=${speed};for(let n=0;n<16/${speed};n++)runClock(DAY_MS/16)`);
      times.push(performance.now()-t);
      assert.equal(ev('S.day'),start+i+1);
      assert.equal(ev('!!UI.tickErr||S.lost'),false);
      assert.ok(ev('Number.isFinite(S.cash)&&Math.abs(Object.values(R.cost).reduce((a,b)=>a+b,0)-R.costMo)<1e-4'));
      assert.ok(ev('!S.hub||Math.abs(Object.values(R.hubMoney).reduce((n,x)=>n+x.income,0)-R.rev.hub)<1e-4'));
      assert.ok(ev('!S.hub||Object.values(S.hub.tide.ports).every(a=>a[0]===S.day&&a.length<=241&&(a.length-1)%8===0)'));
      stats.push(ev('JSON.stringify([S.day,S.cash,R.demand,R.served,R.revMo,R.costMo,R.p95,S.hub?.market.period])'));
    }
    assert.deepEqual(errors,[]);
    const raw=ev('JSON.stringify(S)'),size=Buffer.byteLength(raw);
    const cash=ev('S.cash');
    ev('S=migrate(JSON.parse(JSON.stringify(S)));compute();compute()');
    assert.equal(ev('S.cash'),cash);
    const peak=Math.max(...times),mean=times.reduce((n,x)=>n+x,0)/days;
    const ms=n=>+n.toFixed(2);
    const summary={mode,speed,days,pops,links,bytes:size,meanMs:ms(mean),maxMs:ms(peak),p95Ms:ms(times.sort((a,b)=>a-b)[Math.ceil(days*.95)-1]),net:Math.round(cash-fixture.cash)};
    console.log(JSON.stringify(summary));
    return stats;
  } finally {dom.window.close();}
}
for(const large of [false,true])for(const mode of ['off','relaxed','strict']){
  const normal=run(mode,1,large),fast=run(mode,8,large);
  for(let day=0;day<normal.length;day++)assert.equal(normal[day],fast[day]);
}
