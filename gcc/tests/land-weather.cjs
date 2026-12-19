// Run from gcc with node --test tests/land-weather.cjs
const test=require('node:test'),assert=require('node:assert/strict');
require('../gcc-time.js');
require('../gcc-weather-tables.js');
require('../gcc-land-weather.js');
const w=GHLandWeather,{months,events,terrain}=GHWeatherTables;
function rolls(...values){
  return sides=>{
    const n=values.shift();
    assert.ok(n>=1&&n<=sides,'unexpected d'+sides+' roll '+n);
    return n;
  };
}
test('12-hour campaign time covers noon, midnight, and overnight arrivals',()=>{
  assert.deepEqual([0,5,719,720,721,1020,1439,1440,1920].map(GHTime.format),
    ['12:00 AM','12:05 AM','11:59 AM','12:00 PM','12:01 PM','5:00 PM','11:59 PM','12:00 AM','8:00 AM']);
});
test('Yecha Hills, Patchwall, 48° N at 3000 feet',()=>{
  const ctx={latitude:48,elevation:3000,terrain:'hills'};
  // Published starting pair 65/49 uses +8 and -8 (3+5 each on the baseline chart).
  assert.deepEqual(w.temperature(months[13],ctx,rolls(3,3)),{high:40,low:24});
  assert.equal(w.pick(40,'hills',rolls(91,29)),'fog-heavy');
  const fog=events['fog-heavy'].precipitation;
  assert.equal(w.duration(fog,rolls(8)),480);
  assert.equal(w.dice(fog.windSpeed,rolls(12)),12);
  assert.deepEqual([fog.vision,fog.movement,fog.tracking,fog.gettingLost],['2 ft','1/4','No','+50%']);
  assert.equal(w.next('fog-heavy',40,'hills',rolls(25,10)),'fog-light');
  assert.equal(w.next('fog-heavy',40,'hills',rolls(33)),null);
});
test('altitude once, desert day and night, table wind chill',()=>{
  const ctx={latitude:40,elevation:3000,terrain:'mountains'};
  assert.equal(w.windMod(ctx),15);
  assert.deepEqual(w.temperature(months[13],ctx,rolls(3,3)),{high:56,low:40});
  assert.deepEqual(w.temperature(months[13],{...ctx,terrain:'desert',elevation:0},rolls(3,3)),{high:75,low:39});
  assert.equal(w.windChill(30,10),16);
  assert.equal(w.windChill(30,0),30);
});
test('special events, terrain exclusions and exact duration units',()=>{
  for(const t of Object.values(terrain))for(const row of t.specials)assert.ok(events[row.type],row.type);
  assert.equal(w.pick(55,'desert',rolls(29,32,47)),'rainstorm-light');
  assert.equal(w.pick(75,'dust',rolls(100,55)),'dust-storm');
  assert.equal(w.duration(events['rock-avalanche'].precipitation,rolls(3)),3);
  assert.equal(w.duration(events.monsoon.precipitation,rolls(1)),7*1440);
  assert.equal(w.duration(events.volcano.precipitation,rolls(3)),2160);
  assert.equal(w.dice('1d4 / 2',rolls(3)),1.5);
});
test('364-day calendar, independent campaigns and stable results after cache eviction',()=>{
  const arg={campaign:'A',date:{year:570,monthIdx:0,day:1}};
  const first=w.getForDay(arg);
  let count=0,carried=0,changed=0;
  for(const t of Object.keys(terrain)){
    let last;
    for(const [monthIdx,m] of months.entries())for(let day=1;day<=m.days;day++){
      const date={year:570,monthIdx,day},n=w.dateNumber(date);
      const a=w.getForDay({...arg,terrain:t,date,minute:0});
      assert.ok(a.temperature.high>=a.temperature.low&&a.wind.speed>=0&&Number.isFinite(a.wind.speed));
      if(last&&last.end>n*1440){assert.deepEqual(a.active,last);carried++;}
      last=a.intervals.find(r=>r.start<=(n+1)*1440&&r.end>(n+1)*1440);
      if(t==='plains'&&w.getForDay({date,campaign:'B',minute:0}).summary!==a.summary)changed++;
      count++;
    }
  }
  assert.equal(count,364*Object.keys(terrain).length);
  assert.ok(carried>0&&changed>0);
  assert.deepEqual(w.getForDay(arg),first);
  assert.throws(()=>w.getForDay({...arg,date:{year:570,monthIdx:0,day:8}}),RangeError);
});

