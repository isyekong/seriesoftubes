// Public reach, service quality and delivery are independent. These fixtures exercise the real
// exit builder, routing core, traceroute and saved preferences, with and without the route cache.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

function fresh(t) {
  const h = load();
  t.after(() => h.dom.window.close());
  h.ev(`ACT.start({});if(UI.pendGame)ACT.pitchSkip();
    S.cash=1e10;S.lvl=6;S.nextFail=S.nextEvent=1e9;S.transit=[];S.biz=[];S.pops={};
    S.ixp={};S.rs={};S.peers={};S.pni=[];S.caches=[];S.links=[];S.grace=null;
    window.reachPop=(city,d=0)=>S.pops[city]={routers:8,rgen:RG_TOP,gen:true,bb:d?{d}:null,down:0};
    window.reachSpan=(id,a,b,km)=>S.links.push({id,a,b,kind:'wave',tier:2,km,cut:0,mo:1});
    reachPop('fra',100)`);
  return h;
}

test('R01 all 65 former gaps have public upstreams, with no synthetic universal route', t => {
  const {ev,errors} = fresh(t);
  const missing = 'drz sgt vdp cmc nfx ggl fbk akm cfl amz msf bdc slw rtc ydx vkl ets tmx bcd tsf tsy teg clr viv mlv jio atl cht kdi tpr abb stb lpt tmy ttk ups stc meo cos spc vzn npt lnt pnt ktt skb lgu btt cer ali tgi hwi ovh sca'.split(' ');
  const broken = 'opt blg cxc ftr inp mgf ert kko hst gbl shd'.split(' ');
  assert.equal(missing.length,54);
  assert.equal(new Set([...missing,...broken]).size,65);
  for(const id of missing)assert.ok(ev(`new Set(NET.${id}.up).size>=2`),id);
  for(const id of [...missing,...broken,'spk'])assert.ok(ev(`ANC.${id}.some(u=>NET[u].type==='t1')`),id);
  assert.ok(ev("NETS.every(n=>n.type==='t1'||ANC[n.id].some(u=>NET[u].type==='t1'))"));
  assert.ok(ev("NETS.filter(n=>n.cn).every(n=>n.up.every(u=>NET[u].cn||NET[u].cnGw))"));
  assert.ok(ev("!CONE_S.cog.has('drz')&&!CONE_S.cog.has('ggl')"));
  assert.ok(ev("NET.cer.pops.includes('hkg')&&NET.cer.pops.includes('lax')&&NET.cer.up.every(u=>NET[u].cnGw)"));
  ev(`S.biz.push({id:'source',name:'Hosting',type:'host',city:'fra',bw:100,rate:100,reqs:[],mood:80,day:0});
    for(const n of t1Need()){
      const byRegion=new Map(n.pops.map(c=>[t1Reg(c),c]));
      const places=[...new Set([...byRegion.values(),...n.pops])].slice(0,t1PeerStatus(n).needPops);
      for(const c of places){
        if(!S.pops[c]){reachPop(c);reachSpan('to-'+c,'fra',c,kmBetween('fra',c));}
        S.pni.push({id:n.id+'-'+c,net:n.id,city:c,tier:2});
      }
    }compute();compute()`);
  assert.ok(ev('t1Need().every(n=>t1PeerStatus(n).ok)'),ev('JSON.stringify(t1Need().map(n=>[n.id,t1PeerStatus(n)]))'));
  assert.ok(ev("R.reach>=.999&&R.reachNT>=.999&&R.reachIndependent===R.reachNT&&NET_IDS.every(id=>R.nt[id])&&!S.transit.length"));
  ev("S.pni=S.pni.filter(p=>p.net!=='cog');compute()");
  assert.equal(ev("R.reachable.cog"),false,'removing a peer actually removes its own route');
  assert.deepEqual(errors,[]);
});

