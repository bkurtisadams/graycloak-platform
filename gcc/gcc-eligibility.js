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
    const health=GHHealth.state(sheet,actor,minute);
    if(health.dead)return 'dead';
    if(health.out)return 'unconscious';
    return condition(actor,minute)||(health.recovering?'recovering':'');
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
