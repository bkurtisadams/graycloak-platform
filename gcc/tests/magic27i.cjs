const assert=require('node:assert/strict');
global.window=global;
const E=require('../adnd-equipment.js');
require('../adnd-documents.js');
require('../adnd-compendium.js');
const R=ADNDItemRules;
const catalogue=GCCCompendium.catalog(E,[]);
const give=name=>GCCCompendium.make(catalogue.find(d=>d.name===name));
const hammer=give('Hammer of the Dwarfs'),other=give(hammer.name);
const actor={race:'Dwarf',characterClass:'Cleric/Fighter'};
const power=r=>R.weaponPower(actor,r,0,1);
assert.equal(power(hammer).bonus,2);
const word=hammer.itemRules.combat.abilities[0].word;
hammer.itemRules.combat.abilities[0].word='Changed';
assert.equal(other.itemRules.combat.abilities[0].word,word);
assert.equal(give(hammer.name).itemRules.combat.abilities[0].word,word);
actor.knownCommands=[word.toLowerCase()];
assert.equal(power(other).bonus,3);
assert.equal(power(other).throwPowers.returning,true);
const blade=give('Giantbane'),axe=give('Axe of Hurling');
for(const r of [blade,axe,hammer]){
 assert.equal(E.findWeapon(r.name).id,r.ref);
 assert.equal(r.itemRules.enhancement,2);
 assert.equal(r.itemRules.type,'weapon');
}
const p=power(blade),w={magic:p.bonus,versus:p.versus,meleePowers:p.meleePowers};
for(const [name,bonus,factor] of [['Giant rat',2,1],['Ogre',3,1],['Ettin',3,1],['Troll',3,1],['Giant, frost',3,2],['Storm giant',3,2]]){
 assert.equal(R.against(w,{name}).magic,bonus);
 assert.equal(R.damageFactor(w,{name}),factor);
}
assert.equal(R.against(w,{creatureFamilies:['trueGiant']}).magic,3);
const base=E.findWeapon(axe.name).thrown;
assert.equal(R.throwProfile(base,axe.itemRules.combat).inc*5,60);
assert.equal(base.inc,10);
console.log('PASS independent catalogue copies, base weapon identities, hammer, giant subtypes and axe range');
