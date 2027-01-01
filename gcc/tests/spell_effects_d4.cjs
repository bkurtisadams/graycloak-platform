// Offline reducer checks with the authored maps and real monster and treasure tables.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const ctx = vm.createContext({structuredClone,crypto:require('node:crypto').webcrypto});
ctx.window = ctx;
for (const name of ['gcc-effects.js','gcc-party-effects.js','adnd-monsters.js', 'adnd-treasure.js']) vm.runInContext(read(name), ctx);
// Inspect private functions in this test context only.
vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={',
  'root.SharedDungeon={create,act,choices,strike,expire,enemies,'),ctx);
const {create,act,choices,strike,expire,enemies}=ctx.SharedDungeon;
const map=JSON.parse(read('maps/moathouse_scene.json'));
const enc=JSON.parse(read('maps/moathouse_encounters.json'));
const s=create(map,enc,{x:20.5,y:40.5,level:'1st-floor'});
const cast=(spell,target,count)=>act(s,map,enc,'A','A',{kind:'cast',spell,target,count},'A');
for(const id of ['A','B'])act(s,map,enc,id,id,{kind:'join',profile:{name:id,hp:20,max:20,ac:9,
  spells:['hold person','shield','bless','protection from evil'].map(key=>({key,cls:'cleric',level:3,count:2}))}},'A');
const [a,b]=s.heroes, gang=s.monsters.filter(f=>f.group==='bandits');
gang.forEach((f,i)=>Object.assign(f,{x:a.x+3+i,y:a.y}));
const f=gang[0], key='hold person/cleric';
const battle=s.battle={group:'bandits',round:1,queue:['A','B']};
let ac,bonus;
Object.assign(ctx,{holdMods:()=>[-2,0,2],holdable:({M})=>M.person,monSave:()=>15,
 evil:({M})=>M.align.endsWith('E'),campaignTarget:(_,v)=>{ac=v;return {need:12}},
 attackHits:(_,roll,total)=>{bonus=total-roll;return false}});
const reset=()=>battle.queue=['A','B'];
vm.runInContext('Math.random=()=>0',ctx);
assert.throws(()=>cast(key,f.id,4),/number/);
assert.throws(()=>cast(key,'missing',1),/enemy/);
battle.moved=true;
assert.throws(()=>cast(key,f.id,1),/moved/);
battle.moved=false;
assert.equal(a.slots[key].n,2);
cast(key,f.id,3);
assert.equal(battle.effects.length,3);
ctx.GHPartyEffects.normalize(s,'test');
assert.equal(new Set(battle.effects.map(e=>e.effect.id)).size,3);
assert.ok(battle.effects.every(e=>e.effect.sourceId==='A'&&e.effect.targetId===e.id));
const before=JSON.stringify(s);
enemies(s,map);
assert.equal(JSON.stringify(s),before);
for(const k of ['shield','bless','protection from evil/cleric','bless']){
 reset();cast(k,a.id);
}
assert.equal(battle.effects.filter(e=>e.key==='bless').length,2);
strike(s,f,a,19,0,'1d4',0,'bow',true);
assert.equal(ac,3);assert.equal(bonus,-2);
strike(s,f,a,19,0,'1d4',0,'club');
assert.equal(ac,4);
strike(s,b,f,19,0,'1d4',0,'club');
assert.equal(bonus,1);
battle.round=7;expire(s);
assert.equal(battle.effects.length,5);
battle.round=8;expire(s);
assert.equal(battle.effects.length,2);
vm.runInContext('Math.random=()=>.99',ctx);
reset();cast(key,f.id,1);
assert.equal(a.slots[key].n,0);
assert.match(s.log.at(-1),/saved/);
battle.round=16;expire(s);
assert.equal(battle.effects.length,0);
console.log('PASS invalid casts, held turns, saves, non-stacking bonuses, AC and expiry');
// With another threat nearby, melee against a helpless target gives two full blows.
// Without a threat, the same action finishes the target regardless of its HP.
Object.assign(ctx,{maxDice:()=>4});
battle.effects=[{key:'sleep',id:f.id,until:20}];
Object.assign(f,{x:a.x+1,y:a.y,hp:15});
Object.assign(gang[1],{x:a.x+1,y:a.y});
a.bonus=0;
reset();act(s,map,enc,'A','A',{kind:'attack',target:f.id},'A');
assert.equal(f.hp,7);
gang[1].x=a.x+4;
reset();act(s,map,enc,'A','A',{kind:'attack',target:f.id},'A');
assert.equal(f.hp,0);
console.log('PASS threatened and unopposed melee against sleepers');
