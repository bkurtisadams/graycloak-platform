// Run with Node 22+, playwright-core and Chromium. All page requests are
// intercepted locally, including the Firebase adapter. No credentials needed.
import { createRequire } from "node:module";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { campaign, arrive, root, cid, playBattle } from "./support/expedition.mjs";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const scenario = process.env.TEST_M1 ? "multiplayer" : process.env.TEST_CANCEL ? "cancel" : process.env.TEST_ESCAPE ? "escape" : process.env.TEST_PARTY ? "party" : "expedition";
const output = (process.env.ODD_RESULTS || "odd-test-results") + "/" + scenario;
const consoleErrors = [];
let step = "prepare characters and encounter";
function mark(label) {
  step = label;
  console.log("[" + scenario + "] " + step);
}
mark(step);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const base = new URL("../../../", import.meta.url);
const trip = process.env.TEST_M1 ? await (await import("./support/multiplayer.mjs")).setup() : await arrive({ multi: true, seed: 7, torches: true });
let g=trip.g;
const { fid, players, bob, go, walk } = trip;
const path = root + "/fights/" + fid;
const header = () => g.read(path);
let holdReply, accepted, campRequests=0;
const pages = new Map(),
  errors = [];
function records(uid) {
  return Object.fromEntries(
    g.save().docs.filter(([key, v]) => {
      if (process.env.TEST_M1 && key.startsWith(root+"/fights/")) {
        const [id,kind,viewer] = key.slice(root.length+8).split("/");
        if (!kind) return uid==="ref" || v.players.includes(uid);
        return ["views","feeds","chat"].includes(kind) && viewer===(uid==="ref"?"referee":uid);
      }
      if (key === root || key === path) return true;
      if (key.startsWith(root + "/characters/")) return uid==="ref" || v.owner === uid;
      return (
        key === path + "/views/" + (uid==="ref"?"referee":uid) ||
        ["feeds", "chat"].some((k) => key.startsWith(path + "/" + k + "/" + uid + "/entries/"))
      );
    }),
  );
}
async function player(uid, width, height, inFight=true) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 500,
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(15000);
  pages.set(uid, page);
  await page.context().tracing.start({ screenshots:true, snapshots:true, sources:false });
  page.on("console", msg => {
    if (msg.type() === "error" && consoleErrors.length < 100)
      consoleErrors.push({uid, text:msg.text().slice(0,500), url:msg.location().url});
  });
  page.on("pageerror", (e) => errors.push(e.stack));
  await page.exposeFunction("callService", async (name, data) => {
    if(name==="oddWorld" && data.op==="camp") campRequests++;
    const result = await g.request(uid, name, data);
    if (name==="oddWorld" && ["companySave","delveStairs","delveLight","parley","move","enter","camp","rest","lead","party","delveParty","delveLead"].includes(data.op) && result.ok) {
      for (const [id,p] of pages) await p.evaluate(d=>window.updateDocs(d),records(id));
    }
    if (name === "oddAction") {
      assert.ok(result.ok || (data.action?.type==="settle" && result.code==="settled"), result.error);
      if (holdReply) {
        accepted();
        await holdReply;
      }
      for (const [id, p] of pages)
        if (await p.evaluate(() => navigator.onLine))
          await p.evaluate((d) => window.updateDocs(d), records(id));
    }
    return result;
  });
  await page.exposeFunction("readPlayerRecords", () => records(uid));
  await page.addInitScript((id) => {
    window.playerId = id;
  }, uid);
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin !== "https://expedition.test" ||
      !/^\/(odd|packages)\/.*\.(html|css|m?js|webp)$/.test(url.pathname)
    )
      return route.abort();
    const shim = url.pathname === "/odd/online.mjs" && !url.searchParams.has("actual");
    const file = shim
      ? new URL("support/browser-sdk.mjs", import.meta.url)
      : new URL(url.pathname.slice(1), base);
    const body = await readFile(file).catch(() => null);
    if (!body) return route.abort();
    await route.fulfill({
      body,
      headers: {
        "content-type": file.pathname.endsWith(".html")
          ? "text/html"
          : file.pathname.endsWith(".css")
            ? "text/css"
            : file.pathname.endsWith(".webp")
              ? "image/webp"
              : "text/javascript",
      },
    });
  });
  await page.goto("https://expedition.test/odd/combat-grid.html?c=" + cid);
  if(inFight)await synced(page);
  return page;
}
async function synced(page) {
  await page.waitForFunction(
    (rev) => window.playerApi?.fight?.ready && window.playerApi.fight.rev === rev,
    header().rev,
  );
  await page.locator("#map").waitFor({state:"visible"});
}
try {
  if (process.env.TEST_M1) {
    mark("route three fights and keep Langstead outside combat");
    const {stand,lower}=await import("./support/multiplayer.mjs");
    const {A,B,C,D}=trip;
    const town=await player(D[0].uid,1366,768,false);
    await town.waitForFunction(()=>window.playerApi);
    const up=await stand(A[0],"fosscraig-1");
    const down=await stand(B[0],lower);
    const road=await stand(C[0]);
    const publish=async()=>{for(const [id,p] of pages) await p.evaluate(d=>window.updateDocs(d),records(id));};
    await publish();
    const onBoard=(p,id)=>p.waitForFunction(fid=>window.playerApi?.fight?.ready && window.playerApi.fight.fid===fid,id);
    const a=await player(A[0].uid,1366,768,false);
    const b=await player(B[0].uid,390,844,false);
    const c=await player(C[0].uid,1366,768,false);
    const gm=await player("ref",1366,768,false);
    await Promise.all([onBoard(a,up.fid),onBoard(b,down.fid),onBoard(c,road.fid),onBoard(gm,up.fid)]);
    assert.equal(await town.evaluate(()=>window.playerApi.fight),null);
    await b.reload();
    await onBoard(b,down.fid);
    mark("M1.2 referee directory, search and local switching");
    assert.equal(await a.locator("#tkActive").evaluate(el=>el.hidden),true);
    await gm.locator('[data-sbtab="tracker"]').click();
    await gm.locator("#tkActive").click();
    const directory=gm.locator("#activeBattles");
    await directory.locator("article").nth(2).waitFor();
    await directory.locator("input").fill("fosscraig-2");
    await directory.locator('[data-battle="'+down.fid+'"]').waitFor();
    assert.equal(await directory.locator("article").count(),1);
    await directory.locator("article button").click();

    await onBoard(gm,down.fid);
    mark("M1.1 private background subscription, phone switch and resume");
    const {manual}=await import("./support/manual.mjs");
    const {createPC}=await import("./support/multiplayer.mjs");
    const reserve={uid:B[0].uid,id:await createPC(B[0],"Reserve")};
    const added=await manual(g,"patrol",reserve);
    assert.ok(added.ok,added.error);
    await publish();
    await onBoard(b,down.fid);
    await b.waitForFunction(()=>document.querySelector("#otherBattle").title==="Patrol patrol");
    assert.equal(await c.locator("#otherBattle").evaluate(el=>el.hidden),true);
    await b.locator("#otherBattle").evaluate(el=>el.click());
    await onBoard(b,"patrol");
    await b.reload();
    await onBoard(b,"patrol");
    await onBoard(gm,down.fid);
    await gm.locator("#tkActive").evaluate(el=>el.click());
    await directory.locator('[data-battle="patrol"]').waitFor();
    assert.equal(await directory.locator("article").count(),4);
    await gm.setViewportSize({width:360,height:740});
    assert.ok(await directory.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const patrol=g.read(root+"/fights/patrol");
    const closed=await g.request("ref","oddAction",{cid,fid:"patrol",rev:patrol.rev,rules:patrol.rules,action:{type:"cancel"}});
    assert.ok(closed.ok,closed.error);
    await publish();
    await onBoard(b,down.fid);
    await directory.locator('[data-battle="patrol"]').waitFor({state:"detached"});
    assert.equal(await directory.locator("article").count(),3);
    await directory.locator("[data-close]").click();
    await gm.setViewportSize({width:1366,height:768});
    assert.equal(await b.locator("#otherBattle").evaluate(el=>el.hidden),true);
    await gm.locator("#tkNew").evaluate(el=>el.click());
    await gm.waitForFunction(()=>!window.playerApi.fight);
    await gm.locator("#returnToScene").evaluate(el=>el.click());
    await onBoard(gm,down.fid);
    await gm.locator("#tkFight").evaluate((el,id)=>{el.value=id;el.dispatchEvent(new Event("change"));},down.fid);
    await onBoard(gm,down.fid);
    const {rev,rules}=g.read(root+"/fights/"+up.fid);
    const cancelled=await g.request("ref","oddAction",{cid,fid:up.fid,rev,rules,action:{type:"cancel"}});
    assert.ok(cancelled.ok,cancelled.error);
    await publish();
    await a.waitForFunction(()=>!window.playerApi.fight);
    await Promise.all([onBoard(b,down.fid),onBoard(c,road.fid),onBoard(gm,down.fid)]);
    assert.equal(await town.evaluate(()=>window.playerApi.fight),null);
    assert.deepEqual(errors,[]);
    console.log("PASS three independent fights, town, reload, referee switching and cancellation");
  } else {
  mark("load both players in Chromium " + browser.version());
  const desktop = await player("bob", 1366, 768),
    phone = await player("ann", 390, 844);
  mark("referee restart updates both player boards");
  const restarted=await g.request("ref","oddAction",{cid,fid,rev:header().rev,rules:header().rules,action:{type:"restart"}});
  assert.equal(restarted.ok,true,restarted.error);
  for (const [id,p] of pages) await p.evaluate(d=>window.updateDocs(d),records(id));
  await Promise.all([synced(desktop),synced(phone)]);
  if(process.env.TEST_CANCEL) {
    mark("referee reviews dungeon generation and saves encounter settings");
    assert.equal(await desktop.locator("#setEncounters").count(),0);
    const referee=await player("ref",1280,800);
    await referee.locator('[data-sbtab="settings"]').click();
    await referee.locator("#setEncounters").click();
    const desk=referee.locator("#dlgBody");
    await desk.locator('[name="scope"]').selectOption("fosscraig-1");
    await desk.getByText("Report refreshed.",{exact:true}).waitFor();
    await desk.locator('[name="percent"]').selectOption("50");
    await desk.locator('[name="faces"]').selectOption("2");
    await desk.getByText("Save settings",{exact:true}).click();
    await desk.getByText("Settings saved.",{exact:true}).waitFor();
    assert.equal(g.read(root).encounterRules.percent,50);
    await referee.locator("#dlgClose").click();
    await referee.locator("#setEncounters").click();
    assert.equal(await desk.locator('[name="faces"]').inputValue(),"2");
    await referee.close();
    pages.delete("ref");
    const result=await g.request("ref","oddAction",{cid,fid,rev:header().rev,rules:header().rules,action:{type:"cancel"}});
    assert.ok(result.ok,result.error);
    for(const [id,p] of pages) {
      await p.evaluate(d=>window.updateDocs(d),records(id));
      await p.locator("#dvSvg").waitFor({timeout:6000});
      assert.equal(await p.evaluate(()=>!!window.playerApi.fight),false);
    }
    assert.equal(g.read(root).live,null);
    assert.deepEqual(errors,[]);
    console.log("PASS cancellation returns both clients to exploration");
  } else if (process.env.TEST_ESCAPE) {
    mark("automatic escape and battle report");
    // Publish the same completed revision to both clients. Neither clicks Back.
    const saved=g.save();
    for (const [key,v] of saved.docs) {
      if (key!==path && key!==path+"/server/state" && !key.startsWith(path+"/views/")) continue;
      Object.assign(v,{rev:header().rev+1,phase:"over",winner:"escape"});
      for(const f of v.figures??[]) if(f.charId) {
        Object.assign(f,{status:"withdrew",escapeAt:{x:7,y:1}});
        if(f.charId===bob.id) f.escapeDistraction="treasure";
      }
    }
    // An older personal report must survive a full page of unrelated fights.
    const created=header().createdAt;
    for(let i=1;i<=24;i++) {
      saved.docs.push([root+"/fights/other"+i,{createdAt:created+i,players:["other"],title:"Private fight"}]);
      saved.docs.push([root+"/fights/report"+i,{createdAt:created-i,players:["bob","ann"],title:"Old expedition "+i,phase:"over",settled:{result:"Victory"}}]);
    }
    g=campaign({saved});
    await Promise.all([...pages].map(([id,p])=>p.evaluate(d=>window.updateDocs(d),records(id))));
    for(const page of [desktop,phone]){
      await page.locator('#dvSvg').waitFor({timeout:6000});
      assert.match(await page.locator("#afterBattle").innerText(),/Successful escape.*1 gp.*2 turns/s);
      await page.locator("#afterBattle [data-report]").click();
      assert.match(await page.locator("#dlgBody").innerText(),/1 gp/);
      await page.locator("#dlgClose").click();
      await page.locator('[data-sbtab="tracker"]').click();
      await page.locator("#tkHistory").click({timeout:4000});
      const history=page.locator("#battleHistory");
      await history.locator("summary").first().click({timeout:4000});
      assert.match(await history.innerText(),/1 gp/);
      assert.equal(await history.locator("[data-toggle]").count(),0);
      assert.ok(await history.evaluate(n=>n.scrollWidth<=n.clientWidth));
      await history.locator("input").fill("not-in-this-fight");
      assert.equal(await history.locator("summary:visible").count(),0);
      await history.locator("input").fill("Brom");
      assert.equal(await history.locator("summary:visible").count(),1);
      assert.equal(await history.locator("summary").count(),20);
      await history.locator("input").fill("Old expedition 24");
      await history.locator("[data-more]").click();
      await history.locator("summary:visible").first().waitFor();
      assert.equal(await history.locator("summary").count(),25);
      assert.equal(await history.locator("summary:visible").count(),1);
      assert.ok(await history.locator("[data-more]").isHidden());
      assert.doesNotMatch(await history.textContent(),/Private fight/);
      await history.locator("[data-close]").click();
    }
    assert.equal(g.read(root).live,null);
    assert.deepEqual(errors,[]);
    console.log("PASS automatic escape return and report on desktop and phone");
  } else {
  mark("disconnect phone and elect movement");
  const initial = header().rev;
  await phone.context().setOffline(true);
  await phone.locator("#connectionNotice").waitFor({ state: "visible" });
  assert.equal(await phone.evaluate(() => playerApi.fight.ready), false);
  await desktop.locator('[data-elect="move"]:visible, #electFirst:visible').first().click();
  await desktop.waitForFunction((r) => window.playerApi.fight.rev > r, initial);
  assert.equal(header().step, "move-A");
  assert.equal(await phone.evaluate(() => playerApi.fight.rev), initial);
  await phone.evaluate((d) => window.updateDocs(d), records("ann"));
  mark("reconnect phone and submit movement");
  await phone.context().setOffline(false);
  await synced(phone);
  await phone.locator("#connectionNotice").waitFor({ state: "hidden" });
  const before = header().rev;
  mark("G5 active character and local switching");
  const picker=desktop.locator("[data-turn-picker]");
  assert.equal(await picker.locator("option").count(),2);
  assert.equal(await phone.locator("[data-turn-picker] option").count(),1);
  await picker.selectOption({index:1});
  await desktop.locator("[data-turn-focus]").click();
  assert.equal(await desktop.locator("[data-fig]:has([data-acting])").getAttribute("data-fig"),await picker.inputValue());
  await picker.selectOption({index:0});
  assert.equal(header().rev,before);
  await phone.locator("#autoToggle").click();
  assert.match(await phone.locator("#autoSummary").innerText(), /Ada.*Goblin/);
  assert.ok(await phone.locator("#autoSolo").isHidden());
  await phone.locator("#autoCancel").click();
  assert.equal(header().rev, before);
  await phone.locator("#phaseSubmitFor [data-action-scene=combat][data-mode=act]").waitFor();
  mark("mobile drawer and camera");
  const frame=()=>phone.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const checkMobile=async()=>{
    await frame();
    // A ResizeObserver may still be fitting the board after rotation.
    await phone.waitForFunction(()=>{
      const key=["#map","#phaseSubmitButton","#logpanel","#drawerToggle"].map(s=>{
        const b=document.querySelector(s).getBoundingClientRect();
        return [b.x,b.y,b.width,b.height].join(",");
      }).join("/");
      if(window.lastLayout?.key!==key) window.lastLayout={key,since:performance.now()};
      return performance.now()-window.lastLayout.since>=100;
    });
    const dims=await phone.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      return {map:box("#map").height,submit:box("#phaseSubmitButton").bottom,
        tabs:box("#logpanel").top,width:document.documentElement.scrollWidth,screen:innerWidth,
        toolbar:box("#drawerToggle").right};
    });

    assert.ok(dims.map>=100 && dims.submit<=dims.tabs+1 && dims.width<=dims.screen+1 && dims.toolbar<=dims.screen+1,JSON.stringify(dims));
  };
  const drawer=phone.locator("#drawerToggle");
  await drawer.waitFor();
  await checkMobile();
  assert.equal(await drawer.getAttribute("aria-expanded"),"false");
  await drawer.click();
  await phone.locator("#actionbar").waitFor();
  await checkMobile();
  await drawer.click();
  await phone.locator("#moreTools").click();
  await phone.locator("#touchTracker").waitFor();
  await phone.locator("#moreTools").click();
  await phone.locator("#focusFigure").click();
  await phone.locator("#fit").click();
  await phone.setViewportSize({width:844,height:390});
  await checkMobile();
  await drawer.click();
  await checkMobile();
  await drawer.click();
  await phone.setViewportSize({width:320,height:640});
  await checkMobile();
  await phone.setViewportSize({width:390,height:844});
  await checkMobile();
  assert.equal(header().rev,before);
  await phone.locator("#phaseSubmitButton").click();
  await phone.waitForFunction((r) => window.playerApi.fight.rev > r, before);
  await synced(desktop);
  assert.equal(header().rev, before + 1);
  assert.deepEqual(header().waitingOn, ["bob"]);
  mark("reload after handoff");
  // A full reload must not resubmit the last move or return to initiative.
  await phone.reload();
  await synced(phone);
  assert.equal(header().rev, before + 1);
  assert.deepEqual(header().waitingOn, ["bob"]);
  const publish = async () => {
    for (const [uid, p] of pages) await p.evaluate((d) => window.updateDocs(d), records(uid));
  };
  const scene = async (name, selector) => {
    for (const page of pages.values()) {
      await page
        .locator('body[data-scene="' + name + '"] ' + selector)
        .first()
        .waitFor({ state: "visible" });
    }
  };
  const cdp = await phone.context().newCDPSession(phone);
  const pinch = async (selector) => {
    const map = phone.locator(selector);
    const box = await map.evaluate(node => node.getBoundingClientRect().toJSON());
    const x = box.x + box.width * 0.5,
      y = box.y + box.height * 0.57;
    const width = () => map.evaluate((node) => node.viewBox.baseVal.width);
    const start = await width();
    const touch = (type, d) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: d
          ? [
              { x: x - d, y, id: 1 },
              { x: x + d, y, id: 2 },
            ]
          : [],
      });
    await touch("touchStart", 34);
    await touch("touchMove", 48);
    await touch("touchMove", 68);
    await touch("touchEnd", 0);
    await phone.waitForFunction(({selector,start})=>document.querySelector(selector)?.viewBox.baseVal.width<start,
      {selector,start},{timeout:3000});
    assert.ok((await width()) < start, "pinch zooms " + selector);
  };
  const camera = async (selector, fit, party, zoom) => {
    const map = desktop.locator(selector);
    const view = () =>
      map.evaluate((node) => {
        const { x, width } = node.viewBox.baseVal;
        return { center: x + width / 2, width };
      });
    mark("pan " + selector);
    // Character subscriptions schedule a 400 ms refresh. Two adjacent frames
    // can both show the old map. Require stable identity and layout across it.
    let pan;
    for (let attempt = 0; attempt < 2; attempt++) {
      await desktop.locator(party).click();
      await desktop.waitForFunction(sel => {
        const svg = document.querySelector(sel);
        if (!svg?.clientWidth) return false;
        const rect = svg.getBoundingClientRect();
        const key = [rect.x,rect.y,rect.width,rect.height,svg.getAttribute("viewBox")].join("/");
        const prev = window.cameraProbe;
        if (prev?.svg !== svg || prev.key !== key)
          window.cameraProbe = {svg,key,since:performance.now()};
        return performance.now() - window.cameraProbe.since >= 550;
      }, selector);
      const initial = await view();
      const b = await map.evaluate(node => node.getBoundingClientRect().toJSON());
      const x = b.x + b.width * 0.37, y = b.y + b.height * 0.54;
      await desktop.mouse.move(x, y);
      await desktop.mouse.down();
      try { await desktop.mouse.move(x + 48, y, { steps: 4 }); }
      finally { await desktop.mouse.up(); }
      pan = await view();
      const replaced = await map.evaluate(node => node !== window.cameraProbe.svg);
      if (replaced && !attempt) {
        console.warn("SVG replaced during gesture, repeating on the live board", selector);
        continue;
      }
      assert.ok(!replaced, "Board repeatedly replaced during pan " + selector);
      assert.ok(pan.center < initial.center, "pan " + selector + " " + JSON.stringify({initial,pan}));
      break;
    }
    mark("zoom, fit and touch " + selector);
    await desktop.locator(zoom).click();
    const closer = await view();
    assert.ok(closer.width < pan.width);
    assert.ok(Math.abs(closer.center - pan.center) < 0.01);
    await desktop.locator(fit).click();
    assert.equal(await desktop.locator(fit).getAttribute("aria-pressed"), "true");
    await map.press("Home");
    assert.equal(await desktop.locator(party).getAttribute("aria-pressed"), "true");
    await pinch(selector);
    await phone.locator(party).click();
  };
  mark("combat camera");
  await scene("combat", "#map");
  await phone.locator("#zOut").click();
  await phone.locator("#zOut").click();
  await pinch("#map");
  await phone.locator("#fit").click();
  assert.equal(header().rev, before + 1);
  try {
    mark("automatic round and cancellation");
    // Bob controls two figures. Ann's submitted movement must stay untouched.
    const round = header().round;
    await desktop.locator("#autoToggle").click();
    assert.match(await desktop.locator("#autoSummary").innerText(), /Brom.*Light Footman/);
    assert.ok(await desktop.locator("#autoSolo").isHidden());
    // Stop while the first approach is already accepted but its reply is in transit.
    const revision = header().rev;
    let release;
    const committed = new Promise(resolve => { accepted = resolve; });
    holdReply = new Promise(resolve => { release = resolve; });
    try {
      await desktop.locator("#autoRound").click();
      let timer;
      try {
        await Promise.race([committed, new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error("Automatic approach never committed")), 15000);
        })]);
      } finally { clearTimeout(timer); }
      await desktop.locator("#autoCancel").click();
      assert.equal(header().rev, revision + 1);
    } finally {
      holdReply = null;
      release();
    }
    await synced(desktop);
    assert.equal(header().rev, revision + 1);
    if(scenario==="party"){
      mark("G5 manual handoff then movement-only automation");
      const first=await picker.inputValue();
      await desktop.locator("#phaseSubmitButton").click();
      await desktop.waitForFunction(id=>document.querySelector("[data-turn-picker]")?.value!==id,first);
      await synced(desktop);
      assert.match(await desktop.locator(".turn-count").innerText(),/1.2 done/);
      await desktop.locator("#autoToggle").click();
      await desktop.locator("#autoPhase").click();
      await desktop.locator("#autoPanel").waitFor({state:"hidden",timeout:6000});
      assert.equal(header().round,round);
      assert.equal(header().step,"orders");
    }
    await desktop.locator("#autoToggle").click();
    await desktop.locator("#autoRound").click();
    await desktop.locator("#autoPanel").waitFor({ state: "hidden", timeout: 6000 });
    assert.equal(header().round, round + 1);
    assert.deepEqual(header().waitingOn, ["ann", "bob"]);
    await synced(phone);
    await playBattle(trip);
    await publish();
    mark("battle settlement");
    await scene("aftermath", "#step");
    await desktop.locator("#step").click();
    await scene("delve", "#dvSvg");
    const expandMap=async selector=>{
      const toggle=phone.locator(".map-drawer-toggle");
      const map=phone.locator(selector);
      await toggle.waitFor();
      const size=await map.boundingBox();
      await toggle.click();
      await frame();
      assert.ok((await map.boundingBox()).height>size.height);
      await toggle.click();
      await frame();
      assert.equal(await toggle.getAttribute("aria-expanded"),"true");
    };
    mark("G4 expedition status and supplies with folded controls");
    for(const page of [desktop,phone]){
      const status=page.locator(".exp-status");
      assert.match(await status.innerText(),/Turn .*min/);
      assert.match(await status.innerText(),/Rest in/);
      assert.ok(await status.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await phone.locator(".map-drawer-toggle").click();
    await phone.locator("[data-exp-light]").click();
    await phone.locator(".exp-report").waitFor({timeout:5000});
    assert.match(await phone.locator(".exp-report").innerText(),/Brom leads/);
    await phone.locator(".delve-pack form button").click();
    mark("close dungeon marching order");
    await desktop.locator(".march-edit > summary").click();
    await desktop.locator("[data-march-done]").click();
    assert.equal(await desktop.locator(".march-edit[open]").count(),0);
    await expandMap("#dvSvg");
    await camera("#dvSvg", "[data-view=all]", "[data-view=party]", "[data-view=in]");
    mark("dungeon supplies and stairs");
    for (const page of [desktop,phone]) {
      await page.locator(".pack-open").click();
      assert.match(await page.locator(".delve-pack").innerText(),/Torches.*Lanterns.*Oil/);
      await page.locator(".delve-pack form button").click();
      await page.locator("[data-stairs]").click();
      assert.match(await page.locator(".walk-prompt").innerText(),/stairs/i);
      await page.locator("[data-cancel]").click();
    }
    await desktop.locator(".pack-open").click();
    desktop.once("dialog",dialog=>dialog.accept());
    await desktop.locator("[data-fuel=extinguish]").click();
    await phone.locator(".pack-open").filter({hasText:"Light a torch"}).waitFor();
    assert.equal(await phone.locator("[data-exp-light]").innerText(),"Dark");
    await phone.locator(".pack-open").click();
    await phone.locator("[data-fuel=torch]").click();
    for (const page of [phone,desktop]) await page.locator(".pack-open").filter({hasText:"6 turns"}).waitFor({timeout:5000});
    assert.equal(trip.ch(players[1]).items.find(i=>i.key==="torches").units,5);
    assert.equal(g.read(root).live, null);
    assert.equal(await desktop.locator("[data-dv=end]").count(), 1);
    assert.equal(await desktop.locator("[data-dv=search], [data-dv=rest]").count(), 0);
    await phone.locator("[data-action-scene=dungeon][data-mode=wait]").waitFor();
    assert.match(await phone.locator("[data-guide]").innerText(), /Brom controls movement/);
    assert.equal(await phone.locator("[data-dv]").count(), 0);
  } finally {
    players.forEach((p) => p.api.closeFight());
  }
  mark("exit dungeon");
  await go("delveEnd");
  g.setDice(2);
  await go("delveDoor", { at: { x: 8, y: 1 }, act: "force" });
  mark("Fosscraig stair round trip");
  await walk(3);
  await publish();
  const stairs=desktop.locator('[data-dv="stairs"]');
  await stairs.filter({hasText:"Level 2"}).click();
  await stairs.filter({hasText:"Level 1"}).waitFor();
  assert.match(await desktop.locator(".exp-status").innerText(),/L2/);
  for(const page of [desktop,phone])await page.waitForFunction(()=>document.querySelector("#crumb")?.textContent.includes("Level 2"));
  for(const p of players)assert.equal(trip.ch(p).under.lid,"fosscraig-2");
  await phone.reload();
  await phone.locator("#dvSvg").waitFor();
  assert.match(await phone.locator("#crumb").textContent(),/Level 2/);
  assert.equal(await phone.locator('[data-dv="stairs"]').count(),0);
  for(const page of [desktop,phone])assert.match(await page.locator("[data-barracks]").textContent(),/Relief Stair.*Seals 0\/3/);
  await stairs.click();
  await stairs.filter({hasText:"Level 2"}).waitFor();
  for(const p of players)assert.equal(trip.ch(p).under.lid,"fosscraig-1");
  await walk(1);
  await go("delveLeave");
  await publish();
  await scene("wilderness", "#wHexSvg");
  mark("G7 return summary on desktop and phone");
  for(const page of [desktop,phone]){
    await page.locator("#tripReport").click();
    const report=page.locator("#tripReview");
    assert.match(await report.innerText(),/deepest level 2/);
    assert.match(await report.innerText(),/treasure XP/);
    assert.ok(await report.evaluate(el=>el.scrollWidth<=el.clientWidth));
    await report.locator("button").click();
  }
  await desktop.waitForFunction(
    () => document.querySelector(".ps-dock")?.getBoundingClientRect().bottom <= innerHeight,
    null,
    { timeout: 3000 },
  );
  await phone.locator(".map-drawer-toggle").click();
  await phone.locator("#mapActionPanel").waitFor({state:"hidden"});
  await phone.locator(".map-drawer-toggle").click();
  await camera("#wHexSvg", "#wFit", "#wCenter", "#wIn");
  assert.equal(await phone.locator("#pbEnter, #pbCamp").count(), 0);
  assert.match(await phone.locator(".pb-day").innerText(), /follow automatically/);
  assert.match(await desktop.locator(".pb-day").innerText(), /Outside Fosscraig/);
  assert.equal(await desktop.locator("#pbEnter").innerText(),"Return to dungeon");
  assert.equal(await desktop.locator("#pbEnter.done").count(),0);
  await desktop.locator("#roadTown").click();
  assert.match(await desktop.locator(".road-review").innerText(),/Langstead/);
  assert.equal(trip.ch(bob).where,"Fosscraig");
  await desktop.locator("#roadCancel").click();
  assert.match(await desktop.locator("#pbCamp").innerText(), /2 encounter checks/);
  mark("G9 plan a distant river crossing without moving the party");
  assert.equal(await phone.locator("#roadDest").count(),0);
  await desktop.locator('#wHexSvg [data-w-hex="0,1"]').dispatchEvent("click");
  await desktop.locator("#routeFit").click();
  assert.equal(await desktop.locator("#routeAhead").count(),1);
  await desktop.locator(".route-review summary").click();
  assert.ok(await desktop.locator(".route-review li").count()>=2);
  await desktop.locator("#routeSave").click();
  await desktop.locator("#routeResume").click();
  await desktop.locator("#roadCancel").click();
  await desktop.locator("#routeClear").click();
  assert.equal(await desktop.locator("#routeResume").count(),0);
  assert.equal(trip.ch(bob).where,"Fosscraig");
  await desktop.locator("#wCenter").click();
  mark("travel preview and party follow");
  const origin=trip.ch(bob);
  await desktop.locator("#pbCamp").click();
  assert.match(await desktop.locator(".road-review").innerText(),/2 encounter checks/);
  await desktop.locator("#roadCancel").click();
  await desktop.locator('#wHexSvg [data-w-hex="1,-1"]').click();
  assert.equal(await desktop.locator("#roadLine circle").count(),1);
  assert.match(await desktop.locator(".road-review").innerText(),/5 mi/);
  assert.deepEqual(trip.ch(bob).hex,origin.hex);
  assert.equal(trip.ch(bob).day,origin.day);
  await desktop.locator("#roadGo").click();
  await phone.waitForFunction(
    () => {
      const b = document.querySelector("#wHexSvg")?.viewBox.baseVal;
      const token = document.querySelector(".w-pt.on");
      return (
        b &&
        token?.dataset.hexk === "1,-1" &&
        Math.abs(b.x + b.width / 2 - Number(token.dataset.x)) < 0.1 &&
        Math.abs(b.y + b.height / 2 - Number(token.dataset.y)) < 0.1
      );
    },
    null,
    { timeout: 3000 },
  );
  await desktop.locator("#pbCamp").click();
  assert.match(await desktop.locator(".road-review").innerText(),/give up/);
  await desktop.locator("#roadCancel").click();
  mark("return to town on a narrow screen");
  await desktop.setViewportSize({width:390,height:844});
  await desktop.locator("#roadDest").selectOption("0,0");
  assert.match(await desktop.locator(".road-review").innerText(),/Langstead/);
  assert.ok(await desktop.locator("#roadGo").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  await desktop.locator("#roadGo").click();
  await scene("settlement", ".vgscene");
  await desktop.setViewportSize({width:1366,height:768});
  await phone.reload();
  await scene("settlement", ".vgscene");
  await desktop.waitForFunction(
    () => document.querySelector(".vg-dock")?.getBoundingClientRect().bottom <= innerHeight,
    null,
    { timeout: 3000 },
  );
  if(scenario==="expedition"){
    mark("G3 referee village excludes dungeon levels");
    const gm=await player("ref",1280,800,false);
    await gm.locator('[data-sbtab="scenes"]').click();
    mark("M3 create a two-level ruin in Scenes");
    await gm.locator("#scSites").click();
    const editor=gm.locator("#siteEditor");
    await editor.locator('[name=title]').fill("Old Keep");
    await editor.locator('[name=q]').fill("3");
    await editor.locator('[name=r]').fill("-3");
    await editor.locator('[name=kind]').selectOption("ruin");
    await editor.locator('[name=depth]').fill("2");
    await editor.locator('[type=submit]').click();
    await gm.locator('[data-sc-dungeon^="site-"]').nth(1).waitFor();
    await gm.locator('[data-sc-place="Langstead"]').click();
    await gm.locator(".vgscene").waitFor();
    await gm.waitForFunction(()=>!document.querySelector("[data-sc-dungeon]"));
    assert.equal(await gm.locator(".vgscene [data-ps-open]").count(),2);
    await gm.locator("[data-sc-kingdom]").click();
    await gm.locator("[data-sc-dungeon]").first().waitFor();
    await gm.close();
    pages.delete("ref");
  }
  mark("G11 fold the town panel and restore the map");
  const townToggle=phone.locator(".vgscene .map-drawer-toggle");
  await townToggle.waitFor();
  const village=phone.locator(".vgbox");
  const dockHeight=(await village.boundingBox()).height;
  await townToggle.click();
  await phone.locator(".vg-dock").waitFor({state:"hidden"});
  assert.ok((await village.boundingBox()).height>dockHeight);
  await townToggle.click();
  mark("settlement market and inn");
  await phone.locator("[data-action-scene=town][data-mode=wait]").waitFor();
  assert.equal(await phone.locator("#wLeaveScene.done").count(),0);
  mark("G3 settlement preparation and private follower controls");
  for (const page of [phone,desktop]) {
    await page.locator("#prepareTrip").click();
    const prep=page.locator("#expeditionPrep");
    if(page===phone){
      for(const [width,height] of [[844,390],[320,640],[390,844]]){
        await phone.setViewportSize({width,height});
        await frame();
        const close=await phone.locator("#dlgClose").boundingBox();
        assert.ok(close.x>=0 && close.y>=0 && close.x+close.width<=width && close.y+close.height<=height,JSON.stringify(close));
      }
    }
    assert.ok(await prep.locator(".trip-log").count()>0);
    await prep.locator("[data-hq] summary").first().click();
    await prep.locator("#hqDays").fill("0");
    assert.ok(await prep.locator("#hqRest").isDisabled());
    await prep.locator("#hqFull").click();
    assert.ok(await prep.locator("#hqRest").isEnabled());
    await prep.locator("[data-hq] summary").last().click();
    await prep.locator("[data-supply=torches]").check();
    assert.match(await prep.locator("#hqQuote").innerText(),/gp left/);
    assert.match(await prep.innerText(),/turns of light/);
    assert.equal(await prep.locator(".prep-row").count(),2);
    assert.equal(await prep.locator("[data-prep=road]").count(),page===phone?0:1);
    assert.ok(await prep.evaluate(el=>el.scrollWidth<=el.clientWidth));
    if(page===desktop){
      await prep.locator("#hqBuy").click();
      await prep.getByText(/bought .*Torches/i).first().waitFor();
      await prep.locator("[data-hq] summary").first().click();
      await prep.locator("#hqRest").click();
      await prep.getByText(/Rested at/i).first().waitFor();
      await prep.locator("[data-prep=close]").click();
    }
  }
  await phone.locator("[data-prep=market]").click();
  await phone.locator(".tr-panel [data-visit=inn]").click();
  await phone.locator("#innDays").fill("0");
  assert.ok(await phone.locator("#wRest").isDisabled());
  await phone.locator("[data-rest-days]").first().click();
  assert.ok(await phone.locator("#wRest").isEnabled());
  assert.match(await phone.locator("#restEstimate").innerText(),/Ada.*HP/);
  mark("weekly recruitment at the inn");
  await phone.locator("#innRecruit").click();
  const board=phone.locator("#recruitBoard");
  await board.waitFor({timeout:5000});
  assert.equal(await board.locator(".recruit").count(),2);
  assert.match(await board.innerText(),/Minimum offer 100 gp/);
  const profiles=await board.locator(".recruit").allTextContents();
  await phone.locator("#refreshRecruits").click();
  await board.waitFor();
  assert.deepEqual(await board.locator(".recruit").allTextContents(),profiles);
  assert.ok(await board.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await phone.locator("#dlgClose").click();
  await phone.locator(".tr-panel [data-visit=market]").click();
  await phone.locator("#wLeave").click();
  if (process.env.TEST_PARTY) {
    mark("independent departure, reload and rejoin");
    const ada = trip.ann;
    await phone.locator("#wStay").waitFor();
    phone.once("dialog", dialog => dialog.accept());
    await phone.locator("#wLeaveScene").click();
    await phone.locator("#pbCamp").waitFor();
    assert.equal(trip.ch(ada).party, ada.id);
    assert.equal(trip.ch(bob).doing, "town");
    await phone.reload();
    await phone.locator("#pbCamp").waitFor();
    await desktop.waitForFunction(() => document.querySelector("#wLeaveScene")?.textContent === "Leave by the road");
    await desktop.locator("#wLeaveScene").click();
    await scene("wilderness","#wHexSvg");
    await phone.reload();
    await phone.locator("[data-pb-join]").first().click();
    await phone.waitForFunction(() => document.querySelector(".ps-dock")?.innerText.includes("follow automatically"));
    assert.equal(trip.ch(ada).party, bob.id);
    assert.equal(await phone.locator("#pbCamp").count(),0);
    mark("leader changes the wilderness formation while a follower can inspect it");
    await phone.locator("#roadOrder").click({timeout:4000});
    assert.equal(await phone.locator("#roadWidth").isDisabled(),true);
    await phone.locator("[data-march-close]").click();
    assert.ok(await phone.locator("#dlgWin").isHidden());
    assert.equal(trip.ch(ada).party,bob.id);
    await desktop.reload();
    await desktop.locator("#roadOrder").click({timeout:5000});
    const originalWidth=await desktop.locator("#roadWidth").inputValue();
    await desktop.locator("#roadWidth").selectOption("1");
    await desktop.keyboard.press("Escape");
    assert.ok(await desktop.locator("#dlgWin").isHidden());
    await desktop.locator("#roadOrder").click();
    assert.equal(await desktop.locator("#roadWidth").inputValue(),originalWidth);
    await desktop.locator("#roadWidth").selectOption("1");
    await desktop.locator("#roadRanks button[data-dir='1']").first().click();
    await desktop.locator("#setRanks").click();
    await desktop.locator("#dlgWin").waitFor({state:"hidden",timeout:5000});
    await desktop.waitForFunction(id=>document.querySelector(".pb-party [data-ps-open]")?.dataset.psOpen===id || document.querySelector(".pb-party .ps-ch")?.innerText.includes("Ada"),ada.id);
    const chips=desktop.locator(".pb-party .ps-ch");
    assert.match(await chips.first().innerText(),/Front rank/i);
    assert.match(await chips.nth(1).innerText(),/second rank/i);
    assert.match(await chips.nth(1).innerText(),/leads/);
    assert.equal(await desktop.locator(".pb-party button").count(),0);
    assert.equal(trip.ch(ada).march,0);
    assert.equal(trip.ch(bob).abreast,1);
    mark("assemble two PCs under one login and reload");
    const act=async (name,fields)=>{
      const result=await g.request("bob",name,{cid,...fields});
      assert.ok(result.ok,result.error);
      return result;
    };
    await act("oddWorld",{op:"enter",id:bob.id,place:"Langstead",alone:true});
    const {character:newPC}=await act("oddCharacter",{op:"roll"});
    await act("oddCharacter",{op:"basics",id:newPC.id,name:"Rook"});
    await act("oddCharacter",{op:"buy",id:newPC.id,key:"sword"});
    await act("oddCharacter",{op:"finish",id:newPC.id});
    const company=async()=>{
      await desktop.reload();
      await desktop.locator(".vgscene").waitFor();
      await desktop.locator('[data-sbtab="party"]').click();
      await desktop.locator("#acCompany").click();
      await desktop.locator("#coName").waitFor({timeout:5000});
    };
    await company();
    await desktop.locator("#coName").fill("The Watch");
    await desktop.locator("#coLead").selectOption(newPC.id);
    const front=desktop.locator('[data-member="'+bob.id+'"] [data-shift="-1"]');
    if(await front.isEnabled())await front.click();
    await desktop.locator("#coWidth").selectOption("1");
    assert.equal(await desktop.locator("#coRanks div").count(),2);
    assert.match(await desktop.locator('[data-member="'+newPC.id+'"] [data-co-role]').innerText(),/Selected leader · Second rank/);
    await desktop.locator("#coSave").click();
    await desktop.locator("#dlgWin").waitFor({state:"hidden",timeout:5000});
    assert.equal(trip.ch(bob).party,newPC.id);
    await company();
    assert.equal(await desktop.locator("#coWidth").inputValue(),"1");
    assert.equal(await desktop.locator("#coName").inputValue(),"The Watch");
    assert.equal(await desktop.locator("#coLead").inputValue(),newPC.id);
    assert.equal(await desktop.locator("#companyForm input:checked").count(),2);
    assert.equal(trip.ch(bob).march,0);
    assert.match(await desktop.locator('[data-actor="'+newPC.id+'"].pt-row').first().innerText(),/second rank/i);
    assert.equal(await desktop.locator("[data-member]").first().getAttribute("data-member"),bob.id);
    mark("switch active adventurer without changing leadership");
    const switchTo=await desktop.locator("#coQuick").inputValue()===bob.id?newPC.id:bob.id;
    await desktop.locator('[data-co-play="'+switchTo+'"]').click();
    await desktop.waitForFunction(id=>document.querySelector("#coQuick")?.value===id,switchTo);
    assert.equal(trip.ch(bob).party,newPC.id);
    await company();
    assert.equal(await desktop.locator("#coQuick").inputValue(),switchTo);
    await desktop.locator("#dlgClose").click();
    await desktop.locator("#coQuick").selectOption(switchTo===bob.id?newPC.id:bob.id);
    await desktop.locator("#dayChip").click();
    await desktop.locator("#coName").waitFor();
    assert.equal(trip.ch(bob).party,newPC.id);
    await desktop.setViewportSize({width:390,height:844});
    assert.ok(await desktop.locator("#companyForm").evaluate(n=>n.scrollWidth<=n.clientWidth));
    assert.deepEqual(errors, []);
    mark("review party and solo rest at the inn");
    // Align the browser calendar with the simulated campaign clock on reload.
    await desktop.addInitScript(start=>{
      const realNow=Date.now, offset=realNow()-start;
      Date.now=()=>realNow()-offset;
    },g.save().clock);
    await desktop.reload();
    await desktop.locator("#prepareTrip").click();
    await desktop.locator("[data-prep=inn]").click();
    await desktop.locator("#innParty").waitFor();
    assert.ok(await desktop.locator("#innParty").isChecked());
    const previews=desktop.locator("[data-rest-id]");
    assert.equal(await previews.count(),2);
    await desktop.locator("#innParty").uncheck();
    assert.equal(await previews.count(),1);
    await desktop.locator("#innParty").check();
    await desktop.locator("#innDays").fill("2");
    const ends=await Promise.all([bob,newPC].map(async pc=>{
      const label=await desktop.locator('[data-rest-id="'+pc.id+'"]').innerText();
      return Number(label.match(/→ (\d+) ·/)[1]);
    }));
    await desktop.locator("#wRest").click();
    await desktop.getByText(/Rested at/i).first().waitFor({timeout:5000});
    for(const [i,pc] of [bob,newPC].entries())assert.equal(trip.ch(pc).day,ends[i]);
    assert.deepEqual(errors,[]);
    console.log("PASS saved company reload and follower departs independently, reloads and rejoins on the road");
  } else {
  await desktop.locator("#prepareTrip").click();
  await desktop.locator("[data-prep=road]").click();
  await scene("wilderness","#wHexSvg");
  g.setDice(1,1);
  mark("wilderness negotiation");
  await go("camp");
  await go("move", {dir:"NE"});
  g.setDice(6,3,2,5,5,1,2,3,4,3,4,5,6);
  await go("camp");
  assert.equal(trip.ch(bob).encounter.kind,"Goblins");
  const adjust=await g.request("ref","oddWorld",{cid,op:"adjust",id:bob.id,number:1});
  assert.ok(adjust.ok,adjust.error);
  await publish();
  await desktop.locator("[data-w-parley]:enabled").waitFor();
  const balance=trip.ch(bob).coins.gp;
  g.setDice(4,4);
  await desktop.locator("[data-w-parley]").click();
  await desktop.locator("[data-w-parley]").waitFor({state:"hidden"});
  await publish();
  await desktop.locator("[data-w-passage]").waitFor();
  await phone.locator("[data-w-passage]").waitFor();
  assert.ok(await phone.locator("[data-w-passage]").isDisabled());
  assert.match(await desktop.locator("[data-w-passage]").innerText(),/10 gp/);
  await desktop.locator("[data-w-passage]").click();
  await desktop.locator("[data-w-passage]").waitFor({state:"hidden"});
  await publish();
  assert.equal(trip.ch(bob).coins.gp,balance-10);
  assert.equal(trip.ch(trip.ann).encounter,null);
  mark("camp after a full march");
  const snapshot=g.save();
  for(const [key,c] of snapshot.docs) if(key.startsWith(root+"/characters/") && c.doing==="road") {
    c.dayMoved=3;
    c.daysWalked=1;
  }
  const campDay=trip.ch(bob).day;
  for(const danger of [false,true]) {
    g=campaign({saved:structuredClone(snapshot)});
    g.setDice(...(danger?[6,3,2,5,5,1,2,3,4,3,4,5,6]:[1]));
    await desktop.reload();
    await desktop.locator("#pbCamp.done").waitFor();
    await desktop.locator("[data-action-scene=road][data-mode=rest]").waitFor();
    const beforeCamp=campRequests;
    await desktop.locator("#pbCamp").evaluate(b=>{b.click();b.click()});
    if(danger) {
      await desktop.locator("[data-w-parley]:enabled").waitFor();
      await desktop.locator("[data-action-scene=encounter][data-mode=act]").waitFor();
      assert.equal(await desktop.locator("#pbCamp").count(),0);
    } else {
      await desktop.locator(".pb-day").filter({hasText:"A quiet night"}).waitFor();
      const ready=await desktop.locator(".pb-day").innerText();
      assert.ok(ready.includes("Day "+(campDay+1)),ready);
      assert.match(ready,/3 of 3 movement/);
      await desktop.locator("#pbCamp").click();
      await desktop.locator("#roadCancel").click();
    }
    assert.equal(campRequests,beforeCamp+1);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS desktop initiative → offline phone → reconnect → phone submits → handoff → reload → automatic round → aftermath → dungeon and wilderness cameras → party follow → town → reload → negotiated passage",
  );
  }
  }
  }
} catch (error) {
  console.error("FAILED", scenario, step, error);
  if(process.env.GITHUB_ACTIONS){
    const message=[scenario,step,error.stack].join(" ").slice(0,900).replaceAll("%","%25").replace(/[\r\n]+/g," ");
    console.log("::error title=OD&D browser regression::"+message);
  }
  try {
    await mkdir(output, {recursive:true});
    await writeFile(output + "/failure.json", JSON.stringify({
      scenario, step, chromium:browser.version(), error:error.stack || String(error), errors, consoleErrors
    }, null, 2));
    for (const [uid,page] of pages) {
      if (page.isClosed()) continue;
      await page.screenshot({path:output+"/"+uid+".png",timeout:5000}).catch(console.warn);
      await page.context().tracing.stop({path:output+"/"+uid+".zip"}).catch(console.warn);
    }
  } catch (capture) { console.warn("Diagnostic capture failed", capture); }
  throw error;
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
