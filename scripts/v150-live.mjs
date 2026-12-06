// v1.50 LIVE check (production, no ?debug hooks, real taps): Settings and What's new show v1.50;
// inspect an ilvl-81 Great Sword and confirm Required Strength 180 / Dexterity 95.
// A local debug build makes the save. Dismiss #ann-play first. Saves do not store position.
// usage: node scripts/v150-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v150-live";
const local = process.argv[4] ?? "http://127.0.0.1:5195/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "barbarian"; s.player.name = "Garr"; s.player.level = 81;
  s.player.base = { str: 200, dex: 120, vit: 80, ene: 10 };
  s.player.skills = { bash: 10, shout: 5 };
  s.player.slots = ["bash", "shout", null];
  s.player.mainAtk = "bash";
  s.player.gold = 500;
  const sword = __ec.items.makeItem("great_sword", 81);
  const armor = __ec.items.makeItem("armor", 81);
  s.player.bag = [{ item: sword, x: 0, y: 0 }, { item: armor, x: 2, y: 0 }];
  s.player.equip = { ...s.player.equip };
  delete s.player.equip.main;
  delete s.player.equip.chest;
  s.maxFloor = 20;
  return JSON.stringify(s);
});
await b0.close();

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const errs = [];
  const ctx = await br.newContext(opts);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(800);
  await page.evaluate((s) => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", s);
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
    localStorage.setItem("ember-crypt-last-seen-ver", "1.49");
  }, saveJson);
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(1800);
  const ann = page.locator(".announce");
  let annText = null;
  if (await ann.count()) {
    annText = await ann.innerText();
    await page.screenshot({ path: `${out}/01-whats-new${sfx}.png` });
    await page.locator("#ann-play").click();
    await page.waitForTimeout(500);
  }
  const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
  if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
  try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
  C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
  C("What's new card shows v1.50", !!(annText && /1\.50/.test(annText) && /180|Strength|Dexterity/i.test(annText)), annText ? ((annText.match(/[^\n]*1\.50[^\n]*/) ?? [annText.slice(0, 180)])[0]) : "card missing");
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.50 with the new patch note", /1\.50/.test(body) && /180/.test(body) && /79/.test(body), (body.match(/[^\n]*1\.50[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
  await page.locator("#panel-close, .pclose, [data-act='close']").first().click({ timeout: 3000 }).catch(() => page.keyboard.press("Escape"));
  await page.waitForTimeout(400);

  await page.locator('.mbtn[data-tab="inv"]').click();
  await page.waitForTimeout(600);
  const items = page.locator('[data-src="bag"]');
  const n = await items.count();
  C("bag has the injected Great Sword and chest", n >= 2, `bag cells=${n}`);
  if (n >= 1) {
    const b = await items.nth(0).boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + Math.min(8, b.height / 2));
    await page.waitForTimeout(400);
    const txt = await page.locator("#panel").innerText();
    C("live Great Sword tooltip: Required Strength 180 and Dexterity 95 at item level 81",
      /Required Strength:\s*180/.test(txt) && /Required Dexterity:\s*95/.test(txt) && /Item level\s+81/i.test(txt),
      (txt.match(/Required Strength:[^\n]+/) ?? [""])[0] + " | " + (txt.match(/Required Dexterity:[^\n]+/) ?? [""])[0] + " | " + (txt.match(/Item level[^\n]+/i) ?? [""])[0]);
    await page.screenshot({ path: `${out}/02-live-great-sword-reqs${sfx}.png` });
    await page.locator("#panel button, #panel .btn").filter({ hasText: /Close/ }).first().click();
    await page.waitForTimeout(300);
  }
  if (n >= 2) {
    const b = await items.nth(1).boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + Math.min(8, b.height / 2));
    await page.waitForTimeout(400);
    const txt = await page.locator("#panel").innerText();
    C("live armor tooltip: Required Strength 79 at item level 81",
      /Required Strength:\s*79/.test(txt) && /Item level\s+81/i.test(txt) && /Armor/i.test(txt),
      (txt.match(/Required Strength:[^\n]+/) ?? [""])[0] + " | " + (txt.match(/Item level[^\n]+/i) ?? [""])[0]);
    await page.screenshot({ path: `${out}/03-live-armor-reqs${sfx}.png` });
  }
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString() }, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
