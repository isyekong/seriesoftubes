#!/usr/bin/env node
// Optional local integration check with Miniflare 5 on NODE_PATH. Only
// throwaway D1, R2 and SQLite namespaces inside workerd. No remote account.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {Miniflare}=require('miniflare');
const {loadGameFedCtx,registerAndLogin,connectClientWs}=require('../tests/fed-do-relay.test.js');
const origin='https://local-game.invalid',now=()=>Math.floor(Date.now()/1000);
const root=path.resolve(__dirname,'..');
const modules={};
for(const name of ['index','admin-page','fed-relay-do','world','fed-economy','fed-alliance']){
  const file=name+'.js';
  modules[file]={type:'esm',contents:fs.readFileSync(path.join(root,'worker',file),'utf8')};
}
const runtime=new Miniflare({
  host:'127.0.0.1',workers:[{config:{
    name:'local',compatibilityDate:'2026-12-01',
    manifest:{mainModule:'index.js',modulesRoot:path.join(root,'worker'),modules},
    exports:{FedRelayDO:{type:'durable-object',storage:'sqlite'}},
    env:{
      DB:{type:'d1',name:'accounts',id:'local-db'},SAVES_BUCKET:{type:'r2',name:'local-saves'},
      FED_RELAY:{type:'durable-object',worker:'local',exportName:'FedRelayDO'},
      POW_BITS:{type:'text',value:'8'},FED_PUBLIC_URL:{type:'text',value:'wss://local-game.invalid/fed'},
      FED_SERVER_NAME:{type:'text',value:'Local Test'}
    }
  }}]
});
async function request(r){
  const headers=Object.fromEntries(r.headers);
  return runtime.dispatchFetch(r.url,{method:r.method,headers,body:r.body?await r.text():undefined});
}
const game=loadGameFedCtx(),sockets=[];
const command='sin|tok';
function client(ws){
  ws.accept();sockets.push(ws);
  let seq=0;
  return obj=>new Promise((resolve,reject)=>{
    const msg={...obj};
    if(obj.m!=='hello')msg.id=++seq;
    const timeout=setTimeout(()=>finish(Error('Timeout waiting for '+obj.m)),15000);
    const parts=[];
    function finish(err,value){
      clearTimeout(timeout);ws.removeEventListener('message',read);
      if(err)reject(err);else resolve(value);
    }
    function read(ev){
      try{
        const x=JSON.parse(ev.data);
        if(obj.m==='hello'?x.m!=='welcome'&&x.m!=='err':x.id!==msg.id)return;
        if(x.m==='fxview'){
          parts.push(...x.parts);
          if(!x.more)finish(null,JSON.parse(parts.join('')));
        }else finish(null,x);
      }catch(e){finish(e);}
    }
    ws.addEventListener('message',read);
    ws.send(JSON.stringify(msg));
  });
}
async function connect(account,key){
  const up=await connectClientWs(request,null,origin,account.cookie);
  assert.equal(up.status,101);
  const send=client(up.webSocket);
  const w=await send({m:'hello',vers:[1],role:'client',feats:['ix2','cloud']});
  assert.ok(w.feats?.includes('economy1'));
  const auth=await game.fedAuthMake(key.priv,w.node,w.server,now(),w.nonce,'wss://local-game.invalid/fed');
  assert.equal((await send(auth)).m,'ack');
  const line={k:command,g:400,free:400,ms:78,domains:['sea1']};
  const topology={cash:5e7,ack:0,lines:[line],sites:['tok','sin'].map(c=>({c,g:1000}))};
  const heartbeat=async()=>{
    const rec=await game.fedSignRec(key.priv,'state',{
      mode:'normal',pops:{tok:1,sin:2},traffic:[],total:500,tier1:false,shareCountry:false,
    },now());
    return send({m:'state',rec,topology});
  };
  let ack=await heartbeat();
  if(ack.code==='rate_limited'){
    await new Promise(resolve=>setTimeout(resolve,4100));
    ack=await heartbeat();
  }
  assert.equal(ack.m,'ack',ack.code);
  const ask=async(cmd={op:'list'})=>{
    const a=await send({m:'fx',v:1,cmd,key:key.pub,nonce:crypto.randomUUID(),slot:Math.floor(now()/300)*300,topology});
    if(a.m!=='err'){assert.equal(a.key,key.pub);topology.ack=a.wallet;}
    return a;
  };
  await ask();
  return {ask,account,key,ws:up.webSocket};
}
async function run(){
  const db=await runtime.getD1Database('DB');
  for(const file of fs.readdirSync(path.join(root,'migrations')).filter(x=>x.endsWith('.sql')).sort()){
    const script=fs.readFileSync(path.join(root,'migrations',file),'utf8').replace(/--[^\n]*/g,'');
    for(const query of script.split(';'))if(query.trim())await db.prepare(query).run();
  }
  const clients=[];
  for(const username of ['pioneer','homeland','supply']){
    const user=await registerAndLogin(request,null,origin,{
      username,email:username+'@example.com',displayName:username,password:crypto.randomUUID()+'Aa1!'
    });
    clients.push(await connect(user,await game.fedNewKey()));
  }
  const [a,b,c]=clients;
  const state=await a.ask(),rate=state.refs[command]||game.fxRef(command);
  const sale=await a.ask({op:'post',k:command,g:400,rate,term:8640});
  assert.equal(sale.orders?.length,1,sale.code);
  const buy={op:'buy',id:sale.orders[0].id,g:300,rate};
  const race=await Promise.all([b.ask(buy),c.ask(buy)]);
  assert.equal(race.filter(x=>x.code==='stock').length,1);
  assert.equal(race.find(x=>!x.code).leases[0].delivered,300);
  a.ws.close();
  const again=await connect(a.account,a.key);
  assert.equal((await again.ask()).orders[0].g,100);
  assert.equal((await again.ask({op:'cancel',id:buy.id})).orders.length,0);
  console.log('workerd: 3 accounts, signed state, 400G sale, 300G fill, 100G after reconnect, withdrawal OK');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  for(const ws of sockets)if(ws.readyState===1)ws.close();
  await runtime.dispose();
});
