#!/usr/bin/env node
// Run the actual single page and its Blob routing worker without a relay,
// external assets, production storage or an application server.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {assemble}=require('./lib/page');
const fs=require('node:fs');
const huge=require('./lib/ops-fixture');
const html=assemble({dev:false}).html;
async function inspect(browser){
  const errors=[];
  const page=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('[tubes]'))errors.push(m.text());});
  await page.addInitScript(()=>{
    window.__TUBES_TEST__=true;
    localStorage.setItem('sot-lang','zh');
    let seed=5219;
    window.__seed=n=>{seed=n;};
    Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  });
  await page.route('**/*',route=>{
    if(route.request().resourceType()==='document')return route.fulfill({contentType:'text/html',body:html});
    if(route.request().url().includes('/i18n/zh'))return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(require.resolve('../site/i18n/zh.js'))});
    return route.abort();
  });
  await page.goto('https://tests.invalid/');
  await page.evaluate(`UI.pitched=true;UI.startCity='fra';ACT.start({});closeModal();S.cash=1e10;S.lvl=22;
    ACT.buildPop({city:'par'});closeModal();S.rules.chaos='none';
    for(const c of ['fra','par'])S.pops[c].rgen=RG_TOP;
    S.links=[{a:'par',b:'fra',id:'fp',kind:'wave',tier:3,ready:0,km:475,cut:0,trench:'t',mo:4000}];
    S.day=20;opsStart(false);compute();dayTick();UI.sel=null;UI.leftOpen=false;UI.speed=0;resize();draw(0);`);
  if(process.argv.includes('--session')||process.argv.includes('--tour')){
    await require('./lib/ops-tour')(page,process.argv.includes('--session'));
    assert.deepEqual(errors,[]);
    return page.close();
  }
  const views=[
    ...['home','tide','market','china','capital','clients','report','atlas','plant','alliance','tech','industry','major','cnTrade'].map(tab=>[tab,`hubOpen({tab:'${tab}'})`]),
    ...['compare','buy','priority'].map(part=>[part,`closeModal();ACT.hubPanel({id:'fp',part:'${part}'})`]),
    ['map',"ACT.hubDo({action:'tideMap',d:{id:'fp'}});draw(0)"]
  ];
  const issues=[];
  for(const [width,height] of [[360,780],[812,375],[1366,850]]){
    await page.setViewportSize({width,height});
    for(const theme of ['light','dark']){
      await page.evaluate(`UI.theme='${theme}';applyTheme();resize();`);
      for(const [name,code] of views){
        await page.evaluate(code);
        const over=await page.evaluate(()=>[...document.querySelectorAll('.hub-body,.hub-card,.hub-sheet,#tideBar,#hubAtlasBar,.hub-select select')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth,e.textContent.slice(0,38)]));
        if(over.length)issues.push({name,width,theme,over});
      }
    }
  }
  assert.deepEqual(issues,[]);
  await page.evaluate("S.name='private@example.com';hubOpen({tab:'report'})");
  for(const career of [false,true]){
    if(career)await page.locator('[data-act="empireChoose"]').nth(1).click();
    for(const json of [false,true]){
      const event=page.waitForEvent('download',{timeout:20000});
      await page.locator('[data-act="empireShare"]').nth(+json).click();
      const dl=await event;
      const data=fs.readFileSync(await dl.path());
      assert.equal(dl.suggestedFilename(),'network-'+(career?'history-':'year-')+'1.'+(json?'json':'png'));
      assert.equal(data.indexOf('private@example.com'),-1);
      if(json)assert.equal(JSON.parse(data)[0].days,1);
      else{
        assert.equal(data.subarray(1,4).toString(),'PNG');
        assert.equal(data.readUInt32BE(16),1920);assert.equal(data.readUInt32BE(20),1200);
      }
      if(!json&&!career&&process.env.OPS_CARD)fs.writeFileSync(process.env.OPS_CARD,data);
      await dl.delete();
    }
  }
  console.log('Map and sheets:',views.length*6,'views checked, 4 private exports verified');
  if(!process.argv.includes('--layout')){
    await page.evaluate(data=>{window.source=data;},JSON.stringify(huge));
    await page.evaluate(`closeModal();S=migrate(JSON.parse(window.source));S.day=29;S.nextFail=S.nextEvent=1e9;
      UI.started=true;UI.speed=8;S.rules.chaos='none';S.chartSet=true;S.rng=100042;compute();opsStart(true);compute();
      window.__seed(5219);window.__TUBES_TEST__=false;acc=0;`);
    const stats=await page.evaluate(`(async()=>{
      const dt=[];
      for(let i=0;i<4;i++){
        const t=performance.now();UI.speed=8;
        await new Promise(resolve=>rwGo(dayRun(),undefined,resolve));
        renderHUD();dt.push(Math.round(performance.now()-t));
      }
      UI.speed=0;
      return {end:S.day,pops:Object.keys(S.pops).length,links:S.links.length,net:Math.round(S.cash-JSON.parse(window.source).cash),
        dead:RW.dead,calls:RW.stat.n,error:!!UI.tickErr,dt,bytes:new Blob([JSON.stringify(S)]).size};
    })()`);
    console.log(JSON.stringify(stats));
    assert.ok(!stats.dead&&!stats.error&&stats.end===33&&stats.calls>=4);
  }
  assert.deepEqual(errors,[]);
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true});
  try{await inspect(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
