import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import {getScene,startOf,scenePath} from '../../../gamma-world/scenes.js';
import {seededRandom} from '../../../gamma-world/tactical-setup.js';
import {initializeLiving,sceneActors,activeSceneActors,advanceLiving,livingField,finishLiving,requestLivingEncounter,localDisposition,detects} from '../../../gamma-world/living-encounters.js';
import {localObjects,localGeometry,interactObject} from '../../../gamma-world/local-interactions.js';
import {followLocalParty,localPartyActors,rememberCombatParty} from '../../../gamma-world/local-party.js';
import {moveLocal,localStepSeconds,advanceLocalTime,actLocal} from '../../../gamma-world/local-movement.js';
const map=getScene('ancient-annex');
const rng=()=>seededRandom('local-world-test');
const character=()=>{const r=rng(),b=gw.generateCharacter({species:'psh',name:'Tester',rng:r});return gw.deriveCharacter(b,gw.mutationDraft(b,'selected',r),[],{armorId:'hide',weaponId:'long-sword'});};
const fresh=()=>initializeLiving({...startOf(map.id),inventory:[],owned:{weapon:['long-sword'],armor:['hide','none']}},map,rng());
const roundtrip=e=>JSON.parse(JSON.stringify(e));
const byId=(e,id)=>sceneActors(e,map).find(a=>a.id===id);
const key=p=>`${p.x},${p.y}`;
test('neutral scavenger is independent; nearby contact never starts combat unless deliberately engaged',()=>{
 let e={...fresh(),position:{x:4,y:3}};
 const r=advanceLiving(e,localGeometry(e,map),{elapsedSeconds:5});
 assert.equal(r.detected,null);assert.equal(r.entry.pendingEncounter,undefined);
 const ark=byId(r.entry,'annex-scavenger');assert.equal(localDisposition(r.entry,map,ark),'neutral');
 e=requestLivingEncounter(r.entry,map,{targetId:ark.id,hostile:true});assert.equal(e.pendingEncounter.creature,'ark');assert.equal(e.pendingEncounter.count,1);
 const field=livingField(e,localGeometry(e,map));assert.deepEqual(field.sceneActors.map(a=>a.id),[ark.id]);
 assert.ok(field.blocked.some(p=>key(p)===key(byId(e,'annex-straggler-1'))));
});
test('peaceful/withdrawal state affects only participating groups, not the other actors',()=>{
 const e=requestLivingEncounter({...fresh(),position:{x:4,y:3}},map,{targetId:'annex-scavenger',hostile:true});
 const s=gw.createEncounter(character(),{creature:'ark',count:1,field:livingField(e,localGeometry(e,map)),meeting:false,rng:rng()});
 s.status='withdrawn';const next=finishLiving({...e,pendingEncounter:null},s);
 assert.equal(next.livingScenes[map.id].groups.scavenger.suppressed,true);assert.equal(next.livingScenes[map.id].suppressed,false);
 assert.deepEqual(byId(next,'annex-straggler-1'),byId(e,'annex-straggler-1'));
 const hostile=advanceLiving({...next,position:{x:12,y:7}},localGeometry(next,map),{elapsedSeconds:0});assert.equal(hostile.entry.pendingEncounter.creature,'straggler');
});
test('revision migration preserves wounds, death and old group state while adding new authored actors',()=>{
 const oldMap={...map,rev:1,living:{creature:'badder',disposition:'hostile',spawns:map.living.groups[0].spawns}};
 let e=initializeLiving(startOf(map.id),oldMap,rng());e.livingScenes[map.id].actors[0].hp=0;e.livingScenes[map.id].actors[1].hp=1;e.livingScenes[map.id].pacified=true;
 e=initializeLiving(roundtrip(e),map,rng());assert.equal(byId(e,'annex-straggler-1').hp,0);assert.equal(byId(e,'annex-straggler-2').hp,1);assert.equal(e.livingScenes[map.id].pacified,true);assert.ok(byId(e,'annex-scavenger').hp>0);
 assert.deepEqual(initializeLiving(roundtrip(e),map,()=>{throw Error('unexpected reroll');}),e);
});
test('closed door blocks movement and sight; opening persists; occupied doorway cannot close',()=>{
 let e={...fresh(),position:{x:7,y:3}};const door={x:8,y:3};
 assert.ok(localGeometry(e,map).blocked.has(key(door)));assert.equal(scenePath(localGeometry(e,map),e.position,door),null);assert.equal(detects(localGeometry(e,map),{x:9,y:3,hp:1},e.position,12),false);
 e=interactObject(e,map,'service-door');assert.equal(localGeometry(roundtrip(e),map).blocked.has(key(door)),false);assert.deepEqual(scenePath(localGeometry(e,map),e.position,door),[door]);assert.equal(detects(localGeometry(e,map),{x:9,y:3,hp:1},e.position,12),true);
 assert.throws(()=>interactObject({...e,position:door},map,'service-door'),/occupied/);
 assert.throws(()=>interactObject({...e,localParty:{sceneId:map.id,positions:{a:door}}},map,'service-door'),/occupied/);
 e=interactObject(roundtrip(e),map,'service-door');assert.ok(localGeometry(e,map).blocked.has(key(door)));
});
test('containers enforce reach and persist searches, actual inventory and equipment transfer',()=>{
 let e=fresh();assert.throws(()=>interactObject(e,map,'west-locker'),/Move next/);
 e={...e,position:{x:5,y:4}};e=interactObject(e,map,'west-locker');assert.ok(e.owned.weapon.includes('dagger'));assert.equal(e.inventory.length,1);assert.equal(e.inventory[0].antidote,12);
 const saved=roundtrip(e);assert.deepEqual(interactObject(saved,map,'west-locker'),saved);assert.equal(localObjects(saved,map).find(o=>o.id==='west-locker').searched,true);
 assert.throws(()=>interactObject({...saved,pendingEncounter:{}},map,'west-locker'),/Finish/);
});
test('victory creates lootable remains; fleeing does not; corpse gear transfers once',()=>{
 let e=requestLivingEncounter({...fresh(),position:{x:12,y:7}},map,{targetId:'annex-straggler-1'});const s=gw.createEncounter(character(),{creature:'straggler',count:2,field:livingField(e,map),meeting:false,rng:rng()});
 const foes=s.actors.filter(a=>a.side==='right');foes[0].hp=0;foes[1].fled=true;s.status='victory';e=finishLiving({...e,pendingEncounter:null},s);
 const corpses=localObjects(e,map).filter(o=>o.kind==='corpse');assert.equal(corpses.length,1);assert.equal(corpses[0].id,'corpse:annex-straggler-1');
 e=interactObject({...e,position:{x:foes[0].x-1,y:foes[0].y}},map,corpses[0].id);assert.ok(e.owned.weapon.includes('spear'));assert.deepEqual(interactObject(roundtrip(e),map,corpses[0].id),e);
});
test('local movement uses printed normal movement rate and stores minute carry independent of rendering',()=>{
 const e=fresh(),c=character();assert.equal(localStepSeconds(e,map,c,{x:e.position.x+1,y:e.position.y}),2.5);
 let next=advanceLocalTime(e,59);next=advanceLocalTime(roundtrip(next),2);assert.equal(next.minutes,(e.minutes??360)+1);assert.equal(next.localSecondRemainder,1);assert.equal(next.awake,1);
 const r=moveLocal(e,map,c,{x:e.position.x+1,y:e.position.y});assert.equal(r.entry.localSecondRemainder,2.5);assert.equal(r.entry.steps,1);
 assert.throws(()=>moveLocal(e,map,c,{x:e.position.x+3,y:e.position.y}),/blocked/);
});
test('patrol distance is accumulated over elapsed seconds and uses scene scale',()=>{
 const e=fresh(),a=byId(e,'annex-straggler-1');let r=advanceLiving(e,map,{elapsedSeconds:1});assert.equal(key(byId(r.entry,a.id)),key(a));
 r=advanceLiving(r.entry,map,{elapsedSeconds:1.5});assert.notEqual(key(byId(r.entry,a.id)),key(a));
 assert.equal(detects({...map,cellMeters:6},a,{x:a.x-3,y:a.y},12),false);
});
test('companions follow, allow backtracking, avoid collisions and retain positions on entering and returning from combat',()=>{
 const c=character();let e=followLocalParty({...fresh(),party:[{id:'a',name:'A',character:c,damage:0},{id:'b',name:'B',character:c,damage:0}]},map);
 const initial=localPartyActors(e,map);assert.equal(initial.length,2);assert.equal(new Set([key(e.position),...initial.map(key)]).size,3);
 for(const to of [{x:1,y:7},{x:2,y:7},{x:1,y:7},{x:2,y:7}]){e=moveLocal(e,map,c,to).entry;const allies=localPartyActors(e,map);assert.equal(allies.length,2);assert.equal(new Set([key(e.position),...allies.map(key),...activeSceneActors(e,map).map(key)]).size,7);}
 e={...e,position:{x:10,y:7},localParty:{sceneId:map.id,positions:{a:{x:9,y:7},b:{x:9,y:6}}}};e=requestLivingEncounter(e,map,{targetId:'annex-straggler-1'});
 const field=livingField(e,localGeometry(e,map)),s=gw.createEncounter(c,{creature:'straggler',count:2,allies:e.party.map(m=>({...m.character,companionId:m.id})),field,rng:rng()});
 assert.deepEqual(s.actors.filter(a=>a.companionId).map(key),['9,7','9,6']);s.status='withdrawn';const saved=rememberCombatParty(finishLiving({...e,pendingEncounter:null},s),s);assert.deepEqual(saved.localParty,e.localParty);
});
test('interaction clock advances once and empty containers cannot consume more time',()=>{
 let e={...fresh(),position:{x:5,y:4}};const r=actLocal(e,map,'west-locker');assert.equal(r.entry.localSecondRemainder,5);assert.deepEqual(actLocal(r.entry,map,'west-locker'),{entry:r.entry,detected:null});
});

