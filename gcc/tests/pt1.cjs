// node gcc/tests/pt1.cjs
const assert=require('node:assert/strict');
global.window=global;
global.document={createElement:()=>({}),head:{appendChild(){}}};
for(const f of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','adnd-monsters','adnd-road','osric-dungeon','adnd-monster-book'])require("node:vm").runInThisContext(require("node:fs").readFileSync(__dirname+"/../"+f+".js","utf8"));
const {statBlock,monsterFor}=ADNDRoad;
const sum='rat-giant-sumatran';
for(const name of ['giant rat','Giant rats','Rat, Giant','Rat, giant (Sumatran)']){
  assert.equal(ADNDBestiary.find(name),sum);
  const m=monsterFor({monster:name});
  assert.deepEqual([m.ac,m.hp,m.move,m.swim,m.noEnc,m.lairChance,m.disease,m.treasureType,m.size],
    [7,'1d4',120,60,'5d10',10,5,'C','S']);
  assert.deepEqual(m.attacks,[{name:'bite',dmg:'1d3'}]);
}
assert.equal(statBlock('rat-giant-big').hp,'1');
assert.equal(statBlock('rat-giant-big').attacks[0].dmg,'1');
assert.equal(statBlock('rat-giant-bigger').hp,'1d4');
for(const [r,n] of [[0,1],[.25,2],[.5,3],[.999,4]])assert.equal(ADNDMonsters.rollHp('rat-giant',()=>r),n);
for(const [id,ac,hd] of [['rust-monster',2,5],['carcass-creeper',3,3]]){
  const m=statBlock(id);
  assert.equal(m.ac,ac);assert.equal(m.hd.hitDice,hd);
  assert(m.gmAttack);assert.deepEqual(m.attacks,[]);
  assert(GCCMonsterBook.placeable(ADNDBestiary.get(id)));
}
const mm={name:'Test beast',armorClass:0,hitDice:'3+1',attacks:2,damage:'1d4/2d6',move:120};
assert.deepEqual(monsterFor({mm}).attacks.map(a=>a.dmg),['1d4','2d6']);
assert.deepEqual(monsterFor({mm:{...mm,damage:'special'}}).attacks,[]);
assert(statBlock('missing-id').gmOnly);
let manual=0,review=0,automatic=0;
for(const [id,b] of Object.entries(ADNDBestiary.B)){
  const m=statBlock(id,()=>0);
  assert.equal(m.book,b.name,id);
  if(m.gmOnly){assert(m.gmAttack);review++;continue}
  assert.equal(m.ac,b.ac,id);
  if(b.hp)assert.equal(m.hp,b.hp,id);
  if(m.gmAttack){manual++;assert.deepEqual(m.attacks,[],id)}
  else {automatic++;assert(m.attacks.length,id);assert(m.attacks.every(a=>a.dmg),id)}
}
console.log('PASS PT1 bestiary',{automatic,manual,review});
(async()=>{
 let floors=0,rooms=0,unmapped=0,special=0;
 for(const [size,p] of Object.entries(OSRICDungeon.sizes))for(let i=0;i<22;i++){
   const seed='RD1-'+i,plan=OSRICDungeon.plan(seed,size,p.rooms[i],p.depth[i]),gen=new OSRICDungeon();
   for(let l=1;l<=plan.targets.length;l++){
     floors++;
     for(const piece of await gen.generatePlanned(l,seed,plan)){
       const m=piece.stock?.monster;
       if(!m)continue;
       rooms++;
       if(!m.osricId){unmapped++;continue}
       const block=statBlock(m.osricId,()=>0);
       assert(block.name&&block.name!=='Monster',m.name);
       if(block.gmAttack)special++;
       else assert(block.attacks.length,m.name);
     }
   }
 }
 console.log('PASS PT1 dungeon sample',{floors,rooms,unmapped,special});
})().catch(e=>{console.error(e);process.exitCode=1});
