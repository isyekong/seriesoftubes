const test=require('node:test');
const assert=require('node:assert/strict');
const {next}=require('../scripts/cn-release');

test('major version changes are an explicit operation that never changes the default minor increment',()=>{
  assert.equal(next('1.9.0',{major:true}),'2.0.0');
  assert.equal(next('1.9.2'),'1.10.0');
  assert.equal(next('9.11.17',{major:true}),'10.0.0');
  assert.equal(next('2.0.0',{major:false}),'2.1.0');
  assert.throws(()=>next('1.9',{major:true}));
});
