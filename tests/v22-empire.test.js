const test=require('node:test');
const assert=require('node:assert/strict');
const {open,routes}=require('../scripts/lib/empire-run');
function network(t,k){
  const {ev,dom,errors}=open(k);
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  ev(`for(let n=0;n<18;n++)advance();
    window.record=()=>S.hub.empire;
    window.through=d=>{while(S.day<d){S.day++;empireDay(R);}};
    window.reload=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute()};`);
  return ev;
}
// Hold the last genuine delivery sample constant to isolate the collector,
// including missed days, re-import, a year boundary and duplicate calls.
// ops-career.js additionally routes every day with churn and faults.
for(const k of routes)test(k+' needs actual service in two years and earns one durable trophy',t=>{
  const ev=network(t,k);
  assert.ok(ev('empireProof(R,charter())'));
  assert.ok(ev('record().years[0].good>0&&record().years[0].peak>0'));
  ev(`window.sample=R;
    window.down={...R,served:0,l2:{},load:{},hubFlows:[],hs:null};
    for(const l of S.links)l.cut=S.day+10;`);
  assert.ok(!ev('empireProof(down,charter())'));
  ev('for(const l of S.links)l.cut=0;through(yearStart(2)+268)');
  assert.equal(ev('record().years[1].good'),269);
  assert.equal(ev('record().won[charter()]'),undefined);
  ev('through(S.day+1);empireDay(R)');
  assert.equal(ev('record().years[1].good'),270);
  assert.ok(ev('record().won[charter()]===S.day&&record().lastQuarter.q===5&&record().previousQuarter.q===4'));
  const won=ev('record().won[charter()]');
  ev('reload();reload();empireDay(R);through(S.day+8)');
  assert.equal(ev('record().won[charter()]'),won);
  assert.equal(ev("S.journal.marks.filter(x=>x.k==='award').length"),1);
  assert.ok(ev('record().years[1].days===278'));
  assert.ok(ev('record().lastQuarter.q===6&&record().previousQuarter.q===5'));
});
test('anonymous cards contain only dated measurements, limited to the selected 30 years',t=>{
  const ev=network(t,'global');
  ev(`S.name='private@example.com';S.hub.market.secret='confidential-offer';
    window.saveBalance=S.cash;
    for(let i=2;i<=33;i++){
      S.day=yearStart(i)+65;empireDay(R);
    }
    const current=record().years.at(-1);
    current.name='hidden partner';current.privateRate=123456789;
    window.rows=empirePublic(33,true);window.card=empireArt(rows,true);
    window.all=JSON.stringify(rows)+card;
    window.payload=null;window.saveDl=(txt,n,fn)=>window.payload={txt,fn};
    ACT.empireShare({y:33,career:true,json:true});`);
  assert.equal(ev("rows.length===30&&rows[0].y===4&&rows.at(-1).y===33&&empirePublic(4).length===1"),true);
  assert.equal(ev("rows[0].months.length===1&&rows[0].start===2&&rows[0].days===1"),true);
  assert.ok(ev("card.includes('<svg')&&card.includes('polyline')&&payload.fn==='network-history-33.json'"));
  assert.ok(ev("!/(private|example|partner|confidential|123456789|account|email|https:)/i.test(all+payload.txt)"));
  assert.ok(ev("JSON.stringify(rows)===payload.txt.replace(/\\s/g,'')&&saveBalance===S.cash"));
  assert.equal(ev("new DOMParser().parseFromString(card,'image/svg+xml').querySelector('parsererror')"),null);
  ev(`EMPIRE_SELECTION.set(S.hub.empire,{y:33,career:true});
    window.preview=new DOMParser().parseFromString(empireArchive(),'text/html').querySelector('.empire-preview img')`);
  assert.equal(ev("preview.dataset.year==='33'&&preview.dataset.story==='1'&&preview.getAttribute('src')==='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(card)"),true);
  ev('delete S.hub.empire;reload();empireDay(R)');
  assert.equal(ev('record().years.length'),0,'no fabricated history for old saves');
  ev('through(S.day+1)');
  assert.equal(ev('record().years[0].days'),1);
});
test('crossing several borders does not multiply service, and unused ports do not qualify',t=>{
  const ev=network(t,'global');
  ev(`window.none={...R,served:0,l2:{},load:{frapar:60,parlon:60},hubFlows:[{used:60}]}`);
  assert.ok(!ev("empireProof(none,'global')"));
  assert.ok(!ev("empireProof({...none,served:100,load:{}},'global')"));
  assert.ok(!ev("empireProof({...none,hs:{rg:{fra:{load:0},par:{load:0}}}},'hyper')"));
  assert.ok(!ev("empireProof({...none,hubFlows:[{fast:true,city:'fra',to:'par',peak:50,used:50,id:'slow'}],l2lat:{slow:140}},'boutique')"));
  assert.ok(!ev("empireProof(none,'broker')"));
});
