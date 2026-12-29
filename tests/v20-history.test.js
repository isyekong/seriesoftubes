const assert=require('node:assert/strict');
const test=require('node:test');
const {execFileSync}=require('node:child_process');
const path=require('node:path');

test('overlapping version numbers keep the local notes apart from upstream history',()=>{
  const read=(...flags)=>JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'../scripts/release-notes.js'),'2.0.0',...flags],{encoding:'utf8'}));
  assert.deepEqual(read('--fork'),require('../releases/2.0.0.json').en);
  assert.deepEqual(read('--fork','--story'),[]);
  assert.match(read('--upstream','--story')[0],/one game, four doors/);
  assert.deepEqual(read(),read('--upstream'));
});
