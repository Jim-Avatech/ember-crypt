// v1.18: a resumed app that is running an OLD bundle reloads once (after saving) when the live index.html names a new one.
// Simulated: the page is served as normal, then index.html is answered with a different bundle name and the app is "resumed".
// usage: node scripts/v118-update-check.mjs [baseUrl]   (a production build: use the live site or a preview)
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
const page = await ctx.newPage();
let loads = 0;
let fake = false;
page.on("framenavigated", (f) => { if (f === page.mainFrame()) loads++; });
await page.route("**/index.html", async (route) => {
  if (!fake) return route.continue();
  const r = await route.fetch();
  const t = (await r.text()).replace(/assets\/index-[A-Za-z0-9_-]+\.js/, "assets/index-NEWBUNDLE1.js");
  route.fulfill({ response: r, body: t });
});
// a player who is already in the game (a saved hero; ?debug only skips the hero-select screen)
await page.goto(`${base}?debug&new&seed=21`);
await page.waitForTimeout(800);
await page.evaluate(() => {
  const s = __ec.game.toSave();
  localStorage.clear();
  localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
  localStorage.setItem("ember-crypt-last-slot", "2");
  localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  localStorage.setItem("ember-crypt-last-seen-ver", "9.9");
});
await page.goto(`${base}?debug&slot=2`);
await page.waitForTimeout(2500);
const n0 = loads;
fake = true;
await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
await page.waitForTimeout(3000);
const reloaded = loads > n0;
console.log(reloaded ? "PASS" : "FAIL", "a resumed old build reloads once when index.html names a new bundle");
await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
await page.waitForTimeout(1500);
console.log(loads <= n0 + 1 + 1 ? "PASS" : "FAIL", "and does not loop", loads - n0);
await br.close();
process.exit(reloaded ? 0 : 1);
