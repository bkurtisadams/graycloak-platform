// Settlement accounting with the game's purse, payout and party loot functions.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
const game=read('adnd-game.html'),ADNDPurse=require('../adnd-purse.js');
const pc=(id,cp)=>({_id:id,characterName:id,wealthGP:10,cp,pendingCoins:{cp},items:[],xp:0});
const CUR=pc('leader',150),other=pc('returned',50),away=pc('stranded',500);
const members=[other,away].map(ch=>({ch,id:ch._id,kind:'henchman',personalPC:true,name:ch._id}));
members[1].fallen={sc:'dungeon'};
const noop=()=>{};
const ctx={CUR,ADNDPurse,party:()=>members,COIN_K:ADNDPurse.COIN_TYPES,
  RET:{},document:{getElementById:()=>null},SceneEconomy:{run:f=>f()},
  memberShares:m=>m.personalPC?4:2,nowAbs:()=>0,canTrain:()=>false,
  saveRet:noop,saveChar:noop,payDue:noop,nar:noop,card:noop,awayOf:()=>false,
  ESC:String,lbText:String,purse:c=>ADNDPurse.normalize({...c,gp:c.wealthGP}),
  setPurse:(c,p)=>Object.assign(c,p,{wealthGP:p.gp}),
  awardXPTo:(c,n)=>c.xp+=n,awardXP:n=>CUR.xp+=n,xpTotal:c=>c.xp};
vm.createContext(ctx);
vm.runInContext(read('adnd-party-loot.js').replace('return {edit,manage,','return {testAwards:treasureAwards,edit,manage,')+
  game.slice(game.indexOf('function payMember('),game.indexOf('function payDue('))+
  game.slice(game.indexOf('function bankTreasure('),game.indexOf('function lootWin(')),ctx);
other.items.push({pendingXP:1,value:10});
ctx.bankTreasure();
assert.deepEqual([CUR.cp,other.cp,away.cp],[100,100,500]);
assert.deepEqual([CUR.wealthGP,other.wealthGP,away.wealthGP],[10,10,10]);
assert.deepEqual([CUR.xp,other.xp,away.xp],[6,6,0]);
assert.equal(away.pendingCoins.cp,500);
assert.equal(other.items[0].pendingXP,0);
console.log('PASS unsold gem, personal wealth and stranded carrier');
members[1].carried=true;
ctx.CUR.cp+=100;CUR.pendingCoins={cp:100};
ctx.bankTreasure();
assert.deepEqual([CUR.cp,other.cp,away.cp],[300,300,200]);
assert.deepEqual([CUR.xp,other.xp,away.xp],[8,8,2]);
console.log('PASS returning casualty and previously unbanked coins');
const hire=pc('henchman',0);
members.push({id:'npc',name:'NPC',ch:hire,kind:'henchman'});
CUR.wealthGP+=70;CUR.pendingCoins={gp:70};
ctx.bankTreasure();ctx.bankTreasure();
assert.deepEqual([CUR.wealthGP,other.wealthGP,away.wealthGP,hire.wealthGP],[30,30,30,20]);
assert.deepEqual([CUR.xp,other.xp,away.xp,hire.xp],[28,28,22,10]);
console.log('PASS NPC half share and no duplicate payout');

// PT9.9.4 — keep copper precision through the UI without fractional XP.
ctx.window=ctx;
vm.runInContext(read('adnd-treasure.js'),ctx);
const {gpValue}=ctx.ADNDTreasure;
assert.equal(ADNDPurse.equivGP({gp:10,cp:775}),17.75);
assert.equal(gpValue({coins:{cp:950}}),9.5);
assert.equal(gpValue({coins:{pp:4,gp:4,ep:4,sp:6,cp:5}}),26.65);
assert.equal(gpValue({coins:{cp:1},items:[{value:0.28}]}),0.29);
const sheet=read('adnd-sheet-runtime.js');
vm.runInContext(sheet.slice(sheet.indexOf('function pendingValue()'),sheet.indexOf('function lootWin(')),ctx);
members.length=0;
let summary='';
ctx.card=html=>{summary=html};
for(const cp of [1,99,100,950]){
  CUR.cp=cp;
  CUR.pendingCoins={cp};
  const before=CUR.xp;
  assert.equal(ctx.pendingValue(),cp/100);
  assert.equal(vm.runInContext('PartyLoot.value()',ctx),cp/100);
  ctx.bankTreasure();
  assert.ok(summary.includes('>'+cp/100+' gp in coin'),summary);
  assert.ok(summary.includes('<b>'+Math.floor(cp/100)+' XP</b>'),summary);
  assert.equal(CUR.xp,before+Math.floor(cp/100));
  assert.equal(CUR.cp,cp);
  assert.equal(ctx.pendingValue(),0);
}
console.log('PASS exact purse, loot, sheet, pending and settled values with whole XP');

// PT9.9.7 — the three extra points rotate even if the roster is reordered.
const four=[CUR,...['Alda','Cal','Dena'].map(id=>pc(id,0))];
for(const c of four){c.cp=0;c.xp=0;c.pendingCoins={};}
for(const ch of four.slice(1))members.push({ch,id:ch._id,personalPC:true,kind:'henchman'});
function returnWith(cp){
  CUR.cp+=cp;CUR.pendingCoins={cp};
  const before=four.map(c=>c.xp);
  ctx.bankTreasure();
  return four.map((c,i)=>c.xp-before[i]);
}
assert.deepEqual(returnWith(3100),[8,8,8,7]);
assert.deepEqual(four.map(c=>c.cp),[775,775,775,775]);
const turns=()=>four.map(c=>c.treasureXpTurn||0);
assert.deepEqual(turns(),[1,2,3,0]);
ctx.bankTreasure();
assert.deepEqual(returnWith(400),[1,1,1,1]);
assert.deepEqual(returnWith(4),[0,0,0,0]);
assert.deepEqual(turns(),[1,2,3,0]);
members.reverse();
assert.deepEqual(returnWith(3100),[8,8,7,8]);
assert.deepEqual(returnWith(3100),[8,7,8,8]);
assert.deepEqual(returnWith(3100),[7,8,8,8]);
assert.deepEqual(four.map(c=>c.xp),[32,32,32,32]);
members[0].fallen={sc:'dungeon'};
const oldTurn=turns()[3];
assert.deepEqual(returnWith(300),[1,1,1,0]);
assert.equal(turns()[3],oldTurn);
members[0].carried=true;
assert.deepEqual(returnWith(100),[1,0,0,0]);
assert.deepEqual(returnWith(100),[0,1,0,0]);
console.log('PASS 31 XP rotation, reordered party, empty and even settlements, stranded and rescued PC');

// Verify conservation of base XP before training caps or class bonuses.
for(let n=1;n<=8;n++){
  const group=Array.from({length:n},(_,i)=>pc(String(i),0));
  ctx.group=group;
  ctx.npcs=[{kind:'henchman'},{kind:'henchman'}];
  const run=vm.runInContext('v=>PartyLoot.testAwards(group,npcs,v,group.length*4+4)',ctx);
  for(let v=0;v<200;v++){
    const {pcs,npc}=run(v),earned=pcs.map(r=>r.xp);
    assert.equal(earned.reduce((a,b)=>a+b,0)+[...npc.values()].reduce((a,b)=>a+b,0),v);
    assert.ok(Math.max(...earned)-Math.min(...earned)<=1);
    for(const amount of npc.values())assert.equal(amount,Math.floor(v*2/(4*n+4)));
  }
}
console.log('PASS 1,600 weighted splits, NPC shares and full base XP conservation');
