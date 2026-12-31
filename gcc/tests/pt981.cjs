// Run from gcc with node tests/pt981.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const store=new Map();
const storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
function campaign(name){
  const ctx=vm.createContext({URLSearchParams,location:{search:'?campaign='+name+'&pc=a'},
    localStorage:storage,GHSave:storage});
  for(const f of ['adnd-where.js','gcc-time.js'])vm.runInContext(fs.readFileSync(__dirname+'/../'+f,'utf8'),ctx);
  return ctx.GHTime;
}
const t=campaign('first'),start=(570*364+7)*1440+17*60;
assert.equal(t.startAbs,start);
assert.equal(t.latest(['a']),start);
assert.equal(t.read('a'),null);
assert.equal(t.sync(['a','b']),start);
assert.equal(t.absolute(t.read('b')),start);
assert.equal(t.read('reserve'),null);
assert.equal(t.sync(['a'],start+32),start+32);
assert.equal(t.sync(['b'],start+130),start+130);
assert.equal(t.sync(['a','b','c'],start-60),start+130);
for(const id of 'abc')assert.equal(t.absolute(t.read(id)),start+130);
assert.equal(t.sync(['c','b','a']),start+130);
const u=campaign('second');
assert.equal(u.sync(['a']),start);
assert.equal(t.absolute(t.read('a')),start+130);
const legacy={year:569,doy:346,min:85,walkFraction:0.25};
storage.setItem('gcc-clock-old',JSON.stringify(legacy));
assert.equal(u.sync(['old','new']),t.absolute(legacy));
assert.equal(u.read('old').walkFraction,.25);
assert.equal(t.read('old'),null);
assert.equal(u.sync(['old','new'],t.absolute(legacy)-1),t.absolute(legacy));
const end=(571*364)*1440;
assert.equal(u.sync(['a'],end-1),end-1);
assert.equal(u.sync(['a'],end),end);
assert.deepEqual({...u.read('a')},{year:571,doy:0,min:0});
for(let d=0;d<364;d++)for(const min of [0,359,1020,1439]){
  const at=(570*364+d)*1440+min;
  assert.equal(t.absolute(t.parts(at)),at);
}
storage.setItem('gcc-clock:second:bad','{"year":570,"doy":500,"min":0}');
assert.throws(()=>u.sync(['missing','bad']));
assert.equal(u.read('missing'),null);
console.log('PASS Fireseek, 1,456 date conversions, rollover, campaign isolation, mixed party clocks, legacy and invalid saves');
