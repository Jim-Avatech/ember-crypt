// Settings screens at 852x393 (Chromium + WebKit). Used for the BEFORE set and the mock AFTER sets.
// usage: node scripts/settings-shots.mjs <baseUrl ending /ember-crypt/> <outDir> [extraQuery]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const url = process.argv[2] ?? "http://localhost:5199/ember-crypt/";
const out = process.argv[3] ?? "screenshots/settings-before";
const extra = process.argv[4] ?? "";
mkdirSync(out, { recursive: true });
const q = (extra2 = "") => `${url}?debug${extra ? "&" + extra : ""}${extra2}&cb=${Date.now()}`;
const info = {};
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" };
  const ctx = await br.newContext({ ...opts, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const shot = (n) => page.screenshot({ path: `${out}/${n}${sfx}.png` });
  await page.goto(q());
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.63"); });
  await page.goto(q("&select"));
  await page.waitForTimeout(1200);
  await shot("00-hero-select-empty");
  // make a Wizard
  await page.locator('#heroes .hcls[data-cls="wizard"]').click().catch(() => {});
  await page.locator("#hero-name").fill("Ember").catch(() => {});
  await page.locator('#heroes [data-hact="create"]').click().catch(() => {});
  await page.waitForTimeout(1800);
  for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1500 }); } catch {} }
  await page.waitForTimeout(600);
  // settings (in the crypt, so Return to Town shows too)
  await page.evaluate(() => { const g = window.__ec.game; g.player.level = 12; });
  await shot("01-hud");
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  const sh = await page.evaluate(() => { const b = document.querySelector(".pbody"); return { sh: b.scrollHeight, ch: b.clientHeight }; });
  info[ename] = sh;
  console.log(ename, "settings scrollHeight", sh.sh, "view", sh.ch, "screens", (sh.sh / sh.ch).toFixed(1));
  const body = page.locator(".pbody");
  let y = 0, i = 0;
  const step = Math.floor(sh.ch * 0.9);
  const cap = process.env.CAP ? Number(process.env.CAP) : 8;
  while (y < sh.sh - sh.ch + 5 && i < cap) {
    await body.evaluate((el, v) => { el.scrollTop = v; }, y);
    await page.waitForTimeout(120);
    await shot(`10-settings-scroll-${String(i).padStart(2, "0")}`);
    y += step; i++;
  }
  // with the save sub-forms open: paste code, nickname, delete confirm, reset confirm
  await body.evaluate((el) => { el.scrollTop = 0; });
  await shot("11-settings-top");
  console.log(ename, "pageerrors", errs.length, errs.slice(0, 3).join(" | "));
  await br.close();
}
