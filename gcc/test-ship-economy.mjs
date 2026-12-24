// node --test gcc/test-ship-economy.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function setup(){
  const db=new Map(),ship={asset:{id:'surprise',name:'Surprise',type:'ship',linkedVentureId:'venture',location:'Verbobonc'},setup:{ship:'cog',sday:7,smonth:1,syear:569}};
  const ctx={console,document:{readyState:'loading',addEventListener(){},dispatchEvent(){},querySelector(){return null;}},
    CustomEvent:class{},setTimeout(){},showToast(){},localStorage:{getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,v)},
    GCCVoyage:{state:{voyage:null},currentLocation:()=>ctx.GCCVoyage.state.voyage?.location},
    GCCFleet:{canManage:true,active:ship,blocked:()=>false,otherPurchases:()=>0,economyChanged(){ship.economy=E.snapshot(ship.asset,F.getState(),C.getStore());}}};
  ctx.window=ctx;
  vm.createContext(ctx);
  for(const name of ['weather','ports','ship-economy','finance','voyage-finance','voyage-cargo'])
    vm.runInContext(readFileSync(new URL('./gcc-'+name+'.js',import.meta.url),'utf8'),ctx);
  const {GCCFinance:F,GCCVoyageFinance:L,GCCVoyageCargo:C,GCCShipEconomy:E}=ctx;
  function bind(){
    F.shipScope(':gm',ship.asset,ship.economy);
    L.shipScope(':gm',ship.asset);
    C.shipScope(':gm',ship.economy);
  }
  bind();
  const capital=amountGp=>L.postVoyageTransaction({amountGp,category:'capital',direction:'income'});
  const balance=()=>F.getBalance('venture','venture');
  return {ship,F,L,C,E,ctx,db,bind,balance,capital};
}
test('no sample capital or sandbox records enter a fresh campaign ship',()=>{
  const {F,C,balance,db}=setup();
  assert.equal(balance(),0);
  assert.equal(F.getState().characters.length,0);
  assert.equal(C.getCurrentManifest().holdCapacityLoads,40);
  assert.equal(F.currentGameDate(),'7 Fireseek 569 CY');
  assert.throws(()=>C.buyCargo('consumer',1),/funds/);
  assert.equal(db.size,0);
});
test('cargo and receipts survive reload, including cost basis of a partial sale',()=>{
  const {C,F,capital,ship,balance,bind,E}=setup();
  capital(2000);
  C.buyCargo('consumer',2);
  assert.equal(balance(),1700);
  bind();
  const lot=C.getCurrentManifest().cargo[0];
  C.sellCargo(lot.id,1);
  bind();
  assert.equal(balance(),1849);
  assert.equal(C.getCurrentManifest().cargo[0].purchaseTotalGp,150);
  const receipts=F.getState().transactions;
  assert.equal(receipts.length,3);
  assert.equal(receipts[0].meta.eventMeta.purchaseTxnId,receipts[1].id);
  assert.equal(receipts[0].meta.eventMeta.customsGp,9);
  assert.equal(receipts[0].meta.eventMeta.profitGp,-1);
  E.validate(ship.asset,ship.economy);
});
test('a different ship cannot load the same accounts',()=>{
  const {E,capital,ship}=setup();
  capital(1200);
  assert.throws(()=>E.validate({...ship.asset,id:'second'},ship.economy));
  assert.throws(()=>E.validate(ship.asset,{...ship.economy,treasuryGp:Infinity}));
});
test('no fractional purchases, oversales or zero-capacity loopholes',()=>{
  const {C,capital,balance,bind}=setup();
  capital(1000);
  C.setHoldCapacity(0);
  bind();
  assert.throws(()=>C.buyCargo('consumer',1));
  C.setHoldCapacity(1);
  assert.throws(()=>C.buyCargo('consumer',1.5));
  C.buyCargo('consumer',1);
  assert.throws(()=>C.sellCargo(C.getCurrentManifest().cargo[0].id,2));
  assert.throws(()=>C.setHoldCapacity(0));
  assert.equal(balance(),850);
});
test('selling does not restock today, the next day has new supply',()=>{
  const {C,capital,ship,ctx}=setup();
  capital(5000);
  ctx.GCCFleet.otherPurchases=k=>k.includes('7 Fireseek')?3:0;
  const avail=()=>C.availableLoads('Verbobonc','consumer');
  const n=avail();
  C.buyCargo('consumer',n);
  C.sellCargo(C.getCurrentManifest().cargo[0].id,n);
  assert.equal(avail(),0);
  ship.setup.sday++;
  assert.equal(avail(),n+3);
});
test('the transaction rejects stale stock without blocking unrelated entries',()=>{
  const {C,E}=setup();
  const k=JSON.stringify(['7 Fireseek 569 CY','Dyvers','consumer']);
  const n=C.supply('Dyvers','consumer');
  E.checkSupply({},{[k]:1},{[k]:n-1});
  assert.throws(()=>E.checkSupply({},{[k]:1},{[k]:n}),{code:'ship-conflict'});
  E.checkSupply({[k]:1},{[k]:1},{[k]:n});
});
test('charges require funds and a pending item can settle only once',()=>{
  const {capital,balance,L}=setup();
  const post=()=>L.postVoyageTransaction({category:'wages',direction:'expense',amountGp:50,pendingId:'pay-1'});
  assert.throws(post,/funds/);
  capital(500);
  post();
  assert.throws(post,/settled/);
  assert.equal(balance(),450);
});
test('battle, day, stale session and at sea guards',()=>{
  const {capital,ctx,C,balance}=setup();
  capital(500);
  ctx.GCCVoyage.state.voyage={location:{mode:'underway'},pendingEncounter:{}};
  assert.throws(()=>C.buyCargo('consumer',1),/port/);
  assert.throws(()=>capital(200));
  ctx.GCCVoyage.state.voyage=null;
  ctx.GCCVoyage.advancing=true;
  assert.throws(()=>capital(200));
  ctx.GCCVoyage.advancing=false;
  ctx.GCCFleet.blocked=()=>true;
  assert.throws(()=>C.setHoldCapacity(10));
  assert.equal(balance(),500);
});
test('V7 import is scoped by campaign, ship and venture, leaving original data intact',()=>{
  const {E,ship,db,capital,C,F}=setup();
  capital(700);
  C.buyCargo('consumer',1);
  const f=F.getState(),c=C.getStore();
  f.transactions.push({accountType:'venture',accountId:'other',amountGp:50});
  c.manifests.other={cargo:[{}]};
  db.set('gcc.finance.v1:gm',JSON.stringify(f));
  db.set('gcc.voyage.cargo.v1:gm',JSON.stringify(c));
  assert.equal(E.legacy(ship.asset,':someone'),undefined);
  assert.equal(E.legacy(ship.asset,''),undefined);
  const e=E.legacy(ship.asset,':gm');
  assert.equal(e.treasuryGp,550);
  assert.equal(e.transactions.length,2);
  assert.equal(e.manifest.cargo.length,1);
  assert.equal(Object.values(e.purchases)[0],1);
  assert.equal(db.get('gcc.finance.v1:gm'),JSON.stringify(f));
});
