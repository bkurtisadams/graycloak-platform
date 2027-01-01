// Run from gcc with node tests/ef6.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const db=new Map();
function boot(){
  const c=vm.createContext({console,crypto:require('node:crypto').webcrypto,
    GHSave:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)},
    ADNDWhere:{clockKey:id=>'clock:'+id,scoped:(base,id)=>base+':town:'+id,company:()=>[]}});
  for(const file of ['gcc-time','gcc-effects','gcc-health'])
    vm.runInContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),c);
  return c;
}
let {GHHealth:H,GHEffects:E,GHTime:T}=boot();
let n=T.startAbs,pc={_id:'a',hpCurrent:-2,hpMax:9};
const save=()=>{H.prepare(pc,pc,n);H.publish(pc,pc,'a',n)};
const active=k=>E.list('a',{type:'health_'+k});
const history=id=>E.list('a',{history:true}).find(x=>x.id===id);
save();
const bleed=active('bleed')[0],out=active('out')[0];
assert.equal(E.list('a').length,3);
assert.equal(bleed.startedAt,n*10);
pc.hpCurrent--;n++;save();
assert.equal(active('bleed')[0].id,bleed.id);
assert.equal(active('bleed')[0].data.hp,-3);
pc=JSON.parse(JSON.stringify(pc));
({GHHealth:H,GHEffects:E}=boot());
H.prepare(pc,pc,n,'a');save();
assert.equal(active('out')[0].id,out.id);
assert.equal(pc.hpCurrent,-3);
pc.bound=true;save();
assert.equal(history(bleed.id).endReason,'wounds bound');
assert.equal(active('bound').length,1);
assert.equal(active('out')[0].id,out.id);
pc.hpCurrent=1;pc.recoverUntil=n+100;save();
assert.equal(active('bound').length,0);
assert.equal(history(out.id).endReason,'healed');
const recovery=active('recovery')[0];
pc.recoverUntil+=50;save();
assert.equal(active('recovery')[0].id,recovery.id);
n+=150;E.advance(['a'],n);save();
assert.equal(history(recovery.id).endedAt,n*10);
assert.equal(history(recovery.id).status,'expired');
const bite=H.infection(pc,pc,n,'rat-3','Rat bite');save();
pc.hpCurrent=9;save();
assert.equal(E.list('a').length,1);
assert.equal(active('disease')[0].expiresAt,null);
assert.equal(H.resolve(pc,'missing'),false);
assert(H.resolve(pc,bite.id));save();
assert.equal(history(bite.id).endReason,'GM resolved disease');
const venom=H.poison('a','a',n,'trap-3','Needle',false,'GM ruling');
assert.equal(history(venom).endedAt,n*10);
assert.equal(E.list('a').length,0);
const ally={id:'m',hp:0,hpMax:6};
H.prepare(ally,ally,n);H.publish(ally,ally,'a',n);
assert.equal(active('bleed')[0].targetId,'m');
ally.hp=-10;H.prepare(ally,ally,n);H.publish(ally,ally,'a',n);
assert.equal(E.list('a').length,0);
assert.equal(E.list('a',{history:true,targetId:'m'}).every(e=>e.endReason==='death'),true);
console.log('PASS EF6 wounds, stabilization, recovery, reload, diagnosis, poison history and companion death');
