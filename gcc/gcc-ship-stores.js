// Voyage V7. A ration is food and water for one hand for one sailing day.
// Finance posts whole gp. Keep the fractional payroll in thirtieths until earned.
(function(root){
  'use strict';
  function check(n,max=1000000){
    if(!Number.isSafeInteger(n)||n<0||n>max)throw Error('Enter a whole number from 0 to '+max+'.');
    return n;
  }
  function days(v){
    return v.crewAboard ? Math.floor(v.stores.rations/v.crewAboard) : 0;
  }
  function shortage(v){
    return !!v.stores && v.stores.rations<v.crewAboard;
  }
  function charge(v){
    if(!v.stores)return;
    if(shortage(v))throw Error('Insufficient provisions.');
    const {rations,rate,earned}=v.stores;
    return {...v.stores,rations:rations-v.crewAboard,earned:earned+rate*v.crewAboard};
  }
  function change(v,{required,hire,load,rate,cost,rescue}){
    if(v.pendingEncounter||v.shipSank)throw Error('Resolve the encounter or loss first.');
    const port=!!v.location?.port;
    if(!port&&!rescue)throw Error('Confirm the transfer at sea.');
    const crewRequired=v.crewRequired||check(required,10000);
    if(!crewRequired)throw Error('Enter a full crew.');
    const aboard=v.crewRequired?v.crewAboard:Math.max(0,crewRequired-(v.crewLost||0));
    check(hire,crewRequired-aboard);
    check(load);check(cost);check(rate,10000);
    if(cost&&!load&&!hire)throw Error('Enter supplies or crew for this expense.');
    const stores={rate,earned:v.stores?.earned||0,rations:check((v.stores?.rations||0)+load,100000000)};
    return {crewRequired,crewAboard:aboard+hire,stores};
  }
  function payroll(v,add){
    if(!v.stores)return;
    const amountGp=Math.floor(v.stores.earned/30);
    if(!amountGp)return;
    const bill={category:'wages',eventType:'crew_pay',amountGp,memo:'Crew pay through day '+v.dayNumber,day:v.dayNumber,date:v.currentDate,port:v.location?.port||'Underway'};
    const old=v.settlement.pending.find(a=>a.status==='pending'&&a.eventType==='crew_pay');
    if(old)Object.assign(old,bill);
    else add(bill);
  }
  // Retain individual estimates, allowing for makeshift repairs and unquoted damage.
  function reconcile(v,add,quote){
    if(v.shipSank)return;
    let gap=v.hullMax-v.hullCurrent;
    const pending=v.settlement.pending.filter(a=>a.category==='repair'&&a.status==='pending');
    for(const item of pending){
      if(!item.restoreHullAllowed||!item.hullDamage)continue;
      if(!gap){item.status='superseded';continue;}
      if(item.hullDamage>gap){
        item.hullDamage=gap;
        item.amountGp=quote(gap,v);
        item.memo='Remaining hull damage after makeshift repairs';
      }
      gap-=item.hullDamage;
    }
    if(gap>0)add({category:'repair',hullDamage:gap,memo:'Outstanding hull repairs'});
    for(const [flag,amountGp,memo] of [['brokenMast',300,'Replace broken mast'],['leaking',200,'Refit leaking beams']]){
      if(v[flag]&&!pending.some(a=>a.meta?.[flag]))add({category:'repair',amountGp,memo,meta:{[flag]:true}});
    }
  }
  root.GCCShipStores={days,shortage,charge,change,payroll,reconcile};
})(globalThis);
