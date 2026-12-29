// A suspended RD8 ledger must survive unchanged, including in-flight claims.
const assert=require('node:assert/strict');
global.window=global;
global.document={addEventListener(){}};
global.addEventListener=()=>{};
for(const f of ['adnd-dungeon-factions','adnd-dungeon-missions','adnd-campaign-dungeons'])require('../'+f);
const F=DungeonFactions;
const ledger={pacts:[{a:'A',b:'B',kind:'alliance',until:10}],history:[],players:[
  {uid:'one',rep:{A:6},sponsor:'A',until:null,mission:{type:'chief',ready:true,deadline:5,claim:{pc:'x',client:'z'}}},
  {uid:'two',rep:{A:-5},mission:{type:'survey',seen:[1],deadline:7}}]};
const r={serial:2,due:52,rooms:{},factions:{diplomacy:structuredClone(ledger),events:[],claims:{},recruits:{},
  wars:[{attacker:'A',defender:'B',week:2},{attacker:'A',defender:'B',week:2}]}};
const sim=F.prepare(1,[],{},r,5,null,()=>10);
DungeonRenewal.populate(1,[],{},r,5,()=>false,sim);
F.archive(r);
assert.equal(r.serial,54);assert(!r.factions.diplomacy);
assert.deepEqual(r.factions.diplomacyArchive,[{week:2,ledger}]);
assert(!F.treaty(r,'A','B'));
assert(!F.negotiate&&!F.standing&&!DungeonMissions.victory&&!DungeonMissions.step);
Object.assign(global,{SC:'dungeon',LV:'L1',CampaignDungeons:{active:{uid:'one',renewal:{L1:r}}}});
assert.match(DungeonMissions.journal(),/paused/);
CampaignDungeons.active.uid='other';assert.equal(DungeonMissions.journal(),'');
console.log('PASS RD8 frozen deadlines, saved offers, progress, pending payout, other account and idempotent archive');
require('../adnd-dungeon-council');
const pc={_id:'a'},friend={_id:'b'};
Object.assign(global,{CUR:pc,party:()=>[{personalPC:true,ch:friend}],isGM:()=>false});
const e=DungeonCouncil.player(r).meet('Red Claw'),p=DungeonCouncil.record(r);
e.jobs=[{id:'one',task:'Return <seal>',terms:'A guide',gp:0,status:'offered',notes:[]}];
assert.match(DungeonMissions.journal(),/Return &lt;seal&gt;/);
assert.doesNotMatch(DungeonMissions.board(p,null),/data-job/);
assert.doesNotMatch(DungeonMissions.board(p,e),/issue|approve|collect/);
assert.match(DungeonMissions.board(p,e),/data-job="accept"/);
global.CUR=friend;global.party=()=>[{personalPC:true,ch:pc}];
assert.match(DungeonMissions.journal(),/A guide/);
global.party=()=>[];
assert.equal(DungeonMissions.journal(),'');
assert.deepEqual(r.factions.diplomacyArchive,[{week:2,ledger}]);
console.log('PASS RD8.1 party visibility, leader change, escaping and contact controls');
