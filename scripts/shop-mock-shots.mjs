import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const url = process.argv[2], out = process.argv[3];
mkdirSync(out, { recursive: true });
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: "block" });
const page = await ctx.newPage();
await page.goto(`${url}?debug&cb=${Date.now()}`);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.60"); });
await page.goto(`${url}?debug&select&cb=${Date.now()}`);
await page.waitForTimeout(1500);
const nw = page.locator('#heroes [data-hact="new"]'); if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
await page.locator('#heroes .hcls[data-cls="wildlance"]').click(); await page.locator("#hero-name").fill("Kaya");
await page.locator('#heroes [data-hact="create"]').click(); await page.waitForTimeout(1800);
try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}
try { await page.locator("#ann-play").click({ timeout: 1500 }); } catch {}
await page.evaluate(() => {
  const g = window.__ec.game; const p = g.player; p.level = 30; g.goTown(true);
  // mock: a fuller magic tab (8 pieces) so the second tab reads as a real shop
  const { makeItem, enchant } = window.__ec.items; const bases = ["spear","glaive","halberd","ring","amulet","armor","helm","boots","belt","gloves","shield","javelin"];
  const have = g.vendorStock.filter((e) => e.item.q === "magic").length; let r = 7;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; have + i < 8; i++) { const it = enchant(makeItem(bases[i % bases.length], 30), "magic", rnd, "wildlance"); if (it.q === "magic") g.vendorStock.push({ item: it, x: 0, y: 0 }); }
  window.__ec.ui.open("shop");
});
await page.waitForTimeout(500);
for (const v of ["A", "B"]) for (const t of [0, 1]) {
  await page.evaluate(([v, t]) => { const u = window.__ec.ui; u.shopVariant = v; u.shopTab = t; u.open("shop"); }, [v, t]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/shop-tab-${v}-${t === 0 ? "gear" : "magic"}.png` });
}
await br.close();
