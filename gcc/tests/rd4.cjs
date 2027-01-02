// node gcc/tests/rd4.cjs — actual encounter, placement and OSRIC tables in a corridor fixture.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
global.window=global;
for(const file of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon','adnd-monsters','adnd-monster-book','adnd-dungeon-rest']){
 vm.runInThisContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),{filename:file});
}
const rand=OSRICDungeon.mulberry32(84);
Math.random=rand;
let rolls=0;
const interruptions=[];
for(let depth=1;depth<=10;depth++)for(let i=0;i<100;i++){
 const m=OSRICDungeon.wandering(depth,GCCMonsterBook.placeable);
 assert(m&&m.number>=1&&(m.gmOnly?m.name&&!GCCMonsterBook.placeable(ADNDBestiary.get(m.id)):GCCMonsterBook.placeable(ADNDBestiary.get(m.id))));rolls++;
}
Object.assign(global,{
 logSceneRest:(...args)=>interruptions.push(args),
 SC:'dungeon',SCENES:{dungeon:{dungeon:true}},CUR:{},LV:'L2',segCache:{},FOES:[],CB:null,
 S:{cols:50,rows:1},NC:50,NR:1,FT:10/3,ci:Math.floor,cc:i=>i+.5,ftSq:()=>FT,sq5:n=>n*5/FT,
 tok:{x:.5,y:.5},sneaking:false,dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),
 active:f=>!f.dead&&!f.surrendered&&!f.fled&&!f.routing,alive:f=>!f.dead&&!f.fled,
 helpless:f=>f.paralyzed,okPos:()=>true,party:()=>[],GCCCreatureScenes:{contacts:()=>[]},
 ADNDTraps:{at:()=>false,hazard:()=>false},stairAt:()=>false,
 stepBlocked:(x,y,i,j)=>Math.min(x,i)===door,standable:()=>true,
 inLOS:(x,y)=>x<corner,litAt:()=>false,allySees:()=>false,pcSightSq:()=>7,
 DelveAwareness:{state:f=>f.sense?.state||'Unaware',set:(list,f,state)=>{f.sense={state}}},
 grp:id=>ENC.groups.find(g=>g.id===id),saveFoes:()=>saves++,draw:()=>{},nar:()=>{},logl:s=>msgs.push(s),toast:s=>{throw Error(s)},
 noticedBy:()=>null,d:()=>{checks++;return die},nowAbs:()=>clock,addMinutes:(c,n)=>clock+=n,
 startCombat:(g,pick,forced,guard)=>{CB={g,guard}},saveChar:()=>{},saveRet:()=>{},savePos:()=>{},hud:()=>{},ESC:String,
 ADNDRoad:{statBlock:id=>({name:id,hd:{hitDice:1},move:60})},leadsOf:()=>null,
 foesKey:()=>'state',lj:()=>structuredClone(saved),sj:(k,v)=>{saved=structuredClone(v)},
 ENC:{groups:[{id:'L2-r1',name:'Guards'}]}
});
let door=2,corner=50,saves=0,checks=0,die=1,clock=28,saved={},msgs=[];
const guard={gid:'L2-r1',x:5.5,y:.5,hp:2,M:{move:90},xpPaid:true};
FOES=[guard];
assert.equal(DungeonRest.noise('Search'),null);
assert.equal(guard.sense,undefined);
assert.equal(DungeonRest.check(1),false);
assert.equal(checks,0);
assert.equal(DungeonRest.check(2),false);
assert.equal(checks,1);
assert.equal(guard.x,5.5);
door=-1;corner=2;
DungeonRest.noise('Search');
assert.equal(guard.sense.state,'Alerted');
assert.equal(guard.x,3.5);
assert.equal(guard.hp,2);assert(guard.xpPaid);
guard.sense=null;guard.x=2.5;sneaking=true;
assert.equal(DungeonRest.noise('Walk'),null);assert(!guard.sense);
sneaking=false;corner=50;assert.equal(DungeonRest.noise('Walk').id,guard.gid);
guard.x=23.5;guard.sense=null;
DungeonRest.noise('Battle',new Set([guard.gid]));assert(!guard.sense);
assert.equal(DungeonRest.noise('Battle',new Set()),null);
assert.equal(guard.sense.state,'Suspicious');assert.equal(guard.x,17.5);assert(!CB);
assert(DungeonRest.check(80,[{name:'Sam'}]));
assert.deepEqual(interruptions,[[28,2,[{name:'Sam'}],true]]);
assert.equal(clock,30);assert(CB.guard);assert.equal(CB.g.id,guard.gid);
assert.equal(FOES.length,1);assert.equal(guard.x,6.5);
assert.equal(DungeonRest.check(80),false);assert.equal(checks,2);
CB=null;guard.dead=true;die=6;clock=90;
assert.equal(DungeonRest.explore(60,'Walk'),false);assert.equal(checks,4);
const tableRoll=OSRICDungeon.wandering;OSRICDungeon.wandering=()=>({id:'kobold',number:10});
die=1;clock=119;assert(DungeonRest.check(5));
const g=CB.g;assert(g.wandering&&g.placed&&g.members.length===10);
assert(g.id.startsWith('L2-w'));assert.equal(clock,120);
assert.equal(new Set(g.members.map(m=>m.x)).size,g.members.length);
assert(g.members.every(m=>m.x>=6.5&&m.x<=18.5));
const copy={groups:[]};GCCMonsterBook.restore(copy,saved);assert.equal(copy.groups[0].id,g.id);
LV='L1';GCCMonsterBook.restore(copy,saved);assert(!copy.groups.length);
LV='L2';CB=null;
for(const f of FOES)f.dead=true;
for(const m of saved[g.id])m.dead=true;
assert(!DungeonRest.check(30));
OSRICDungeon.wandering=tableRoll;clock+=1440;assert(DungeonRest.check(30));assert.notEqual(g.id,CB.g.id);
assert(!saved[g.id]);assert.equal(ENC.groups.filter(g=>g.wandering).length,1);
console.log('PASS RD4',rolls,'table rolls, hearing, stealth, barriers, patrol identity, rest, watches, persistence and cooldown');
vm.runInThisContext(fs.readFileSync(__dirname+'/../adnd-dungeon-factions.js','utf8'));
const holding={id:2,faction:{...DungeonFactions.faction('goblin'),room:2}};
global.ADNDDungeon={on:{site:'site-test'},levels:{2:{rooms:[{p:holding,poly:[]}]}},pip:()=>true};
ENC.groups=[{id:'local',faction:holding.faction},{id:'rival',faction:{...DungeonFactions.faction('orc'),room:3}}];
FOES=[{...guard,gid:'rival',x:7.5,dead:false},{...guard,gid:'local',x:13.5,dead:false}];
CB=null;clock=29;corner=50;
assert(DungeonRest.check(1));assert.equal(CB.g.id,'local');
CB=null;clock=59;FOES[1].dead=true;
assert(DungeonRest.check(1));assert.equal(CB.g.id,'rival');
console.log('PASS RD5 patrol preference ends when the holding falls');
// An unindexed monster has no combat stats. Preserve the rolled result on the floor.
CB=null;clock=89;corner=9;FOES=[];saved={};ENC.groups=[];
global.toast=s=>msgs.push(s);
OSRICDungeon.wandering=()=>({name:'Unknown wanderer',number:1,gmOnly:true,id:null,formula:'1'});
assert(DungeonRest.check(1));
assert.equal(CB,null);
assert.equal(saved['L2-review'].rolls[0].name,'Unknown wanderer');
assert(msgs.some(x=>x.includes('GM resolution')&&x.includes('Unknown wanderer')));
console.log('PASS PT1 unindexed wanderer retained for GM resolution');
