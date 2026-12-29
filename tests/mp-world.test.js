const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
const pub='P'.repeat(42)+'A';

function setup(t) {
  const {dom,ev,errors}=load({lang:'zh'}), w=dom.window;
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  ev("CLOUD.ready=true;CLOUD.configured=true;showTitle()");
  return {ev,w,find:s=>w.document.querySelector(s)};
}
const list = {total:2,online:1,offline:1,rows:[{key:pub,asn:64522,name:'North Sea',lastSeen:1770000000,online:false}],pages:1,page:0};

test('world presence is separate from cloud state and a filtered list never signs up a save', async t=>{
  const {ev,w,find}=setup(t);
  assert.ok(find('[data-act="worldRoster"]'));
  w.fetch=async path=>{
    assert.match(path,/^\/api\/mp\/world\?/);
    return Response.json(list);
  };
  await ev('ACT.worldRoster()');
  assert.equal(find('.world-totals strong').textContent,'2');
  assert.match(find('.world-list').textContent,/North Sea.*AS64522.*离线/s);
  find('#worldSearch').value='North Sea';
  await ev("ACT.worldFilter({filter:'offline'})");
  assert.equal(ev('WORLD.view.query'),'North Sea');
  assert.equal(ev('WORLD.view.filter'),'offline');
  ev('viewBack()');
  assert.ok(find('.title-roster'));
  ev("UI.nm='My ISP';ACT.start({});save(true);worldHud()");
  assert.equal(find('#hWorld').dataset.state,'solo');
  assert.match(find('#hWorldOnline').textContent,/1\/2/);
  assert.equal(find('#hCloud').dataset.state,'guest');
  assert.equal(ev('!!S.fed?.on'),false);
  assert.equal(find('#hWorld').dataset.act,'fuEntry');
});

test('guest can return to the world list from sign-in and a late reply cannot reopen it',async t=>{
  const {ev,w,find}=setup(t);
  w.fetch=async ()=>Response.json({...list,rows:[],guest:true});
  await ev('ACT.worldRoster()');
  find('[data-act="worldLogin"]').click();
  assert.ok(find('#clUser'));
  ev('ACT.cloudClose()');
  await new Promise(r=>setTimeout(r,10));
  assert.ok(find('.world-screen'));
  let resolve;
  w.fetch=()=>new Promise(r=>{resolve=r;});
  const task=ev('ACT.worldRefresh()');
  ev('ACT.worldBack()'); resolve(Response.json(list));
  await task;
  assert.equal(find('.world-screen'),null);
  assert.ok(find('.title-roster'));
});

test('ranked standings and previous season are read-only until the player confirms enrollment',async t=>{
  const {ev,w,find}=setup(t);
  const requests=[];
  w.fetch=async (path,options)=>{
    requests.push([path,options.method]);
    return Response.json({season:20508,previous:path.endsWith('=1'),leaders:[],teams:[],total:0});
  };
  await ev('ACT.worldLeague()');
  assert.match(find('.world-card').textContent,/28/);
  await ev('ACT.worldSeason()');
  assert.match(find('.world-card').textContent,/上赛季/);
  assert.deepEqual(requests,[['/api/mp/league?prev=0',undefined],['/api/mp/league?prev=1',undefined]]);
});

test('account changes hide the prior directory and ignore its response but preserve a login return', async t=>{
  const {ev,w,find}=setup(t);
  ev("cloudSetUser({id:'alice'})");
  w.fetch=async ()=>Response.json(list);
  await ev('ACT.worldRoster()');
  find('#worldSearch').value='North Sea';
  let reply;
  w.fetch=()=>new Promise(resolve=>{reply=resolve;});
  const inflight=ev('ACT.worldRefresh()');
  w.fetch=async ()=>Response.json({...list,rows:[],guest:true});
  ev('cloudSetUser(null)');
  assert.doesNotMatch(find('.world-panel').textContent,/North Sea/);
  reply(Response.json(list));
  await inflight;
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.ok(find('[data-act="worldLogin"]'));
  assert.equal(find('#worldSearch'),null);
  find('[data-act="worldLogin"]').click();
  const prior=ev('WORLD.view');
  ev("cloudSetUser({id:'bob'})");
  assert.equal(ev('WORLD.view'),prior);
  assert.equal(ev('WORLD.view.query'),'');
  assert.equal(ev('WORLD.view.data'),null);
});

