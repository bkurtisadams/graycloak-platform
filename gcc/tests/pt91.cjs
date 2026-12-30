// Compare storage with the actual renderer across subhex boundaries and corners.
const assert=require('node:assert/strict');
global.window=global;
global.localStorage={getItem:()=>null,setItem:()=>{}};
require('../gcc-subhex-data.js');
require('../adnd-dungeon-entrances.js');
const SD=GCCSubhexData, E=DungeonEntrances;
let count=0;
for(const col of [0,1,69,70,144,145])for(const row of [0,1,50,95,96]){
  const centre=SD.parentCenterAxial(col,row);
  for(let i=-8;i<=8;i++)for(let j=-10;j<=10;j++){
    const Q=centre.Q+i,R=centre.R+j;
    const owner=SD.ownerOf(Q,R);
    const p=SD.parentCenterAxial(owner.col,owner.row);
    const dx=Q-p.Q,dy=2*(R-p.R)+dx;
    if(owner.col>145||owner.row>96||Math.abs(dy)>10||3*Math.abs(dx)+Math.abs(dy)>20)
      assert.throws(()=>E.cell({Q,R}));
    else assert.deepEqual(E.cell({Q,R}),{Q,R,...owner});
    count++;
  }
}
for(const Q of [Infinity,NaN,undefined,null,1.5,{},'3',true,10000])assert.throws(()=>E.cell({Q,R:1}));
console.log('PASS',count,'map comparisons and invalid coordinates');
