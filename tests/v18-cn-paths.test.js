// Real contracts and measurements: never grant an ASN, route or sale solely
// because a panel labels the city a gateway.
const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function setup(t){
  const g=load({seed:123,lang:'zh'});
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[]);});
  g.dom.window.structuredClone=globalThis.structuredClone;
  g.ev(`UI.pitched=true;UI.startCity='sha';ACT.start({});closeModal();UI.speed=0;S.lvl=8;S.day=16;S.cash=1e10;
    S.rules.chaos='none';S.nextEvent=S.nextFail=1e9;
    S.pops={};S.biz=[];S.transit=[];S.ixp={};S.caches=[];S.pni=[];S.hist=[];
    window.site=c=>S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    for(const c of ['sha','cgo','gzh','hkg','pek'])site(c);
    window.wire=(id,a,b,tier=4)=>({id,a,b,km:500,kind:'wave',tier,mo:1,ready:0,cut:0});
    S.links=[wire('a','cgo','sha'),wire('b','cgo','gzh'),wire('c','sha','hkg'),wire('d','pek','cgo')];
    S.pops.cgo.bb={d:500};
    window.tx=(id,city,net,tier=4,premium=false)=>({id,city,net,tier,premium,down:0,hist:[]});
    S.transit=[tx('one','sha','ctg'),tx('two','gzh','cn2',0,true),tx('three','pek','cui')];
    S.cnLic={state:'ok',native:true};
    opsStart();ocnView().a='cgo';compute();
    window.route=(out,back,ret='',period='all',kind='home')=>{
      for(const [k,v] of Object.entries({kind,period,out,back,ret}))ocnPathAct('cnPathDraft',{a:'cgo',k,v});
      const done=ocnPathAct('cnPathSave',{a:'cgo',kind});compute();return done;
    };
    window.near=(a,b)=>Math.abs(a-b)<1e-6;`);
  return g.ev;
}
test('D05 two directions partition an existing city flow, with independent queues, fallback and real device counters',t=>{
  const ev=setup(t);
  const demand=ev('R.demand');
  assert.ok(ev("route('one','two')"));
  assert.ok(ev(`const y=R.cnPath.cgo_home;
    y.out.moved[13]/y.out.asked[13]>.7&&y.back.moved[13]/y.back.asked[13]<.4&&
    y.back.asked[13]>PORT[0].g&&near(R.useT.two,PORT[0].g)`));
  assert.ok(ev(`near(R.demand,R.served+R.gfwLost+R.fl.reduce((s,f)=>s+f.rem,0))`));
  assert.ok(ev(`R.tide.series.useT.two.every((x,h)=>x<=PORT[0].g+1e-6&&near(x,R.tide.series.load.b[h])&&
    near(R.tide.series.useTDir.two[0][h]+R.tide.series.useTDir.two[1][h],R.tide.series.nodeLoad.gzh[h]))`));
  assert.ok(ev(`const trace=R.cnPath.cgo_home;
    trace.out.asked.every((out,h)=>near(out,(out+trace.back.asked[h])*OCN_PATH_OUT.home))&&
    near(R.tide.series.useTDir.two[1][13],0)&&R.tide.series.useTDir.two[1].every((g,h)=>near(g,R.tide.series.loadDir.b[0][h]))&&
    R.tide.series.useTDir.two[0].every((g,h)=>near(g,R.tide.series.loadDir.b[1][h]))`));
  const delivered=ev('R.served');
  assert.ok(ev("route('one','two','three')"));
  assert.equal(ev('R.demand'),demand);
  assert.ok(ev('R.served')>delivered);
  assert.ok(ev("R.cnPath.cgo_home.back.backup[13]>10&&R.cnPath.cgo_home.out.backup.every(x=>!x)"));
  ev("S.transit[1].down=20;compute()");
  assert.ok(ev("R.cnPath.cgo_home.back.moved.every((v,h)=>near(v,R.cnPath.cgo_home.back.backup[h]))&&R.cnPath.cgo_home.back.moved[13]>10"));
  ev("S.links[3].cut=20;compute()");
  assert.ok(ev("R.cnPath.cgo_home.back.moved.every(x=>!x)&&R.cnPath.cgo_home.out.moved[13]>0"));
  assert.ok(ev("ocnPathPanel(ocnView()).includes('CN2 GIA')"));
});
test('evening policies claim just their service hours and survive observed time, worker transport and reload',t=>{
  const ev=setup(t);
  assert.ok(ev("route('two','one','','peak','video')"));
  assert.ok(ev("R.cnPath.cgo_video.out.asked.every((g,h)=>(g>0)===(h>=11&&h<15))"));
  assert.ok(ev("route('three','three','','off')"));
  assert.ok(ev("R.cnPath.cgo_home.back.asked.every((g,h)=>(g>0)===(h<11||h>=15))"));
  const old=ev('R.cnPath.cgo_video.out.moved[11]');
  assert.ok(old>0);
  ev("hubObserve(12);S.links[1].cut=30;compute()");
  assert.equal(ev('R.cnPath.cgo_video.out.moved[11]'),old);
  assert.equal(ev('R.cnPath.cgo_video.out.moved[12]'),0);
  const bytes=ev('JSON.stringify(R.cnPath)');
  ev(`{const {o,p,tr}=rwPack(R),c=structuredClone({o,p},{transfer:tr});R=rwUnpack(c.o,c.p);}`);
  assert.equal(ev('JSON.stringify(R.cnPath)'),bytes);
  ev('S=migrate(JSON.parse(JSON.stringify(S)));compute()');
  assert.equal(ev("S.hub.cnPath.rules.length"),2);
  assert.equal(ev("R.cnPath.cgo_video.out.moved[11]"),old);
  assert.equal(ev("ocnPathClean({rules:[null,{},...S.hub.cnPath.rules,...S.hub.cnPath.rules],leases:[{},null]},S).rules.length"),2);
});
test('seven public products keep legacy contracts and expose load-sensitive peak loss',t=>{
  const ev=setup(t);
  assert.equal(ev(`['ctg','cn2','cn2','cug','cui','cmi','cm2'].map((n,i)=>ocnPathProduct(n,i===2)).join(',')`),'163,CN2 GT,CN2 GIA,4837,9929,CMI,CMIN2');
  const prior=ev('JSON.stringify(S.transit)');
  assert.ok(ev("route('one','one')"));
  assert.equal(ev('JSON.stringify(S.transit)'),prior);
  assert.ok(ev("const z=R.cnPath.cgo_home.out; z.moved[13]/z.asked[13]<z.moved[7]/z.asked[7]"));
  for(const net of ['cn2','cui','cm2']){
    ev(`S.transit[1].net='${net}';S.transit[1].tier=0;route('one','two');`);
    const before=ev('R.cnPath.cgo_home.back.moved[13]');
    ev("S.transit[1].tier=3;compute()");
    assert.ok(ev('R.cnPath.cgo_home.back.moved[13]')>before+10);
  }
});
test('licensed IGWs, carrier families, offshore landings, stub transit, Broadnet hierarchy and domestic caches',t=>{
  const ev=setup(t);
  assert.equal(ev("Object.keys(CN_IGW).sort().join(',')"),'gzh,hak,kmg,nng,pek,qdo,sha');
  assert.ok(ev(`Object.entries(CN_IGW).every(([c,allowed])=>['ctg','cn2','cug','cui','cmi','cm2'].every(n=>
    ocnPathPort(tx(n,c,n))===allowed.includes(CN_IGW_GROUP[n])))`));
  assert.ok(ev(`NETS.filter(n=>n.cn&&(['ctc','cun','cmb','cgb'].includes(n.id)||n.id.startsWith('idc')||n.up?.includes('cgb'))).every(n=>n.pops.every(cnCity))&&
    NETS.filter(n=>n.cn&&n.up?.includes('cgb')).every(n=>n.up.length===1&&n.pops.every(c=>!ixMember(c,n.id)))&&!cacheOkAt(NET.ggl,'cgo')`));
  ev("S.transit.push(tx('hk','hkg','cn2',4,true));route('one','hk')");
  assert.ok(ev("R.cnPath.cgo_home.back.moved[13]>0"));
  ev(`S.links[2].cut=30;site('szx');site('fnj');S.links.push(wire('e','cgo','szx'),wire('f','szx','hkg'),wire('g','cgo','fnj'),wire('h','fnj','hkg'));
    S.links[0].cut=S.links[1].cut=S.links[3].cut=30;compute()`);
  assert.ok(ev("R.cnPath.cgo_home.back.moved.every(x=>!x)&&!R.load.g&&!R.load.h"));
  ev("S.links[1].cut=0;S.links[5].l2Only=true;compute()");
  assert.ok(ev("R.cnPath.cgo_home.back.moved.every(x=>!x)"));
  ev("S.links[5].l2Only=false;compute()");
  assert.ok(ev("R.cnPath.cgo_home.back.moved[13]>0&&R.load.f>0&&!R.load.g&&!R.load.h"));
});
test('local capacity needs four live networks, private Broadnet aggregation, and spare headroom at the router',t=>{
  const ev=setup(t);
  ev(`delete S.pops.cgo.bb;S.transit.push(...['ctc','cun','cmb'].map(n=>tx(n,'cgo',n,2)));
    S.pni=[{id:'p',city:'cgo',net:'cgb',tier:1,n:1}];compute();window.lanes=()=>ocnPathAccess('cgo',R)`);
  assert.ok(ev("ocnPathLines(lanes())===4&&ocnPathTriple(lanes())"));
  assert.ok(ev("ocnPathLocal('cgo',lanes(),R).some(x=>x.id==='hnb'&&x.via==='cgb'&&x.quality>0)"));
  assert.ok(ev("ocnPathLocal('cgo',lanes(),R).filter(x=>x.id.startsWith('idc')&&x.quality>0).length>=2"));
  ev("S.transit.at(-1).down=30;compute()");
  assert.ok(ev("ocnPathLines(lanes())===3&&!ocnPathTriple(lanes())"));
  ev("S.pni=[];compute();R.useT.ctc=PORT[2].g-1");
  assert.ok(ev("ocnPathLines(lanes(),40)===1&&ocnPathLocal('cgo',lanes(),R).find(x=>x.id==='hnb').quality===0"));
  ev('R.nodeLoad.cgo=R.nodeCap.cgo');
  assert.equal(ev('ocnPathLines(lanes())'),0);
});
test('private IPLC books its named L2 path and stops paying on a failed hop, with no public overflow',t=>{
  const ev=setup(t);
  ev("S.links[2].l2Only=true;compute();window.bid=ocnPathQuote('cgo',10)");
  assert.ok(ev("!ocnPathAct('cnPathLease',{a:'cgo',ticket:'stale'})&&ocnPathAct('cnPathLease',{a:'cgo',ticket:ocnPathTicket(bid)})"));
  ev("compute()");
  assert.ok(ev("R.l2.iepl_cgo===10&&R.load.c===10&&ocnPathFinance(R).income>0&&!ocnPathQuote('cgo',10)"));
  ev("S.links[2].cut=30;compute()");
  assert.ok(ev("!R.l2.iepl_cgo&&ocnPathFinance(R).income===0&&ocnPathFinance(R).cost>0"));
  ev("S.day+=90;ocnPathDay(R)");
  assert.equal(ev("S.hub.cnPath.leases.length"),0);
});