test('R02 a tiny IPT advertises routes without delivering demand, temporary routes cannot certify', t => {
  const {ev,errors} = fresh(t);
  ev("S.pops.fra.bb.d=2000;S.transit=[{id:'tiny',city:'fra',net:'cog',tier:0}];compute()");
  assert.ok(ev('R.reach>=.999&&R.reachIndependent===0&&R.served>0&&R.served/R.demand<.02'));
  assert.ok(ev('Math.abs(R.useT.tiny-10)<1e-6'));
  ev("S.ev.depeer=S.day+5;compute()");
  assert.equal(ev("R.reachable.ggl"),false);
  ev("S.transit=[];S.grace={nets:['ggl'],until:S.day+5};compute();compute()");
  assert.ok(ev('R.reach>0&&R.nt.ggl&&R.reachNT===0&&R.graceOnly.ggl===1&&R.reachIndependent===0&&ntMissing(NET.ggl)&&!R.peerDir.ggl'));
  ev("S.grace=null;S.pni=[{id:'jp',city:'fra',net:'ntt',tier:2}];compute()");
  assert.ok(ev("R.reachable.ktt&&R.reachable.ggl"));
  ev("S.scn={id:'sender',rules:{sender:true}};S.ev.rpki={until:S.day+3,nets:['ggl']};compute()");
  assert.ok(ev("['ktt','skb','lgu','ggl'].every(id=>!R.reachable[id]&&!trExits(id).length)"));
  ev("S.pni.push({id:'kr',city:'fra',net:'ktt',tier:2});compute()");
  assert.ok(ev('R.reachable.ktt&&!R.reachable.skb'));
  ev("S.scn=null;S.pops.fra.bb=null;reachPop('mos',100);reachSpan('ru','mos','fra',2000);compute()");
  assert.ok(ev('R.citySrv.mos>0'));
  ev("S.ev.runet=S.day+5;compute()");
  assert.equal(ev('R.citySrv.mos'),0,'the closed border severs physical backhaul');
  assert.deepEqual(errors,[]);
});

test('R04 cold potato shortens the actual PNI handoff, direct IX and local cache skip congestion', t => {
  const {ev,errors} = fresh(t);
  ev(`S.pops.fra.bb=null;reachPop('hnl',100);reachPop('sjc');reachSpan('sub','hnl','sjc',3800);
    S.pni=[{id:'hi',net:'lvl',city:'hnl',tier:2},{id:'ca',net:'lvl',city:'sjc',tier:2}];compute();compute()`);
  for(const id of ['nfx','cmc']){
    assert.ok(ev(`R.coneCost.${id}.peer==='lvl'&&R.coneCost.${id}.ms>50&&R.coneCost.${id}.eve>0&&R.coneCost.${id}.loss>0`),id);
  }
  assert.ok(ev("carrierIcBetween('ntt','ktt','tok').kind==='congested'&&hoArrays('tok','ntt',true).loss[LOC_NIX.get('ktt')]>0"));
  assert.ok(ev("['dtk','vdp','vzn','ktt','skb','cmc'].every(id=>hoBig()[LOC_NIX.get(id)]===1)"));
  const hot=ev("R.coneCost.nfx.eve"),peak=ev("R.eve.hnl");
  assert.equal(ev("R.load.sub||0"),0);
  assert.match(ev("handoffChoice(NET.lvl)"),/aria-pressed="true"/);
  ev("ACT.handoffPolicy({net:'lvl',cold:true});compute();compute()");
  assert.ok(ev("R.coneCost.nfx.ms===0&&R.coneCost.nfx.loss===0&&R.load.sub>0&&R.latFar.hnl.ms>50"));
  assert.ok(ev("R.coneCost.nfx.eve")<hot);
  assert.match(ev("traceroute('hnl',{net:'nfx'}).why"),/San Jose/);
  assert.equal(ev("JSON.stringify(hoCleanPeers({...S.coldPeer,alien:true,ggl:true,ntt:1,constructor:true}))"),'{"lvl":true}');
  ev("ACT.handoffPolicy({net:'lvl',cold:false});compute()");
  assert.ok(ev("R.coneCost.nfx.ms>50&&(R.load.sub||0)===0"),'changing policy invalidates cached ranks');
  ev("S.caches=[{id:'box',city:'hnl',net:'nfx'}];compute()");
  assert.ok(ev("R.netEg.nfx.c>0&&R.coneCost.nfx.g<R.netEg.nfx.c*.2"),'only uncacheable misses still use the cone');
  assert.ok(ev('R.eve.hnl')<peak,'cache hits lower weighted peak congestion');
  ev("S.caches=[];S.ixp.hnl=1;S.peers['nfx@hnl']=true;compute();compute()");
  assert.ok(ev("R.netEg.nfx.ix>0&&!R.coneCost.nfx&&!R.cone.nfx&&R.peerDir.nfx[0]>0"));
  ev("S.ixp={};S.pni.push({id:'direct',city:'hnl',net:'nfx',tier:1});compute()");
  assert.ok(ev("R.usePni.direct>0&&!R.coneCost.nfx&&!R.cone.nfx"));
  assert.deepEqual(errors,[]);
});

