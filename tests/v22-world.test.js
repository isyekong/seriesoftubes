const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

function setup(t){
  const h=load({seed:182,lang:'zh'}),{ev,dom}=h;
  t.after(()=>{dom.window.close();assert.deepEqual(h.errors,[]);});
  ev(`ACT.start({});closeModal();S.cash=1e9;S.day=400;S.lvl=21;S.nextFail=S.nextEvent=1e9;
    S.home='fra';S.biz=[];S.links=[];S.transit=[];S.pops={};S.caches=[];S.pni=[];S.ixp={};
    window.site=c=>S.pops[c]={routers:3,rgen:RG_TOP,down:0};
    window.wire=(a,b,sub=false)=>{if(!S.pops[a])site(a);if(!S.pops[b])site(b);
      S.links.push({a,b,id:a+b,sub,kind:'wave',tier:4,km:kmBetween(a,b),mo:5000,ready:0,cut:0,trench:a+b});};
    window.carrier=(city,net='cog')=>S.transit.push({city,net,id:'t'+city,tier:5,down:0,hist:[]});
    wire('fra','par');wire('fra','ams');wire('fra','nyc',true);carrier('fra');carrier('nyc');compute();opsStart(true);compute();
    window.w=()=>S.hub.world;
    window.m=()=>S.hub.market;
    window.epoch=S.day;
    window.go=d=>{S.day=d;worldTrendDay(R);};
    window.live=(kind,a='fra',b='par',extra={})=>({kind,n:++w().count,a,b,issued:S.day-65,at:S.day,
      until:S.day+WORLD_TERMS[kind],target:'',buyer:'',moved:0,listed:false,...extra});
    window.push=(...args)=>{const e=live(...args);worldActivate(w(),e);compute();return e;};
    window.reload=()=>{S=migrate(JSON.parse(JSON.stringify(S)));compute();};
    window.homes=()=>{S.pops.fra.bb={d:100};S.pops.nyc.bb={d:80};S.pops.par.bb={d:20};compute();};
    window.lot=(t,area='EU')=>omLots(omRoutes()).find(x=>x.t===t&&x.area===area);
    window.quote=(k='fra|par')=>omQuote(omRoutes().get(k));
    window.dynamic=()=>R.hubMoney.world;`);
  return ev;
}

test('a save has its own deterministic schedule, 30–90 days notice, map, calendar and no surprise first-quarter changes',t=>{
  const ev=setup(t);
  ev(`for(let i=1;i<=90;i++)go(epoch+i);
    window.a=w().pending;window.pre=JSON.stringify(a);`);
  assert.ok(ev("!w().live.length&&a.at>=epoch+91&&a.at-a.issued>=30&&a.at-a.issued<=90"));
  assert.ok(ev("worldTrendPanel().includes(worldLabel(a))&&hubDeadlines().includes(worldLabel(a))"));
  assert.ok(ev("hubAlertList().some(x=>x.part==='world'&&x.d.city===a.a)&&worldTrendCities().includes(a.a)"));
  ev('reload()');
  assert.ok(ev("JSON.stringify(w().pending)===pre"));
  ev("go(a.at);compute();worldTrendDay(R);");
  assert.ok(ev("w().live.length===1&&w().live[0].n===a.n&&!w().pending&&S.journal.marks.some(x=>x.k==='market')"));
  ev("reload();worldTrendDay(R)");
  assert.ok(ev("w().live.length===1&&w().live[0].n===a.n"));
  ev("S.mode='other';go(S.day+600)");
  assert.ok(ev("!worldActive().length&&worldTrendCities().length===0&&worldSector('ai','EU','fra|par')===1"));
});

