const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');
function network(t,level=20){
  const g=load({seed:2022,lang:'zh'}),{ev,dom}=g;
  t.after(()=>{dom.window.close();assert.deepEqual(g.errors,[]);});
  ev(`UI.startCity='fra';ACT.start({});closeModal();S.cash=1e9;S.lvl=20;S.nextFail=S.nextEvent=1e9;
    ACT.buildPop({city:'par'});closeModal();S.lvl=${level};opsStart(false);
    window.wave=(id,a='fra',b='par')=>({id,a,b,kind:'wave',tier:3,km:475,cut:0,mo:4000,trench:a+b,ready:0});
    S.links=[wave('a'),wave('b')];S.day=8;compute();UI.sel=null;UI.leftOpen=false;resize();journalScan(R);
    window.at0=S.journal.frames.length-1;window.early=journalAt(S.journal,at0)`);
  return ev;
}
test('Annual checkpoints keep all 1,100 physical lines and 700 distinct corridors for 30+ years',t=>{
  const ev=network(t);
  ev(`window.cities=CITIES.filter(c=>c.id!=='fra'&&c.id!=='par').slice(0,40).map(c=>c.id);
    for(const c of cities)S.pops[c]={rgen:1,routers:1,down:0};
    window.more=[];
    for(let i=0;i<cities.length;i++)for(let k=i+1;k<cities.length;k++)
      if(more.length<700)more.push(wave('route'+more.length,cities[i],cities[k]));
    for(let i=700;i<1100;i++)more.push(wave('parallel'+i,more[i-700].a,more[i-700].b));
    S.links=more;S.day=12;journalScan(R);window.allEarly=S.journal.frames.length-1;
    for(let y=1;y<=31;y++){
      S.day=y*365+12;more[100].cut=y===15?S.day+1:0;
      journalScan({...R,revMo:1e6*y+50,costMo:40000*y});
    }
    window.archived=journalClean({...S,journal:JSON.parse(JSON.stringify(S.journal))});
    window.mapA=journalAt(archived,allEarly);window.mapB=journalAt(archived,archived.frames.length-1)`);
  assert.equal(ev('mapA.links.size'),1100);
  assert.equal(ev('new Set([...mapA.links.values()].map(atlasPair)).size'),700);
  assert.ok(ev("mapA.links.has('route0')&&mapA.links.has('parallel700')&&mapB.links.size===1100"));
  assert.ok(ev("archived.frames.filter(f=>f.base).length>=31&&archived.frames.at(-1).rev===31000050"));
  assert.ok(ev('archived.paths.length<=1102&&archived.paths[mapA.links.get("route0")[5]].length>4'));
  assert.ok(ev('JSON.stringify(archived).length<4e6'));
  assert.ok(ev("archived.marks.some(x=>x.k==='outage')&&archived.marks.some(x=>x.k==='continent')"));
  ev('S.journal=archived;S.links=[];hubAtlasShow({layer:"history",index:allEarly});draw(0)');
  assert.equal(ev('hubArchivePaths(HUB_ATLAS).size'),1100);
  ev('hubAtlasEnd()');
});
test('Playback respects historical shape, equipment, comparison pins, speed and signed financial readings',t=>{
  const ev=network(t);
  ev(`window.here0=early.cities.get('fra')[1];S.pops.fra.rgen=RG_TOP;S.links.shift();
    S.day=30;compute();journalScan({...R,revMo:123456,costMo:100});
    S.day=400;S.links[0].cut=S.day+1;compute();journalScan(R);
    window.guard0=JSON.stringify(S);window.cam0=JSON.stringify(cam);window.ref0=R;
    hubAtlasShow({layer:'history',index:at0});draw(0)`);
  assert.ok(ev('HUB_ATLAS.h.pairs.length===2&&HUB_ATLAS.data.net.cities.get("fra")[1]===here0&&modalStops()'));
  assert.ok(ev('hubArchivePaths(HUB_ATLAS).get("a").pts.length>2'));
  ev(`window.controls=op=>ACT.hubAtlasView({op});controls('compare');
    hubAtlasSeek(S.journal,HUB_ATLAS.count,at0+1);draw(0)`);
  assert.ok(ev("HUB_ATLAS.pin.links.size===2&&HUB_ATLAS.data.net.links.size===1&&HUB_ATLAS.h.net===123356"));
  assert.ok(ev("hubArchivePaths(HUB_ATLAS).has('a')&&HUB_ATLAS.banner.textContent.includes('Δ')"));
  ev("controls('compare');ACT.hubAtlasView({op:'speed',v:8});controls('play');hubAtlasStep(240)");
  assert.ok(ev('HUB_ATLAS.speed===8&&HUB_ATLAS.index===at0+2&&!HUB_ATLAS.playing'));
  ev("controls('play');controls('play');ACT.hubAtlasView({op:'year',v:'0'});draw(0)");
  assert.equal(ev('HUB_ATLAS.h.d'),0);
  ev("controls('live');controls('exit')");
  assert.ok(ev('!HUB_ATLAS&&R===ref0&&JSON.stringify(S)===guard0&&JSON.stringify(cam)===cam0'));
});
test('Same-corridor hit cycling and real profit, exposure and influence layers are drillable',t=>{
  const ev=network(t);
  ev(`hubAtlasShow({layer:'history',index:at0});draw(0);
    window.curve=hubArchivePaths(HUB_ATLAS).get('a');window.p0=curve.pts[Math.floor(curve.pts.length/2)];
    window.touch0=()=>hubAtlasTap(...toS(...p0,0));cam.x=p0[0];cam.y=p0[1];cam.z=8;
    touch0();window.id0=HUB_ATLAS.hit.id;touch0()`);
  assert.ok(ev("id0!==HUB_ATLAS.hit.id&&HUB_ATLAS.bar.querySelector('[data-picked]').textContent.includes('2 / 2')"));
  ev("hubAtlasShow({layer:'margin'});draw(0)");
  assert.equal(ev('HUB_ATLAS.data.score.fra'),ev('empireAccounting().cities.fra.net'));
  assert.equal(ev("hubAtlasData('risk').score.fra"),1);
  ev("hubAtlasShow({layer:'influence'});draw(0)");
  assert.ok(ev('HUB_ATLAS.data.impact===empireImpact()&&HUB_ATLAS.data.score.fra===empireImpact().cities.fra.share'));
  assert.ok(ev("hubAtlasLedgerTap(...toS(CITY.fra.x,CITY.fra.y,0))&&UI.sel.id==='fra'&&hubPanelTab()==='ledger'"));
  ev("hubAtlasEnd()");
});
test('An early opt-in opens read-only city and line accounts on the map without unlocking tide tools',t=>{
  const ev=network(t,1);
  assert.ok(ev("S.mode==='normal'&&opsOn()&&!hubUnlocked('tide')"));
  ev(`window.accountReadOnly=row=>{
      const el=$('panelBody'),sheet=el.querySelector('.hub-sheet');
      const buttons=[...el.querySelectorAll('[data-act=hubPanel]')];
      return sheet?.textContent.includes(hubMo(row.net))&&buttons.length===1&&
        JSON.parse(buttons[0].dataset.args).part==='ledger'&&
        !el.querySelector('.tide-compact,[data-act=empireTrial],[data-act=hubInline]');
    };
    hubAtlasShow({layer:'influence'});draw(0);
    hubAtlasLedgerTap(...toS(CITY.fra.x,CITY.fra.y,0))`);
  assert.ok(ev("UI.sel.id==='fra'&&accountReadOnly(empireAccounting().cities.fra)"));
  ev(`ACT.empireTrial({city:'fra'});ACT.hubPanel({city:'fra',part:'clients'})`);
  assert.ok(ev("!UI.hubDrawer.trial&&hubPanelTab()==='ledger'"));
  ev(`hubAtlasShow({layer:'margin'});
    window.geo=mapLinks(S.day).GM[0];window.mid=polyAt(geo.pts,geo.cum,.5);
    cam.x=mid[0];cam.y=mid[1];cam.z=8;draw(0);hubAtlasLedgerTap(...toS(...mid,0))`);
  assert.ok(ev("UI.sel.type==='link'&&accountReadOnly(empireAccounting().lines[UI.sel.id])"));
  ev(`ACT.empireTrial({id:UI.sel.id});ACT.hubPanel({id:UI.sel.id,part:'trade'})`);
  assert.ok(ev("!UI.hubDrawer.trial&&hubPanelTab()==='ledger'"));
  ev("S.lvl=4;compute();renderPanel();hubAtlasEnd()");
  assert.ok(ev("$('panelBody').querySelector('.tide-compact')&&$('panelBody').querySelector('[data-act=empireTrial]')"));
});
test('Pre-journal saves only start recording on a trusted present day and never synthesize prior achievements',t=>{
  const ev=network(t);
  ev(`S.day=2000;delete S.journal;S=migrate(JSON.parse(JSON.stringify(S)));compute();journalScan(R);
    hubAtlasShow({layer:'history'})`);
  assert.ok(ev("S.journal.from===2000&&S.journal.frames[0].d===2000&&!S.journal.marks.length"));
  ev('hubAtlasEnd()');
});
