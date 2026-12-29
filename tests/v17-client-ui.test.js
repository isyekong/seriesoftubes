// Map and Operations must use the same regional quote and the same ledger.
const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function setup(t){
  const g=load({seed:89,online:false}),{dom,ev}=g;
  dom.window.structuredClone=globalThis.structuredClone;
  t.after(()=>{dom.window.close();assert.deepEqual(g.errors,[]);});
  ev(`UI.pitched=true;UI.startCity='fra';ACT.start({});closeModal();S.cash=1e10;S.lvl=20;
    S.nextFail=S.nextEvent=1e9;S.rules.chaos='none';UI.speed=0;UI.leftOpen=false;UI.sel=null;
    for(const c of ['fra','par','tok','sin'])S.pops[c]={routers:2,rgen:RG_TOP,down:0};
    S.links=[['fra','par'],['tok','sin']].map(([a,b])=>({a,b,id:a+b,kind:'wave',tier:4,day:0,ready:0,
      km:kmBetween(a,b),sub:isSub(a,b),cut:0,trench:a+b,mo:2000}));
    S.day=88;opsStart(false);compute();
    window.accounts=()=>omLots(omRoutes(R,true));
    window.findCtrl=(action,key,value)=>[...document.querySelectorAll('.hub-sheet [data-args]')].find(n=>{
      const q=JSON.parse(n.dataset.args);return q.action===action&&(!key||q.d.key===key)&&(value===undefined||q.d.v===value);
    });
    window.switchField=(key,v)=>{
      const n=findCtrl('marketDraft',key);n.value=String(v);n.dispatchEvent(new Event('change',{bubbles:true}));
    };
    window.switchTab=v=>findCtrl('marketDraft','clientTab',v).click();`);
  return ev;
}
test('Regional map markers carry the exact client key into a priced offer with a term, cap, SLA and guarded renewal',t=>{
  const ev=setup(t);
  ev("hubAtlasShow({layer:'clients'});draw(0);window.pin=document.querySelector('#hubSignals .signal-clients');window.hit=JSON.parse(pin.dataset.args);pin.click()");
  assert.ok(ev("UI.sel.id===hit.city&&omView().account===hit.contract&&$('modal').hidden"));
  assert.ok(ev("accounts().filter(x=>x.t==='video').length===2&&HUB_ATLAS.data.score[hit.city]>0"));
  ev("switchField('account',accounts().find(x=>x.t==='game'&&x.key!=='game').key);switchField('request',50);switchField('term',4);switchField('service','premium');switchField('renew','1');switchField('bid',85)");
  assert.ok(ev("document.querySelector('.hub-sheet').textContent.includes('AS'+NET[OM_PARTNER.game].asn)"));
  ev("window.offer=JSON.parse(findCtrl('marketBid').dataset.args);findCtrl('marketBid').click()");
  assert.ok(ev("Object.keys(S.hub.market.bids).length===1&&S.hub.market.bids[offer.d.t].g===50&&S.hub.market.bids[offer.d.t].term===4&&S.hub.market.bids[offer.d.t].service==='premium'&&S.hub.market.bids[offer.d.t].auto"));
  ev("switchField('account','game');switchField('term',1);findCtrl('marketBid').click();findCtrl('marketWithdraw').click()");
  assert.ok(ev("!S.hub.market.bids.game&&!!S.hub.market.bids[offer.d.t]"));
  ev("switchTab('major')");
  assert.ok(ev("!!findCtrl('majorDraft')&&$('modal').hidden"));
});
test('The loss review traces the peak, compares five remedies without buying and can stage a lower price in the same inspector',t=>{
  const ev=setup(t);
  ev(`ACT.hubPanel({city:'fra',part:'clients',contract:'ai'});switchField('bid',75);findCtrl('marketBid').click();
    S.day=89;compute();hubDay(R);S.day=90;compute();hubDay(R);
    S.day=omStart(2)-1;compute();R.tide.series.load.frapar[22]=1600;hubDay(R);S.day++;compute();
    switchTab('report');window.snapshot=JSON.stringify(S);window.oldRoute=R;
    findCtrl('marketDraft','review','ai').click();`);
  assert.equal(ev("document.querySelectorAll('.hub-sheet [data-remedy]').length"),5);
  assert.ok(ev("document.querySelector('.hub-sheet').textContent.includes('22:00 UTC')"));
  assert.doesNotMatch(ev("document.querySelector('.hub-sheet').textContent"),/NaN|undefined|\[object Object\]/);
  assert.ok(ev("oldRoute===R&&JSON.stringify(S)===snapshot"));
  ev("document.querySelector('.hub-sheet [data-remedy=capacity] button').click()");
  assert.ok(ev("UI.sel.id==='frapar'&&hubLocation()==='map'"));
  ev("ACT.hubBack()");
  assert.ok(ev("hubPanelTab()==='clients'&&omView().review==='ai'&&omView().clientTab==='report'"));
  ev("document.querySelector('.hub-sheet [data-remedy=price] button').click()");
  assert.ok(ev("omView().account==='ai'&&omView().clientTab==='tender'&&omView().bid<100&&!S.hub.market.bids.ai&&$('modal').hidden"));
});
test('Ten industry profiles show registered ASNs and modifier breakdowns with the same regional demand as the map',t=>{
  const ev=setup(t);
  ev("hubOpen({tab:'clients'});window.oldRoute=R;window.snapshot=JSON.stringify(S)");
  assert.ok(ev(`OM_CLIENTS.every(([t])=>{
    ACT.hubDo({action:'marketDraft',d:{key:'account',v:t}});
    const o=accounts().find(x=>x.key===t),sheet=document.querySelector('.hub-body');
    return !!o&&sheet.textContent.includes('AS'+NET[o.net].asn)&&sheet.textContent.includes(fmtG(o.pool))&&
      sheet.querySelectorAll('details .hub-row').length>=10;
  })`));
  assert.ok(ev("oldRoute===R&&JSON.stringify(S)===snapshot"));
});
