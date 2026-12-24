// node --test gcc/test-naval-combat.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import './gcc-seafaring.js';
import './gcc-voyage-mmo.js';
import {create,step,result,dist,moves,speed,orders,shot} from './gcc-naval.js';
const encounter={name:'River pirates',range:15840,vessel:true,phase:'battle',waterType:'river'};
const start=(v={},c={})=>create({shipId:'cog',hullCurrent:21,hullMax:21,crewAboard:10,crewRequired:10,
  lastWeather:{wind:{speed:25,direction:'N'}},...v,pendingEncounter:{...encounter,...c}},'Surprise');
const run=(b,key,x=0,fields={})=>step(b,{key,target:1,...fields},()=>x);
test('refuse an unresolved sighting',()=>{
  assert.throws(()=>create({pendingEncounter:{phase:'sighted'}},'ship'));
});
test('distant approach and close combat ranges',()=>{
  const b=start(),c=start({},{range:45});
  assert.equal(dist(...b.units),10);
  assert.equal(b.startRange,15840);
  assert.equal(dist(...c.units),2);
});
test('fleet deployment gives each ship a distinct navigable station',()=>{
  const b=start({},{range:0,count:12});
  assert.equal(new Set(b.units.map(u=>u.q+','+u.r)).size,13);
  assert.ok(b.units.every(u=>Math.abs(u.r)<=3));
});
test('turning changes sail allowance, locks shooting and cannot repeat',()=>{
  const b=start(),p=b.units[0];
  assert.equal(speed(b,p),5);
  b.wind.direction='E';
  assert.equal(speed(b,p),0);
  const t=run(b,'port');
  assert.equal(t.units[0].heading,330);
  assert.equal(speed(t,t.units[0]),3);
  assert.throws(()=>run(t,'bolt'));
  assert.throws(()=>run(t,'port'));
  assert.equal(p.heading,0);
});
test('only reachable, unoccupied hexes allowed, including river banks',()=>{
  const b=start({},{range:60});
  assert.equal(moves(b).length,1);
  assert.throws(()=>run(b,'move',0,b.units[1]));
  const moved=run(b,'move',0,moves(b)[0]);
  assert.equal(moves(moved).length,0);
  const p=b.units[0];p.heading=60;p.r=3;
  assert.equal(moves(b).length,0);
});
test('ballista casualties, ammunition, preserved reload and immutable drafts',()=>{
  const b=start(),next=run(b,'bolt',.89);
  assert.equal(next.units[1].crew,5);
  assert.equal(next.units[1].hull,10);
  assert.equal(b.units[1].crew,8);
  assert.equal(next.units[0].ammo,19);
  assert.throws(()=>run(next,'bow'));
  const restored=run(JSON.parse(JSON.stringify(next)),'end',.89);
  assert.equal(restored.round,2);
  assert.equal(restored.units[0].crew,7);
  assert.match(shot(restored,...restored.units,'bolt').why,/Reload/);
});
test('arcs, catapult minimum range and hull damage',()=>{
  const b=start({shipId:'galley_war'});
  assert.equal(run(b,'stone',.89).units[1].hull,6);
  assert.throws(()=>run(start(),'stone'));
  b.units[1].q=b.units[0].q+1;
  assert.throws(()=>run(b,'stone'));
  b.units[0].heading=180;
  assert.throws(()=>run(b,'bolt'));
  assert.equal(shot(b,...b.units,'bow').why,'');
});
test('grappling immobilizes both sides, crew can cut lines on a later round',()=>{
  const b=run(start({},{range:0}),'grapple');
  assert.ok(b.units.every(u=>u.linked));
  assert.deepEqual(moves(b),[]);
  const next=run(b,'end');
  assert.ok(next.log.some(e=>e.text.includes('OSRIC')));
  assert.equal(run(next,'cut').units[0].linked,false);
  assert.equal(run(next,'cut',.7).units[0].linked,true);
});
test('mass boarding invokes the shared BATTLESYSTEM table',()=>{
  const b=start({crewAboard:20,crewRequired:20},{range:20});
  b.units[1].crew=20;
  const after=run(run(b,'grapple'),'end',.2);
  assert.ok(after.log.some(e=>e.text.includes('BATTLESYSTEM')));
  assert.ok(after.units[0].crew<20);
});
test('three to one surrender preserves prisoners and prizes',()=>{
  const b=start({crewAboard:25,crewRequired:25},{range:0});
  const after=run(run(b,'grapple'),'end');
  assert.equal(after.outcome,'Won');
  assert.equal(result(after).captives,8);
  assert.deepEqual(result(after).prizes,['River pirates']);
  assert.throws(()=>run(after,'end'));
});
test('monster damage and ship loss are terminal',()=>{
  const b=start({hullCurrent:3},{vessel:false,range:20,name:'Lake monster'});
  const n=run(b,'end',.9);
  assert.equal(n.outcome,'Ship lost');
  assert.equal(result(n).damage,3);
  assert.throws(()=>run(n,'escape'));
});
test('ram requires galley, speed and crossing angle',()=>{
  const b=start({shipId:'galley_war',dailyOar:12},{range:30});
  b.units[0].spent=speed(b,b.units[0]);
  assert.throws(()=>run(b,'ram'));
  b.units[1].heading=120;
  assert.equal(run(b,'ram',.95).units[1].hull,4);
});
test('damage control stops ongoing damage without free hull repair',()=>{
  const b=start({hullCurrent:16,leaking:true});
  const c=run(b,'control');
  assert.equal(c.units[0].leak,false);
  assert.equal(c.units[0].hull,16);
  assert.equal(run(b,'end').units[0].hull,15);
});
test('individual hero may act once independently of the crew',()=>{
  const b=start({},{range:120});
  b.heroes.push({name:'Val',id:'val',thaco:16});
  const cmd={id:'val',mode:'shoot'};
  const c=run(b,'hero',.9,cmd);
  assert.equal(c.units[1].crew,7);
  assert.throws(()=>run(c,'hero',.9,cmd));
  assert.equal(run(c,'bow',.9).units[1].crew,6);
});
test('escape and surrender yield the V9 results and never spend another day',()=>{
  const b=start();
  assert.equal(result(run(b,'escape')).outcome,'Escaped');
  assert.equal(result(run(b,'surrender')).outcome,'Surrendered');
  assert.throws(()=>result(b));
  const v={pendingEncounter:encounter,hullCurrent:21,crewAboard:10,crewRequired:10,dayNumber:1};
  const {outcome,damage,losses}=result(run(b,'escape'));
  assert.ok(GCCSeafaring.resolveBattle(v,outcome,damage,losses));
  assert.equal(GCCSeafaring.resolveBattle(v,outcome,damage,losses),false);
  assert.equal(v.dayNumber,1);
});
test('OSRIC creature groups retain AC and the full number across at most 12 counters',()=>{
  const b=start({},{name:'Nixie',people:true,vessel:false,greyhawk:{creature:true,profile:{id:'nixie',number:51,ac:7}}});
  assert.equal(b.units.length,13);
  assert.equal(b.units.slice(1).reduce((n,u)=>n+u.members,0),51);
  assert.ok(b.units.slice(1).every(u=>u.ac===7&&u.kind==='beast'&&u.osricId==='nixie'));
  const [p,t]=b.units,need=shot(b,p,t,'bow').need;
  t.ac=4;
  assert.equal(shot(b,p,t,'bow').need,need+3);
});
test('wilderness pirate numbers are people, not ship counts',()=>{
  const b=start({},{name:'Pirate vessel',greyhawk:{creature:false,profile:{id:'buccaneer-pirate',number:175}}});
  assert.equal(b.units.length,2);
  assert.equal(b.units[1].kind,'raider');
});
