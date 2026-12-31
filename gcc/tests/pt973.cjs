const assert=require('node:assert/strict');
const data=new Map();
Object.assign(global,{window:global,activePcId:()=> 'b',
  GHSave:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
  ADNDWhere:{scoped:(k,id)=>k+':world:'+id,company:()=>['a','c','d']}});
require('../gcc-march.js');
const M=GHMarch;
for(let p=10;p<=100;p+=10){
  assert.equal(M.extra(1+p/100),p);
  for(let d=1;d<=100;d++)assert.equal(M.osric(1+p/100,d).exhausted,d<=p);
}
assert.equal(M.osric(1,1).exhausted,false);
assert.throws(()=>M.osric(2,0));
const s={autoCamp:false};
assert.equal(M.minutes([null,[{start:0,end:60,rate:1},{start:80,end:130,rate:.5}]],15,100),65);
const key=id=>ADNDWhere.scoped('gh-field-book',id);
const read=id=>JSON.parse(data.get(key(id)));
for(let day=0;day<3;day++){
  const at=1440*day+1200;
  assert.equal(M.nightLimit(s,at,at+720),'');
  M.nightWatch(s,at,at+300);
  M.nightWatch(s,at+300,at+720);
  M.nightWatch(s,at+300,at+720);
  for(const id of 'abcd')assert.equal(read(id).sleepless.pc.count,day+1);
}
assert.ok(M.nightLimit(s,5520,6240));
assert.equal(M.nightLimit(s,5520,5600),'');
assert.equal(M.nightLimit({autoCamp:true},5520,6240),'');
assert.equal(data.has(key('r')),false);
console.log('Percentile boundaries, elapsed time and three sleepless nights passed');
data.clear();
let rolls=0;
Math.random=()=>{rolls++;return .49};
global.spanText=n=>n+' min';
const trip=(a,b,pace)=>({sub:{departure:a,pace,autoCamp:false,spans:[null,[{start:a,end:b,rate:1}]]},log:[]});
const one=trip(480,540,1.1);
M.record(one,510);
M.record(JSON.parse(JSON.stringify(one)),540);
M.record(trip(600,660,1.5),660);
M.record(trip(660,700,1),700);
assert.equal(rolls,1);
assert.equal(read('a').march.today.minutes,160);
assert.equal(read('a').march.today.peak,1.5);
M.close(1440);
M.close(1440);
assert.equal(rolls,1);
for(const id of 'abcd')assert.equal(read(id).march.exhausted,true);
assert.equal(data.has(key('r')),false);
M.rest(1440,2160);
assert.equal(M.exhausted(),true);
M.rest(2160,2880);
assert.equal(M.exhausted(),false);
M.record(trip(2880,2940,1.49),2940);
M.close(4320);
assert.equal(rolls,2);
assert.equal(M.exhausted(),false);
console.log('One daily check, peak pace, reload, full-day recovery and new day passed');