test('AI inference and synchronization ride actual services. Empty POPs and cuts cannot collect traffic income',t=>{
  const ev=setup(t);
  ev("S.day+=120;compute();window.base=lot('ai').total;window.x=push('ai','fra','nyc')");
  assert.ok(ev("lot('ai').total>base&&!R.worldDemand.length&&dynamic().income===0&&!worldTrendFlows().length"));
  ev("homes();window.flow='worldAI'+x.n");
  assert.ok(ev("R.worldDemand.find(z=>z.kind==='infer'&&z.c==='fra')&&R.tide.mix.fra.infer===24"));
  assert.ok(ev("worldTrendFlows()[0].bw===36&&R.hubBw[flow]>0&&R.l2[flow]>0&&R.load.franyc>0"));
  assert.ok(ev("dynamic().income>0&&dynamic().income===R.worldDetail.reduce((n,x)=>n+x.income,0)"));
  ev("S.transit=[];S.links.find(x=>x.id==='franyc').cut=S.day+12;compute()");
  assert.ok(ev("dynamic().income===0&&dynamic().cost>0&&!(R.l2[flow]>0)"));
});

test('cloud rent ramps over one month, games reward low jitter and a global tournament ends after three weeks',t=>{
  const ev=setup(t);
  ev("S.day+=120;homes();window.base=lot('cloud').total;window.x=push('cloud');window.fee0=dynamic().cost");
  assert.ok(ev("lot('cloud').total>base&&dynamic().cost>0&&R.tide.mix.fra.office>0&&!R.tide.mix.nyc.office"));
  ev("S.day+=29;compute();window.old=lot('game');window.bid={g:250,rate:old.street,term:1}");
  assert.ok(ev("dynamic().cost>fee0&&R.worldDetail.every(x=>x.c!=='nyc')"));
  ev(`window.diff=()=>omAward(old,bid,Infinity,{jitter:1}).score-omAward(old,bid,Infinity,{jitter:7}).score;
    window.before=diff();push('games');`);
  assert.ok(ev("lot('game').total>old.total&&diff()>before&&R.tide.mix.fra.game>0"));
  ev("window.cup=push('cup');window.burst=R.demand");
  assert.ok(ev("R.tide.mix.nyc.live>0&&R.tide.mix.par.live>0"));
  ev("go(cup.until);compute()");
  assert.ok(ev("!R.tide.mix.nyc.live&&R.demand<burst&&w().history.some(e=>e.kind==='cup')"));
});

test('new cable and private backbone reprice affected spot corridors only and never overwrite signed rates',t=>{
  const ev=setup(t);
  ev(`S.day+=121;compute();window.wet=quote('fra|nyc');window.dry=quote();
    window.job={side:'sell',t:'firm',id:'mktSfra|nyc',k:'fra|nyc',g:5,rate:219,unit:30,until:S.day+90};
    m().book.push(job);compute();wet=quote('fra|nyc');push('cable','nyc','fra')`);
  assert.ok(ev("quote('fra|nyc').spot<wet.spot&&quote('fra|nyc').supply>wet.supply&&quote().spot===dry.spot"));
  ev("window.pool=quote('fra|nyc').pool;push('private','nyc','fra')");
  assert.ok(ev("quote('fra|nyc').pool<pool*.7&&quote().pool===dry.pool&&job.rate===219&&job.g===5"));
  assert.ok(ev("worldSector('video','EU','fra|nyc')<1&&worldSector('video','EU','fra|par')===1"));
});

test('withdrawal and merger move rival contracts and bidding funds without multiplying quarterly demand',t=>{
  const ev=setup(t);
  ev(`S.day+=120;window.roster=()=>opsCompetitors('fra','par');
    window.ids=roster().map(x=>x.id);window.seedRow={k:'fra|par',ids,units:ids.map((_,i)=>100+i*10),g:75};
    m().history=[{q:omQ(S.day)-1,rows:[seedRow]}];
    window.total=a=>a.reduce((n,v)=>n+v,0);
    window.estate=push('exit','fra','par',{target:ids[0]});
    window.reshuffle=()=>worldRivalUnits(seedRow,roster());`);
  assert.ok(ev("roster()[0].down&&!opsCompetitors('nyc','lax')[0].down"));
  assert.ok(ev("estate.listed&&maOffers().some(x=>x.source===ids[0]&&x.reason==='exit'&&CITY[x.home].reg==='EU')"));
  assert.ok(ev("estate.moved===100&&reshuffle()[0]===0&&total(reshuffle())===total(seedRow.units)&&seedRow.g===75"));
  ev(`w().live=[];window.bank=()=>total(roster().map(x=>x.balance.cash));window.funds=bank();
    window.before=roster()[1].balance.cash;window.strength=roster()[1].fit;
    window.merger=push('merger','fra','par',{target:ids[0],buyer:ids[1]});`);
  assert.ok(ev("roster()[0].down&&opsCompetitors('nyc','lax')[0].down&&roster()[1].fit>strength"));
  assert.ok(ev("roster()[1].balance.cash>before&&bank()===funds&&reshuffle()[1]===210&&total(reshuffle())===total(seedRow.units)"));
  ev("window.after=roster()[1].balance.cash;m().history=[];reload();worldTrendDay()");
  assert.ok(ev("roster()[1].balance.cash===after&&bank()===funds&&roster()[0].down"));
});

