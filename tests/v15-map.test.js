// Real UI events on the same map/inspector used in the assembled player page.
const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function setup(t){
  const g=load({seed:48,online:false}),{ev,dom}=g;
  t.after(()=>{dom.window.close();assert.deepEqual(g.errors,[]);});
  dom.window.structuredClone=globalThis.structuredClone;
  ev(`UI.pitched=true;UI.startCity='fra';ACT.start({});closeModal();S.cash=1e9;S.lvl=9;
    S.nextFail=S.nextEvent=1e9;ACT.buildPop({city:'par'});closeModal();S.rules.chaos='none';
    for(const c of ['fra','par'])S.pops[c].rgen=RG_TOP;
    S.links=[{a:'par',b:'fra',id:'fp',kind:'wave',tier:3,ready:0,km:475,cut:0,trench:'t',mo:4000}];
    S.day=20;opsStart(false);compute();UI.sel=null;UI.leftOpen=false;UI.speed=0;window.innerWidth=360;resize();
    window.findAction=(sel,action)=>[...document.querySelectorAll(sel)].find(e=>JSON.parse(e.dataset.args||'{}').action===action);`);
  return g;
}
test('Operations has five pages, nested deep links, destination filters and a return trail through purchase, NOC and lobby',t=>{
  const {ev}=setup(t);
  ev("ACT.selLink({id:'fp'});$('panelBody').querySelector('.scroll').scrollTop=180;ACT.openTideSpan({id:'fp'})");
  assert.equal(ev("document.querySelectorAll('.hub-main nav button').length"),5);
  assert.equal(ev("opsTideInspector().scope"),'l/fp');
  ev("document.querySelector('.hub-body').scrollTop=45;ACT.hubDo({action:'purchase',d:{city:'par'}})");
  assert.ok(ev("procLive()&&procState().city==='par'"));
  ev("document.querySelector('.pc-list').scrollTop=33;ACT.hubJump({to:'hub',tab:'clients',contract:'backup',id:'fp'})");
  assert.ok(ev("UI.hubSection==='clients'&&UI.hubTab==='market'&&omView().k==='fra|par'&&omView().account==='backup'"));
  ev("document.querySelector('.hub-back').click()");
  assert.ok(ev("procLive()&&document.querySelector('.pc-list').scrollTop===33"));
  ev("document.querySelector('.hub-back').click()");
  assert.ok(ev("UI.hubTab==='tide'&&document.querySelector('.hub-body').scrollTop===45"));
  ev("ACT.hubDo({action:'noc'})");
  assert.equal(ev('hubLocation()'),'noc');
  ev("ACT.hubBack();ACT.hubDo({action:'lobby'})");
  assert.equal(ev('hubLocation()'),'lobby');
  ev("ACT.hubBack();ACT.hubBack()");
  assert.equal(ev('UI.sel.id'),'fp');
  assert.equal(ev("$('panelBody').querySelector('.scroll').scrollTop"),180);
});
test('A span compares four real options, programs overnight QoS and signs a lease inline without opening Operations',t=>{
  const {ev}=setup(t);
  ev("ACT.hubPanel({id:'fp',part:'compare'})");
  assert.equal(ev("document.querySelectorAll('.tide-compact i').length"),24);
  assert.equal(ev("document.querySelectorAll('.tide-alternatives article').length"),4);
  ev("findAction('#panelBody [data-act=hubInline]','tideProtect').click()");
  assert.ok(ev("S.hub.tide.priority==='realtime'&&S.hub.tide.scope==='fra|par'"));
  ev(`ACT.hubPanel({id:'fp',part:'priority'});
    for(const [i,h] of [20,5].entries()){
      const x=document.querySelectorAll('.hub-sheet select')[i+1];x.value=String(h);x.dispatchEvent(new Event('change',{bubbles:true}));
    }`);
  assert.ok(ev('S.hub.tide.busy.from===20&&S.hub.tide.busy.to===5'));
  const base=ev('capOf(S.links[0])');
  ev("ACT.hubPanel({id:'fp',part:'buy'});findAction('#panelBody [data-act=hubInline]','marketSign').click()");
  assert.ok(ev("$('modal').hidden&&hubPanelTab()==='trade'&&S.hub.market.book.length===1"));
  assert.ok(ev("capOf(S.links[0])")>base);
});
test('Map scrubbing uses read-only hourly vectors, live and archive stay on the same canvas',t=>{
  const {ev}=setup(t);
  ev("hubG().history.unshift(hubSnapshot(R));journalScan(R);ACT.selLink({id:'fp'});ACT.hubDo({action:'tideMap',d:{id:'fp'}});draw(0);window.before=JSON.stringify(S);window.liveR=R");
  assert.ok(ev("TIDE_MAP.place==='par'&&TIDE_MAP.el.isConnected&&!UI.sel"));
  for(const k of ['next','weekend','today','shade']){
    ev(`ACT.tideDisplay({k:'${k}'});TIDE_MAP.slider.value='23';TIDE_MAP.slider.dispatchEvent(new Event('input',{bubbles:true}));draw(0)`);
    assert.ok(ev("TIDE_MAP.out.textContent.includes('23:00 UTC')&&TIDE_MAP.plot.day===opsTideDate(opsTideInspector())"));
  }
  assert.equal(ev("opsTideInspector().shade"),false);
  ev("ACT.tideExit();hubOpen({tab:'atlas'})");
  assert.equal(ev("document.querySelector('svg.hub-globe')"),null);
  ev("for(const layer of Object.keys(hubLayers())){ACT.hubDo({action:'atlasMap',d:{layer}});draw(0);}");
  ev("ACT.hubDo({action:'atlasMap',d:{layer:'traffic',period:0}});draw(0)");
  assert.ok(ev("HUB_ATLAS.h.pairs.includes('fra|par')&&!TIDE_MAP"));
  ev(`const slider=$('hubAtlasBar').querySelector('input[type=range]');slider.value='0';slider.dispatchEvent(new Event('input',{bubbles:true}));draw(0)`);
  assert.equal(ev('HUB_ATLAS.h.d'),ev('S.journal.frames[0].d'));
  ev("ACT.hubAtlasView({op:'live'});draw(0)");
  assert.ok(ev("!HUB_ATLAS.h&&HUB_ATLAS.data.sites.includes('par')"));
  ev("ACT.hubAtlasView({op:'exit'})");
  assert.ok(ev("!HUB_ATLAS&&window.liveR===R&&JSON.stringify(S)===window.before"));
});
test('Persistent busy hours on parallel links yield a single actionable map marker',t=>{
  const {ev}=setup(t);
  ev(`S.links.push({...S.links[0],id:'fp2'});compute();
    for(const l of S.links){
      const s=opsTideForecast(S.day+1).series;
      for(const a of [s.load[l.id],...s.loadDir[l.id]]){a.fill(0);a[0]=a[23]=.96*capOf(l);}
    }
    hubMapSignals();hubMapSignals();`);
  assert.equal(ev("hubPeakAlert().hours"),2);
  assert.equal(ev("$('hubSignals').querySelectorAll('.signal-compare').length"),1);
  ev("$('hubSignals').querySelector('.signal-compare').click()");
  assert.ok(ev("hubPanelTab()==='compare'&&UI.sel.id==='fp'&&$('modal').hidden"));
});

