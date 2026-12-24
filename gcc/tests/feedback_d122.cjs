// Exercise the real snapshot filter without timers, audio hardware or Firestore.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const tags=[];
const ctx=vm.createContext({
 document:{addEventListener(){},createElement(){return {isConnected:true,style:{},setAttribute(){},remove(){}}}},
 performance:{now:()=>0},setTimeout:fn=>fn(),requestAnimationFrame(){}
});
ctx.window=ctx;
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','adnd-combat-feedback.js'),'utf8'),ctx);
const dialog={open:true,isConnected:true,appendChild:n=>tags.push(n.textContent),
 getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),querySelector:()=>dialog};
const state={floor:'cellar',heroes:[{id:'A',active:true}],impactSeq:5,impacts:[
 {floor:'cellar',seq:3,x:1,y:1,n:4},{floor:'cellar',seq:4,x:3,y:1,n:0},
 {floor:'cellar',seq:5,x:1,y:1,n:2,party:true}]};
const c={state,dialog,id:'A',map:{cols:10,rows:10}};
const show=prev=>ctx.CombatFeedback.shared(c,prev);
show(null);show(state);show({...state,floor:'ground'});show({...state,heroes:[]});
const previous={...state,impactSeq:3};
c.paused=true;show(previous);c.paused=false;
assert.deepEqual(tags,[]);
show(previous);show(state);
assert.deepEqual(tags,['MISS','HIT −2']);
console.log('PASS silent reconnect, repeated snapshot, floor change, spectator, pause and new impacts');
