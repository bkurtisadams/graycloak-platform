const assert=require('node:assert/strict');
global.window=global;
global.ADNDEquipment=require('../adnd-equipment.js');
require('../adnd-documents.js');
require('../adnd-compendium.js');
require('../adnd-treasure.js');
const U=ADNDUses;
const seq=[.26,.34],extra=ADNDTreasure.resolveFind(ADNDTreasure.magicFind('potion',()=>seq.shift())[0].find);
assert.equal(extra.ref,'extra_healing_potion');
const c={hpCurrent:1,hpMax:100,items:[{...extra,qty:2}]};
const drink=(mode='third',rng=()=>0)=>U.use(c,c.items[0],mode,10,rng);
const next=()=>{const {items,hpCurrent}=drink();Object.assign(c,{items,hpCurrent});};
assert.equal(drink('full',()=>.999).amount,27);
next();assert.equal(c.items[0].thirdsLeft,2);assert.throws(()=>drink('full'));
next();next();assert.equal(c.hpCurrent,4);assert.equal(c.items[0].qty,1);
assert.equal(drink('full').amount,6);assert.equal(drink('full').items.length,0);
const h={name:'Potion of Healing',qty:1};
c.items=[h];assert.throws(()=>drink());assert.equal(drink('full').amount,4);
assert.equal(drink('full',()=>.999).amount,10);
for(const patch of [{unid:true},{treasure:'magic'},{away:{}},{in:'lost'},{qty:0},{itemRules:{artifact:2,until:11}}]){
 c.items=[{...h,...patch}];assert.throws(()=>drink('full'));
}
c.items=[h];c.hpCurrent=99;assert.equal(drink('full').hpCurrent,100);
for(const hp of [100,0,-4]){c.hpCurrent=hp;assert.throws(()=>drink('full'));}
const rod={name:'Rod',qty:1,itemRules:{combat:{charges:1}}};
c.items=[rod];c.items=drink('charge').items;
assert.equal(rod.itemRules.combat.charges,1);
assert.equal(c.items[0].itemRules.combat.charges,0);
assert.throws(()=>drink('charge'));
rod.itemRules.combat.perAttack=true;assert.equal(U.kind(rod),'');
console.log('PASS doses, stacks, limits, storage, suppression and charge guards');
