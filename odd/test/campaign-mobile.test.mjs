import test from "node:test";
import assert from "node:assert/strict";
import {mobileNavigation,mobileSection} from "../../gcc/odd-mobile.mjs";

test("campaign links select a visible phone section",()=>{
  for(const key of ["overview","party","sessions"])assert.equal(mobileSection(key),key);
  for(const key of ["tools","lore","history","fallen","vehicles","players","notes"])assert.equal(mobileSection(key),"more");
});

test("phone menu reads current tabs and forwards navigation to the existing handler",async t=>{
  const nav={setAttribute(){},querySelectorAll:()=>[],offsetWidth:320};
  const sheet={setAttribute(){},showModal(){this.open=true},close(){this.open=false}};
  const old=globalThis.document;
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document});
  globalThis.document={createElement:tag=>tag==="nav"?nav:sheet};
  let handler,selected,scrolled=false;
  const tab={dataset:{tab:"tools"},textContent:"Campaign details",click(){selected=this.dataset.tab;handler({target:{closest:()=>tab}})}};
  const tabs={after(){},querySelectorAll:()=>[tab],querySelector:()=>tab,addEventListener:(_,fn)=>handler=fn};
  const main={querySelectorAll:()=>[],querySelector:()=>({focus(){},scrollIntoView(){scrolled=true}})};
  mobileNavigation(main,tabs,"overview","odd/index.html?c=west",()=>"<svg/>");
  const event=key=>({target:{closest:()=>({dataset:{nav:key}})}});
  tab.textContent="Referee Tools & <settings>";
  nav.onclick(event("more"));
  assert.ok(sheet.open);
  assert.match(sheet.innerHTML,/Referee Tools &amp; &lt;settings&gt;/);
  assert.doesNotMatch(sheet.innerHTML,/Upload banner/);
  sheet.onclick(event("tools"));
  await Promise.resolve();
  assert.equal(sheet.open,false);
  assert.equal(selected,"tools");
  assert.equal(scrolled,true);
});
