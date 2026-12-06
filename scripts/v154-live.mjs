// v1.54 LIVE check (production, no ?debug hooks) at 852x393, Chromium and WebKit: What's new / Settings show v1.54, and the
// item tooltips of a high-level (item level 80) rolled staff and wand show caster stats and no Strength/Dexterity, and an
// item level 112 chest rolls +10 or more Strength. A local debug build rolls the items and makes the save.
// usage: node scripts/v154-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug] [--preview]  (--preview: the URL is a local production preview)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v154-live";
const local = process.argv[4] ?? "http://127.0.0.1:5197/ember-crypt/";
mkdirSync(out, { recursive: true });
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  const { makeItem, enchant } = __ec.items;
  const roll = (base, ilvl, ok) => { for (let i = 0; i < 3000; i++) { const it = enchant(makeItem(base, ilvl), "rare", Math.random, "wizard"); if (ok(it)) return it; } throw new Error("no roll " + base); };
  const has = (it, k) => (it.mods ?? []).some((m) => m.s === k);
  const staff = roll("battle_staff", 80, (it) => has(it, "sdmg") && has(it, "fcr") && (it.mods ?? []).length >= 3);
  staff.name = "Ash Thirst";
  const wand = roll("wand", 80, (it) => has(it, "sdmg") && has(it, "mana"));
  wand.name = "Gloom Song";
  const armor = roll("armor", 112, (it) => has(it, "str") && has(it, "dex"));
  armor.name = "Doom Shell";
  s.player.cls = "wizard"; s.player.name = "Maev"; s.player.level = 81;
  s.player.base = { str: 120, dex: 120, vit: 80, ene: 120 };
  s.player.skills = {};
  s.player.gold = 500;
  s.player.bag = [{ item: staff, x: 0, y: 0 }, { item: wand, x: 2, y: 0 }, { item: armor, x: 4, y: 0 }];
  s.player.equip = { ...s.player.equip };
  delete s.player.equip.main; delete s.player.equip.chest;
  s.maxFloor = 20;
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
    localStorage.setItem("ember-crypt-last-seen-ver", "1.53");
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
  if (!process.argv.includes("--preview-debug")) C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
  C("What's new card shows v1.54 caster stats and fade", !!(annText && /1\.54/.test(annText) && /Spell Damage/i.test(annText)), annText ? annText.replace(/\s+/g, " ").slice(0, 150) : "card missing");
  await page.locator('.mbtn[data-tab="inv"]').click();
  await page.waitForTimeout(600);
  const items = page.locator('[data-src="bag"]');
  C("bag has the staff, wand and chest", (await items.count()) >= 3, `cells=${await items.count()}`);
  const inspect = async (i) => {
    const b = await items.nth(i).boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + Math.min(8, b.height / 2));
    await page.waitForTimeout(450);
    return page.locator("#panel").innerText();
  };
  const closeCard = async () => { await page.locator("#panel button, #panel .btn").filter({ hasText: /Close/ }).first().click(); await page.waitForTimeout(300); };
  const mods = (t) => t.split("\n").filter((l) => /^\s*(\+|\d+% |Fire Resist|Cold Resist|Lightning Resist|Poison Resist|All Resist)/.test(l));
  let t = await inspect(0);
  C("item level 80 staff: has % Spell Damage and Faster Cast Rate, no Strength/Dexterity roll", /Item level\s+80/i.test(t) && /\+\d+% Spell Damage/.test(t) && /Faster Cast Rate/.test(t) && !/\+\d+ to (Strength|Dexterity)/.test(t), mods(t).join(" | "));
  await page.screenshot({ path: `${out}/02-staff-ilvl80${sfx}.png` });
  await closeCard();
  t = await inspect(1);
  C("item level 80 wand: has % Spell Damage and + to Arcane/Mana, no Strength/Dexterity roll", /Item level\s+80/i.test(t) && /\+\d+% Spell Damage/.test(t) && /\+\d+ to (Arcane|Mana)/.test(t) && !/\+\d+ to (Strength|Dexterity)/.test(t), mods(t).join(" | "));
  await page.screenshot({ path: `${out}/03-wand-ilvl80${sfx}.png` });
  await closeCard();
  t = await inspect(2);
  const m = /\+(\d+) to Strength/.exec(t);
  C("item level 112 chest: +Strength is the top tier (10 or more)", /Item level\s+112/i.test(t) && !!m && +m[1] >= 10, mods(t).join(" | "));
  await page.screenshot({ path: `${out}/04-chest-ilvl112${sfx}.png` });
  await closeCard();
  await page.locator("#panel .pclose").first().click().catch(() => page.keyboard.press("Escape"));
  await page.waitForTimeout(400);
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.54 with the new patch note", /1\.54/.test(body) && /fades?\b|fade/i.test(body), (body.match(/[^\n]*1\.54[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/05-live-patch-note${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString() }, null, 1));
console.log(fail ? `${fail} FAILED` : "ALL PASS");
process.exit(fail ? 1 : 0);
