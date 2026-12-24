// node --test gcc/test-officers.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import './gcc-officers.js';
import './gcc-seafaring.js';
import './gcc-voyage-mmo.js';
import {create,step,orders,speed} from './gcc-naval.js';
const api=globalThis.GCCOfficers,sea=globalThis.GCCSeafaring;
const officer=(name,role,skills=[])=>({name,role,skills,status:'Aboard',int:16,wis:14,cha:12,level:2,vessel:'Water vessels',thaco:18});
function ship(){
  const cap={...officer('Beldan','Captain',['sailing','navigation','astrology']),level:6};
  const mate=officer('Test','Lieutenant',['navigation','pilot','customs','smuggling']);
  return {shipId:'sloop',roster:{enabled:true,charts:true,members:[cap,mate,officer('A','First mate'),officer('B','Mate')]},
    crewRequired:20,crewAboard:20,hullCurrent:24,hullMax:24,navSkill:12,sailSkill:10,crewMod:0,
    dailySail:102,legs:[{from:'Leukish',to:'Dyvers',distance:400,waterType:'lake'}],
    dayNumber:1,currentLegIdx:0,milesOnLeg:0,distanceCovered:0,totalDistance:400};
}
const weather={wind:{speed:12},sky:'Clear',precipitation:{key:'none'}};
test('command structure and succession',()=>{
 const v=ship();
 assert.deepEqual(api.duty(v).warnings,[]);
 assert.equal(api.duty(v).capacity,20);
 v.roster.members[0].hp=0;
 assert.equal(api.duty(v).leader.name,'Test');
 assert.equal(api.duty(v).navigators.length,1);
 v.roster.members[1].status='Ashore';
 assert.equal(api.duty(v).leader.name,'A');
 assert.equal(api.duty(v).pilot,undefined);
 assert.equal(api.navigation(v,weather).target,1);
});
test('command level is not a sailing modifier',()=>{
 const v=ship(),c=v.roster.members[0];
 c.level=12;
 assert.equal(api.score(c,'sailing'),17);
 assert.equal(api.score(c,'navigation'),13);
 assert.equal(api.score(api.duty(v).smuggler,'smuggling'),11);
 assert.equal(api.score(c,'trade'),null);
});
test('only one cooperation bonus; stars require clear night sailing',()=>{
 const v=ship();
 v.roster.members.push(officer('Third','Mate',['navigation']));
 assert.equal(api.navigation(v,weather).target,17);
 v.crewAboard=10;
 assert.equal(api.navigation(v,weather).target,16);
 v.crewAboard=20;
 assert.equal(api.navigation(v,{...weather,sky:'Cloudy'}).target,16);
});
test('weather, charts, vessel and adverse currents stack',()=>{
 const v=ship();v.roster.charts=false;v.quality='unseaworthy';
 for(const [speed,expected] of [[12,12],[20,10],[35,7],[62,2]]){
   const w={wind:{speed},sky:'Cloudy'};
   assert.equal(api.navigation(v,w).target,expected);
   assert.equal(api.navigation(v,w,{currentMph:-2}).target,expected-1);
   assert.equal(api.navigation(v,w,{currentMph:-3}).target,Math.max(1,expected-3));
 }
});
test('fallback for Ship Sailing and wrong pilot specialty',()=>{
 const v=ship();v.roster.members[0].skills=['sailing'];v.roster.members[1].skills=['pilot'];
 assert.equal(api.navigation(v,weather).target,7);
 assert.equal(api.helm(v).target,15);
 v.shipId='galley_large';
 assert.equal(api.helm(v).bonus,0);
 v.roster.enabled=false;
 assert.equal(api.helm(v),null);
 assert.equal(api.duty(v),null);
});
test('actual day records the navigation check; V20 retains manual behavior',async()=>{
 for(const enabled of [true,false]){
   const v=ship();v.roster.enabled=enabled;
   const r=await sea.createRules(()=>.65).sailDay(v,{weather});
   assert.equal(r.events.filter(e=>e.type==='officer').length,enabled?1:0);
   if(enabled)assert.match(r.events.find(e=>e.type==='officer').text,/Beldan.*Cooperation.*Stars.*14 vs 17/);
 }
});
test('storm checks use officer INT, force and maintenance, including pilot protection',async()=>{
 const v=ship();v.unservicedMiles=1100;
 const w={wind:{speed:60},voyageEffects:{hazardLevel:'storm'},precipitation:{}};
 const r=await sea.createRules(()=>.8).sailDay(v,{weather:w});
 const lines=r.events.map(e=>e.text).join(' ');
 assert.match(lines,/Beldan.*Ship Sailing INT 16/);
 assert.match(lines,/Force 5.*17 > 14/);
 assert.match(lines,/20% to 10%/);
});
test('trained pilot improves live shearing against adjacent oared enemies',()=>{
 const v=ship();
 v.lastWeather=weather;v.pendingEncounter={name:'Pirate',vessel:true,waterType:'lake',range:30,phase:'battle'};
 const b=create(v,'Surprise');
 const order=orders(b,b.units[1]).find(o=>o.key==='shear');
 assert.equal(order.why,'');assert.match(order.detail,/Pilot \+2/);
 const hit=step(b,{key:'shear',target:1},()=>.4);
 assert.equal(hit.units[1].crew,9);
 assert.equal(speed(hit,hit.units[1]),0);
 assert.equal(hit.units[1].hull,b.units[1].hull);
 b.units[1].oars=false;
 assert.ok(!orders(b,b.units[1]).some(o=>o.key==='shear'));
});
