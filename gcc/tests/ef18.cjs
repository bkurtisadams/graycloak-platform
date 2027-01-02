const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const db=new Map(),prompts=[];
const store={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
const c=vm.createContext({crypto:require('node:crypto').webcrypto,GHTime:{latest:()=>51},GHSave:store,localStorage:{...store},
  ADNDWhere:{scoped:(base,id)=>base+':town:'+id},confirm:m=>!!prompts.push(m)});
for(const name of ['effects','character-spells','lighting','health'])
  vm.runInContext(fs.readFileSync(__dirname+'/../gcc-'+name+'.js','utf8'),c);
const {GHEffects:E,GHCharacterSpells:S}=c;
const key=id=>'gh-effects:town:'+id;
const put=(id,b)=>db.set(key(id),typeof b==='string'?b:JSON.stringify(b));
const backups=()=>[...db].filter(([k])=>k.startsWith('gh-recovery:town:'));
const f=E.instance('a',{type:'spell_bless',sourceId:'b',duration:120,
  data:{scope:'character-spells:a',key:'bless'}},500);
const book={owner:'a',version:1,through:510,records:[f]};
for(const bad of [null,{...f,data:null},{...f,triggers:[{}]},{...f,modifiers:[null]},
  {...f,targetId:'b'},{...f,data:{...f.data,key:'shield'}},{...f,duration:0}]){
  assert.throws(()=>E.validate('a',JSON.stringify({...book,records:[bad]})));
}
assert.equal(prompts.length,0);
for(const b of [{...book,version:2},{...book,owner:'b'}]){
  put('a',b);assert.throws(()=>E.list('a'),/owner or unsupported/);
  assert.equal(store.getItem(key('a')),JSON.stringify(b));
}
assert.equal(prompts.length,0);
const old={...f,id:'ended',status:'removed',endedAt:505,endReason:'dispelled'};
const damage={...book,records:[f,old,null,f,{...f,id:'other'},{...f,id:'other',sourceId:'conflict'}]};
put('a',damage);
assert.equal(E.lastMinute('a'),51);
assert.equal(E.list('a',{history:true}).length,2);
assert.equal(E.list('a')[0].id,f.id);
assert.equal(backups()[0][1],JSON.stringify(damage));
assert.equal(prompts.length,1);
const holder={_id:'a',fx:[null,{k:'bless',spellFx:{...f,targetId:'b'}},{k:'light',until:'bad'}],
 healthFx:{},hpCurrent:2,items:[{name:'Torch',_id:'t',st:{lightFx:{},burn:4,travelThrough:-1}}]};
assert(E.migrate('a',holder));
S.sync(holder,'a','a',51,'restore');
assert.equal(holder.fx.length,1);
assert.equal(holder.fx[0].spellFx.id,f.id);
assert.equal(holder.items[0].st.burn,4);
assert.equal(holder.hpCurrent,2);
assert(!E.migrate('a',holder));
assert.equal(backups().length,2);
assert.equal(JSON.parse(backups()[1][1]).fx.length,3);
const legacy={_id:'b',fx:[{k:'bless',until:60}]};
assert(!E.migrate('b',legacy));
S.sync(legacy,'b','b',51,'restore');
assert.equal(legacy.fx[0].spellFx.expiresAt,600);
put('z','{');
assert.equal(E.list('z').length,0);
assert.equal(backups().at(-1)[1],'{');
console.log('PASS strict imports, scope, identity, duplicates, history, partial repair, malformed JSON and legacy migration');
c.confirm=()=>false;
put('x','bad');
assert.throws(()=>E.list('x'),/paused/);
assert.equal(db.get(key('x')),'bad');
const invalid={_id:'x2',fx:[null]};
assert.throws(()=>E.migrate('x2',invalid),/paused/);
assert.deepEqual(invalid.fx,[null]);
c.confirm=()=>true;
c.localStorage.setItem=()=>{throw Error('quota')};
put('q','bad');
assert.throws(()=>E.list('q'),/back up/);
assert.equal(db.get(key('q')),'bad');
c.localStorage.setItem=store.setItem;
put('r','bad');
const newer={...book,owner:'r',records:[]};
c.confirm=()=>{put('r',newer);return true};
assert.throws(()=>E.list('r'),/changed/);
assert.equal(db.get(key('r')),JSON.stringify(newer));
console.log('PASS cancellation, quota failure and concurrent revision protection');
