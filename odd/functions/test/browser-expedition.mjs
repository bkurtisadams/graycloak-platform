// Run with Node 22+, playwright-core and Chromium. All page requests are
// intercepted locally, including the Firebase adapter. No credentials needed.
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { arrive, root, cid, playBattle } from "./support/expedition.mjs";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || chromium.executablePath(),
});
const base = new URL("../../../", import.meta.url);
const trip = await arrive({ multi: true, seed: 7 });
const { g, fid, players, bob, go, walk } = trip;
const path = root + "/fights/" + fid;
const header = () => g.read(path);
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
    if (name === "oddAction") {
      assert.ok(result.ok, result.error);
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
  await scene("combat", "#map");
  try {
    await playBattle(trip);
    await publish();
    await scene("aftermath", "#step");
    await desktop.locator("#step").click();
    await scene("delve", "#dvSvg");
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
  await desktop.waitForFunction(() => document.querySelector(".ps-dock")?.getBoundingClientRect().bottom <= innerHeight, null, { timeout: 3000 });
  assert.equal(await phone.locator("#pbEnter, #pbCamp").count(), 0);
  assert.match(await phone.locator(".pb-day").innerText(), /follow automatically/);
  assert.match(await desktop.locator(".pb-day").innerText(), /week/);
  assert.match(await desktop.locator("#pbCamp").innerText(), /2 encounter checks/);
  await go("move", {
    path: [
      { q: 1, r: -1 },
      { q: 0, r: 0 },
    ],
  });
  await go("enter", { place: "Langstead" });
  await publish();
  await scene("settlement", ".vgscene");
  await phone.reload();
  await scene("settlement", ".vgscene");
  await desktop.waitForFunction(() => document.querySelector(".vg-dock")?.getBoundingClientRect().bottom <= innerHeight, null, { timeout: 3000 });
  for (const key of ["market", "inn"]) {
    await phone.locator("[data-visit=" + key + "]").click({ timeout: 3000 });
    await phone.locator("#wLeave").click({ timeout: 3000 });
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS desktop initiative → offline phone → reconnect → phone submits → handoff → reload → aftermath → dungeon → wilderness → town → reload",
  );
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