test('Overnight rules and strategic policy controls retain their own editor after each change',t=>{
  const {ev}=setup(t);
  ev("ACT.hubPanel({id:'fp',part:'compare'});findAction('.hub-sheet [data-act=hubInline]','marketDelegate').click()");
  assert.ok(ev("opsPolicy().rules.some(x=>x.side==='shift'&&x.k==='fra|par')"));
  ev("findAction('.hub-sheet [data-act=hubInline]','marketRemove').click()");
  assert.ok(ev("!opsPolicy().rules.some(x=>x.side==='shift')"));
  ev("ACT.opsOpen();document.querySelector('[data-ops-plan]').open=true;ACT.hubDo({action:'marketPolicy',d:{key:'mode',v:'quality'}})");
  assert.ok(ev("$('modal').classList.contains('ops')&&document.querySelector('[data-ops-plan]').open&&opsPolicy().mode==='quality'"));
});
test('A real city opens customer bids and a live mainland handoff without losing the selected POP',t=>{
  const {ev}=setup(t);
  ev("ACT.hubPanel({city:'fra',part:'clients'})");
  assert.ok(ev("hubPanelTab()==='clients'&&UI.sel.id==='fra'&&$('panelBody').querySelector('.hub-sheet')"));
  ev("S.pops.sha={...S.pops.fra};S.pops.pek={...S.pops.fra};S.cnLic.native=true;compute();ACT.hubPanel({city:'sha',part:'china'})");
  assert.ok(ev("hubPanelTab()==='china'&&UI.sel.id==='sha'&&ocnView().a==='sha'&&$('modal').hidden"));
  ev("ACT.hubInline({action:'cnOrigin',d:{v:'pek'}})");
  assert.ok(ev("UI.sel.id==='pek'&&ocnView().a==='pek'&&hubPanelTab()==='china'"));
});
