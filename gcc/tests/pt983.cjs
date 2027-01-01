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
vm.runInContext(read('adnd-party-loot.js')+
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
