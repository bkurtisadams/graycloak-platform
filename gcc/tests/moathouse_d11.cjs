// Offline D11 checks using the game geometry, monster catalogue and lock table.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
const ctx=vm.createContext({structuredClone});
ctx.window=ctx;
for(const n of ['monsters','moathouse','shared-dungeon','dungeon-editor'])
 vm.runInContext(read('adnd-'+n+'.js').replace('root.SharedDungeon={','root.SharedDungeon={create,act,edition,'),ctx);
const M=ctx.Moathouse,{create,act,edition,geometry}=ctx.SharedDungeon;
const base=JSON.parse(read('maps/moathouse_scene.json')),enc=JSON.parse(read('maps/moathouse_encounters.json'));
ctx.RAW={moathouse:base};
const start={level:'1st-floor',x:20.5,y:40.5},client={site:'moathouse',original:enc};
const editor=ctx.DungeonEditor,d=editor.original(base,enc,start);
assert.equal(editor.inspect(d,base,'moathouse',true).errors.length,0);
assert.equal(d.groups.length,8);
assert.equal(enc.groups.length,6);
assert.equal(edition(client,{}).map,base);
const old=structuredClone(d);delete old.chapter;old.groups=enc.groups;old.levels=base.levels;
assert.equal(edition(client,{edition:old}).enc.groups.length,6);
assert.equal(M.expand(d),d);
const site=edition(client,{edition:d}),map=site.map;
function setup(){
 const s=create(map,site.enc,start);
 s.watch={opened:[],attempts:[]};
 for(const id of ['A','B'])act(s,map,site.enc,id,id,{kind:'join',profile:{name:id,hp:12,max:12,ac:7}},'A');
 return s;
}
const use=(s,target,id='A')=>act(s,map,site.enc,id,id,{kind:'watch',target},'A');
const place=(s,p)=>{s.floor=p.level;Object.assign(s.heroes[0],{x:p.x,y:p.y})};
const at=(s,name)=>place(s,M.points.find(p=>p.id===name));
{
 const s=setup();s.floor='2nd-floor';s.monsters=[];s.heroes=[];
 for(const n of [1,2,3])s.doors[s.floor+'/'+n]=false;
 const reach=geometry.paths(map,s,{x:17.5,y:30.5},150);
 assert.ok(reach.every(M.walkable));
 for(const p of M.points.filter(p=>p.level===s.floor))
  assert.ok(reach.some(t=>p.x===t.x&&p.y===t.y));
 assert.equal(reach.length,233);
}
{
 let s=setup();assert.throws(()=>use(s,'ring'));
 at(s,'signal');assert.throws(()=>use(s,'recall'));
 at(s,'book');s.battle={};assert.throws(()=>use(s,'book'));s.battle=null;
 use(s,'book');at(s,'signal');use(s,'recall');
 assert.ok(s.monsters.filter(m=>m.group==='watch').every(m=>m.departed&&m.hp));
 assert.equal(s.heroes[0].xp,15);
 assert.throws(()=>use(s,'recall'));
 at(s,'ring');use(s,'ring');
 s=JSON.parse(JSON.stringify(s));
 place(s,{level:'dungeon',x:27.5,y:21.5});
 s.monsters=s.monsters.filter(m=>m.group!=='zombies');
 assert.throws(()=>use(s,'rescue'));
 use(s,'open8');assert.equal(s.doors['dungeon/8'],false);
 at(s,'rescue');use(s,'rescue');assert.throws(()=>use(s,'rescue'));
 for(const h of s.heroes){assert.equal(h.coins.gp,20);assert.equal(h.xp,65)}
}
{
 const s=setup();at(s,'spare');
 assert.throws(()=>use(s,'spare'));
 s.monsters=s.monsters.filter(m=>m.group!=='ogre');
 use(s,'spare');assert.ok(s.watch.spare);
}
{
 Object.assign(ctx,{RULES:require('../vendor/osric3-rules/thief-skills.js'),clsList:()=>['thief'],trainedLevels:()=>[8],awayOf:()=>false});
 assert.equal(M.skill({items:[]}),-1);
 assert.equal(M.skill({items:[{name:"Thieves' tools"}],race:'elf',dex:16}),57);
 const s=setup();s.monsters=[];place(s,{level:'dungeon',x:27.5,y:21.5});
 const [a,b]=s.heroes;Object.assign(b,{x:27.5,y:20.5,pick:100});
 a.pick=1;vm.runInContext('Math.random=()=>.95',ctx);
 use(s,'pick8');assert.throws(()=>use(s,'pick8'));
 use(s,'pick8','B');assert.equal(s.doors['dungeon/8'],false);
}
{
 ctx.SCENES={moathouse:{start}};
 const s=setup();delete s.watch;
 s.monsters=s.monsters.filter(m=>m.floor!=='2nd-floor');
 s.monsters[0].hp=0;s.heroes[0].xp=50;s.doors['1st-floor/2']=false;
 const before=structuredClone(s);
 const upgrade=id=>act(s,base,enc,id,id,{kind:'addWatch'},'A');
 assert.throws(()=>upgrade('B'));
 s.battle={};assert.throws(()=>upgrade('A'));s.battle=null;
 upgrade('A');assert.throws(()=>upgrade('A'));
 assert.deepEqual(structuredClone(s.monsters.slice(0,14)),before.monsters);
 assert.deepEqual(structuredClone(s.heroes),before.heroes);
 assert.deepEqual(structuredClone(s.doors),before.doors);
 assert.equal(s.monsters.length,18);
}
console.log('PASS D11 ramparts, legacy maps, signal, both keys, picking, rescue and replay');
