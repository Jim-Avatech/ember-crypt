// v1.38 LIVE check (production build has no ?debug hooks): a Wizard save made from the same game code is loaded on the live
// site, the real Ember Bolt button is tapped at the town dummy, and Arcane is read from the Char sheet.
// usage: node scripts/v138-live.mjs [liveUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v138-live";
const local = "http://127.0.0.1:4191/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
// 1. make the save once, locally (debug hooks exist only in local/dev builds)
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const s = __ec.game.toSave();
  s.player.cls = "wizard"; s.player.name = "Wynn"; s.player.level = 12;
  s.player.base = { str: 10, dex: 25, vit: 10, ene: 120 };
  s.player.skills = { wiz_ember_bolt: 8, wiz_spark: 4, wiz_meteor: 4 };
  s.player.slots = ["wiz_ember_bolt", "wiz_meteor", null];
  s.player.resource = 0;
  s.player.equip = { main: __ec.items.makeItem("battle_staff", 5) };
  return JSON.stringify(s);
});
await b0.close();
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(800);
  await page.evaluate((s) => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", s);
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
    localStorage.setItem("ember-crypt-last-seen-ver", "1.38");
  }, saveJson);
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(1800);
  // the live build shows the hero list: pick the Wizard in slot 2 like a player would
  const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
  if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
  // a test visitor never joins play stats: dismiss the one-time nickname prompt with "Not now" (nothing is sent)
  try { await page.locator("#np-later").click({ timeout: 8000 }); await page.waitForTimeout(400); } catch {}
  C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
  const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
  const arcane = async () => {
    await page.locator('.mbtn[data-tab="char"]').click();
    await page.waitForTimeout(350);
    const t = await page.evaluate(() => [...document.querySelectorAll(".kv")].find((e) => /Arcane/.test(e.textContent))?.textContent ?? "");
    await page.locator("#panel .pclose").click();
    await page.waitForTimeout(250);
    return t.replace(/\s+/g, " ").trim();
  };
  // Settings → patch notes: top entry is v1.38
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(400);
  const body = await page.evaluate(() => document.body.innerText);
  C("Settings shows v1.38", /1\.38/.test(body), (body.match(/[^\n]*1\.38[^\n]*/) ?? [""])[0]);
  await page.locator("#panel .pclose").click();
  await page.waitForTimeout(250);
  C("Arcane starts at 0", /0 \/ 100/.test(await arcane()));
  await tap("#btn-s0");
  await page.waitForTimeout(60);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/01-live-bolt-in-flight${sfx}.png` });
  await page.waitForTimeout(900);
  const a1 = await arcane();
  C("a bolt that connects with the dummy gives +20 Arcane (live)", /20 \/ 100/.test(a1), a1);
  await page.screenshot({ path: `${out}/02-live-after-hit${sfx}.png` });
  await page.locator('.mbtn[data-tab="char"]').click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${out}/03-live-char-sheet-arcane-20${sfx}.png` });
  await page.locator("#panel .pclose").click();
  await page.waitForTimeout(250);
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
