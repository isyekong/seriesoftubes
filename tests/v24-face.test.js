const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function game(t){
  const g=load({seed:5219,lang:'zh',online:false}),{ev}=g;
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.dom.window.structuredClone=structuredClone;
  ev(`UI.pitched=true;UI.startCity='fra';ACT.start({});closeModal();S.cash=1e10;S.lvl=16;
    ACT.buildPop({city:'par'});closeModal();S.rules.chaos='none';UI.speed=0;
    for(const c of ['fra','par'])S.pops[c].rgen=RG_TOP;
    S.links=[{a:'par',b:'fra',id:'fp',kind:'wave',tier:1,ready:0,km:475,cut:0,trench:'t',mo:4000}];
    S.links.push({...S.links[0],a:'fra',b:'par',id:'pf'});
    S.pops.par.bb={d:175};
    S.transit=[{id:'up1',city:'fra',net:'cog',tier:1,down:0,hist:[]}];
    S.ixp.fra=1;S.rs.fra=true;
    S.pni=[{id:'peer',city:'fra',net:'lvl',tier:1,n:1,ready:0}];
    S.day=20;opsStart(false);compute();renderAll();`);
  return g;
}

test('D07 map and inspector combine simultaneous loads, orient reversed waves and wrap a peak past midnight',t=>{
  const {ev,dom}=game(t),doc=dom.window.document;
  ev(`const s=R.tide.series;
    const series=(base,peak,hours)=>Array.from({length:24},(_,h)=>hours.includes(h)?peak:base);
    s.loadDir.fp=[series(10,80,[23,0,1]),series(5,10,[7,8])];
    s.loadDir.pf=[series(5,70,[7,8]),series(10,60,[9,10])];
    for(const id of ['fp','pf'])duplexPeak(R,'load',id);
    ACT.selLink({id:'fp'});`);
  // 80+70 sums different directions. Even 80+60 combines different hours.
  assert.equal(ev('linkLook(S.links,S.day).load'),90);
  assert.equal(ev('nwSpans()[0].load'),90);
  assert.equal(ev('routePlaneStats("fra","par").totLd'),90);
  assert.equal(ev('linkLook(S.links,S.day).u'),.45);
  assert.equal(ev("opsCorridorTide('fra|par').dirs.join()"),'80,90');
  assert.equal(ev('opsCorridorTide(S.links[0]).dirs.join()'),'90,80');
  const rows=()=>[...doc.querySelectorAll('#panelBody .dp-lane')];
  assert.equal(rows().length,2);
  assert.match(rows()[0].textContent,/巴黎 → 法兰克福.*90\.0 Gbps · 45%/);
  assert.match(rows()[0].textContent,/23:00 UTC · 峰值约 3 小时/);
  assert.match(rows()[1].textContent,/法兰克福 → 巴黎.*80\.0 Gbps · 40%/);
  assert.equal(rows()[1].querySelector('i').style.width,'40%');
  doc.querySelectorAll('#panelBody .tide-sw button')[1].click();
  assert.match(rows()[0].textContent,/80\.0 Gbps · 80%/);
  assert.match(rows()[1].textContent,/10\.0 Gbps · 10%/);
  const actions=[...doc.querySelectorAll('#panelBody .hub-span [data-act=procOpen]')];
  assert.deepEqual(actions.map(b=>JSON.parse(b.dataset.args)),[{city:'fra',kind:'c'},{city:'fra',kind:'p'}]);
  actions[0].click();
  assert.ok(ev("!$('modal').hidden&&PROC.city==='fra'&&PROC.kind==='c'"));
  ev("closeModal();ACT.hubJump({to:'hub',tab:'tide',id:'fp',source:'noc'})");
  const seek=doc.querySelector('#tideHours input');
  seek.value='7';seek.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
  const lanes=doc.querySelectorAll('#tideDirections .dp-lane');
  assert.match(lanes[0].textContent,/法兰克福 → 巴黎.*80\.0 Gbps · 40%/);
  assert.match(lanes[1].textContent,/巴黎 → 法兰克福.*20\.0 Gbps · 10%/);
  ev("closeModal();R.tide=null;R.loadDir.fp=[80,10];R.loadDir.pf=[70,10];ACT.selLink({id:'fp'})");
  assert.equal(ev('linkLook(S.links,S.day).load'),90);
  assert.match(rows()[0].textContent,/24 小时/);
});

test('D08 port cards follow the displayed UTC hour without changing the bill or redrawing the controls',t=>{
  const {ev,dom}=game(t),doc=dom.window.document;
  const inspect=(k,id)=>ev(`ACT.inspectHot({city:'fra',k:'${k}',id:'${id}'})`);
  inspect('t','up1');
  const tCard=doc.querySelector('[data-port="t:up1"]'),meter=tCard.querySelector('.dp-port');
  assert.match(meter.textContent,/RX 入.*TX 出/);
  assert.ok(tCard.textContent.includes('计费 P95 '+ev("fmtG(R.p95.up1)")));
  const before=ev('R.p95.up1');
  ev('acc=DAY_MS*20/24;duplexClock(performance.now())');
  assert.equal(doc.querySelector('[data-port="t:up1"] .dp-port'),meter);
  assert.deepEqual([...meter.querySelectorAll('b')].map(b=>b.textContent),[0,1].map(i=>ev(`fmtG(R.tide.series.useTDir.up1[${i}][20])`)));
  assert.equal(ev('R.p95.up1'),before);
  inspect('p','peer');
  const p=doc.querySelector('[data-port="p:peer"]');
  assert.match(p.textContent,/1\/3 城市 · 1\/2 大洲/);
  assert.match(p.textContent,/ : 1/);
  assert.ok(p.querySelector('.dp-port').textContent.includes('参考 P95 '+ev('fmtG(R.p95Pni.peer)')));
  inspect('ix','fra');
  assert.ok(doc.querySelector('#panelBody .xbody,.dp-port').textContent.includes('参考 P95 '+ev('fmtG(R.p95Ix.fra)')));
});

