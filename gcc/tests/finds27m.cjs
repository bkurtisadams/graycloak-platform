const assert=require('node:assert/strict');
global.window=global;
global.ADNDEquipment=require('../adnd-equipment.js');
require('../adnd-documents.js');
require('../adnd-compendium.js');
require('../adnd-treasure.js');
const T=ADNDTreasure;
function find(k,...q){return T.magicFind(k,()=>q.shift()??0)[0];}
const resolve=i=>T.resolveFind(JSON.parse(JSON.stringify(i.find)));
const bag=find('misc',.55,.63,.6);
assert.equal(resolve(bag).cap,1000);
assert.equal(bag.weight,350);
const ring=find('ring',.4,.5,.94);
assert.equal(resolve(ring).itemRules.effects.ac,3);
assert.equal(resolve(find('ring',.4,.5,.97)),null);
assert.equal(resolve(find('ring',.4,.95)),null);
assert.equal(resolve(find('sword',.4,.96,.4)).name,'Giantbane');
assert.equal(resolve(find('sword',.4,.96,.17,.75)).name,'Dragonbane Long Sword (OSRIC · Red)');
assert.equal(resolve(find('weapon',.6,.96,.64)).itemRules.combat.abilities[0].returning,true);
assert.equal(resolve(find('armour',.36,.6)).name,'Plate Mail +2');
assert.equal(resolve(find('weapon',.45,.8,.99)).itemRules.enhancement,5);
assert.equal(resolve(find('potion',.46)).value,400);
assert.equal(resolve(find('scroll',.2)),null);
const pc={items:[]};
for(const i of [ring,bag,ring])T.pickUp(pc,i);
assert.equal(pc.items.length,2);
assert.ok(pc.items.every(r=>r.unid&&!r.pendingXP&&!r.itemRules));
for(const [spec,count] of [['Hoard 4',3],['Hoard 5',4],['Hoard 6',5],['Hoard 7',5],['Hoard 8',6],['Cache 7',6],['Cache 8',12],['Cache 10',2]]){
 const a=T.rollClass(spec,()=>0).items.filter(i=>i.kind==='magic');
 assert.equal(a.length,count,spec);assert.equal(new Set(a.map(r=>r.find.uid)).size,count);
}
assert.equal(T.magicFind('misc',()=>.999).length,2);
console.log('PASS treasure branches, bundled awards, per-copy IDs and pending rolls');
