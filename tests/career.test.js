const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {load}=require('./harness');
const big=readFileSync(join(__dirname,'fixtures/big-network.json'),'utf8');
function network(t){
  const g=load({storage:{'sot-save-v1':big}});
  t.after(()=>g.dom.window.close());
  g.ev("closeModal();S.lvl=13;S.cash=1e9;S.rules.chaos='none';compute();renderAll()");
  return g;
}

test('metro project names actual failed paths, opens the link planner and compares the same drill after investment',t=>{
  const {ev,errors}=network(t);
  // Give Boston a real single point of failure. The historical fixture
  // now has enough local peer coverage to survive the Ashburn loss.
  ev(`S.links=S.links.filter(l=>![l.a,l.b].includes('bos'));
    S.links.push({id:'ashbos',a:'ash',b:'bos',kind:'wave',km:700,tier:3,mo:1000,ready:0,cut:0});
    delete S.ixp.bos;S.caches=S.caches.filter(x=>x.city!=='bos');S.pni=S.pni.filter(p=>p.city!=='bos');
    compute();ACT.qlTest({city:'ash'})`);
  assert.ok(ev("!!$('qlWork')&&QL_WORK.get(S).losses[0].paths.length>0"));
  assert.ok(ev("QL_WORK.get(S).losses.every(x=>x.post<x.pre*QL_KEEP)"));
  assert.ok(ev("document.querySelectorAll('#qlWork [data-act=qlBypass]').length>=2"));
  ev("document.querySelector('#qlWork [data-act=qlBypass]').click()");
  assert.equal(ev("UI.pending.a"),'bos');
  assert.equal(ev("UI.sel.id"),'bos');
  const count=ev('S.links.length');
  ev("document.querySelector('#modalCard [data-act=buildLink]:not([disabled])').click()");
  assert.equal(ev('S.links.length'),count+1);
  ev("document.querySelector('#panelBody [data-act=qlTest]').click()");
  assert.equal(ev("QL_WORK.get(S).city"),'ash');
  assert.ok(ev("!!$('qlWork')&&S.cash<QL_WORK.get(S).cash"));
  assert.equal(ev("S.pops.ash.down>S.day"),false);
  assert.deepEqual(errors,[]);
});

test('three operating goals count measured days, support a new specialty and persist earned goals',t=>{
  const {ev,errors,dom}=load();t.after(()=>dom.window.close());
  ev("UI.pitched=true;ACT.start({});closeModal();S.lvl=8;S.rules.chaos='none';S.biz=[];S.inc=[];ACT.careerOpen({v:'track'})");
  assert.equal(ev("document.querySelectorAll('#modalCard [data-act=careerFocus]').length"),3);
  ev("ACT.careerFocus({k:'uptime'});R.demand=100;R.served=100;R.revMo=40000;R.costMo=20000;R.citySrv={fra:100};R.latF={fra:1}");
  ev("for(let n=0;n<29;n++)careerDay(++S.day,1)");
  assert.equal(ev('S.career.track.done'),0);
  ev("ACT.careerFocus({k:'profit'})");
  assert.equal(ev('S.career.track.k'),'uptime','switching with measured days requires explicit confirmation');
  assert.equal(ev("careerBadge(19,19)"),'27/27');
  assert.ok(ev("document.querySelector('#modalCard [data-act=careerFocus]').dataset.args.includes('uptime@')"));
  ev("careerDay(++S.day,1);ACT.careerFocus({k:'profit'});careerDay(++S.day,1);careerDay(S.day,1)");
  assert.equal(ev('S.career.track.log'),'1');
  assert.ok(ev('S.career.wins.uptime'));
  ev("for(let n=0;n<29;n++)careerDay(++S.day,1);ACT.careerFocus({k:'fast'});R.latF.fra=.8;careerDay(++S.day,1)");
  assert.equal(ev('S.career.track.log'),'0');
  ev("R.latF.fra=1;for(let n=0;n<29;n++)careerDay(++S.day,1)");
  assert.equal(ev('Object.keys(migrate(JSON.parse(JSON.stringify(S))).career.wins).length'),3);
  assert.deepEqual(errors,[]);
});