test('a disconnect dismisses a pending league action and reconnect refreshes without enrolling',async t=>{
  const {ev,w,find}=setup(t);
  const methods=[];
  w.fetch=async (path,opts)=>{
    methods.push(opts.method||'GET');
    return Response.json({season:20508,leaders:[],teams:[],total:0});
  };
  ev(`UI.nm='My ISP';ACT.start({});if(UI.pendGame)ACT.pitchSkip();
    S.fed={on:true,key:{pub:'${pub}'},muted:[],servers:[fedSiteOriginUrl()]};
    window.conn='connected';
    fedStatus=()=>({state:conn,servers:[{url:fedSiteOriginUrl(),state:conn}]});`);
  await ev('ACT.worldLeague()');
  find('[data-act=worldDecision]').click();
  assert.ok(find('[data-act=worldAccept]'));
  ev("conn='offline';fedEmit('status',fedStatus())");
  assert.equal(find('[data-act=worldAccept]'),null);
  assert.equal(find('[data-act=worldDecision]'),null);
  assert.match(find('.world-card').textContent,/请先/);
  ev("conn='connected';fedEmit('status',fedStatus())");
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.ok(find('[data-act=worldDecision]'));
  assert.deepEqual(methods,['GET','GET']);
});

test('the most recent server wins within a minute, and account fields and seconds stay private',async ()=>{
  const {worldDirectory}=await import('../worker/world.js');
  const sample=(name,lastSeen,ranked)=>({players:[['account',{name,key:pub,asn:111,lastSeen,ranked,online:false,userId:'hidden'}]]});
  const dir=worldDirectory([sample('Alpha',60,false),sample('Zulu',113,true)],'account',new URLSearchParams('q=Zulu'));
  assert.equal(dir.total,1);
  assert.deepEqual(dir.rows,[{name:'Zulu',key:pub,asn:111,ranked:true,lastSeen:60,online:false,mine:true}]);
});

test('only the account owner gets the player badge, even with another network open locally',async t=>{
  const {ev,w,find}=setup(t);
  const other='Q'.repeat(42)+'A';
  ev(`cloudSetUser({id:'viewer'});ACT.start({});S.fed={...fedNewState(),key:{pub:'${pub}'}}`);
  // Public save imports retain the original network's public ID. That does not make it ours.
  const theirs={...list.rows[0],mine:false,ranked:false};
  const ours={...theirs,key:other,name:'My league network',mine:true,ranked:true};
  w.fetch=async path=>Response.json(path.includes('/world')?{...list,rows:[theirs,ours]}:{
    season:20508,total:2,teams:[],mine:other,
    leaders:[theirs,ours].map(({key,name,asn},i)=>({key,name,asn,rank:i+1,days:1,score:5,partners:0}))
  });
  const check=()=>{
    assert.equal(w.document.querySelectorAll('.world-row.mine').length,1);
    assert.equal(find('.world-row.mine strong').textContent,ours.name);
  };
  await ev('ACT.worldRoster()');
  check();
  await ev('ACT.worldLeague()');
  check();
});

test('a newer directory wins over a slow count sample and offline hides cached totals',async t=>{
  const {ev,w,find}=setup(t);
  let reply;
  w.fetch=async path=>path.endsWith('summary=1')?new Promise(r=>{reply=r;}):Response.json(list);
  const pulse=ev('worldPulse()');
  await ev('ACT.worldRoster()');
  reply(Response.json({online:1,total:15}));
  await pulse;
  assert.equal(ev('WORLD.counts.total'),2);
  ev('ACT.worldBack()');
  assert.match(find('.title-roster .world-num').textContent,/1\/2/);
  const late=ev('worldPulse()');
  w.__online(false);
  reply(Response.json({online:1,total:5}));
  await late;
  assert.equal(ev('WORLD.counts'),null);
  assert.equal(find('.title-roster .world-num').textContent,'');
});

