const test = require('node:test');
const assert = require('node:assert/strict');
const {load}=require('./harness');
const actor=n=>Buffer.alloc(32,n).toString('base64url');
function joined(t,me=2){
  const g=load({seed:582,lang:'zh'}),{ev}=g;
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[])});
  ev(`ACT.start({});closeModal();S.cash=1e8;S.lvl=10;
    ACT.buildPop({city:'par'});closeModal();ACT.launchBB({city:'fra'});closeModal();
    S.pops.fra.rgen=S.pops.par.rgen=3;S.day=20;S.links=[];
    window.here='${actor(me)}';window.them='${actor(3)}';window.third='${actor(4)}';
    S.fed={...fedNewState(),on:true,key:{pub:here,priv:'${actor(7)}'},servers:['wss://test.example.net']};
    window.fxSession=()=>({srv:'room'});window.fxMine=()=>here;window.fedSoon=()=>{};
    window.utc=1800000000;window.frame=(r,z={})=>({v:1,slot:utc,rev:r,wallet:0,key:here,server:'room',
      players:[],refs:{},records:[],orders:[],leases:[],alliances:[],jobs:[],assets:[],challenges:[],...z});
    window.line=(o={})=>({id:'fiber',a:'fra',b:'par',kind:'df',sys:'roadm',own:true,mo:0,km:420,cut:0,ready:0,ch:['zr4'],pairs:1,trench:'west',...o});
    window.lease=(o={})=>({id:'lease',k:'fra|par',seller:here,buyer:them,g:100,delivered:100,rate:200,from:utc,until:utc+900,ms:5.3,domains:['west'],...o});
    window.reloadFx=()=>{S=JSON.parse(JSON.stringify(S));sanitize(S);compute()};compute();`);
  return ev;
}
test('Authoritative cumulative receipts apply once, survive forks and reject late, mixed, invalid or ranked messages',t=>{
  const ev=joined(t);
  ev("window.initial=S.cash;window.old=JSON.stringify(S);window.one=frame(2,{wallet:12345})");
  assert.ok(ev("fxReceive(one)&&fxReceive(one)&&fxView()===one&&S.cash===initial+12345"));
  assert.ok(ev("!fxReceive(frame(1))&&!fxReceive(frame(3,{slot:utc-300}))&&!fxReceive(frame(2,{wallet:99}))"));
  assert.ok(ev("!fxReceive(frame(3,{key:them}))&&!fxReceive(frame(3,{v:0}))&&!fxReceive(frame(3,{server:'other'}))&&!fxReceive(frame(3,{wallet:NaN}))"));
  ev("reloadFx()");
  assert.ok(ev("S.fed.fx.wallet===12345&&fxReceive(one)&&S.cash===initial+12345&&!fedPublic(S).fed.fx"));
  ev("window.nextView=frame(3,{wallet:-500,slot:utc+300});fxReceive(nextView)");
  assert.equal(ev("S.cash-initial"),-500);
  ev("S=JSON.parse(old);compute();fxReceive(nextView);fxReceive(nextView)");
  assert.equal(ev("S.cash-initial"),-500);
  assert.ok(ev("S.fed.ranked=true;!fxReceive(frame(4))&&!fxView()&&!fxTopology().lines.length"));
});
test('Seller inventory carves orders, leases, backup and venture shares once, respects failure and excludes leased wavelengths',t=>{
  const ev=joined(t);
  ev("S.links=[line(),line({id:'lease2',own:false})];compute();window.orig=nodeCap('fra');window.qty=()=>fxTopology().lines[0]");
  assert.ok(ev("qty().g===400&&qty().free===400&&qty().domains.length"));
  ev(`window.sold=frame(1,{orders:[{id:'offer',k:'fra|par',seller:here,g:40,until:utc+300}],leases:[lease()],
    jobs:[{id:'job',g:20,from:utc,until:utc+600,legs:[{seller:third,backup:here,k:'fra|par'}]}],
    assets:[{id:'a',by:here,g:80,k:'fra|par',kind:'cable',from:utc,until:utc+600,parts:[{key:here,g:40},{key:them,g:40}]}]});`);
  assert.ok(ev("fxReceive(sold)&&fxHeld('fra|par')===200&&dfCap0(S.links[0])===200&&dfCap0(S.links[1])===400"));
  assert.ok(ev("qty().g===400&&qty().free===400&&nodeCap('fra')===orig-200"));
  ev("S.links[0].cut=S.day+5;compute()");
  assert.equal(ev("qty().free"),0);
  ev("S.day+=100;compute()");
  assert.ok(ev("fxHeld('fra|par')===200&&qty().free===400&&dfCap0(S.links[0])===200"));
  ev("fxReceive(frame(2,{slot:utc+1200}));compute()");
  assert.ok(ev("!fxHeld('fra|par')&&nodeCap('fra')===orig&&dfCap0(S.links[0])===400"));
});
test('Buyer waves are usable virtual links, including site and project shares, but are never resale stock',t=>{
  const ev=joined(t);
  ev(`window.base=portsUsed('fra');window.orig=nodeCap('fra');
    S.biz=[{type:'l2vpn',id:'cx',bw:170,rate:100,city:'fra',city2:'par',reqs:[]}];
    window.leaseIn=lease({seller:them,buyer:here});
    window.bought=frame(1,{leases:[leaseIn],assets:[
    {id:'part',by:third,g:80,k:'fra|par',kind:'cable',from:utc,until:utc+900,parts:[{key:here,g:40}]},
    {id:'dc',by:third,g:80,c:'fra',kind:'site',from:utc,until:utc+900,parts:[{key:here,g:25}]}
    ]});`);
  assert.ok(ev("fxReceive(bought)&&!S.links.length&&R.fx.links.length===2&&!fxTopology().lines.length"));
  assert.ok(ev("portsUsed('fra')===base+1&&nodeCap('fra')===orig+25&&R.l2.cx===140"));
  assert.equal(ev("linkLat(R.fx.links[0])"),5.3);
  ev("reloadFx()");
  assert.equal(ev("R.l2.cx"),140);
  ev("fxReceive(frame(2,{slot:utc+300,leases:[{...leaseIn,delivered:30}]}))");
  assert.ok(Math.abs(ev("R.l2.cx")-30)<1e-8);
  ev("fxReceive(frame(3,{slot:utc+900}))");
  assert.ok(ev("!R.l2.cx&&portsUsed('fra')===base&&nodeCap('fra')===orig"));
});
test('Alliance IX competes for real ports and routes to a member until an exit receipt revokes it',t=>{
  const ev=joined(t);
  ev(`S.fedn=fednClean({nets:[{k:them,asn:4200000012,st:'active',q:1000,tr:1e8,pol:'open',pops:['fra'],ix:[],mix:[800,100,100],name:'IX Partner'}]});
    compute();window.base=portsUsed('fra');
    window.join=frame(1,{alliances:[{id:'ally',c:'fra',members:[{key:here,g:100,pref:'high'},{key:them,g:25}]}]});
    S.pops.fra.bb.d=25;`);
  assert.ok(ev("fxReceive(join)&&portsUsed('fra')===base+1&&R.fx.ix.length===1&&R.fx.ix[0].pref==='high'"));
  assert.ok(ev("R.useIx['fxially-'+fedNetId(them)]>0"));
  assert.ok(ev("fxReceive(frame(2))&&portsUsed('fra')===base&&R.fx.ix.length===0&&!R.useIx['fxially-'+fedNetId(them)]"));
});
test('Three clients exchange their actual spare capacity with the authoritative market and reconcile once after a UTC month',async t=>{
  const {fxHandle}=await import('../worker/fed-economy.js');
  const [seller,buyer,other]=[2,3,4].map(n=>joined(t,n));
  const room={cfg:{serverId:'room'},kvGet:()=>null,kvPut(){},
    sqlFirst(sql,k){return sql.includes('excluded')?null:{user_id:k,net_name:'net',active:1}}};
  let slot=1800000000,seq=0;
  function command(ev,cmd={op:'list'}){
    const key=ev('here'),topology=JSON.parse(ev('JSON.stringify(fxTopology())'));
    const response=fxHandle(room,{userId:key,proved:[key]},
      {key,slot,v:1,cmd,topology,nonce:'physical'+(++seq)},slot);
    if(response.error)return response;
    assert.ok(ev('fxReceive('+JSON.stringify(response.view)+')'));
    return response.view;
  }
  for(const ev of [seller,buyer,other])ev('for(const goal of GOALS)S.done[goal.id]=0;window.opening=S.cash');
  seller('S.links=[line()];compute()');
  const k='fra|par',rate=seller("fxRef('fra|par')");
  const offer=command(seller,{op:'post',k,rate,g:400,term:8640}).orders[0];
  assert.equal(seller('dfCap0(S.links[0])'),0);
  const buy={op:'buy',id:offer.id,rate,g:300};
  assert.equal(command(buyer,buy).leases[0].delivered,300);
  assert.ok(command(other,buy).error);
  assert.equal(command(other,{...buy,g:100}).leases[0].delivered,100);
  assert.equal(buyer('R.fx.links[0].fx.g'),300);
  assert.equal(other('R.fx.links[0].fx.g'),100);
  slot+=8640*300;
  for(const ev of [seller,buyer,other]){command(ev);command(ev);assert.equal(ev("R.fx.links.length"),0);}
  assert.equal(seller('S.cash-opening'),400*rate);
  assert.equal(buyer('S.cash-opening'),-300*rate);
  assert.equal(other('S.cash-opening'),-100*rate);
  assert.equal(seller('dfCap0(S.links[0])'),400);
});
test('CN handoff never bypasses the gateway policy or exposes excluded sites',t=>{
  const ev=joined(t);
  ev(`for(const c of ['fnj','pek'])S.pops[c]={...S.pops.par,bb:null};
    S.cnLic=null;compute();window.leg=lease({k:'fra|pek',buyer:here,seller:them});fxReceive(frame(1,{leases:[leg]}));`);
  assert.ok(ev("R.fx.links.length===0&&!fxTopology().sites.some(x=>(x.c==='fnj'||x.c==='pek')&&x.g)"));
  ev("S.cnLic={state:'ok',native:true};compute()");
  assert.ok(ev("R.fx.links.length===1&&R.fx.links[0].l2Only"));
  ev("S.fed.on=false;compute()");
  assert.ok(ev("!R.fx&&!lpAll().some(l=>l.fx)"));
});
test('An active joint asset locks exactly the cable or acquired physical plant, never parallel leased glass or a customer book',t=>{
  const ev=joined(t);
  ev(`opsStart();S.hub.market.reserve=0;
    window.row={g:40,cap:400,cc:CITY.par.cc,c:'par',sea:false,build:0,life:12,term:330,end:900,book:500000,rate:33000,rent:18500,name:'Trunk'};
    window.purchase={id:'ma77',mode:'plant',reason:'sale',k:'access',from:S.day,until:S.day+60,home:'fra',start:S.day,
      price:500000,share:1,cash:-500000,debt:300000,rows:[row]};
    S.links=[line(),line({id:'sea',sub:true}),line({id:'lease',own:false,sub:true})];
    if(!maInstall(purchase))throw new Error('plant was not installed');
    maBegin(purchase);S.hub.ma.deals.push(purchase);compute();
    window.plants=()=>fxTopology().lines[0].plants;
    window.asset={id:'b',by:here,g:160,k:'fra|par',kind:'estate',from:utc,until:utc+600,
      parts:[{key:here,g:40},{key:them,g:120}]};`);
  assert.equal(ev("plants().map(x=>x.kind).sort().join(',')"),'cable,estate');
  assert.ok(ev("purchase.mode='clients';plants().every(x=>x.kind==='cable')"));
  ev("purchase.mode='plant';asset.plant=plants().find(x=>x.kind==='estate').id;fxReceive(frame(2,{assets:[asset]}))");
  assert.ok(ev("maPlantLocked(row)&&R.fx.byId['$'+row.link]===120&&!R.fx.byId.$fiber"));
  ev("S.links.find(l=>l.id===row.link).cut=S.day+2;compute()");
  assert.ok(ev("!R.fx.byId['$'+row.link]&&!R.fx.byId.$fiber&&!R.fx.byId.$sea"));
});
