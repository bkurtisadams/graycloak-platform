// Shared combat must give the same result on either side of serialization.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
const c=vm.createContext({structuredClone,crypto:require('node:crypto').webcrypto,nowAbs:()=>100,
 campaignTarget:(th,ac)=>({ac,need:th-ac}),attackHits:()=>true,evil:()=>true,
 ADNDMonsters:{get:()=>({}),rollDice:()=>2}});
c.window=c;
for(const f of ['gcc-effects.js','gcc-party-effects.js','gcc-character-spells.js'])vm.runInContext(read(f),c);
vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={',
 'root.SharedDungeon={strikeTarget,strike,has,expire,applyShared,projection,readTimed,parryValue,'),c);
const {strikeTarget,strike,has,expire,applyShared,projection,readTimed,parryValue}=c.SharedDungeon;
const html=read('adnd-game.html');
vm.runInContext(html.slice(html.indexOf('function strEff('),html.indexOf('// invisibility (PG')),c);
const sheet={str:16,fx:[{k:'str',until:102,n:3},{k:'bless',until:101},{k:'pfe',until:103,off:true},
 {k:'shadowDrain',monster:true,until:103,expiries:[101,103]}]};
Object.assign(c,{ME0:{},FTR:/fighter/,pcClass:()=>'fighter',fxHolder:()=>sheet,
 RULES:{getStrengthCombatProfile:n=>({hitAdjustment:n-15,damageAdjustment:n-14})}});
const projected=projection(c.ME0);
assert.deepEqual(JSON.parse(JSON.stringify(projected.timed)),{
 bless:1010,str:[[1010,1,1,1],[1020,2,2,2],[1030,-1,-1,-1]]});
assert.throws(()=>readTimed({str:[[1010,2,2,2],[1009,0,0,0]]}));
const h={id:'h',name:'Hero',hp:40,ac:8,th:17,weapon:'Sword',kit:{parry:1},timed:readTimed(projected.timed)};
const a={id:'a',name:'Ally',ac:8,hp:20,timed:{bless:1010,shield:1010,pfe:1010}};
h.company=[a];
const f={id:'f',name:'Foe',type:'evil',hp:40,ac:5};
const b={round:1,seg:2,effectBase:99,effects:[]};
const s={modifierBase:100,rounds:1,battle:b,heroes:[h],monsters:[f],log:[]};
const hit=(p=h,shot=false)=>strikeTarget(s,p,f,17,0,'Sword',shot).hit;
const first=applyShared(s,h,'bless',h.id,2);
assert.equal(first.effect.startedAt,1002);
assert.equal(first.effect.expiresAt,1022);
assert.equal(hit(),2); // one Bless and +1 Strength
assert.equal(hit(h,true),1);
h.kit.shot={hurled:true};
assert.equal(hit(h,true),2);
assert.equal(parryValue(s,h),2);
assert.equal(strike(s,h,f,17,0,'1d6',0,'Sword'),3);
applyShared(s,a,'bless',h.id,1);
applyShared(s,a,'protection from evil',h.id,1);
applyShared(s,a,'shield',a.id,1);
assert.equal(hit(a),1);
const defend=()=>strikeTarget(s,f,a,17,0,'bow',true);
assert.equal(defend().hit,-2);assert.equal(defend().gate.ac,3);
b.seg=5;
assert.equal(applyShared(s,h,'bless',a.id,1),first);
const later=applyShared(s,h,'bless',a.id,2);
assert.equal(later.effect.expiresAt,1025);
assert.equal(b.effects.filter(e=>e.id===h.id).length,1);
function advance(round,seg){s.rounds=b.round=round;b.seg=seg}
advance(2,1);
assert.equal(hit(),3);
const saved=JSON.parse(JSON.stringify(s));
c.GHPartyEffects.normalize(saved,'reload');
assert.equal(strikeTarget(saved,saved.heroes[0],saved.monsters[0],17,0,'Sword').hit,3);
advance(2,2);
assert.equal(hit(a),0);assert.equal(defend().hit,0);assert.equal(defend().gate.ac,8);
expire(s);expire(s);assert.equal(s.log.filter(line=>line.endsWith(" ends")).length,3);
advance(3,4);assert.equal(hit(),0);
advance(3,5);assert.equal(hit(),-1);
expire(s);assert.equal(b.effects.length,0);
advance(4,0);assert.equal(hit(),0);assert.equal(parryValue(s,h),1);
Object.assign(b,{ambush:{max:3},round:0,seg:2});
const surprise=applyShared(s,f,'shield',f.id,5);
assert.equal(surprise.effect.duration,50);
assert.equal(surprise.seg,9);
c.GHPartyEffects.normalize(s,'surprise');
advance(5,8);assert.ok(has(s,f,'shield'));
advance(5,9);assert.ok(!has(s,f,'shield'));
console.log('PASS shared modifiers, overlapping casts, partial drain expiry, companion saves, weapons, reload and surprise');

// A local Prayer zone must never be built into a shared weapon.
vm.runInContext(read('adnd-weapon-breakdown.js'),c);
vm.runInContext(html.slice(html.indexOf('function attackProfile('),html.indexOf('function pcToHit(')),c);
Object.assign(c,{CUR:sheet,ADNDEquipment:{dexMissileBonus:()=>0},ADNDChargen:{ancestryHit:()=>0},
 SPEC_HIT:[0],SPEC_DMG:[0],nonProf:()=>0,fxOn:()=>true,prayerAt:()=>true,
 strProf:()=>({hitAdjustment:2,damageAdjustment:3})});
const weapon={name:'Sword',magic:1};
const local=c.attackProfile(c.ME0,weapon,null,null);
const shared=c.attackProfile(c.ME0,weapon,null,null,false,false,projected.base);
assert.deepEqual([local.hit,local.damage],[5,5]);
assert.deepEqual([shared.hit,shared.damage],[2,3]);
console.log('PASS local Prayer and Bless excluded from permanent weapon modifiers');
