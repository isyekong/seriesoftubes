const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

function cloud(t) {
  const g=load({seed:5,lang:'zh'});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.ev("ACT.start({});ACT.charter({k:'hyper'});S.cash=1e9;S.lvl=8;S.grace=null;ACT.hsLaunch({cc:'DE'});ACT.buyTransit({city:'fra',net:'cog',tier:1});S.hs.rg.fra.t=3;S.hs.cc.DE.d=3000;compute()");
  return g.ev;
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);

test('cloud origin delivery conserves demand and only separate IX and PNI orders change reach', t=>{
  const ev=cloud(t);
  const before=ev('R.demand');
  near(before,3000);
  assert.equal(ev('R.demTo.fbk+R.demTo.msf'),0);
  assert.match(ev("hsPeerSection(NET.fbk)"),/预计分配 60/);
  assert.match(ev("peerOk('fbk','ix','fra').why"),/启用回源/);
  ev("ACT.hsOrigin({net:'fbk',on:true});ACT.hsOrigin({net:'msf',on:true});ACT.hsOrigin({net:'msf',on:true})");
  near(ev('R.demand'),before);
  near(ev('Object.values(R.demTo).reduce((a,b)=>a+b,0)'),before);
  near(ev('R.demTo.msf'),60);
  near(ev('R.demTo.fbk'),60);
  assert.equal(ev('R.demTo.ggl'),0);
  assert.equal(ev('!!(R.nt.fbk||R.nt.msf)'),false);
  assert.ok(ev("peerOk('fbk','ix','fra').ok&&peerOk('msf','pni','fra').ok"));
  assert.equal(ev("peerOk('msf','pni','ash').ok"),false,'regional block still applies');
  ev("S.ixp.fra=1;compute();ACT.peer({net:'fbk',city:'fra'});ACT.pni({city:'fra',net:'msf',tier:1})");
  assert.ok(ev("!!S.peers['fbk@fra']&&R.nt.fbk"));
  // Origin delivery is source traffic. The contract is 60G in total, the port shows the busy side.
  near(ev('R.useIxDir.fra.reduce((a,x)=>a+x,0)'),60);
  near(ev('R.useIx.fra'),54);
  near(ev('R.useIxDir.fra[1]'),54);
  assert.ok(ev("S.pni.some(p=>p.net==='msf')"));
  ev("S.pni.find(p=>p.net==='msf').ready=0;compute()");
  assert.ok(ev('R.nt.msf'));
  near(ev("R.usePniDir[S.pni.find(p=>p.net==='msf').id].reduce((a,x)=>a+x,0)"),60);
  near(ev("R.usePni[S.pni.find(p=>p.net==='msf').id]"),54);
  ev("ACT.hsOrigin({net:'fbk',on:false})");
  near(ev('R.demTo.fbk'),0);
  near(ev('R.demTo.msf'),60);
  near(ev('R.demand'),before);
  assert.ok(ev("S.peers['fbk@fra']"),'disabling delivery does not tear down a session');
});

test('only real region egress can qualify and the allocation survives reload without stacking or affecting edge hits', t=>{
  const ev=cloud(t);
  ev("S.hs.cc.DE.d=300;S.hs.edge.fra=1;ACT.hsOrigin({net:'fbk',on:true})");
  near(ev('R.hs.originBase'),225);
  near(ev('R.demTo.fbk'),4.5);
  assert.equal(ev("peerOk('fbk','ix','fra').ok"),false);
  ev("S.hs.cc.DE.d=400;compute()");
  assert.equal(ev("peerOk('fbk','ix','fra').ok"),true);
  assert.equal(ev("peerOk('fbk','pni','fra').ok"),false);
  ev("S.hs.origins.push('fbk','bcd','nonsense','__proto__',1);S=migrate(JSON.parse(JSON.stringify(S)));compute()");
  assert.equal(ev('JSON.stringify(S.hs.origins)'), '["fbk"]');
  near(ev('R.demTo.fbk'),6);
  ev("ACT.hsOrigin({net:'bcd',on:true});delete S.hs.cc.DE;compute()");
  near(ev('R.demTo.fbk'),0);
  assert.equal(ev('S.hs.origins.length'),1);
});

test('the four local networks explain their market and only served users count, respecting data residency', t=>{
  const ev=cloud(t);
  for(const [id,cc,market] of [['bcd','CA','加拿大'],['tsf','ID','印度尼西亚'],['atl','IN','印度'],['meo','PT','葡萄牙']]){
    assert.equal(ev(`R.demTo.${id}`),0);
    assert.match(ev(`hsPeerSection(NET.${id})`),new RegExp(market));
    assert.match(ev(`hsPeerSection(NET.${id})`),/hsNocGo/);
    ev(`ACT.hsLaunch({cc:'${cc}'});S.hs.cc.${cc}.d=200;compute()`);
    if(['IN','ID'].includes(cc)){
      assert.equal(ev(`R.demTo.${id}`),0,'still missing the local region');
      assert.match(ev(`hsPeerSection(NET.${id})`),/必须留在/);
      ev(`(()=>{const city=ccInfo('${cc}').main;ACT.buildPop({city});S.hs.rg[city]={t:1,ready:0,mw:20};compute()})()`);
      assert.equal(ev(`R.demTo.${id}`),0,'the new region has no way out yet');
      assert.match(ev(`hsPeerSection(NET.${id})`),/购买 IP 转接或交换中心端口/);
      ev(`(()=>{const city=ccInfo('${cc}').main;ACT.buyTransit({city,net:NETS.find(n=>sellsAt(n,city)).id,tier:1});compute()})()`);
    }
    assert.ok(ev(`R.demTo.${id}>0`),id);
    assert.ok(ev(`peerOk('${id}','ix').ok`),id+' meets its IX minimum');
  }
  const local=ev('R.demTo.tsf+R.demTo.atl');
  ev("ACT.hsOrigin({net:'msf',on:true})");
  near(ev('R.demTo.tsf+R.demTo.atl'),local);
  near(ev('R.hs.originBase'),3400);
  near(ev('R.demTo.msf'),68);
});

