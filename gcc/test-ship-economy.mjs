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
  for(const name of ['officers','weather','ports','ship-economy','finance','voyage-finance','voyage-cargo'])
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

function commercial(){
  const s=setup();
  s.ship.asset.name='Surprise';
  s.ship.asset.captain='Beldan';
  const roster=s.ctx.GCCOfficers.initial(s.ship);
  roster.enabled=true;
  Object.assign(roster.members[0],{status:'Aboard',skills:['appraisal','bargaining','trade']});
  s.ship.roster=roster;
  return s;
}
function rolls(...values){
  return sides=>{
    const n=values.shift();
    assert.ok(n>0&&n<=sides);
    return n;
  };
}
test('Beldan scores and bargaining discount cap, exact success and failure',()=>{
  const {ship,C,ctx}=commercial();
  const cap=ship.roster.members[0];
  assert.deepEqual(['str','dex','con','int','wis','cha'].map(k=>cap[k]),[15,13,15,13,14,15]);
  cap.str=17;
  assert.equal(ctx.GCCOfficers.initial(ship).members[0].str,17);
  const q=n=>C.tradeQuote('Dyvers','consumer','buy',null,rolls(n)).unit;
  assert.deepEqual([q(1),q(11),q(13),q(20)],[107,129,143,143]);
});
test('Appraisal upgrades merchant quality, supply subtracts unmodified 3d6',()=>{
  const {C}=commercial();
  const offer=n=>C.merchantOffer('Dyvers',rolls(2,2,2,n,2,2,2));
  assert.equal(offer(12).id,'comfort');
  assert.equal(offer(13).id,'consumer');
  assert.equal(offer(12).loads,2);
});
test('Demand bonus, appraisal, bargaining and distance use the sale table before markup',()=>{
  const {C,ship}=commercial();
  ship.tradeMiles=500;
  const q=C.tradeQuote('Dyvers','comfort','sell',{boughtAtMiles:250},rolls(11,12,13,3,4,4,4,4,4));
  // 11 + 4 demand gives +3. Sale 12 + 3 + 1 + 1 = 17 (180%), plus 10%.
  assert.equal(q.unit,495);
  assert.match(q.notes.join(' '),/250 mi/);
  ship.roster.members[0].hp=0;
  assert.equal(C.tradeQuote('Dyvers','comfort','sell',{boughtAtMiles:250},rolls(3,4,4,4,4,4)).unit,250);
});
test('Extraordinary goods, extreme sale totals and origin buybacks',()=>{
  const {C,ship}=commercial();
  ship.tradeMiles=501;
  const sell=lot=>C.tradeQuote('Dyvers','precious','sell',lot,rolls(1,1,1,6,6,6,1,6,6,6,2,2,2)).unit;
  assert.equal(sell({}),11500);
  assert.equal(sell({purchasePort:'Dyvers',purchaseUnitGp:1600}),1600);
  ship.roster.members[0].status='Ashore';
  assert.equal(C.tradeQuote('Dyvers','comfort','sell',{boughtAtMiles:501},rolls(1,1,1,1,1,1,4,4,4)).unit,1);
});
test('Merchant posting, reloading, partial sales, customs and net receipts agree with preview',()=>{
  const {C,ship,capital,balance,bind}=commercial();
  capital(20000);
  const port=ship.asset.location, offer=C.merchantOffer(port);
  const buy=C.tradeQuote(port,offer.id,'merchant');
  C.buyCargo(offer.id,1,true);
  assert.equal(balance(),20000-buy.unit);
  assert.equal(C.merchantOffer(port).loads,offer.loads-1);
  C.buyCargo('consumer',2);
  bind();
  ship.asset.location='Dyvers';
  ship.tradeMiles=350;
  bind();
  const lot=C.getCurrentManifest().cargo[0];
  const sale=()=>C.tradeQuote('Dyvers','consumer','sell',lot);
  const q=sale(),before=balance();
  C.sellCargo(lot.id,1);
  assert.equal(balance()-before,q.unit-Math.round(q.unit*.07));
  bind();
  assert.deepEqual(sale(),q);
  assert.equal(C.getCurrentManifest().cargo[0].loads,1);
  assert.deepEqual(ship.economy.transactions.find(t=>t.category==='cargo_sale').meta.eventMeta.checks,q.notes);
});

