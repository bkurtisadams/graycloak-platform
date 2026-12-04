import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import {getScene,startOf,scenePath,isBlocked} from '../../../gamma-world/scenes.js';
import {initializeLiving,sceneActors,activeSceneActors,patrolStep,detects,advanceLiving,livingField,finishLiving,explorationPath,requestLivingEncounter,labLivingScene,startLabExploration,labExplorationStep} from '../../../gamma-world/living-encounters.js';
import {seededRandom} from '../../../gamma-world/tactical-setup.js';
const scene=getScene('ancient-annex');
const fresh=()=>initializeLiving(startOf(scene.id),scene,seededRandom('annex'));
const character=()=>{const rng=seededRandom('survivor'),b=gw.generateCharacter({species:'psh',name:'Test',rng});return gw.deriveCharacter(b,gw.mutationDraft(b,'selected',rng),[],{armorId:'hide',weaponId:'long-sword'});};
const stateFor=e=>gw.createEncounter(character(),{creature:e.pendingEncounter.creature,count:e.pendingEncounter.count,field:livingField(e,scene),rng:seededRandom('combat'),meeting:!e.pendingEncounter.hostile});
const detectParty=()=>{let e=fresh();for(let x=1;x<18;x++){const r=advanceLiving({...e,position:{x,y:7}},scene);e=r.entry;if(r.detected)return e;}throw Error('Expected detection');};

test('annex is reachable from the authored valley entrance; local actor generation is persistent and deterministic',()=>{
  const valley=getScene('eden-valley'),entrance=valley.sites.find(s=>s.id==='complex');assert.equal(entrance.to,scene.id);
  assert.ok(scenePath(scene,startOf(scene.id).position,scene.sites.find(s=>s.id==='cache')));
  const e=fresh(), saved=JSON.parse(JSON.stringify(e));
  assert.deepEqual(fresh(),e);
  assert.deepEqual(initializeLiving(saved,scene,()=>{throw Error('Must not reroll existing actor');}),e);
  assert.equal(sceneActors(e,scene).length,4);assert.equal(sceneActors(e,scene).filter(a=>a.creatureKey==='straggler').length,2);
  for(const a of sceneActors(e,scene))assert.ok(a.hp>0&&!isBlocked(scene,a.x,a.y));
});

test('patrol step respects walls, player and other occupied cells; detection requires distance and clear sight',()=>{
  const e=fresh(), a=sceneActors(e,scene)[0];
  const next=patrolStep(scene,sceneActors(e,scene),e.position);
  assert.notDeepEqual(next.map(a=>[a.x,a.y]),sceneActors(e,scene).map(a=>[a.x,a.y]));
  assert.deepEqual(sceneActors(e,scene)[0],a,'input remains immutable');
  assert.equal(detects(scene,a,{x:0,y:7},12),false);
  assert.equal(detects(scene,a,{x:10,y:7},12),true);
  const blocked={...scene,blocked:new Set([...scene.blocked,'12,7'])};assert.equal(detects(blocked,a,{x:10,y:7},12),false);
  assert.equal(explorationPath(scene,activeSceneActors(e,scene),e.position,a),null);
  const hold=patrolStep(scene,[{...a,patrol:[{x:a.x,y:a.y},{x:a.x,y:a.y+1}]}],{x:a.x,y:a.y+1});assert.deepEqual([hold[0].x,hold[0].y],[a.x,a.y]);
});

test('contact interrupts exploration with an atomic pending encounter; combat retains positions, IDs and rolled HP',()=>{
  const e=detectParty(), actors=sceneActors(e,scene);assert.equal(e.pendingEncounter.livingScene,scene.id);assert.equal(e.pendingEncounter.hostile,false,'being seen opens a meeting (reaction roll)');
  assert.deepEqual(advanceLiving(e,scene),{entry:e,detected:null});
  const field=livingField(e,scene);assert.equal(field.sceneId,scene.id);
  const ally={...character(),name:'Ally',companionId:'test-ally'};
  const fight=gw.createEncounter(character(),{creature:'straggler',count:2,field,allies:[ally],meeting:false,rng:seededRandom('other')});
  assert.equal(fight.field.livingScene,scene.id);assert.equal(fight.width,scene.cols);assert.equal(fight.height,scene.rows);
  assert.deepEqual(fight.actors.filter(a=>a.side==='right'&&!a.standby),actors.filter(a=>a.creatureKey==='straggler'));assert.ok(fight.blocked.some(p=>p.x===actors[2].x&&p.y===actors[2].y));
  assert.deepEqual({x:fight.actors[0].x,y:fight.actors[0].y},e.position);
  assert.equal(new Set(fight.actors.map(a=>`${a.x},${a.y}`)).size,fight.actors.length);
  assert.equal(fight.meeting,null);
  assert.ok(gw.beginSequenced(fight,{rng:seededRandom('sequence')}).sequence.activeId);
});

