// Run from gcc with node tests/pt992.cjs.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const db=new Map(),localStorage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
const ctx=vm.createContext({URLSearchParams,location:{search:'?campaign=camp&pc=a'},localStorage,GHSave:localStorage,console,
  GCC:{KEYS:{add1eChars:'pcs'},load:k=>JSON.parse(db.get(k)),save:(k,x)=>db.set(k,JSON.stringify(x))},
  GCCChat:{append(){}},activePcId:()=>'a',rcEsc:s=>s,showToast(){}});
ctx.window=ctx;
for(const file of ['adnd-where','adnd-inventories','gcc-time','gcc-travel-lights'])
  vm.runInContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),ctx);
const {GHTime:T,GCC,GHTravelLights:L}=ctx,at=T.startAbs,ids=['a','b','c'];
const torch=n=>({name:'Torch',st:{lit:true,burn:n}});
const lamp=n=>({name:'Lantern',st:{lit:true,fuel:n}});
const stock=()=>GCC.load('pcs');
GCC.save('pcs',[
  {_id:'a',items:[torch(3),{name:'Torch',qty:4}]},
  {_id:'b',items:[lamp(60),{name:'Oil (lamp)',qty:2},{name:'Oil',in:'stash'},{name:'Bag',_id:'stash',away:{sc:'town'}}]},
  {_id:'c',items:[lamp(2),{name:'Flask of oil',qty:1,in:'pack'},{name:'Backpack',_id:'pack'}],
    actorInventories:{version:1,actors:[{id:'pony',items:[{name:'Oil',qty:1}]}]}},
  {_id:'reserve',items:[torch(1)]}
]);
T.sync(ids,at);L.advance(ids,at,at+2);L.advance(ids,at,at+2);
assert.equal(stock()[0].items[0].st.burn,1);
assert.equal(stock()[2].items[0].st.fuel,240);
assert.equal(stock()[2].items.length,2);
T.sync(ids,at+3);
assert.deepEqual(stock()[0].items,[{name:'Torch',qty:4}]);
assert.equal(stock()[1].items[0].st.fuel,57);
T.sync(ids,at+60);
assert.equal(stock()[1].items[0].st.fuel,240);
assert.equal(stock()[1].items[1].qty,1);
T.sync(ids,at+540);
assert.equal(stock()[1].items[0].st.lit,false);
assert.equal(stock()[1].items[1].in,'stash');
assert.equal(stock()[2].items[0].st.fuel,0);
assert.equal(stock()[2].actorInventories.actors[0].items.length,1);
assert.equal(stock()[3].items[0].st.burn,1);
console.log('PASS partial travel, exact boundaries, automatic refills, stashed oil, mount cargo and reserve');
GCC.save('pcs',[{_id:'a',items:[lamp(180)]}]);
T.sync(['a'],at+600);
const after=db.get('pcs');
T.sync(['a'],at+600);T.sync(['a'],at+580);
assert.equal(db.get('pcs'),after);
T.sync(['a'],at+620);
assert.equal(stock()[0].items[0].st.fuel,100);
const save=GCC.save;GCC.save=()=>{};
assert.throws(()=>T.sync(['a'],at+650),/could not be saved/);
assert.equal(T.latest(['a']),at+620);
GCC.save=save;T.sync(['a'],at+650);
assert.equal(stock()[0].items[0].st.fuel,70);
console.log('PASS stale checkpoints, failed inventory write and retry');
