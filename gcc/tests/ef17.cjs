// Run from gcc using node tests/ef17.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const db=new Map(),read=f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8');
const c=vm.createContext({structuredClone,crypto:require('node:crypto').webcrypto,
  ADNDWhere:{scoped:(k,id)=>k+':town:'+id,clockKey:id=>'clock:'+id,company:()=>[]},
  GHSave:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}});
c.window=c;
for(const file of ['gcc-time','gcc-effects','gcc-health'])vm.runInContext(read(file),c);
const {GHHealth:H,GHEffects:E,GHTime:T}=c,t=T.startAbs;
const pc={_id:'p',hpMax:12,hpCurrent:0},m={id:'m',kind:'soldier',hp:-8,hpMax:5};
const save=(h,n)=>{H.prepare(h,h,n);H.publish(h,h,'p',n)};
const find=(targetId,k)=>E.list('p',{targetId,type:'health_'+k})[0];
save(pc,t);save(m,t);
const out=find('p','out'),bleed=find('p','bleed');
const stale=structuredClone(pc);
assert.equal(H.bleed(pc,pc,t,t+1),1);
save(pc,t+1);
H.prepare(stale,stale,t+1,'p');
assert.equal(stale.hpCurrent,-1);
assert.equal(H.bleed(stale,stale,t,t+1),0);
assert.equal(H.bleed(pc,pc,t,t+1),0);
assert.equal(pc.hpCurrent,-1);
const ret={};
const died=H.elapsed(ret,[pc,m],x=>x,t+3,2);
assert.equal(died.length,1);assert.equal(died[0],m);
assert.equal(pc.hpCurrent,-3);assert.equal(m.hp,-10);assert(m.dead);
save(m,t+3);save(pc,t+3);
assert(!find('m','out'));
assert(H.bind(pc,pc,t+3,'helper','Bound by Mira'));
assert(!H.bind(pc,pc,t+3,'other'));save(pc,t+3);
assert.equal(find('p','bound').sourceId,'helper');
assert.equal(find('p','out').id,out.id);
assert.equal(E.list('p',{history:true}).find(e=>e.id===bleed.id).endReason,'wounds bound');
delete pc.healthFx;delete pc.bound;
H.prepare(pc,pc,t+3,'p');
assert(pc.bound);assert.equal(H.bleed(pc,pc,t+3,t+60),0);
pc.hpCurrent=2;pc.ko=true;save(pc,t+4);
assert(find('p','out'));assert(!find('p','bleed'));
H.settle(pc,pc,t+4);save(pc,t+4);
const recovery=find('p','recovery');
assert.equal(recovery.expiresAt,(t+4+7*1440)*10);
delete pc.healthFx;delete pc.recoverUntil;
H.prepare(pc,pc,t+5,'p');
assert.equal(pc.recoverUntil,recovery.expiresAt/10);
assert(!H.state(pc,pc,pc.recoverUntil).recovering);
T.sync(['p'],pc.recoverUntil);save(pc,pc.recoverUntil);
assert(!find('p','recovery'));
H.fall(pc);pc.hpCurrent=0;save(pc,pc.recoverUntil||T.latest(['p']));
assert.notEqual(find('p','bleed').id,bleed.id);
console.log('PASS once per minute, independent casualties, binding, source, KO, recovery and fresh wounds');

// Real shared reducer receipt path. A binding action changes no HP.
vm.runInContext(read('adnd-shared-dungeon').replace('root.SharedDungeon={','root.SharedDungeon={reflect,'),c);
const hero={id:'q',uid:'u',hp:0,max:10,arms:[],active:true,bleed:2,defeats:0,
  coins:{},kills:{},items:[],spent:{},xp:0};
const s={heroes:[hero],modifierBase:t,rounds:2},ctx={id:'q',uid:'u',camp:'town',pid:'x',site:'abbey'};
let saved={_id:'q',hpCurrent:10,hpMax:10},writes=0;
Object.assign(c,{CUR:structuredClone(saved),allChars:()=>[saved],CHARS_KEY:'chars',
  ADNDQuests:{tick(){}},partyCardSoon(){},hud(){},nowAbs:()=>s.modifierBase+s.rounds,
  saveChar:ch=>[structuredClone(ch)],GCC:{save:(k,list)=>{saved=list[0];writes++}}});
function reflect(rev){
 T.sync(['q'],c.nowAbs());
 H.sharedRoster(s,c.nowAbs());
 c.SharedDungeon.reflect(ctx,s,rev);
}
const q=k=>E.list('q',{type:'health_'+k})[0];
reflect(1);
const unconscious=q('out').id;
assert.equal(q('bleed').data.rounds,2);
assert.equal(H.bleed(c.CUR,c.CUR,t+2,t+7),0);
hero.bound=true;hero.boundBy='ally';reflect(2);
assert(!q('bleed'));assert.equal(q('bound').sourceId,'ally');
assert.equal(q('out').id,unconscious);
reflect(2);reflect(3);
assert.equal(writes,2);
assert.equal(c.CUR.hpCurrent,0);
hero.bound=false;hero.bleed=10;s.rounds=10;reflect(4);
assert(!q('bound')&&!q('bleed')&&q('out'));
hero.hp=1;hero.defeats=1;hero.active=false;hero.recoveryEnd=t+10+10080;reflect(5);
assert(!q('out'));assert.equal(q('recovery').expiresAt,hero.recoveryEnd*10);
assert.equal(c.CUR.hpCurrent,1);
const legacy={heroes:[{id:'b',hp:0,max:9,arms:[],bleed:6}]},copy=structuredClone(legacy);
for(const x of [legacy,copy])H.sharedRoster(x,t,'site@9');
assert.equal(JSON.stringify(legacy),JSON.stringify(copy));
assert(!JSON.stringify(legacy).includes('health_disease'));
console.log('PASS shared binding receipt, unchanged HP, ten-round cutoff, evacuation and replay');
