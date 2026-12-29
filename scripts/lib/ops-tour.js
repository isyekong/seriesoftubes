// Chromium, same real day generator as the large-network benchmark. Keep
// the session on the map for a year, without a forced modal dismissal.
// --tour exercises each action once. --session spaces a full year over 30
// minutes of wall time with the page open, taking longer on a slow machine.
const assert=require('node:assert/strict');
module.exports=async function tour(page,long){
  const days=long?365:12,ms=long?1800000:0;
  await page.setViewportSize({width:1366,height:850});
  await page.evaluate(`S.chartSet=true;S.charter='global';S.nextFail=S.nextEvent=1e9;resize();draw(0);
    window.tourModal=()=>$('modal').className+' '+$('modalCard').textContent.trim().slice(0,100);
    if(!$('modal').hidden)throw Error('Setup dialog: '+tourModal());
    window.tourStats={orders:0,bids:0,sliders:0,alerts:0};
    window.tourButton=action=>[...document.querySelectorAll('#panelBody [data-act=hubInline],#panelBody [data-act=hubDo]')].find(b=>JSON.parse(b.dataset.args).action===action);
    window.tourStart=S.day;
    window.tourDay=async i=>{
      const span=part=>ACT.hubPanel({id:'fp',part,reveal:true});
      const city=part=>ACT.hubPanel({city:'fra',part,reveal:true});
      if(i%10===0){
        span('compare');
        if(!i)tourButton('tideProtect').click();
      }else if(i%10===1){
        span('buy');
        const sign=tourButton('marketSign');
        if(!sign.disabled&&!omTrade('fra|par','buy')){
          const n=S.hub.market.book.length;
          sign.click();
          if(S.hub.market.book.length>n)tourStats.orders++;
        }
      }else if(i%10===2){
        span('trade');tourButton('tideMap').click();
        const old=JSON.stringify(S);
        ACT.tideDisplay({k:i%20===2?'next':'weekend'});
        TIDE_MAP.slider.value=String(i%24);
        TIDE_MAP.slider.dispatchEvent(new Event('input',{bubbles:true}));
        draw(0);ACT.tideExit();
        if(old!==JSON.stringify(S))throw Error('Scrubbing changed the network');
        tourStats.sliders++;
      }else if(i%10===3){
        city('clients');
        const bid=tourButton('marketBid');
        if(bid&&!bid.disabled){bid.click();tourStats.bids++;}
      }else if(i%10===4)city('ledger');
      else if(i%10===5)span('priority');
      else if(i%10===6)span('ledger');
      else if(i%10===7)city('industry');
      else if(i%10===8)span('trade');
      else{
        hubAtlasShow({layer:'clients'});draw(0);
        const pin=document.querySelector('#hubSignals .signal-clients:not([hidden])');
        if(pin){pin.click();tourStats.alerts++;}
        ACT.hubAtlasView({op:'exit'});
      }
      if(!$('modal').hidden)throw Error('Map action opened a dialog on day '+S.day+' '+tourModal());
      UI.speed=8;
      await new Promise(done=>rwGo(dayRun(),undefined,done));
      UI.speed=0;renderHUD();renderPanel();draw(0);
      if(!$('modal').hidden||S.lost||S.day!==tourStart+i+1||UI.tickErr||RW.dead||!Number.isFinite(S.cash))
        throw Error('Interrupted day '+S.day+' '+tourModal());
    };window.__TUBES_TEST__=false;`);
  const start=Date.now();
  for(let i=0;i<days;i++){
    await page.evaluate('tourDay('+i+')');
    const next=start+ms*(i+1)/days-Date.now();
    if(next>0)await new Promise(done=>setTimeout(done,next));
  }
  const result=await page.evaluate('({...tourStats,days:S.day-tourStart,calls:RW.stat.n,cash:Math.round(S.cash),events:S.hub.world.count})');
  assert.equal(result.days,days);
  assert.ok(result.calls>=days&&result.orders&&result.bids&&result.sliders);
  console.log('Map session:',{...result,elapsedMs:Date.now()-start});
};
