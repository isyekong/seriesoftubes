const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function company(t){
  const {ev,dom,errors}=load({seed:180,lang:'zh'});
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  ev(`UI.startCity='sha';ACT.start({});closeModal();S.cash=1e9;S.nextFail=S.nextEvent=1e6;S.lvl=19;
    opsStart(true);compute();window.today=(d,f)=>{S.day=d;compute();
      const p=R.tide.series;p.cityDem.sha.fill(50);p.citySrv.sha.fill(50);
      if(f!==undefined)p.citySrv.sha[f]=48;
      hubCloseHours();};`);
  return ev;
}
test('one missed local evening hour resets the streak, outside hours do not, and repeated closing and loading never duplicate a trophy',t=>{
  const ev=company(t);
  ev('for(let d=1;d<=29;d++)today(d,10);hubCloseHours()');
  assert.equal(ev('S.hub.cnAwards.evening'),29);
  ev('today(30,14)');
  assert.equal(ev('S.hub.cnAwards.evening'),0);
  ev('for(let d=31;d<=60;d++)today(d,15)');
  assert.equal(ev('S.hub.cnAwards.won.evening'),60);
  const count=ev('S.journal.marks.filter(z=>z.k==="award").length');
  ev('S=migrate(JSON.parse(JSON.stringify(S)));compute();hubCloseHours();today(61,13)');
  assert.equal(ev('S.hub.cnAwards.won.evening'),60);
  assert.equal(ev('S.journal.marks.filter(z=>z.k==="award").length'),count);
  assert.ok(ev('ocnAwardPanel().includes("黄金四小时")'));
});
test('all seven festival evenings count in one year, idle sites and forged dates do not qualify',t=>{
  const ev=company(t);
  ev(`const start=opsChinaCalendar().find(x=>x.key==='gala').from;
    for(let d=start;d<start+7;d++)today(d);
    S.hub.cnAwards.won.reach=S.day+99;S=migrate(JSON.parse(JSON.stringify(S)));compute();`);
  assert.equal(ev('S.hub.cnAwards.won.gala'),ev('S.day'));
  assert.equal(ev('Object.hasOwn(S.hub.cnAwards.won,"reach")'),false);
  assert.ok(ev('OCN_BADGES.length===8&&new Set(ocnBadges()).size===8'));
  ev('R.tide.series.cityDem.sha.fill(0)');
  assert.equal(ev('ocnEvening(R,["sha"])'),false);
});