test('monthly review records one quote without spending or signing and compares at the calendar boundary',t=>{
  const {ev,errors}=network(t);
  ev("UI.speed=0;S.biz.find(clOn).te=S.day+7;ACT.careerOpen({v:'report'})");
  assert.equal(ev("careerChoices().length"),3);
  const cash=ev("S.cash"),day=ev('S.day');
  const price=ev('careerHot().cost');
  ev("document.querySelector('#modalCard [data-act=careerPlan][data-args*=hot]').click()");
  assert.equal(ev('S.career.plan.cost'),price);
  assert.equal(ev('S.cash'),cash);
  assert.equal(ev('S.day'),day);
  assert.equal(ev('UI.speed'),0);
  ev("ACT.careerPlan({mode:'defer'});S.cash+=456;S.day=S.career.defer;careerDay(S.day,0)");
  assert.equal(ev('S.career.last.cash'),456);
  assert.equal(ev('!!S.career.plan'),false);
  assert.ok(ev("$('modal').hidden"));
  ev("ACT.careerPlan({mode:'hide'})");
  assert.ok(ev("!careerCard().includes('report')"));
  assert.deepEqual(errors,[]);
});

test('subsea maintenance compares real routes and restores capacity after seven days including reload',t=>{
  const {ev,errors}=network(t);
  ev("window.p0=careerSeaOffer();window.raw=JSON.stringify(S);window.r0=R;ACT.careerOpen({v:'season'})");
  assert.ok(ev('p0.path.length>0&&careerQuote(p0)>0'));
  assert.ok(ev("['none','route','lease'].every(k=>{const q=CAREER_RESULTS.get(R).get(JSON.stringify([p0.u,p0.path,k,S.day]));return q&&Number.isFinite(q.peak)&&Number.isFinite(q.served)})"));
  assert.ok(ev("R===r0&&JSON.stringify(S)===raw"),'preview cannot spend or drop traffic');
  ev("ACT.careerSeason({k:'book',u:p0.u});window.p=S.career.sea;window.l=S.links.find(x=>x.id===p.path[0]);window.cap=capOf(l);window.w=linkW(l)");
  assert.equal(ev('p.start-S.day'),30);
  ev("ACT.careerSeason({k:'route'})");
  assert.equal(ev('linkW(l)'),ev('w'));
  ev("window.price=careerQuote(p);window.cash=S.cash;ACT.careerSeason({k:'lease',cost:price+1})");
  assert.equal(ev('S.cash'),ev('cash'));
  ev("ACT.careerSeason({k:'lease',cost:price});ACT.careerSeason({k:'lease',cost:price});closeModal()");
  assert.equal(ev('S.cash'),ev('cash-price'));
  assert.equal(ev('capOf(l)'),ev('cap'));
  ev("S.day=p.start;careerSeaMorning(S.day)");
  assert.equal(ev('capOf(l)'),ev('cap+100'));
  assert.ok(ev("S.links.filter(q=>cutHits(q,p.u)).every(linkDown)"));
  ev("S=migrate(JSON.parse(JSON.stringify(S)));p=S.career.sea;l=S.links.find(x=>x.id===p.path[0]);R.demand=100;R.served=80;R.revMo=31000");
  assert.equal(ev('capOf(l)'),ev('cap+100'));
  ev("for(let n=0;n<7;n++){careerSeaMorning(S.day);careerDay(S.day,1000);S.day++}");
  assert.equal(ev('p.n'),7);
  assert.ok(ev('p.loss>0&&p.net===7000&&p.srv===560'));
  assert.equal(ev('capOf(l)'),ev('cap'));
  assert.ok(ev("S.links.filter(q=>cutHits(q,p.u)).every(q=>!linkDown(q))"));
  assert.deepEqual(errors,[]);
});

