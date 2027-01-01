// Run from gcc with node tests/pt993.cjs. Test the actual inline recovery renderer.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const load=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
const books=new Map(),ids=['a','b','c','d'];
const ctx=vm.createContext({
  ADNDWhere:{pc:'a',company:()=>ids.slice(1),scoped:(_,id)=>id},
  GHSave:{getItem:id=>books.get(id),setItem:(id,value)=>books.set(id,value)},
  CUR:{_id:'a',characterName:'A',hpMax:9},curHp:()=>9,nowAbs:()=>1000,
  personalMembers:ids.slice(1).map(id=>({id,name:id,hp:6})),aHp:m=>m.hp,aMax:()=>9,
  ESC:String,fallenHere:()=>[]
});
ctx.window=ctx;
vm.runInContext(load('gcc-march.js'),ctx);
const game=load('adnd-game.html');
vm.runInContext(game.match(/function recoveryRows\(\)\{[\s\S]*?\n\}/)[0],ctx);
const M=ctx.GHMarch;
books.set('a',JSON.stringify({march:{last:{roll:70,peak:1.1,exhausted:false}}}));
books.set('b',JSON.stringify({march:{exhausted:true}}));
books.set('reserve',JSON.stringify({march:{exhausted:true}}));
const labels=()=>Array.from(ctx.recoveryRows().matchAll(/ HP · ([^<]+)/g),m=>m[1]);
assert.deepEqual(labels(),['Fit','Exhausted · wounded','Fit · wounded','Fit · wounded']);
assert.match(M.status(),/Exhausted \(1 of 4\)/);
assert.doesNotMatch(M.status(),/No exhaustion|Recovered/);
const [b,c,d]=ctx.personalMembers;
b.recoverUntil=2440;c.hp=-10;d.hp=0;d.bound=true;
assert.deepEqual(labels(),['Fit','Recovering · 1 d · Exhausted','Dead','Stable · unconscious']);
b.fallen={};
assert.equal(labels()[1],'Left behind');
delete b.fallen;
M.rest(1000,2439);
assert.match(labels()[1],/Exhausted/);
M.rest(2439,2440);
ctx.nowAbs=()=>2440;
assert.equal(labels()[1],'Fit · wounded');
assert.equal(M.exhausted(),false);
assert.equal(M.exhausted(['reserve']),true);
console.log('PASS mixed histories, wounds, recovery, dead, unconscious, left behind and reserve');
