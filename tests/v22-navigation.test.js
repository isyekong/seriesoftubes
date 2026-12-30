const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function session(t){
  const g=load({seed:48,online:false}),{ev,dom}=g;
  t.after(()=>{dom.window.close();assert.deepEqual(g.errors,[]);});
  dom.window.structuredClone=globalThis.structuredClone;
  ev(`UI.pitched=true;UI.startCity='fra';ACT.start({});closeModal();S.cash=1e10;S.lvl=20;
    S.nextFail=S.nextEvent=1e9;S.rules.chaos='none';
    const sites=['fra','par','ams'];
    for(const c of sites)S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    S.links=[[0,1],[1,2],[0,2]].map(([i,j])=>({
      a:sites[i],b:sites[j],id:'line'+i+j,kind:'wave',tier:3,day:0,ready:0,
      km:kmBetween(sites[i],sites[j]),sub:false,cut:0,trench:'t'+i+j,mo:3100}));
    S.day=59;opsStart(false);S.day=60;compute();hubDay(R);compute();
    window.getCtrl=(action,key,scope='#panelBody')=>[...document.querySelectorAll(scope+' [data-args]')].find(el=>{
      const a=JSON.parse(el.dataset.args);return a.action===action&&(!key||a.d?.key===key);
    });
    window.sign=()=>getCtrl('marketSign');window.product=()=>getCtrl('marketDraft','prod');
    window.route=()=>omRoutes().get(omView().k);`);
  return ev;
}
test('A price-war pin reached from the lease review reveals the actual sell product and cannot collapse a pending decision',t=>{
  const ev=session(t);
  ev(`hubMapSignals();window.pin=$('hubSignals').querySelector('.signal-trade');
    window.target=JSON.parse(pin.dataset.args);ACT.hubPanel({id:target.id,part:'buy'})`);
  assert.ok(ev("product().value==='burst'&&omView().side==='buy'"));
  ev("pin.click();pin.click()");
  assert.ok(ev("hubPanelTab()==='trade'&&omView().side==='sell'&&product().value==='firm'"));
  assert.ok(ev("omView().prod===product().value&&omPreview(route(),omView()).t==='firm'"));
  assert.ok(ev("JSON.parse(sign().dataset.args).d.stamp===omStamp(omPreview(route(),omView()))"));
  ev("sign().click()");
  assert.ok(ev("omBook().length===1&&omBook()[0].t==='firm'&&omBook()[0].side==='sell'"));
});
test('Replacing a physical wave makes the previous lease confirmation obsolete even if the corridor and rate are unchanged',t=>{
  const ev=session(t);
  ev(`ACT.hubPanel({id:'line01',part:'buy'});window.leaseArgs=JSON.parse(sign().dataset.args);
    window.beforeRate=omPreview(route(),omView()).rate;
    S.links[0]={...S.links[0],id:'replacement'};compute();ACT.hubInline(leaseArgs);`);
  assert.ok(ev("beforeRate===omPreview(route(),omView()).rate&&omBook().length===0"));
  ev("ACT.hubPanel({id:'replacement',part:'buy'});sign().click()");
  assert.ok(ev("omBook().length===1&&omBook()[0].link==='replacement'"));
});
test('World event and ledger links always open the correct top-level page, owner and relevant site',t=>{
  const ev=session(t);
  for(const [kind,sub] of [['cloud','industry'],['exchange','industry'],['optics','tech']]){
    ev(`ACT.hubDo({action:'go',d:worldDestination({kind:'${kind}',a:'par',b:'fra'})})`);
    assert.ok(ev("UI.hubTab==='capital'&&UI.hubSection==='plant'&&document.querySelectorAll('.hub-main nav button').length===5"));
    assert.ok(ev(`document.querySelector('[data-hub-target="${sub}"] .hub-card')`));
    if(sub==='industry')assert.equal(ev('industryView().a'),'par');
  }
  for(const sub of Array.from(ev('Object.keys(hubSections())'))){
    ev(`hubOpen({tab:'${sub}'})`);
    assert.ok(ev("document.querySelector('.hub-main nav [aria-current]')&&document.querySelector('.hub-title h2').textContent===hubTabs()[UI.hubTab]"),sub);
    assert.ok(ev("!document.querySelector('.hub-title h2').textContent.includes('undefined')"),sub);
  }
  ev("hubOpen({tab:'major'})");
  assert.ok(ev("UI.hubTab==='market'&&UI.hubSection==='clients'&&omView().clientTab==='major'"));
  assert.ok(ev("hubSections().merger!==hubSections().group"));
});
test('A direct NOC procurement comparison keeps the clicked alert, filters and scroll through nested purchase and hub visits',t=>{
  const ev=session(t);
  ev(`ACT.selLink({id:'line01'});ACT.leftTab({t:'noc'});$('leftBody').scrollTop=120;
    ACT.procOpen({city:'par',tab:'plan',problem:{k:'r',id:'par',lab:'router'}});
    Object.assign(procState(),{pages:{catalog:{state:'hot',limit:42}},scroll:{catalog:115},monthly:7100});
    document.querySelector('.pc-list').scrollTop=39;
    ACT.hubJump({to:'hub',tab:'tide',city:'par'});ACT.hubDo({action:'purchase',d:{city:'ams'}});
    ACT.hubBack();ACT.hubBack()`);
  assert.ok(ev("procLive()&&procState().city==='par'&&procState().tab==='plan'&&procState().problem.lab==='router'"));
  assert.ok(ev("procState().pages.catalog.limit===42&&procState().scroll.catalog===115&&procState().monthly===7100"));
  assert.ok(ev("HUB_TRAIL.at(-1).from==='noc'&&document.querySelector('.pc-list').scrollTop===39"));
  ev("ACT.hubBack()");
  assert.ok(ev("$('modal').hidden&&UI.left==='noc'&&UI.sel.id==='line01'&&$('leftBody').scrollTop===120"));
});
