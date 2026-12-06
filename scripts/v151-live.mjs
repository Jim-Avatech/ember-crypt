// v1.51 LIVE check (production, no ?debug hooks, real taps): What's new / Settings show v1.51;
// the 📊 Dashboard button is on the home / character-select screen and in Settings (left column
// and Play stats), and both open the dashboard without a "isn't in this build" lock.
// A local debug build makes the save. Dismiss #ann-play first.
// usage: node scripts/v151-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v151-live";
const local = process.argv[4] ?? "http://127.0.0.1:5196/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };

const visibleIn = async (page, sel, w = 852, h = 393) => page.evaluate(({ sel, w, h }) => {
  const el = document.querySelector(sel);
  if (!el) return { ok: false, why: "missing" };
  const b = el.getBoundingClientRect();
  const inView = b.width > 0 && b.height > 0 && b.right > 4 && b.bottom > 4 && b.left < w - 4 && b.top < h - 4;
  return { ok: inView, box: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } };
}, { sel, w, h });

const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "barbarian"; s.player.name = "Garr"; s.player.level = 12;
  s.player.skills = { bash: 1 };
  return JSON.stringify(s);
});
await b0.close();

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
    localStorage.setItem("ember-crypt-last-seen-ver", "1.50");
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
  C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
  C("What's new card shows v1.51", !!(annText && /1\.51/.test(annText) && /dashboard/i.test(annText)), annText ? ((annText.match(/[^\n]*1\.51[^\n]*/) ?? [annText.slice(0, 180)])[0]) : "card missing");

  const homeDash = page.locator('#heroes [data-hact="dash"]');
  C("home screen shows Choose your hero and a Dashboard button", await page.locator("#heroes .htitle").innerText().then((t) => /Choose your hero/.test(t)).catch(() => false) && (await homeDash.count()) >= 1);
  const homeVis = await visibleIn(page, '#heroes [data-hact="dash"]');
  C("home Dashboard button is on screen at 852x393", homeVis.ok, JSON.stringify(homeVis));
  await page.screenshot({ path: `${out}/02-home-button${sfx}.png` });

  await page.waitForTimeout(450);
  await homeDash.click();
  await page.waitForTimeout(1200);
  const opened = await page.evaluate(() => ({
    admin: !!document.getElementById("admin"),
    heroesOpen: !document.getElementById("heroes")?.hidden,
    hash: location.hash,
    adminText: document.getElementById("admin")?.innerText?.slice(0, 500) ?? "",
  }));
  C("home Dashboard opens the stats dashboard without leaving character select, and the stats server is in this build",
    opened.admin && opened.heroesOpen && opened.hash === "#/admin" && /Ember Crypt stats/.test(opened.adminText) && !/isn't in this build/.test(opened.adminText),
    JSON.stringify({ ...opened, adminText: opened.adminText.replace(/\s+/g, " ").slice(0, 200) }));
  await page.screenshot({ path: `${out}/03-home-dashboard${sfx}.png` });
  if (opened.admin) {
    await page.locator('#admin [data-a="close"]').click();
    await page.waitForTimeout(400);
  }

  const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
  if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
  try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}

  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  const inGameVis = await visibleIn(page, '.pbody-settings .set-col:not(.help) [data-act="mx-dash"]');
  C("in-game Settings left column has a visible Dashboard button at 852x393 (no scroll)", inGameVis.ok, JSON.stringify(inGameVis));
  await page.screenshot({ path: `${out}/04-settings-ingame${sfx}.png` });

  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.51 with the new patch note", /1\.51/.test(body) && /dashboard/i.test(body), (body.match(/[^\n]*1\.51[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/05-live-patch-note${sfx}.png` });

  await page.evaluate(() => document.querySelector(".pbody-settings .statsbox .mxbox [data-act='mx-dash']")?.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(200);
  const statsVis = await visibleIn(page, ".pbody-settings .statsbox .mxbox [data-act='mx-dash']");
  C("Settings → Play stats still has a Dashboard button", statsVis.ok, JSON.stringify(statsVis));
  await page.screenshot({ path: `${out}/06-settings-playstats${sfx}.png` });

  await page.locator(".pbody-settings .statsbox .mxbox [data-act='mx-dash']").click();
  await page.waitForTimeout(1200);
  const fromSettings = await page.evaluate(() => {
    const t = document.getElementById("admin")?.innerText ?? "";
    return { ok: !!document.getElementById("admin") && /Ember Crypt stats/.test(t) && !/isn't in this build/.test(t), text: t.replace(/\s+/g, " ").slice(0, 200) };
  });
  C("Play stats Dashboard opens the stats dashboard, and the stats server is in this build", fromSettings.ok, fromSettings.text);
  if (fromSettings.ok) {
    await page.screenshot({ path: `${out}/07-settings-dashboard${sfx}.png` });
    await page.locator('#admin [data-a="close"]').click();
    await page.waitForTimeout(200);
  }

  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}

const passed = checks.every(Boolean);
writeFileSync(`${out}/notes.json`, JSON.stringify({ passed, total: checks.length, failed: checks.filter((x) => !x).length }, null, 2));
console.log(passed ? `ALL ${checks.length} PASSED` : `FAILED ${checks.filter((x) => !x).length} of ${checks.length}`);
process.exit(passed ? 0 : 1);
