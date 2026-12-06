// v1.57 LIVE check (production, no ?debug hooks) at 852x393, Chromium and WebKit: What's new / Settings show v1.57
// (chargers no longer telegraph). A local debug build makes the save.
// usage: node scripts/v157-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v157-live";
const local = process.argv[4] ?? "http://127.0.0.1:5217/ember-crypt/";
mkdirSync(out, { recursive: true });
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };

const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "berserker"; s.player.name = "Torg"; s.player.level = 50;
  s.player.base = { str: 120, dex: 70, vit: 200, ene: 10 };
  s.player.gold = 500;
  s.maxFloor = 30;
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
    localStorage.setItem("ember-crypt-last-seen-ver", "1.56");
  }, saveJson);
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(1800);
  let annText = null;
  if (await page.locator(".announce").count()) {
    annText = await page.locator(".announce").innerText();
    await page.screenshot({ path: `${out}/01-whats-new${sfx}.png` });
    await page.locator("#ann-play").click();
    await page.waitForTimeout(500);
  }
  const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
  if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
  try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
  C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
  C("What's new card shows v1.57 and that chargers no longer telegraph", !!(annText && /1\.57/.test(annText) && /no longer|telegraph|rear up/i.test(annText)), annText ? annText.replace(/\s+/g, " ").slice(0, 200) : "card missing");
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.57 with the new patch note", /1\.57/.test(body) && /no longer/i.test(body), (body.match(/[^\n]*1\.57[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/02-live-patch-note${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString() }, null, 1));
console.log(fail ? `${fail} FAILED` : "ALL PASS");
process.exit(fail ? 1 : 0);
