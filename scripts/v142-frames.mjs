// Capture many frames of the v1.42 overhead-chop spirit hammer for visual QA.
// usage: node scripts/v142-frames.mjs [baseUrl] [outDir]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5183/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v142-frames";
mkdirSync(out, { recursive: true });
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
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
await page.evaluate(() => {
  const g = __ec.game, p = g.player;
  p.level = 24; p.base = { str: 90, dex: 60, vit: 60, ene: 10 };
  p.skills = { bzk_frenzy: 6, bzk_hammer: 6 };
  p.equip.main = __ec.items.makeItem("great_sword", 20);
  p.slots = ["bzk_frenzy", "bzk_hammer", null]; p.resource = 150; g.events?.changed?.();
  const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  p.x = d.x - 1.6; p.y = d.y; p.fx = 1; p.fy = 0; p.action = null;
  const u = g.update.bind(g); window.__slow = 1;
  g.update = (dt, i) => { p.fx = 1; p.fy = 0; return u(dt * window.__slow, i); };
});
const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
await page.waitForTimeout(300);
await page.evaluate(() => { __ec.game.player.frenzy.stacks = 0; window.__slow = 0.035; });
await tap("#btn-s1");
const marks = [
  [0.08, "00-raised"],
  [0.25, "01-up"],
  [0.45, "02-coming-over"],
  [0.65, "03-mid-chop"],
  [0.8, "04-coming-down"],
  [0.92, "05-almost"],
];
for (const [frac, name] of marks) {
  await page.waitForFunction((f) => { const h = __ec.game.hammers[0]; return h && h.hitT < 0 && h.t >= h.fall * f; }, frac, { timeout: 20000 });
  const info = await page.evaluate(() => { const h = __ec.game.hammers[0]; return { t: h.t, fall: h.fall, frac: h.t / h.fall, hitT: h.hitT }; });
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("shot", name, info);
}
await page.waitForFunction(() => { const h = __ec.game.hammers[0]; return h && h.hitT >= 0 && h.t - h.hitT >= 0.08; }, null, { timeout: 20000 });
const hit = await page.evaluate(() => { const h = __ec.game.hammers[0]; return { t: h.t, fall: h.fall, hitT: h.hitT }; });
await page.screenshot({ path: `${out}/06-impact.png` });
console.log("shot 06-impact", hit);
await br.close();
console.log("frames in", out);
