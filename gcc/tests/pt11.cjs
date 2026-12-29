// node gcc/tests/pt11.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
global.window=global;
global.document={createElement:()=>({}),head:{appendChild(){}}};
for(const f of ['adnd-bestiary','adnd-monsters','adnd-road','osric-wilderness','adnd-barghest'])
  vm.runInThisContext(fs.readFileSync(__dirname+'/../'+f+'.js','utf8'),{filename:f});
const id=OSRICWilderness.statId('Barghest'),m=ADNDRoad.statBlock(id);
assert.equal(id,'barghest');
assert.equal(ADNDBestiary.find('Barghests'),id);
assert.equal(ADNDBestiary.find('Goblin'),'goblin');
assert.equal(ADNDBestiary.find('giant rat'),'rat-giant-sumatran');
assert.equal(m.reference,'AD&D Monster Manual II');
assert.deepEqual([m.hd.hitDice,m.hd.bonus,m.ac,m.size,m.move,m.align,m.lairChance,m.loot,m.noEnc],[6,6,2,'M',150,'LE',0,null,'1d2']);
assert.deepEqual(m.attacks.map(a=>a.dmg),['2d4+6','2d4+6']);
ADNDMonsters.register('test',m);
assert.equal(ADNDMonsters.xpFor('test',40),1675);
for(const [r,hp,damage] of [[0,12,8],[.999,54,14]]){
  assert.equal(ADNDMonsters.rollHp('test',()=>r),hp);
  assert.equal(ADNDMonsters.rollDice(m.attacks[0].dmg,()=>r),damage);
}
Object.assign(global,{grp:()=>null,ESC:String,sys(){},active:()=>true,seeAll:()=>false,CB:null});
const f={M:m,hp:32,x:3,y:4},g={M:m,hp:28};
Barghest.restore(f,{canine:true,x:3,y:4,concealed:true});
Barghest.restore(g);
assert.equal(g.M.move,150);assert.equal(f.M.move,300);assert.equal(m.move,150);
assert(Barghest.hidden(f));f.x++;assert(!Barghest.hidden(f));
assert(Barghest.blocked(f,{magic:0}));
assert(!Barghest.blocked(f,{magic:1}));
assert(!Barghest.blocked(f,{projectilePlus:1}));
for(const [level,p] of [[1,80],[11,30],[16,5],[17,0]]){
  global.d=()=>p+1;assert(!Barghest.resists(f,level));
  if(p){global.d=()=>p;assert(Barghest.resists(f,level))}
}
global.foeSave=()=>true;assert(Barghest.fire(f)&&!f.fled);
global.foeSave=()=>false;assert(Barghest.fire(g)&&!g.fled);
assert(Barghest.fire(f)&&f.fled&&f.whelp.banished&&f.hp===32);
console.log('PASS PT1.1 lookup, paired whelps, XP, damage, weapons, MR, concealment and banishment');
