// Offline reducer checks with the authored maps and real monster and treasure tables.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const ctx = vm.createContext({structuredClone});
ctx.window = ctx;
for (const name of ['adnd-monsters.js', 'adnd-treasure.js']) vm.runInContext(read(name), ctx);
// Inspect private functions in this test context only.
vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={',
  'root.SharedDungeon={create,act,openFight,speedPair,segmentSquares,tick,'),ctx);
const {create,act,openFight,speedPair,segmentSquares,tick}=ctx.SharedDungeon;
const map=JSON.parse(read('maps/moathouse_scene.json'));
const enc=JSON.parse(read('maps/moathouse_encounters.json'));
const s=create(map,enc,{x:20.5,y:40.5,level:'1st-floor'});
const docs=read('adnd-documents.js');
vm.runInContext(docs.slice(docs.indexOf('function save(roll,need,protection,mods)'),docs.indexOf('function fireWard(c,weapon,minute)'))+';window.ADNDProtection={save}',ctx);
Object.assign(ctx,{holdMods:()=>[-2,0,2],evil:({M})=>M.align.endsWith('E')});
for(const id of ['A','B'])act(s,map,enc,id,id,{kind:'join',profile:{name:id,hp:20,max:20,ac:9,saveSpell:12,mental:2}},'A');
const [a,b]=s.heroes;
const gang=s.monsters.filter(m=>m.group==='bandits'),f=gang[0];
for(const m of gang.slice(1))m.hp=0;
Object.assign(f,{x:a.x,y:a.y-3,hp:5,max:6});
Object.assign(b,{x:a.x+2,y:a.y});
const base=structuredClone(s);
Object.assign(ctx,{campaignTarget:()=>({need:1}),attackHits:()=>true,monThac0:()=>20});
const equipment=require('../adnd-equipment.js');
ctx.eqWeapon=id=>equipment.WEAPONS[id];
function setup(ours,theirs,adjust=0){
 const s=structuredClone(base),[a,b]=s.heroes,f=s.monsters.find(m=>m.id==='bandits-0');
 a.speed=2;a.reaction=adjust;b.speed=7;
 a.move=b.move=12;
 s.battle={group:'bandits',round:0};
 const open=()=>{
  vm.runInContext('Math.random=(()=>{let seq=['+(ours-.5)/6+','+(theirs-.5)/6+'];return ()=>seq.shift()??.1})()',ctx);
  openFight(s,map);
 };
 const order=(id,kind,args={})=>act(s,map,enc,id,id,{kind,...args},'A');
 return {s,a,b,f,open,order};
}
{
 const {s,a,b,open,order}=setup(2,1,1);
 open();const bt=s.battle;
 assert.equal(bt.round,0);assert.equal(bt.seg,2);
 assert.equal(bt.queue.join(),'A');assert.equal(bt.foeTurn.length,1);
 assert.throws(()=>order('B','attack'),/turn/);
 assert.throws(()=>order('A','move',{x:a.x+4,y:a.y}),/closer/);
 order('A','move',{x:a.x-1,y:a.y});
 assert.equal(bt.round,1);assert.equal(s.rounds,1);
 assert.equal(bt.phase,'act');assert.equal(bt.pc,bt.enemy);
}
{
 const {s,open}=setup(1,1);
 open();assert.equal(s.battle.round,1);
}
{
 const {s,a,b,open}=setup(4,3,-1);
 s.battle.group='frogs';a.lightfoot=b.lightfoot=true;
 open();assert.equal(s.battle.ambush.delays.A,5);
 assert.equal(s.battle.ambush.foes,3);
 assert.equal(s.battle.seg,4);assert.equal(s.battle.phase,'step');
}
{
 const {s,a,b,open}=setup(1,6);
 a.scout=true;open();assert.equal(s.battle.round,1);
}
console.log('PASS asymmetric and mutual surprise, Dexterity, frog threshold, movement, warning and initiative');
{
 const {s,a,b,open,order}=setup(6,2);
 a.slots.shield={n:1,level:1,cls:'magic-user'};
 b.slots.bless={n:1,level:3,cls:'cleric'};
 open();order('A','cast',{spell:'shield'});order('B','cast',{spell:'bless'});
 const bt=s.battle;
 assert.equal(bt.queue.join(),'A');
 assert.equal(bt.effects[0].key,'shield');
 assert.equal(bt.partyCasts[0].due,1);
 order('A','end');assert.equal(bt.round,1);assert.equal(bt.seg,1);
 assert.equal(bt.phase,'act');order('A','end');
 assert.ok(bt.effects.some(e=>e.key==='bless'));
 assert.equal(b.spent.bless,1);
}
{
 const {s,a,b,open,order}=setup(6,2);
 a.slots['cure light wounds']={n:1,level:2,cls:'cleric'};
 b.hp=9;open();
 order('A','cast',{spell:'cure light wounds',target:'B'});
 order('B','end');order('B','end');
 assert.equal(s.battle.round,1);assert.equal(s.battle.partyCasts[0].due,3);
}
console.log('PASS instant, round and multi-segment spells across surprise');
for(const [speed,hp,foeHP] of [[2,1,0],[7,0,1],[5,0,0],[null,0,0]]){
 const {s,a,b,f,open,order}=setup(6,6);
 a.hp=1;a.speed=speed;a.dmg='1d4';a.weapon='test';
 f.hp=1;f.y=a.y-1;b.x=a.x+4;
 open();order('A','attack',{target:f.id});
 assert.equal(a.hp,hp);assert.equal(f.hp,foeHP);
 if(speed===7){
  assert.equal(s.battle.foeTurn.length,0);assert.equal(s.battle.queue[0],'B');
 }
}
console.log('PASS faster PC, faster enemy, equal speeds and unrated weapons');
