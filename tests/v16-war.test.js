const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function campaign(t,{rivals=false,sea=false}={}){
  const g=load({seed:48,online:false}),{ev,dom}=g;
  dom.window.structuredClone=globalThis.structuredClone;
  t.after(()=>{dom.window.close();assert.deepEqual(g.errors,[]);});
  ev(`UI.pitched=true;UI.startCity='fra';ACT.start({});closeModal();S.cash=1e10;S.lvl=20;
    S.nextFail=S.nextEvent=1e9;S.rules.chaos='none';
    ${rivals?"S.rules.mods.push('rivals');S.rv=rvNew(S);":''}
    const sites=${sea?"['per','syd']":"['fra','par','ams']"};
    for(const c of sites)S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    S.links=(sites.length===2?[[0,1]]:[[0,1],[1,2],[0,2]]).map(([i,j])=>({
      a:sites[i],b:sites[j],id:'line'+i+j,kind:'wave',tier:3,day:0,ready:0,
      km:kmBetween(sites[i],sites[j]),sub:${sea},cut:0,trench:'t'+i+j,mo:3100}));
    S.day=59;opsStart(false);S.day=60;compute();hubDay(R);compute();
    window.mkt=()=>S.hub.market;
    window.zone=mkt().war.k;
    window.op=key=>omWarOptions(zone).options.find(r=>r.key===key);
    window.submitResponse=(key,confirm=false,stamp=op(key).stamp)=>omWarAct('marketCombat',{k:zone,key,stamp,confirm});
    window.pickResponse=key=>{submitResponse(key);return submitResponse(key,true);};
    window.reloadNetwork=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute();};`);
  return ev;
}
test('Campaigns span six months and three markets with a one-month setup subsidy and a single daily debit',t=>{
  const ev=campaign(t,{rivals:true});
  assert.equal(ev('mkt().war.zones.length'),3);
  assert.ok(ev('mkt().war.end-S.day>=180&&mkt().war.zones.every(x=>omWar(x.k).i===mkt().war.i)'));
  assert.ok(ev('omWar(zone).waive>0&&omWar(zone,S.day+30).cut<omWar(zone).cut&&omWar(zone,S.day+30).waive===0'));
  const budget=ev('omWarRival(mkt().war).balance.cash'),daily=ev('mkt().war.daily');
  ev('S.day++;compute();hubDay(R);hubDay(R);reloadNetwork();hubDay(R)');
  assert.equal(ev('omWarRival(mkt().war).balance.cash'),budget-daily);
  assert.equal(ev('mkt().war.spent'),daily*2);
  assert.ok(ev('mkt().war.zones.every(x=>omQuote(omRoutes().get(x.k)).war.cut===x.cut)'));
  assert.equal(ev('omWar(zone,mkt().war.end)'),null);
  ev("mkt().war=omWarClean(S,{war:{k:zone,i:1,end:S.day+20,cut:.17,daily:2}})");
  assert.equal(ev('omWar(zone).cut'),.17);
});
test('Map combat cards require a fresh staged order, then reserve headroom and deliver on every eligible line',t=>{
  const ev=campaign(t);
  ev("hubMapSignals();window.signal=$('hubSignals').querySelector('.signal-trade');signal.click()");
  assert.ok(ev("$('modal').hidden&&hubPanelTab()==='trade'"));
  assert.equal(ev("document.querySelectorAll('.hub-sheet .om-defense').length"),6);
  assert.ok(!ev("submitResponse('match',true)"));
  ev(`window.fight=confirm=>[...document.querySelectorAll('.hub-sheet [data-act=hubInline]')].find(x=>{
    const {action,d}=JSON.parse(x.dataset.args);return action==='marketCombat'&&d.key==='match'&&d.confirm===confirm;
  });fight(false).click();`);
  assert.equal(ev('omBook().length'),0);
  ev("const sign=fight(true),signArgs=JSON.parse(sign.dataset.args);sign.click();ACT.hubInline(signArgs)");
  assert.equal(ev('omBook().length'),3);
  assert.ok(ev("omBook().every(x=>x.side==='sell'&&omWar(x.k).choice==='match'&&R.l2[x.id]>0)"));
  assert.ok(ev("R.hubMoney.market.income>0&&[...omRoutes().values()].every(v=>v.sold>0&&v.sale>=0)"));
});
test('Retention is scored in the real auction, exit withdraws drafts only, IRU collects once and protected sales reserve another route',t=>{
  const ev=campaign(t);
  assert.ok(ev("pickResponse('retain')&&Object.keys(mkt().bids).length===1"));
  const client=ev('Object.keys(mkt().bids)[0]');
  assert.ok(ev("pickResponse('exit')&&omWarExit(zone)&&!Object.keys(mkt().bids).length"));
  assert.ok(ev("pickResponse('retain')"));
  assert.equal(ev('Object.keys(mkt().bids)[0]'),client);
  const before=ev('S.cash'),credit=ev("op('lock').credit");
  assert.ok(credit>0&&ev("pickResponse('lock')"));
  assert.equal(ev('S.cash'),before+credit);
  assert.ok(ev("!pickResponse('lock')&&omBook().length===1"));
  assert.ok(ev("pickResponse('exit')&&omBook()[0].t==='iru'"));
  ev("compute();zone=mkt().war.zones[1].k");
  assert.ok(ev("pickResponse('protect')&&omTrade(zone,'sell').guard.hops.length>0&&omTrade(zone,'sell').lowLat"));
});
test('A cash-starved ISP delays its construction queue and must stop subsidising before it can run a deficit',t=>{
  const ev=campaign(t,{rivals:true});
  ev('window.idx=mkt().war.i;S.rv.r[idx].cash=mkt().war.daily*1.25;S.rv.r[idx].lk=S.day;S.day++;compute();hubDay(R)');
  assert.ok(ev('S.rv.r[idx].lk>=S.day+30&&S.rv.r[idx].cash>0'));
  ev('S.day++;compute();hubDay(R);reloadNetwork()');
  assert.ok(ev("!mkt().war&&S.rv.r[idx].cash===0&&mkt().divest.id==='isp:'+S.rv.r[idx].k"));
});
test('Bypass investment is charged once, remembered on the partner ledger and enters the next competition score',t=>{
  const ev=campaign(t);
  ev("window.w=mkt().war;w.zones[0].share=.9;w.zones[0].target='nfx';window.competitor=omWarRival(w)");
  const before=ev('competitor.balance.cash'),fit=ev('competitor.fit');
  ev('omWarDetour(w,competitor,S.day);omWarDetour(w,competitor,S.day)');
  const cost=ev('w.bypass');
  assert.ok(cost>0);
  assert.equal(ev('competitor.balance.cash'),before-cost);
  ev('reloadNetwork();S.day=S.tx.m.nfx.service.detour.ready');
  assert.ok(ev('omWarRival(mkt().war).fit')>fit);
});
test('The cable alternative opens a priced engineering plan without double spending',t=>{
  const ev=campaign(t,{sea:true});
  const before=ev('S.cash');
  assert.ok(ev("op('build').credit<0&&op('build').days>0"));
  assert.equal(ev("pickResponse('build')"),'map');
  assert.equal(ev('S.cash'),before);
  assert.ok(ev("spDraft()&&UI.sp.lands.join('|')===zone&&!sysQuote(UI.sp).why"));
});