test('R04 an IX announcement carries its own AS and downstream, billed to that partner only', t => {
  const {ev,errors}=fresh(t);
  ev(`S.pops.fra.bb=null;reachPop('lon',100);S.ixp.lon=2;
    S.peers={'tng@lon':true,'drz@lon':true};compute();compute()`);
  assert.ok(ev("ixSessions('lon').has('tng')&&ixSessions('lon').has('drz')"));
  assert.ok(ev("R.cone.ets==='tng'&&R.coneCost.ets.peer==='tng'&&R.coneCost.ets.eve>0"));
  assert.ok(ev("R.netEg.ets.ix>0&&!R.peerDir.ets&&!R.coneCost.tng"));
  assert.ok(ev("Math.abs(Object.values(R.peerDir).flat().reduce((a,x)=>a+x,0)-R.egT.ix)<1e-6"));
  assert.deepEqual(errors,[]);
});

test('R04 an offshore PNI or IX customer route accounts for one mainland crossing, direct CERNET stays local', t => {
  const {ev,errors}=fresh(t);
  ev(`S.pops.fra.bb=null;reachPop('hkg',100);
    S.pni=[{id:'carrier',city:'hkg',net:'ntt',tier:2}];compute();compute()`);
  for(const via of ['p','ix']){
    if(via==='ix')ev("S.pni=[];S.ixp.hkg=2;S.peers={'cug@hkg':true};compute();compute()");
    const peer=via==='p'?'ntt':'cug';
    assert.equal(ev("R.coneCost.cer?.peer"),peer);
    assert.ok(ev('R.demTo.cer>0&&R.gfwCross>0'));
    assert.ok(ev(`Math.abs(R.netEg.cer.${via}-R.demTo.cer*(1-gfwLoss(false,false)))<1e-8`));
    assert.equal(ev("(traceroute('hkg',{net:'cer'}).text.match(/ · GFW/g)||[]).length"),1);
    const cross=ev('R.gfwCross'),demand=ev('R.demTo.cer');
    ev("S.pni.push({id:'edu',city:'hkg',net:'cer',tier:2});compute()");
    assert.ok(ev('!R.coneCost.cer&&Math.abs(R.netEg.cer.p-R.demTo.cer)<1e-8'));
    assert.ok(Math.abs(cross-ev('R.gfwCross')-demand)<1e-8);
    assert.doesNotMatch(ev("traceroute('hkg',{net:'cer'}).text"),/ · GFW/);
  }
  assert.deepEqual(errors,[]);
});

