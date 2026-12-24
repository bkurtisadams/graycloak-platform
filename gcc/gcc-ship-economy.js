// Voyage V8. The campaign checkpoint owns one ship's books. Never copy
// unrelated characters, account links, demo balances or other ships.
(function(root){
  'use strict';
  const keyFor=asset=>'asset:'+asset.id;
  function snapshot(asset,finance,cargo){
    const id=asset.linkedVentureId;
    const venture=finance.ventures.find(v=>v.id===id);
    if(!venture)throw Error('Missing ship treasury.');
    const transactions=finance.transactions.filter(t=>t.accountType==='venture' && t.accountId===id);
    const manifest=cargo.manifests[keyFor(asset)]||null;
    return {version:1,assetId:asset.id,ventureId:id,treasuryGp:venture.treasuryGp,
      transactions,manifest,purchases:cargo.purchases||{}};
  }
  function validate(asset,e){
    if(!e)return;
    if(e.version!==1 || e.assetId!==asset.id || !e.ventureId || e.ventureId!==asset.linkedVentureId ||
      !Number.isSafeInteger(e.treasuryGp) || !Array.isArray(e.transactions) ||
      e.transactions.some(t=>t.accountType!=='venture'||t.accountId!==e.ventureId||!Number.isSafeInteger(t.amountGp)) ||
      (e.manifest && (e.manifest.id!==keyFor(asset)||e.manifest.assetId!==asset.id||!Array.isArray(e.manifest.cargo))) ||
      !e.purchases || Object.values(e.purchases).some(n=>!Number.isSafeInteger(n)||n<0))
      throw Error('Invalid ship accounts. Check the campaign save before continuing.');
  }
  function legacy(asset,scope){
    if(!scope)return;
    const f=JSON.parse(localStorage.getItem('gcc.finance.v1'+scope)||'null');
    if(!f?.assets?.some(a=>a.id===asset.id && a.linkedVentureId===asset.linkedVentureId))return;
    const c=JSON.parse(localStorage.getItem('gcc.voyage.cargo.v1'+scope)||'null')||{manifests:{}};
    const e=snapshot(asset,f,c);
    if(!e.treasuryGp&&!e.transactions.length&&!e.manifest?.cargo.length&&!e.manifest)return;
    // V7 stock was shared across the browser. Rebuild only this venture's purchases.
    e.purchases={};
    for(const t of e.transactions){
      const m=t.meta;
      if(m?.assetId!==asset.id||m.eventType!=='cargo_purchase'||!m.eventMeta?.loads)continue;
      const k=JSON.stringify([t.gameDate,m.port,m.eventMeta.cargoId]);
      e.purchases[k]=(e.purchases[k]||0)+m.eventMeta.loads;
    }
    validate(asset,e);
    return e;
  }
  function ready(){
    if(!root.GCCFleet?.active)return;
    if(root.GCCFleet.blocked()||root.GCCVoyage?.advancing||root.GCCVoyage?.state.voyage?.pendingEncounter)
      throw Error('Finish the current day, encounter or ship reload first.');
  }
  function date(ship){
    if(ship.voyage?.currentDate)return ship.voyage.currentDate;
    // A future booking must not advance today's stock or treasury dates.
    if(root.GCCVoyageMMO?.sessionTime){
      try{
        const c=root.GCCVoyageMMO.sessionTime(ship);
        return c.day+' '+root.GHWeatherTables.months[c.month].name+' '+c.year+' CY';
      }catch{} // Offline records retain their stored date.
    }
    const s=ship.setup||{};
    const month=root.GCCWeather?.MONTHS?.[Number(s.smonth)] || root.GHWeatherTables?.months?.[Number(s.smonth)]?.name;
    return (s.sday||1)+' '+(month||'Needfest')+' '+(s.syear||576)+' CY';
  }
  function checkSupply(before,after,others){
    for(const [key,count] of Object.entries(after)){
      if(count<=(before[key]||0))continue;
      const [,port,type]=JSON.parse(key);
      if(count+(others[key]||0)>root.GCCVoyageCargo.supply(port,type))
        throw Object.assign(Error('Port stock changed. Reload this ship before trading.'),{code:'ship-conflict'});
    }
  }
  // Seafaring p. 14. Ship books use whole gp. Apportion the single debit
  // in copper so a 1 gp profit can still pay every tier exactly.
  function coins(cp){
    const parts=[Math.floor(cp/100)+' gp'];
    if(cp%100)parts.push((cp%100)+' cp');
    return parts.join(' ');
  }
  function division(ship,v,fs){
    const id=v?.finance?.voyageId;
    const account=ship.asset.linkedVentureId;
    const before=fs.ventures.find(a=>a.id===account)?.treasuryGp??0;
    const rows=fs.transactions.filter(t=>id&&t.accountId===account&&t.accountType==='venture'&&t.meta?.voyageId===id);
    let profit=0,advances=0,basis=0;
    const issues=[];
    for(const t of rows){
      if(t.category==='profit_shares'){issues.push('Shares already posted.');continue;}
      if(t.category==='distribution'){advances-=t.amountGp;continue;}
      if(['capital','cargo_purchase','transfer'].includes(t.category))continue;
      if(t.category==='cargo_sale'){
        const m=t.meta.eventMeta||{};
        const cost=Number.isSafeInteger(m.profitGp)?t.amountGp-m.profitGp:m.purchaseUnitGp*m.loads;
        if(!Number.isSafeInteger(cost)||cost<0){issues.push('Review missing cargo costs.');continue;}
        basis+=cost;
        profit-=cost;
      }
      profit+=t.amountGp;
    }
    // A loss is borne by the venture. It has already reduced the books.
    const lines=['Realized voyage result · '+profit+' gp'];
    if(basis)lines.push('Includes '+basis+' gp cost of goods sold. Unsold goods remain in inventory.');
    const result={id,profit,basis,advances,before,after:before,debit:0,lines,shares:[]};
    if(profit<=0){
      lines.push(profit<0?'Owners bear the loss. No shares paid.':'No profit to divide.');
      return result;
    }
    const owners=[...new Set(ship.ownerIds||[])].sort();
    const members=v.roster?.members||[];
    const officers=members.filter(o=>o.status==='Aboard'&&['Lieutenant','First mate','Mate'].includes(o.role));
    const rate=o=>o.role==='Lieutenant'?5:1;
    const crewRate=25-officers.reduce((n,o)=>n+rate(o),0);
    if(!Number.isSafeInteger(profit*100))issues.push('Amount exceeds safe coin precision.');
    if(!owners.length)issues.push('No named PC owners.');
    if(crewRate<0)issues.push('Officer shares exceed the crew allotment.');
    if(!v.finished||v.shipSank||v.returning||v.endedAtPort&&v.endedAtPort!==v.legs?.at(-1)?.to)
      issues.push('Automatic shares require a completed route.');
    if(v.portCall?.fees&&!v.portCall.fees.queued)issues.push('Queue the final harbor fees.');
    if(v.settlement?.pending?.some(p=>p.status==='pending')||v.stores?.earned>=30)issues.push('Post all pending bills and wages.');
    if(advances<0||advances*2>profit)issues.push('Review owner advances against the 50% share.');
    if(profit-advances>before)issues.push('Insufficient cash. Sell cargo or fund the treasury.');
    if(issues.length){
      lines.push('No automatic distribution. '+issues.join(' '));
      return result;
    }
    const add=(role,name,cp,pc='')=>result.shares.push({role,name,cp,pc});
    const ownerCp=profit*50-advances*100;
    lines.push('Owners · 50% · '+coins(profit*50)+(advances?' less '+advances+' gp already paid':''));
    owners.forEach((pc,i)=>{
      const cp=Math.floor(ownerCp/owners.length)+Number(i<ownerCp%owners.length);
      const name=ship.ownerNames?.find(x=>x.id===pc)?.name||root.GCCFleet?.ownerName?.(pc)||pc;
      add('Owner',name,cp,pc);
      lines.push(name+' · '+coins(cp));
    });
    add('Captain',v.captain||'Captain',profit*25);
    lines.push('Captain · '+(v.captain||'Unnamed')+' · 25% · '+coins(profit*25));
    for(const o of officers){
      add(o.role,o.name,profit*rate(o));
      lines.push(o.role+' · '+o.name+' · '+rate(o)+'% · '+coins(profit*rate(o)));
    }
    const crewCp=profit*crewRate,hands=Number(v.crewAboard)||0;
    add('Crew','Crew pool',crewCp);
    lines.push('Crew pool · '+crewRate+'% · '+coins(crewCp));
    if(hands>0)lines.push(hands+' hands · '+coins(Math.floor(crewCp/hands))+' each'+
      (crewCp%hands?' plus 1 cp each for the first '+crewCp%hands+' on the roll':''));
    result.debit=profit-advances;
    result.after=before-result.debit;
    lines.push('Treasury · '+before+' gp before shares · '+result.after+' gp after');
    return result;
  }
  root.GCCShipEconomy={division,snapshot,validate,legacy,ready,date,checkSupply};
})(globalThis);
