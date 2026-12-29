// Run with node gcc/tests/rd3.cjs
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
global.window=global;
global.addEventListener=()=>{};
global.document={addEventListener(){}};
for(const file of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon','adnd-campaign-dungeons']){
  vm.runInThisContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),{filename:file});
}
const R=DungeonRenewal, week=7*1440, time=t=>R.clock({worldTick:t*10});
function visit(n,resume=false){
  const r=R.arrive(null,time(100));
  R.depart(r,time(100));
  return R.arrive(r,time(100+n),resume);
}
assert.equal(visit(week-1).due,0);
assert.equal(visit(week).due,1);
assert.equal(visit(week*3+1).due,3);
assert.equal(visit(week*3,true).due,0);
assert.equal(visit(week*5000).due,52);
const behind=visit(-90);
R.depart(behind,time(50));
assert.equal(R.arrive(behind,time(week+50)).due,0);
assert.equal(R.arrive({serial:0,due:0,rooms:{},source:'greyhawk',minute:0,away:true},time(100000)).due,0);
const rooms=Array.from({length:40},(_,i)=>({p:{id:i,item:{},stock:{monster:{osricId:'kobold'}}},poly:i}));
rooms[0].p.stock.start=true;
rooms[1].p.stock.boss=true;
rooms[2].p.stock.monster.unique=true;
rooms[3].p.item.sealed=true;
rooms[4].p.stock.stairs=true;
function cleared(){
  const f=Object.fromEntries(rooms.map(({p})=>['L1-r'+p.id,[{dead:true}]]));
  f['L1-r5'].push({hp:1,x:6});
  f['L1-r7']=[{surrendered:true}];
  f['L1-r8']=[];
  f['L1-r9']=[{fled:true}];
  f['L2-r1']=[{hp:10}];
  return f;
}
const check=(f,r,seed)=>R.populate(1,rooms,f,r,seed,(x,y,poly)=>x===poly,null,true);
for(let i=0;i<100;i++){
  const r=visit(week), f=cleared(), original=JSON.stringify(f);
  assert(check(f,r,i)<=2);
  const copy=visit(week);
  check(JSON.parse(original),copy,i);assert.deepEqual(copy,r);
  assert.equal(check(f,r,i),0);
  assert(f['L2-r1']);
}
const off=visit(52*week),vacancies=cleared(),original=structuredClone(vacancies);
assert.equal(R.populate(1,rooms,vacancies,off,12,(x,y,poly)=>x===poly),0);
assert.deepEqual(vacancies,original);
assert.equal(off.serial,52);
off.manual=true;
assert.equal(R.populate(1,rooms,vacancies,off,12,(x,y,poly)=>x===poly),31);
assert.equal(off.serial,52);assert(!off.manual);
const all=visit(52*week), f=cleared();
assert.equal(check(f,all,12),31);
for(let i=0;i<=8;i++)assert(f['L1-r'+i]);
assert.equal(f['L1-r5'][1].hp,1);
const gen=new OSRICDungeon(), random=Math.random;
for(let level=1;level<=10;level++){
  gen._initLevel(level);gen._currentLevel=level;
  for(let i=0;i<50;i++){
    const m=gen.settlers('seed'+i);
    assert(m.osricId && m.number>0);
    assert.deepEqual(m,gen.settlers('seed'+i));assert.equal(Math.random,random);
  }
}
console.log('PASS RD3 clocks, occupancy, caps, deterministic replacement encounters on levels 1–10');
