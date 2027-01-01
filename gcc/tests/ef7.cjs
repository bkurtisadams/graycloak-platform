// Run from gcc using node tests/ef7.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const db=new Map();
function boot(){
  const c=vm.createContext({console,crypto:require('node:crypto').webcrypto,
    GHSave:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)},
    ADNDWhere:{pc:'p',clockKey:id=>'clock:'+id,scoped:(base,id)=>base+':town:'+id,company:()=>['q']}});
  c.window=c;
  for(const file of ['gcc-time','gcc-effects','gcc-rest-effects','gcc-march'])vm.runInContext(read(file+'.js'),c);
  return c;
}
let c=boot();
const start=c.GHTime.startAbs,owner='p',group=['p','q'];
const field='gh-field-book:town:p',book=()=>JSON.parse(db.get(field));
const active=type=>c.GHEffects.list(owner,{type:'rest_'+type});
const history=(id,type)=>c.GHEffects.list(id,{history:true,type:'rest_'+type});
db.set(field,JSON.stringify({march:{exhausted:true,last:{roll:35,peak:1.5,exhausted:true,resolvedAt:start-1020}}}));
c.GHTime.sync(group,start);
const tired=active('exhaustion')[0];
assert.equal(tired.startedAt,(start-1020)*10);
assert.equal(tired.duration,null);
assert.equal(c.GHEffects.list('q').length,0);
c.GHTime.sync(group,start+2880);
assert.equal(active('exhaustion')[0].id,tired.id);
const t=start+2880;
c.GHMarch.rest(t,t+720,group);
assert.equal(active('exhaustion')[0].data.restMinutes,720);
c=boot();
c.GHTime.sync(group,t+720);
assert.equal(active('exhaustion')[0].id,tired.id);
c.GHMarch.record({sub:{departure:t+720,acceptedDay:Math.floor((t+720)/1440),
  pace:1,spans:[[{start:t+720,end:t+730,rate:1}]]},log:[]},t+730);
assert.equal(active('exhaustion')[0].data.restMinutes,0);
assert.equal(active('review')[0].data.minutes,10);
c.GHMarch.rest(t+730,t+2169,group);
assert.equal(active('exhaustion').length,1);
c.GHMarch.rest(t+2169,t+2170,group);
assert.equal(history('p','exhaustion')[0].endedAt,(t+2170)*10);
assert.equal(active('review').length,1);
assert.equal(book().march.pending.minutes,10);
assert.equal(history('q','recovery').length,0);
const q={id:'q',personalPC:true},h={id:'h'},abs=t+2300;
Object.assign(c,{ME0:{},CUR:{_id:owner},DungeonRest:{here:()=>true},party:()=>[q,h],
  aHp:()=>5,fxActorId:w=>w.id||owner});
vm.runInContext(read('adnd-game.html').match(/function logSceneRest[\s\S]*?\n\}/)[0],c);
for(let i=0;i<2;i++)c.logSceneRest(abs,300,[{actor:q},{actor:h}],true,'sleep');
assert.equal(history('p','sleep')[0].duration,3000);
assert.equal(history('p','watch')[0].targetId,'h');
assert.equal(history('q','watch').length,2);
assert.equal(history('q','watch')[1].duration,600);
assert.equal(history('q','sleep')[0].duration,1200);
assert(history('q','sleep')[0].data.interrupted);
console.log('PASS legacy adoption, clock jumps, partial rest, interrupted recovery, GM referral, individual watches and replay');
