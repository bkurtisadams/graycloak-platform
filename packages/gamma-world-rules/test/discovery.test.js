import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import {getScene,startOf} from '../../../gamma-world/scenes.js';
import {localGeometry,localObjects,interactObject} from '../../../gamma-world/local-interactions.js';
import {initializeLiving} from '../../../gamma-world/living-encounters.js';
import {searchLocal,moveLocal} from '../../../gamma-world/local-movement.js';
import {sightCells,rememberSight,discoveryState,searchArea,hazardStep,senseHints,discoveryJournal} from '../../../gamma-world/discovery.js';
import {applyProgress,manifestRadiation} from '../../../gamma-world/campaign.js';
const map=getScene('ancient-annex'),rng=()=>0.4,copy=x=>JSON.parse(JSON.stringify(x));
const character=(ids=[],cn=10)=>{const base=gw.generateCharacter({species:'psh',name:'Tester',rng});base.attributes.CN=cn;base.hp=base.maxHp=cn*4;const generation=gw.mutationDraft(base,'selected',rng);return gw.deriveCharacter(base,generation,[],{acquired:ids,weaponId:'long-sword'});};
const entry=(x,y)=>initializeLiving({...startOf(map.id),position:{x,y},inventory:[]},map,rng);
test('fog shows a closed door but not the square beyond it; opening it reveals more ground',()=>{
 const c=character(),e=entry(7,3),closed=localGeometry(e,map);assert.ok(sightCells(e,closed,c).has('8,3'));assert.ok(!sightCells(e,closed,c).has('9,3'));
 const opened=interactObject(e,map,'service-door');assert.ok(sightCells(opened,localGeometry(opened,map),c).has('9,3'));
});
test('seen ground persists across saves and does not expose unseen actor positions',()=>{
 const c=character(),e=entry(7,3),opened=interactObject(e,map,'service-door');const seen=rememberSight(opened,localGeometry(opened,map),c),closed=interactObject(copy(seen),map,'service-door');
 assert.ok(discoveryState(closed,map).seen.includes('9,3'));assert.ok(!sightCells(closed,localGeometry(closed,map),c).has('9,3'));
});
test('concealed object cannot be looted by guessing its ID; search reveals it and persists',()=>{
 const c=character(),e=entry(5,2);assert.ok(!localObjects(e,map).some(o=>o.id==='hidden-panel'));assert.throws(()=>interactObject(e,map,'hidden-panel'),/Move next/);
 const r=searchLocal(e,map,c,rng);assert.equal(r.entry.localSecondRemainder,10);assert.ok(discoveryJournal(r.entry,map).includes('Concealed service panel'));
 const looted=interactObject(copy(r.entry),map,'hidden-panel');assert.ok(looted.inventory.some(i=>i.sourceId==='service-notes'));assert.deepEqual(interactObject(copy(looted),map,'hidden-panel'),copy(looted));
});
test('heightened touch expands search radius but cannot search through a wall',()=>{
 const e=entry(4,2);assert.ok(!discoveryState(searchArea(e,localGeometry(e,map),character()).entry,map).found.includes('hidden-panel'));
 assert.ok(discoveryState(searchArea(e,localGeometry(e,map),character(['physical-19'])).entry,map).found.includes('hidden-panel'));
 const blocked={...map,blocked:new Set([...map.blocked,'5,2'])};assert.ok(!discoveryState(searchArea(e,blocked,character(['physical-19'])).entry,map).found.includes('hidden-panel'));
});
test('pit interrupts movement and applies damage only once; balance avoids it',()=>{
 const e=entry(7,4),c=character(),r=moveLocal(e,map,c,{x:7,y:5},rng);assert.equal(r.stop,true);assert.equal(r.entry.progress.damage,6);assert.ok(discoveryState(r.entry,map).spent.includes('floor-pit'));
 const again=hazardStep(copy(r.entry),map,applyProgress(c,r.entry.progress),3,rng,{entered:true});assert.equal(again.entry.progress.damage,6);assert.equal(again.stop,false);
 const b=moveLocal(e,map,character(['physical-11']),{x:7,y:5},rng);assert.match(b.news[0],/Heightened Balance/);assert.equal(b.entry.progress,undefined);
});
test('radiation exposure accumulates ten seconds across a save and applies printed damage',()=>{
 const c=character(),e=entry(19,11),a=hazardStep(e,map,c,4,()=>0),b=hazardStep(copy(a.entry),map,c,6,()=>0);
 assert.equal(a.news.length,0);assert.equal(b.entry.progress.damage,4);assert.equal(b.stop,true);assert.ok(discoveryJournal(b.entry,map).includes('Residual radiation'));
 const out=hazardStep({...b.entry,position:{x:19,y:10}},map,applyProgress(c,b.entry.progress),4,()=>0);assert.equal(discoveryState(out.entry,map).exposure['residual-radiation'],undefined);
});
test('radiation M and D use matrix outcomes and persist seven-day mutation scheduling',()=>{
 const c=character([],5),e=entry(19,11),r=hazardStep(e,map,c,10,()=>0);assert.equal(r.entry.radiation[0].kind,'mutation');assert.equal(r.entry.radiation[0].due,7);
 const record={base:gw.generateCharacter({species:'psh',name:'Test',rng}),choices:[]};const ready=manifestRadiation({...copy(r.entry),record,days:7},rng);assert.equal(ready.radiation[0].done,true);assert.ok(ready.acquired.length);
 const d=hazardStep(e,map,character([],3),10,()=>0);assert.equal(d.entry.radiation[0].kind,'defect');const fatal=hazardStep(e,map,character([],3),10,()=>.99);assert.equal(fatal.dead,true);assert.equal(fatal.entry.progress.damage,12);
});
test('senses have bounded ranges and reveal hints rather than actor coordinates',()=>{
 const e=entry(7,3),sc=localGeometry(e,map),actors=[{x:12,y:3,hp:5,species:'creature'}];assert.deepEqual(senseHints(e,sc,character(),actors),[]);
 const hints=senseHints(e,sc,character(['physical-14','physical-16']),actors);assert.equal(hints.length,2);assert.ok(hints.every(h=>!h.includes('12')));
 assert.deepEqual(senseHints(e,sc,character(['physical-14','physical-16']),[{x:100,y:100,hp:5}]),[]);
});
test('heightened vision extends sight on unobstructed ground, but does not see through walls',()=>{
 const sc={...map,blocked:new Set(['8,3'])},e=entry(1,3);assert.ok(!sightCells(e,sc,character()).has('22,4'));assert.ok(sightCells(e,sc,character(['physical-20'])).has('22,10'));assert.ok(!sightCells(e,sc,character(['physical-20'])).has('9,3'));
});
test('search cannot proceed during encounters and consumes time only on legal actions',()=>{
 const e=entry(5,2),c=character();assert.throws(()=>searchLocal({...e,pendingEncounter:{}},map,c,rng),/Cannot search/);assert.equal(e.localSecondRemainder,undefined);
});
test('indoor pace: searching is a twelfth of normal walking, finds hidden things as it goes and stops short of a pit',()=>{
 const c=character(),e=entry(7,4),total=x=>(x.days??0)*86400+(x.minutes??360)*60+(x.localSecondRemainder??0);
 const walk=moveLocal(e,map,c,{x:7,y:5},rng),careful=moveLocal(e,map,c,{x:7,y:5},rng,{pace:'search'});
 assert.equal(walk.stop,true);assert.ok(walk.entry.progress.damage>0);
 assert.equal(careful.stop,true);assert.equal(careful.entry.position.x,7);assert.equal(careful.entry.position.y,4);assert.equal(careful.entry.progress,undefined);
 assert.ok(discoveryState(careful.entry,map).found.includes('floor-pit'));assert.match(careful.news.join(' '),/stop short/);
 const open=entry(3,6),a=moveLocal(open,map,c,{x:4,y:6},rng),b=moveLocal(open,map,c,{x:4,y:6},rng,{pace:'search'});
 assert.ok(Math.abs((total(b.entry)-total(open))-12*(total(a.entry)-total(open)))<1e-6);
});
