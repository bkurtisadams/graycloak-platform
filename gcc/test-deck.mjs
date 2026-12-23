import test from 'node:test';
import assert from 'node:assert/strict';
import {create,step,result,orders} from './gcc-naval.js';
import {tiles,strikeType,terrain} from './gcc-deck.js';
import './gcc-seafaring.js';
const run=(b,key,args={},r=0)=>step(b,{key,target:1,...args},()=>r);
function setup(n=10,count=1){
  const b=create({shipId:'cog',crewAboard:n,crewRequired:n,hullCurrent:21,hullMax:21,
    pendingEncounter:{name:'Pirates',phase:'battle',range:30,vessel:true,count,waterType:'river'}},'Surprise');
  b.heroes=[{name:'Val',id:'val',thaco:16,hp:22,ac:0,die:8}];
  return b;
}
const start=()=>run(run(setup(),'grapple'),'deck');
const move={actor:0,x:7,y:4};
test('requires grapple, reserves large fights for BATTLESYSTEM',()=>{
  assert.throws(()=>run(setup(),'deck'));
  const b=run(setup(20),'grapple');
  assert.throws(()=>run(b,'deck'));
  assert.ok(!orders(b,b.units[1]).some(o=>o.key==='deck'));
});
test('legal save and deployment, separate PCs from crew',()=>{
  const b=start(),d=b.deck;
  assert.equal(d.tokens.length,19);
  assert.equal(new Set(d.tokens.map(t=>t.x+','+t.y)).size,19);
  assert.ok(d.tokens.every(t=>terrain(t.x,t.y)==='deck'));
  assert.deepEqual(b,JSON.parse(JSON.stringify(b)));
  for(const k of ['move','end','board','hero','deck','surrender'])assert.throws(()=>run(b,k));
});
test('move onto plank, resume, no double move or jumping across water',()=>{
  const b=start();
  for(const [x,y] of [[8,4],[7,3],[3,4],[1,4],[6,4]])assert.throws(()=>run(b,'deckMove',{actor:0,x,y}));
  const next=JSON.parse(JSON.stringify(run(b,'deckMove',move)));
  assert.equal(b.deck.tokens[0].x,6);
  assert.equal(next.deck.tokens[0].x,7);
  assert.deepEqual(tiles(next.deck,next.deck.tokens[0]),[]);
  assert.throws(()=>run(next,'deckMove',move));
});
test('melee casualties count once and PC action is spent',()=>{
  const b=run(start(),'deckMove',move);
  const after=run(b,'deckStrike',{actor:0,victim:11},.99);
  assert.equal(after.units[1].crew,7);
  assert.equal(after.units[0].crew,10);
  assert.equal(after.deck.tokens[11].hp,0);
  assert.throws(()=>run(after,'deckGuard',{actor:0}));
  assert.throws(()=>run(after,'deckStrike',{actor:0,victim:11}));
});
test('bow needs an open line, friendly fire and enemy control denied',()=>{
  const b=start(),d=b.deck;
  assert.equal(strikeType(d,d.tokens[0],d.tokens[11]),'Bow');
  assert.equal(strikeType(d,d.tokens[0],d.tokens[18]),'');
  assert.throws(()=>run(b,'deckStrike',{actor:0,victim:1}));
  assert.throws(()=>run(b,'deckGuard',{actor:11}));
  const next=run(b,'deckStrike',{actor:0,victim:11},0);
  assert.equal(next.units[1].crew,8);
  assert.equal(next.deck.tokens[0].done,true);
});
test('guard locks action and end round resolves unplayed allies',()=>{
  const b=run(start(),'deckGuard',{actor:0});
  assert.ok(b.deck.tokens[0].guard);
  assert.throws(()=>run(b,'deckMove',move));
  const next=run(b,'deckEnd');
  assert.equal(next.deck.round,2);
  assert.ok(next.log.some(l=>l.text.includes('Melee')));
  assert.equal(next.deck.tokens[0].done,false);
});
test('earlier naval hero action blocks first deck turn',()=>{
  const b=setup();b.heroes[0].used=1;
  assert.ok(run(run(b,'grapple'),'deck').deck.tokens[0].done);
});
test('V10 legacy hero receives a playable default profile',()=>{
  const b=setup();b.heroes=[{name:'Kris',id:'k',thaco:12}];
  const next=run(run(b,'grapple'),'deck');
  assert.equal(next.deck.tokens[0].hp,8);
  assert.equal(next.deck.tokens[0].die,8);
});
test('boarding penalty applies when crossing onto enemy deck',()=>{
  const b=start(),a=b.deck.tokens[0],t=b.deck.tokens[11];
  a.x=8;t.x=9;b.deck.tokens[18].x=10;a.crossed=1;
  const next=run(b,'deckStrike',{actor:0,victim:11},.45);
  assert.match(next.log[0].text,/10 vs 11 · miss/);
});
test('crew surrender at three to one ends deck action, captives preserved',()=>{
  const b=run(setup(18),'grapple');b.units[1].crew=6;
  const next=run(b,'deck');
  assert.equal(next.outcome,'Won');
  assert.equal(result(next).captives,6);
  assert.equal(result(next).losses,0);
  assert.throws(()=>run(next,'deckEnd'));
});
test('surrender is terminal and clears deck',()=>{
  const next=run(start(),'deckYield');
  assert.equal(next.outcome,'Surrendered');assert.ok(!next.deck);
});
test('defeating one ship resumes sea combat if another remains',()=>{
  const b=run(setup(10,2),'grapple');b.units[1].crew=3;
  const next=run(b,'deck');
  assert.equal(next.outcome,null);
  assert.equal(next.units[0].acted,true);
  assert.equal(next.units[0].linked,false);
  assert.ok(next.units[1].taken&&!next.deck);
});
test('automatic fighting resolves, preserving PC wounds separately',()=>{
  let b=run(run(start(),'deckMove',move),'deckStrike',{actor:0,victim:11},.99);
  for(let i=0;i<15&&b.deck;i++)b=run(b,'deckEnd',{},.99);
  assert.equal(b.outcome,'Won');
  assert.equal(b.heroes[0].hp,16);
  assert.equal(result(b).losses,2);
});
