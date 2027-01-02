// Exercise the persisted EF19 -> EF20 boundary and terminal replay.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const disk=new Map(),storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
const key='gh-effects:demo:p';
function boot(){
  const c=vm.createContext({crypto:require('node:crypto').webcrypto,GHSave:storage,
    ADNDWhere:{scoped:(base,id)=>base+':demo:'+id},GHTime:{latest:()=>100}});
  for(const f of ['gcc-effects','gcc-character-spells'])vm.runInContext(read(f+'.js'),c);
  return c;
}
let c=boot(),E=c.GHEffects;
const roll=(at,id='p')=>E.instance('p',{type:'spell_bless',duration:5,sourceId:'caster',
  targetId:id,data:{scope:'character-spells:'+id,key:'bless',source:'Cleric'}},at);
const ended=Array.from({length:61},(_,i)=>({...roll(i),status:'expired',endedAt:i+5,
  endReason:'expired',custom:{i}}));
const suppressed={...roll(996,'q'),status:'suppressed'};
const initial={version:1,owner:'p',through:1000,records:[suppressed,...ended]};
const original=JSON.stringify(initial);
disk.set(key,original);
assert(E.validate('p',original));
assert.equal(disk.get(key),original);
const events=[];
E.subscribe(e=>events.push(e));
assert.equal(E.list('p').length,1);
const raw=disk.get(key),book=JSON.parse(raw);
assert.equal(book.version,2);
assert.equal(book.archive.length,40);
assert.equal(book.records.length,22);
assert.equal(book.records[0].status,'suppressed');
assert(raw.length<original.length);
assert.equal(events.length,0);
const history=()=>E.list('p',{history:true,targetId:'p'});
assert.deepEqual(JSON.parse(JSON.stringify(history())),JSON.parse(JSON.stringify(ended)));
history()[0].data.source='mutated';
assert.equal(history()[0].data.source,'Cleric');
const stale=roll(0);
stale.id=ended[0].id;
E.reconcile('p','character-spells:p',[stale],100);
assert.equal(E.remove('p',stale.id).status,'expired');
assert.equal(E.list('p',{targetId:'p'}).length,0);
assert.equal(events.length,0);
assert.equal(disk.get(key),raw);
c=boot();E=c.GHEffects;
const staleSheet={fx:[{k:'bless',spellFx:stale}]};
c.GHCharacterSpells.sync(staleSheet,'p','p',100,'restore');
assert.equal(staleSheet.fx.length,0);
assert.equal(history().length,61);
for(const mutate of [b=>b.archive.pop(),b=>b.archive[0]=b.archive[1],
  b=>b.archive[0][10]='active',b=>b.records.push(ended[0]),b=>b.archive[0][11]=2000]){
  const bad=JSON.parse(raw);mutate(bad);
  assert.throws(()=>E.validate('p',JSON.stringify(bad)));
}
console.log('PASS compact migration, lossless reload, terminal IDs, duplicate and damage rejection');
const corrupt=JSON.parse(raw);corrupt.archive[1]=null;
disk.set(key,JSON.stringify(corrupt));
c.confirm=()=>true;c.localStorage=storage;
assert.equal(history().length,60);
assert([...disk.values()].includes(JSON.stringify(corrupt)));
assert.equal(E.list('p')[0].id,suppressed.id);
console.log('PASS original backup, partial archive repair and suppressed effect retained');
const hosts=['adnd-game.html','adnd-sheet-runtime.js'].map(read);
const adapter=s=>s.slice(s.indexOf('// EF20 actor effects adapter'),s.indexOf('// End EF20 adapter'));
assert(adapter(hosts[0]).includes('GHActorEffects'));
assert.equal(adapter(hosts[0]),adapter(hosts[1]));
for(const s of hosts)assert(!s.includes('function syncActorSpells('));
for(const s of [hosts[0],read('greyhawk-map.html')])assert(s.includes('gcc-actor-effects.js?v=ef20'));
console.log('PASS one actor effect implementation for both runtimes');
