import {snapshot} from "../../exploration-ui.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {campaign,cid,root,ok} from "./support/expedition.mjs";
import {createPC} from "./support/multiplayer.mjs";

async function start(){
  const g=campaign();
  const {game}=await ok("open",g.client("ref").api.game("open",cid,{name:"North"}));
  const bob=g.client("bob");
  await ok("join",bob.api.game("join",cid,{code:game.joinCode}));
  const id=await createPC(bob,"Otto");
  return {g,id};
}
const run=(g,op,args={},uid="ref")=>g.request(uid,"oddWorld",{cid,op,...args});
const ruin={name:"Old Keep",kind:"ruin",q:3,r:-3,depth:2,target:12,revision:0};
test("referee saves campaign sites without overwriting existing maps or concurrent edits",async()=>{
  const {g}=await start();
  const initial=await run(g,"map");
  assert.equal(initial.siteRevision,0);
  assert.equal((await run(g,"siteSave",ruin,"bob")).code,"forbidden");
  for(const bad of [{name:"constructor"},{q:0,r:0},{depth:7},{kind:"city"},{q:999}])
    assert.equal((await run(g,"siteSave",{...ruin,...bad})).ok,false);
  await ok("save",run(g,"siteSave",{...ruin,hidden:true}));
  assert.equal((await run(g,"siteSave",ruin)).code,"stale");
  assert.equal((await run(g,"paint",{q:3,r:-3,place:""})).ok,false);
  assert.equal((await run(g,"siteSave",{...ruin,revision:1,depth:1})).ok,false);
  await ok("layout",run(g,"layout"));
  const map=await run(campaign({saved:g.save()}),"map");
  assert.equal(map.hexes["3,-3"].place,ruin.name);
  assert.deepEqual(map.dungeons["fosscraig-1"],initial.dungeons["fosscraig-1"]);
  assert.equal(map.dungeons["site-1-2"].above,"site-1-1");
  assert.equal((await run(g,"map",{},"bob")).places[ruin.name],undefined);
  assert.equal((await run((await start()).g,"map")).places[ruin.name],undefined);
});
test("new site can be generated, opened, entered and exited at its own hex",async()=>{
  const {g,id}=await start(),lid="site-1-1";
  await ok("save",run(g,"siteSave",ruin));
  const {level}=await ok("generate",run(g,"dungeonMake",{lid,opts:{seed:47}}));
  assert.equal(level.opts.rooms,12);
  assert.equal(level.place,ruin.name);
  assert.equal((await run(g,"map",{},"bob")).dungeons[lid],undefined);
  await ok("open",run(g,"dungeonOpen",{lid}));
  assert.equal((await run(g,"delveEnter",{lid,id},"bob")).ok,false);
  await ok("travel",run(g,"gm",{id,set:{place:ruin.name}}));
  await ok("enter",run(g,"delveEnter",{lid,id},"bob"));
  await ok("exit",run(g,"delveLeave",{lid,id},"bob"));
  const ch=g.read(root+"/characters/"+id);
  assert.equal(ch.where,ruin.name);
  assert.deepEqual(ch.hex,{q:3,r:-3});
});
test("settlement services follow the stored place after a reload",async()=>{
  const {g,id}=await start();
  const village={name:"Oakbridge",q:3,r:-3,kind:"village",revision:0,market:true};
  await ok("village",run(g,"siteSave",village));
  await ok("travel",run(g,"gm",{id,set:{place:village.name}}));
  assert.equal((await run(g,"rest",{id,days:1},"bob")).ok,false);
  await ok("add inn",run(g,"siteSave",{...village,revision:1,inn:"The Bell"}));
  await ok("rest",run(campaign({saved:g.save()}),"rest",{id,days:1},"bob"));
});
test("first descent generates an independent lower level and preserves return stairs",async()=>{
  const {g,id}=await start(),lid="site-1-1";
  await ok("save",run(g,"siteSave",ruin));
  await ok("travel",run(g,"gm",{id,set:{place:ruin.name}}));
  // Use the short expedition fixture to reach the down stair in one move.
  const saved=g.save(),path=root+"/dungeons/";
  const startLevel=g.read(path+"fosscraig-1");
  saved.docs.push([path+lid,{...startLevel,id:lid,place:ruin.name,name:"Old Keep · Level 1"}]);
  const game=campaign({saved});
  const {delve}=await ok("enter",run(game,"delveEnter",{lid,id},"bob"));
  await ok("light",run(game,"delveLight",{lid,id,source:"torch",expected:snapshot(delve.parties[0])},"bob"));
  await ok("step",run(game,"delveMove",{lid,id,to:{x:3,y:1}},"bob"));
  const down=await ok("down",run(game,"delveStairs",{lid,id,dir:"down"},"bob"));
  assert.equal(down.lid,"site-1-2");
  assert.equal(game.read(path+down.lid).place,ruin.name);
  assert.equal(game.read(path+"fosscraig-2"),null);
  const up=await ok("up",run(game,"delveStairs",{lid:down.lid,id,dir:"up"},"bob"));
  assert.equal(up.lid,lid);
  assert.equal(game.read(root+"/characters/"+id).under.x,3);
});
