// v1.50 at 852x393 in Chromium and WebKit: Settings shows the v1.50 note; an ilvl-81 Great Sword
// shows 180 Strength / 95 Dexterity; an ilvl-81 chest shows 79 Strength; the Item Guide describes the real formula.
// usage: node scripts/v150-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5195/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v150";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${base}?debug`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&select`);
  await page.waitForTimeout(1200);
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
  await page.locator('#heroes .hcls[data-cls="barbarian"]').click();
  await page.locator("#hero-name").fill("Garr");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1500);
  try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}

  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.50 and its patch note", /1\.50/.test(body) && /180/.test(body) && /79/.test(body), (body.match(/[^\n]*1\.50[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-patch-note${sfx}.png` });
  await page.locator(".pclose").click();
  await page.waitForTimeout(200);

  // Give the hero an ilvl-81 Great Sword and chest, open the bag, inspect the sword
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 81;
    p.base.str = 200;
    p.base.dex = 120;
    p.gold = 500;
    const sword = __ec.items.makeItem("great_sword", 81);
    const armor = __ec.items.makeItem("armor", 81);
    p.bag = [{ item: sword, x: 0, y: 0 }, { item: armor, x: 2, y: 0 }];
    delete p.equip.main;
    delete p.equip.chest;
    __ec.ui.open("inv");
  });
  await page.waitForTimeout(400);
  const tapBag = async (i) => {
    const uid = await page.evaluate((i) => __ec.game.player.bag[i].item.uid, i);
    const cell = page.locator(`[data-src="bag"][data-uid="${uid}"]`);
    const box = await cell.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + Math.min(8, box.height / 2));
    await page.waitForTimeout(300);
  };
  await tapBag(0);
  const txt = await page.locator("#panel").innerText();
  C("Great Sword tooltip shows Required Strength 180 and Dexterity 95",
    /Required Strength:\s*180/.test(txt) && /Required Dexterity:\s*95/.test(txt) && /Item level\s+81/i.test(txt),
    (txt.match(/Required Strength:[^\n]+/) ?? [""])[0] + " | " + (txt.match(/Required Dexterity:[^\n]+/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/02-great-sword-reqs${sfx}.png` });
  // dismiss the selected-item card so it no longer covers the chest in the bag
  await page.locator("#panel button, #panel .btn").filter({ hasText: /Close/ }).first().click();
  await page.waitForTimeout(250);
  await tapBag(1);
  const atxt = await page.locator("#panel").innerText();
  C("Armor tooltip shows Required Strength 79",
    /Required Strength:\s*79/.test(atxt) && /Item level\s+81/i.test(atxt) && /Armor/i.test(atxt),
    (atxt.match(/Required Strength:[^\n]+/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/03-armor-reqs${sfx}.png` });

  await page.locator('.ptab[data-tab="guide"]').first().click();
  await page.waitForTimeout(400);
  const guide = await page.locator("#panel").innerText();
  C("Item Guide describes the real formula (half after 60, no extra markup)",
    /half of anything past 60/i.test(guide) && /no extra markup/i.test(guide),
    (guide.match(/[^\n]*(half of anything|no extra markup)[^\n]*/i) ?? [guide.slice(0, 180)])[0]);
  await page.screenshot({ path: `${out}/04-item-guide${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