test('R05 HUD opens four independent metrics and route filters retain the search and expose measured cone cost',t=>{
  const {ev,dom}=game(t),doc=dom.window.document;
  ev(`R.reachIndependent=.999;R.demand=100;R.served=55;R.reach=1;
    R.reachable.drz=true;R.nt.drz=1;R.cone.drz='lvl';
    R.coneCost.drz={peer:'lvl',ms:36.71,eve:.063,g:3};`);
  doc.getElementById('hReach').parentElement.click();
  assert.deepEqual([...doc.querySelectorAll('#leftBody .dp-reach b')].map(b=>b.textContent),['100%','99.9%','55%','去演练']);
  assert.ok(doc.querySelector('#leftBody .dp-reach [data-act=t1Open]'));
  const select=k=>{
    const box=doc.querySelector('.dp-route select');
    box.value=k;box.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
    assert.equal(ev('UI.nf'),k);
    assert.equal(doc.getElementById('nlQ').value,'AS6939');
    return doc.querySelector('#leftBody .netr');
  };
  ev("ACT.nlFind({q:'AS6939'})");
  const cone=select('cone');
  assert.match(cone.textContent,/绕路 \+36.7 毫秒 · 晚高峰损耗 6.3%/);
  assert.equal(select('direct'),null);
  ev('delete R.cone.drz;delete R.coneCost.drz;delete R.nt.drz');
  assert.ok(select('ipt'));
  ev('R.reachable.drz=false');
  assert.ok(select('missing'));
  ev("R.reachable.drz=true;R.nt.drz=1;R.graceOnly.drz=1");
  assert.match(select('missing').textContent,/仅临时赠送路由/);
  ev('delete R.graceOnly.drz');
  assert.ok(select('direct'));
  ev("ACT.netFocus({id:'lvl'})");
  assert.match(doc.getElementById('leftBody').textContent,/客户锥交接/);
});

test('D09 tomorrow adds a one-way sale to only its actual fiber and direction without changing today',t=>{
  const {ev}=game(t);
  ev(`S.links=[{...S.links[0],kind:'df',sys:'lite',ch:['zr4'],pairs:1,own:true}];
    S.pops.par.bb.d=45;compute();ACT.selLink({id:'fp'});
    window.q=omLaneQuote(S.links[0],0);
    window.was=opsTideForecast(S.day+1).series.loadDir.fp.map(a=>Array.from(a));`);
  assert.ok(ev("q&&!!$('panelBody').querySelector('[data-act=omLane]')"));
  ev(`ACT.omLane({id:q.link,d:0,g:q.g,start:q.start});compute();
    window.nowSeries=R.tide.series.loadDir.fp.map(a=>Array.from(a));
    window.nextForecast=opsTideForecast(S.day+1).series;`);
  assert.ok(ev('nextForecast.loadDir.fp.every((row,i)=>row.every((g,h)=>Math.abs(g-was[i][h]-(i?0:q.g))<1e-6))'));
  assert.ok(ev('nextForecast.load.fp.every((g,h)=>g===Math.max(...nextForecast.loadDir.fp.map(a=>a[h])))'));
  assert.ok(ev('JSON.stringify(nowSeries)===JSON.stringify(R.tide.series.loadDir.fp.map(a=>Array.from(a)))'));
});

test('D10 rescheduling an origin beside a content order forecasts both directions without claiming origin traffic',t=>{
  const {ev}=game(t);
  ev(`S.pops.par.bb.d=60;S.transit[0].tier=3;S.ixp={};S.pni=[];S.rs={};
    S.links[0].tier=2;S.links.length=1;
    S.biz=[{id:'origin',type:'host',bw:65,city:'par',name:'origin',reqs:[],rate:40,until:10000,mood:100,since:0}];
    cityShares=()=>Float64Array.from(NETS,n=>n.id==='nfx'?1:0);
    omBook().push({id:'video',side:'client',k:'fra|par',t:'video',net:'nfx',cities:['par','fra'],cityPool:[100,0],
      g:150,rate:100,until:80,lat:0,unit:1,quality:0,days:0});
    S.hub.tide.band='day';compute();
    window.first=R.tide.series;
    window.pred=opsTideForecast(S.day,'night').series;
    window.expected=[pred.cityDem.par,...pred.loadDir.fp,...pred.useTDir.up1];
    S.hub.tide.band='night';compute();
    window.live=R.tide.series;
    window.actual=[live.cityDem.par,...live.loadDir.fp,...live.useTDir.up1];`);
  assert.ok(ev('R.tide.claims[0].base<R.tide.origins.par.access+1e-6'));
  assert.ok(ev('actual[1].some((v,h)=>Math.abs(v-first.loadDir.fp[0][h])>1)'));
  for(let i=0;i<5;i++){
    const worst=ev(`Math.max(...expected[${i}].map((g,h)=>Math.abs(g-actual[${i}][h])))`);
    assert.ok(worst<1e-6,`series ${i} diverged by ${worst} Gbps`);
  }
});
