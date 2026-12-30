// Offline reducer checks with the authored maps and real monster and treasure tables.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const ctx = vm.createContext({structuredClone});
ctx.window = ctx;
for (const name of ['adnd-monsters.js', 'adnd-treasure.js']) vm.runInContext(read(name), ctx);
// Inspect private functions in this test context only.
vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={',
  'root.SharedDungeon={create,act,award,reflect,'), ctx);
const {create, act, award, reflect} = ctx.SharedDungeon;
for (const [site, x, y, level] of [['moathouse',20.5,40.5,'1st-floor'],['abbey',14.5,36.5,'abbey']]) {
  const map = JSON.parse(read('maps/'+site+'_scene.json'));
  const enc = JSON.parse(read('maps/'+site+'_encounters.json'));
  const s = create(map, enc, {x,y,level});
  const order = (pc,command) => act(s,map,enc,pc,pc,command,'A');
  for (const name of ['A','B']) order(name,{kind:'join',profile:{name,hp:15,max:20}});
  assert.equal(s.heroes.length,2);
  assert.notEqual(s.heroes[0].x,s.heroes[1].x);
  console.log(site, s.monsters.length, 'monsters loaded');
  if(site!=='moathouse')continue;
  const gang = enc.groups.find(g=>g.name==='Bandits');
  s.battle = {group:gang.id, queue:['A','B']};
  assert.throws(()=>order('B',{kind:'end'}),/turn/);
  assert.throws(()=>order('B',{kind:'retreat'}),/leader/);
  assert.throws(()=>order('A',{kind:'leave'}),/combat/);
  for (const m of s.monsters.filter(m=>m.group===gang.id))m.hp=0;
  award(s,enc);
  const [a,b]=s.heroes;
  assert.ok(a.coins.gp+b.coins.gp>=6 && a.coins.gp+b.coins.gp<=24);
  assert.ok(Math.abs(a.coins.gp-b.coins.gp)<=1);
  let saved = {_id:'A',wealthGP:1,xpTotal:0};
  Object.assign(ctx,{
    CUR:structuredClone(saved), allChars:()=>[saved], saveChar:c=>[structuredClone(c)],
    GCC:{save:(_,list)=>saved=list[0]}, CHARS_KEY:'test', awardXPTo:(c,n)=>c.xpTotal+=n,
    ADNDQuests:{tick(){}},partyCardSoon(){},hud(){}
  });
  const session={id:'A',uid:'A',camp:'c',pid:'p',site};
  reflect(session,s,8);
  ctx.CUR=structuredClone(saved);
  for(const rev of [8,7,9])reflect(session,s,rev);
  assert.equal(saved.wealthGP,1+a.coins.gp);
  assert.equal(saved.xpTotal,a.xp);
  assert.equal(saved.tally.kills['Bandit']+saved.tally.kills['Bandit archer'],3);
  console.log('PASS turn ownership and bandit reward replay',a.coins,b.coins);
}

// Exercise shared melee independently of initiative and the campaign attack table.
{
  const sandbox=vm.createContext({
    monThac0:()=>15,campaignTarget:()=>({need:1}),attackHits:()=>true,
    ADNDProtection:{save:(roll,need)=>({ok:roll>=need,text:String(roll)})}
  });
  sandbox.window=sandbox;
  vm.runInContext(read('adnd-monsters.js'),sandbox);
  vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={',
    'root.SharedDungeon={monsterMelee,'),sandbox);
  const hero={id:'pc',hp:25,name:'Scout',savePPD:12,ac:7};
  const s={heroes:[hero],log:[]},f={type:'snake-giant-adder',name:'Adder'};
  const attack=M=>sandbox.SharedDungeon.monsterMelee(s,f,hero,M);
  const adder=sandbox.ADNDMonsters.get(f.type);
  vm.runInContext('Math.random=()=>0',sandbox);
  attack(adder);
  assert.match(s.log.at(-1),/resolve death/);
  vm.runInContext('Math.random=()=>0.99',sandbox);
  attack(adder);
  assert.match(s.log.at(-1),/saved/);
  const before=hero.hp;
  attack({gmAttack:'Manual only'});
  assert.equal(before,hero.hp);
  assert.match(s.log.at(-1),/Manual only/);
  console.log('PASS shared venom saves and GM-only attacks');
}
