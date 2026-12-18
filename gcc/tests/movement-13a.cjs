const assert=require('node:assert/strict');
const E=require('../adnd-equipment.js');
const suit={name:'Chain Mail +1',notes:'armor',weight:300,worn:true};
const c={armorWorn:suit.name,items:[suit,{name:'Shield +3',notes:'shield',worn:true,magic:true,weight:100}]};
for(const rule of ['half','osric','half']){
  const p=E.armourProfile(c,rule);
  assert.equal(p.cap,12);
  assert.equal(p.discount,rule==='half'?150:300);
  assert.equal(suit.weight,300);
}
for(const props of [{in:'pack'},{away:{hold:'horse'}},{worn:false},{_nocarry:true}]){
  const p=E.armourProfile({...c,items:[{...suit,...props}]});
  assert.equal(p.discount,0);assert.equal(p.cap,null);
}
assert.equal(E.armourProfile({items:[c.items[1]]}).discount,0);
assert.equal(E.armourProfile({...c,items:[{...suit,weight:150}]}).discount,0);
assert.equal(E.armourProfile({...c,items:[suit,{...suit}]}).discount,150);
(async()=>{
  const {evaluateEncumbrance:e}=await import('../vendor/osric3-rules/encumbrance.js');
  for(const [str,pct,max] of [[18,0,1100],[18,50,1350],[18,99,2350],[18,100,3000],[19,0,3000]]){
    for(const [extra,mult] of [[0,1],[1,.75],[400,.75],[401,.5],[801,.25],[1201,0]])
      assert.equal(e(max+extra,str,pct).movementMultiplier,mult);
  }
  console.log('Armour, shields, equipment state and Strength boundaries passed.');
})();
