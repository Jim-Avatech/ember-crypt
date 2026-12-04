// v1.38 at 852x393 in Chromium and WebKit: Wizard Arcane builds on hit. A real hero in camp taps the real Ember Bolt skill
// button: a bolt that connects with the town dummy fills 20 Arcane (nothing on the cast), a bolt into empty ground gives 0,
// and a Meteor still costs 50.
// usage: node scripts/v138-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v138";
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
  await page.goto(`${base}?debug&new&seed=21`);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = __ec.game.toSave();
    s.player.cls = "wizard"; s.player.name = "Wynn"; s.player.level = 12;
    s.player.base = { str: 10, dex: 25, vit: 10, ene: 120 };
    s.player.skills = { wiz_ember_bolt: 8, wiz_spark: 4, wiz_meteor: 4 };
    s.player.slots = ["wiz_ember_bolt", "wiz_meteor", null];
    s.player.resource = 0;
    s.player.equip = { main: __ec.items.makeItem("battle_staff", 5) };
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1400);
  const st = () => page.evaluate(() => ({ res: Math.round(__ec.game.player.resource), cls: __ec.game.player.cls}));
  const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };

  await page.evaluate(() => { __ec.game.goTown(true); });
  await page.waitForTimeout(500);
  C("a Wizard in camp with an empty Arcane bar", (await st()).cls === "wizard" && (await st()).res === 0);

  // stand next to the single training dummy, facing it
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.x = d.x - 1.8; p.y = d.y; p.fx = 1; p.fy = 0; p.action = null; p.resource = 0;
  });
  await page.waitForTimeout(300);
  // a real tap on the Ember Bolt skill button; on the cast itself nothing is paid
  await tap("#btn-s0");
  await page.waitForTimeout(60);
  C("tapping Ember Bolt pays no Arcane on the cast itself", (await st()).res === 0, JSON.stringify(await st()));
  await page.waitForTimeout(260);
  await page.screenshot({ path: `${out}/01-bolt-in-flight${sfx}.png` });
  await page.waitForTimeout(700);
  const hit = await st();
  C("the bolt hits the dummy: +20 Arcane", hit.res === 20, JSON.stringify(hit));
  await page.screenshot({ path: `${out}/02-arcane-20-after-hit${sfx}.png` });
  // the Char sheet reads the bar: Arcane 20 / 100
  await page.locator('.mbtn[data-tab="char"]').click();
  await page.waitForTimeout(500);
  const sheet = await page.evaluate(() => [...document.querySelectorAll(".kv")].find((e) => /Arcane/.test(e.textContent))?.textContent ?? "");
  C("the Char sheet shows Arcane 20 / 100", /Arcane\s*20\s*\/\s*100/.test(sheet), sheet);
  await page.screenshot({ path: `${out}/02b-char-sheet-arcane-20${sfx}.png` });
  await page.locator('#panel .pclose').click();
  await page.waitForTimeout(300);

  // a second connecting bolt stacks
  await page.evaluate(() => { const p = __ec.game.player; p.action = null; });
  await page.waitForTimeout(200);
  await tap("#btn-s0");
  await page.waitForTimeout(1100);
  C("a second hit stacks to 40", (await st()).res === 40, JSON.stringify(await st()));

  // a bolt into empty ground: no Arcane
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.goDungeon(1); g.monsters.length = 0;
    p.x = p.x; p.action = null; p.resource = 0;
  });
  await page.waitForTimeout(300);
  await tap("#btn-s0");
  await page.waitForTimeout(1600);
  C("a bolt that hits nothing gives 0", (await st()).res === 0, JSON.stringify(await st()));
  await page.screenshot({ path: `${out}/03-miss-no-arcane${sfx}.png` });

  // Combat cost still 50
  await page.evaluate(() => { const p = __ec.game.player; p.action = null; p.resource = 80; });
  await page.waitForTimeout(100);
  await tap("#btn-s1");
  await page.waitForTimeout(150);
  C("Meteor still costs 50 Arcane", (await st()).res === 30, JSON.stringify(await st()));

  console.log(`[${ename}] errors:`, errs.length);
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
