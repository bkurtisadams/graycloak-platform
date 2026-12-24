// Node only. Run from gcc with node tests/awareness_d124.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
const c=vm.createContext({Math:Object.create(Math),clsList:h=>[h.role],trainedLevels:h=>[h.level]});
c.window=c;
vm.runInContext(read('vendor/osric3-rules/thief-skills.js').replace(/export /g,'')+';this.RULES={getThiefSkillProfile}',c);
vm.runInContext(read('adnd-monsters.js'),c);
vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={','root.SharedDungeon={act,create,engage,previewAttack,'),c);
const A=c.DelveAwareness,D=c.SharedDungeon;
const ranger=A.profile({role:'ranger',dex:15,level:1,armorWorn:'Chain Mail'});
assert.equal(A.odds(ranger,true,false).chance,45);
assert.equal(A.odds(ranger,true,true).chance,15);
const expert=A.profile({role:'thief',level:10,dex:16,race:'elf'});
const totals=c.RULES.getThiefSkillProfile({level:10,race:'elf',dexterity:16}).totals;
assert.equal(expert.hide,totals.hide);
assert.equal(expert.quiet,totals['move-quietly']);
const pc={id:'Nera',stealth:ranger,sneak:true,escort:'Al'};
const pack=()=>[{gid:'guards'},{gid:'guards'},{gid:'wolves'}];
const never=()=>{throw Error('unearned reroll')};
let list=pack();
const approach=(feet,die=never,h=pc,dark=false,noise=0)=>A.detect(list,list[0],h,15,feet,dark,noise,die);
assert.equal(approach(31),null);
assert.equal(approach(30,()=>45).fight,false);
assert(A.concealed(list[1],pc));
assert(!A.concealed(list[1],{...pc,id:'Bryn'}));
assert(!A.concealed(list[1],{...pc,lit:true}));
list=JSON.parse(JSON.stringify(list));
assert.equal(approach(12),null);
assert(approach(5).fight);
assert.equal(A.state(list[2]),'Unaware');
list=pack();
assert(approach(25,()=>46).stop);
assert.equal(A.state(list[1]),'Suspicious');
assert.equal(approach(24),null);
assert(approach(15).fight);
list=pack();
let rolls=[100,1];
assert.match(approach(28,()=>rolls.shift(),{id:'T',stealth:expert,sneak:true},true).text,/Hide 1/);
assert(A.concealed(list[0],{id:'T',sneak:true}));
list=pack();
assert(approach(15,never,{...pc,lit:true}).fight);
list=pack();
assert(approach(28,never,pc,false,30).fight);
console.log('PASS skill kernel, penalties, threshold, shadow cover, group memory, identity, noise, torch, point blank');
const map={cols:24,rows:12,stairs:[],levels:[{id:'den',walls:[],doors:[]}]};
const enc={groups:[{id:'frogs',name:'Frogs',intro:'Frogs!',level:'den',aggro:3,members:[{type:'frog-giant-1',x:10.5,y:2.5,hp:7}]}]};
function start(){
 const s=D.create(map,enc,{level:'den',x:1.5,y:2.5});
 const send=(kind,o={})=>D.act(s,map,enc,'A','a',{kind,...o},'A');
 send('join',{profile:{name:'Scout',hp:14,max:14,stealth:ranger,kit:{shot:{name:'Bow',ammo:'arrow',count:10,inc:70,rof:2}}}});
 send('sneak');
 return {s,send};
}
{
 const {s,send}=start();
 assert.throws(()=>send('move',{x:8.5,y:2.5}),/closer/);
 c.Math.random=()=>.99;
 send('move',{x:7.5,y:2.5});
 assert.equal(s.heroes[0].x,4.5);
 assert.equal(A.state(s.monsters[0]),'Suspicious');
 assert(!s.battle);
 c.Math.random=never;
 send('sneak');send('sneak');
 send('move',{x:5.5,y:2.5});
 c.Math.random=()=>0;
 send('move',{x:7.5,y:2.5});
 assert(s.battle.wary);
 assert.equal(s.battle.ambush.foes,0);
 assert.equal(s.battle.ambush.delays.A,1);
 assert.throws(()=>send('sneak'),/outside combat/);
}
{
 const {s,send}=start();
 c.Math.random=()=>0;
 send('move',{x:7.5,y:2.5});
 assert(!s.battle);
 send('aim',{target:'frogs-0'});
 assert.equal(s.battle.ambush.delays.A,0);
 assert.equal(s.battle.ambush.foes,1);
 assert.equal(s.heroes[0].kit.shot.count,10);
 assert.equal(A.state(s.monsters[0]),'Alerted');
 assert(!s.heroes[0].sneak);
}
{
 const {s,send}=start();
 map.levels[0].walls=[[6,0,6,12]];
 c.Math.random=never;
 send('move',{x:5.5,y:2.5});
 assert.equal(s.monsters[0].sense,undefined);
}
console.log('PASS custom room, half pace, wall, failed approach stop, alerted enemies, surprise and no free shot');

{
 map.levels[0].walls=[];
 const {s,send}=start();
 c.Math.random=()=>.99;
 send('move',{x:7.5,y:2.5});
 c.Math.random=()=>0;
 send('aim',{target:'frogs-0'});
 assert.equal(s.battle.ambush.delays.A,0);
 assert.equal(s.battle.ambush.foes,0);
 assert.equal(s.battle.phase,'declare');
 console.log('PASS mutual awareness with visible mark after failed check');
}
