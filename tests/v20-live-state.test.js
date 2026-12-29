const test=require('node:test');
const assert=require('node:assert/strict');
const {fedPage,joinGame,settle,until,URL1,SERVERS_JSON}=require('./helpers/fed');

test('a delayed live state acknowledgement cannot duplicate a heartbeat or swallow later changes',async t=>{
  const p=fedPage({registry:SERVERS_JSON});
  t.after(()=>{p.dom.window.close();assert.deepEqual(p.errors,[]);});
  const n=p.net.node(URL1);
  await joinGame(p);
  assert.ok(await until(async()=>{await settle(5);return p.ev("fedStatus().state==='connected'");}));
  const send=n.send.bind(n),take=n.take.bind(n);
  let held=null,key;
  n.take=(ws,data)=>{
    const f=JSON.parse(data);
    if(f.m==='state'&&!held)key=f.id;
    take(ws,data);
  };
  n.send=(ws,f)=>{
    if(f.m==='ack'&&key!==undefined&&f.id===key&&!held){held=()=>send(ws,f);return;}
    send(ws,f);
  };
  const advance=async ms=>{p.net.advance(ms);await settle(100);};
  await advance(5000);
  assert.equal(n.states.length,1);
  assert.ok(held);
  await advance(10000);
  assert.equal(n.states.length,1,'a pending state is already on the wire');
  held();await settle(100);
  p.ev('S.pops.ams={...S.pops.fra}');
  await advance(10000);
  assert.equal(n.states.length,2);
  assert.equal(n.states[1].body.pops.ams,1);
  for(let i=0;i<17;i++)await advance(10000);
  assert.equal(n.states.length,2);
  await advance(10000);
  assert.equal(n.states.length,3);
  assert.equal(n.states[2].t-n.states[1].t,180);
});
