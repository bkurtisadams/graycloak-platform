// Absolute campaign minutes. Each activity owns (start, end], including midnight.
(function(){
  const schedules={
    osric:[[540,'morning','am'],[900,'noon','pm'],[1380,'night','night']],
    dmg:[[0,'midnight'],[240,'predawn'],[540,'morning'],[780,'noon'],[1080,'evening'],[1320,'night']]
  };
  function *between(start,end,mode){
    if(!Number.isFinite(start)||!Number.isFinite(end))return;
    for(let day=Math.floor(start/1440);day<=Math.floor(end/1440);day++){
      for(const [minute,slot,half] of schedules[mode]){
        const abs=day*1440+minute;
        if(abs>start&&abs<=end)yield {abs,slot,half};
      }
    }
  }
  function read(key){
    let rows;try{rows=JSON.parse((globalThis.GHSave||localStorage).getItem(key)||'[]')}catch(e){if(e instanceof SyntaxError)return [];throw e;}
    return Array.isArray(rows)?rows.filter(x=>Number.isFinite(x?.abs)):[];
  }
  function merge(key,remote){
    if(!Array.isArray(remote)||!remote.length)return;
    const byTime=new Map();
    for(const row of [...read(key),...remote])if(Number.isFinite(row?.abs))byTime.set(row.abs,row);
    const rows=[...byTime.values()].sort((a,b)=>a.abs-b.abs).slice(-96);
    (globalThis.GHSave||localStorage).setItem(key,JSON.stringify(rows));
  }
  function check(config,event,ctx,activity){
    const {key,mode}=config,{slot,abs}=event;
    const entries=read(key);
    if(entries.some(x=>x.abs===abs))return null;
    const hit=config.retry?.abs===abs?config.retry.hit:GCCEncounters.check({...ctx,timeOfDay:slot},{play:true,airborne:activity==="flight",onRoad:!!ctx.onRoad,schedule:mode});
    if(hit.noCheck)return null;
    const roll=hit.occurs && typeof hit.occurs==='object'?hit.occurs:hit;
    entries.push({abs,slot,mode,activity,terrain:ctx.dmgTerrain,die:roll.die||0,roll:roll.roll||0,
      encounterId:hit.encounterId||null,monster:hit.monster?.name||hit.monster||null});
    try{(globalThis.GHSave||localStorage).setItem(key,JSON.stringify(entries.slice(-96)));}
    catch(e){
      config.retry={abs,hit};
      if(e.name!=='QuotaExceededError'||entries.length<=24)throw e;
      (globalThis.GHSave||localStorage).setItem(key,JSON.stringify(entries.slice(-24)));
    }
    delete config.retry;
    return hit;
  }
  function payload(result){
    const mm=result.mmStats||{};
    return {encounterId:result.encounterId,countRule:result.countRule,lair:result.lair,
      surprise:result.surprise,distance:result.distance,reaction:result.reaction,
      stagedAt:Date.now(),monster:result.monster,osricId:result.osricId||null,
      number:result.numberRolled||null,numberSource:result.numberSource||null,numberFormula:result.numberFormula||null,
      mm:Object.fromEntries(['name','armorClass','hitDice','attacks','damage','move','size','intelligence','lairProbability','numberAppearing'].map(k=>[k,mm[k]]))};
  }
  // Rebuild the remaining arrival times, leaving completed cells untouched.
  function delay(j,spent){
    if(j.sub.flight)return GHFlight.delay(j,spent);
    const s=j.sub,times=s.times||s.arrivals,old=times.slice(),index=s.i||0;
    let at=j.cursor+spent;
    if(s.spans?.[index+1]?.length && window.GHWild){
      for(let i=index+1;i<times.length;i++){
        let work=s.spans[i].reduce((n,x)=>n+Math.max(0,x.end-Math.max(j.cursor,x.start))*x.rate,0);
        const rows=[];
        while(work>0){
          const min=at%1440;
          if(min<480){at+=480-min;continue;}
          if(min>=1180||min+Math.min(360,work)>1200){at+=1440-min+480;continue;}
          const part=GHWild.walk(s.cells[i-1],at,Math.min(at+360,at-min+1200),work,!!s.riding);
          rows.push(...part.spans);at=part.at;work=part.left;
        }
        s.spans[i]=rows;times[i]=at;
      }
      s.endAbs=at;j.cursor+=spent;return;
    }
    for(let i=index+1;i<times.length;i++){
      const left=Math.max(0,old[i]-Math.max(j.cursor,old[i-1]));
      const cost=Math.max(1,Math.round((s.T[i]-s.T[i-1])*720));
      let duration=Math.min(cost,left);
      while(duration>0){
        const min=at%1440;
        if(min<480){at+=480-min;continue;}
        if(min>=1180||min+Math.min(360,duration)>1200){at+=1440-min+480;continue;}
        const step=Math.min(duration,360);
        at+=step;duration-=step;
      }
      times[i]=at;
    }
    s.endAbs=times.length>1?at:s.endAbs+spent;
    j.cursor+=spent;
  }
  window.GHClock={between,check,read,merge,payload,delay};
})();
