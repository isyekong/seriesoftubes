const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

test('preview notes stay readable without linking to unreleased tags or changing the language',t=>{
  const {ev,dom,errors}=load({lang:'zh'});
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  ev("RELEASE_PREVIEWS.push('1.6.0');RELEASE_ARCHIVE['1.6.0']={zh:['交易'],en:['Trade']}");
  for(const [l,file] of [['zh','CHANGELOG.zh-CN.md'],['en','CHANGELOG.md']]){
    const text=ev(`releaseContent('${l}','1.6.0')`);
    assert.ok(text.includes('/blob/v2.0/'+file));
    assert.ok(!text.includes('/releases/tag/'));
    assert.equal(ev('LANG'),'zh');
  }
  assert.ok(ev("!notesHtml(['a. b.'],'1.6.0').includes('/releases/tag/')"));
  assert.ok(ev("releaseUrl('1.4.0').endsWith('releases/tag/v1.4.0')"));
  const g2=load({lang:'zh'});
  t.after(()=>{g2.dom.window.close();assert.deepEqual(g2.errors,[]);});
  g2.ev("RELEASE_PREVIEWS.push('1.6.0');RELEASE_ARCHIVE['1.6.0']={zh:['交易'],en:['Trade']}");
  assert.ok(g2.ev("releaseUrl('1.6.0').includes('/blob/'+RELEASE_REF+'/CHANGELOG.zh-CN.md')"));
});
