import test from "node:test";
import assert from "node:assert/strict";
import {fightRunner,flight,session,fightView,fightStore,roster} from "../../packages/odd-chainmail-rules/index.js";
import {battlePack} from "../functions/aftermath.mjs";
import * as rules from "../../packages/odd-chainmail-rules/index.js";

function fixture(){
 const rows=["##################","#................#","##################"];
 const walls=Array.from({length:9},(_,y)=>Array.from({length:54},(_,x)=>rows[Math.floor(y/3)][Math.floor(x/3)]==="#"));
 const pc={id:1,charId:"a",cls:"fighter",kind:"pc",name:"Brod",x:22,y:4,placed:true,side:"A",hp:4,maxHp:5,weaponId:"sword",inv:{items:[],coins:{gp:1}},invSet:true};
 const enemy={id:3,kind:"monster",name:"Orc",side:"B",monsterKey:"orc",hp:4,maxHp:4,placed:true,x:31,y:4};
 const route=Array.from({length:7},(_,i)=>({x:7-i,y:1,kind:".",stairs:i===6}));
 return {width:54,height:9,phase:"fight",step:"move-A",round:1,firstSide:"A",moveStart:{"1:move-A":{blocked:[]}},walls,
   terrain:{rows,ox:13,oy:10,doors:[],stairs:[{x:3,y:3}],route},figures:[pc,enemy],control:{1:"bob",2:"ann",3:"game"},contacts:new Map()};
}
const retreat={type:"retreat",id:1,ids:[1],mode:"run"};
const act=(s,a=retreat,die=.85)=>fightRunner.apply(s,a,()=>die);
function door(s,kind="+"){
 const d={x:18,y:3,open:true,kind};
 s.terrain.doors.push(d);s.terrain.route[1].kind=kind;
 s.terrain.rows[1]="#....."+kind+"..........#";
 return d;
}
function extra(s){
 const f={...s.figures[0],charId:"b",id:2,name:"Aren",y:5};s.figures.push(f);return f;
}
test("ordinary door breaks pursuit on 3 and settles beyond the threshold",()=>{
 const s=fixture();door(s);const r=act(s,retreat,.41);
 assert.ok(r.ok);assert.equal(s.winner,"escape");assert.deepEqual(s.figures[0].escapeAt,{x:18,y:11});
 assert.ok(r.events.some(e=>e.text?.includes("d6 3")));
 assert.equal(fightStore.nestedArrayPath(fightStore.toStored(s)),null);
 assert.equal(fightView.viewFor(s,{uid:"ann"}).figures[0].status,"withdrew");
});
test("failed flight spends movement without changing position or enabling rerolls",()=>{
 const s=fixture();door(s);const r=act(s,retreat,.19);
 assert.ok(r.ok);assert.equal(s.phase,"fight");assert.equal(s.ready[1],"1:move-A");
 assert.equal(s.figures[0].x,22);
 assert.equal(act(s).ok,false);assert.equal(act(s,{type:"move",id:1,x:21,y:4}).ok,false);
});
test("secret door ends pursuit on 2 and ordinary stair on 3",()=>{
 const s=fixture();door(s,"s");assert.ok(act(s,retreat,.2).ok);assert.equal(s.winner,"escape");
 const t=fixture();assert.ok(act(t,retreat,.45).events.some(e=>e.text?.includes("Stairs · d6 3")));
 assert.equal(t.winner,"escape");
});
test("a closed door or enemy in the trail cannot be bypassed",()=>{
 const s=fixture();door(s).open=false;
 assert.equal(act(s).ok,false);assert.equal(s.figures[0].flightRound,undefined);
 const t=fixture();t.figures[1].x=19;assert.equal(act(t).ok,false);
});
test("ownership and incapacitation are checked before RNG, including group requests",()=>{
 const s=fixture();const other=extra(s);
 const a={...retreat,ids:[1,2]};
 assert.equal(session.applyAs(s,{uid:"bob"},a,()=>assert.fail("no roll")).ok,false);
 other.status="asleep";assert.equal(act(s,a).ok,false);
 assert.equal(act(s,{...a,ids:[]}).ok,false);
 assert.equal(act(s,{...a,ids:[1,1]}).ok,false);
 s.step="orders";assert.equal(act(s).ok,false);
});
test("individual tactical escape through the opened door leaves the rearguard fighting",()=>{
 const s=fixture();extra(s);door(s);assert.ok(act(s,{...retreat,mode:"start"}).ok);
 assert.ok(act(s,{type:"move",id:1,x:16,y:4}).ok);
 assert.equal(s.figures[0].status,"withdrew");assert.equal(s.phase,"fight");
 assert.equal(s.figures[2].status,undefined);assert.deepEqual(session.unreadyIds(s),[2]);
 assert.equal(act(s,{type:"undo-move",id:1}).ok,false);
});
test("automatic separation requires more than 90 feet even for the last member",()=>{
 const s=fixture();s.figures[1].x=49;
 const rear=extra(s);rear.x=23;
 act(s,{type:"move",id:1,x:20,y:4});assert.equal(s.phase,"fight");
 act(s,{type:"move",id:2,x:21,y:5});assert.equal(s.winner,"escape");
});
test("a spike consumes one, survives settlement and ends a chase only at a choke point",()=>{
 const s=fixture(),d=door(s);s.figures[0].x=21;s.figures[1].x=14;
 const ch={abilities:{str:10,int:10,dex:10},id:"a",name:"Brod",cls:"fighter",ready:{weapon:"sword"},items:[{key:"spikes",qty:1},{key:"sword",qty:1}]};
 s.figures[0].inv=roster.toFigure(ch,{id:1}).inv;
 assert.ok(act(s,{type:"secure-door",id:1,x:d.x,y:d.y,spike:true}).ok);
 assert.equal(s.winner,"escape");assert.ok(s.walls[4][19]);
 const pack=battlePack(rules,ch,s.figures[0],"x");
 assert.equal(pack.items.find(i=>i.key==="spikes").units,11);
 assert.equal(roster.toFigure({...ch,...pack},{id:1}).inv.items.find(i=>i.units).units,11);
});
test("closed ordinary doors reopen for adjacent pursuers, occupied thresholds cannot close",()=>{
 const s=fixture(),d=door(s);s.figures[0].x=21;s.figures[1].x=19;
 const close={type:"secure-door",id:1,x:d.x,y:d.y};
 assert.equal(act(s,close).ok,false);
 s.figures[1].x=17;assert.ok(act(s,close).ok);assert.ok(s.walls[4][19]);
 flight.pursueDoors(s,[]);assert.equal(s.walls[4][19],false);
});
test("distractions expend real gear or GP and cannot be fabricated",()=>{
 for(const [drop,name] of [["treasure",null],["food","Standard Rations (1 wk)"],["oil","Flask of Oil"]]){
   const s=fixture();s.figures[1].monsterKey="skeleton";
   const inv=s.figures[0].inv;
   if(name){assert.equal(act(s,{...retreat,drop}).ok,false);inv.items.push({kind:"gear",name,weight:10});}
   const r=act(s,{...retreat,drop},0);
   assert.ok(r.ok);assert.equal(s.winner,"escape");assert.equal(inv.items.length,0);assert.equal(inv.coins.gp,name?1:0);
 }
});
test("a known route can leave the tactical board and a corner ends pursuit",()=>{
 const s=fixture();s.terrain.route.at(-1).stairs=false;
 for(let x=0;x>=-3;x--)s.terrain.route.push({x,y:1,kind:"."});
 s.terrain.route.push({x:-3,y:2,kind:"."});
 const r=act(s);assert.ok(r.events.some(e=>e.text?.includes("Corner")));
 assert.deepEqual(s.figures[0].escapeAt,{x:10,y:12});
});

test("a distracted ogre cannot be left on the escaping party by retracing a loop",()=>{
 const s=fixture();
 s.figures[1].monsterKey="ogre";
 const [start,prev]=s.terrain.route;
 s.terrain.route=[start,prev,start];
 assert.deepEqual(flight.preview(s,[s.figures[0]]).route,[prev]);
 assert.ok(act(s,{...retreat,drop:"treasure"},.055).ok);
 assert.deepEqual(s.figures[0].escapeAt,{x:19,y:11});
});