test('pages start at the top and a failed filter does not relabel the previous results',async t=>{
  const {ev,w,find}=setup(t);
  const params=[];
  w.fetch=async path=>{
    const q=new URL(path,w.location).searchParams;
    params.push(q);
    const page=Number(q.get('page'));
    if(q.get('filter')==='online')return Response.json({}, {status:503});
    return Response.json({...list,pages:3,page});
  };
  await ev('ACT.worldRoster()');
  find('#modalCard').scrollTop=400;
  await ev('ACT.worldFilter({page:1})');
  assert.equal(find('#modalCard').scrollTop,0);
  assert.equal(params.at(-1).get('page'),'1');
  find('#worldSearch').value='North';
  await ev('ACT.worldFilter({page:2})');
  assert.equal(params.at(-1).get('page'),'0','new queries always begin at page one');
  await ev("ACT.worldFilter({filter:'online'})");
  assert.ok(find('.world-panel [role=alert]'));
  assert.doesNotMatch(find('.world-list').textContent,/North Sea/);
  assert.equal(find('#worldSearch').value,'North');
});

test('a closing socket no longer counts as online while the close callback is queued',async()=>{
  const {FedRelayDO}=await import('../worker/fed-relay-do.js');
  const {worldSummary,worldPopulation,worldDirectory}=await import('../worker/world.js');
  const socket={readyState:1},relay={
    getSockets:()=>[socket],getSess:()=>({proved:[pub]}),onlineKeysSet:FedRelayDO.prototype.onlineKeysSet,
    cfg:{ranked:false},nowSec:()=>1770000000,
    sqlAll:()=>[{pub_key:pub,user_id:'viewer',net_name:'North Sea',asn:64522,last_seen:1770000000}]
  };
  assert.equal(worldSummary(relay).online,1);
  socket.readyState=2;
  assert.equal(worldSummary(relay).online,0,'cached presence updates before a close event');
  const signed=worldDirectory([worldPopulation(relay)],'viewer',new URLSearchParams('filter=offline'));
  assert.equal(signed.rows[0].online,false);
  socket.readyState=3;
  assert.equal(worldSummary(relay).online,0);
});

test('both rooms merge before filtering and paging, with no details in guest responses',async()=>{
  const {worldDirectory}=await import('../worker/world.js');
  const row=(i,online,ranked=false)=>['person'+i,{
    name:(ranked?'League':'Casual')+i,key:(ranked?'r':'c')+i,asn:64500+i,ranked,online,lastSeen:1770000000+i
  }];
  const casual={players:Array.from({length:40},(_,i)=>row(i,i%2===0))};
  const league={players:[row(1,true,true),row(2,false,true),row(40,true,true)]};
  const directory=(query,user='person1')=>worldDirectory([casual,league],user,new URLSearchParams(query));
  const pages=[0,1,2].map(n=>directory('page='+n));
  assert.deepEqual(pages.map(p=>p.rows.length),[20,20,1]);
  const rows=pages.flatMap(p=>p.rows);
  assert.equal(new Set(rows.map(r=>r.asn)).size,41);
  assert.deepEqual(rows.filter(r=>r.mine).map(r=>r.key),['r1']);
  assert.equal(rows.find(r=>r.asn===64502).key,'c2');
  assert.equal(directory('filter=online&page=999').rows.length,2);
  assert.equal(directory('filter=offline').found,19);
  assert.deepEqual(directory('q=AS64501').rows.map(p=>p.key),['r1']);
  assert.equal(directory('q=Casual1&filter=offline').rows.some(p=>p.key==='c1'),false);
  const guest=directory('q=League',null);
  assert.deepEqual(guest,{guest:true,online:22,offline:19,total:41,rows:[]});
  assert.deepEqual(directory('summary=1&filter=offline').rows,[]);
});
