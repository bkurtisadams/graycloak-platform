import test from 'node:test';
import { poisonOf } from '../conditions.js';
import assert from 'node:assert/strict';
import * as g from '../index.js';
import { trackerRows } from '../../../gamma-world/combat-tracker.js';
const high=()=>.999, low=()=>0;
function raw(first='left', count=2, companions=1, powers=[]) {
    let i=0;
    const b=g.generateCharacter({species:'psh',name:'Survivor',rng:()=>.5});
    const c=g.deriveCharacter(b,g.mutationDraft(b),[],{weaponId:'long-sword',armorId:'hide',acquired:powers});
    const allies=Array.from({length:companions},(_,j)=>({...structuredClone(c),name:`Companion ${j+1}`}));
    const s=g.createEncounter(c,{creature:'badder',count,allies,rng:()=>[.3,.8,.4,.6][i++%4],surprisePossible:false,intelligentMorale:false});
    s.order.first=first;
    for (const a of s.actors) {a.hp=a.maxHp=100; a.attributes.DX=a.id==='player'?15:a.side==='left'?17:18;}
    return s;
}
const begin=(s)=>g.beginSequenced(s,{rng:high});
const send=(s,c,rng=high)=>g.interactiveCommand(s,{...c,expectedRevision:s.revision},{rng});
const end=(s,rng=high)=>send(s,{type:'end'},rng);
const actor=(s,id)=>s.actors.find(a=>a.id===id);
const attack=targetId=>({type:'attack',action:'weapon',targetId,mode:'melee'});
const close=s=>{Object.assign(actor(s,'player'),{x:3,y:5});Object.assign(actor(s,'npc-1'),{x:4,y:5});return s;};

test('side initiative determines queue, DX orders within side; tracker follows queue; only final end advances time',()=>{
    const initial=raw('right'); let s=begin(initial);
    assert.deepEqual(s.sequence.queue,['npc-1','npc-2','ally-1','player']);
    assert.equal(s.sequence.activeId,'npc-1');
    assert.equal(actor(s,'player').hp,100,'begin never performs enemy attacks');
    assert.deepEqual(trackerRows(s).map(a=>a.id),s.sequence.queue);
    assert.equal(trackerRows(s)[0].status,'Acting now');
    assert.equal(s.turn.moved,0);
    s=end(s);assert.equal(s.sequence.activeId,'npc-2');assert.equal(s.seconds,0);
    assert.equal(trackerRows(s)[0].status,'Turn complete');
    s=end(s);assert.equal(s.sequence.activeId,'ally-1');assert.equal(s.seconds,0);
    s=end(s);assert.equal(s.sequence.activeId,'player');assert.equal(s.seconds,0);
    s=end(s);assert.equal(s.round,2);assert.equal(s.seconds,10);
    assert.equal(s.order.left,7,'high-DX companion contributes to side initiative');
    assert.equal(s.order.right,7);assert.equal(s.order.first,'simultaneous');
    assert.equal(s.sequence.activeId,'ally-1');
    assert.equal(initial.turn,undefined,'begin is immutable');
});

test('manual enemy movement and attack operate on active actor; End Turn required; next actor has fresh budget',()=>{
    let s=begin(close(raw('right',1,0)));
    assert.equal(s.sequence.activeId,'npc-1');
    assert.throws(()=>send(s,attack('npc-1')),/living opponent/);
    s=send(s,{type:'move',x:4,y:4});assert.equal(actor(s,'npc-1').y,4);assert.equal(actor(s,'player').y,5);assert.equal(s.turn.moved,3);
    assert.ok(g.combatActions(s,'player').find(a=>a.id==='attack').enabled);
    s=send(s,attack('player'));assert.ok(actor(s,'player').hp<100);assert.equal(s.sequence.activeId,'npc-1');assert.equal(s.seconds,0);
    assert.throws(()=>send(s,attack('player')),/already been used/);
    assert.equal(g.interactivePath(s,5,4),null);
    s=end(s);assert.equal(s.sequence.activeId,'player');assert.equal(s.turn.moved,0);assert.equal(s.turn.action,null);
    assert.equal(s.seconds,0);assert.throws(()=>g.interactiveCommand(s,{type:'end',expectedRevision:s.revision-1}),/Stale/);
});