function contractShip(){
  const s=commercial();
  s.ship.setup.ship='sloop';
  s.ctx.GCCVoyage.state.routeLegs=[{from:'Verbobonc',to:'Dyvers',distance:330},{from:'Dyvers',to:'Leukish',distance:840}];
  s.arrive=(port,distanceCovered,idx)=>{
    const v=s.ctx.GCCVoyage.state.voyage??={legs:s.ctx.GCCVoyage.state.routeLegs,shipId:'sloop'};
    Object.assign(v,{location:{port},distanceCovered,currentLegIdx:idx,finished:idx===2});
    return v;
  };
  return s;
}
test('Guild goods reserve space without purchase and only net commission reaches the ship',()=>{
  const {C,capital,balance,ship,bind,arrive}=contractShip();
  capital(5000);
  const id=C.book('consignment','Leukish',16);
  bind();
  assert.equal(balance(),5000);
  assert.equal(C.getCurrentManifest().cargo.length,0);
  assert.throws(()=>C.buyCargo('consumer',1),/hold space/);
  assert.throws(()=>C.sellCargo(id,1),/lot not found/);
  assert.throws(()=>C.book('consignment','Leukish',1));
  arrive('Dyvers',330,1);
  assert.throws(()=>C.finishContract(id),/Deliver/);
  assert.throws(()=>C.finishContract(id,true),/Cancellation/);
  const v=arrive('Leukish',1170,2);
  assert.equal(C.contractsDue('Leukish'),1);
  C.finishContract(id);
  const r=v.contractLog[0];
  assert.equal(r.grossGp,16*r.unitGp);
  assert.equal(balance(),5000+Math.round(r.grossGp*r.rate/100)-r.customsGp);
  assert.equal(C.contractsDue('Leukish'),0);
  assert.equal(ship.economy.manifest.contracts.length,0);
  bind();
  assert.throws(()=>C.finishContract(id));
  assert.match(C.contractReport(v).join(' '),/commission/);
});
test('Passenger demand, fees, cancellation, reservation and delivery at intermediate ports',()=>{
  const {C,balance,bind,arrive}=contractShip();
  const group=C.offers().find(c=>c.kind==='passage'&&c.to==='Dyvers');
  assert.equal(group.fare,20);
  assert.equal(C.offers().find(c=>c.kind==='passage'&&c.to==='Leukish').fare,60);
  assert.throws(()=>C.book('passage','Dyvers',group.max+1));
  const id=C.book('passage','Dyvers',group.max);
  assert.throws(()=>C.book('passage','Dyvers',1));
  C.finishContract(id,true);
  const ticket=C.book('passage','Dyvers',group.max);
  C.book('consignment','Leukish',16);
  bind();
  assert.equal(C.occupancy(C.getCurrentManifest()).aboard,group.max);
  assert.equal(balance(),0);
  arrive('Dyvers',330,1);
  C.finishContract(ticket);
  assert.equal(balance(),20*group.max);
  assert.equal(C.occupancy(C.getCurrentManifest()).aboard,0);
  assert.equal(C.occupancy(C.getCurrentManifest()).reserved,16);
});
test('Exclusive charter, farthest eligible planned destination, full hold, no settlement at sea',()=>{
  const {ship,C,arrive,balance}=contractShip();
  let charter;
  for(let i=0;i<500&&!charter;i++){
    ship.tradeMiles=i;
    charter=C.offers().find(c=>c.kind==='charter'&&c.to==='Leukish');
  }
  assert.equal(charter.fare,960);
  const id=C.book('charter','Leukish',1);
  assert.equal(C.offers().length,0);
  assert.throws(()=>C.buyCargo('consumer',1),/hold space/);
  const v=arrive('',250,0);
  v.location.mode='underway';
  assert.throws(()=>C.finishContract(id));
  arrive('Leukish',1170,2);
  C.finishContract(id);
  assert.equal(balance(),960);
});

