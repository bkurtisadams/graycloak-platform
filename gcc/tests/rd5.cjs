// Run with node gcc/tests/rd5.cjs
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
global.window=global;
global.addEventListener=()=>{};
global.document={addEventListener(){}};
for(const file of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon','adnd-dungeon-factions','adnd-campaign-dungeons']){
  vm.runInThisContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),{filename:file});
}
const F=DungeonFactions;
const room=(id,kind,neighbors,n=4)=>({p:{id,neighbors,item:{},stock:kind?
  {monster:{name:kind,number:n,osricId:kind}}:{contents:'empty'}},poly:id});
const dead={dead:true,hp:0,xpPaid:true},wound={hp:1,hpMax:6};
function run(rooms,foes,due=52,r={serial:0,rooms:{}},seed='test'){
  // Explicit test command seats. No automatic election on arrival.
  if(!r.factions){
    const commands={};
    for(const {p} of rooms)if(['orc','goblin'].includes(p.stock.monster?.osricId))
      commands['L1-r'+p.id]={start:0,roles:[{rank:'Chief'}]};
    r.factions={claims:{},events:[],recruits:{},commands};
  }
  r.due=due;
  const politics=F.prepare(1,rooms,foes,r,seed,(_,m)=>m,()=>20);
  DungeonRenewal.populate(1,rooms,foes,r,seed,()=>false,politics);
  politics.apply();
  return r;
}
const vac=()=>({'L1-r2':[dead]});
const pair=()=>[room(1,'goblin',[2]),room(2,'bat-giant',[1],1)];
const rooms=pair(),foes=vac(),r=run(rooms,foes);
assert.equal(rooms[1].p.settlers.monster.osricId,'goblin');
assert(F.allied(rooms[0].p,rooms[1].p));
assert(!foes['L1-r2']);
const restored=pair();
run(restored,foes,0,structuredClone(r));
assert.deepEqual(restored,rooms);
for(const mid of [room(3,'bat-giant',[1,2]),room(3,null,[1,2]),room(3,null,[])]){
  const route=[room(1,'goblin',[3]),room(2,'bat-giant',[3],1),mid];
  assert.equal(!!run(route,vac()).factions.claims['L1-r2'],mid.p.stock.contents==='empty'&&!!mid.p.neighbors.length);
}
const rivals=[room(1,'goblin',[2]),room(2,'bat-giant',[1,3],1),room(3,'orc',[2])];
const winner=seed=>run(structuredClone(rivals),vac(),52,undefined,seed).factions.claims['L1-r2'].kind;
const winners=Array.from({length:30},(_,i)=>winner(i));
assert.deepEqual(new Set(winners),new Set(['orc','goblin']));
assert.deepEqual(winners,winners.map((_,i)=>winner(i)));
const lair=pair().slice(0,1),save=run(lair,{},0);
const damaged={'L1-r1':[dead,wound,{hp:3},{hp:4}]};
run(lair,damaged,1,save);
assert.equal(lair[0].p.faction.chief,0);
assert.equal(lair[0].p.faction.extra,0);
run(lair,damaged,52,save);
assert.equal(lair[0].p.faction.extra,0);
assert.deepEqual(damaged['L1-r1'],[dead,wound,{hp:3},{hp:4}]);
const group={id:'A',level:'L1',faction:lair[0].p.faction};
const data=F.census([group,{id:'B',level:'L1',wandering:true}],
  [dead,wound,{hp:3,fled:true},{hp:4,surrendered:true},{hp:2}].map((m,i)=>({...m,i,gid:'A'})),'L1');
assert.equal(data.rows[0].count,2);
assert.equal(data.rows[0].lost,3);
assert.equal(data.rows[0].chief,null);
assert(!F.allied(group,{faction:F.faction('orc')}));
console.log('PASS RD5 expansion, borders, competition, leader loss, census and reload');
