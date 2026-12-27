import test from "node:test";
import assert from "node:assert/strict";
import {battleReader,memorial,byDeath,report} from "../../gcc/odd-history.mjs";
import {retainerBoxHtml} from "../village-ui.mjs";

test("retainer search separates the fee from the minimum and explains raises",()=>{
  const html=applicant=>retainerBoxHtml({view:{},rs:{CLASS_LABEL:{}},dayOf:()=>5},{coins:{gp:105},applicant},[],{kind:"village"},"Langstead");
  assert.match(html(),/Minimum offer 100 gp.*Search costs are separate/s);
  assert.match(html(),/too little/);
  assert.match(html({name:"El",place:"Langstead",day:5,last:150}),/Minimum offer 151 gp/);
});
test("personal history pages by snapshot, checks direct lookups and account changes",async()=>{
  const docs=Array.from({length:22},(_,i)=>({id:String(i),exists:true,data:()=>({createdAt:1,players:[i===21?"other":"me"]})}));
  let allowed=true;
  const query={orderBy(){return this},startAfter(d){assert.equal(d,docs[19]);this.start=20;return this},
    limit(n){return {get:async()=>({docs:docs.slice(this.start||0,(this.start||0)+n)})}}};
  const r=battleReader({where(...a){assert.deepEqual(a,["players","array-contains","me"]);return query},doc:id=>({get:async()=>docs[id]})},"me",()=>allowed);
  assert.equal((await r.page()).length,20);assert.ok(r.more);
  assert.equal((await r.page()).length,1);assert.equal(r.more,false);
  assert.equal(r.loaded.length,21);assert.equal(await r.find("21"),null);
  assert.equal((await r.find("3")).id,"3");
  allowed=false;await assert.rejects(r.find("3"));
});
test("memorial honors the death record and ignores an earlier surviving battle",()=>{
  const c={name:"A",lastBattle:{dead:false,fid:"wrong",day:23},death:{day:26,where:"Keep",fid:"right"}};
  assert.equal(memorial(c).fid,"right");
  assert.equal(memorial({lastBattle:c.lastBattle}).day,undefined);
  assert.equal([{name:"Old"},c].sort(byDeath)[0],c);
});
test("reports escape recorded names, notes and show slain and lost levels",()=>{
  const html=report({settled:{note:"<img>",awards:[{name:"<b>",lost:1,dead:true,xp:0}]}});
  assert.match(html,/Slain/);assert.match(html,/Levels lost 1/);assert.match(html,/&lt;b&gt;/);
  assert.doesNotMatch(html,/<img>/);
});
