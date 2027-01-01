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
  'root.SharedDungeon={create,act,declarations,castTime,interrupts,tick,expire,'),ctx);
const {create,act,declarations,castTime,interrupts,tick,expire}=ctx.SharedDungeon;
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
function setup(key,pc,enemy,foe='magic missile'){
 const state=structuredClone(base),[hero,ally]=state.heroes;
 const caster=state.monsters.find(m=>m.id===f.id);
 caster.hp=caster.max=30;
 caster.casting={level:1,book:[foe]};
 hero.slots[key]={n:1,level:4,cls:'cleric'};
 hero.hp=12;
 state.battle={group:'bandits',round:0};
 declarations(state,map);
 const battle=state.battle;
 assert.equal(battle.pc,0);
 const order=(kind,x={})=>act(state,map,enc,battle.queue[0],battle.queue[0],{kind,...x},'A');
 assert.throws(()=>order('move'),/Declare/);
 vm.runInContext('Math.random=(()=>{let seq=['+(pc-.5)/6+','+(enemy-.5)/6+'];return ()=>seq.shift()??0})()',ctx);
 order('cast',{spell:key,target:key==='magic missile'?caster.id:hero.id});
 assert.equal(hero.spent[key],1);
 assert.equal(battle.pc,pc);assert.equal(battle.enemy,enemy);
 function finish(){
  for(let i=0;i<12&&battle.round===1;i++){
   assert.throws(()=>order('cast',{spell:key}),/Advance|Declare/);
   order(battle.phase==='step'?'step':'guard');
  }
  assert.equal(battle.round,2);
  assert.equal(hero.spent[key],1);
 }
 return {state,battle,hero,caster,finish,order};
}
for(const [key,n] of Object.entries({'hold person':5,'protection from evil':4,'bless':10,'cure light wounds':5,'cure serious wounds':7,'cure critical wounds':8,'magic missile':1,'sleep':1,'shield':1}))assert.equal(castTime(key,'cleric'),n);
assert.equal(castTime('hold person','magic-user'),3);
assert.equal(castTime('cure light wounds','druid'),4);
assert.equal(castTime('cure serious wounds','druid'),6);
let r=setup('cure light wounds',2,5);
assert.equal(r.battle.partyCasts[0].due,6);
r.finish();assert.ok(r.state.log.some(x=>x.includes('lost Cure Light Wounds')));
r=setup('cure light wounds',2,6);r.finish();
assert.ok(r.state.log.some(x=>x.includes('cure light wounds · A +')));
r=setup('magic missile',4,4);r.finish();
assert.ok(r.hero.hp<12&&r.caster.hp<30);
r=setup('magic missile',4,3);r.finish();
assert.equal(r.caster.hp,30);
r=setup('magic missile',4,1,'hold person');r.finish();
assert.ok(r.state.log.some(x=>x.includes('lost Hold Person')));
r=setup('magic missile',5,1,'hold person');r.finish();
assert.ok(r.state.log.some(x=>x.includes('save d20')));
console.log('PASS earlier hits interrupt either side, simultaneous hits resolve, costs stay spent');
for(const [key,due] of [['bless',16],['cure critical wounds',13]]){
 r=setup(key,6,5,'shield');
 r.finish();
 assert.equal(r.battle.partyCasts[0].due,due);
 assert.ok(!r.battle.queue.includes('A')||r.battle.phase==='step');
 const saved=JSON.parse(JSON.stringify(r.state));
 let b=saved.battle;
 for(let i=0;i<12&&b.round===2&&!b.partyCasts[0].done;i++){
  const id=b.queue[0];
  ctx.GHPartyEffects.normalize(saved,'segmented');
  act(saved,map,enc,id,id,{kind:b.phase==='step'?'step':'guard'},'A');
 }
 assert.ok(saved.log.some(x=>x.includes(key==='bless'?'casts bless':'cure critical wounds · A +')));
 assert.equal(saved.heroes[0].spent[key],1);
}
console.log('PASS round crossing, long casting, restored state and no repeated charge');
