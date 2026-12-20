const assert=require('node:assert/strict');
global.window=global;
require('../adnd-documents.js');
const R=ADNDItemRules;
const targets={
 crystal:[5,5,19,20,10,5,3,15],leather:[10,3,4,20,1,6,4,13],
 metal:[7,1,6,20,1,2,1,11],paper:[16,2,11,20,1,20,18,20],
 pottery:[10,3,17,20,5,6,3,5],cloth:[12,1,10,20,1,15,10,14],
 stone:[3,1,17,18,1,2,1,14],wood:[10,1,10,20,2,7,5,10]};
for(const [material,row] of Object.entries(targets))
 assert.deepEqual('acid cold crush disintegrate fall magicfire fire lightning'.split(' ').map(k=>R.need({name:'Scroll',itemRules:{version:1,material}},k)),row);
assert.equal(R.need({name:'Box of Holding',magic:true},'acid'),8);
assert.equal(R.need({name:'Sword +3'},'acid'),3);
assert.equal(R.need({name:'Sword +3',itemRules:{artifact:2}},'disintegrate'),2);
assert.throws(()=>R.profile({itemRules:{version:2}}));
assert.throws(()=>R.profile({itemRules:{material:'bogus'}}));
console.log('PASS 64 targets, magic, artifacts and validation');
global.ADNDEquipment={SUPPLIES:{pack:{name:'Backpack'}}};
const renamed={name:'Silver Scroll',notes:'supply',ref:'pack'};
assert.equal(R.profile(renamed).material,'leather');
assert.equal(R.profile({...renamed,itemRules:{material:'cloth'}}).material,'cloth');
