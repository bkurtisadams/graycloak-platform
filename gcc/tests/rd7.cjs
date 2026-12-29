// node gcc/tests/rd7.cjs
const assert=require('node:assert/strict');
global.window=global;
for(const f of ['adnd-chargen','adnd-dungeon-factions','adnd-dungeon-council'])require('../'+f);
const F=DungeonFactions,C=DungeonCouncil;
const r={serial:0,factions:{wars:[]}};
const pc={_id:'abc',ownerUid:'one',cha:10,characterName:'Al'},second={_id:'def',ownerUid:'one'};
Object.assign(global,{SC:'dungeon',LV:'L1',CUR:pc,party:()=>[],CampaignDungeons:{active:{uid:'one',renewal:{L1:r}}}});
for(const [low,high,label] of [[1,5,'Very hostile'],[6,25,'Hostile'],[26,45,'Unfavourable'],[46,55,'Neutral'],[56,75,'Favourable'],[76,95,'Friendly'],[96,100,'Very friendly']]){
  for(let n=low;n<=high;n++)assert.equal(C.reaction(pc,0,()=>(n-.5)/100).band,label);
}
assert.equal(C.reaction({...pc,cha:18},-5,()=>.5).total,81);
assert.equal(C.reaction({...pc,cha:3},0,()=>0).band,'Very hostile');
assert.throws(()=>C.reaction(pc,1.4));
assert.equal(C.identity([pc,second]),C.identity([second,pc]));
const a='Ash',b='Iron',p=F.player();
const e=p.meet(a);
e.check=C.reaction(pc,0,()=>.995);
assert(!p.safe(a));
C.adjudicate(e,'grant','Allowed to visit the shrine');
assert(p.safe(a));assert(!p.safe(b));
global.CUR=second;assert(!F.player().safe(a));assert.equal(F.player().known().length,0);
global.CUR=pc;
F.setHostile(r,a,b,true);
C.pact(r,a,b,'alliance','Shared watch');
assert(!F.rivals(a,b));assert(!p.safe(b));assert.equal(F.treaty(r,b,a).kind,'alliance');
assert.throws(()=>C.pact(r,a,a,'truce'));
assert.throws(()=>F.setHostile(r,a,b,true));
r.serial=104;
assert(p.safe(a));assert.equal(F.treaty(r,a,b).kind,'alliance');
C.pact(r,b,a,'truce','Maintain the border');
assert.equal(r.factions.council.pacts.length,1);
assert.equal(F.treaty(r,a,b).kind,'truce');
C.pact(r,a,b,'end','');assert(!F.treaty(r,a,b));
p.betray(a);assert(!p.safe(a));assert(e.incident);assert(!p.rep);
console.log('PASS RD7.1 all d100 outcomes, modifiers, party identity, negotiated passage, breach, alliance, truce and revocation');
