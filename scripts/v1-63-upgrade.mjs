// v1.63 upgrade path: a phone with the v1.62 app (cache v99 worker at /ember-crypt/) gets the Season 2 deploy.
// Opens Classic FIRST (the old v99 worker still controls the scope), then Season 2, then Classic offline.
// usage: node scripts/v1-63-upgrade.mjs <url ending /ember-crypt/> <oldDir> <newDir> <servedDir> [chromium|webkit]
import pw from "@playwright/test";
import { cpSync, rmSync } from "node:fs";
const [url, oldDir, newDir, served, eng = "chromium"] = process.argv.slice(2);
const swap = (d) => { rmSync(served, { recursive: true, force: true }); cpSync(d, served, { recursive: true }); };
let fail = 0;
const C = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", `[${eng}]`, n, i); };
swap(oldDir);
const b = await pw[eng].launch();
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, hasTouch: true, serviceWorkers: "allow" });
const errs = [];
let page = await ctx.newPage();
page.on("pageerror", (e) => errs.push(e.message));
await page.goto(`${url}?debug&select`);
await page.waitForTimeout(2500);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", '{"tutorialSeen":true}'); localStorage.setItem("ember-crypt-last-seen-ver", "1.63"); });
await page.goto(`${url}?debug&select`);
await page.waitForTimeout(2000);
const nw = page.locator('#heroes [data-hact="new"]');
if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(500); }
await page.locator('#heroes .hcls[data-cls="berserker"]').click();
await page.locator("#hero-name").fill("Upgr");
await page.locator('#heroes [data-hact="create"]').click();
await page.waitForTimeout(1800);
await page.evaluate(() => { const g = window.__ec.game; g.player.level = 17; g.player.gold = 4321; g.events.changed(); });
await page.waitForTimeout(1000);
const old = await page.evaluate(async () => ({ sw: navigator.serviceWorker.controller?.scriptURL ?? null, caches: (await caches.keys()).sort() }));
C("old v1.62 app installed (v99 worker controls the page)", !!old.sw && old.caches.includes("ember-crypt-shell-v99"), JSON.stringify(old));
await page.close();

swap(newDir);
// Classic first, while the v99 worker is still the one in charge
page = await ctx.newPage();
page.on("pageerror", (e) => errs.push(e.message));
await page.goto(`${url}classic/?debug&select`);
await page.waitForTimeout(3000);
const c1 = await page.evaluate(() => ({ scripts: [...document.querySelectorAll("script[src]")].map((s) => new URL(s.src).pathname).join(), heroes: [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((x) => x.textContent) }));
C("Classic opens on first try under the old worker (its own /classic/ files)", /\/classic\/assets\//.test(c1.scripts) && c1.heroes.includes("Upgr"), JSON.stringify(c1));
await page.close();
for (let i = 1; i <= 2; i++) {
  page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${url}?debug&select`);
  await page.waitForTimeout(3000);
  if (i < 2) await page.close();
}
const s2 = await page.evaluate(async () => ({
  heroes: [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((x) => x.textContent),
  scripts: [...document.querySelectorAll("script[src]")].map((s) => new URL(s.src).pathname).join(),
  caches: (await caches.keys()).sort(),
  sw: navigator.serviceWorker.controller?.scriptURL ?? null,
  regs: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort(),
}));
C("Season 2 opens with the old Berserker copied in", s2.heroes.includes("Upgr"), JSON.stringify(s2.heroes));
C("v99 cache gone, v100 in charge, Classic's caches kept", !s2.caches.includes("ember-crypt-shell-v99") && s2.caches.includes("ember-crypt-shell-v100") && s2.caches.some((k) => k.startsWith("ember-crypt-classic-")), JSON.stringify(s2));
await page.close();
page = await ctx.newPage();
await page.goto(`${url}classic/?debug&select`);
await page.waitForTimeout(2500);
await ctx.setOffline(true);
page = await ctx.newPage();
let off = null;
try {
  await page.goto(`${url}classic/`, { timeout: 15000 });
  await page.waitForTimeout(2500);
  off = await page.evaluate(() => ({ canvas: !!document.querySelector("canvas"), heroes: [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((x) => x.textContent), scripts: [...document.querySelectorAll("script[src]")].map((s) => new URL(s.src).pathname).join() }));
} catch (e) { off = { error: String(e).slice(0, 120) }; }
C("offline after the upgrade: Classic opens with its heroes", !!off?.canvas && /\/classic\//.test(off.scripts ?? "") && off.heroes?.includes("Upgr"), JSON.stringify(off));
await ctx.setOffline(false);
C("no page errors", errs.filter((e) => !/update|service ?worker/i.test(e)).length === 0, errs.join(" | "));
await b.close();
console.log(fail ? `FAILED ${fail}` : "ALL PASS");
process.exit(fail ? 1 : 0);