test('R04 network and PNI cards show the carrying partner or an unnamed cone for split delivery', t => {
  const {ev,errors}=fresh(t);
  ev(`reachPop('lon');reachSpan('metro','fra','lon',450);
    S.pni=[{id:'first',city:'lon',net:'lvl',tier:2},{id:'local',city:'fra',net:'ntt',tier:2}];compute();compute();
    window.coneDetail=peer=>tr('hud_and_panels.reached_through_the_customer_cone_of',{net:esc(netName(peer))});
    window.conePanel=()=>netMore(NET.nfx,netWhereIdx(),true,false);
    window.coneChip=()=>duplexVia(NET.nfx,true,new Set())`);
  assert.ok(ev("R.cone.nfx==='lvl'&&R.coneCost.nfx.peer==='ntt'"));
  assert.ok(ev("coneChip().includes(netName('ntt'))&&conePanel().includes(coneDetail('ntt'))"));
  assert.ok(ev("pniStat('nfx',null).by===NET.ntt"));
  ev("S.pops.lon.bb={d:100};compute()");
  assert.equal(ev('R.coneCost.nfx.peer'),null);
  assert.ok(ev("coneChip().includes(esc(tr('pni_list.chip_via_a_cone')))&&pniStat('nfx',null).by===null"));
  assert.ok(ev("!conePanel().includes(coneDetail('ntt'))&&!conePanel().includes(coneDetail('lvl'))"));
  assert.deepEqual(errors,[]);
});

test('R01 historical five- and ten-peer saves cover the Internet without leaking old routes into a new career', t => {
  const {ev,errors}=fresh(t);
  ev(`window.oldClub=version=>{
    S.t1v=version;S=migrate(JSON.parse(JSON.stringify(S)));S.grace=null;
    S.pni=t1Need().map(n=>({net:n.id,city:'fra',tier:2,id:'port-'+n.id}));
    compute();compute();
  }`);
  for(const version of [1,5]){
    ev(`oldClub(${version})`);
    assert.equal(ev('t1Need().length'),version===1?5:10);
    assert.ok(ev("R.reachNT>=.999&&NET_IDS.every(id=>R.nt[id])&&!S.transit.length"));
    assert.ok(ev("R.coneCost.pcc.g>0&&['ntt','tat'].includes(R.cone.pcc)"));
    assert.ok(ev("trExits('pcc').some(e=>e.via==='ntt')&&directTier('ntt','pcc')===2"));
    assert.ok(ev("!NET.pcc.up&&!CONE_S.ntt.has('pcc')&&!ANC.pcc.length"),'catalog stays modern');
    // Identical ports and graph, different career version. Reusing the cached lists would invent reach.
    const sig=ev('t1Signature()');
    ev("S.t1v=6;compute();compute()");
    assert.notEqual(ev('t1Signature()'),sig,'a different historical topology invalidates the cached drill');
    assert.ok(ev("!R.reachable.pcc&&!trExits('pcc').length&&directTier('ntt','pcc')===0"));
    ev(`S.t1v=${version};compute()`);
    assert.ok(ev("R.reachable.pcc&&R.reachNT>=.999"));
    assert.equal(ev('t1Signature()'),sig);
  }
  ev("S.scn={id:'sender',rules:{sender:true}};compute()");
  assert.ok(ev("!R.reachable.pcc&&!R.reachable.ktt&&!trExits('pcc').length"));
  ev("S.scn=null;S.mode='sandbox';compute()");
  assert.equal(ev("R.reachable.pcc"),false);
  assert.deepEqual(errors,[]);
});

test('R01 historical cones follow federation joins and departures without granting routes to player Tier 1s', t => {
  const {ev,errors}=fresh(t);
  ev(`S.t1v=1;S.pni=t1Need().map(n=>({net:n.id,id:'port-'+n.id,city:'fra',tier:2}));compute();
    window.addNeighbour=t1=>{
      S.fedn=fednClean({nets:[{k:'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ',name:'Alice Net',
        asn:64512,home:'FR',pops:['par'],ix:[],mix:[300,300,400],tr:5e6,cust:3,pol:'open',q:1000,st:'active',ai:false,t1,bid:'',at:1}]});
      compute();compute();
    };addNeighbour(false);window.neighbour=FEDN.ids[0]`);
  assert.ok(ev("neighbour&&R.nt[neighbour]&&routeCones().ANC[neighbour].length===2"));
  ev('addNeighbour(true)');
  assert.ok(ev("!R.nt[neighbour]&&!routeCones().ANC[neighbour].length&&R.reachNT>=.999&&R.reach<.999"));
  ev('S.fedn=null;compute()');
  assert.ok(ev("!NET[neighbour]&&!routeCones().ANC[neighbour]&&R.reachNT>=.999"));
  assert.deepEqual(errors,[]);
});