test('simultaneous combat waits for all declarations and preserves mutual lethal counterattack',()=>{
    const initial=close(raw('simultaneous',1,0));
    actor(initial,'player').hp=actor(initial,'npc-1').hp=2;
    let s=begin(initial);
    s=send(s,attack('npc-1'));assert.equal(actor(s,'npc-1').hp,2);
    s=end(s);assert.equal(s.sequence.activeId,'npc-1');assert.equal(s.sequence.declarations.length,1);assert.equal(s.seconds,0);
    s=send(s,attack('player'));assert.equal(actor(s,'player').hp,2);
    s=end(s);assert.equal(actor(s,'player').hp,0);assert.equal(actor(s,'npc-1').hp,0);
    assert.equal(s.seconds,10);assert.equal(s.status,'defeat');assert.equal(s.sequence.activeId,null);
});

test('round-end bleeding, poison, plant recharge and fatigue are applied once, not once per combatant',()=>{
    const initial=raw('left');
    Object.assign(actor(initial,'player'),{bleeding:true,poisoned:{intensity:12,deadline:2},plantCharge:0});
    let s=begin(initial);
    for(let j=0;j<3;j++){s=end(s);assert.equal(actor(s,'player').hp,100);assert.equal(actor(s,'player').plantCharge,0);assert.equal(s.seconds,0);}
    s=end(s);assert.equal(actor(s,'player').hp,98);assert.equal(actor(s,'player').plantCharge,1);assert.equal(s.seconds,10);assert.ok(poisonOf(actor(s,'player')));
    for(let j=0;j<4;j++)s=end(s);
    assert.equal(actor(s,'player').hp,0);assert.equal(poisonOf(actor(s,'player')),null);assert.equal(s.seconds,20);
    assert.equal(s.status,'active','companion continues after leader falls');
    assert.ok(!s.sequence.queue.includes('player'));
});

test('eligible dying combatant keeps its close-range counterstroke; ineligible casualty is skipped',()=>{
    const initial=close(raw('right',1,0)); actor(initial,'player').hp=5;
    let s=begin(initial);s=send(s,attack('player'));assert.equal(actor(s,'player').hp,0);assert.equal(actor(s,'player').dying,true);
    s=end(s);assert.equal(s.sequence.activeId,'player');s=send(s,attack('npc-1'));assert.ok(s.log.some(m=>m.includes('makes a dying stroke')));
    s=end(s);assert.equal(s.status,'defeat');assert.equal(s.seconds,10);
    const other=close(raw('right',1,0));actor(other,'player').hp=1;
    let n=begin(other);n=send(n,attack('player'));assert.equal(actor(n,'player').dying,false);n=end(n);
    assert.equal(n.status,'defeat');assert.equal(n.sequence.activeId,null);
});

test('AI resolves only the active combatant, then waits for end; natural attacks are manually exposed',()=>{
    let initial=close(raw('right',2,0));
    actor(initial,'npc-1').natural=[2,6];actor(initial,'npc-1').equipment.weaponId=null;
    let s=begin(initial);
    assert.equal(g.combatActions(s,'player').find(a=>a.id==='attack').command.action,'natural');
    s=send(s,{type:'ai'});assert.equal(s.sequence.activeId,'npc-1');assert.ok(s.turn.action);assert.equal(actor(s,'npc-2').acted,false);assert.equal(s.seconds,0);
    assert.throws(()=>send(s,{type:'ai'}),/unused/);
    s=end(s);assert.equal(s.sequence.activeId,'npc-2');assert.equal(s.turn.action,null);assert.equal(s.seconds,0);
});

test('Increased Speed still grants two attacks in one activation; save round-trip preserves queue',()=>{
    let initial=close(raw('left',1,0,['physical-23']));
    let s=begin(initial);s=send(s,attack('npc-1'));
    assert.equal(s.log.filter(l=>l.startsWith('Survivor →')).length,2);
    assert.equal(actor(s,'player').fightRounds,1);assert.equal(s.sequence.activeId,'player');
    const restored=g.beginInteractive(JSON.parse(JSON.stringify(s)),{rng:low});assert.deepEqual(restored,s);
    s=end(restored);assert.equal(s.sequence.activeId,'npc-1');assert.equal(s.seconds,0);
});

test('meeting stays a player decision before activation, then follows the queue without extra time',()=>{
    const initial=raw('left',1,1);initial.meeting={open:true,speaks:true,talked:false,gifted:false,result:null};
    let s=begin(initial);assert.equal(s.sequence.activeId,'player');assert.ok(g.meetingOptions(s));
    assert.throws(()=>end(s),/Decide how to meet/);s=send(s,{type:'meet',choice:'attack'});assert.equal(g.meetingOptions(s),null);assert.equal(s.sequence.activeId,'player');assert.equal(s.seconds,0);s=end(s);assert.equal(s.sequence.activeId,'ally-1');assert.equal(s.seconds,0);
});
