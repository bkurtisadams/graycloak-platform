// Compare the shared target checks against the reach, obstruction and movement limits.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname,'../adnd-shared-dungeon.js'),'utf8');
const ctx = vm.createContext({});
vm.runInContext(src.replace('root.SharedDungeon={','root.SharedDungeon={targetReason,'),ctx);
const {targetReason} = ctx.SharedDungeon;
const caster = {x:0,y:0,slots:{'magic missile':{n:1,level:5}}};
const patient = {x:2,y:0,hp:0,max:5};
const wall = [[1,-1,1,1]];
const test = (kind, target, lines=[],battle={})=>targetReason(lines,battle,caster,target,kind);
for (const kind of ['attack','heal','magic missile']) {
  assert.equal(test(kind,patient),'');
  assert.match(test(kind,patient,wall),/blocked/);
  const range = kind==='magic missile'?22:2;
  assert.equal(test(kind,{...patient,x:range}),'');
  assert.match(test(kind,{...patient,x:range+1}),/reach/);
}
assert.equal(test('attack',patient,[],{moved:true}),'');
assert.equal(test('heal',patient,[],null),'');
assert.match(test('heal',{...patient,hp:5}),/Full HP/);
assert.match(test('magic missile',patient,[],null),/Combat only/);
for (const kind of ['heal','magic missile'])assert.match(test(kind,patient,[],{moved:true}),/before moving/);
console.log('PASS shared spell and melee eligibility');