// Seafaring, Crew and Supplies. Pool allocations use copper, treasury uses gp.
function articles(){
  const s=setup();
  const {ctx,ship}=s;
  ship.ownerIds=['val','kris'];
  ctx.GCCFleet.ownerName=pc=>pc==='val'?'Val':'Kris';
  const v=ship.voyage=ctx.GCCVoyage.state.voyage={
    captain:'Beldan',crewAboard:20,currentDate:'22 Wealsun 569 CY',finished:true,
    location:{port:'Verbobonc'},finance:{voyageId:'trip'},settlement:{pending:[]},
    roster:{members:[{role:'Captain',name:'Beldan',status:'Aboard'},
      {name:'Lieutenant',role:'Lieutenant',status:'Aboard'},
      {name:'First mate',role:'First mate',status:'Aboard'},
      {name:'Mate',role:'Mate',status:'Aboard'},
      {name:'Other',role:'Lieutenant',status:'Ashore'}]}};
  const post=(category,n,eventMeta={},voyageId='trip')=>s.F.addTransaction({accountType:'venture',accountId:'venture',
    category,amountGp:n,meta:{eventMeta,voyageId,settlementType:'cargo_manifest'}});
  const plan=()=>s.E.division(ship,v,s.F.getState());
  return {...s,v,plan,post};
}
test('Southern Route 367 gp profit reconciles exactly through posting and reload',()=>{
  const {post,ship,v,plan,F,balance,bind}=articles();
  post('capital',4000);post('consignment',1300);post('passage',120);post('port_fee',-1053);
  const p=plan();
  assert.equal(p.profit,367);
  assert.deepEqual([...p.shares].map(r=>r.cp),[9175,9175,9175,1835,367,367,6606]);
  assert.equal(p.shares.reduce((n,r)=>n+r.cp,0),36700);
  const commit=F.prepareShares(ship,v,p);
  assert.equal(balance(),4367);
  commit();
  assert.equal(balance(),4000);
  bind();
  assert.equal(balance(),4000);
  assert.equal(plan().debit,0);
  assert.throws(()=>F.prepareShares(ship,v,p));
  assert.equal(F.getState().transactions.filter(t=>t.category==='profit_shares').length,1);
});
test('prior purchases count on sale, unsold cargo and injections are excluded, advances reduce payout',()=>{
  const {post,plan}=articles();
  post('capital',1000);post('cargo_purchase',-200,{},'prior');post('cargo_purchase',-100);
  post('cargo_sale',300,{purchaseUnitGp:100,loads:2});
  post('distribution',-20);post('wages',-10);post('repair',-10);
  const p=plan();
  assert.equal(p.profit,80);assert.equal(p.debit,60);
  assert.equal(p.shares[0].cp,1000);
  assert.equal(p.shares[2].cp,2000);
});
test('no automatic shares for losses, outstanding fees, pending settlements, sunk or aborted voyages',()=>{
  const {v,post,plan}=articles();
  post('capital',900);post('repair',-120);
  assert.equal(plan().debit,0);assert.equal(plan().profit,-120);
  post('passage',200);
  v.finished=false;assert.equal(plan().debit,0);
  v.finished=true;v.shipSank=true;assert.equal(plan().debit,0);
  v.shipSank=false;v.portCall={fees:{queued:false}};assert.equal(plan().debit,0);
  v.portCall.fees.queued=true;v.settlement.pending=[{status:'pending'}];assert.equal(plan().debit,0);
  v.settlement.pending=[];assert.equal(plan().debit,80);
});
test('cash shortages, missing owners, roster limits and indivisible pennies',()=>{
  const {v,ship,post,plan}=articles();
  post('passage',1);post('cargo_purchase',-1);assert.equal(plan().debit,0);
  post('capital',1);ship.ownerIds=[];assert.equal(plan().debit,0);
  ship.ownerIds=['c','b','a'];v.roster.members=Array(6).fill({role:'Lieutenant',status:'Aboard'});
  assert.equal(plan().debit,0);
  delete v.roster;
  assert.deepEqual([...plan().shares].map(s=>s.cp),[17,17,16,25,25]);
});
