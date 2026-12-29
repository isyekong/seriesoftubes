'use strict';
const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
let fxHandle,fxHeartbeat,Relay;
before(async()=>{
  ({fxHandle,fxHeartbeat}=await import('../worker/fed-economy.js'));
  ({FedRelayDO:Relay}=await import('../worker/fed-relay-do.js'));
});

const BASE=20000*86400,DAY=86400,SLOT=300,K='fra|par';
const key=i=>{const b=Buffer.alloc(32,47);b.writeUInt32BE(i);return b.toString('base64url');};
const A=key(0),B=key(1),C=key(2);
const profile=(cash=1e8,ack=0)=>({cash,ack,
  lines:[{k:K,g:10000,free:10000,ms:15,domains:['id1'],plants:[{kind:'cable',id:'sea',g:10000}]}],
  sites:[{c:'fra',g:20000},{c:'par',g:20000}]});
function room(t){
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  sql.exec('CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);'+
    'CREATE TABLE identities (pub_key TEXT PRIMARY KEY,user_id TEXT,net_name TEXT,active INTEGER);'+
    'CREATE TABLE excluded (pub_key TEXT PRIMARY KEY)');
  const add=sql.prepare('INSERT INTO identities VALUES (?,?,?,1)');
  for(let i=0;i<=512;i++)add.run(key(i),key(i),'网络'+i);
  const d=Object.create(Relay.prototype);
  let nonce=0;
  Object.assign(d,{cfg:{serverId:'test'},reads:0,transactions:0,sql,
    ctx:{storage:{transactionSync(fn){
      d.transactions++;
      sql.exec('BEGIN');
      try{const value=fn();sql.exec('COMMIT');return value;}
      catch(e){sql.exec('ROLLBACK');throw e;}
    }}},
    sqlRun(q,...p){
      if(this.fail===p[0])throw Error('storage full');
      return sql.prepare(q).run(...p);
    },
    sqlAll(q,...p){this.reads++;return sql.prepare(q).all(...p);},
    async ensureInit(){},nowSec(){return BASE;},
    getSess(){return {phase:'ready',userId:A,proved:[A]};},setSess(){},
    ask(k,cmd={op:'list'},topology=null,at=BASE,id='request_'+(++nonce)){
      return fxHandle(d,{userId:k,proved:[k]},{v:1,key:k,cmd,slot:at,nonce:id,topology},at);
    },
  });
  return d;
}
function seed(d,n,p=profile()){
  d.ask(A,undefined,p);
  const s=d.exchange;
  for(let i=1;i<=n;i++){
    s.users[key(i)]={wallet:0,posted:0,p,records:[],requests:[]};
    s.leases.push({id:'deal'+i,seller:A,buyer:key(i),k:K,g:1,rate:300,term:i,from:BASE,
      until:BASE+SLOT*i,delivered:1,volume:0,paid:0});
  }
}
const post={op:'post',k:K,rate:486,g:100,term:288};

test('concurrent fills cannot oversell or reserve one day of collateral twice',async t=>{
  const d=room(t),id=d.ask(A,post,profile()).view.orders[0].id;
  const buy={op:'buy',id,rate:post.rate,g:25};
  const responses=await Promise.all(Array.from({length:64},async(_,i)=>d.ask(key(i+1),buy,profile())));
  assert.equal(responses.filter(x=>x.view).length,4);
  assert.equal(d.exchange.leases.reduce((n,x)=>n+x.g,0),100);
  const buyer=key(72),cash=1620;
  for(const [i,k] of [A,B].entries()){
    const sale=d.ask(k,post,profile()).view.orders.at(-1);
    const v=d.ask(buyer,{...buy,id:sale.id,g:100},profile(cash));
    assert.equal(v.error,i?'funds':undefined);
    if(!i){
      const lease=v.view.leases[0];
      assert.ok(d.ask(buyer,{op:'renew',id:lease.id,rate:lease.rate},profile(cash)).view);
    }
  }
  assert.equal(d.ask(buyer,undefined,profile(cash),BASE+DAY).view.wallet,-cash);
  assert.equal(d.ask(buyer,undefined,profile(0,-cash),BASE+2*DAY).view.wallet,-2*cash);
});

test('same-nonce invest and refund retries survive hibernation and stale cash acknowledgements',t=>{
  const d=room(t),a=profile(),b=profile();
  const id=d.ask(A,{op:'found',name:'Rings',dues:300},a).view.alliances[0].id;
  d.ask(A,{op:'invite',id,who:B},a);d.ask(B,{op:'join',id},b);
  const asset=d.ask(A,{op:'venture',id,k:K,plant:'sea',kind:'cable',g:100,
    parts:[{key:A,share:60},{key:B,share:40}]},a).view.assets[0];
  d.ask(A,{op:'invest',id:asset.id},a);
  const invest=()=>d.ask(B,{op:'invest',id:asset.id},b,BASE,'signed_once');
  const first=invest().view;
  d.exchange=null;
  assert.deepEqual(invest().view,first);
  assert.equal(d.ask(B,{op:'divest',id:asset.id},b,BASE,'signed_once').error,'conflict');
  const day=d.ask(B,undefined,b,BASE+DAY).view;
  assert.equal(day.wallet,first.wallet-10);
  assert.equal(day.alliances[0].bank,20);
  const exit=()=>d.ask(B,{op:'divest',id:asset.id},profile(1e8+day.wallet,day.wallet),BASE+DAY,'exit_once');
  const after=exit().view;
  assert.ok(after.wallet>day.wallet);
  d.exchange=null;
  assert.deepEqual(exit().view,after);
  assert.equal(d.ask(B,{op:'divest',id:asset.id},b,BASE+DAY).error,'stale');
  assert.equal(d.ask(B,undefined,null,BASE+DAY).view.wallet,after.wallet);
});

