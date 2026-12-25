import {test} from "node:test";
import assert from "node:assert/strict";
import {campaign,cid,root} from "./support/expedition.mjs";

function fixture(){
  const fight=root+"/fights/";
  const docs=[[root,{refereeUid:"gm",referees:["co"],members:["gm","co","bob","ann"],live:{fid:"live"}}]];
  for(let i=0;i<45;i++) docs.push([fight+"b"+String(i).padStart(2,"0"),{
    players:[i%2?"bob":"ann"],title:"Ogres "+i,createdAt:100+Math.floor(i/3),phase:"over",round:3,
    people:{private:"hidden"},settled:{by:"gm",result:"Retreat",at:200+i,awards:[{id:"secret",name:"Elar",hp:5,maxHp:5,xp:0}]}
  }]);
  docs.push([fight+"live",{createdAt:1,settled:{result:"Victory"}}],[fight+"open",{createdAt:2}],
    [fight+"b43/server/state",{round:3}],[fight+"b43/actions/a",{type:"move"}]);
  const g=campaign({saved:{docs}});
  return {read:id=>g.read(fight+id),history:(uid,data={})=>g.request(uid,"oddCampaign",{cid,op:"history",...data}),
    archive:(uid,fid,archived=true)=>g.request(uid,"oddCampaign",{cid,op:"archiveFight",fid,archived})};
}

test("history uses bounded pages, resolves equal times and shows legacy awards without private fields",async()=>{
  const {history}=fixture();
  let cursor=null;
  const ids=[];
  do {
    const page=await history("gm",{cursor});
    assert.ok(page.rows.length<=20);
    ids.push(...page.rows.map(f=>f.fid));
    cursor=page.next;
  } while(cursor);
  assert.equal(ids.length,47);
  assert.equal(new Set(ids).size,47);
  assert.deepEqual(ids.slice(0,3),["b44","b43","b42"]);
  const p=await history("bob",{referee:true});
  assert.equal(p.referee,false);
  assert.equal(p.rows.length,20);
  assert.ok(p.rows.every(r=>Number(r.fid.slice(1))%2===1));
  assert.equal(p.rows[0].settled.awards[0].name,"Elar");
  assert.doesNotMatch(JSON.stringify(p),/secret|hidden/);
  assert.equal((await history("stranger")).code,"forbidden");
  assert.equal((await history("gm",{cursor:{time:123,id:"bad/id"}})).code,"bad-request");
});

test("archive is reversible, respects players and keeps state, awards and actions intact",async()=>{
  const {history,archive,read}=fixture(), before=read("b43");
  assert.equal((await archive("bob","b43")).code,"forbidden");
  for (const id of ["live","open"]) assert.equal((await archive("gm",id)).code,"unsettled");
  assert.equal((await archive("gm","missing")).code,"not-found");
  assert.ok((await archive("co","b43")).ok);
  const stamp=read("b43").archivedAt;
  await archive("gm","b43");
  assert.equal(read("b43").archivedAt,stamp);
  assert.ok(!(await history("bob")).rows.some(f=>f.fid==="b43"));
  assert.equal((await history("bob",{archived:true})).rows[0].fid,"b43");
  assert.deepEqual((await history("ann",{archived:true})).rows,[]);
  assert.equal(read("b43/server/state").round,3);
  assert.equal(read("b43/actions/a").type,"move");
  assert.ok((await archive("gm","b43",false)).ok);
  assert.deepEqual(read("b43"),before);
  assert.equal((await history("gm",{archived:true})).rows.length,0);
});

test("player cursors keep other fight IDs private and cover tied timestamps",async()=>{
  const {history}=fixture();
  const ids=[];
  let cursor=null;
  do {
    const page=await history("ann",{cursor});
    if(page.next)assert.equal(page.next.id,page.rows.at(-1).fid);
    ids.push(...page.rows.map(h=>h.fid));
    cursor=page.next;
  } while(cursor);
  assert.equal(ids.length,23);
  assert.equal(new Set(ids).size,23);
});

function historyOf(headers) {
  const docs=[[root,{members:["bob","ann"],refereeUid:"gm"}],
    ...headers.map((h,i)=>[root+"/fights/"+(h.id??"f"+i),{phase:"over",createdAt:i+1,players:["bob"],...h}])];
  const game=campaign({saved:{docs}});
  const read=(uid,data={})=>game.request(uid,"oddCampaign",{cid,op:"history",...data});
  return {game,read};
}

test("O15 the first personal page finds a fight behind twenty unrelated battles",async()=>{
  const {game,read}=historyOf([{title:"Ogres"},...Array.from({length:20},()=>({players:["ann"]}))]);
  const result=await read("bob",{uid:"ann",referee:true});
  assert.deepEqual(result.rows.map(r=>r.title),["Ogres"]);
  assert.equal(result.next,null);
  const recent=await game.client("bob").api.recentPage(cid);
  assert.deepEqual(recent.rows,result.rows);
});

test("O15 pages fill through archives and skip records without leaking unrelated battles",async()=>{
  const {read}=historyOf(Array.from({length:82},(_,i)=>i>=41?{archivedAt:100+i}:{}));
  const first=await read("bob");
  assert.equal(first.rows.length,20);
  assert.equal(first.rows[0].fid,"f40");
  assert.equal((await read("bob",{cursor:first.next,archived:true})).code,"bad-request");
  const archived=await read("bob",{archived:true});
  assert.equal(archived.rows.length,20);
  assert.equal(archived.rows[0].fid,"f81");
  assert.equal((await read("bob",{cursor:{id:"bad/path",time:1}})).code,"bad-request");
});

test("O15 tied timestamps survive deleting the last visible row between pages",async()=>{
  const {game,read}=historyOf(Array.from({length:46},()=>({createdAt:100})));
  const first=await read("bob");
  const saved=game.save();
  saved.docs=saved.docs.filter(([path])=>path!==root+"/fights/"+first.next.id);
  const g=campaign({saved});
  const older=await g.client("bob").api.recentPage(cid,first.next);
  assert.equal(older.rows.length,20);
  assert.equal(new Set([...first.rows,...older.rows].map(r=>r.fid)).size,40);
});

test("O15 exhausted scan budget provides a continuation even for an empty page",async()=>{
  const {read}=historyOf([{},...Array.from({length:110},()=>({archivedAt:200}))]);
  const first=await read("bob");
  assert.equal(first.rows.length,0);
  assert.ok(first.next);
  const next=await read("bob",{cursor:first.next});
  assert.deepEqual(next.rows.map(h=>h.fid),["f0"]);
});
