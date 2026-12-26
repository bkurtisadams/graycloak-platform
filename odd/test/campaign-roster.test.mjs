import test from "node:test";
import assert from "node:assert/strict";
import {access,quickSheet} from "../../gcc/odd-roster.mjs";
import {levelOf} from "../../packages/odd-chainmail-rules/src/roster.mjs";

test("campaign sheet and play access follow game ownership including overrides",()=>{
  const c={owner:"a",ownership:{default:2,a:3,b:0,c:1,d:3}};
  for(const id of "abcde")assert.equal(access(c,id,true),levelOf(c,id));
  assert.equal(access(c,"b",false),3);
  assert.equal(access({owner:"a"},"a",true),3);
  assert.equal(access({owner:"a"},"b",true),1);
});
test("quick sheet escapes equipment and spells and excludes private notes",()=>{
  const html=quickSheet({abilities:{dex:16},items:[{key:"<img>",qty:2}],remembered:["<b>"],notes:"private"});
  assert.match(html,/16/);
  assert.match(html,/&lt;img&gt; × 2/);
  assert.match(html,/&lt;b&gt;/);
  assert.doesNotMatch(html,/<img>|private/);
});
