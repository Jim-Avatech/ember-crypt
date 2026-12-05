// v1.44 at 852x393 in Chromium and WebKit (a dev server or build opened with ?debug): the three Wizard Ultimate buttons share one
// cooldown countdown, Hilde's shop shows total gold, the Familiar is small and at the shoulder, patch note and Utility numbers.
// usage: node scripts/v144-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5191/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v144";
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
  await page.locator('#heroes .hcls[data-cls="wizard"]').click();
  await page.locator("#hero-name").fill("Wynn");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1500);
  try { await page.locator("#np-later").click({ timeout: 3000 }); await page.waitForTimeout(300); } catch {}
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 30; p.base = { str: 10, dex: 25, vit: 40, ene: 200 };
    p.skills = { wiz_ember_bolt: 8, wiz_familiar: 6, wiz_ward: 6, wiz_rain: 6, wiz_storm: 6, wiz_hail: 6 };
    p.equip.main = __ec.items.makeItem("battle_staff", 24);
    p.slots = ["wiz_rain", "wiz_storm", "wiz_hail"]; p.resource = 100; p.gold = 120; p.stashGold = 5000;
    g.events?.changed?.();
  });
  // 1) shop: total gold (carried + stash)
  await page.evaluate(() => { __ec.game.goTown(); __ec.ui.open("shop"); });
  await page.waitForTimeout(500);
  const gold = await page.locator("#panel .shopgold").innerText();
  C("Hilde's shop shows total gold, carried + stash", /5,120 gold/.test(gold) && /120 carried \+ 5,000 stash/.test(gold), gold);
  await page.screenshot({ path: `${out}/01-shop-total-gold${sfx}.png` });
  await page.evaluate(() => __ec.ui.close());
  await page.waitForTimeout(300);
  // 2) Familiar: small, at the shoulder
  await page.evaluate(() => { __ec.game.goDungeon(1); });
  await page.waitForTimeout(800);
  await page.evaluate(() => { __ec.game.player.slots = ["wiz_familiar", "wiz_ward", null]; __ec.game.player.resource = 100; });
  await page.locator("#btn-s0").tap?.().catch(() => {});
  const c0 = await page.locator("#btn-s0").boundingBox();
  await page.touchscreen.tap(c0.x + c0.width / 2, c0.y + c0.height / 2);
  await page.waitForTimeout(900);
  const fam = await page.evaluate(() => ({ fam: __ec.game.player.sb?.fam ?? 0 }));
  C("Familiar is active with a 30s+ duration", fam.fam > 28, JSON.stringify(fam));
  await page.screenshot({ path: `${out}/02-familiar-shoulder${sfx}.png` });
  await page.screenshot({ path: `${out}/02b-familiar-closeup${sfx}.png`, clip: { x: 330, y: 130, width: 200, height: 130 } });
  // 3) Ultimates share one countdown
  await page.evaluate(() => { __ec.game.player.slots = ["wiz_rain", "wiz_storm", "wiz_hail"]; __ec.game.player.sb.fam = 0; __ec.game.events?.changed?.(); });
  await page.waitForTimeout(500);
  const s0 = await page.locator("#btn-s0").boundingBox();
  await page.touchscreen.tap(s0.x + s0.width / 2, s0.y + s0.height / 2);
  await page.waitForTimeout(1500);
  const cds = await page.evaluate(() => [0, 1, 2].map((i) => ({ cd: document.querySelector(`#btn-s${i}`).dataset.cd, num: document.querySelector(`#btn-s${i} .cdnum`)?.textContent ?? null, cover: !!document.querySelector(`#btn-s${i} .cdcover`) })));
  C("all three Ultimate buttons count down the same cooldown", cds.every((c) => c.num && c.cover && Math.abs(parseFloat(c.num) - parseFloat(cds[0].num)) < 0.3 && parseFloat(c.num) > 4 && parseFloat(c.num) <= 6.5), JSON.stringify(cds));
  await page.screenshot({ path: `${out}/03-shared-ultimate-cooldown${sfx}.png` });
  await page.screenshot({ path: `${out}/03b-ultimate-buttons-closeup${sfx}.png`, clip: { x: 560, y: 190, width: 292, height: 200 } });
  await page.waitForTimeout(5500);
  const after = await page.evaluate(() => [0, 1, 2].map((i) => !!document.querySelector(`#btn-s${i} .cdnum`)));
  C("the countdown clears on all three when the cooldown ends", after.every((x) => !x), JSON.stringify(after));
  // 4) patch note
  await page.evaluate(() => __ec.ui.open("settings"));
  await page.waitForTimeout(400);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.44 and its patch note", /1\.44/.test(body) && /6\.5 s/.test(body) && /Familiar/.test(body));
  await page.screenshot({ path: `${out}/04-patch-note${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
