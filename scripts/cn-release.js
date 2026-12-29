// Usage and branch policy in docs/cn-release.md. No user data or credentials in release files.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const repo = 'isyekong/seriesoftubes';
const branch = 'cn_test';
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const json = file => JSON.parse(read(file));
const run = (cmd,args,opts={}) => execFileSync(cmd,args,{cwd:root,encoding:'utf8',...opts});
const git = (...args) => run('git',args).trim();
const logs = ['CHANGELOG.md','CHANGELOG.zh-CN.md'];
function next(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected major.minor.patch');
  const [major,minor] = version.split('.');
  return `${major}.${Number(minor)+1}.0`;
}
function section(log,version) {
  const lines = log.split('\n'), i = lines.findIndex(x=>x.startsWith(`## [${version}]`));
  if (i<0) return '';
  const j = lines.findIndex((x,k)=>k>i&&x.startsWith('## ['));
  return lines.slice(i+1,j<0?undefined:j).join('\n').trim();
}
function bullets(text) {
  const notes=[];
  for(const line of text.split('\n')){
    if(/^\s*-\s+/.test(line))notes.push(line.replace(/^\s*-\s+/, '').trim());
    else if(/^\s{2,}\S/.test(line)&&notes.length)notes[notes.length-1]+=' '+line.trim();
  }
  return notes;
}
const forkLog=file=>read(file).split('<!-- Upstream changelog')[0];
function archive(version) {
  const history=[...forkLog(logs[0]).matchAll(/^## \[([0-9]+\.[0-9]+\.[0-9]+)\]/gm)].map(x=>x[1]);
  const i=history.indexOf(version);
  // Bound the offline bundle. The complete history remains available on GitHub.
  return i<0?{}:Object.fromEntries(history.slice(i+1,i+6).map(v=>[v,locales(v)]));
}
function locales(version) {
  const extra = `releases/${version}.json`;
  const all = /^\d+\.\d+\.\d+$/.test(version)&&fs.existsSync(path.join(root,extra))?json(extra):{};
  for (const [i,k] of ['en','zh'].entries()) {
    const a = bullets(section(forkLog(logs[i]),version));
    if (a.length)all[k]=a;
  }
  return all;
}
function body(version) {
  const [en,zh]=logs.map(f=>section(forkLog(f),version));
  if (!bullets(en).length||!bullets(zh).length)throw Error('Both Chinese and English notes are required');
  return `## 简体中文\n\n${zh}\n\n## English\n\n${en}\n`;
}
function branchCheck() {
  if (git('branch','--show-current')!==branch)throw Error('Run on cn_test only');
}
function prepare() {
  branchCheck();
  const pkg=json('package.json'),lock=json('package-lock.json'),version=next(pkg.version);
  if (pkg.version!==JSON.parse(git('show',`origin/${branch}:package.json`)).version)throw Error('A release is already in progress. Check origin/cn_test.');
  body('Unreleased');
  const date = new Date().toISOString().slice(0,10);
  for (const f of logs) {
    if(section(read(f).split('<!-- Upstream changelog')[0],version))throw Error('Duplicate version');
  }
  for (const f of logs) {
    let text=read(f);
    const upstream=text.indexOf('<!-- Upstream changelog');
    if(upstream>=0)text=text.slice(0,upstream)+text.slice(upstream).replace(`## [${version}]`,`## [Upstream ${version}]`);
    fs.writeFileSync(path.join(root,f),text.replace('## [Unreleased]',`## [Unreleased]\n\n## [${version}] — ${date}`));
  }
  pkg.version=lock.version=lock.packages[''].version=version;
  for(const [file,data] of [['package.json',pkg],['package-lock.json',lock]])fs.writeFileSync(path.join(root,file),JSON.stringify(data,null,2)+'\n');
  console.log(`v${version}`);
}
function validate(version,base) {
  if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid release version');
  body(version);
  if(base&&version!==next(JSON.parse(git('show',`${base}:package.json`)).version))throw Error('Bump the minor version for each release.');
  const lock=json('package-lock.json');
  if(lock.version!==version||lock.packages[''].version!==version)throw Error('Version mismatch');
  for(const [lang,list] of Object.entries(locales(version))) {
    if(!Array.isArray(list)||!list.length||list.some(x=>typeof x!=='string'||!x.trim()))throw Error(`Empty release note in ${lang}`);
  }
}
// The push workflow owns publication. Publishing in parallel with a local
// token would race CI and also trigger the upstream Pages release workflow.
async function waitForRelease(sha,readRun=releaseRun,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  let url='';
  for(let i=0;i<180;i++){
    const r=readRun(sha);
    if(r){
      if(!url){url=r.html_url;console.log(`Checking ${url}`);}
      if(r.status==='completed'){
        if(r.conclusion!=='success')throw Error(`Release checks ${r.conclusion}. Review ${url}`);
        return;
      }
    }else if(i>=12)throw Error(`No cn_test release workflow found for ${sha}. Check GitHub Actions.`);
    await pause(r?15000:5000);
  }
  throw Error(`Still waiting for ${url}. Rerun release:cn on this commit to verify.`);
}
function releaseRun(sha){
  const {workflow_runs}=JSON.parse(run('gh',['api',`repos/${repo}/actions/runs?head_sha=${sha}&event=push&branch=${branch}`]));
  return workflow_runs.find(r=>r.path==='.github/workflows/cn-release.yml'&&r.head_sha===sha&&r.head_branch===branch);
}
async function publish(version,sha,verifyOnly=false) {
  const tag=`v${version}`;
  if (!/^[0-9a-f]{40}$/.test(sha)||git('rev-parse','HEAD')!==sha)throw Error('Check out the commit being released');
  const remote=git('ls-remote','origin',`refs/heads/${branch}`).split(/\s/)[0];
  if(remote!==sha)throw Error('The requested commit is no longer the head of cn_test');
  const gh=(args,opts)=>run('gh',['release',...args,'--repo',repo],opts);
  const exists=()=>JSON.parse(gh(['list','--limit','100','--json','tagName'])).some(x=>x.tagName===tag);
  if (!exists()){
    if(verifyOnly)throw Error('The workflow completed without publishing '+tag);
    try {
      gh(['create',tag,'--target',sha,'--title',`Series of Tubes ${tag}`,'--notes-file','-'],{input:body(version)});
    } catch(e) {if (!exists())throw e;}
  }
  const ref=git('ls-remote','origin',`refs/tags/${tag}`,`refs/tags/${tag}^{}`).trim().split('\n').at(-1).split(/\s/)[0];
  if(ref!==sha)throw Error(`Tag ${tag} does not identify ${sha}. Do not overwrite an existing release.`);
  const r=JSON.parse(gh(['view',tag,'--json','body,url,isDraft']));
  if(r.isDraft||r.body.trim().replace(/\r\n/g,'\n')!==body(version).trim())throw Error('Release does not match changelogs');
  console.log(r.url);
}
async function main() {
  const [cmd,base]=process.argv.slice(2),version=json('package.json').version;
  if(cmd==='prepare')return prepare();
  if(cmd==='notes')return process.stdout.write(body(version));
  if(cmd==='ship'){
    branchCheck();
    if(git('status','--porcelain'))throw Error('Commit all release changes before shipping');
    git('fetch','origin',`refs/heads/${branch}:refs/remotes/origin/${branch}`);
    const sha=git('rev-parse','HEAD'),before=git('rev-parse',`origin/${branch}`);
    if(sha!==before){
      if (git('ls-remote','origin',`refs/tags/v${version}`))throw Error('Release tag already exists. Check the remote tag before shipping.');
      git('merge-base','--is-ancestor',before,sha);validate(version,before);
      git('push','origin',`${sha}:refs/heads/${branch}`);
    }
    validate(version);
    await waitForRelease(sha);
    return publish(version,sha,true);
  }
  if(!['check','publish'].includes(cmd))throw Error('Use prepare, check, notes, ship or publish');
  validate(version,base);
  if(cmd==='publish')return publish(version,git('rev-parse','HEAD'));
}
module.exports={next,section,locales,body,archive,waitForRelease};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
