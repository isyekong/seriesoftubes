const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
// Usage: node scripts/upgrade-check.js /path/to/previous /path/to/new /tmp/upgrade.json
// Two builds, one origin, isolated profile. Local files and simulated slots only.
const [base,head,output]=process.argv.slice(2);
if(!base||!head||!output)throw Error('Expected two local build directories and a report path');
const version=dir=>JSON.parse(fs.readFileSync(path.join(dir,'version.json'),'utf8')).version;
const old=version(base),current=version(head),dirs={[old]:path.resolve(base),[current]:path.resolve(head)};
assert.notEqual(old,current,'use two different release versions');
const events=[],errors=[],urls=[],result={origin:'http://localhost',serviceWorker:'registered by QA at load using the unmodified sw.js for each build',browser:null,events,errors,outside:[],result:'running',builds:{}};
for(const [v,dir] of Object.entries(dirs)){const {build,buildTs}=JSON.parse(fs.readFileSync(dir+'/version.json'));result.builds[v]={build,buildTs,bytes:fs.statSync(dir+'/index.html').size};}
let serving=old,down=false,origin,context,browser;
const saveReport=()=>fs.writeFileSync(output,JSON.stringify(result,null,2));
function event(step,data={}){events.push({step,...data});saveReport();console.log(step,JSON.stringify(data));}
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,origin),dir=dirs[serving];
 if(down){req.socket.destroy();return;}
 const f=path.join(dir,u.pathname==='/'?'index.html':u.pathname);
 res.setHeader('Cache-Control','no-cache');
 if(u.pathname.startsWith('/api/')){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({configured:false,user:null}));}
 if(!f.startsWith(dir+'/')||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end('');return;}
 if(['/', '/sw.js', '/version.json'].includes(u.pathname))urls.push(serving+u.pathname);
 const typ={'.html':'text/html; charset=utf-8','.woff2':'font/woff2','.js':'application/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream';
 res.writeHead(200,{'Content-Type':typ});fs.createReadStream(f).pipe(res);
});
async function onceContext(legacy){
 context=await browser.newContext({serviceWorkers:'allow',viewport:{width:1010,height:705},locale:'zh-CN',deviceScaleFactor:1});
 context.setDefaultTimeout(60000);context.setDefaultNavigationTimeout(90000);
 await context.route(/^https?:\/\/(?!localhost:)/,r=>{const u=new URL(r.request().url());if(u.origin===origin||['blob:','data:'].includes(u.protocol))return r.continue();result.outside.push(u.origin);return r.abort()});
 // Chromium treats localhost HTTP as a secure context. Register each unmodified shipped sw.js
 // on load because production registration is gated to HTTPS and the test server has no trusted cert.
 await context.addInitScript(raw=>{
  addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(e=>console.error(String(e))));
  localStorage.setItem('sot-tut','1');localStorage.setItem('sot-mute','1');localStorage.setItem('sot-lang','zh');localStorage.setItem('sot-anim','off');
  if(raw&&!localStorage.getItem('qa48-legacy')){localStorage.setItem('sot-save-v1',raw);localStorage.setItem('qa48-legacy','1');}
 },legacy||'');
}
async function tab(){
 const p=await context.newPage();
 p.on('console',m=>{if(m.type()==='error')console.log('browser',m.text().slice(0,180))});
 p.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)});
 await p.goto(origin+'/');return p;
}
async function waitFor(p,active=true){
 await p.waitForFunction(active?()=>typeof S==='object'&&!!S&&UI.started&&UI.slot:()=>typeof UI==='object'&&!UI.started&&$('titleResume')!==null,null,{polling:160});
 await p.evaluate(()=>{if(UI.started)setSpeed(0);if(UI.started&&!$('modal').hidden)closeModal()});
}
const swInfo=p=>p.evaluate(async()=>({version:APP_VERSION,online:navigator.onLine,sw:!!navigator.serviceWorker?.controller,caches:await caches.keys()}));
async function expectSW(p,v){
 const reg=await p.evaluate(async()=>{try{const r=await navigator.serviceWorker.getRegistration();return r?.active?.state||r?.installing?.state||'missing';}catch(e){return e.message;}});
 console.log('SW registration state:',reg); const deadline=Date.now()+60000;
 let sw;
 do{
  sw=await swInfo(p);
  if(sw.sw&&sw.caches.some(k=>k.startsWith('sot-'+v+'-'))&&sw.caches.length===1){assert.equal(sw.version,v);return sw;}
  await p.waitForTimeout(300);
 }while(Date.now()<deadline);
 throw Error('SW did not activate '+JSON.stringify(sw));
}
async function start(p,name,city,pad=false){
 await waitFor(p,false);
 await p.evaluate(({name,city,pad})=>{
  ACT.titleStep({s:'co'});UI.nm=name;ACT.pickStart({city});ACT.titleStep({s:'lvl'});ACT.titleLv({l:'relaxed'});ACT.start({});
  if(UI.pendGame)ACT.pitchSkip({});
  if(!S)throw Error('did not create '+name);setSpeed(0);closeModal();
  ACT.launchBB({city:S.home});ACT.buyTransit({city:S.home,net:NETS.find(n=>sellsAt(n,S.home)).id,tier:0});
  if(pad)S.qa48Pad='ABCD'.repeat(275000);
  dayTick();dayTick();save(true);
 },{name,city,pad});
 return verify(p,'create '+name,serving,null,pad);
}
async function verify(p,step,version,expected,gz=false){
 await waitFor(p);
 const info=await p.evaluate(async()=>{
   await new Promise(ok=>whenIdle(ok));
   const id=UI.slot,raw=slotRaw(id),isGz=raw.startsWith(GZ),saved=JSON.parse(isGz?await gunzip(raw):raw);
   const index=slotIdx().find(s=>s.id===id);
   const fields=s=>({id,name:s.name,home:s.home,asn:s.asn,day:s.day,cash:Math.round(s.cash*100),mode:s.mode,charter:s.charter,pops:Object.keys(s.pops).sort(),transit:s.transit.map(t=>t.net+':'+t.tier),bb:!!s.pops[s.home].bb,extra:s.qa48Pad?.length||0,seeded:Number.isInteger(s.seed0)});
   return {version:APP_VERSION,online:navigator.onLine,gz:isGz,size:raw.length,session:sessionStorage.getItem(SLOT_SS),seq:saved.sv?.seq,index:{id:index?.id,seq:index?.seq,broken:index?.broken,day:index?.day},live:fields(S),disk:fields(saved),slots:slotIdx().length};
 });
 event(step,info);assert.equal(info.version,version);
 assert.equal(info.gz,gz);assert.equal(info.session,info.live.id);assert.equal(info.index.id,info.live.id);assert.equal(info.index.broken,false);assert.equal(info.seq,info.index.seq);
 assert.equal(info.live.day,info.index.day);assert.deepEqual(info.live,info.disk);assert.equal(info.live.bb,true);assert.equal(info.live.transit.length,1);
 if(expected)assert.deepEqual(info.live,expected);
 return info.live;
}
async function advance(p,name){
 await p.evaluate(async n=>{setSpeed(0);closeModal();S.name=n;dayTick();save(true);await new Promise(ok=>whenIdle(ok));},name);
}
async function changeOffline(on){
 down=on;await context.setOffline(on);event(on?'disconnect browser and local HTTP server':'network restored',{serving});
}
async function upgrade(p,v){
 await p.evaluate(()=>{closeModal();checkUpdate(true);});
 await p.waitForSelector('#update [data-act=updateNow]');
 event('update offered',{key:await p.evaluate(()=>UI.updAvailKey),from:await swInfo(p)});
 await Promise.all([p.waitForNavigation({waitUntil:'load'}),p.locator('#update [data-act=updateNow]').click()]);
 await waitFor(p);event('upgrade via update button',await expectSW(p,v));
}
async function rebootDuringWrite(p){
 await Promise.all([p.waitForNavigation({waitUntil:'load'}),p.evaluate(()=>{
   setSpeed(0);closeModal();S.name='pre-write';save(true);
   if(!UI.gzBusy)throw Error('test needs in-flight gzip');S.name='after-write';ACT.updateNow();
 })]);
 await waitFor(p);
}
async function damaged(p,version){
 const check=await p.evaluate(()=>{
  const raw=localStorage.getItem(SLOT_K+'broken'),ent=slotIdx(true).find(x=>x.id==='broken');
  return {version:APP_VERSION,found:!!ent,same:raw==='qa48 damaged save',marked:!!ent?.broken,count:slotIdx().length};
 });
 event('damaged slot inspection',check);assert.equal(check.version,version);assert.equal(check.found,true);assert.equal(check.same,true);
}
async function run(){
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));origin='http://localhost:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.PERF_CHROME||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox','--disable-gpu','--disable-background-networking','--disable-sync','--no-first-run','--disable-extensions']});
 result.browser=browser.version();
 await onceContext();
 const a=await tab();await waitFor(a,false);event(`${old} fresh origin`,await expectSW(a,old));
 let alpha=await start(a,'alpha','fra');
 const legacy=await a.evaluate(()=>slotRaw(UI.slot));
 if(old==='1.0.0')assert.equal(alpha.seeded,false);
 const b=await tab();event('B startup',await b.evaluate(()=>({started:UI.started,status:$('modal')?.className,slot:UI.slot,ready:document.readyState})));await waitFor(b,false);
 assert.ok(await b.evaluate(id=>slotBusy(id),alpha.id));
 let beta=await start(b,'beta','ams',true);
 assert.notEqual(beta.id,alpha.id);
 await a.evaluate(()=>{localStorage.setItem(SLOT_K+'broken','qa48 damaged save');slotIdx(true)});
 await damaged(a,old);
 await changeOffline(true);
 await advance(a,'alpha-offline');await advance(b,'beta-offline');
 alpha=await verify(a,`${old} A offline write`,old);
 beta=await verify(b,`${old} B offline compressed write`,old,null,true);
 serving=current;
 await a.reload();await verify(a,`A cached ${old} while server changed offline`,old,alpha);
 await changeOffline(false);
 await upgrade(a,current);await verify(a,'A after upgrade',current,alpha);
 await verify(b,'B remains live on old page',old,beta,true);
 await advance(a,'alpha-current');await advance(b,'beta-mixed');
 alpha=await verify(a,'mixed versions A',current);beta=await verify(b,'mixed versions B',old,null,true);
 await b.reload();await verify(b,'B upgraded with original compressed slot',current,beta,true);await damaged(b,current);
 await changeOffline(true);
 await advance(a,'alpha-rc-offline');await advance(b,'beta-rc-offline');
 alpha=await verify(a,`${current} A offline write`,current);
 beta=await verify(b,`${current} B offline compressed write`,current,null,true);
 await rebootDuringWrite(b);
 beta={...beta,name:'after-write'};
 await verify(b,`${current} forced reload during gzip offline`,current,beta,true);
 await changeOffline(false);
 await a.evaluate(()=>ACT.toTitle());await waitFor(a,false);
 const marked=await a.evaluate(()=>slotIdx(true).find(x=>x.id==='broken')?.broken);
 if(!marked)await a.evaluate(()=>ACT.cont({id:'broken'}));
 await a.waitForFunction(()=>slotIdx().find(x=>x.id==='broken')?.broken);
 await damaged(a,current);
 const gamma=await start(a,'gamma-new','nyc');
 assert.ok(gamma.seeded);
 serving=old;
 await a.reload();await verify(a,`fresh ${current} slot rolled back to ${old}`,old,gamma);
 await verify(b,`B still on ${current}`,current,beta,true);
 await b.reload();await verify(b,`compressed B rolled back to ${old}`,old,beta,true);
 event('old SW after rollback',await expectSW(b,old));
 await damaged(b,old);
 await a.evaluate(id=>{ACT.toTitle();ACT.cont({id});},alpha.id);
 await verify(a,'original A reopened after rollback',old,alpha);
 await changeOffline(true);await b.reload();await verify(b,'offline cached B after rollback',old,beta,true);await changeOffline(false);
 await context.close();
 serving=current;await onceContext(legacy);
 const l=await tab();await waitFor(l);await l.evaluate(()=>save(true));
 const migrated=await verify(l,`single legacy key migrates on ${current}`,current);
 assert.equal(migrated.id,'main');assert.equal(migrated.name,'alpha');
 serving=old;await l.reload();await verify(l,`legacy main returns to ${old}`,old,migrated);
 await context.close();
 assert.deepEqual(errors,[]);assert.deepEqual(result.outside,[]);result.result='PASS';
}
run().catch(e=>{result.result='FAIL';result.failure=e.message;console.error(e.stack);process.exitCode=1}).finally(async()=>{
 result.urls=urls;saveReport();if(browser)await browser.close();server.closeAllConnections();server.close();
});
