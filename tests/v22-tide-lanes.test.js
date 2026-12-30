const test=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./harness');

// The state is the same numeric scratch that tideChannels gives the routing
// loop. Keep one common span so changes on another walk test invalidation.
test('a cached path cannot keep the hour consumed on another walk or inherit the wrong origin',t=>{
  const g=load({seed:23}),{ev}=g;
  t.after(()=>{g.dom.window.close();assert.deepEqual(g.errors,[])});
  ev(`
    window.lanes={
      NE:1,NC:3,nx:5,ex:2,HAS:Uint8Array.of(1,1,1),PASS:Float64Array.of(1,1,1),slots:null,
      room:new Float64Array(9*24).fill(2),mask:new Int32Array(9).fill(TIDE_ALL),
      floor:new Float64Array(9).fill(2),ceiling:new Float64Array(9).fill(2),
      pathIds:new Int32Array(10),weights:new Float64Array(10),packet:new Float64Array(24),
      open:Int32Array.of(1,2,1,2,1),init:new Uint8Array(5).fill(1),need:new Float64Array(5*24),
      work:new Float64Array(3).fill(1),times:new Float64Array(3*24),
      revision:0,paths:new Array(3),checked:new Int32Array(3),lanes:new Int32Array(3),active:new Uint8Array(24),
      take:tideTake
    };
    for(let f=0;f<5;f++)lanes.need[f*24+f%2]=2;
    window.fromA={path:[{i:0,ai:0,links:[{}],cap:1}],ni:[0,1],dead:0};
    window.fromB={path:[{i:0,ai:0,links:[{}],cap:1}],ni:[0,2],dead:0};
    window.local={path:[],ni:[1],dead:0};
    lanes.room[5*24+1]=1;lanes.mask[5]=2;lanes.floor[5]=0;lanes.floor[0]=lanes.floor[1]=1;lanes.room.fill(1,0,48);
    for(let h=0;h<24;h++)if(h!==1)lanes.room[5*24+h]=0;
  `);
  // An unavailable exit must not mark its physical path dead.
  assert.equal(ev("lanes.take(0,0,0,fromA,2,2,0,.5)"),0);
  assert.ok(ev("!fromA.dead&&lanes.paths[1]===fromA&&lanes.checked[1]===lanes.revision"));
  // Another destination spends hour 1 on the common span. A may still
  // use hour 0 on a different exit. No other lane should move at all.
  assert.equal(ev("lanes.take(1,0,1,fromB,2,2,0,.5)"),2);
  assert.ok(ev("lanes.checked[1]!==lanes.revision&&lanes.room[1]===0&&lanes.room[0]===1"));
  assert.equal(ev("lanes.take(3,0,0,fromA,2,2,0,.5)"),0);
  assert.equal(ev("lanes.take(2,0,1,fromA,2,2,0,.5)"),2);
  assert.ok(ev("lanes.mask[0]===(TIDE_ALL^3)&&lanes.floor[0]===0&&lanes.ceiling[6]===2"));
  // Same destination, different walk. Use an unused hour on its sole
  // resource, independent of the exhausted common span.
  ev('lanes.open[4]=2;lanes.need[96]=0;lanes.need[97]=2');
  assert.equal(ev("lanes.take(4,1,0,local,2,2,0,.5)"),2);
  assert.ok(ev('lanes.paths[1]===local&&lanes.mask[5]===0&&lanes.ceiling[5]===0&&lanes.room.slice(2,24).every(x=>x===1)'));
});
