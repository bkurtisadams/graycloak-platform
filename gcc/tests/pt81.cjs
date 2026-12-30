// Identity and departure checks independent of Firebase.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/../adnd-game.html', 'utf8');
let approved = false, question = '', saves = 0;
const context = {
  SC:'dungeon', LV:'L1', CUR:{_id:'leader'}, ADNDWhere:{camp:()=> 'camp1'},
  window:{ADNDDungeon:{on:{seed:'a'}}},
  confirm:q=>{question=q;return approved;},
  okPos:()=>true, aHp:m=>m.hp,saveRet:()=>saves++, savePos:()=>saves++
};
vm.runInNewContext(html.slice(html.indexOf('function fallenLocation('),html.indexOf('function companyRoster(')),context);
const {fallenLocation,fallenMatches,confirmDeparture} = context;
const cfg = context.window.ADNDDungeon.on;
const old = fallenLocation();
assert(fallenMatches(old));
assert(!fallenMatches(old,'dungeon','L2'));
assert(!fallenMatches(old,'dungeon','L1',{_id:'other'}));
cfg.seed='b';
assert(!fallenMatches(old));
cfg.site='west';
const f = fallenLocation();
assert(!fallenMatches({sc:'dungeon',lv:'L1'}));
assert(!fallenMatches({...f,campaign:'other'}));
cfg.site='east';
assert(!fallenMatches(f));
cfg.site='west';
context.companyRoster=()=>[
  {name:'Dena',fallen:f,hp:-3,bound:true,x:3,y:5},
  {name:'Lost',fallen:{...f,lv:'L2'},dead:true,x:4,y:2},
  {name:'Away',fallen:old,hp:0},
  {name:'Safe',carried:true,hp:-2}
];
assert(!confirmDeparture(false));
assert(question.includes('Dena')&&!question.includes('Lost'));
assert.equal(saves,0);
approved=true;
assert(confirmDeparture(true));
assert(question.includes('Lost')&&question.includes('L2')&&!question.includes('Safe')&&!question.includes('Away'));
assert.equal(saves,2);
console.log('PASS campaign, site, leader, seed, legacy, floor, carry and departure checks');