test('new optical standards affect unmodernized plant and a new exchange relocates existing businesses once',t=>{
  const ev=setup(t);
  ev(`S.day+=120;
    S.links=[{id:'opt',a:'fra',b:'par',kind:'df',own:true,sys:'lite',ready:0,km:450,ch:['zr4'],pairs:1}];
    push('optics');S.day+=30;compute();`);
  assert.ok(ev("dynamic().cost>0&&R.worldDetail.some(x=>x.id==='opt')"));
  ev("S.hub.tech.lines.$opt={key:'fra|par',optic:'lite'};compute()");
  assert.equal(ev("dynamic().cost"),0);
  ev(`window.n=S.hub.industry;
    n.firms=[{a:'fra',c:'fra',base:6,extra:2,since:0,moves:0}];
    for(const c of ['fra','par'])n.sites[c]={score:.85,target:.85,days:370,quality:1,moves:0};
    industryMigrate(n);compute();window.old=industryTotals();`);
  assert.equal(ev("old.moved"),0);
  ev("push('exchange','par','par');industryMigrate(n);compute()");
  assert.ok(ev("n.firms[0].c==='par'&&industryTotals().moved===8&&industryTotals().growth===2&&industryTotals().total===old.total"));
  ev("reload();industryMigrate(S.hub.industry);compute()");
  assert.ok(ev("S.hub.industry.log.length===1&&R.industry[CIDX.par]===8&&R.industry[CIDX.fra]===0"));
});

test('twenty years vary by save and preserve a deterministic sequence across checkpoints, all ten events are announced',t=>{
  const ev=setup(t);
  ev(`window.start=JSON.stringify(S);
    window.run=(seed,checkpoint)=>{
      S=JSON.parse(start);w().seed=seed;const log=[];
      for(let d=epoch+1;d<=epoch+20*365;d++){
        go(d);let a=w().pending;
        if(a&&a.issued===d)log.push([a.kind,a.at-a.issued,a.a,a.b,a.at]);
        if(checkpoint&&d%45===0)S.hub.world=worldTrendClean(JSON.parse(JSON.stringify(w())),S);
      }
      return log;
    };
    window.logs=[run(23,false),run(23,true),run(42,true)]`);
  assert.ok(ev("logs[0].length>=20&&new Set(logs[0].map(x=>x[0])).size===10"));
  assert.ok(ev("logs.every(log=>log.every(x=>x[1]>=30&&x[1]<=90))"));
  assert.ok(ev("JSON.stringify(logs[0])===JSON.stringify(logs[1])&&JSON.stringify(logs[0])!==JSON.stringify(logs[2])"));
  assert.ok(ev("w().live.length<=10&&w().history.length<=16&&S.cash===JSON.parse(start).cash"));
});

test('world save cleaning validates published dates, parties, locations and duplicate lifecycle entries',t=>{
  const ev=setup(t);
  ev(`S.day+=120;window.x=live('games');
    window.bad={...w(),pending:{...x,at:S.day+4,issued:S.day},live:[x,x,
      {...x,n:2,kind:'merger'}, {...x,n:3,kind:'__proto__'}, {...x,n:4,a:'__proto__'},
      {...x,n:5,at:100000}, {...x,n:9,issued:NaN}]};
    window.good=worldTrendClean(bad,S);`);
  assert.ok(ev("good.live.length===1&&!good.pending&&good.live[0].kind==='games'&&good.history.length===0"));
  assert.ok(ev("worldTrendClean(null,S).epoch===S.day&&worldTrendClean(null,S).next>S.day"));
});
