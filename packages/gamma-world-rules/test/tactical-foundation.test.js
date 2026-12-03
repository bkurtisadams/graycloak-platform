import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { seededRandom, moveStagedActor } from '../../../gamma-world/tactical-setup.js';
import { trackerRows } from '../../../gamma-world/combat-tracker.js';
import { assignFixedSlots } from '../../../gamma-world/action-slots.js';
import { loadArtwork, artworkPath } from '../../../gamma-world/assets.js';
import { classify } from '../../../gamma-world/game-log.js';
const char = () => { const b=gw.generateCharacter({rng:()=>.5}); b.attributes.IN=18;b.attributes.PS=17;return gw.deriveCharacter(b,gw.mutationDraft(b),[],{weaponId:'long-sword',acquired:['physical-17','mental-9','mental-30']}); };
test('seeded random values are repeatable and within the required range',()=>{
    const a=seededRandom('foo'),b=seededRandom('foo'),c=seededRandom('bar');const x=Array.from({length:100},a),y=Array.from({length:100},b);assert.deepEqual(x,y);assert.ok(x.every(n=>n>=0&&n<1));assert.notDeepEqual(x,Array.from({length:100},c));
});
test('manual placement rejects walls, collisions, off-map and post-start moves',()=>{
    const s=gw.createEncounter(char(),{rng:seededRandom('x'),blocked:[{x:3,y:5}]});const foe=s.actors[1];
    assert.throws(()=>moveStagedActor(s,'player',3,5),/blocked/);assert.throws(()=>moveStagedActor(s,'player',foe.x,foe.y),/occupied/);assert.throws(()=>moveStagedActor(s,'player',-1,0),/Outside/);assert.throws(()=>moveStagedActor(s,'x',0,0),/Select/);
    const moved=moveStagedActor(s,'player',0,0);assert.equal(moved.actors[0].x,0);assert.equal(s.actors[0].x,2);assert.throws(()=>moveStagedActor(gw.beginInteractive(moved,{rng:()=>.5}),'player',1,0),/before combat/);
});
test('tracker hides enemy numerical stats and uses actual round flags rather than DX sorting',()=>{
    const s=gw.createEncounter(char(),{rng:seededRandom('tracker')});s.order.first='right';s.actors[1].acted=true;
    const rows=trackerRows(s);assert.equal(rows[0].side,'right');assert.equal('dx' in rows[0],false);assert.equal('hp' in rows[0],false);assert.equal(rows[0].status,'Turn complete');assert.equal('hp' in trackerRows(s,{open:true})[0],false);assert.equal(trackerRows(s,{staged:true})[0].id,'player');
});
test('weapon damage profile and roll share strength, mutation dice and advancement',()=>{
    const c=char();c.effects.damagePerDie=1;const p=gw.weaponDamageProfile(c,'long-sword');assert.deepEqual(p,{count:1,sides:8,extra:4,strength:2,perDie:1,flat:7,damageDice:5});const attack=gw.equipmentAttack({character:c,weaponId:'long-sword',targetAC:10,rng:()=>.99});assert.equal(attack.damage,39);assert.equal(attack.damageDice,p.damageDice);
});
test('artifact modifier shown on sheet matches identification engine and derived character',()=>{
    const c=char(),researcher={IN:c.attributes.IN,mutations:c.mutations,scientificGenius:c.effects.scientificGenius};assert.equal(gw.artifactModifier(researcher),-6);assert.equal(c.effects.artifactModifier,-6);const a=gw.discoverArtifact(gw.TECHNOLOGY.charger,()=>.5),step=gw.experiment(a,{...researcher,rng:()=>.9});assert.equal(step.last.adjusted-step.last.roll,-6);
});
test('exploration shortcuts do not shift when situational actions are hidden',()=>{
    const buttons=[{id:'interact',dataset:{}},{id:'resume',hidden:true,dataset:{}},{id:'tradeBtn',dataset:{}},{id:'stop',dataset:{}},{id:'',dataset:{action:'mental-47'}}];assignFixedSlots(buttons);assert.deepEqual(buttons.map(b=>b.dataset.key),['1','2','3','9','0']);buttons[1].hidden=false;assignFixedSlots(buttons);assert.deepEqual(buttons.map(b=>b.dataset.key),['1','2','3','9','0']);
});
test('artwork manifest accepts local assets and rejects external or traversal paths',async()=>{
    assert.equal(await loadArtwork(async()=>({ok:true,json:async()=>({tokens:{badder:'tokens/badder.webp',unsafe:'../secret.png',remote:'https://example.com/a.png'}})})),true);assert.match(artworkPath('tokens','badder'),/assets\/tokens\/badder.webp$/);assert.equal(artworkPath('tokens','unsafe'),null);assert.equal(artworkPath('tokens','remote'),null);assert.equal(artworkPath('tokens','none'),null);
});
test('extracted feed keeps combat and travel classification',()=>{assert.equal(classify('Round 2: attack d20').tag,'roll');assert.equal(classify('Road ahead').group,'travel');assert.equal(classify('Something happens',true).group,'combat');});

test('trade and handling lines file under Travel even when they name poison or an antidote', async () => {
    const { classify } = await import('../../../gamma-world/game-log.js');
    assert.equal(classify('Bought Antidote, poison intensity 12 for 50 domars. Purse: 45 domars.').group, 'travel');
    assert.equal(classify('Searched Abandoned locker. Antidote, poison intensity 12, Dagger').group, 'travel');
    assert.equal(classify('Rusk attacks Badder 1: 6 damage.').group, 'combat');
});
