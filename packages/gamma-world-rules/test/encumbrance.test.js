import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import {characterFor} from '../../../gamma-world/settlement.js';
import {localStepSeconds} from '../../../gamma-world/local-movement.js';
const actor={species:'psh',attributes:{PS:12},equipment:{weaponId:'long-sword',armorId:'hide'},effects:{movementMultiplier:1},hp:20};
test('PS thresholds include endpoints and preserve printed trot',()=>{
 for(const [kg,tier,normal] of [[12,0,12],[12.01,1,8],[24,1,8],[24.01,2,4]]){const a={...actor,encumbrance:gw.encumbrance(12,kg)};assert.equal(a.encumbrance.tier,tier);assert.equal(gw.characterMovement(a,12),normal);assert.ok(Math.abs(gw.characterMovement(a,gw.movementMeters(12,'trot'))-normal*4/3)<1e-9);}
});
test('worn armor exempt; shield and spare armor count; equipped weapon counted once',()=>{
 assert.deepEqual(gw.carriedLoad(actor.equipment,{weapon:['long-sword','dagger'],armor:['hide','metal']},[{id:'hydrogen-cell'}]),{kg:16.75,unknown:[]});
 assert.equal(gw.carriedLoad({...actor.equipment,armorId:'hide-shield'}).kg,9);
});
test('artifact identity and source IDs resolve weights, missing weights flagged',()=>{
 assert.equal(gw.itemWeight({id:'outpost-device',artifact:{definition:gw.TECHNOLOGY.laserPistol}}),.5);
 assert.equal(gw.itemWeight({id:'unique',sourceId:'antidote-12'}),.1);
 assert.equal(gw.itemWeight({id:'atomic-cell'}),12);
 assert.deepEqual(gw.carriedLoad({}, {}, [{id:'mystery'}]),{kg:0,unknown:['mystery']});
});
test('regional travel applies burden even on minimum rate terrain',()=>{assert.equal(gw.travelMinutes(1,1,{multiplier:1/3}),720);assert.equal(gw.travelMinutes(1,1,{multiplier:1/3,halved:true}),1440);});
test('local movement follows slowest living companion',()=>{
 const e={position:{x:0,y:0},party:[{character:actor,inventory:[{id:'atomic-cell'},{id:'atomic-cell'}]}]};assert.equal(localStepSeconds(e,{cellMeters:3},actor,{x:1,y:0}),7.5);e.party[0].dead=true;assert.equal(localStepSeconds(e,{cellMeters:3},actor,{x:1,y:0}),2.5);
});
test('legacy campaign automatically derives load without rewriting body weight',()=>{const base=gw.generateCharacter({species:'psh',name:'Test',rng:()=>.5});const e={record:{base,generation:gw.mutationDraft(base,'selected'),choices:[],equipment:actor.equipment,weightKg:70},inventory:[{id:'atomic-cell'}]};const c=characterFor(e);assert.equal(c.weightKg,70);assert.equal(c.encumbrance.kg,16);assert.equal(c.encumbrance.tier,1);});
import {transferLoad} from '../../../gamma-world/load-inventory.js';
test('loose cargo transfers preserve total weight, persist, and are locked in encounters',()=>{const e={inventory:[{id:'atomic-cell'}],party:[{id:'a',character:actor}]};const n=transferLoad(e,'a',0);assert.equal(n.inventory.length,0);assert.equal(gw.withLoad(actor,undefined,n.party[0].inventory).encumbrance.kg,16);assert.deepEqual(transferLoad(JSON.parse(JSON.stringify(n)),'a',0,true).inventory.map(i=>[i.id,i.qty]),[['atomic-cell',1]]);assert.throws(()=>transferLoad({...e,encounter:{}},'a',0),/Finish/);});
import {dropCargo,recoverCargo,groundCargo} from '../../../gamma-world/load-inventory.js';
test('dropped cargo persists at the original scene and square and is recovered exactly once',()=>{const e={scene:'annex',position:{x:1,y:2},inventory:[{id:'atomic-cell',name:'Atomic cell'}]};const d=JSON.parse(JSON.stringify(dropCargo(e,0)));assert.equal(d.inventory.length,0);assert.equal(groundCargo(d).length,1);const pile=groundCargo(d)[0].id;assert.equal(typeof pile,'string','random id: piles in shared places are seen by everyone');assert.throws(()=>recoverCargo({...d,scene:'other'},pile),/Return/);assert.throws(()=>recoverCargo({...d,position:{x:2,y:2}},pile),/Return/);const n=recoverCargo(d,pile);assert.deepEqual(n.inventory.map(i=>[i.id,i.name,i.qty]),[['atomic-cell','Atomic cell',1]]);assert.throws(()=>recoverCargo(n,pile),/Return/);});
