// usage: node scripts/v170-shot.mjs <outDir> [url]  -- live What's new + Berserker Combat skill tree at 852x393
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const url = process.argv[3] ?? "https://jim-avatech.github.io/ember-crypt/";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block" });
const page = await ctx.newPage();
await page.goto(url + "?cb=" + Date.now(), { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
try { await page.locator('#heroes [data-hact="new"]').first().click({ timeout: 1500 }); await page.waitForTimeout(400); } catch {}
await page.locator('#heroes .hcls[data-cls="berserker"]').click();
await page.locator("#hero-name").fill("Bjorn");
await page.locator('#heroes [data-hact="create"]').click();
await page.waitForTimeout(2000);
await page.screenshot({ path: out + "/v170-live-whats-new.png" });
console.log("ann text:", (await page.locator(".announce").innerText().catch(() => "")).slice(0, 700));
try { await page.locator("#ann-play").click({ timeout: 1500 }); } catch {}
try { await page.locator("#np-later").click({ timeout: 1500 }); } catch {}
await page.waitForTimeout(500);
await page.locator("button:has-text('Skills')").first().click();
await page.waitForTimeout(600);
await page.locator('.wtree[data-tree="bcombat"]').click().catch(() => {});
await page.waitForTimeout(600);
await page.screenshot({ path: out + "/v170-live-berserker-skills.png" });
await page.locator("button:has-text('Skills')").first().click().catch(() => {});
await page.locator("button:has-text('⚙')").first().click().catch(() => {});
await page.waitForTimeout(600);
await page.locator("#patchnotes").scrollIntoViewIfNeeded().catch(() => {});
await page.waitForTimeout(400);
await page.screenshot({ path: out + "/v170-live-patchnotes.png" });
await b.close();
