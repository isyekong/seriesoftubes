const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {load} = require('./harness');
function network(t) {
  const h=load({storage:{'sot-save-v1':fs.readFileSync(require.resolve('./fixtures/huge-network.json'),'utf8')}});
  t.after(()=>{h.dom.window.close();assert.deepEqual(h.errors,[]);});
  h.ev("closeModal();UI.speed=0;compute();");
  return h.ev;
}
test('two-leg quotes use both permitted legs, distinguish equipment limits and charge only the explicitly chosen leg',t=>{
  const ev=network(t);
  ev("openLinkModal('fra','lon');window.__plans=planRoutes('fra','lon');window.__p=__plans[0]");
  assert.ok(ev("__plans.length===3&&__plans.some(x=>x.mid==='ams')&&__plans.some(x=>x.mid==='par')"));
  assert.ok(ev("__plans.every(q=>q.mid!=='hel'&&q.ms>0&&q.x.a==='fra'&&q.x.b===q.y.a&&q.y.b==='lon'&&q.up===q.mo)"));
  assert.ok(ev("__plans.every(q=>q.live&&cablesOk(q.mid,'lon').some(c=>c.cid===q.y.via))"));
  assert.doesNotMatch(ev("$('modalCard').textContent"),/Helsinki/);
  ev("S.ev.landban={city:'lon',until:S.day+1}");
  assert.equal(ev("planRoutes('fra','lon').length"),0);
  ev("delete S.ev.landban;window.__cash=S.cash;S.cash=0");
  assert.ok(ev("planRoutes('fra','lon').every(q=>!q.live)"));
  ev("S.cash=__cash;window.__max=portsMax;portsMax=c=>c==='fra'?0:__max(c)");
  assert.ok(ev("planRoutes('fra','lon').every(q=>q.blocked&&!q.live)"));
  ev("portsMax=__max;window.__count=S.links.length;ACT.planPick({...__p,kind:'relay'})");
  assert.ok(ev("UI.pending.b===__p.mid&&UI.pending.a==='fra'&&S.links.length===__count&&S.cash===__cash"));
  ev("ACT.buildLink({tier:0})");
  assert.ok(ev("S.links.length===__count+1&&S.cash===__cash-__p.x.up&&planResume().a===__p.mid&&planResume().b==='lon'"));
});
test('changing a quote blocks a stale purchase, choosing a lens preserves the plan and the camera',t=>{
  const ev=network(t);
  ev("openLinkModal('fra','ams');window.__cash=S.cash;PLAN_QUOTES.set(UI.pending,'old');ACT.buildLink({tier:0});closeModal()");
  assert.ok(ev("S.cash===__cash&&planResume()?.b==='ams'"));
  ev("cam.x=CITY.fra.x;cam.y=CITY.fra.y;cam.z=1.25;window.__cam=JSON.stringify(cam);CW=390;CH=844;ACT.lensSet({k:'fault'});cam.x+=10");
  assert.ok(ev("lensLines(mapLinks(S.day)).looks.some(l=>l.hidden)"));
  assert.ok(ev("hitLinksAt(0,0,1e9).length===lensLines(mapLinks(S.day)).looks.filter(l=>!l.hidden).length"),"hidden links are not actionable");
  ev("draw(100);ACT.lensToggle({k:'hide'});closeModal();draw(200)");
  assert.ok(ev("!lensLines(mapLinks(S.day)).looks.some(l=>l.hidden)"));
  ev("ACT.lensSet({k:'trade'});ACT.lensReset()");
  assert.ok(ev("!mapLens()&&JSON.stringify(cam)===__cam&&planResume()?.b==='ams'"));
  ev("ACT.planDismiss()");assert.equal(ev('planResume()'),null);
});
test('phone label budget adapts before the hard line cap, keeps selected endpoints and gives the alarm priority',t=>{
  const ev=network(t);
  ev(`UI.sel=null;UI.leftOpen=false;window.__small=mapDensity(76,1.2,390,844);window.__wide=mapDensity(76,1.2,1440,900)`);
  assert.ok(ev("__small.dense&&__small.compact&&!__wide.dense&&__small.labels<__wide.labels"));
  ev(`UI.sel={type:'link',id:S.links[0].id};const ends=[S.links[0].a,S.links[0].b];
    window.__alarm=Object.keys(S.pops).find(c=>!ends.includes(c));
    CM.inc=new Set([__alarm]);window.__vis=CITIES.map(C=>({C}));mapPriorities(__vis,__small,S.links[0].id)`);
  assert.ok(ev("__vis[0].rank===0&&__vis[1].rank===0&&__vis.find(v=>v.C.id===__alarm).rank===1"));
  ev("ACT.lensSet({k:'flow'});draw(500);ACT.lensReset()");
});
test('Escape closes one layer and preserves the clock and current network',t=>{
  const ev=network(t);
  ev("UI.speed=2;ACT.menu();document.querySelector('#modalCard [data-act=help]').click()");
  assert.ok(ev("!!$('helpQ')&&modalStops()&&UI.speed===2"));
  ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  assert.ok(ev("!$('modal').hidden&&$('modal').classList.contains('game-menu')&&UI.speed===2"));
  ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  assert.ok(ev("$('modal').hidden&&UI.speed===2"));
  ev("ACT.help();helpFilter('quality of experience')");
  assert.ok(ev("[...$('helpGl').children].some(d=>!d.hidden&&d.textContent.includes('QoE'))"));
});