test('security door requires valid clearance and recognized human, persists authorization',()=>{
 const e={...fresh(),position:{x:18,y:6}}, c=character();
 assert.throws(()=>interactObject(e,map,'security-door',c),/Access denied/);
 assert.equal(scenePath(localGeometry(e,map),e.position,{x:21,y:2}),null);
 const valid={...e,inventory:[{id:'stage-iv-id',credential:{stage:4,valid:true}}]};
 assert.throws(()=>interactObject(valid,map,'security-door',{...c,species:'animal'}),/Access denied/);
 assert.throws(()=>interactObject(valid,map,'security-door',{...c,species:'humanoid',mutations:['physical-11']}),/Access denied/);
 assert.throws(()=>interactObject({...valid,inventory:[{credential:{stage:3,valid:true}}]},map,'security-door',c),/Access denied/);
 assert.throws(()=>interactObject({...valid,inventory:[{credential:{stage:4,valid:false}}]},map,'security-door',c),/Access denied/);
 const next=interactObject(valid,map,'security-door',c);
 assert.equal(localGeometry(roundtrip(next),map).blocked.has('18,5'),false);
 assert.equal(localObjects(next,map).find(o=>o.id==='security-door').authorized,true);
 assert.ok(scenePath(localGeometry(next,map),next.position,{x:21,y:2}));
 const locker=interactObject({...next,position:{x:20,y:2}},map,'security-locker',c);
 assert.equal(locker.inventory.length,3);
 assert.equal(gw.itemWeight(locker.inventory.find(i=>i.sourceId==='duralloy-sheet')),.15);
 assert.deepEqual(interactObject(roundtrip(locker),map,'security-locker',c),locker);
 const closed=interactObject({...next,inventory:[]},map,'security-door',c);
 assert.ok(localGeometry(closed,map).blocked.has('18,5'));
 assert.equal(localObjects(interactObject(closed,map,'security-door',c),map).find(o=>o.id==='security-door').open,true);
});
