// Movement classification, melee math and shot risks without rolling dice.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const c=vm.createContext({Math:Object.create(Math)});
c.window=c;
c.Math.random=()=>{throw Error('Preview rolled dice')};
vm.runInContext(read('adnd-shared-dungeon.js').replace('root.SharedDungeon={',
  'root.SharedDungeon={routeFor,previewAttack,engaged,'),c);
const html=read('adnd-game.html');
vm.runInContext(html.slice(html.indexOf('function campaignTarget('),html.indexOf('function strProf(')),c);
c.matrixNeed=(th,ac)=>th-ac;
const {routeFor,previewAttack,engaged}=c.SharedDungeon;
const hero={id:'a',x:1.5,y:2.5,hp:10,active:true,weapon:'Sword',th:20,hit:1,kit:{}};
const foe={id:'b',name:'Frog',group:'frogs',floor:'ground',x:5.5,y:2.5,hp:7,ac:6};
const state={floor:'ground',heroes:[hero],monsters:[foe],battle:{group:'frogs',round:2}};
const line=(dx,dy,n)=>{
 let p=hero;while(n--)p={x:p.x+dx,y:p.y+dy,prev:p};
 return p;
};
const route=(p,key='melee')=>routeFor(state,[],hero,p,{key},engaged(state,[],hero));
const approach=route(line(1,0,3));
assert.equal(approach.path.length,2);
assert.equal(approach.keep,false);
foe.x=2.5;
assert.equal(route(line(0,1,1)).keep,true);
assert.equal(route(line(0,1,2)),null);
assert.equal(route(line(0,1,2),'flee').keep,false);
const preview=(lines=[],mode='melee')=>previewAttack(state,null,hero,foe,lines,mode);
assert.match(preview(),/13\+ · 40%/);
state.battle.effects=[{id:hero.id,key:'bless'}];
assert.match(preview(),/12\+ · 45%/);
assert.equal(preview([[2,0,2,5]]),'Line blocked');
foe.x=6.5;
hero.kit.shot={name:'Bow',inc:20,count:4,hit:1,rof:1};
state.heroes.push({x:6.5,y:3.5,hp:6,active:true});
const before=JSON.stringify(state);
assert.match(preview([],'shoot'),/14\+ · 35% · Ally at risk/);
assert.equal(JSON.stringify(state),before);
console.log('PASS approach stop, shift, escape, walls, melee, bless, ranged attack and ally risk');
