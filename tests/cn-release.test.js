const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const {next,section,body,locales}=require('../scripts/cn-release');
test('cn_test releases increment the minor number once and keep upstream history out of the release',()=>{
  assert.equal(next('1.9.2'),'1.10.0');
  assert.throws(()=>next('v1.0'));
  assert.equal(section('## [1.1.0]\n- A\n## [1.0.0]\n- B','1.1.0'),'- A');
  const v='1.1.0',notes=body(v),all=locales(v);
  assert.match(notes,/^## 简体中文\n/);
  assert.match(notes,/\n## English\n/);
  assert.doesNotMatch(notes,/First standalone release/);
  assert.deepEqual(Object.keys(all).sort(),['de','en','es','fr','it','ja','ko','pt','zh']);
  assert.ok(all.en.length>=10&&all.zh.length===all.en.length);
  for(const list of Object.values(all))assert.ok(list.length&&list.every(n=>typeof n==='string'&&n.trim()));
  assert.throws(()=>body('500.0.0'),/Chinese and English/);
});
test('release preparation rejects other branches, missing notes, duplicate bumps and incorrect increments without pushing',t=>{
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'tubes-publish-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const opts={cwd,encoding:'utf8',stdio:'pipe'};
  const git=(...args)=>execFileSync('git',args,opts);
  const cmd=(...args)=>execFileSync(process.execPath,['scripts/cn-release.js',...args],opts);
  const write=(name,val)=>fs.writeFileSync(path.join(cwd,name),val);
  const read=name=>fs.readFileSync(path.join(cwd,name),'utf8');
  fs.mkdirSync(path.join(cwd,'scripts'));
  fs.copyFileSync(require.resolve('../scripts/cn-release'),path.join(cwd,'scripts/cn-release.js'));
  const version='2.19.2';
  write('package.json',JSON.stringify({version,upstreamVersion:'5.21.0'}));
  write('package-lock.json',JSON.stringify({version,packages:{'':{version}}}));
  write('CHANGELOG.md','## [Unreleased]\n\n- A\n  continued\n\n## [2.19.2]\n\n- B');
  write('CHANGELOG.zh-CN.md','## [Unreleased]\n\n## [2.19.2]\n\n- 乙');
  git('init','-b','other');
  git('add','package.json');
  git('-c','user.name=test','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','-m','fixture');
  git('update-ref','refs/remotes/origin/cn_test','HEAD');
  assert.throws(()=>cmd('prepare'),/cn_test only/);
  git('branch','-m','cn_test');
  assert.throws(()=>cmd('prepare'),/Chinese and English/);
  assert.equal(JSON.parse(read('package.json')).version,version);
  write('CHANGELOG.zh-CN.md','## [Unreleased]\n\n- 甲\n\n## [2.19.2]\n\n- 乙');
  assert.equal(cmd('prepare').trim(),'v2.20.0');
  cmd('check','HEAD');
  assert.equal(JSON.parse(read('package.json')).upstreamVersion,'5.21.0');
  assert.match(cmd('notes'),/甲[\s\S]*English[\s\S]*continued/);
  assert.throws(()=>cmd('prepare'),/already in progress/);
  fs.mkdirSync(path.join(cwd,'releases'));
  const file='releases/2.20.0.json';
  write(file,JSON.stringify({en:['My network']}));
  assert.throws(()=>cmd('check','HEAD'),/English and Chinese/);
  write(file,JSON.stringify({en:['My network'],zh:['cn_test 的新版本']}));
  assert.throws(()=>cmd('check','HEAD'),/publishing instructions/);
  write(file,JSON.stringify({en:['My network'],zh:['我的网络']}));
  cmd('check','HEAD');
  write('package.json',JSON.stringify({version:'2.19.2'}));
  assert.throws(()=>cmd('check','HEAD'),/minor version/);
});

test('cn_test shipping waits for its full CI run and never publishes locally after a failed run',async()=>{
  const {waitForRelease}=require('../scripts/cn-release');
  const job={html_url:'https://example.invalid/run',status:'in_progress'};
  const states=[undefined,job,{...job,status:'completed',conclusion:'success'}],waits=[];
  await waitForRelease('head',sha=>{assert.equal(sha,'head');return states.shift();},n=>waits.push(n));
  assert.deepEqual(waits,[5000,15000]);
  await assert.rejects(waitForRelease('head',()=>({...job,status:'completed',conclusion:'failure'})),/checks failure/);
  await assert.rejects(waitForRelease('head',()=>undefined,()=>{}),/No cn_test release workflow/);
});

test('in-game history follows the fork release order, excluding upstream namesakes and future versions',()=>{
  const {archive}=require('../scripts/cn-release');
  const a=archive('1.2.0');
  assert.deepEqual(Object.keys(a),['1.1.0','1.0.0']);
  assert.deepEqual(Object.keys(archive('1.1.0')),['1.0.0']);
  assert.deepEqual(archive('1.0.0'),{});
  assert.deepEqual(archive('5.21.0'),{});
  assert.deepEqual(a['1.1.0'],locales('1.1.0'));
  assert.equal(a['1.0.0'].en.length,a['1.0.0'].zh.length);
  assert.equal(Object.keys(locales('1.2.0')).length,9);
});

test('switching release and language preserves the game language and the preferred translation',()=>{
  const {ev,errors}=require('./harness').load();
  const initial=ev('LANG');
  ev(`Object.assign(RELEASE_LOCALES,{en:['Current'],ja:['最新版'],zh:['当前版']});
    Object.assign(RELEASE_ARCHIVE,{'1.1.0':{en:['Previous'],ja:['旧版'],zh:['上一版']},'1.0.0':{en:['Original'],zh:['初版']}});
    openModal('<h2 id="releaseHeading"></h2>'+releasePicker());`);
  const change=(id,value)=>ev(`{const el=$(${JSON.stringify(id)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));}`);
  const note=()=>ev("$('releaseBody').querySelector('li').textContent");
  change('releaseLanguage','ja');
  assert.equal(note(),'最新版');
  change('releaseEdition','1.1.0');
  assert.equal(note(),'旧版');
  assert.match(ev("$('releaseHeading').textContent"),/1\.1\.0/);
  change('releaseEdition','1.0.0');
  assert.equal(note(),'Original');
  assert.equal(ev("$('releaseBody').querySelectorAll('a').length"),1);
  change('releaseEdition',ev('APP_VERSION'));
  assert.equal(note(),'最新版');
  change('releaseLanguage','zh');
  assert.match(ev("$('releaseBody').querySelector('a').href"),/CHANGELOG\.zh-CN\.md$/);
  assert.equal(ev('LANG'),initial);
  assert.deepEqual(errors,[]);
});

test('GitHub notes stay separate from player copy in every language, even for past versions',()=>{
  const {archive,playerNotes}=require('../scripts/cn-release');
  const current=playerNotes('1.3.0'),past=archive('1.3.0');
  assert.equal(current.announce,false);
  assert.deepEqual(Object.keys(past),['1.2.0','1.1.0','1.0.0']);
  assert.match(body('1.2.0'),/cn_test/);
  assert.doesNotMatch(JSON.stringify([current,past]),/cn_test|GitHub|Cloudflare|D1 与 R2|复核后期|Rechecked late-game|跑完完整测试|test suite/i);
  assert.equal(Object.keys(past['1.2.0']).length,9);
  for(const entries of Object.values(past['1.2.0']))assert.equal(entries.length,3);
  assert.deepEqual(playerNotes('999.0.0'),{locales:{},announce:false});
});

test('after a silent update the previous player notes still open manually and the banner never uses a commit subject',()=>{
  const {ev,errors}=require('./harness').load();
  ev(`Object.assign(RELEASE_ARCHIVE,{'1.2.0':{en:['Play'],zh:['开局']}})`);
  assert.equal(ev('latestPlayerVersion()'),'1.2.0');
  ev(`openModal('<h2 id="releaseHeading"></h2>'+releasePicker());`);
  assert.equal(ev("$('releaseBody').querySelector('li').textContent"),'Play');
  ev(`$('releaseLanguage').value='zh';$('releaseLanguage').dispatchEvent(new Event('change',{bubbles:true}));`);
  assert.equal(ev("$('releaseBody').querySelector('li').textContent"),'开局');
  assert.equal(ev("pickWebUpdate({version:'1.3.0',build:'new',branchNote:'commit subject',announce:false,notes:['hidden']},{version:'1.2.0',build:'old'}).note"),'');
  assert.equal(ev("pickWebUpdate({version:'1.3.0',build:'new',branchNote:'commit subject'},{version:'1.3.0',build:'old'}).note"),'');
  assert.deepEqual(errors,[]);
});

test('prerelease notes and both changelogs resolve to the published tag while normal versions keep their links',()=>{
  const g=require('./harness').load(),{ev}=g;
  try{
    ev(`Object.assign(RELEASE_TAGS,{'1.5.0':'v1.5.0-beta.1'});
      for(const v of ['1.5.0','1.4.0'])RELEASE_ARCHIVE[v]={en:['Play'],zh:['体验']};`);
    for(const [v,tag] of [['1.5.0','v1.5.0-beta.1'],['1.4.0','v1.4.0']]){
      for(const [lang,file] of [['zh','CHANGELOG.zh-CN.md'],['en','CHANGELOG.md']]){
        const links=ev(`releaseContent('${lang}','${v}')`);
        assert.ok(links.includes('/blob/'+tag+'/'+file));
        assert.ok(links.includes('/releases/tag/'+tag+'"'));
      }
    }
    assert.deepEqual(g.errors,[]);
  }finally{g.dom.window.close();}
});