test('score timeline, exported report and native share card omit identity by default and honor an explicit toggle',async t=>{
  const {ev,errors}=network(t);
  ev("S.name='ArchivePurple';S.asn=64911;S.won=true;S.done.t1=S.day;S.hist=[{d:1,srv:60,dem:100},{d:2,srv:100,dem:100,coop:{g:5}},{d:3,srv:99.5,dem:100,coop:{g:7}}];showWin()");
  ev("document.querySelector('#modalCard [data-act=careerScore]').click()");
  assert.ok(ev("careerScoreItems().every((x,i,a)=>!i||(a[i-1].d??Infinity)<=(x.d??Infinity))"));
  assert.ok(ev("careerScoreItems().some(x=>x.label===tr('career.abroad')&&x.value!=='—')"));
  assert.ok(ev("careerScoreItems().some(x=>x.label===tr('career.recovered')&&x.d===2)"));
  assert.ok(ev("careerScoreItems().some(x=>x.label===tr('career.record')&&x.d===3)"));
  assert.ok(ev("careerScoreItems().some(x=>x.value===fmtG(6))"));
  assert.ok(ev("careerScoreItems().some(x=>x.label===tr('career.top_city')&&x.value!=='—')"));
  assert.doesNotMatch(ev("$('careerScore').textContent"),/ArchivePurple|AS64911/);
  ev("window.URL.createObjectURL=b=>{window.saved=b;return 'blob:mock'};HTMLAnchorElement.prototype.click=function(){window.filename=this.download};ACT.careerExport()");
  assert.equal(ev("filename"),'series-of-tubes-report.txt');
  const report=await ev("new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsText(saved)})");
  assert.doesNotMatch(report,/ArchivePurple|AS64911/);
  assert.ok(report.includes(ev('fmtG(6)')));
  ev("document.querySelector('#modalCard [data-act=careerScore]').click()");
  assert.match(ev("$('careerScore').textContent"),/ArchivePurple · AS64911/);
  ev("window.__scoreDrawn=[];window.__savedCanvasContext=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(){const c=window.__savedCanvasContext.call(this);c.fillText=x=>window.__scoreDrawn.push(x);return c};HTMLCanvasElement.prototype.toBlob=cb=>cb(new Blob(['x']));navigator.canShare=()=>true;navigator.share=async d=>{window.post=d};ACT.share();ACT.shareGo()");
  assert.doesNotMatch(ev("JSON.stringify([window.__scoreDrawn,post.text,post.files[0].name])"),/archivepurple|AS64911/i);
  assert.equal(ev('post.files[0].name'),'series-of-tubes.png');
  ev("ACT.careerScore({photo:1,show:1});ACT.shareGo()");
  assert.match(ev("window.__scoreDrawn.join(' ')"),/ArchivePurple AS64911/);
  assert.match(ev("post.text"),/ArchivePurple/);
  ev("ACT.careerScore({});ACT.keepPlaying()");
  assert.ok(ev("$('modal').hidden&&S.won&&UI.started"));
  ev("window.archiveSlot=UI.slot;ACT.careerScore({});document.querySelector('#modalCard [data-act=newgame]').click()");
  assert.ok(ev("!UI.started&&JSON.parse(slotRaw(archiveSlot)).name==='ArchivePurple'"));
  assert.deepEqual(errors,[]);
});

test('daily settlement creates independent, loadable career history without triggering a modal or earning free cash',()=>{
  const {ev,errors}=load();
  ev("UI.pitched=true;ACT.start({});closeModal();S.lvl=8;S.rules.chaos='none';ACT.careerFocus({k:'profit'});closeModal();dayTick()");
  assert.equal(ev('S.career.track.log.length'),1);
  assert.equal(ev('S.career.track.last'),ev('S.day'));
  assert.equal(ev('migrate(JSON.parse(JSON.stringify(S))).career.track.log'),ev('S.career.track.log'));
  assert.ok(ev("!S.career.sea&&!S.career.plan&&!S.career.track.done"));
  assert.deepEqual(errors,[]);
});

test('maintenance forecasts release the page between options, survive worker failure and ignore a closed dialog',async t=>{
  const {ev,errors}=network(t);
  ev("window.__requests=[];window.__job={};RW.job=__job;rwOn=()=>true;rwStart=()=>({postMessage:x=>__requests.push(x)});window.__state=JSON.stringify(S);ACT.careerOpen({v:'season'})");
  assert.equal(ev('__requests.length'),1);
  assert.equal(ev("document.querySelectorAll('[id^=seaSim-][aria-busy=true]').length"),3);
  ev("rwMsg({preview:__requests[0].preview,answer:{sla:.96,net:8000}})");
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(ev("$('seaSim-none').textContent.includes('96.0%')"));
  assert.ok(ev("RW.job===__job&&__requests.length===2"));
  ev("closeModal();rwMsg({preview:__requests[1].preview,answer:{sla:.99,net:17000}})");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ev('__requests.length'),2,'do not queue work for a closed sheet');
  ev("RW.job=null;ACT.careerOpen({v:'season'})");
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(ev('__requests.length===3&&__requests[2].mode==="lease"'));
  ev("rwMsg({preview:__requests[2].preview,err:'worker unavailable'})");
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(ev("!document.querySelector('[id^=seaSim-][aria-busy=true]')&&RW_PREVIEWS.size===0"));
  assert.equal(ev('JSON.stringify(S)===__state'),true);
  assert.deepEqual(errors,[]);
});
