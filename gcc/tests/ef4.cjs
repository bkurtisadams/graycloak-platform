// Run from gcc with node tests/ef4.cjs. Use the shipped game functions.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
const game=read('adnd-game.html');
function section(start,end){
  const a=game.indexOf(start),b=game.indexOf(end,a);
  assert(a>=0&&b>a,start);
  return game.slice(a,b);
}
const db=new Map(),storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
function boot(holder){
  const c=vm.createContext({console,GHSave:storage,crypto:require('node:crypto').webcrypto,
    ADNDWhere:{clockKey:id=>'clock:'+id,scoped:(base,id)=>base+':camp:'+id,company:()=>[]},
    CUR:holder,ME0:{},saveChar(){},saveRet(){},hud(){},draw(){},line(){},ESC:s=>s,
    firstName:()=>holder.characterName,aFirst:w=>w.name,visCache:null});
  for(const name of ['gcc-time','gcc-effects','gcc-lighting','gcc-character-spells','gcc-actor-effects'])
    vm.runInContext(read(name+'.js'),c);
  c.nowAbs=()=>c.GHTime.latest([c.CUR._id]);
  vm.runInContext([
    section('// EF20 actor effects adapter', '// End EF20 adapter'),
    'Object.assign(globalThis,actorEffects);',
    section('function breakInvis(', '// faerie fire (PG')
  ].join('\n'),c);
  return c;
}
const actor={_id:'p',characterName:'Alda'};
let c=boot(actor), E=c.GHEffects, T=c.GHTime, t=T.startAbs;
T.sync(['p','q']);
const types=['bless','pfe','shield','rfire','haste','str','invis','mirror'];
for(const k of types)c.addFx(c.ME0,k,10,'Alda',{casterId:'p',lvl:4,open:k==='invis',n:2});
const records=E.list('p');
assert.equal(records.length,8);
assert.equal(new Set(records.map(e=>e.id)).size,8);
assert(records.every(e=>e.sourceId==='p'&&e.targetId==='p'&&e.startedAt===10*t));
const id=k=>c.fxOn(c.ME0,k).spellFx.id;
const first=id('bless');
c.addFx(c.ME0,'bless',12,'the GM');
assert.notEqual(id('bless'),first);
assert.equal(E.list('p',{history:true}).find(e=>e.id===first).endReason,'recast');
assert.equal(c.fxOn(c.ME0,'bless').spellFx.sourceId,'gm');
const shield=id('shield');
c.fxToggle(c.ME0,'shield');
assert.equal(c.fxOn(c.ME0,'shield'),null);
assert.equal(E.list('p').find(e=>e.id===shield).status,'suppressed');
c.fxToggle(c.ME0,'shield');
c.fxSetMins(c.ME0,'shield',24);
assert.equal(id('shield'),shield);
assert.equal(E.list('p').find(e=>e.id===shield).expiresAt,10*(t+24));
const mirror=id('mirror');
vm.runInContext('Math.random=()=>0',c);
const hit=()=>c.mirrorHit({name:'Foe'},c.ME0,true,16);
assert(hit());
assert.equal(E.list('p').find(e=>e.id===mirror).data.images,1);
const snapshot=JSON.stringify(c.CUR);
c=boot(JSON.parse(snapshot));E=c.GHEffects;T=c.GHTime;
c.syncActorSpells(c.ME0,'restore');
assert.equal(id('mirror'),mirror);
assert.equal(c.fxOn(c.ME0,'mirror').n,1);
vm.runInContext('Math.random=()=>0',c);
assert(hit());
assert.equal(c.fxOn(c.ME0,'mirror'),null);
assert.equal(E.list('p',{history:true}).find(e=>e.id===mirror).endReason,'last image destroyed');
const bonus=id('str');
E.suppress('p',bonus);
assert.equal(c.fxOn(c.ME0,'str'),null);
E.resume('p',bonus);
assert.equal(c.fxOn(c.ME0,'str').n,2);
E.remove('p',bonus,'dispelled');
assert.equal(c.fxOn(c.ME0,'str'),null);
const ally={id:'q',kind:'henchman',personalPC:true,ch:{_id:'q'}};
const hire={id:'h',kind:'henchman',ch:{}};
for(const w of [ally,hire])c.addFx(w,'pfe',15,'Alda',{casterId:'p',lvl:5});
assert.equal(E.list('q')[0].targetId,'q');
assert.equal(E.list('p',{targetId:'h'}).length,1);
c.fxDrop(hire,'pfe','dispelled');
assert(c.fxOn(c.ME0,'pfe'));
assert.equal(E.list('p',{targetId:'h'}).length,0);
T.sync(['p','q'],t+10);
assert.equal(c.fxOn(c.ME0,'haste'),null);
assert(c.fxOn(c.ME0,'shield'));
const invis=id('invis');
T.sync(['p','q'],t+600000);
assert.equal(E.list('p').length,1);
assert.equal(id('invis'),invis);
c.breakInvis(c.ME0);
assert.equal(E.list('p').length,0);
assert.equal(E.list('p',{history:true}).find(e=>e.id===invis).endReason,'invisibility broken');
console.log('PASS eight spells, recast, suppression, retiming, image depletion, expiry, companion ownership and invisibility');
const legacy={_id:'old',fx:[{k:'str',src:'Unknown mage',n:4,until:t+45,off:true},
  {k:'bless',until:t-10},{k:'invis',open:true,until:t+525600},
  {k:'petrified',open:true,monster:true,until:Number.MAX_SAFE_INTEGER}]};
c=boot(legacy);E=c.GHEffects;
c.syncActorSpells(c.ME0,'restore');
const before=JSON.stringify(E.list('old'));
assert.equal(E.list('old').length,3);
assert.equal(E.list('old')[2].category,'monster');
assert.equal(E.list('old')[2].expiresAt,null);
assert.equal(E.list('old')[0].sourceId,'unknown');
assert.equal(E.list('old')[0].data.bonus,4);
assert.equal(E.list('old')[0].status,'suppressed');
assert.equal(E.list('old')[1].expiresAt,null);
assert(c.fxOn(c.ME0,'petrified'));
assert.equal(c.fxOn(c.ME0,'bless'),null);
c.syncActorSpells(c.ME0,'restore');
assert.equal(JSON.stringify(E.list('old')),before);
console.log('PASS legacy duration, unknown caster, no expired revival, monster separation and idempotent reload');
