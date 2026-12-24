import test from 'node:test';
import assert from 'node:assert/strict';
import './gcc-seafaring.js';
import './gcc-voyage-mmo.js';
import './gcc-campaign-ships.js';
import './adnd-ships.js';
const {GCCSeafaring:sea,GCCVoyageMMO:m,GCCShips:ships,GCCFleet:fleet}=globalThis;
test('Surprise watches use the small merchant DMG profile without stacking a crew penalty',()=>{
  for(const [crew,hours,base] of [[0,0,0],[4,2,9],[5,6,26],[10,12,51],[19,12,51],[20,24,102],[25,24,102]]){
    const p=m.profile('sloop',102,crew);
    assert.equal(p.vessel,'merchant_small');
    assert.deepEqual([p.watch.hours,p.watch.base,p.watch.limit],[hours,base,7*hours]);
    const v={shipId:'sloop',crewRequired:20,crewAboard:crew};
    assert.equal(sea.shortCrew(v),!crew);
    assert.equal(sea.shipConditionMods(v).multiplier,1);
  }
});
test('watch affects both the preview and actual river crossing',()=>{
  globalThis.shipStepAt=()=>({base:50,delta:-8,miles:42,water:'river'});
  const leg={distance:180,path:[{},{}]};
  for(const [crew,rate] of [[10,39],[20,78]]){
    const t=m.passage(leg,m.profile('sloop',102,crew));
    assert.equal(t.forecast().reaches[0].rate,rate);
    const a=t.at(0);
    assert.equal(a.progress(0,a.base,false,[]),rate);
  }
});
test('assignment alone cannot confer command, and removing the owner revokes it',()=>{
  const s={ownerIds:['val','kris'],operators:{a:'val',b:'kris'}};
  assert.ok(fleet.operates(s,'a','val')&&fleet.operates(s,'b','kris'));
  assert.ok(!fleet.operates(s,'c','val')&&!fleet.operates(s,'a','kris'));
  s.ownerIds=['kris'];
  assert.ok(!fleet.operates(s,'a','val'));
});
function old(){
  const data=ships.fresh('asset_surprise','Surprise','merchantman','Leukish','Hired Captain',20,['val','kris']);
  data.asset.voyageCondition={hullMax:34,hullCurrent:31,crewRequired:20,crewAboard:17};
  data.economy={treasuryGp:4000,manifest:{holdCapacityLoads:40,cargo:[{loads:16}]},transactions:[{amountGp:4000}]};
  data.lastReport={port:'Leukish'};
  return data;
}
test('conversion preserves damage, crew, history, ownership, cargo and accounts',()=>{
  const data=old(),expected=structuredClone(data);
  expected.economy.manifest.holdCapacityLoads=16;
  ships.convertSloop(data);
  assert.equal(data.setup.ship,'sloop');
  assert.equal(data.asset.captain,'Beldan');
  assert.equal(data.officers.captainLevel,6);
  assert.equal(data.asset.voyageCondition.hullCurrent,21);
  assert.equal(data.asset.voyageCondition.crewAboard,17);
  for(const k of ['ownerIds','economy','lastReport','routeLegs'])assert.deepEqual(data[k],expected[k]);
});
test('no conversion of overloaded, active, restorable or lost ships',()=>{
  for(const change of [s=>s.economy.manifest.cargo[0].loads++,s=>s.voyage={},s=>s.previousPassage={},s=>s.asset.conditionPct=0]){
    const s=old();change(s);
    const original=structuredClone(s);
    assert.throws(()=>ships.convertSloop(s));
    assert.deepEqual(s,original);
  }
});
