// node gcc/tests/rd51.cjs
const assert=require('node:assert/strict');
global.window=global;
global.document={createElement:()=>({}),head:{appendChild(){}}};
for(const f of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','adnd-monsters','adnd-road','osric-dungeon','adnd-dungeon-factions','adnd-dungeon-council','adnd-dungeon-command'])require('node:vm').runInThisContext(require('node:fs').readFileSync(__dirname+'/../'+f+'.js','utf8'));
const F=DungeonFactions,C=DungeonCommand;
const rooms=['orc','orc','goblin','hobgoblin','bugbear'].map((kind,i)=>({
  p:{id:i+1,neighbors:[],stock:{monster:{osricId:kind,number:4}}}
}));
function load(r){
  F.prepare(1,rooms,{},r,'test',(_,m)=>m,()=>100).apply();
  return rooms.map(({p})=>p.faction.key);
}
const r={rooms:{},serial:0};
const keys=load(r);
assert.equal(new Set(keys).size,5);
assert(rooms.every(({p})=>p.faction.chief===-1));
assert(!F.allied(rooms[0].p,rooms[1].p));
Object.assign(global,{CUR:{_id:'pc',ownerUid:'one'},party:()=>[]});
const standing=DungeonCouncil.player(r);
standing.meet(keys[0]).passage=true;
assert(standing.safe(keys[0]));
assert(!standing.safe(keys[1]));
assert.deepEqual(load(structuredClone(r)),keys);
const legacy={rooms:{'L1-r1':2},serial:2,factions:{chiefs:{'Broken Tusk':{gid:'L1-r2',index:0}},
  recruits:{},events:[],claims:{'L1-r1':{serial:2,kind:'orc',number:2}}}};
const migrated=load(legacy);
assert.equal(migrated[1],'Broken Tusk');
assert.equal(migrated[0],migrated[1]);
assert.equal(rooms[1].p.faction.chief,-1);
assert.deepEqual(load(structuredClone(legacy)),migrated);
for(const [kind,context,min,max,ac,hp,dmg] of [
  ['orc','lair',6,31,4,15,'2d4'],['orc','war',4,19,4,11,'1d6+1'],
  ['goblin','lair',3,9,4,12,'2d4'],['goblin','raid',5,5,6,7],['goblin','war',3,9,5,8,'1d8'],
  ['kobold','lair',6,21,6,1],['kobold','raid',3,3,6,1],
  ['hobgoblin','lair',6,21,2,22,'1d10+1'],['hobgoblin','raid',3,3,5,9],['hobgoblin','war',1,1,3,16,'1d8+2'],
  ['bugbear','lair',2,2,3,28,'2d8+2'],['bugbear','hunt',1,1,4,22,'2d8+1'],
  ['gnoll','lair',3,13,3,22,'2d4+2'],['gnoll','raid',1,1,5,16]
]){
  const command=C.roll(kind,context,5,()=>0);
  assert.equal(command.roles.length,min);
  assert.equal(C.roll(kind,context,5,()=>.99999).roles.length,max);
  const base='dg:'+kind;
  ADNDMonsters.register(base,ADNDRoad.statBlock(kind));
  const make=i=>C.member({kind,command},i,base);
  assert.equal(make(4),null);
  const chief=make(5),m=ADNDMonsters.get(chief.type);
  assert(chief.leader);assert.equal(chief.hp,hp);assert.equal(m.ac,ac);
  if(dmg)assert.equal(m.attacks[0].dmg,dmg);
  if(min>1){
    const guard=make(6);
    assert(!guard.leader);
    if(context==='lair')assert.equal(guard.hp,({gnoll:20,hobgoblin:16,bugbear:22})[kind]||hp);
  }
  assert.equal(make(5+min),null);
}
assert.throws(()=>C.roll('troll','lair',5,()=>0));
console.log('PASS RD5.1 independent tribes, legacy holdings, isolated reputation and all 14 command profiles');

async function placementChecks(){
  const state={tribes:{g:'Iron Horn'},commands:{}};
  const g={id:'g',level:'L1',members:[{}],faction:{room:1,key:'Iron Horn',kind:'orc',organized:true}};
  Object.assign(global,{
    LV:'L1',SC:'dungeon',CB:null,ENC:{groups:[g]},FOES:[{gid:'g',hp:2,x:1,y:1}],
    party:()=>[],tok:{x:2,y:2},isGM:()=>true,
    ADNDParty:{isCampaignGM:async()=>false},
    CampaignDungeons:{active:{camp:'camp',cfg:{site:'one',seed:'s'},renewal:{L1:{factions:state}}}},
    ADNDDungeon:{levels:{1:{rooms:[{p:{id:1},poly:[]}]}},spotsIn:()=>[[1,1],[2,2],[3,3]]}
  });
  await assert.rejects(C.install('g','lair'),/GM access/);
  ADNDParty.isCampaignGM=async()=>true;
  await assert.rejects(C.install('g','lair'),/Only 1 available/);
  assert.deepEqual(state.commands,{});
  assert.equal(g.members.length,1);
  assert.equal(g.faction.command,undefined);
  console.log('PASS campaign GM check and no partial retinue in a crowded room');
}
placementChecks().catch(e=>{console.error(e);process.exitCode=1;});
