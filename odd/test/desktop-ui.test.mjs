import test from 'node:test';
import assert from 'node:assert/strict';
import { eventInfo, canGroup } from '../desktop-ui.mjs';
import { cellAt, threshold, delveSvg, levelSvg } from '../dungeon-map.mjs';

const msg = { id:'a', to:'all', uid:'world', text:'Fosscraig · Level 1, turn 8: The south door holds (Aeld 5, Brod 6).' };
const parse = changes => eventInfo({...msg, ...changes}, 'event');

test('door attempts group only until success, with the same participants, turn, direction and place',()=>{
  const first=parse(), second=parse({id:'b',text:msg.text.replace('5','4')});
  const success=parse({id:'c',text:msg.text.replace('holds','gives').replace('5','1')});
  assert.deepEqual(first.rolls,[['Aeld','5'],['Brod','6']]);
  assert.ok(canGroup(first,second) && canGroup(second,success));
  assert.equal(canGroup(success,first),false);
  for(const [a,b] of [['8','9'],['south','east'],['Brod','Wag'],['Level 1','Level 2'],['5','7']])
    assert.equal(canGroup(first,parse({text:msg.text.replace(a,b)})),false);
});

test('player chat, rulings, rolls and private events stay separate',()=>{
  assert.equal(parse({uid:'player'}),null);
  assert.equal(eventInfo(msg,'ruling'),null);
  assert.equal(parse({roll:true}),null);
  assert.equal(canGroup(parse(),parse({to:'gm'})),false);
});

test('victory summaries preserve the fallen and individual awards',()=>{
  const info=eventInfo({...msg,text:'Day 28 · Goblins · Fosscraig · Level 1 · turn 6 · Victory · round 3. Kef: slain; Aeld: hp 3/4, +275 xp; Brod: hp 5/5, +275 xp.'},'fight');
  assert.equal(info.turn,'6');
  assert.equal(info.fight.people[0].hp,undefined);
  assert.deepEqual(info.fight.people[1],{name:'Aeld',hp:'3/4',xp:'275'});
  assert.equal(info.fight.people.length,3);
});

test('doors align to the visible passage edge on all four sides',()=>{
  for(const [row,x] of [['#.+r#',2],['# +.#',3]])
    assert.deepEqual(threshold(['#####',row,'#####'],2,1),{x,y:1.5,vertical:true});
  for(const [top,bottom,y] of [['#.#','#r#',1],['# #','#.#',2]])
    assert.deepEqual(threshold([top,'#+#',bottom],1,1),{x:1.5,y,vertical:false});
});

test('door hit areas respect masked maps and target the saved square across the boundary',()=>{
  const room={width:5,height:3,cells:['#####','#.+r#','#####']};
  for(const render of [levelSvg,delveSvg]) assert.match(render(room),/data-gate="2,1"/);
  assert.doesNotMatch(delveSvg({...room,cells:['#####','#.  #','#####']}),/data-gate/);
  const svg={getBoundingClientRect:()=>({width:55,height:33,left:0,top:0}),viewBox:{baseVal:{x:0,y:0,width:55,height:33}}};
  const click={clientX:21,clientY:16};
  assert.equal(cellAt(svg,click).x,1);
  assert.deepEqual(cellAt(svg,{...click,target:{closest:()=>({dataset:{gate:'2,1'}})}}),{x:2,y:1,px:21,py:16});
});
