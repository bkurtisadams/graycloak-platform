import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createCombatCamera, clusters } from "../combat-camera.mjs";
import { encounterPromptHtml, delveMeetingCard } from "../encounter-ui.mjs";
import { aftermathView, fightListHtml } from "../battle-ui.mjs";

const page=new URL("../combat-grid.html",import.meta.url);
const html=readFileSync(page,"utf8");

test("the combat page links its entire static import graph without starting a game",()=>{
  // Link without evaluating browser-specific code. Cycles share one module per URL.
  const source=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  execFileSync(process.execPath,["--experimental-vm-modules","--input-type=module","-e",`
    import { SourceTextModule } from "node:vm";
    import { readFileSync } from "node:fs";
    const modules=new Map();
    const root=new SourceTextModule(readFileSync(0,"utf8"),{identifier:process.argv[1]});
    await root.link((specifier,parent)=>{
      const url=new URL(specifier,parent.identifier);
      if(!modules.has(url.href)) modules.set(url.href,new SourceTextModule(
        readFileSync(url,"utf8"),{identifier:url.href}));
      return modules.get(url.href);
    });
  `,page.href],{input:source,stdio:"pipe"});
});

test("local styles load in cascade order, including the desktop overrides",()=>{
  const links=[...html.matchAll(/<link rel="stylesheet" href="(\.\/[^"]+)"/g)].map(m=>new URL(m[1],page));
  assert.deepEqual(links.map(u=>u.pathname.split("/").pop()),[
    "table-shell.css","exploration.css","characters-and-tracker.css",
    "combat-layout.css","desktop.css","scene-controls.css"
  ]);
  for(const url of links) assert.ok(readFileSync(url,"utf8").trim().length>0);
});

test("camera zoom keeps a pointer anchored, updates the minimap and isolates boards",()=>{
  const attrs={};
  const make=()=>createCombatCamera({
    columns:54,rows:30,cellSize:16,wrap:{clientWidth:560},
    map:{clientHeight:280,getBoundingClientRect:()=>({left:15,top:25}),
      setAttribute:(k,v)=>attrs[k]=v,classList:{toggle(){}}},
    miniView:()=>({setAttribute:(k,v)=>attrs[k]=v})
  });
  const a=make(), b=make(), anchor=a.worldAt(225,130);
  a.zoomAt(2,225,130);
  assert.deepEqual(a.worldAt(225,130),anchor);
  assert.equal(b.cam.z,1);
  assert.deepEqual(attrs.viewBox.split(" ").map(Number),[attrs.x,attrs.y,attrs.width,attrs.height]);
  a.fitAll();
  assert.equal(a.cam.x,54*8);
  assert.equal(a.cam.y,30*8);
  assert.deepEqual(clusters([{x:1,y:1},{x:2,y:1},{x:29,y:10}]).map(c=>c.length),[2,1]);
});

test("both encounter views respect role, leader and payment constraints",()=>{
  const foe={kind:"Ogres",type:"wandering",number:1,feet:50,parleyed:true,terms:{gp:10,bonus:1},reaction:{total:8}};
  const member={id:"a",name:"A & B",doing:"encounter",encounter:foe};
  const group={walks:true,members:[member],meeting:foe};
  const env={group,player:true,payer:{name:"A & B",coins:{gp:9}}};
  const road=()=>encounterPromptHtml(member,{t:"woods"},env);
  const below=()=>delveMeetingCard(group,env);
  for(const draw of [road,below]){
    assert.match(draw(),/Not enough gold/);
    assert.match(draw(),/A &amp; B/);
    assert.doesNotMatch(draw(),/Referee options/);
  }
  env.payer.coins.gp=10;
  assert.doesNotMatch(road(),/data-w-passage disabled/);
  group.walks=false;
  assert.match(road(),/data-w-passage disabled/);
  assert.match(below(),/data-dv="passage" disabled/);
  env.player=false;
  assert.match(below(),/Referee options/);
  assert.match(road(),/Referee options/);
});

test("fight and aftermath views escape names and keep recovery separate from victory",()=>{
  const hero={id:"a",name:"<Elar>",hp:5,maxHp:5,status:"ready",lastBattle:{
    fid:"f",escapeAt:{x:1,y:1},escapeNote:"1 gp",hp:5,maxHp:5,title:"Ogres",xp:0}};
  const v=aftermathView([hero],{uid:"u",player:true,fid:"f"});
  assert.match(v.html,/Successful escape/);
  assert.match(v.report(),/&lt;Elar&gt;/);
  assert.match(v.report(),/1 gp/);
  const list=fightListHtml([{fid:"f",title:"<angry>",phase:"over"}],{});
  assert.match(list,/Finished \(1\)/);
  assert.match(list,/&lt;angry&gt;/);
  assert.doesNotMatch(list,/data-dfight/);
});
