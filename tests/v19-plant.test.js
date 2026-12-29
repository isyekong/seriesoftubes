const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function setup(t){
  const g=load({seed:51});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.ev(`UI.startCity='lon';ACT.start({});closeModal();S.day=150;S.lvl=14;S.cash=1e9;
    S.nextFail=S.nextEvent=1e9;S.pops={};S.home='lon';S.links=[];S.biz=[];S.caches=[];S.transit=[];S.ixp={};S.pni=[];
    window.addSite=c=>S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    addSite('lon');addSite('man');opsStart();compute();
    window.item=(c,g=40,cap=100,build=0)=>({c,g,cap,cc:CITY[c].cc,sea:!!maPlantRoute('lon',c)?.sub,build,
      life:12,term:330,end:900,book:500000,rate:33000,rent:18500,name:'Private '+c});
    window.lot=(mode,rows)=>({id:'ma77',home:'lon',source:'net:att',mode,reason:'sale',k:'access',
      from:S.day,until:S.day+60,start:S.day,price:500000,share:1,cash:-500000,debt:300000,rows});
    window.install=(mode,rows)=>{const p=lot(mode,rows);if(!maInstall(p))return false;maBegin(p);S.hub.ma.deals.push(p);compute();return true;};
    window.deal=()=>maGet('ma77');window.row=(i=0)=>deal().rows[i];window.service=(i=0)=>maService(deal(),row(i),R);
    window.span=(i=0)=>S.links.find(l=>l.id===row(i).link);
    window.reload=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute();};
    window.preexisting=(tier=0)=>S.links.push({id:'player',a:'lon',b:'man',km:275,kind:'wave',tier,cut:0,ready:0,mo:500});`);
  return g.ev;
}
test('closing is atomic across every endpoint and creates no shortcuts, unlicensed POPs or duplicate links',t=>{
  const ev=setup(t);
  const before=ev('JSON.stringify(S)');
  assert.ok(ev(`!install('full',[item('edi'),item('fnj')])&&!install('full',[item('edi'),item('edi')])`));
  assert.equal(ev('JSON.stringify(S)'),before);
  assert.ok(ev("!maPlantRoute('lon','fnj')&&!maPlantRoute('pek','cgo')"));
  assert.ok(ev("install('plant',[item('man',100,400),item('nyc',40,100,S.day+7)])"));
  assert.ok(ev("!maInstall(deal())&&span().kind==='df'&&ownGlassL(span())&&capOf(span())===400"));
  assert.ok(ev("span(1).cable&&linkDown(span(1))&&S.pops.nyc&&R.cost.links===0&&R.hubMoney.merger.income===0"));
  ev('reload();S.day+=7;maPlantDay(deal(),R);compute()');
  assert.ok(ev("!linkDown(span(1))&&R.hubMoney.merger.cost>0&&S.links.length===2&&row(1).build===0"));
  ev("row(1).merged=true;maPlantDay(deal());S.day++;maPlantDay(deal())");
  assert.ok(ev("S.pops.nyc.rday===S.day-1&&S.pops.lon.rday===undefined"));
});
test('a new batch cannot silently use the seller’s parallel trunk, and the old line stays independent on rollback',t=>{
  const ev=setup(t);
  assert.ok(ev("preexisting();install('full',[item('man')])"));
  ev("row().at=S.day;compute()");
  assert.ok(ev("service().old===1&&service().new<=.25&&R.load.player<=10.000001&&R.load[row().link]>=39"));
  assert.ok(ev("R.hubFlows.find(x=>x.id==='ma77_new_man').strands.join()==='player'&&maColor(deal(),row(),R)==='red'"));
  ev("S.links[0].tier=2;compute();row().accept=true;compute()");
  assert.ok(ev("service().new===1&&R.load.player>=39&&!R.load[row().link]&&maColor(deal(),row(),R)==='blue'"));
  ev("S.links[0].cut=S.day+4;compute()");
  assert.ok(ev("!service().new&&maColor(deal(),row(),R)==='red'"));
  ev("maBatchAct('maUndo',{id:deal().id,c:row().c});compute();reload()");
  assert.ok(ev("service().old===1&&!service().new&&R.hubMoney.merger.income===row().rate"));
  ev("span().cut=S.day+5;S.links[0].cut=0;compute()");
  assert.ok(ev("!service().old&&!R.hubMoney.merger.income"));
});
test('temporary transition capacity never becomes player stock and failed construction never earns continuity income',t=>{
  const ev=setup(t);
  assert.ok(ev("install('clients',[item('nyc',40,100,S.day+5)])"));
  assert.ok(ev("!S.links.length&&!S.pops.nyc&&!row().link&&!service().old&&!R.hubMoney.merger.income"));
  ev("S.day+=5;maPlantDay(deal());reload()");
  assert.ok(ev("service().old===1&&!maRemove(deal(),row(),true)&&!S.pops.nyc&&!S.links.length"));
  ev("row().extra.cut=S.day+5;reload()");
  assert.ok(ev("!service().old&&!R.hubMoney.merger.income&&R.hubMoney.merger.cost>0"));
});
test('normal removal cannot bypass contractual compensation or remove a player-owned asset through a forged id',t=>{
  const ev=setup(t);
  assert.ok(ev("preexisting(2);install('full',[item('man')])"));
  ev(`window.base=S.cash;UI.confirm=row().link;ACT.rmLink({id:row().link});closeModal();decommission(['man']);closeModal();`);
  assert.ok(ev("!!span()&&S.cash===base&&!!S.pops.man"));
  ev("window.link=row().link;row().link='player';reload()");
  assert.ok(ev("!row().link&&!maRemove(deal(),row(),true)&&S.links.some(x=>x.id==='player'&&x.mo===500)"));
  assert.ok(ev("S.links.find(x=>x.id===link).mo>0"));
});
