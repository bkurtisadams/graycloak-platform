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
  assert.equal(w.pick(55,'dust',rolls(100,55)),'dust-storm');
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
