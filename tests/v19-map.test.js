const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function view(t){
  const g=load({seed:333,lang:'zh'});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.ev(`UI.startCity='fra';ACT.start({});closeModal();S.cash=1e9;S.nextFail=S.nextEvent=1e8;S.lvl=12;S.day=20;
    S.biz=[];S.pops={};S.transit=[];S.rules.chaos='none';UI.speed=0;
    for(const c of ['fra','par','ams'])S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    S.links=['par','ams'].map(c=>({id:'trunk'+c,a:'fra',b:c,kind:'wave',tier:4,ready:0,km:500,mo:1000,trench:'own'+c,cut:0}));
    opsStart(true);compute();
    window.listing={id:'ma9',home:'fra',k:'access',from:20,until:85,debt:270000,source:'net:att',reason:'sale',
      rows:['par','ams'].map((c,i)=>({c,name:c+' client <x>',cc:CITY[c].cc,g:40,cap:100,rate:26000,rent:9000,
        end:540,term:120,book:240000,life:5,sea:false,duplicate:!i,risk:false,build:0}))};
    S.hub.ma.offers=[listing];S.hub.ma.counter=9;S.hub.ma.next=400;
    window.portfolio=()=>maGet('ma9');
    window.maBtn=(action,v)=>[...document.querySelectorAll(($('modal').hidden?'.hub-sheet ':'#modalCard ')+'.ma-panel button')]
      .find(el=>{const a=JSON.parse(el.dataset.args);return a.action===action&&(!v||a.d.v===v||a.d.op===v);});
    window.pressMA=(action,v)=>{const el=maBtn(action,v);if(!el||el.disabled)return false;el.click();return true;};
    window.maStep=()=>{S.day++;compute();maIntegrate(portfolio(),R);};
    maOpen('ma9','par')`);
  return g.ev;
}

test('Four choices on the capital page preview live repriced cash flows without purchasing a legacy job',t=>{
  const ev=view(t);
  const before=ev('JSON.stringify(S)');
  assert.ok(ev("!document.querySelector('#modalCard [data-args*=acquire]')&&!!maBtn('maPass')"));
  assert.ok(ev("hubAlertList().some(m=>m.d.contract==='ma9')"));
  for(const k of ['clients','plant','full']){
    assert.ok(ev("pressMA('maChoose','"+k+"')"));
    assert.ok(ev(`const k='${k}',q=maQuote(listing,k),offer=JSON.parse(maBtn('maBuy').dataset.args).d;
      k===offer.mode&&offer.price===q.price&&[q.keep,q.trim,q.exit].every(n=>document.querySelector('.ma-scenarios').textContent.includes(fmt$(n)))`),k);
  }
  assert.equal(ev('JSON.stringify(S)'),before);
  assert.ok(ev("!document.querySelector('.ma-panel x')&&pressMA('maPass')&&!maOffers().length&&!portfolio()"));
});

test('Buying enters a tappable live four-colour overlay, cuts just one batch and keeps an independent pause and rollback',t=>{
  const ev=view(t);
  assert.ok(ev("pressMA('maBuy')&&maMapOn()&&$('modal').hidden&&!!document.querySelector('.hub-sheet .ma-panel')"));
  assert.equal(ev('document.querySelectorAll("#maMapBar .ma-dot").length'),4);
  ev("maMapDraw(visibleKs())");
  assert.ok(ev("['red','orange','green'].every(k=>maMapData().spans.some(z=>z.color===k))"));
  assert.ok(ev("maMapTap(...toS(CITY.ams.x,CITY.ams.y,0))&&maView().c==='ams'"));
  assert.ok(ev("pressMA('maCut')&&portfolio().rows[1].at===20&&portfolio().rows[0].at===null"));
  assert.ok(ev("pressMA('maPause')&&portfolio().paused&&maBtn('maUndo').disabled"));
  assert.ok(ev("pressMA('maPause')&&!portfolio().paused&&pressMA('maUndo')&&portfolio().rows[1].at===null"));
  assert.ok(ev("pressMA('maCut')"));
  ev("maStep();maStep();maStep();compute();maMapDraw(visibleKs())");
  assert.ok(ev("maMapData().spans.some(z=>z.color==='blue'&&z.x.c==='ams')"));
  ev("ACT.maBar({id:'ma9',exit:1})");
  assert.ok(ev("!maMapOn()&&!$('maMapBar')&&portfolio().rows[1].accept"));
});

test('Shutdown and transfer name affected clients, show the bill before payment, and keep ordinary map controls after exit',t=>{
  const ev=view(t);
  assert.ok(ev("pressMA('maBuy')&&pressMA('maInspect','maRemove')"));
  assert.ok(ev("document.querySelector('.ma-confirm').textContent.includes('par client')&&!portfolio().rows[0].removed"));
  assert.ok(ev("pressMA('maInspect')&&!document.querySelector('.ma-confirm')&&pressMA('maInspect','maSell')"));
  assert.ok(ev("const q=maImpact(portfolio(),portfolio().rows[0]);document.querySelector('.ma-confirm').textContent.includes(fmt$(q.fee))"));
  assert.ok(ev("pressMA('maSell')&&portfolio().rows[0].removed&&!portfolio().rows[1].removed"));
  ev("maMapEnd();ACT.closePanel()");
  assert.ok(ev("!maMapTap(1,1)&&!document.getElementById('maMapBar')"));
});