test('the delivery control is absent on ordinary carriers and cannot be used on their behalf',t=>{
  const {dom,ev,errors}=load({seed:5});
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  ev("ACT.start({});if(UI.pendGame)ACT.pitchSkip();ACT.hsOrigin({net:'msf',on:true})");
  assert.equal(ev("hsPeerSection(NET.msf)"),'');
  assert.equal(ev("!!S.hs?.origins"),false);
});

test('a blocked PNI leads to that CDN, and a local ISP opens the launch market without a purchase',t=>{
  const ev=cloud(t);
  ev(`closeModal();selectCity('fra');ACT.tab({t:'peer'});UI.netQ='AS'+NET.fbk.asn;renderPanel();
      document.querySelector('[aria-controls="pni-offer-fra-fbk"]').click();
      window.offer=$('pni-spec-fra-fbk')`);
  assert.ok(ev("offer.querySelector('[data-act=netFocus]')&&!offer.querySelector('[data-act=procOpen]')"));
  ev("offer.querySelector('[data-act=netFocus]').click()");
  assert.ok(ev("UI.netFocus==='fbk'&&$('modal').hidden"));
  assert.doesNotMatch(ev("$('leftBody').textContent"),/展开该 CDN/);
  ev("$('leftBody').querySelector('[data-act=hsOrigin]').click()");
  near(ev('R.demTo.fbk'),60);
  assert.equal(ev('S.pni.length'),0);
  ev("ACT.netFocus({id:'tsf'});$('leftBody').querySelector('[data-act=hsNocGo]').click()");
  assert.ok(ev("UI.tab==='cust'&&UI.sel?.type==='city'&&UI.sel.id===ccInfo('ID').main&&$('panelBody').querySelector('[data-act=hsLaunch]')&&!S.hs.cc.ID"));
});

test('an exact IX or PNI minimum survives fractional market splits, without approving rounded near misses', t=>{
  const ev=cloud(t);
  ev("ACT.hsOrigin({net:'fbk',on:true})");
  for(const cc of ['PT','US','DE','FR']){
    ev(`S.hs.cc={${cc}:{d:250,since:0}};compute()`);
    near(ev('R.demTo.fbk'),5);
    assert.equal(ev("peerOk('fbk','ix','fra').ok"),true,cc+' exact IX threshold');
    ev(`S.hs.cc.${cc}.d=1250;compute()`);
    near(ev('R.demTo.fbk'),25);
    assert.equal(ev("peerOk('fbk','pni','fra').ok"),true,cc+' exact PNI threshold');
  }
  ev("S.hs.cc.FR.d=249.9;compute();ACT.netFocus({id:'fbk'})");
  assert.equal(ev("peerOk('fbk','ix','fra').ok"),false);
  assert.match(ev("peerOk('fbk','ix','fra').why"),/当前 <5\.0/);
  assert.match(ev("$('leftBody').querySelector('.hs-peer').textContent"),/需求 <5\.0 Gbps/);
  ev("ACT.hsOrigin({net:'fbk',on:false});ACT.netFocus({id:'fbk'})");
  assert.match(ev("$('leftBody').querySelector('.hs-peer').textContent"),/预计分配 <5\.0 Gbps/);
});

test('the cloud distinguishes a small share from no demand, and offers a usable site despite a US East refusal',t=>{
  const ev=cloud(t);
  ev("ACT.hsLaunch({cc:'CA'});S.hs.cc.CA.d=1;compute();ACT.netFocus({id:'bcd'})");
  assert.ok(ev('R.demTo.bcd>0&&netShare("bcd")<0.0005'));
  assert.match(ev("$('leftBody').querySelector('.neth').textContent"),/<0\.1%/);
  ev("ACT.netFocus({id:'msf'})");
  assert.match(ev("$('leftBody').querySelector('.neth').textContent"),/ 0\.0%/);
  ev("ACT.hsOrigin({net:'msf',on:true});ACT.buildPop({city:'ash'});S.pops={ash:S.pops.ash,fra:S.pops.fra};compute()");
  assert.equal(ev("peerOk('msf','pni','ash').ok"),false);
  assert.equal(ev("peerOk('msf','pni','fra').ok"),true);
  assert.match(ev("offTransitHint('msf')"),/法兰克福/);
  assert.doesNotMatch(ev("offTransitHint('msf','ash')"),/法兰克福/);
  ev('S.hs.cc.DE.d=500;compute()');
  assert.equal(ev("peerOk('msf','pni','fra').ok"),false);
  assert.match(ev("offTransitHint('msf')"),/DE-CIX Frankfurt/);
});
