// Run with node gcc/tests/rd7.cjs
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
global.window=global;
global.addEventListener=()=>{};
global.document={addEventListener(){}};
for(const file of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon','adnd-dungeon-factions','adnd-campaign-dungeons']){
  vm.runInThisContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),{filename:file});
}
const F=DungeonFactions;
const floor=()=>({serial:0,rooms:{},factions:{chiefs:{},recruits:{},claims:{},events:[],wars:[]}});
const a='Copper Claw',b='Red Spear',c='Broken Tusk';
const r=floor(),p=F.standing(r,'one');
assert(p.accept(a));assert.equal(p.rep(a),1);
assert(!p.accept(a));assert(!p.accept(b));
assert.equal(F.standing(r,'two').rep(a),0);
assert(!F.standing(r,'two').safe(a));
assert(!F.standing(floor(),'one').safe(a));
r.serial=2;
assert(!p.safe(a));
assert(p.accept(b));assert(p.mediate(a,b));assert(!p.mediate(a,b));
assert.equal(F.treaty(r,b,a).kind,'alliance');
p.victory([c,c],()=>true);
assert.equal(p.rep(c),-2);assert.equal(p.rep(a),3);assert.equal(p.rep(b),3);
assert(p.accept(b));assert(p.safe(a));assert(p.safe(b));
const clone=structuredClone(r),saved=F.standing(clone,'one');
saved.betray(a);assert(!saved.safe(a));assert(!saved.safe(b));assert.equal(saved.rep(a),-6);
assert(!saved.accept(a));assert(p.safe(a));
for(let i=3;i<=10;i++){r.serial=i;F.negotiate(r,[a,b],()=>0);}
assert(!F.treaty(r,a,b));assert(p.safe(b));assert(!p.safe(a));
assert.equal(p.rep(c),0);
p.release();assert(!p.accept(b));r.serial+=2;assert(p.accept(b));assert.equal(p.rep(b),3);
const pacifist=floor(),q=F.standing(pacifist,'peaceful');
for(let i=1;i<=4;i++){
 if(i%2)assert(q.accept(a));
 pacifist.serial=i;F.negotiate(pacifist,[a],()=>1);
}
assert.equal(q.rep(a),3);
assert.equal(q.history().length,3);
assert(!q.safe(a));assert(q.accept(a));assert.equal(q.offer(a),'Swear alliance');
assert(q.accept(a));assert.equal(q.terms(a),'Sworn ally');
const peace=floor();
peace.factions.wars=[{week:0,attacker:a,defender:b},{week:0,attacker:a,defender:b}];
F.negotiate(peace,[a,b],()=>0);
assert.equal(F.treaty(peace,a,b).kind,'truce');
const coalition=floor();
coalition.factions.wars=[{week:0,attacker:c,defender:a},{week:0,attacker:c,defender:b}];
F.negotiate(coalition,[a,b,c],()=>0);
assert.equal(F.treaty(coalition,a,b).kind,'alliance');
global.SC='dungeon';global.LV='L1';
const session={uid:'two',renewal:{L1:coalition}};
Object.defineProperty(global,'CampaignDungeons',{value:{active:session},configurable:true});
const g={faction:F.faction('kobold')},h={faction:F.faction('goblin')};
assert(F.allied(g,h));assert(!F.peaceful(g));
session.renewal.L1=peace;
assert(!F.allied(g,h));
for(const sample of [peace,coalition]){
 for(let i=0;i<100;i++){
  const x=structuredClone(sample);
  const rooms=['kobold','goblin'].map((kind,j)=>({p:{id:j+1,neighbors:[2-j],item:{},stock:{monster:{osricId:kind,number:4}}},poly:j}));
  const foes=Object.fromEntries(rooms.map(({p})=>['L1-r'+p.id,Array.from({length:4},()=>({hp:5}))]));
  const sim=F.prepare(1,rooms,foes,x,i,(_,m)=>m,()=>20,()=>true);
  x.due=1;
  DungeonRenewal.populate(1,rooms,foes,x,i,()=>true,sim);
  assert.equal(x.factions.wars.length,2);
  assert(!Object.values(foes).flat().some(f=>f.fled));
 }
}
console.log('PASS RD7 shared treaties, isolated standing, trust, betrayal, expiry, recovery, alliance assistance and 200 peaceful borders');
