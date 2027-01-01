// Run from gcc with node tests/ef12.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const db=new Map();
let unavailable=false;
const store={getItem:k=>db.get(k)??null,setItem(k,v){
  if(unavailable&&k.startsWith('gh-effects:'))throw Error('quota');
  db.set(k,v);
}};
function boot(campaign='town'){
  const ctx=vm.createContext({console,crypto:require('node:crypto').webcrypto,GHSave:store,
    SceneEconomy:{current:null},ADNDWhere:{
      scoped:(base,id)=>[base,campaign,id].join(':'),
      clockKey:id=>'clock:'+campaign+':'+id,company:id=>id==='b'?['a','c','d']:[]
    }});
  for(const file of ['gcc-time','gcc-effects'])
    vm.runInContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),ctx);
  ctx.GHEffects.define('test',{category:'test',name:'Probe',data:{n:1}});
  return ctx;
}
const ctx=boot(),{GHTime:T,GHEffects:E}=ctx,start=T.startAbs;
const spec={type:'test',sourceId:'item-a',duration:27};
const events=[];
E.subscribe(e=>events.push(e));
T.sync(['a','b','c','d','r']);
const one=E.create('b',spec),two=E.create('b',spec);
assert.notEqual(one.id,two.id);
assert.equal(one.startedAt,start*10);
assert.equal(one.expiresAt,one.startedAt+27);
one.data.n=42;
assert.equal(E.list('b')[0].data.n,1);
assert.equal(boot('other').GHEffects.list('b').length,0);
E.update('b',one.id,{targetId:'lamp',data:{n:3}});
E.suppress('b',two.id);
assert.equal(E.list('b',{targetId:'lamp'}).length,1);
E.resume('b',two.id);
E.remove('b',two.id,'extinguished');
E.remove('b',two.id);
assert.equal(events.filter(x=>x.kind==='remove').length,1);
const indefinite=E.create('c',{...spec,duration:null});
E.create('a',{...spec,duration:12});
E.create('d',{...spec,duration:18});
E.create('r',spec);
db.set('clock:town:b',JSON.stringify(T.parts(start+120)));
T.saved('b');T.saved('b');
assert.deepEqual(events.filter(x=>x.kind==='expired').map(x=>x.at-10*start),[12,18,27]);
assert.equal(E.list('r').length,1);
assert.equal(E.list('c')[0].id,indefinite.id);
const old=boot().GHEffects.list('b',{history:true});
assert.equal(old.length,2);
assert.equal(old[0].endedAt,one.expiresAt);
assert.equal(old[1].endReason,'extinguished');
assert.equal(E.list('b').length,0);
assert.throws(()=>E.create('b',{...spec,duration:-1}));
assert.throws(()=>E.create('b',{...spec,duration:1.5}));
assert.throws(()=>E.create('b',{...spec,type:'missing'}));
ctx.SceneEconomy.current={};
assert.throws(()=>E.create('b',spec),/commits/);
ctx.SceneEconomy.current=null;
const t=start+120;
E.advance(['c'],t,4);
const short=E.create('c',{...spec,duration:2});
assert.equal(short.startedAt,t*10+4);
assert.equal(E.advance(['c'],t,5).length,0);
assert.equal(E.advance(['c'],t,6)[0].effect.id,short.id);
assert.equal(E.advance(['c'],t,2).length,0);
assert.equal(E.time(short.expiresAt).segment,6);
const fail=E.create('b',spec);
unavailable=true;
assert.throws(()=>T.sync(['b'],t+1440),/quota/);
assert(!events.some(e=>e.kind==='expired'&&e.effect.id===fail.id));
unavailable=false;
const fresh=boot(),retry=[];
fresh.GHEffects.subscribe(e=>retry.push(e));
fresh.GHTime.saved('b');fresh.GHTime.saved('b');
assert.equal(retry.length,1);
assert.equal(retry[0].at,fail.expiresAt);
const k='gh-effects:town:b',saved=db.get(k);
assert.throws(()=>E.validate('a',saved));
db.set(k,'{"version":99}');
assert.throws(()=>E.list('b'));
assert.equal(db.get(k),'{"version":99}');
console.log('PASS EF1/2 identity, lifecycle, scopes, segment precision, party order, retry, reload and invalid saves');

// Drive the actual backup serializer and restore path with an in-memory remote.
async function checkpoint(){
  db.delete(k);
  db.set('loc:b',JSON.stringify({kind:'world',hex:'1'}));
  const world=boot(),fx=world.GHEffects;
  const record=fx.create('b',spec);
  let remote,outbox,reloads=0,warning;
  const cloud={collection(){return this},doc(){return this},get(){return {data:()=>remote}},
    runTransaction:fn=>fn({get:()=>cloud.get(),set:(_,data)=>{remote=data}})};
  Object.assign(world.ADNDWhere,{pc:'b',camp:()=>'town',key:(_,id)=>'loc:'+id});
  Object.assign(store,{conflict:()=>false,flush:async()=>{},warning:()=>'',removeItem:key=>db.delete(key)});
  Object.assign(world,{window:world,Blob,setTimeout,clearTimeout,addEventListener(){},
    GCCAuth:{getUser:()=>({uid:'u'})},ADNDParty:{ready:async()=>true},firebase:{firestore:()=>cloud},
    document:{getElementById:()=>null,body:{classList:{contains:()=>false}}},
    journeyBusy:()=>false,confirm:()=>true,showToast:m=>warning=m,location:{reload(){reloads++}}});
  vm.runInContext(fs.readFileSync(__dirname+'/../gcc-travel-storage.js','utf8'),world);
  world.GHTravelStorage.update=async(_,fn)=>outbox=fn(outbox);
  const B=world.GHTravelBackup;
  B.save(true);
  for(let i=0;i<100&&!B.status().startsWith('Cloud saved');i++)await new Promise(r=>setTimeout(r,5));
  assert.match(B.status(),/^Cloud saved/);
  const rows=JSON.parse(remote.payload);
  assert.equal(JSON.parse(rows.at(-1)).records[0].id,record.id);
  fx.remove('b',record.id);
  await B.restore();
  assert.equal(reloads,1);
  assert.equal(fx.list('b')[0].id,record.id);
  remote.payload=JSON.stringify(rows.slice(0,-1));
  await B.restore();
  assert.equal(reloads,2);
  assert.equal(fx.list('b')[0].id,record.id);
  rows[rows.length-1]='{"version":44}';
  remote.payload=JSON.stringify(rows);
  await B.restore();
  assert.match(warning,/Invalid effects/);
  assert.equal(reloads,2);
  assert.equal(fx.list('b')[0].id,record.id);
  console.log('PASS solo travel checkpoint round trip, legacy compatibility and corrupt payload rejection');
}
checkpoint().catch(err=>{console.error(err);process.exitCode=1});
