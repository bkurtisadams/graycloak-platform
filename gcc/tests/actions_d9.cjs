// Offline reducer checks with the authored maps and real monster and treasure tables.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const ctx = vm.createContext({structuredClone,crypto:require('node:crypto').webcrypto});
ctx.window = ctx;
for (const name of ['gcc-effects.js','gcc-health.js','gcc-party-effects.js','gcc-lighting.js','gcc-area-effects.js','gcc-shared-lighting.js','adnd-monsters.js', 'adnd-treasure.js']) vm.runInContext(read(name), ctx);
// Inspect private functions in this test context only.
vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={',
  'root.SharedDungeon={create,act,declarations,readKit,supplies,applyDoses,drinkReceipt,utilityAction,options9,thrownEnd,spentShot,seekSegment,available,barriers,'),ctx);
const {create,act,declarations,readKit,supplies,applyDoses,drinkReceipt,utilityAction,options9,thrownEnd,spentShot,seekSegment,available,barriers}=ctx.SharedDungeon;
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
Object.assign(ctx,{campaignTarget:()=>({need:1}),attackHits:()=>false,monThac0:()=>20});
const equipment=require('../adnd-equipment.js');
ctx.eqWeapon=id=>equipment.WEAPONS[id];
vm.runInContext("Math.random=()=>0",ctx);
ctx.maxHpOf=()=>6;
ctx.nowAbs=()=>0;
ctx.ADNDItemRules={inactive:()=>false};
vm.runInContext(docs.slice(docs.indexOf('window.ADNDUses='),docs.indexOf('return {kind,reason,use,controls};')+'return {kind,reason,use,controls};'.length)+'})();',ctx);
const arm=(name,two=false,ammo=null)=>[0,name,5,3,2,2,'1d6','1d6',1,1,false,3,two,two,name==='Frost Brand',ammo];
function setup(){
 const s=structuredClone(base),[a,b]=s.heroes;
 a.kit=readKit({fighter:5},x=>x);
 supplies(a,{arms:[arm('Frost Brand'),arm('Bow',true,[2,0,60,2,'arrow',5,false]),arm('Dagger',false,[2,2,10,1,'',1,false])],lighting:{at:0,rows:[['t','t',1,60,false,false]]},bare:7,bags:[['p','extra',3]]},null,x=>x);
 const go=(kind,o={})=>act(s,map,enc,'A','A',{kind,...o},'A');
 const use=(choice,value)=>go('utility',{choice,value});
 return {a,b,s,go,use};
}
{
 const {s,a,b,use}=setup();
 s.monsters=[];
 use('light','toggle');
 assert.equal(a.ac,7);
 assert.throws(()=>use('equip','1'),/unavailable/);
 const floor=map.levels.find(l=>l.id===s.floor);
 floor.lights.push({x:a.x,y:a.y,r:5,kind:'torch'},{x:a.x,y:a.y,kind:'magic'});
 use('frost','frost');
 assert.equal(s.out.length,1);floor.lights.splice(-2);
 assert.ok(!a.lit&&a.ac===5);
 use('equip','1');
 const shot=a.kit.shot;shot.count--;spentShot(a,shot);
 use('equip','2');
 a.kit.shot.count--;spentShot(a,a.kit.shot);
 use('equip','1');
 assert.equal(a.kit.shot.count,4);
 assert.throws(()=>use('equip','2'),/unavailable/);
 thrownEnd(a,true);
 use('equip','2');
 assert.equal(a.kit.shot.count,1);
}
{
 const {s,a,b,use,go}=setup();
 b.arms=[];b.bleed=0;b.hp=0;s.battle={round:0,group:'bandits'};
 declarations(s,map);
 assert.throws(()=>use('bind','B'),/Declare/);
 go('plan',{choice:'bind'});
 assert.throws(()=>use('light','toggle'),/Declare/);
 use('bind','B');
 assert.ok(b.bound&&!b.hp&&!b.bleed);
 assert.equal(b.wounds.find(e=>e.type==='health_bound').sourceId,a.id);
 assert(!b.wounds.some(e=>e.type==='health_bleed'));
}
{
 const {s,a,b,use,go}=setup();
 b.active=false;a.hp=10;
 s.battle={round:0,group:'bandits'};
 declarations(s,map);
 go('plan',{choice:'drink'});
 use('drink','0third');
 assert.equal(a.hp,10);assert.equal(s.battle.seg,3);
 const restored=JSON.parse(JSON.stringify(s));
 act(restored,map,enc,'A','A',{kind:'step'},'A');
 assert.equal(restored.heroes[0].hp,11);
 assert.equal(restored.battle.doses.length,0);
 const c={items:[{name:'Potion of Extra Healing',_id:'p'}]};
 drinkReceipt(c,a,{});drinkReceipt(c,a,{drank:1});
 assert.equal(c.items[0].thirdsLeft,2);
 assert.throws(()=>utilityAction(s,map,a,'drink','0full'),/unavailable/);
}
{
 const {s,a,b,use,go}=setup();
 b.active=false;
 s.battle={round:0,group:'bandits'};declarations(s,map);
 go('plan',{choice:'wait',when:'engaged',alt:'equip'});
 while(s.battle.phase==='step')go('step');
 assert.equal(s.battle.plans[0].key,'equip');
 use('equip','1');
 assert.equal(a.weapon,'Bow');
}
{
 const {s,a,b,go}=setup();
 b.hp=0;b.arms=[];b.bleed=9;s.battle={round:1,group:'bandits'};
 declarations(s,map);
 assert.equal(b.bleed,10);
 ctx.GHHealth.sharedRoster(s,s.rounds);
 assert.equal(b.wounds.length,1);
 assert.equal(b.wounds[0].type,'health_out');
 assert.equal(b.wounds[0].data.rounds,10);
 assert.throws(()=>go('plan',{choice:'bind'}),/unavailable/);
}
{
 const {s,a,b,go,use}=setup();
 b.active=false;a.hp=8;
 s.battle={round:0,group:'bandits'};
 declarations(s,map);
 go('plan',{choice:'wait',when:'engaged',alt:'drink'});
 go('step');
 assert.equal(s.battle.seg,10);
 use('drink','0full');
 assert.equal(s.battle.round,2);
 assert.equal(s.battle.doses[0].due,12);
 go('plan',{choice:'none'});
 go('step');
 assert.equal(s.battle.seg,2);
 go('step');
 assert.equal(a.hp,14);
 assert.equal(a.bags[0].n,0);
}
{
 const {s,a,b,go,use}=setup();
 b.active=false;
 const d={id:900,x1:a.x+0.5,x2:a.x+0.5,y1:a.y-.5,y2:a.y+.5,closed:true};
 const floor=map.levels.find(l=>l.id===s.floor);
 floor.doors.push(d);
 s.battle={round:0,group:'bandits'};declarations(s,map);
 go('plan',{choice:'door'});
 use('door','900');
 assert.equal(s.doors[s.floor+'/900'],false);
 floor.doors.pop();
}
{
 const {s,a,b}=setup();
 s.battle={round:0,group:'bandits'};
 utilityAction(s,map,a,'equip','1');
 assert.ok(available(s,barriers(map,s),a,'shoot'));
 Object.assign(b,{x:a.x,y:a.y-1});
 assert.equal(available(s,barriers(map,s),a,'shoot'),false);
}
console.log('PASS D9 hands, lights, Frost Brand, doors, inventory, binding, timed doses, replay and contingencies');