test('defeated and fled enemies remain absent after battle and revisiting; wounds and positions persist',()=>{
  const e=detectParty(), fight=stateFor(e);fight.status='victory';const [a,b]=fight.actors.filter(a=>a.side==='right');a.hp=0;b.hp=1;b.fled=true;b.x+=1;
  const stored=finishLiving({...e,pendingEncounter:null},fight), saved=JSON.parse(JSON.stringify(stored));
  assert.deepEqual(activeSceneActors(saved,scene).map(a=>a.id),['annex-scavenger','annex-robotoid']);assert.equal(sceneActors(saved,scene)[1].hp,1);assert.equal(sceneActors(saved,scene)[1].x,b.x);
  assert.deepEqual(initializeLiving(saved,scene,()=>{throw Error('No respawn');}),saved);
  assert.equal(advanceLiving(saved,scene).detected,null);
  assert.equal(requestLivingEncounter(saved,scene).pendingEncounter,null);
});

test('withdrawal does not immediately restart combat; surviving enemies can be engaged after leaving detection range',()=>{
  const e=detectParty(), fight=stateFor(e);fight.status='withdrawn';fight.actors[1].hp=1;
  let stored=finishLiving({...e,pendingEncounter:null},fight);
  assert.equal(advanceLiving(stored,scene).detected,null);
  stored=advanceLiving({...stored,position:{x:1,y:7}},scene).entry;
  assert.equal(stored.livingScenes[scene.id].suppressed,false);
  stored=requestLivingEncounter(stored,scene);const again=stateFor(stored);assert.equal(again.actors.find(a=>a.id===fight.actors[1].id).hp,1);
});

test('peaceful reaction persists; explicit initiation can still request an encounter',()=>{
  const e=detectParty(),fight=stateFor(e);fight.status='peaceful';const stored=finishLiving({...e,pendingEncounter:null},fight);
  assert.equal(stored.livingScenes[scene.id].pacified,true);assert.equal(advanceLiving(stored,scene).detected,null);
  assert.ok(requestLivingEncounter(stored,scene,{hostile:true}).pendingEncounter);
});

test('laboratory exploration uses the same patrol and detection transition without persistent campaign storage',()=>{
  let state=gw.createEncounter(character(),{creature:'badder',count:1,rng:seededRandom('lab')});
  state.actors[0].x=1;state.actors[0].y=5;state.actors[1].x=11;state.actors[1].y=5;
  const map=labLivingScene(state,true), first=startLabExploration(state,map);let e=first, seen=null;
  for(let x=2;x<=10;x++){const r=labExplorationStep(state,map,e,{x,y:5});state=r.state;e=r.entry;if(r.detected){seen=r.detected;break;}}
  assert.ok(seen);assert.ok(e.pendingEncounter);assert.equal(state.round,1);assert.equal(state.seconds,0);assert.equal(state.turn,undefined);
  assert.equal(state.actors[1].id,seen.id);assert.equal(state.actors[1].hp,first.livingScenes[map.id].actors[0].hp);
  const positions=state.actors.map(a=>[a.x,a.y]);const started=gw.beginSequenced(state,{rng:seededRandom('lab combat')});assert.deepEqual(started.actors.map(a=>[a.x,a.y]),positions);
});

test('a security robotoid guards the annex security door: it stands its post, waits, and fights only when attacked', async () => {
  const { interactObject } = await import('../../../gamma-world/local-interactions.js');
  const { localDisposition, localDialogue } = await import('../../../gamma-world/living-encounters.js');
  const annex = getScene('ancient-annex');
  const door = annex.objects.find(o => o.id === 'security-door');
  let e = initializeLiving({ position: { x: 18, y: 6 } }, annex, () => 0.5);
  const robot = sceneActors(e, annex).find(a => a.id === 'annex-robotoid');
  assert.ok(robot && robot.hp === 72 && Math.max(Math.abs(robot.x - door.x), Math.abs(robot.y - door.y)) <= 1, 'beside the door');
  assert.equal(robot.name, 'Security robotoid');
  assert.equal(localDisposition(e, annex, robot), 'neutral');
  assert.match(localDialogue(annex, robot), /does not speak/);
  assert.throws(() => interactObject(e, annex, 'security-door', { species: 'psh', mutations: [] }), /Security robotoid turns its sensors on you\. Access denied: no valid clearance card/);
  // Attacking it: a fight against the robot alone, from its own engine definition.
  const p = requestLivingEncounter(e, annex, { hostile: true, targetId: 'annex-robotoid' }).pendingEncounter;
  assert.equal(p.groupId, 'robotoid'); assert.equal(p.count, 1); assert.equal(p.definition.name, 'Security robotoid'); assert.equal(p.hostile, true);
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p, 'stored as plain data');
});

