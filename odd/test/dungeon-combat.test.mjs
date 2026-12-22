import test from 'node:test';
import assert from 'node:assert/strict';
import {delve, fightRunner, fightStore, fightView, movement} from '../../packages/odd-chainmail-rules/index.js';
import {combatFloor,combatDoors} from '../dungeon-map.mjs';

function corridor(mark='+',seen='011111110') {
  const L={cells:['#########','#...'+mark+'...#','#########'],stairs:[{x:1,y:1,dir:'up'}]};
  const lay=delve.fightSetup(L,{at:{x:5,y:1},trail:[2,3,4,5].map(x=>({x,y:1})),
    seen:['000000000',seen,'000000000'],feet:20,party:[1,1],monsters:Array(5).fill(1)});
  const figures=lay.party.map((p,i)=>({...p,placed:true,id:i+1,name:'hero'+i,kind:'pc',side:'A',hp:4,maxHp:4}));
  return {phase:'fight',step:'move-A',round:1,control:{1:'bob',2:'ann'},width:54,height:30,
    figures,walls:lay.walls,terrain:lay.terrain,contacts:new Map(),moveStart:{'1:move-A':{}}};
}
function approach(state) {
  const {x,y}=state.terrain.doors[0];
  Object.assign(state.figures[0],{x:x+3,y:y+1});
  return {type:'force-door',x,y,id:1};
}

test('an adjacent party member opens the known return corridor for movement and pursuit',()=>{
  const s=corridor(),a=approach(s), dest=(a.x-1)+','+(a.y+1);
  assert.equal(movement.reachFor(s,s.figures[0]).has(dest),false);
  assert.equal(fightView.mayAct(s,{uid:'ann'},a).ok,false);
  assert.equal(fightView.mayAct(s,{uid:'bob'},a).ok,true);
  const r=fightRunner.apply(s,a,()=>.2);
  assert.ok(r.ok && r.events[0].open && r.events[0].roll===2);
  assert.ok(movement.reachFor(s,s.figures[0]).has(dest));
  assert.equal(fightStore.nestedArrayPath(fightStore.toStored(s)),null);
  const back=fightStore.fromStored(fightStore.toStored(s));
  assert.equal(back.walls[a.y][a.x],false);
  assert.equal(fightView.viewFor(back,{uid:'bob'}).terrain.doors[0].open,true);
  assert.deepEqual(s.moveStart['1:move-A'].blocked,[1]);
});

test('a failed halfling attempt is final this round and cannot be retried until next round',()=>{
  const s=corridor(),a=approach(s);
  s.figures[0].race='halfling';
  assert.equal(fightRunner.apply(s,a,()=>.2).events[0].open,false);
  assert.equal(fightRunner.apply(s,a,()=>0).ok,false);
  assert.equal(s.walls[a.y][a.x],true);
  s.round++;
  assert.equal(fightRunner.apply(s,a,()=>0).events[0].open,true);
});

test('wrong step, distant, disabled and forged door attempts do not roll',()=>{
  const s=corridor(),a={type:'force-door',id:1,...s.terrain.doors[0]};
  const refuse=action=>assert.equal(fightRunner.apply(s,action,()=>assert.fail('rolled')).ok,false);
  refuse(a);approach(s);refuse({...a,x:0});
  s.step='orders';refuse(a);s.step='move-A';s.figures[0].hp=0;refuse(a);
});

test('no hidden doors, stairs or unknown floor in a player view',()=>{
  for(const s of [corridor('s'),corridor('+','000001110')]){
    assert.equal(s.terrain.doors.length,0);
    assert.equal(combatDoors(s.terrain,16),'');
  }
  const s=corridor('+','000011110');
  assert.deepEqual(s.terrain.stairs,[]);
  assert.equal(fightRunner.apply(s,approach(s),()=>0).ok,false);
  assert.match(combatFloor(s.terrain,16),/combatHatch/);
  assert.match(combatDoors(s.terrain,16),/data-combat-door/);
  const one=corridor('o');
  assert.equal(fightRunner.apply(one,approach(one),()=>0).ok,false);
});

test('wandering encounters keep a three-abreast column in all four directions',()=>{
  for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
    const cells=Array.from({length:11},(_,y)=>Array.from({length:11},(_,x)=>x===5 && dx===0 || y===5 && dy===0 ? '.' : '#').join(''));
    const at={x:5,y:5},trail=[2,1,0].map(n=>({x:5-dx*n,y:5-dy*n}));
    const s=delve.fightSetup({cells},{at,trail,feet:30,party:Array(9).fill(1),monsters:Array(5).fill(1)});
    s.party.forEach(({x,y},i)=>{
      const front=1-2*Math.floor(i/3),side=i%3-1;
      assert.equal(x,(5-s.ox)*3+1+dx*front-dy*side);
      assert.equal(y,(5-s.oy)*3+1+dy*front+dx*side);
      assert.equal(s.walls[y][x],false);
    });
    assert.equal(new Set([...s.party,...s.monsters].map(p=>p.x+','+p.y)).size,14);
  }
});
