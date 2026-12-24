// V6. The ship owns a separate clock. Read world services, never move the party.
(function(root){
  'use strict';
  const sea=root.GCCSeafaring;
  const classes={sloop:'merchant_small',cog:'merchant_small',caravel:'merchant_small',sailing_ship:'merchant_small',
    galley_large:'galley_large',galley_war:'galley_large',sailing_boat:'small_boat',
    keelboat:'barge_small',longship:'warship',merchantman:'merchant_large',dromond:'galley_large',
    rowboat:'small_boat',outrigger:'small_boat'};
  function profile(id,speed,crew=20){
    const template=sea.SHIP_TEMPLATES.find(t=>t.id===id);
    if(!template||!classes[id])throw Error('Select a ship type in Setup.');
    if(id==='sloop')return {vessel:classes[id],scale:1,oars:true,watch:sea.sloopWatch(crew)};
    return {vessel:classes[id],scale:Number(speed||template.dailySail)/template.dailySail,oars:template.dailyOar>0};
  }
  const date=c=>({year:c.year,monthIdx:c.month,day:c.day});
  const calendar=d=>({year:d.year,month:d.monthIdx,day:d.day});
  function advance(c,n){return calendar(ghDateAdd(date(c),n));}
  function stamp(c,minute=480){return GHLandWeather.dateNumber(date(c))*1440+minute;}
  function timeValue(at){return [Math.floor(at%1440/60),at%60].map(n=>String(n).padStart(2,'0')).join(':');}
  function validMinute(at){return Number.isSafeInteger(at)&&at>=364*1440&&at<1000*364*1440;}
  function portTime(ship){
    // A live world clock supersedes an old launch URL. The session's
    // map fallback is a sample date, so try the scene handoff before it.
    const live=root.GHWild?.currentClock?.();
    const linked=Number(new URLSearchParams(root.location?.search||'').get('voyageAt'));
    const at=validMinute(live)?live:validMinute(linked)?linked:root.GCCSession?.minute?.();
    if(!validMinute(at))throw Error('The MMO clock is unavailable. Open the map from the campaign.');
    const available=ship?.availableAt;
    return validMinute(available)?Math.max(at,available):at;
  }
  function sessionTime(ship){
    const at=portTime(ship);
    return {...calendar(ghDateFromAbs(at).date),time:timeValue(at)};
  }
  function route(a,b,p){
    if(!a||!b)return null;
    const path=findShipPath(a,b,p.vessel);
    if(!path||path.length<2)return null;
    for(let i=1;i<path.length;i++)if(!shipStepAt(path,i,p.vessel).miles)return null;
    return path;
  }
  // Preserve a partially crossed edge when the captain turns back.
  function returnCourse(v){
    const leg=v.legs[v.currentLegIdx],distance=v.milesOnLeg;
    if(!leg?.path?.length||!distance||v.returning)return null;
    const span=leg.distance/(leg.path.length-1),count=Math.ceil(distance/span-1e-9);
    const path=leg.path.slice(0,count+1);
    const mark='Turnaround';
    const out={...leg,path,to:mark,distance,cumDist:v.distanceCovered};
    const back={from:mark,to:leg.from,waterType:leg.waterType,path:path.slice().reverse(),
      distance,distanceSource:'manual',span,cumDist:v.distanceCovered+distance};
    return {out,back};
  }
  function edgeIndex(leg,miles){
    const n=leg.path.length-1,span=leg.span||leg.distance/n;
    return Math.min(n-1,Math.max(0,n-Math.ceil((leg.distance-miles)/span-1e-9)));
  }
  function passage(leg,p){
    if(!leg?.path?.length||leg.path.length<2||!(leg.distance>0))throw Error('The ship needs a connected water route.');
    const span=leg.span||leg.distance/(leg.path.length-1);
    const steps=leg.path.slice(1).map((_,k)=>{
      const s=shipStepAt(leg.path,k+1,p.vessel);
      if(!s.miles)throw Error('This vessel cannot navigate the saved course. Check its water connections.');
      const oar=p.oars?sea.shipMilesPerDay(p.vessel,s.water,'oared'):0;
      const base=p.watch?.base??s.base*p.scale;
      const delta=p.watch?s.delta*p.watch.hours/8:s.delta;
      return {...s,currentMph:s.delta/8,base,delta,oar:p.watch?.oar??(oar||0),end:leg.distance-(leg.path.length-2-k)*span};
    });
    const index=at=>edgeIndex(leg,at);
    function forecast(at=0,condition=1){
      const reaches=[];
      let duration=0;
      for(const s of steps){
        const miles=Math.max(0,s.end-Math.max(at,s.end-span));
        if(!miles)continue;
        // The daily engine rounds when a condition modifier applies.
        const adjusted=condition===1?s.base:Math.round(s.base*condition);
        const rate=adjusted>0?Math.max(1,Math.min(adjusted,p.watch?.limit??Infinity)+s.delta):0;
        if(!rate)return {days:null,reaches:[]};
        const last=reaches.at(-1);
        if(last && last.water===s.water && last.base===s.base && last.delta===s.delta &&
            last.riverName===s.riverName)last.miles+=miles;
        else reaches.push({water:s.water,riverName:s.riverName,base:s.base,adjusted,delta:s.delta,rate,miles});
        duration+=miles/rate;
      }
      return {days:Math.ceil(duration-1e-9),reaches};
    }
    function estimate(at=0,condition=1){return forecast(at,condition).days;}
    // Spend the unused fraction of the day at each new hex's rate. The
    // simulator already applied weather, navigation and condition to speed.
    function progress(at,speed,rowed,events,adjust,dayFraction=1){
      const first=steps[index(at)],nominal=rowed?first.oar:first.base;
      if(!(nominal>0)||!(speed>0))return 0;
      const factor=speed/nominal;
      let remaining=dayFraction,position=at,prior;
      for(let i=index(at);i<steps.length && remaining>1e-9;i++){
        const s=steps[i],base=rowed?s.oar:s.base;
        if(!base)break;
        const throughWater=adjust?adjust(base):base*factor;
        if(!(throughWater>0))break;
        const rate=Math.max(1,throughWater+s.delta);
        if(s.delta && prior!==s.delta)events.push({type:'current',text:(s.riverName||'River')+' · '+(s.delta>0?'+':'')+s.delta+' mi/day on this reach.'});
        prior=s.delta;
        const miles=Math.max(0,Math.min(s.end-position,rate*remaining));
        position+=miles;
        remaining-=miles/rate;
      }
      return Math.min(leg.distance-at,Math.round((position-at)*1000)/1000);
    }
    function at(miles){
      const i=index(miles),s=steps[i];
      const waterType=s.water==='sea'?(leg.waterType==='openWater'?'openWater':'coastal'):
        s.water==='lake'?'lake':'river';
      return {...s,nextHex:leg.path[i+1],hex:leg.path[i+(leg.span && miles===0 && leg.span>steps[0].end+1e-9?1:0)],waterType,progress};
    }
    return {at,estimate,forecast};
  }
  const precipitation={'fog-heavy':'heavy-fog','fog-light':'fog',mist:'fog','rainstorm-light':'rain',
    'rainstorm-heavy':'rain-storm',thunderstorm:'rain-storm',monsoon:'rain-storm','blizzard-heavy':'blizzard',
    'snowstorm-heavy':'snowstorm','snowstorm-light':'snowstorm','sleet-storm':'sleet-hail',hailstorm:'sleet-hail',
    'sun-shower':'rain','rain-forest-downpour':'rain',tornado:'waterspout'};
  function climate(h){
    const center=root.GCCSubhexData?.parentCenterAxial?.(h.col,h.row);
    if(center)return GHClimate.at(center);
    const lm=root.GCCLandmarks?.getByHex(h.col,h.row);
    return GHClimate.resolve({...h,terrain:getHexTerrain(h.col,h.row),site:lm?.name,elevation:lm?.elevation});
  }
  function observe(h,c,minute=480){
    const at=stamp(c,minute),ctx=climate(h);
    const w=GHLandWeather.getForDay({...ctx,date:date(c),campaign:GCCSession.campaign(),minute:at});
    if(!Number.isFinite(w.wind?.speed))throw Error('MMO wind is unavailable.');
    const force=GCCWeather.windForceFromSpeed(w.wind.speed),type=w.active?.type||'none';
    return {source:'GHLandWeather',at,region:ctx.region,hex:hexIdStr(h.col,h.row),sky:w.sky,
      summary:w.summary,wind:{...w.wind,force:force.label,forceKey:force.key},
      precipitation:{key:precipitation[type]||type,type:type.replaceAll('-',' '),event:type},
      temperature:w.fixed==null?w.temperature:{low:w.fixed,high:w.fixed}};
  }
  function sailingWeather(h,c,minute){
    const w=observe(h,c,minute);
    // Storm drift is a ship-specific consequence. Never roll it in a preview.
    return {...w,voyageEffects:GCCWeather.deriveVoyageEffects(w,{})};
  }
  root.GCCVoyageMMO={edgeIndex,returnCourse,classes,profile,route,passage,advance,stamp,timeValue,sessionTime,portTime,observe,sailingWeather};
})(globalThis);
