const assert=require('node:assert/strict');
global.window=global;
require('../adnd-documents.js');
require('../adnd-compendium.js');
const P=ADNDProtection;
const template=GCCCompendium.catalog(new Proxy({},{get:()=>({})}),[]).find(d=>d.name==='Ring of Protection +3');
const ring=GCCCompendium.make(template),copy=GCCCompendium.make(template);
ring.worn=true;
ring.name='Moonstone';
copy.itemRules.effects.ac=2;
assert.equal(ring.itemRules.effects.ac,3);
assert.equal(template.effects.ac,3);
const effect=(kind,ac,save)=>({version:1,kind,ac,save});
const jewel={worn:true,name:'Star',itemRules:{version:1,effects:effect('worn',2,1)}};
const c={acBase:10,items:[ring,jewel]};
function check(ac,save){
 const p=P.profile(c,()=>0);
 P.apply(c,p);
 assert.equal(c.ac,ac);
 assert.equal(P.save(10,13,p,{}).total,10+save);
}
check(5,4);
c.items.push({...jewel,itemRules:{effects:effect('worn',1,2)}});
check(5,5);
c.items.pop();
c.items.push({notes:'armor',worn:true,magic:true,name:'Mail'});
check(8,4);
jewel.in='bag';
check(10,3);
ring.name=template.name;
ring.itemRules.effects=effect('none',0,0);
check(10,0);
assert.equal(P.isRow(ring),false);
assert.equal(ADNDItemRules.profile(jewel).enhancement,0);
for(const bad of [effect('worn',0,0),effect('worn',-1,1),effect('ring',1,2.5),effect('unknown',1,2)]){
 assert.throws(()=>ADNDItemRules.profile({...jewel,itemRules:{version:1,effects:bad}}),/Invalid wearer/);
}
console.log('PASS independent grants, combined protection, suppression, storage and invalid effects');
