// Run with node gcc/tests/rd6.cjs
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
global.window=global;
global.addEventListener=()=>{};
global.document={addEventListener(){}};
for(const file of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon','adnd-dungeon-factions','adnd-campaign-dungeons']){
  vm.runInThisContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),{filename:file});
}
const F=DungeonFactions;
const room=(id,kind,n)=>({p:{id,neighbors:[3-id],item:{},stock:{monster:{name:kind,osricId:kind,number:n}}},poly:id});
const resident=(x,y)=>({hp:2,hpMax:7,x,y,patrol:{x,y},xpPaid:false});
function fixture(n=1){
  return {rooms:[room(1,'orc',5),room(2,'goblin',n)],r:{serial:0,rooms:{},factions:{
    commands:{'L1-r1':{start:0,roles:[{rank:'Chief'}]}},claims:{},events:[],recruits:{}}},
    foes:{'L1-r1':Array.from({length:6},(_,j)=>resident(1,j)),
          'L1-r2':Array.from({length:n},(_,j)=>resident(2,j))}};
}
function visit(s,seed,due=1){
  const {rooms,r,foes}=s;
  r.due=due;
  const inside=(x,y,poly)=>x===poly;
  const politics=F.prepare(1,rooms,foes,r,seed,(_,m)=>m,()=>30,inside);
  DungeonRenewal.populate(1,rooms,foes,r,seed,inside,politics);
  politics.apply();
  return r.factions.wars;
}
const found={};
for(let seed=0;seed<500;seed++){
  const state=fixture(),reports=visit(state,seed);
  const copy=fixture();
  visit(copy,seed);
  assert.deepEqual(state,copy);
  if(!reports.length)continue;
  const w=reports[0];
  found[w.result]??=seed;
  assert.equal(w.from,1);assert.equal(w.to,2);
  if(w.result==='capture'){
    const group=state.foes['L1-r2-v1'];
    assert.equal(group.length,1);
    assert.equal(group[0].hp,2);assert.equal(group[0].hpMax,7);
    assert.equal(group[0].patrol,undefined);
    assert.equal(group[0].x,2);
    assert.equal(group[0].xpPaid,false);
    assert.equal(state.foes['L1-r2'],undefined);
    const old=state.foes['L1-r1'];
    assert(!old[0].fled);assert(old[1].fled&&old[1].xpPaid);
    assert.equal(old.filter(f=>!f.fled).length+group.length,6);
    const snapshot=structuredClone(state);
    visit(state,seed,0);
    assert.deepEqual(state,snapshot);
  }
  if(w.result==='repulse')assert.equal(state.foes['L1-r1'].filter(f=>f.fled&&f.xpPaid).length,1);
  if(w.result==='stalemate')assert.deepEqual(state.foes,fixture().foes);
  visit(state,seed,2);
  assert.equal(reports.length,1);
}
assert.deepEqual(Object.keys(found).sort(),['capture','repulse','stalemate']);
for(const change of [
 s=>{s.rooms[1].p.stock.monster.osricId='orc';
     s.r.factions.tribes={'L1-r1':'Broken Tusk','L1-r2':'Broken Tusk'};},
 s=>s.rooms[1].p.stock.monster.osricId='bat-giant',
 s=>s.rooms[0].p.neighbors=[],
 s=>s.rooms[1].p.item.sealed=true,
 s=>s.rooms[1].p.stock.quest=true,
 s=>s.foes['L1-r1'].forEach(f=>f.x=3),
 s=>s.foes['L1-r2'][0].surrendered=true,
 s=>delete s.foes['L1-r1'],
 s=>s.foes['L1-r1'].slice(2).forEach(f=>f.fled=true)
]){
  const s=fixture();change(s);
  assert.equal(visit(s,found.capture).length,0);
}
const patrol=fixture();
patrol.foes['L1-wander-1']=[resident(2,3)];
assert.equal(visit(patrol,found.capture)[0].result,'stalemate');
assert(patrol.foes['L1-r2']);
const prisoner=fixture(2);
prisoner.foes['L1-r2'][1].surrendered=true;
assert.equal(visit(prisoner,found.capture)[0].result,'stalemate');
let raids=0;
for(let seed=0;seed<200;seed++){
  const s=fixture(8);
  const logs=visit(s,seed,52);
  assert(logs.length<=12);
  for(let i=1;i<logs.length;i++)assert(logs[i-1].week-logs[i].week>=3);
  raids+=logs.filter(w=>w.result==='raid').length;
}
assert(raids>0);
console.log('PASS RD6 500 repeatable openings and 200 year-long simulations, transfers, truce, protected rooms, patrols and prisoners');