test('the security robotoid stands by a fight beside it and steps in against whoever strikes first; turned on the survivor it stays hostile', () => {
  const near = () => { let e = fresh(); const g2 = sceneActors(e, scene).find(a => a.id === 'annex-straggler-2'); g2.x = 18; g2.y = 6; return requestLivingEncounter({ ...e, position: { x: 18, y: 7 } }, scene, { hostile: true, targetId: 'annex-straggler-2' }); };
  let e = near();
  const field = livingField(e, scene);
  assert.deepEqual(field.bystanders.map(a => a.id), ['annex-robotoid'], 'within 9 m of the fight');
  let s = gw.beginSequenced(gw.createEncounter(character(), { creature: 'straggler', count: e.pendingEncounter.count, field, meeting: false, surprisePossible: false, rng: seededRandom('c') }), { rng: () => .5 });
  const robot = () => s.actors.find(a => a.id === 'annex-robotoid');
  assert.equal(robot().standby, true);
  assert.equal(gw.combatActions(s, 'annex-robotoid').find(a => a.id === 'attack')?.enabled, false, 'not a target while it stands by');
  // The survivor strikes first.
  s.sequence.activeId = 'player';
  const g = s.actors.find(a => a.id === 'annex-straggler-2');
  Object.assign(s.actors[0], { x: g.x + 1, y: g.y + 1 });
  s = gw.interactiveCommand(s, { type: 'attack', action: 'weapon', targetId: g.id, mode: 'melee', expectedRevision: s.revision }, { rng: () => .5 });
  assert.equal(robot().side, 'right'); assert.equal(robot().standby, false); assert.equal(robot().provoked, true);
  assert.match(s.log.join(' '), /Security robotoid steps in to subdue Test and companions, who struck first/);
  // Afterwards it is hostile: it attacks on sight.
  s.status = 'victory'; for (const a of s.actors) if (a.creatureKey === 'straggler') a.hp = 0;
  e = finishLiving(e, s);
  const r = sceneActors(e, scene).find(a => a.id === 'annex-robotoid');
  assert.equal(r.provoked, true); assert.equal(r.ally, undefined); assert.equal(r.standby, undefined);
  const seen = advanceLiving({ ...e, pendingEncounter: null, position: { x: r.x, y: r.y + 1 } }, scene);
  assert.equal(seen.entry.pendingEncounter?.groupId, 'robotoid'); assert.equal(seen.entry.pendingEncounter.hostile, true);
});

test('when the Badders strike first the robotoid steps in on the survivor\'s side', () => {
  const e = (() => { let e = fresh(); const g2 = sceneActors(e, scene).find(a => a.id === 'annex-straggler-2'); g2.x = 18; g2.y = 6; return requestLivingEncounter({ ...e, position: { x: 18, y: 7 } }, scene, { hostile: true, targetId: 'annex-straggler-2' }); })();
  let s = gw.beginSequenced(gw.createEncounter(character(), { creature: 'straggler', count: e.pendingEncounter.count, field: livingField(e, scene), meeting: false, surprisePossible: false, rng: seededRandom('c') }), { rng: () => .5 });
  s.sequence.activeId = 'annex-straggler-2';
  const g = s.actors.find(a => a.id === 'annex-straggler-2'); Object.assign(s.actors[0], { x: g.x + 1, y: g.y + 1 });
  s = gw.interactiveCommand(s, { type: 'attack', action: 'weapon', targetId: 'player', mode: 'melee', expectedRevision: s.revision }, { rng: () => .5 });
  const robot = s.actors.find(a => a.id === 'annex-robotoid');
  assert.equal(robot.side, 'left'); assert.equal(robot.ally, true); assert.equal(robot.provoked, undefined);
});
