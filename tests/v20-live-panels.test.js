const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

// A present dictionary entry can still be unreachable from a dynamic
// selector. Render real unlocked subpages in every shipped locale.
for(const lang of ['de','en','es','fr','it','ja','ko','pt','zh']){
  test('Unlocked Operations panels render with their actual selectors in '+lang,t=>{
    const {ev,dom,errors}=load({seed:122,lang:lang==='en'?undefined:lang});
    t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
    ev(`beginNetwork('Public Exchange','nyc',{mode:'sandbox'});closeModal();
      S.lvl=22;S.day=40;S.cash=1e10;opsStart(true);compute();`);
    assert.equal(ev('LANG'),lang);
    assert.equal(ev('Object.keys(hubTabs()).length'),5);
    const tabs=JSON.parse(ev('JSON.stringify([...new Set([...Object.keys(hubTabs()),...Object.values(HUB_SECTIONS).flat()])])'));
    for(const tab of tabs){
      const html=ev(`hubBody('${tab}')`);
      assert.equal(typeof html,'string',tab);
      assert.ok(html.length>30,tab);
      const bad=html.replace(/<[^>]*>/g,' ').match(/.{0,35}(?:undefined|\[object Object\]|\bnull\b\s*·|\bNaN\b|\bops\.[a-z_]+\.).{0,35}/);
      assert.equal(bad?.[0],undefined,tab+' '+bad?.[0]);
    }
    ev("hubOpen({tab:'plant'})");
    assert.ok(ev("$('modalCard').textContent.includes(tr('ops.tech.title'))"));
  });
}
