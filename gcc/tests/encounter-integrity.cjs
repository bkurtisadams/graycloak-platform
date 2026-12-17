const assert=require('node:assert/strict');
global.window=global;
for(const f of ['adnd-bestiary','osric-wilderness','gcc-encounter-data','gcc-encounters'])require('../'+f+'.js');
const W=OSRICWilderness,B=ADNDBestiary,D=GCCEncounterData,E=GCCEncounters;
const ctx={gccTerrain:'hardwood',col:54,row:49,dmgTerrain:'forest',osricTerrain:'forest'};
const tables=[...Object.values(D.DMG_SUBTABLES).flatMap(t=>Array.isArray(t)?[t]:Object.values(t)),
  ...Object.values(D.GREYHAWK_GEOGRAPHICAL_TABLES),...Object.values(D.GREYHAWK_REGIONAL_TABLES)];
for(const t of tables) for(let i=1;i<=100;i++)
  assert.equal(t.filter(r=>r.min<=i && i<=r.max).length,1,JSON.stringify(t[0])+' roll '+i);
const check=(opts={},where=ctx)=>E.check(where,{play:true,force:true,...opts});
const force=id=>{W.roll=()=>({name:B.get(id).name,statId:id,kind:'creature'});};
const flyers=new Set(W.names().map(n=>W.statId(n)).filter(id=>B.get(id)?.fly));
assert.ok(flyers.size>=68);
for(const id of flyers){
  force(id);
  assert.equal(check({airborne:true}).occurred,true,id);
}
force('orc');
assert.equal(check({airborne:true}).occurred,false);
Math.random=()=>.89;
const wild=check(),road=check({onRoad:true});
assert.equal(wild.numberFormula,'30d10');
assert.equal(road.numberFormula,'3d10');
assert.notEqual(road.encounterId,wild.encounterId);
assert.equal(wild.distance.yards,80);
Math.random=()=>.17;
assert.equal(check().distance.yards,10);
D.GREYHAWK_GEOGRAPHICAL_TABLES.test=[{min:1,max:100,encounter:'Men'}];
const npc=check({},{...ctx,tableSource:'geographic',tableKey:'test'});
assert.equal(npc.kind,'npc');
assert.ok(!npc.mmStats);
console.log(tables.length,'tables and',flyers.size,'flyers checked, encounter tests passed');
