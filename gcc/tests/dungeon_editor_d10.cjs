// No credentials required. Run from gcc with node tests/dungeon_editor_d10.cjs.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
const ctx=vm.createContext({structuredClone});ctx.window=ctx;
vm.runInContext(read('adnd-monsters.js'),ctx);
vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={','root.SharedDungeon={edition,create,'),ctx);
vm.runInContext(read('adnd-dungeon-editor.js'),ctx);
const {original,decode,inspect,cutOpening}=ctx.DungeonEditor;
const {edition,create,geometry}=ctx.SharedDungeon;
function load(id,start){
 const map=JSON.parse(read('maps/'+id+'_scene.json')),enc=JSON.parse(read('maps/'+id+'_encounters.json'));
 const draft=original(map,enc,start);
 return {map,enc,draft};
}
const {map,enc,draft}=load('moathouse',{level:'1st-floor',x:20.5,y:40.5});
assert.equal(inspect(draft,map,'moathouse',true).errors.length,0);
const secondary=load('abbey',{level:'abbey',x:14.5,y:36.5});
assert.match(inspect(secondary.draft,secondary.map,'abbey').errors.join(),/Giant spider.*wall/);
secondary.draft.groups[1].members[0].x=15.5;
assert.equal(inspect(secondary.draft,secondary.map,'abbey',true).errors.length,0);
assert.equal(secondary.enc.groups[1].members[0].x,14.5);
for(const change of [
 d=>d.groups[0].members.push(d.groups[0].members[0]),
 d=>d.start.y=-1,
 d=>d.groups[0].members[0].type='unknown',
 d=>d.groups[0].members[0].hp=-4,
 d=>d.groups[0].aggro=0,
 d=>d.stairs[0].levels=['dungeon','dungeon'],
 d=>d.levels[0].doors.push(d.levels[0].doors[0]),
 d=>d.groups[0].level='missing'
]){
 const bad=structuredClone(draft);change(bad);
 assert.throws(()=>decode(JSON.stringify(bad),map,'moathouse'));
}
const l={id:'x',walls:[[3,0,3,6,'wall']],doors:[{id:2,x1:3,y1:4,x2:3,y2:2,closed:true}]};
cutOpening(l,l.doors[0]);assert.equal(l.walls.length,2);
const test={floor:'x',doors:{}},a={x:2.5,y:3.5},b={x:3.5,y:3.5};
const reaches=()=>geometry.clear(geometry.barriers({levels:[l]},test),a,b);
assert.ok(!reaches());test.doors['x/2']=false;assert.ok(reaches());
ctx.RAW={moathouse:map};
const client={site:'moathouse',original:enc};
draft.groups[0].members[0].hp=9;
draft.levels[0].image='replacement';
const published=decode(JSON.stringify(draft),map,'moathouse');
const pinned=edition(client,{edition:published});
assert.equal(pinned.map.levels[0].image,map.levels[0].image);
const s=create(pinned.map,pinned.enc,published.start);
assert.equal(s.monsters[0].hp,9);
draft.groups[0].members[0].hp=13;
assert.equal(pinned.enc.groups[0].members[0].hp,9);
assert.equal(edition(client,{}).enc,enc);
assert.equal(edition(client,{}).map,map);
console.log('PASS D10 original data, placement, links, doors, edition isolation and legacy sites');
