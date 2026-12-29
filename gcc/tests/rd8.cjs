// Run with node gcc/tests/rd8.cjs
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
global.window=global;
global.addEventListener=()=>{};
global.document={addEventListener(){}};
for(const file of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon','adnd-dungeon-factions','adnd-dungeon-missions']){
  vm.runInThisContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),{filename:file});
}
const F=DungeonFactions;
const floor=()=>({serial:0,rooms:{},factions:{chiefs:{},recruits:{},claims:{},events:[],wars:[]}});
const M=DungeonMissions,r=floor(),giver='Copper Claw',target='Red Spear';
const p=F.standing(r,'one');
p.accept(giver);
const record=F.registry(r).players[0];
const groups=[{id:'g',faction:{...F.faction('kobold'),chief:0}},
              {id:'t',faction:{...F.faction('goblin'),chief:1}}];
const actors=[{gid:'g',i:0,hp:1},{gid:'t',i:0,hp:1},{gid:'t',i:1,hp:1}];
const pc={_id:'hero'},s={pc,uid:'one',renewal:{L1:r}};
Object.assign(global,{CUR:pc,SC:'dungeon',LV:'L1',FOES:actors,CB:null,
  CampaignDungeons:{active:s,savePolitics(){}},active:f=>!f.dead,grp:id=>groups.find(g=>g.id===id),
  ESC:String,logl(){},toast(){},confirm:()=>true});
const mission=type=>record.mission={type,target,giver,id:'m',deadline:6};
mission('chief');
M.victory([actors[1]]);
assert(!record.mission.ready);
actors[2].dead=true;
M.victory([actors[2]]);
assert(record.mission.ready);
s.uid='other';
assert.equal(M.journal(),'');
s.uid='one';LV='L2';
assert.equal(M.journal(),'');
LV='L1';
assert.match(M.journal(),/Ready for payment/);
mission('chief');
M.checkCurrent();assert.equal(record.workLog[0].result,'Leader gone');
actors[2].dead=false;
mission('raid');r.serial=6;M.checkCurrent();
assert.equal(record.workLog[0].result,'Expired');
r.serial=0;
mission('raid');actors[1].dead=actors[2].dead=true;
M.checkCurrent();assert.equal(record.workLog[0].result,'Target gone');
actors[1].dead=actors[2].dead=false;
mission('envoy');
assert(!p.deliver(giver,'Broken Tusk'));
assert(p.deliver(giver,target));
assert.equal(F.treaty(r,target,giver).until,3);
assert(!p.deliver(giver,target));
mission('raid');M.checkCurrent();
assert.equal(record.workLog[0].result,'Treaty changed');
mission('survey');p.betray(giver);M.checkCurrent();
assert.equal(record.workLog[0].result,'Sponsor turned hostile');
assert(!record.mission);
console.log('PASS RD8 targeted victory, account and floor scope, expiry, lost targets, truce and betrayal');
