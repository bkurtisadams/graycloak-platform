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
  'root.SharedDungeon={create,act,declarations,readKit,schedule,ammoReceipt,perform,rush,contingency,available,barriers,thrownEnd,'),ctx);
const {create,act,declarations,readKit,schedule,ammoReceipt,perform,rush,contingency,available,barriers,thrownEnd}=ctx.SharedDungeon;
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
vm.runInContext("Math.random=()=>0",ctx);
ctx.maxHpOf=()=>6;
function start(choice,k={},dist=3,extra={}){
 const s=structuredClone(base),[a,b]=s.heroes,f=s.monsters.find(x=>x.id===gang[0].id);
 b.active=false;
 if(choice==='turn')f.type='zombie';
 Object.assign(a,{move:12,weapon:'Spear',dmg:'1d1',large:'1d1',kit:readKit({fighter:5,set:true,length:6,parry:2,...k},x=>x)});
 Object.assign(f,{y:a.y-dist,hp:30,max:30});
 s.battle={group:'bandits',round:0};
 declarations(s,map);
 const go=(kind,o={})=>act(s,map,enc,'A','A',{kind,...o},'A');
 go('plan',{choice,target:f.id,...extra});
 return {s,a,f,bt:s.battle,go};
}
{
 const {s,a,f,go}=start('charge');
 go('execute');
 assert.ok(f.hp<30&&a.roundEffects[0].data.untilRound===11);
 a.y+=4;
 assert.equal(available(s,barriers(map,s),a,'charge'),false);
}
{
 const {a,f,go}=start('close');
 go('execute');
 assert.equal(f.hp,30);
}
{
 const {s,a,f,bt}=start('set');
 rush(s,map,f,a,{x:a.x,y:a.y-1},ctx.ADNDMonsters.get(f.type));
 assert.equal(f.hp,28);
 assert.ok(bt.plans[0].used);
}
{
 const {s,a,f,bt,go}=start('melee',{rate:2.5},1);
 assert.equal(bt.plans[0].segs.join(),'1,5,10');
 assert.throws(()=>go('move',{x:a.x+2,y:a.y}),/Flee/);
 go('attack',{target:f.id});
 assert.equal(s.battle.seg,5);
}
{
 const {a,f,go}=start('heroic',{},1);
 go('execute');
 assert.equal(f.hp,29);
}
{
 const {s,a,go}=start('flee',{},1);
 go('move',{x:a.x+2,y:a.y});
 assert.ok(a.hp<20);
}
const shot={name:'Long Bow',ammo:'arrow',count:4,inc:70,rof:2,dmg:'1d1'};
{
 const {s,a,f,go}=start('shoot',{shot,rangeOnly:true});
 go('execute');
 assert.equal(a.ammoSpent.arrow,2);
 assert.equal(f.hp,28);
 ctx.ammoFor=c=>({item:c});ctx.useAmmo=c=>c.qty--;
 const c={qty:4};
 ammoReceipt(c,a,{});
 ammoReceipt(c,a,structuredClone(a));
 assert.equal(c.qty,2);
}
{
 const {a,go}=start('shoot',{shot:{...shot,name:'Spear',ammo:'',count:1,rof:1}});
 go('execute');
 assert.equal(a.thrown,1);
 thrownEnd(a,true);
 assert.equal(a.kit.shot.count,1);
}
{
 const {bt}=start('wait',{},1,{when:'engaged',alt:'guard'});
 assert.equal(bt.plans[0].segs[0],10);
}
{
 const {s,go}=start('parry',{},1);
 go('step');
 assert.ok(s.log.some(line=>line.includes('(-2)')));
}
{
 const {s,bt,go}=start('wait',{},1,{when:'engaged',alt:'guard'});
 go('step');
 assert.equal(bt.plans[0].key,'guard');
 assert.ok(s.heroes[0].guard);
}
{
 const {s,a,go}=start('talk',{cha:25});
 ctx.ADNDChargen={reactionBand:()=> 'Friendly'};
 vm.runInContext('Math.random=()=>0.99',ctx);
 go('execute');
 assert.equal(s.battle,null);
 assert.equal(Object.values(a.kills).reduce((n,v)=>n+v,0),gang.length-1);
 assert.equal(s.monsters.find(m=>m.id===gang[0].id).departed,true);
}
{
 // Place a zombie in the encounter to exercise the actual rules table.
 ctx.RULES=require('../vendor/osric3-rules/turn-undead.js');
 const {s,f,go}=start('turn',{turn:5});
 go('execute');
 assert.ok(f.departed&&f.hp===30&&!s.battle);
 const high=start('turn',{turn:14});
 high.go('execute');
 assert.equal(high.f.hp,0);
 assert.equal(high.a.kills.Zombie,1);
}
console.log('PASS D8 Moathouse maneuver checks');