test('512 UTC expiries reconcile in a bounded number of table scans, and actual relay responses paginate',async t=>{
  const d=room(t);
  seed(d,512);
  const frames=[];
  const msg={m:'fx',key:A,id:17,cmd:{op:'list'},v:1};
  await d.webSocketMessage({send:text=>{
    assert.ok(Buffer.byteLength(text)<65536);
    frames.push(JSON.parse(text));
  }},JSON.stringify(msg));
  assert.ok(frames.length>1&&frames.at(-1).more===false&&frames.slice(0,-1).every(x=>x.more));
  assert.equal(JSON.parse(frames.flatMap(x=>x.parts).join('')).leases.length,512);
  assert.ok(d.reads<24,'batched roster reads');
  let touches=0;
  d.exchange.leases=new Proxy(d.exchange.leases,{get(a,k,r){
    if(typeof k==='string'&&/^\d+$/.test(k))touches++;
    return Reflect.get(a,k,r);
  }});
  const v=d.ask(A,undefined,null,BASE+2*DAY).view;
  assert.ok(touches<20*512,'no scans nested inside each lease or expiry date');
  assert.equal(v.leases.length,0);
  assert.equal(v.wallet,Array.from({length:512},(_,i)=>Math.round((i+1)*300/8640)).reduce((a,b)=>a+b));
  d.exchange=null;
  assert.equal(d.ask(A,undefined,null,BASE+2*DAY).view.wallet,v.wallet);
  assert.equal(d.transactions,0,'small checkpoints keep the one-row path');
});

test('a buyer port and a seller line recover independently as other leases end',t=>{
  const d=room(t);
  seed(d,3);
  const s=d.exchange;
  s.leases.forEach(x=>{x.g=400;x.term=8640;x.until=BASE+30*DAY;});
  // AB shares first with AC for ten days and the receiving ports with CB
  // for twenty. Its available G is 100, then 100, then 200.
  s.leases[1].until=BASE+10*DAY;
  Object.assign(s.leases[2],{seller:C,buyer:B,until:BASE+20*DAY});
  s.users[B].p={...profile(),sites:[{c:'fra',g:200},{c:'par',g:400}]};
  s.users[A].p.lines[0].free=300;
  const v=d.ask(B,undefined,null,BASE+30*DAY).view;
  assert.equal(v.wallet,-60000);
  assert.equal(d.exchange.users[A].posted,55000);
  assert.equal(d.exchange.users[C].posted,5000);
});

test('large snapshots use atomic SQLite pages, retain online and offline obligations and never publish failed writes',t=>{
  const d=room(t),p=profile();
  for(let i=0;i<80;i++)p.lines.push({k:'a'+i+'|b'+i,g:200,free:200,ms:40,
    domains:['longPlantID','longProviderID','landing1','landing2','conduitA','conduitB'],
    plants:[{id:'plant'+i,kind:'estate',g:200}]});
  while(JSON.stringify(p).length>15900)p.lines.pop();
  seed(d,119,p);
  for(const l of d.exchange.leases){l.term=4*288;l.g=10;l.until=BASE+4*DAY;}
  const rows=()=>d.sql.prepare('SELECT k,length(cast(v AS BLOB)) AS bytes FROM kv').all();
  fxHeartbeat(d,A,p,BASE+DAY);
  assert.equal(rows().length,0,'a midnight heartbeat performs no SQL writes');
  const first=d.ask(A,undefined,null,BASE+DAY).view;
  assert.ok(first.wallet>0&&rows().length>2&&rows().every(r=>r.bytes<=1600000));
  d.exchange=null;
  const loaded=d.ask(A,undefined,null,BASE+DAY).view;
  assert.equal(loaded.wallet,first.wallet);
  assert.equal(loaded.leases.length,119);
  d.fail='economy-v1:1';
  assert.equal(d.ask(A,undefined,null,BASE+2*DAY).error,'market_full');
  assert.equal(d.exchange.users[A].posted,first.wallet);
  d.exchange=null;
  assert.equal(d.ask(A,undefined,null,BASE+DAY).view.wallet,first.wallet);
  d.fail='';
  const next=d.ask(A,undefined,null,BASE+2*DAY).view;
  assert.equal(next.wallet,first.wallet*2);
  d.exchange=null;
  const end=d.ask(A,undefined,null,BASE+4*DAY).view;
  assert.equal(end.wallet,first.wallet*4);
  assert.equal(end.leases.length,0);
  assert.equal(rows().length,1,'old pages removed after shrinking back to a single row');
  assert.equal(d.kvGet('economy-v1').users[B].p,null,'passive topology not persisted after expiry');
});
