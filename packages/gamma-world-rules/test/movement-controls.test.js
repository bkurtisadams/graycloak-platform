import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../index.js';
import {gridStep,validateLetters,DEFAULT_LETTERS,movementKey} from '../../../gamma-world/grid-adapter.js';
import {mountCanvasControls} from '../../../gamma-world/canvas-controller.js';
import {requestedPace} from '../../../gamma-world/movement-controller.js';
import {renderEmptySelected} from '../../../gamma-world/unit-frames.js';
const a={species:'psh',normalMove:12,effects:{movementMultiplier:1}};
test('printed movement paces and explicit robot speed conversion',()=>{
 assert.deepEqual(['normal','trot','charge','maximum'].map(p=>g.movementLimit(a,p)),[12,16,24,60]);
 assert.equal(g.movementLimit({...a,normalMove:15},'maximum'),75);
 assert.equal(g.movementLimit({...a,species:'robot',robotKph:30},'maximum'),84);
 assert.equal(g.movement({robotKph:30,pace:'maximum'}).canFire,true);
 assert.equal(g.movement({pace:'maximum'}).canFire,false);
 assert.equal(g.movementLimit({...a,effects:{movementMultiplier:2},movementModifier:.5},'charge'),24);
 assert.throws(()=>g.robotMetersPerRound(-1));assert.throws(()=>g.movementMeters(12,'warp'));
});
function encounter(weaponId='arrow'){
 const b=g.generateCharacter({species:'psh',name:'Test',rng:()=>.5});
 const c=g.deriveCharacter(b,g.mutationDraft(b),[],{weaponId,armorId:'hide',acquired:['mental-24']});
 let i=0;const s=g.createEncounter(c,{rng:()=>[.3,.8,.4,.6][i++%4]});s.order.first='left';return g.beginInteractive(s);
}
test('maximum pace persists, physical missiles blocked, mental combat remains legal',()=>{
 let s=encounter();s=g.interactiveCommand(s,{type:'move',expectedRevision:s.revision,x:7,y:5,pace:'maximum'},{rng:()=>.5});
 assert.equal(s.turn.moved,15);assert.equal(s.turn.pace,'maximum');
 s=g.interactiveCommand(s,{type:'move',expectedRevision:s.revision,x:8,y:5,pace:'normal'},{rng:()=>.5});assert.equal(s.turn.pace,'maximum');
 assert.throws(()=>g.interactivePlan(s,'weapon','npc-1','missile'),/trotting or charging/);
 assert.doesNotThrow(()=>g.interactivePlan(s,'mental-24','npc-1'));
});
test('reachability matches legal movement paths at every cell',()=>{
 const s=encounter(), cells=g.interactiveReachable(s,'trot'),a=s.actors[0];
 for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++){if(x===a.x&&y===a.y)continue;assert.equal(cells.has(`${x},${y}`),!!g.interactivePath(s,x,y,'trot')?.length,`${x},${y}`);}
 assert.equal(g.interactivePath(s,-1,0),null);
});
test('square and odd-column hex keys, numpad, settings validation and modifiers',()=>{
 assert.deepEqual(gridStep('square',{x:3,y:3},'q'),{x:2,y:2});
 assert.deepEqual(gridStep('hex',{x:2,y:3},'e'),{x:3,y:2});
 assert.deepEqual(gridStep('hex',{x:3,y:3},'e'),{x:4,y:3});
 assert.equal(movementKey({code:'Numpad9',key:'9'}),'numpad9');
 assert.deepEqual(gridStep('square',{x:3,y:3},{code:'Numpad9',key:'9'}),{x:4,y:2});
 assert.throws(()=>validateLetters('square',{...DEFAULT_LETTERS.square,n:'k'}));
 assert.throws(()=>validateLetters('hex',{...DEFAULT_LETTERS.hex,n:'s'}));
 assert.equal(requestedPace({shiftKey:true}),'trot');assert.equal(requestedPace({ctrlKey:true}),'charge');assert.equal(requestedPace({},'maximum'),'maximum');
});
test('canvas gestures separate right-click, pan, preview, commit and cancel',()=>{
 const callbacks=[],listeners={},vp={scrollLeft:100,scrollTop:100,addEventListener:(k,f)=>listeners[k]=f,removeEventListener(){}};
 const cell=(x,y,id)=>({dataset:{x,y,id},closest(){return this;}}),from=cell(1,1,'player'),to=cell(2,2);let hit=to;
 const ctl=mountCanvasControls(vp,{board:{contains:()=>true},hitTest:()=>hit,actorAt:c=>c?.dataset.id,select:id=>callbacks.push(['select',id]),preview:(id,p)=>callbacks.push(['preview',id,p]),commit:(id,p)=>callbacks.push(['commit',id,p]),clear:()=>callbacks.push(['clear']),onContext:id=>callbacks.push(['context',id])});
 const fire=(k,button,x,y,target=from)=>listeners[k]({pointerId:1,button,clientX:x,clientY:y,target,preventDefault(){}});
 fire('pointerdown',2,10,10);fire('pointerup',2,10,10);assert.deepEqual(callbacks.pop(),['context','player']);
 fire('pointerdown',2,10,10,to);fire('pointermove',2,30,40,to);fire('pointerup',2,30,40,to);assert.deepEqual([vp.scrollLeft,vp.scrollTop],[80,70]);assert.equal(callbacks.length,0);
 fire('pointerdown',0,10,10);fire('pointermove',0,20,20);assert.deepEqual(callbacks,[['select','player'],['preview','player',{x:2,y:2}]]);assert.equal(ctl.cancel(),true);assert.deepEqual(callbacks.pop(),['clear']);
 callbacks.length=0;fire('pointerdown',0,10,10);fire('pointermove',0,20,20);fire('pointerup',0,20,20);assert.deepEqual(callbacks.at(-1),['commit','player',{x:2,y:2}]);ctl.dispose();
});
test('selected frame stays mounted and clears stale stats on deselection',()=>{
 const els=new Map(),$=id=>{if(!els.has(id))els.set(id,{hidden:true,style:{},dataset:{},classList:{add(){},remove(){}},replaceChildren(){},textContent:'old'});return els.get(id);};
 renderEmptySelected($);assert.equal($('pcFrame').hidden,false);assert.equal($('name').textContent,'No token selected');assert.equal($('pcHpText').textContent,'');assert.equal($('inspectPlayer').disabled,true);
});
