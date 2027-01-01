// Campaign minutes stay numeric in clocks, saves, travel plans and encounter checks.
globalThis.GHTime = (()=>{
  // Needfest occupies days 0–6. Fireseek 1 follows on day 7.
  const start=Object.freeze({year:570,doy:7,min:17*60});
  function absolute(k){
    if(!Number.isInteger(k?.year)||k.year<1||!Number.isInteger(k.doy)||k.doy<0||k.doy>=364||
       !Number.isInteger(k.min)||k.min<0||k.min>=1440)return null;
    return (k.year*364+k.doy)*1440+k.min;
  }
  const startAbs=absolute(start);
  function parts(at){
    if(!Number.isSafeInteger(at)||at<364*1440)throw Error('Invalid campaign minute');
    const d=Math.floor(at/1440);
    return {year:Math.floor(d/364),doy:d%364,min:at%1440};
  }
  function read(id){
    const raw=GHSave.getItem(ADNDWhere.clockKey(id));
    if(!raw)return null;
    const k=JSON.parse(raw);
    if(k===null)return null;
    // Older sheets can serialize numeric clock fields as text.
    for(const key of ['year','doy','min'])
      if(typeof k[key]==='string'&&/^\d+$/.test(k[key]))k[key]=Number(k[key]);
    if(absolute(k)===null)throw Error('Invalid saved character clock. Check the save before travelling.');
    return k;
  }
  // Only committed observations count. Future deadlines never set the clock.
  function observed(id,k){
    const floor=globalThis.GHEffects?.lastMinute?.(String(id))||0;
    const saved=absolute(k);
    return floor>=364*1440?Math.max(floor,saved??0):saved;
  }
  // The starting date is a fallback, never a lower bound for old campaigns.
  function latest(ids){
    let at=null;
    for(const id of ids){
      const n=observed(id,read(id));
      if(n!==null&&(at===null||n>at))at=n;
    }
    return at??startAbs;
  }
  // Check only committed clocks. Payment actions may stage a clock and roll it back.
  function settled(ids,at,effectIds=ids){
    if(!Number.isSafeInteger(at)||!ids.length)return;
    globalThis.GHMarch?.close(at,ids);
    globalThis.GHEffects?.advance(effectIds,at);
  }
  function saved(id){
    const k=read(id),at=observed(id,k);
    if(at!==absolute(k))GHSave.setItem(ADNDWhere.clockKey(id),JSON.stringify({...k,...parts(at)}));
    // Use travelling companions only for effects. March has its own group logic.
    const owners=[String(id)];
    if(globalThis.GHEffects)owners.push(...ADNDWhere.company(id));
    settled([String(id)],at,owners);
  }
  function sync(ids,at=null,minimum=null){
    const rows=[...new Set(ids)].map(id=>[id,read(id)]);
    const requested=at;
    let departure=null;
    for(const [id,k] of rows){
      const n=observed(id,k);
      if(n!==null&&(departure===null||n>departure))departure=n;
      if(n!==null&&(at===null||n>at))at=n;
    }
    // Restoring a saved minute is not a new leg of wilderness travel.
    if(minimum!==null&&minimum>0&&(at===null||minimum>at))at=minimum;
    at??=startAbs;
    const clock=parts(at);
    // Only explicit map advances spend fuel. Aligning older party clocks is free.
    if(requested!==null&&requested>departure)globalThis.GHTravelLights?.advance(rows.map(([id])=>id),departure,requested);
    for(const [id,k] of rows){
      if(absolute(k)===at){
        const raw=JSON.parse(GHSave.getItem(ADNDWhere.clockKey(id)));
        if(['year','doy','min'].every(key=>raw[key]===k[key]))continue;
      }
      GHSave.setItem(ADNDWhere.clockKey(id),JSON.stringify({...k,...clock}));
    }
    // Also reconcile a pre-PT9.8.2 save whose clock passed midnight already.
    settled(rows.map(([id])=>String(id)),at);
    return at;
  }
  return Object.freeze({start,startAbs,absolute,parts,read,latest,sync,saved,
  format(minutes) {
    if (!Number.isFinite(minutes)) return '—';
    const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
    return (Math.floor(m / 60) % 12 || 12) + ':' + String(m % 60).padStart(2,'0') + (m < 720 ? ' AM' : ' PM');
  }
});
})();