global.window=global;
require('../gcc-world-names.js');
require('../gcc-climate.js');
test('horizontal map parallels, landmarks and relief',()=>{
  const c=GHClimate;
  for(const col of [0,54,144]){
    assert.equal(c.latitude(col,45),35);
    assert.equal(c.latitude(col,33),40);
  }
  const village=c.resolve({col:54,row:49,site:'Hommlet',terrain:'plains'});
  assert.deepEqual([village.region,village.latitude,village.elevation,village.terrain],['Kron Hills',33,250,'hills']);
  assert.equal(c.resolve({col:54,row:49,site:'Hommlet',elevation:425}).elevation,425);
  assert.equal(c.resolve({col:15,row:14,terrain:'hills'}).elevation,3000);
  assert.equal(c.resolve({col:68,row:39,terrain:'water_inland_sea'}).region,'Nyr Dyv');
  assert.equal(c.resolve({col:10,row:85,terrain:'desert'}).terrain,'dust');
  assert.equal(c.resolve({col:52,row:91,terrain:'jungle'}).region,'Amedio Jungle');
  for(let col=0;col<146;col++)for(let row=0;row<97;row++){
    const a=c.resolve({col,row,terrain:'plains'});
    assert.ok(a.region&&Number.isFinite(a.latitude)&&Number.isFinite(a.elevation));
  }
});
test('regional sky, wind and storm timing survive local terrain changes',()=>{
  let storms=0,other=0;
  for(let day=1;day<=28;day++){
    const args={date:{year:570,monthIdx:13,day},region:'Kron Hills',campaign:'A',latitude:33};
    const low=w.getForDay({...args,terrain:'plains',elevation:0});
    const high=w.getForDay({...args,terrain:'hills',elevation:2000});
    const far=w.getForDay({...args,region:'Cairn Hills'});
    assert.equal(low.sky,high.sky);
    assert.equal(low.temperature.high-high.temperature.high,6);
    assert.equal(low.temperature.low-high.temperature.low,6);
    if(!low.active&&!high.active)assert.equal(low.wind.direction,high.wind.direction);
    const start=w.dateNumber(args.date)*1440;
    const a=low.intervals.find(r=>r.start>=start),b=high.intervals.find(r=>r.start>=start);
    if(a&&b&&low.intervals[0]===a&&high.intervals[0]===b){assert.equal(a.start,b.start);storms++;}
    if(low.sky!==far.sky)other++;
  }
  assert.ok(storms&&other);
});

test('regional overrides expire at the requested minute and preserve the automatic weather',()=>{
  const rule={type:'fog-heavy',temp:26,speed:6,direction:'NE',start:600,end:720};
  const input={date:{year:0,day:1,monthIdx:0},region:'Kron Hills',campaign:'A',minute:720};
  const normal=w.getForDay(input);
  const original=global.localStorage;
  try{
    global.localStorage={getItem:k=>k===w.overrideKey('A','Kron Hills')?JSON.stringify(rule):null};
    assert.equal(w.getForDay({...input,minute:600}).fixed,26);
    assert.equal(w.getForDay({...input,minute:719}).active.movement,'1/4');
    assert.equal(w.getForDay({...input,minute:719,campaign:'B'}).fixed,undefined);
    assert.equal(w.getForDay({...input,minute:719,region:'Nyr Dyv'}).fixed,undefined);
    assert.deepEqual(w.getForDay(input),normal);
  }finally{global.localStorage=original}
});

