const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({structuredClone,GHTime:{format:String},
  GCCSheetRuntime:()=>({REST_MIN:240,spellsRested:()=>60})});
ctx.window=ctx;
for(const name of ['effects','health','character-spells','eligibility','rest-effects','camp'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','gcc-'+name+'.js'),'utf8'),ctx);
const {GHEligibility:E,GHCamp:camp}=ctx;
const pc={_id:'A',hpCurrent:8,fx:[{k:'paralysis',until:270}]};
const plan=t=>camp.plan(0,t,[{who:'pc',c:pc}],['pc','pc',''])[0];
assert.equal(plan(300).watch,0);
assert.equal(plan(300).studied,30);
assert.equal(plan(300).ready,false);
assert.equal(plan(330).ready,true);
const passenger={_id:'B',hpCurrent:4,fx:[{k:'petrified',until:999}],personalHommlet:{carried:true,carrierId:'A'}};
assert.ok(E.travel([pc,passenger],269));
assert.equal(E.travel([pc,passenger],270),'');
pc._footPace=0;
assert.ok(E.travel([pc,passenger],270));
delete pc._footPace;
passenger.personalHommlet.carrierId='C';
assert.ok(E.travel([pc,passenger],270));
assert.equal(E.reason({hpCurrent:0},270),'unconscious');
assert.equal(E.reason({hpCurrent:1,recoverUntil:271},270),'recovering');
console.log('PASS camp watch, study, mid-period expiry, carrier validity and recovery');
