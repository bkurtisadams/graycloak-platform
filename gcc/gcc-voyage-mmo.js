// V6. The ship owns a separate clock. Read world services, never move the party.
(function(root){
  'use strict';
  const sea=root.GCCSeafaring;
  const classes={cog:'merchant_small',caravel:'merchant_small',sailing_ship:'merchant_small',
    galley_large:'galley_large',galley_war:'galley_large',sailing_boat:'small_boat',
    keelboat:'barge_small',longship:'warship',merchantman:'merchant_large',dromond:'galley_large',
    rowboat:'small_boat',outrigger:'small_boat'};
  function profile(id,speed){
    const template=sea.SHIP_TEMPLATES.find(t=>t.id===id);
    if(!template||!classes[id])throw Error('Select a ship type in Setup.');
    return {vessel:classes[id],scale:Number(speed||template.dailySail)/template.dailySail,oars:template.dailyOar>0};
  }
  const date=c=>({year:c.year,monthIdx:c.month,day:c.day});
  const calendar=d=>({year:d.year,month:d.monthIdx,day:d.day});
  function advance(c,n){return calendar(ghDateAdd(date(c),n));}
  function stamp(c,minute=480){return GHLandWeather.dateNumber(date(c))*1440+minute;}
  function timeValue(at){return [Math.floor(at%1440/60),at%60].map(n=>String(n).padStart(2,'0')).join(':');}
  function sessionTime(){
    const linked=Number(new URLSearchParams(location.search).get('voyageAt'));
    const at=Number.isSafeInteger(linked)&&linked>0&&linked<1000*364*1440?linked:root.GCCSession.minute();
    if(!Number.isSafeInteger(at)||at<0)throw Error('The MMO clock is unavailable.');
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
      return {...s,base:s.base*p.scale,oar:oar||0,end:leg.distance-(leg.path.length-2-k)*span};
    });
    const index=at=>edgeIndex(leg,at);
    function estimate(at=0,condition=1){
      let days=0;
      for(const s of steps){
        const miles=Math.max(0,s.end-Math.max(at,s.end-span));
        days+=miles/Math.max(1,s.base*condition+s.delta);
      }
      return Math.max(1,Math.ceil(days-1e-9));
    }
    // Spend the unused fraction of the day at each new hex's rate. The
    // simulator already applied weather, navigation and condition to speed.
    function progress(at,speed,rowed,events){
      const first=steps[index(at)],nominal=rowed?first.oar:first.base;
      if(!(nominal>0)||!(speed>0))return 0;
      const factor=speed/nominal;
      let remaining=1,position=at,prior;
      for(let i=index(at);i<steps.length && remaining>1e-9;i++){
        const s=steps[i],base=rowed?s.oar:s.base;
        if(!base)break;
        const rate=Math.max(1,base*factor+s.delta);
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
      return {...s,hex:leg.path[i+(leg.span && miles===0 && leg.span>steps[0].end+1e-9?1:0)],waterType,progress};
    }
    return {at,estimate};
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
  root.GCCVoyageMMO={edgeIndex,returnCourse,classes,profile,route,passage,advance,stamp,timeValue,sessionTime,observe,sailingWeather};
})(globalThis);
