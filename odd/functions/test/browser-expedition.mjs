// Run with Node 22+, playwright-core and Chromium. All page requests are
// intercepted locally, including the Firebase adapter. No credentials needed.
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { campaign, arrive, root, cid, playBattle } from "./support/expedition.mjs";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || chromium.executablePath(),
});
const base = new URL("../../../", import.meta.url);
const trip = await arrive({ multi: true, seed: 7, torches: true });
let g=trip.g;
const { fid, players, bob, go, walk } = trip;
const path = root + "/fights/" + fid;
const header = () => g.read(path);
let holdReply, accepted;
const pages = new Map(),
  errors = [];
function records(uid) {
  return Object.fromEntries(
    g.save().docs.filter(([key, v]) => {
      if (key === root || key === path) return true;
      if (key.startsWith(root + "/characters/")) return v.owner === uid;
      return (
        key === path + "/views/" + uid ||
        ["feeds", "chat"].some((k) => key.startsWith(path + "/" + k + "/" + uid + "/entries/"))
      );
    }),
  );
}
async function player(uid, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 500,
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(15000);
  pages.set(uid, page);
  page.on("pageerror", (e) => errors.push(e.stack));
  await page.exposeFunction("callService", async (name, data) => {
    const result = await g.request(uid, name, data);
    if (name==="oddWorld" && ["delveLight","parley","move","enter","camp","rest","lead","party","delveParty","delveLead"].includes(data.op) && result.ok) {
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
  await synced(page);
  return page;
}
async function synced(page) {
  await page.waitForFunction(
    (rev) => window.playerApi?.fight?.ready && window.playerApi.fight.rev === rev,
    header().rev,
  );
  assert.ok(await page.locator("#map").isVisible());
}
try {
  const desktop = await player("bob", 1366, 768),
    phone = await player("ann", 390, 844);
  if (process.env.TEST_ESCAPE) {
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
      await history.locator("[data-close]").click();
    }
    assert.equal(g.read(root).live,null);
    assert.deepEqual(errors,[]);
    console.log("PASS automatic escape return and report on desktop and phone");
  } else {
  const initial = header().rev;
  await phone.context().setOffline(true);
  await phone.locator("#connectionNotice").waitFor({ state: "visible" });
  assert.equal(await phone.evaluate(() => playerApi.fight.ready), false);
  await desktop.locator('[data-elect="move"]:visible, #electFirst:visible').first().click();
  await desktop.waitForFunction((r) => window.playerApi.fight.rev > r, initial);
  assert.equal(header().step, "move-A");
  assert.equal(await phone.evaluate(() => playerApi.fight.rev), initial);
  await phone.evaluate((d) => window.updateDocs(d), records("ann"));
  await phone.context().setOffline(false);
  await synced(phone);
  await phone.locator("#connectionNotice").waitFor({ state: "hidden" });
  const before = header().rev;
  await phone.locator("#autoToggle").click();
  assert.match(await phone.locator("#autoSummary").innerText(), /Ada.*Goblin/);
  assert.ok(await phone.locator("#autoSolo").isHidden());
  await phone.locator("#autoCancel").click();
  assert.equal(header().rev, before);
  await phone.locator("#phaseSubmitButton").click();
  await phone.waitForFunction((r) => window.playerApi.fight.rev > r, before);
  await synced(desktop);
  assert.equal(header().rev, before + 1);
  assert.deepEqual(header().waitingOn, ["bob"]);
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
    assert.ok((await width()) < start, "pinch zooms " + selector);
  };
  const camera = async (selector, fit, party, zoom) => {
    const map = desktop.locator(selector);
    const view = () =>
      map.evaluate((node) => {
        const { x, width } = node.viewBox.baseVal;
        return { center: x + width / 2, width };
      });
    await desktop.locator(party).click();
    // The initial post-combat snapshot can replace the entire SVG.
    // Start dragging only after the same board survives consecutive frames.
    await desktop.waitForFunction((selector) => {
      const board = document.querySelector(selector);
      const stable = board && board === window.lastBoard && board.clientWidth > 0;
      window.lastBoard = board;
      return stable;
    }, selector);
    const initial = await view();
    const b = await map.evaluate(node => node.getBoundingClientRect().toJSON());
    const x = b.x + b.width * 0.37,
      y = b.y + b.height * 0.54;
    await desktop.mouse.move(x, y);
    await desktop.mouse.down();
    await desktop.mouse.move(x + 48, y, { steps: 4 });
    await desktop.mouse.up();
    const pan = await view();
    assert.ok(pan.center < initial.center, "pan " + selector);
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
  await scene("combat", "#map");
  await phone.locator("#zOut").click();
  await phone.locator("#zOut").click();
  await pinch("#map");
  await phone.locator("#fit").click();
  assert.equal(header().rev, before + 1);
  try {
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
      await committed;
      await desktop.locator("#autoCancel").click();
      assert.equal(header().rev, revision + 1);
    } finally {
      holdReply = null;
      release();
    }
    await synced(desktop);
    await desktop.locator("#autoToggle").click();
    assert.equal(header().rev, revision + 1);
    await desktop.locator("#autoRound").click();
    await desktop.locator("#autoPanel").waitFor({ state: "hidden", timeout: 6000 });
    assert.equal(header().round, round + 1);
    assert.deepEqual(header().waitingOn, ["ann", "bob"]);
    await synced(phone);
    await playBattle(trip);
    await publish();
    await scene("aftermath", "#step");
    await desktop.locator("#step").click();
    await scene("delve", "#dvSvg");
    await camera("#dvSvg", "[data-view=all]", "[data-view=party]", "[data-view=in]");
    for (const page of [desktop,phone]) {
      await page.locator(".pack-open").click();
      assert.match(await page.locator(".delve-pack").innerText(),/Torches.*Lanterns.*Oil/);
      await page.locator(".delve-pack form button").click();
      await page.locator("[data-stairs]").click();
      assert.match(await page.locator(".walk-prompt").innerText(),/stairs/i);
      await page.locator("[data-cancel]").click();
    }
    await phone.locator(".pack-open").click();
    await phone.locator("[data-fuel=torch]").click();
    for (const page of [phone,desktop]) await page.locator(".pack-open").filter({hasText:"6 turns"}).waitFor({timeout:5000});
    assert.equal(trip.ch(players[1]).items.find(i=>i.key==="torches").units,5);
    assert.equal(g.read(root).live, null);
    assert.equal(await desktop.locator("[data-dv=end]").count(), 1);
    assert.equal(await desktop.locator("[data-dv=search], [data-dv=rest]").count(), 0);
    assert.match(await phone.locator("[data-guide]").innerText(), /Brom controls movement/);
    assert.equal(await phone.locator("[data-dv]").count(), 0);
  } finally {
    players.forEach((p) => p.api.closeFight());
  }
  await go("delveEnd");
  g.setDice(2);
  await go("delveDoor", { at: { x: 8, y: 1 }, act: "force" });
  await walk(1);
  await go("delveLeave");
  await publish();
  await scene("wilderness", "#wHexSvg");
  await desktop.waitForFunction(
    () => document.querySelector(".ps-dock")?.getBoundingClientRect().bottom <= innerHeight,
    null,
    { timeout: 3000 },
  );
  await camera("#wHexSvg", "#wFit", "#wCenter", "#wIn");
  assert.equal(await phone.locator("#pbEnter, #pbCamp").count(), 0);
  assert.match(await phone.locator(".pb-day").innerText(), /follow automatically/);
  assert.match(await desktop.locator(".pb-day").innerText(), /week/);
  assert.match(await desktop.locator("#pbCamp").innerText(), /2 encounter checks/);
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
  await phone.locator(".vg-dock [data-visit=market]").click();
  await phone.locator(".tr-panel [data-visit=inn]").click();
  await phone.locator("#innDays").fill("0");
  assert.ok(await phone.locator("#wRest").isDisabled());
  await phone.locator("[data-rest-days]").first().click();
  assert.ok(await phone.locator("#wRest").isEnabled());
  assert.match(await phone.locator("#restEstimate").innerText(),/Ada.*HP/);
  await phone.locator(".tr-panel [data-visit=market]").click();
  await phone.locator("#wLeave").click();
  if (process.env.TEST_PARTY) {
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
    assert.deepEqual(errors, []);
    console.log("PASS follower departs independently, reloads and rejoins on the road");
  } else {
  await desktop.locator("#wLeaveScene").click();
  await scene("wilderness","#wHexSvg");
  g.setDice(1,1);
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
  assert.deepEqual(errors, []);
  console.log(
    "PASS desktop initiative → offline phone → reconnect → phone submits → handoff → reload → automatic round → aftermath → dungeon and wilderness cameras → party follow → town → reload → negotiated passage",
  );
  }
  }
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
