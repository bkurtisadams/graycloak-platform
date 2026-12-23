// node --test gcc/test-ship-stores.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import './gcc-ship-stores.js';
const {charge,change,shortage,days,payroll,reconcile}=globalThis.GCCShipStores;
function ship(){
  return {location:{port:'Verbobonc'},crewAboard:10,crewRequired:10,crewLost:0,
    hullCurrent:21,hullMax:21,settlement:{pending:[]},dayNumber:0};
}
function order(v,overrides={}){
  return change(v,{hire:0,cost:0,load:20,rate:6,...overrides});
}
function quote(v){
  reconcile(v,item=>v.settlement.pending.push({status:'pending',restoreHullAllowed:!!item.hullDamage,...item}),n=>100*n);
  return v.settlement.pending.filter(x=>x.status==='pending');
}
test('V6 save has no implicit costs or ration block',()=>{
  const v=ship();
  assert.equal(charge(v),undefined);
  assert.equal(shortage(v),false);
  payroll(v,assert.fail);
});
test('an uncommitted day cannot spend rations or pay',()=>{
  const v=ship();
  Object.assign(v,order(v));
  assert.deepEqual(charge(v),{rations:10,rate:6,earned:60});
  assert.equal(days(v),2);
  assert.equal(v.stores.earned,0);
});
test('the morning complement counts on a casualty day, survivors count tomorrow',()=>{
  const v=ship();
  Object.assign(v,order(v));
  v.stores=charge(v);
  v.crewAboard=8;
  v.stores=charge(v);
  assert.equal(v.stores.earned,108);
  assert.equal(v.stores.rations,2);
  assert.equal(shortage(v),true);
  assert.throws(()=>charge(v));
});
test('one pending pay item carries whole gp across changes in rate',()=>{
  const v=ship();
  Object.assign(v,order(v));
  const add=b=>v.settlement.pending.push({...b,status:'pending'});
  v.stores=charge(v);
  payroll(v,add);
  Object.assign(v,order(v,{rate:4,load:0}));
  v.stores=charge(v);
  payroll(v,add);
  assert.equal(v.settlement.pending.length,1);
  assert.equal(v.settlement.pending[0].amountGp,3);
  assert.equal(v.stores.earned,100);
});
test('hiring never erases losses or exceeds complement',()=>{
  const v=ship();
  Object.assign(v,{crewLost:3,crewAboard:7});
  assert.throws(()=>order(v,{hire:4}));
  Object.assign(v,order(v,{hire:2}));
  assert.equal(v.crewLost,3);
  assert.equal(v.crewAboard,9);
});
test('initial headcount accounts for losses before tracking',()=>{
  const v={...ship(),crewRequired:0,crewAboard:0,crewLost:2};
  assert.equal(order(v,{required:9}).crewAboard,7);
});
test('transfers at sea require confirmation, blocked during battle and after loss',()=>{
  const v={...ship(),location:{port:''}};
  assert.throws(()=>order(v));
  assert.equal(order(v,{rescue:true}).stores.rations,20);
  for(const key of ['pendingEncounter','shipSank'])assert.throws(()=>order({...v,[key]:true},{rescue:true}));
});
test('reject negative, fractional, excessive or non-finite inputs',()=>{
  for(const field of ['rate','load','cost','hire']){
    for(const n of [-1,0.1,NaN,Infinity,1e12])assert.throws(()=>order(ship(),{[field]:n}));
  }
});
test('estimate incidental damage once and reduce quotes after makeshift work',()=>{
  const v={...ship(),hullCurrent:17,leaking:true,brokenMast:true};
  assert.equal(quote(v).length,3);
  assert.equal(quote(v).length,3);
  v.hullCurrent=19;
  assert.equal(quote(v)[0].amountGp,200);
  v.hullCurrent=21;
  assert.deepEqual(quote(v).map(a=>a.amountGp),[300,200]);
});
test('no repairs for a wreck',()=>{
  assert.equal(quote({...ship(),shipSank:true,hullCurrent:0}).length,0);
});
