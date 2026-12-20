const assert=require('node:assert/strict');
global.window=global;
const E=require('../adnd-equipment.js');
require('../adnd-documents.js');
require('../adnd-compendium.js');
const R=ADNDItemRules,P=ADNDProtection;
const rows=GCCCompendium.catalog(E,[['Bag of holding I',15,250,2500]]);
const give=name=>GCCCompendium.make(rows.find(r=>r.name===name));
const bag=give('Bag of holding I');
assert.deepEqual([bag.value,bag.fixW,bag.cap,bag.itemRules.material],[2500,15,250,'cloth']);
const potion=give('Potion of Healing');
assert.deepEqual([potion.magic,potion.value,potion.heal],[true,400,[2,4,2]]);
const blades=rows.filter(d=>d.name.startsWith('Dragonbane Long Sword (OSRIC'));
assert.equal(blades.length,10);
for(const d of blades){
 const item=JSON.parse(JSON.stringify(GCCCompendium.make(d)));
 assert.equal(E.findWeapon(item.name).id,'long_sword');
 const {bonus,versus,meleePowers}=R.weaponPower({},item,0,0);
 const w={magic:bonus,versus,meleePowers};
 for(const species of ['Dragon, red','White dragon','Dragon turtle']){
   const target={species},colour=d.name.split('· ')[1].slice(0,-1).toLowerCase();
   assert.equal(R.against(w,target).magic,species==='Dragon turtle'?2:4);
   assert.equal(R.damageFactor(w,target),species.toLowerCase().includes(colour)?3:1);
 }
}
for(let n=1;n<=5;n++){
 const a=give('Amulet of Natural Armour +'+Math.min(n,4)),b=give('Cloak of Resistance +'+n);
 a.worn=b.worn=true;
 const c={items:[a,b],acBase:10},p=P.profile(c,()=>0);
 P.apply(c,p);
 assert.equal(c.ac,10-Math.min(4,n));
 assert.equal(P.save(10,13,p,{}).total,10+n);
}
console.log('PASS ten dragon variants, worn bonuses, potion and bag metadata');
