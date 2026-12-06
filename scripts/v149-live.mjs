// v1.49 LIVE check (production, no ?debug hooks, real taps): Settings and What's new show v1.49;
// walk to Hilde, open the shop, confirm wares are within character level + 5. Still of the shop.
// A local debug build makes the save. Dismiss #ann-play first. Saves do not store position — walk with the stick.
// usage: node scripts/v149-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v149-live";
const local = process.argv[4] ?? "http://127.0.0.1:5193/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "berserker"; s.player.name = "Bjorn"; s.player.level = 10;
  s.player.base = { str: 80, dex: 50, vit: 50, ene: 10 };
  s.player.skills = { bzk_bash: 5, bzk_frenzy: 5 };
  s.player.slots = ["bzk_frenzy", "bzk_bash", null];
  s.player.mainAtk = "bzk_bash";
  s.player.resource = 150;
  s.player.gold = 500;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("great_sword", 10) };
  s.maxFloor = 80; // old shop used this × 1.4; cap must still follow character level
  return JSON.stringify(s);
});
await b0.close();

const centre = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const walkToHilde = async (page) => {
  let trade = false;
  await page.mouse.move(150, 300); await page.mouse.down();
  for (let i = 0; i < 40 && !trade; i++) {
    await page.mouse.move(250, 292, { steps: 2 });
    await page.waitForTimeout(250);
    trade = await page.locator("#btn-ctx").isVisible().catch(() => false) && /Hilde/.test(await page.locator("#btn-ctx").innerText());
  }
  await page.mouse.up();
  if (!trade) {
    await page.mouse.move(150, 300); await page.mouse.down();
    for (let i = 0; i < 30 && !trade; i++) {
      await page.mouse.move(185, 250, { steps: 2 });
      await page.waitForTimeout(250);
      trade = await page.locator("#btn-ctx").isVisible().catch(() => false) && /Hilde/.test(await page.locator("#btn-ctx").innerText());
    }
    await page.mouse.up();
  }
  return trade;
};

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
    localStorage.setItem("ember-crypt-last-seen-ver", "1.48");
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
  C("What's new card shows v1.49", !!(annText && /1\.49/.test(annText) && /five levels|Hilde/i.test(annText)), annText ? ((annText.match(/[^\n]*1\.49[^\n]*/) ?? [annText.slice(0, 180)])[0]) : "card missing");
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.49 with the new patch note", /1\.49/.test(body) && /Hilde/i.test(body) && /five levels/i.test(body), (body.match(/[^\n]*1\.49[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
  await page.locator("#panel-close, .pclose, [data-act='close']").first().click({ timeout: 3000 }).catch(() => page.keyboard.press("Escape"));
  await page.waitForTimeout(400);

  const trade = await walkToHilde(page);
  C("walked up to Hilde: the Trade button shows", trade);
  if (trade) {
    const t = await centre(page, "#btn-ctx");
    await page.touchscreen.tap(t.x, t.y);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/02-live-shop${sfx}.png` });
    const items = page.locator('[data-grid="vendor"] [data-src="vendor"]');
    const n = await items.count();
    const levels = [];
    const reqs = [];
    for (let i = 0; i < Math.min(n, 8); i++) {
      const box = await items.nth(i).boundingBox();
      if (!box) continue;
      await page.mouse.click(box.x + box.width / 2, box.y + Math.min(8, box.height / 2));
      await page.waitForTimeout(250);
      const txt = await page.locator("#panel").innerText();
      const il = txt.match(/Item level\s+(\d+)/i);
      const rq = txt.match(/Required Level:\s+(\d+)/i);
      if (il) levels.push(Number(il[1]));
      if (rq) reqs.push(Number(rq[1]));
    }
    const cap = 15; // character level 10 + 5
    const maxIl = levels.length ? Math.max(...levels) : null;
    const maxRq = reqs.length ? Math.max(...reqs) : 0;
    C("shop item cards stay at or under item level 15 / required level 15 (level 10 hero, max floor 80)",
      levels.length > 0 && maxIl <= cap && maxRq <= cap,
      JSON.stringify({ n, levels, reqs, maxIl, maxRq, cap }));
  }
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString() }, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