test('19A: tropical rolls and storm changes respect geography and season',()=>{
  const hills={region:'Kron Hills',season:'Summer',latitude:33};
  const south={...GHClimate.resolve({col:52,row:91,terrain:'forest'}),season:'Summer'};
  for(const n of [85,90,98]){
    assert.equal(w.pick(85,'hills',rolls(n,61),hills),'rainstorm-heavy');
    assert.equal(w.pick(85,'mountains',rolls(n,61),{...hills,latitude:22}),'rainstorm-heavy');
  }
  assert.equal(w.pick(85,'forest',rolls(91),south),'monsoon');
  assert.equal(w.pick(85,'forest',rolls(91,61),{...south,season:'Winter'}),'rainstorm-heavy');
  assert.equal(w.pick(85,'coast-warm',rolls(99),south),'hurricane');
  assert.equal(w.pick(85,'sea-warm',rolls(85),south),'tropical-storm');
  assert.equal(w.next('thunderstorm',85,'hills',rolls(1,10),hills),'gale');
  assert.equal(w.next('monsoon',85,'hills',rolls(1,5),hills),null);
});
test('19A: exceptional rolls check temperature, season and terrain',()=>{
  const m={region:'Hellfurnaces',elevation:6000,season:'Winter'};
  assert.equal(w.pick(75,'mountains',rolls(100,78),m),'volcano');
  assert.equal(w.pick(75,'mountains',rolls(100,78,61),{...m,region:'Yatils'}),'rainstorm-heavy');
  assert.equal(w.pick(55,'dust',rolls(100,55,71),m),'thunderstorm');
  assert.equal(w.pick(75,'plains',rolls(100,10,61),m),'rainstorm-heavy');
  assert.equal(w.pick(75,'plains',rolls(100,10),{season:'Spring'}),'tornado');
  assert.equal(w.pick(15,'mountains',rolls(100,60),m),'snow-avalanche');
  assert.equal(w.pick(15,'hills',rolls(4,11),{season:'Summer'}),'snowstorm-light');
});
test('19A: full-year forecasts at settlements and wet season cutoff',()=>{
  let monsoons=0;
  const end=w.dateNumber({year:570,monthIdx:9,day:1})*1440;
  for(const [site,col,row] of [['Hommlet',54,49],['Loftwick',29,70],['Amedio Jungle',52,91]]){
    const c=GHClimate.resolve({col,row,site});
    for(const [monthIdx,m] of months.entries())for(let day=1;day<=m.days;day++){
      const forecast=w.getForDay({...c,date:{year:570,monthIdx,day}});
      for(const e of forecast.intervals){
        assert.ok(!['hurricane','tropical-storm'].includes(e.type));
        if(e.type==='monsoon'){
          assert.equal(site,'Amedio Jungle');
          assert.equal(m.season,'Summer');
          assert.ok(e.end<=end);
          monsoons++;
        }
      }
    }
  }
  assert.ok(monsoons>0);
});
test('19A: a GM can deliberately force a winter monsoon in Hommlet',()=>{
  const original=global.localStorage;
  try{
    global.localStorage={getItem:()=>JSON.stringify({type:'monsoon',temp:72,speed:10,direction:'N',start:0,end:60})};
    const args={date:{year:0,monthIdx:0,day:1},region:'Kron Hills',terrain:'hills'};
    assert.equal(w.getForDay({...args,minute:59}).active.type,'monsoon');
    assert.notEqual(w.getForDay({...args,minute:60}).active?.type,'monsoon');
  }finally{global.localStorage=original}
});

test('19B: town, world, encounter payload and Moathouse share the Hommlet forecast',()=>{
  const town=GHClimate.resolve({col:54,row:49,site:'Hommlet'});
  const map=GHClimate.resolve({col:53,row:48,site:'Hommlet',terrain:'plains'});
  const moat=GHClimate.resolve({col:53,row:48,site:'The Moathouse'});
  const forecast=c=>w.getForDay({...c,date:{year:570,monthIdx:3,day:15}});
  for(const c of [map,moat,JSON.parse(JSON.stringify(map))])
    assert.deepEqual(forecast(c),forecast(town));
  assert.equal(w.pick(30,'mountains',rolls(64),{spatial:true}),'snowstorm-light');
});
test('19B: one 3-mile step across a parent boundary stays spatially continuous',()=>{
  const saved=global.GCCSubhexData;
  try{
    global.GCCSubhexData={parentCenterAxial:(col,row)=>({Q:10*(col-70),R:10*(row-50)-5*(col-70)+5*(col&1)})};
    const a=GHClimate.resolve({col:70,row:50,cell:{Q:4,R:0}});
    const b=GHClimate.resolve({col:71,row:50,cell:{Q:5,R:0}});
    assert.ok(Math.abs(Math.hypot(a.weatherX-b.weatherX,a.weatherY-b.weatherY)-0.1)<1e-9);
  }finally{global.GCCSubhexData=saved}
});
test('19B: similar nearby climate across region boundaries, independent distant weather',t=>{
  let nearby=0,distant=0,wet=0,shared=0;
  const base={weatherX:47.95,weatherY:48,latitude:33,elevation:250,terrain:'hills',region:'Kron Hills'};
  for(const [monthIdx,m] of months.entries())for(let day=1;day<=m.days;day++){
    const forecast=changes=>w.getForDay({...base,...changes,date:{year:570,monthIdx,day}});
    const a=forecast(),b=forecast({weatherX:48.05,region:'District F5'}),c=forecast({weatherX:76});
    if(a.sky===b.sky)nearby++;
    if(a.sky===c.sky)distant++;
    if(a.intervals.length){
      wet++;
      if(b.intervals[0]?.start===a.intervals[0].start)shared++;
    }
    assert.deepEqual(forecast({region:'District F5'}),a);
  }
  t.diagnostic(JSON.stringify({nearby,distant,wet,shared}));
  assert.ok(nearby>340&&distant<250&&wet>20&&shared>wet*.85);
});
