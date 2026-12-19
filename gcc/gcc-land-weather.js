// Dragon #68 wilderness weather. Sea voyages retain their seafaring engine.
// Each date has its own random stream. A previously started storm takes priority.
globalThis.GHLandWeather = (() => {
  const {months,terrain,events,chill}=GHWeatherTables;
  const standard=Object.keys(events).filter(k=>events[k].diceRange?.[0]<100)
    .sort((a,b)=>events[a].diceRange[0]-events[b].diceRange[0]);
  const directions=['N','NE','E','SE','S','SW','W','NW'];
  const DAY=1440;
  const cache=new Map();
  function roller(key){
    let s=2166136261;
    for(const c of key)s=Math.imul(s^c.charCodeAt(0),16777619);
    return sides=>{
      s=(s+0x6d2b79f5)|0;
      let x=Math.imul(s^(s>>>15),s|1);
      x^=x+Math.imul(x^(x>>>7),x|61);
      return 1+Math.floor(((x^(x>>>14))>>>0)*sides/4294967296);
    };
  }
  // Stable random fields on a 180-mile lattice. Blend four independent
  // Gaussian samples, normalise variance and map back to uniform dice.
  // This avoids bias toward average rolls between lattice points.
  function fieldRoller(seed,x,y){
    const u=x/6,v=y/6,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const weights=[(1-a)*(1-b),a*(1-b),(1-a)*b,a*b];
    const scale=Math.hypot(...weights);
    const nodes=weights.map((_,k)=>roller(seed+':'+(i+k%2)+','+(j+(k>>1))));
    return sides=>{
      let z=0;
      for(let k=0;k<4;k++){
        const r=nodes[k];
        z+=weights[k]*Math.sqrt(-2*Math.log(r(4294967296)/4294967296))*
          Math.cos(2*Math.PI*r(4294967296)/4294967296);
      }
      z/=scale;
      // Standard normal CDF, absolute error below 8e-8.
      const t=1/(1+0.2316419*Math.abs(z));
      const tail=0.39894228*Math.exp(-z*z/2)*t*(0.319381530+t*(-0.356563782+
        t*(1.781477937+t*(-1.821255978+t*1.330274429))));
      return Math.min(sides,1+Math.floor((z<0?tail:1-tail)*sides));
    };
  }
  function dice(expr,roll){
    const s=String(expr).replace(/\s/g,'').replace(/^½d|^1\/2d/,'0.5*d');
    if(/^\d+(\.\d+)?$/.test(s))return +s;
    const m=s.match(/^(?:([\d.]+)\*)?(\d*)d(\d+)([+-]\d+)?(?:\/(\d+))?$/);
    if(!m)return null;
    let n=0;
    for(let i=0;i<Number(m[2]||1);i++)n+=roll(+m[3]);
    return (n*Number(m[1]||1)+Number(m[4]||0))/Number(m[5]||1);
  }
  function terrainKey(t){
    if(Object.hasOwn(terrain,t))return t;
    if(/mountain|peak/.test(t))return 'mountains';
    if(/hill/.test(t))return 'hills';
    if(/wood|forest/.test(t))return 'forest';
    if(/marsh|swamp/.test(t))return 'swamp';
    if(/water|sea|ocean/.test(t))return 'sea-cold';
    return 'plains';
  }
  function temperature(month,ctx,roll){
    const mod=terrain[ctx.terrain].tempMod;
    const base=month.baseTemp-2*(ctx.latitude-40)-3*ctx.elevation/1000;
    return {high:Math.round(base+(mod.day??mod)+dice(month.highMod,roll)),
      low:Math.round(base+(mod.night??mod)-dice(month.lowMod,roll))};
  }
  function windMod(ctx,roll){
    const mod=terrain[ctx.terrain].windMod;
    if(mod==='altitude')return Math.round(ctx.elevation/1000*5);
    if(mod==='variable')return roll(2)===1?-5:5;
    return mod;
  }
  function windChill(temp,speed){
    if(temp>35||speed<5)return temp;
    const key=Math.max(-20,Math.min(35,Math.round(temp/5)*5));
    return Math.min(temp,chill[Math.min(60,Math.round(speed/5)*5)][key]);
  }
  // Campaign defaults. The calendar uses the seasons in the weather tables.
  // The nearest named region alone is insufficient evidence of a tropical coast.
  function climateAllows(type,t,high,{latitude=40,elevation=0,region='',season}={}){
    const warm=season==='Summer'||season==='Autumn';
    const alpine=t==='mountains'&&elevation>=3000;
    switch(type){
      case 'monsoon':
        return season==='Summer'&&latitude<=23.5&&
          ['Amedio Jungle','Hepmonaland'].includes(region)&&
          ['jungle','forest','swamp','hills','coast-warm'].includes(t);
      case 'hurricane':case 'tropical-storm':
        return warm&&latitude<=23.5&&(t==='sea-warm'||t==='coast-warm')&&region!=='Nyr Dyv';
      case 'sandstorm':case 'dust-storm':return t==='desert'||t==='dust';
      case 'earthquake':case 'volcano':return region==='Hellfurnaces'&&t==='mountains';
      case 'undersea-earthquake':case 'undersea-volcano':case 'tsunami':
        return false; // No mapped offshore fault zones. GM events only.
      case 'rock-avalanche':return alpine;
      case 'snow-avalanche':return alpine&&high<=32;
      case 'blizzard':case 'blizzard-heavy':
        return season==='Winter'||latitude>=50||alpine;
      case 'tornado':return t==='plains'&&high>=65&&(season==='Spring'||season==='Summer');
      default:return true;
    }
  }
  function allowed(type,high,t,ctx){
    if(!events[type]||!climateAllows(type,t,high,ctx))return false;
    const {min,max}=events[type].temperature||{};
    return high>=(min??-Infinity)&&high<=(max??Infinity)&&!events[type].exclude?.includes(t);
  }
  function pick(high,t,roll,ctx){
    for(let i=0;i<100;i++){
      const r=roll(100);
      if(r===100){
        const special=roll(100);
        const event=terrain[t].specials.find(e=>special>=e.range[0]&&special<=e.range[1])?.type;
        if(allowed(event,high,t,ctx))return event;
        continue;
      }
      const k=standard.find(key=>events[key].diceRange[1]>=r);
      if(allowed(k,high,t,ctx))return k;
      // Keep the same precipitation onset on opposite sides of the snow line.
      if(ctx?.spatial&&high<=32&&k.startsWith('rainstorm-')){
        const snow=k.replace('rainstorm-','snowstorm-');
        if(allowed(snow,high,t,ctx))return snow;
        if(allowed('snowstorm-light',high,t,ctx))return 'snowstorm-light';
      }
    }
    return null;
  }
  function next(type,high,t,roll,ctx){
    const i=standard.indexOf(type);
    if(i<0||roll(100)>events[type].chanceContinuing)return null;
    const d=roll(10),step=d===1?-1:d===10?1:0;
    if(step)for(let k=i+step;standard[k];k+=step)
      if(allowed(standard[k],high,t,ctx))return standard[k];
    return allowed(type,high,t,ctx)?type:null;
  }
  function duration(p,roll){
    const [expr,unit]=p.duration.split(' ');
    const n=dice(expr,roll);
    return n===null?null:Math.round(n*({minutes:1,days:DAY,turns:10}[unit||p.durationUnit]||60));
  }
  function dateNumber({year,monthIdx,day}){
    if(!Number.isInteger(year)||!Number.isInteger(monthIdx)||!months[monthIdx]||
      !Number.isInteger(day)||day<1||day>months[monthIdx].days)throw RangeError('Invalid Greyhawk date');
    return year*364+months.slice(0,monthIdx).reduce((a,m)=>a+m.days,0)+day-1;
  }
  function generate(day,ctx,roll,windRoll=roll,timing=roll){
    let index=((day%364)+364)%364;
    let mi=0;
    while(index>=months[mi].days)index-=months[mi++].days;
    const m=months[mi];
    const t=ctx.terrain,mods=terrain[t],temp=temperature(m,ctx,roll);
    const skyRoll=roll(100),sky=skyRoll<=m.skyChances.clear?'Clear':skyRoll<=m.skyChances.partlyCloudy?'Partly cloudy':'Cloudy';
    const climate={...ctx,season:m.season};
    let type=roll(100)<=m.precipChance+mods.precipMod?pick(temp.high,t,roll,climate):null;
    // Keep the module's 70% prevailing chance and the article's seasonal quadrants.
    const dir=windRoll(100)<=70?({Spring:2,Summer:2,Autumn:0,Winter:0}[m.season]+windRoll(2)-1):windRoll(8)-1;
    const baseWind=windRoll(20)-1;
    const delta=windMod(ctx,windRoll);
    const wind={speed:Math.max(0,baseWind+delta),direction:directions[dir]};
    const intervals=[];
    let boundary=day+months[mi].days-index;
    // A generated chain is capped at 31 days. Find the next season, including year wrap.
    let j=(mi+1)%months.length;
    while(j!==mi&&months[j].season===m.season){
      boundary+=months[j].days;
      j=(j+1)%months.length;
    }
    const following={...ctx,season:months[j].season};
    let start=day*DAY+(timing(6)-1)*240;
    while(type&&start<(day+31)*DAY){
      const e=events[type],p=e.precipitation;
      const minutes=duration(p,roll);
      // Non-timed special events are reported in their four-hour observation block.
      const limit=climateAllows(type,t,temp.high,following)?Infinity:boundary*DAY;
      const end=Math.min(start+(minutes??240),(day+31)*DAY,limit);
      const speed=p.windSpeed==='Calm'?0:Math.max(0,(dice(p.windSpeed,roll)??wind.speed));
      const amount=p.amount==='3 * duration'?3*minutes/60:dice(p.amount,roll);
      intervals.push({type,start,end,minutes:minutes==null?null:end-start,speed,direction:wind.direction,amount,
        vision:p.vision,movement:p.movement,tracking:p.tracking,gettingLost:p.gettingLost,
        rainbow:!!e.chanceRainbow&&roll(100)<=e.chanceRainbow});
      type=next(type,temp.high,t,roll,end>=boundary*DAY?following:climate);
      start=end;
    }
    return {temp,sky,wind,intervals};
  }
  function pace(rule,riding){
    const parts=String(rule).split(',').map(x=>x.trim());
    const rate=parts.length===1?parts[0]:parts.find(x=>x.startsWith(riding?'H:':'F:'))?.slice(2);
    return ({'1/2':.5,'½':.5,'1/4':.25,'¼':.25,'3/4':.75,'¾':.75,'1/8':.125,None:0,Stopped:0,No:0})[rate]??1;
  }
  const overrideKey=(campaign,region)=>'gh-weather-gm:'+JSON.stringify([campaign||'',region]);
  function override(campaign,region){
    try{return JSON.parse(localStorage.getItem(overrideKey(campaign,region)))}catch{return null}
  }
  function getForDay({date,weatherX,weatherY,campaign='',region='',terrain:t='plains',latitude=40,elevation=0,minute=720}){
    const day=dateNumber(date);
    if(![latitude,elevation,minute].every(Number.isFinite))throw RangeError('Invalid weather inputs');
    const spatial=Number.isFinite(weatherX)&&Number.isFinite(weatherY);
    const ctx={region,latitude,elevation,terrain:terrainKey(t),spatial};
    // Older encounter payloads may contain only a region. Preserve their rolls.
    const seed=JSON.stringify(spatial?['field-1',campaign]:['regional-1',campaign,region]);
    const local=JSON.stringify([ctx,weatherX,weatherY]);
    const random=spatial?key=>fieldRoller(key,weatherX,weatherY):roller;
    function daily(d){
      const stream=seed+':'+d,key=stream+local;
      if(!cache.has(key)){
        if(cache.size>=2048)cache.delete(cache.keys().next().value);
        cache.set(key,generate(d,ctx,random(stream),random(stream+':wind'),random(stream+':time')));
      }
      return cache.get(key);
    }
    const today=daily(day),at=day*DAY+((minute%DAY)+DAY)%DAY;
    // Walk back through potentially overlapping events, then accept them in order.
    // No stored cursor, so visiting dates out of order cannot change the result.
    const candidates=[];
    let earliest=day*DAY;
    for(let d=day;d*DAY>=earliest-31*DAY;d--){
      const rows=daily(d).intervals;
      if(rows.length&&rows.at(-1).end>earliest){
        candidates.push(rows);
        earliest=Math.min(earliest,rows[0].start);
      }
    }
    let until=-Infinity;
    const intervals=[];
    for(const rows of candidates.reverse()){
      if(rows[0].start<until)continue;
      until=rows.at(-1).end;
      for(const row of rows)if(row.end>day*DAY)intervals.push({...row});
    }
    const rule=override(campaign,region);
    if(rule && rule.start<=at && at<rule.end){
      const p=events[rule.type]?.precipitation;
      const active={type:rule.type,start:rule.start,end:rule.end,movement:p?.movement||'Normal',
        vision:p?.vision||'Normal',tracking:p?.tracking||'Normal'};
      const wind={speed:rule.speed,direction:rule.direction};
      return {active,wind,sky:p?'Overcast':rule.type,intervals,temperature:{...today.temp},fixed:rule.temp,
        radius:active.vision!=='Normal'||wind.speed>=40?0:1,
        summary:rule.type.replaceAll('-',' ')+' · '+rule.temp+'°F · '+wind.direction+' '+wind.speed+' mph'};
    }
    if(rule && at<rule.start){
      for(const row of intervals)if(row.start<rule.start)row.end=Math.min(row.end,rule.start);
      intervals.push({start:rule.start,end:rule.end,type:rule.type});
      intervals.sort((a,b)=>a.start-b.start);
    }
    const active=intervals.find(r=>r.start<=at&&at<r.end);
    const wind=active?{speed:active.speed,direction:active.direction}:{...today.wind};
    const poor=!!(active&&active.vision!=='Normal')||wind.speed>=40;
    const names={'fog-heavy':'Heavy fog','fog-light':'Light fog','rainstorm-light':'Light rain','rainstorm-heavy':'Heavy rain'};
    const label=active?(names[active.type]||active.type.replaceAll('-',' ')):today.sky;
    const days=active?Math.floor(active.end/DAY)-day:0;
    const ending=active?.minutes?' until '+(days===0?'':days===1?'tomorrow ':'day +'+days+' ')+GHTime.format(active.end):'';
    return {temperature:{...today.temp},sky:today.sky,wind,intervals,active:active||null,radius:poor?0:1,
      summary:label+ending+' · '+today.temp.low+'–'+today.temp.high+'°F · '+wind.direction+' '+wind.speed+' mph · '+(poor?'Limited visibility':'3 mi visibility')};
  }
  return {pace,overrideKey,override,getForDay,windChill,dateNumber,temperature,windMod,pick,next,duration,dice};
})();
