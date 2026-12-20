const assert=require('node:assert/strict');
global.window=global;
const E=require('../adnd-equipment.js');
require('../adnd-documents.js');
require('../adnd-compendium.js');
const R=ADNDItemRules,P=ADNDProtection,rows=GCCCompendium.catalog(E,[]);
const variants=rows.filter(d=>d.description?.startsWith('Campaign variant'));
assert.equal(variants.length,9);
for(const d of variants){
 const item=GCCCompendium.make(d),a=item.itemRules.combat.abilities[0];
 assert.equal(E.findWeapon(item.name).id,item.ref);
 const {bonus,versus}=R.weaponPower({},item,0,0);
 for(const family of Object.keys(R.families)){
   assert.equal(R.against({magic:bonus,versus},{creatureFamilies:[family]}).magic,(family===a.target||a.target==='dragon'&&family.endsWith('Dragon'))?3:1,d.name);
 }
 a.bonus=5;
 assert.equal(GCCCompendium.make(d).itemRules.combat.abilities[0].bonus,3);
}
for(let ac=2;ac<=9;ac++){
 const b=GCCCompendium.make(rows.find(d=>d.name==='Bracers of Defense (AC '+ac+')'));
 const c={acBase:10,items:[b]};
 b.worn=true;
 P.apply(c,P.profile(c,()=>0));assert.equal(c.ac,ac);
 c.items.push({notes:'armor',worn:true,name:'Leather'});c.acBase=8;
 P.apply(c,P.profile(c,()=>0));assert.equal(c.ac,8);
}
console.log('PASS campaign weapons, independent copies and bracers');
