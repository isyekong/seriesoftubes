const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
const key=n=>Buffer.alloc(32,n).toString('base64url');
async function room(t){
  const g=load({seed:582,lang:'zh'}),{ev}=g;
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e8;S.lvl=10;S.day=20;
    ACT.buildPop({city:'par'});closeModal();S.pops.fra.rgen=S.pops.par.rgen=3;
    S.links=[{id:'fiber',a:'fra',b:'par',kind:'df',sys:'roadm',own:true,mo:0,km:420,cut:0,
      ready:0,ch:['zr4'],pairs:1,trench:'west'}];
    window.here='${key(2)}';window.them='${key(3)}';window.third='${key(4)}';
    S.fed={...fedNewState(),on:true,key:{pub:here,priv:'${key(7)}'},servers:['wss://test.example.net']};
    window.fxSession=()=>({srv:'room'});window.fedSoon=()=>{};
    window.utc=1800000000;window.rateFX=fxRef('fra|par');
    window.model={v:1,slot:utc,rev:1,wallet:0,key:here,server:'room',records:[],refs:{},
      players:[{key:here,name:'Local'},{key:them,name:'<b>Untrusted</b>'},{key:third,name:'Third'}],
      orders:[{id:'one',seller:them,k:'fra|par',g:40,term:288,rate:rateFX,until:utc+86400}],
      leases:[],alliances:[],jobs:[],assets:[],challenges:[]};
    window.group={id:'all',name:'Group',dues:10,bank:1,c:'fra',invites:[],members:[
      {key:here,role:'owner',g:10,pref:'high',paid:0,lines:[{k:'fra|par',g:100,free:80,ms:11}]},
      {key:them,role:'member',g:0,paid:2,lines:[{k:'ams|par',g:100,free:90,ms:21}]},
      {key:third,role:'member',g:0,paid:0,lines:[{k:'fra|par',g:100,free:60,ms:12}]}]};
    window.callsFX=[];window.fxRequest=async cmd=>{callsFX.push(cmd);return {ok:fxReceive(model)}};
    window.pressFX=label=>{const b=[...document.querySelectorAll('[data-act=fxSend]')].find(el=>el.textContent.startsWith(label)&&!el.disabled);
      if(!b)return false;b.click();return !!fxDesk().push;};
    window.confirmFX=()=>ACT.fxConfirm({generation:fxDesk().generation});
    window.editFX=(k,v)=>{const el=document.querySelector('[data-fx="'+k+'"]');el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));};
    window.pickFX=(k,value)=>ACT.fxEdit({key:k,v:fxDesk().options[k].findIndex(x=>x[0]===value)});
    window.sendFX=async label=>{if(!pressFX(label))throw Error(label+' '+fxDesk().notice);await confirmFX();return callsFX.at(-1)};
    compute()`);
  await ev('ACT.fxHall()');
  assert.ok(ev("fuShown()&&fxView()===model&&UI.fu.v==='economy'"));
  return ev;
}
test('Lobby filters and buys a partial order once, rejects stale or inactive commands and hides identifiers',async t=>{
  const ev=await room(t);
  assert.ok(ev("!$('modalCard').innerHTML.includes(them)&&!$('modalCard').innerHTML.includes('<b>Untrusted')"));
  ev("pickFX('min','100')");
  assert.ok(ev("!document.querySelector('[data-fx=buyone]')"));
  ev("pickFX('min','1');editFX('buyone','7')");
  assert.ok(ev("pressFX(tr('ops.p_y'))"));
  await ev("model.rev++;confirmFX()");
  assert.equal(ev('callsFX.length'),1);
  ev("ACT.fxNav({op:'cancel'});editFX('buyone','6')");
  assert.ok(ev("pressFX(tr('ops.p_y'))"));
  await ev("Promise.all([confirmFX(),confirmFX()])");
  assert.equal(ev('callsFX.length'),2);
  assert.deepEqual(JSON.parse(ev('JSON.stringify(callsFX.at(-1))')),{op:'buy',id:'one',g:6,rate:ev('rateFX')});
  ev("S.fed.ranked=true");
  assert.ok(ev("!fxLobbyEntry()&&!fxDesk()"));
  ev("S.fed.ranked=false;fxSession=()=>null");
  assert.ok(ev("!fxLobbyEntry()&&!fxDesk()"));
});
test('Sell and renewal check real inventory and term, IX honours preference, ledger is read only',async t=>{
  const ev=await room(t);
  ev("ACT.fxNav({op:'section',k:'sell'});editFX('volumefra|par','401')");
  assert.ok(!ev("pressFX(tr('ops.fx.post'))"));
  ev("editFX('volumefra|par','22');pickFX('term','12')");
  const o=await ev("sendFX(tr('ops.fx.post'))");
  assert.ok(o.op==='post'&&o.k==='fra|par'&&o.g===22&&o.term===12);
  ev(`model.leases=[{...model.orders[0],id:'lease',from:utc,delivered:35,paid:50,buyer:here}];
    model.alliances=[group];model.rev++;fxReceive(model);ACT.fxNav({op:'section',k:'rent'})`);
  assert.equal((await ev("sendFX(tr('fedplay.renew'))")).op,'renew');
  ev("ACT.fxNav({tab:'alliance'});pickFX('ixPref','low')");
  ev("ACT.fxSend({i:fxDesk().actions.findIndex(a=>a.build()?.op==='ix'),generation:fxDesk().generation})");
  await ev("confirmFX()");
  assert.ok(ev("callsFX.at(-1).op==='ix'&&callsFX.at(-1).pref==='low'&&callsFX.at(-1).g===10"));
  ev("window.priorCash=S.cash;model.records=[{slot:utc,delta:123,why:'dues_return'}];ACT.fxNav({tab:'ledger'})");
  assert.ok(ev("$('modalCard').textContent.includes('123')&&S.cash===priorCash"));
});
test('Multi-leg bid validates end-to-end latency, contiguous operators, backup, revisions and dry-run assistance',async t=>{
  const ev=await room(t);
  ev("model.alliances=[group];ACT.fxNav({tab:'jobs'});pickFX('start','fra');pickFX('backup0',third);editFX('jobMs',10)");
  assert.ok(!ev("pressFX(tr('ops.fx.propose'))"));
  ev("editFX('jobMs',100)");
  const cmd=await ev("sendFX(tr('ops.fx.propose'))");
  assert.ok(cmd.legs[0].seller===key(2)&&cmd.legs[0].backup===key(4)&&cmd.legs[1].seller===key(3));
  ev(`model.jobs=[{...callsFX.at(-1),id:'job',group:group.id,revision:3,by:here,signed:[],from:0,until:0,
      deadline:utc+600,lat:0,paid:0,delivered:0}];ACT.fxNav({tab:'jobs'})`);
  assert.ok(ev("!document.querySelector('[data-fx=jobMs]')"));
  assert.equal((await ev("sendFX(tr('world.accept'))")).revision,3);
  assert.equal((await ev("sendFX(tr('ops.fx.reprice'))")).leg,0);
  ev("Object.assign(model.jobs[0],{from:utc,until:utc+600});ACT.fxNav({tab:'jobs'})");
  assert.equal((await ev("sendFX(tr('ops.fx.drill'))")).op,'drill');
  ev(`model.challenges=[{id:'trial',k:'ams|par',job:'job',leg:1,from:utc,until:utc+900,g:10,
    before:0,after:0,helpers:[],segments:[{key:here,k:'fra|par',g:10},{key:them,k:'ams|par',g:0}]}];
    ACT.fxNav({tab:'jobs'})`);
  assert.equal((await ev("sendFX(tr('ops.fx.assist'))")).id,'trial');
});
test('Shared assets bind one physical plant, exclude used ids and respect proposer and member shares',async t=>{
  const ev=await room(t);
  ev(`window.originalFX=fxTopology;window.fxTopology=()=>{const a=originalFX();a.lines[0].plants=[
      {kind:'estate',id:'e0',g:100},{kind:'estate',id:'e1',g:20},{kind:'cable',id:'c1',g:90}];return a};
    model.ownEstates=['e0'];model.alliances=[group];ACT.fxNav({tab:'assets'});editFX('share2_1',45)`);
  const a=await ev("sendFX(tr('ops.fx.propose'))");
  assert.ok(a.kind==='estate'&&a.plant==='e1'&&a.parts[0].share===55);
  ev("pickFX('kind','cable')");
  assert.equal((await ev("sendFX(tr('ops.fx.propose'))")).plant,'c1');
  ev("pickFX('kind','site')");
  assert.ok((await ev("sendFX(tr('ops.fx.propose'))")).c);
});
test('A disconnect withdraws a visible order review and reconnect waits for fresh data, retaining filters',async t=>{
  const ev=await room(t);
  ev("editFX('buyone','7')");
  assert.ok(ev("pressFX(tr('ops.p_y'))"));
  ev(`window.confirmArgs=JSON.parse(document.querySelector('[data-act=fxConfirm]').dataset.args);
    window.fxSession=()=>null;fuOnStatus({servers:[],state:'offline'})`);
  assert.ok(ev("!FX_DESK.push&&!document.querySelector('.fx-panel')&&$('modalCard').textContent.includes(tr('ops.fx.offline'))"));
  ev("window.fxSession=()=>({srv:'room'});fuOnStatus({servers:[],state:'connected'})");
  assert.ok(ev("!document.querySelector('[data-act=fxSend]')&&!document.querySelector('[data-act=fxConfirm]')"));
  await ev("model.rev++;fxUpdate()");
  assert.ok(ev("document.querySelector('[data-fx=buyone]')?.value==='7'&&fxDesk().version===model.rev"));
  await ev("ACT.fxConfirm(confirmArgs)");
  assert.ok(ev("callsFX.every(c=>c.op==='list')&&!fxDesk().push"));
});
