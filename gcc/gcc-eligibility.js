// EF12. Read existing conditions at the time of the action. Neither a new
// effect clock nor a second copy of a character's health belongs here.
globalThis.GHEligibility=(()=>{
  'use strict';
  function condition(actor,minute){
    const sheet=actor?.ch||actor;
    for(const key of ['petrified','paralysis']){
      if(sheet?.fx?.some(row=>row.k===key&&GHCharacterSpells.enabled(row,minute)))
        return key==='petrified'?'petrified':'paralyzed';
    }
    return '';
  }
  function reason(actor,minute){
    const sheet=actor?.ch||actor;
    if(!sheet)return 'unavailable';
    const hp=Number(sheet.hpCurrent===''||sheet.hpCurrent==null?sheet.hp??sheet.hpMax:sheet.hpCurrent);
    if(actor.dead||sheet.dead||hp<=-10)return 'dead';
    if(actor.ko||hp<=0)return 'unconscious';
    return condition(actor,minute)||
      (minute<(actor.recoverUntil??sheet.recoverUntil??sheet.personalHommlet?.recoverUntil)?'recovering':'');
  }
  function message(actor,minute){
    const why=reason(actor,minute);
    return why?(actor?.name||actor?.characterName||actor?.ch?.characterName||'This character')+' is '+why+' and cannot act.':'';
  }
  // A patient travels only with an actual, able carrier in this manifest.
  function travel(group,minute){
    for(const actor of group){
      const state=actor.personalHommlet;
      if(actor!==group[0]&&state?.carried){
        const carrier=group.find(c=>String(c._id)===String(state.carrierId??group[0]._id));
        if(!carrier||actor===carrier||carrier.personalHommlet?.carried||
            carrier.personalHommlet?.ko||reason(carrier,minute)||carrier._footPace===0)
          return (actor.characterName||'A companion')+' needs an able carrier before travelling.';
        continue;
      }
      const why=message(actor,minute);
      if(why)return why;
      if(state?.ko)return (actor.characterName||'A companion')+' is unconscious.';
    }
    return '';
  }
  return Object.freeze({condition,reason,message,travel});
})();
