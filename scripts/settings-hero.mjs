import { chromium } from "@playwright/test";
const url = process.argv[2], out = process.argv[3];
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: "block" });
const page = await ctx.newPage();
const q = (e = "") => `${url}?debug${e}&cb=${Date.now()}`;
await page.goto(q());
await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.63"); });
await page.goto(q("&select")); await page.waitForTimeout(1200);
await page.locator('#heroes .hcls[data-cls="wizard"]').click(); await page.locator("#hero-name").fill("Ember"); await page.locator('#heroes [data-hact="create"]').click(); await page.waitForTimeout(1800);
for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1500 }); } catch {} }
await page.goto(q("&select")); await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/21-hero-select-with-classic-button.png` });
await br.close();
