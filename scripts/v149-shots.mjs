// v1.49 at 852x393 in Chromium and WebKit: Settings shows the v1.49 note; Hilde's shop for a
// level-1 and a mid-level hero stays within character level + 5, even with a deep max floor.
// usage: node scripts/v149-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5193/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v149";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };

const stockSnap = async (page) => page.evaluate(() => {
  const g = __ec.game, cap = g.player.level + 5;
  const rows = g.vendorStock.map((e) => {
    const it = e.item;
    const potion = /potion/.test(it.baseId);
    const ilvl = potion ? 0 : (it.ilvl ?? 1);
    const req = potion || it.q === "normal" || !it.mods?.length ? 0 : Math.max(1, Math.floor(ilvl * 0.75));
    return { id: it.baseId, q: it.q ?? "normal", ilvl, req, potion };
  });
  const over = rows.filter((r) => !r.potion && (r.ilvl > cap || r.req > cap));
  return { level: g.player.level, cap, maxFloor: g.maxFloor, n: rows.length, maxIlvl: Math.max(0, ...rows.filter((r) => !r.potion).map((r) => r.ilvl)), maxReq: Math.max(0, ...rows.map((r) => r.req)), over };
});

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
  await page.locator('#heroes .hcls[data-cls="berserker"]').click();
  await page.locator("#hero-name").fill("Bjorn");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1500);
  try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}

  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.49 and its patch note", /1\.49/.test(body) && /five levels|5 levels/i.test(body) && /Hilde/i.test(body), (body.match(/[^\n]*1\.49[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-patch-note${sfx}.png` });
  await page.locator(".pclose").click();
  await page.waitForTimeout(200);

  // Level 1, deep max floor (the old shop would have used floor × 1.4)
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 1; p.xp = 0;
    g.maxFloor = 80;
    g.goTown(true);
    g.restock();
    __ec.ui.open("shop");
  });
  await page.waitForTimeout(400);
  const lv1 = await stockSnap(page);
  C("level-1 shop stays at or under item level 6 / required level 6, even at max floor 80",
    lv1.level === 1 && lv1.maxIlvl <= 6 && lv1.maxReq <= 6 && lv1.over.length === 0 && lv1.n > 5, JSON.stringify(lv1));
  await page.screenshot({ path: `${out}/02-shop-level1${sfx}.png` });
  await page.evaluate(() => __ec.ui.close());
  await page.waitForTimeout(200);

  // Mid-level 20
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 20;
    g.maxFloor = 80;
    g.ensureVendorStock();
    __ec.ui.open("shop");
  });
  await page.waitForTimeout(400);
  const lv20 = await stockSnap(page);
  C("level-20 shop stays at or under item level 25 / required level 25",
    lv20.level === 20 && lv20.maxIlvl <= 25 && lv20.maxReq <= 25 && lv20.over.length === 0 && lv20.n > 5, JSON.stringify(lv20));
  await page.screenshot({ path: `${out}/03-shop-level20${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
