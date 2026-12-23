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
  root.GCCShipEconomy={snapshot,validate,legacy,ready,date,checkSupply};
})(globalThis);
