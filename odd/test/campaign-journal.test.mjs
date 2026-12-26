import test from "node:test";
import assert from "node:assert/strict";
import {record,chapters,journalFeed} from "../../gcc/odd-journal.mjs";
const event=(text,kind="event",extra={})=>({uid:"world",text,kind,...extra});
test("only game events enter the journal",()=>{
  for(const e of [event("private","ruling"),event("Day 5. pretend","travel",{uid:"bob"}),event(" "),event(null)])assert.equal(record(e),null);
});
test("party days, turn labels and older undated entries stay distinct",()=>{
  const rows=[event("Day 9. Mug rested.","travel"),event("Day 43 · Mug escaped.","fight"),
    event("Fosscraig, turn 4: listening"),event("Mug hailed orcs","meeting",{journalDay:43,journalDungeon:true})].map(record);
  assert.deepEqual(chapters(rows).map(([d])=>d),[43,9,null]);
  assert.deepEqual(chapters(rows,"mUg","dungeon","43")[0][1],[rows[3]]);
  assert.equal(chapters(rows,"","fight")[0][1][0].text,"Mug escaped.");
  assert.equal(chapters(rows,"","dungeon","null")[0][1][0].kind,"dungeon");
});
test("pagination uses document cursors through chatter, refresh replaces updated journeys",async()=>{
  let allowed=true,fail=false;
  const docs=Array.from({length:32},(_,i)=>({id:String(i),data:()=>event("Day 1. Road","travel",{uid:i<30?"chat":"world"})}));
  function query(start=0){
    return {orderBy:()=>query(),startAfter:d=>query(docs.indexOf(d)+1),limit:n=>({get:async()=>{
      if(fail)throw Error("offline");
      return {docs:docs.slice(start,start+n)};
    }})};
  }
  const feed=journalFeed(query(),()=>allowed);
  await feed.read();assert.equal(feed.events.length,0);assert.ok(feed.more);
  fail=true;await assert.rejects(feed.read());fail=false;
  await feed.read();assert.equal(feed.events.length,2);assert.equal(feed.more,false);
  docs.splice(0,30);docs[0].data=()=>event("Day 1. Arrived","travel");
  await feed.read(true);assert.equal(feed.events.length,2);assert.match(feed.events[0].text,/Arrived/);
  allowed=false;await assert.rejects(feed.read(true));
});
