// node gcc/tests/ef16.cjs
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const db=new Map(),ctx=vm.createContext({crypto:require('node:crypto').webcrypto,
  GHSave:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)},
  ADNDWhere:{scoped:(k,id)=>k+':town:'+id,clockKey:id=>'clock:'+id,company:()=>[]}});
for(const file of ['gcc-time','gcc-effects','gcc-monster-effects','gcc-party-effects'])
  vm.runInContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),ctx);
const {GHTime:T,GHEffects:E,GHMonsterEffects:M,GHPartyEffects:P}=ctx;
const c={owner:'p',minute:T.startAbs,round:2,seg:7};
const f={name:'Snake'},actor=x=>x.id;
const flags={cmd:'approach',cmdBy:{id:'caster'},constricting:true,constrictOn:{id:'ally'},
  prone:true,lastCharge:1,reloadTo:4};
Object.assign(f,flags);
assert(M.migrate(f,c,actor));
assert(!M.migrate(f,c,actor));
const book=()=>E.list('p',{targetId:f.effectTargetId});
assert.equal(book().length,5);
assert.equal(book().find(x=>x.type==='foe_command').sourceId,'caster');
assert.equal(book().find(x=>x.type==='foe_constrict').data.victimId,'ally');
const old=structuredClone(f);
c.seg=1;
M.drop(f,'command',c,'obeyed');
M.restore(old,c);
assert.equal(old.fx.some(x=>x.k==='command'),false);
assert.equal(book().length,4);
M.drop(f,'prone',c,'stood up');
T.sync(['p'],c.minute+2);
assert(!book().some(e=>e.type==='foe_reload'));
assert(book().some(e=>e.type==='foe_chargeRest'));
T.sync(['p'],c.minute+9);
assert.equal(book().length,1);
f.dead=true;M.restore(f,{...c,minute:c.minute+9,round:11});
assert.equal(book().length,0);
assert.equal(E.list('p',{history:true}).find(e=>e.type==='foe_constrict').endReason,'death');
console.log('PASS legacy combat, reset initiative, stale checkpoint, reload, charge and death');

const state={heroes:[{id:'p',chargeUntil:14,company:[{id:'a',reloadUntil:6}]}],
  monsters:[{id:'m',chargeUntil:8}],rounds:4,modifierBase:300};
const copy=structuredClone(state);
for(const s of [state,copy])P.normalize(s,'test@5');
assert.equal(JSON.stringify(copy),JSON.stringify(state));
const hero=state.heroes[0],ally=hero.company[0];
const fx=hero.roundEffects[0];
assert.equal(fx.startedAt,3040);
assert.equal(fx.data.untilRound,14);
assert(!('chargeUntil' in hero));
state.modifierBase+=5;
P.normalize(state,'test@6');
assert.equal(hero.roundEffects[0].id,fx.id);
assert.equal(ally.roundEffects[0].data.untilRound,6);
state.rounds=6;
P.normalize(state,'test@7');
assert(!ally.roundEffects);
P.delay(state,ally,'reload',2);
const bad=structuredClone(state);
bad.heroes[0].roundEffects[0].targetId='m';
assert.throws(()=>P.normalize(bad,'test@8'),/Invalid/);
state.rounds=14;
P.normalize(state,'test@9');
assert(!hero.roundEffects&&!ally.roundEffects&&!state.monsters[0].roundEffects);
console.log('PASS shared charge and reload, deterministic adoption, walk, expiry and target validation');
