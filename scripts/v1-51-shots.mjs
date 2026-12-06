// v1.51 at 852x393 in Chromium and WebKit: Settings shows the v1.51 note; Dashboard is on the
// home / character-select screen (opens without starting play), in the Settings left column,
// and still in Play stats.
// usage: node scripts/v1-51-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5196/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v151";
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

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);

  await page.goto(`${base}?debug&adminmock`);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&new&adminmock&seed=7`);
  await page.waitForTimeout(800);
  try { await page.locator("#np-later").click({ timeout: 2500 }); } catch {}
  const saveJson = await page.evaluate(() => {
    const g = __ec.game, s = g.toSave();
    s.player.cls = "barbarian";
    s.player.name = "Garr";
    s.player.level = 12;
    return JSON.stringify(s);
  });
  await page.evaluate((s) => {
    localStorage.setItem("ember-crypt-save-v1#2", s);
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  }, saveJson);

  await page.goto(`${base}?debug&select&adminmock`);
  await page.waitForTimeout(1200);
  const homeDash = page.locator('#heroes [data-hact="dash"]');
  C("home screen shows Choose your hero and a Dashboard button", await page.locator("#heroes .htitle").innerText().then((t) => /Choose your hero/.test(t)) && (await homeDash.count()) === 1);
  const homeVis = await visibleIn(page, '#heroes [data-hact="dash"]');
  C("home Dashboard button is on screen at 852x393", homeVis.ok, JSON.stringify(homeVis));
  await page.screenshot({ path: `${out}/01-home-button${sfx}.png` });

  await page.waitForTimeout(450);
  await homeDash.click();
  await page.waitForTimeout(800);
  const opened = await page.evaluate(() => ({
    admin: !!document.getElementById("admin"),
    heroesOpen: !document.getElementById("heroes")?.hidden,
    hash: location.hash,
    adminText: document.getElementById("admin")?.innerText?.slice(0, 400) ?? "",
  }));
  C("home Dashboard opens the stats dashboard without leaving character select",
    opened.admin && opened.heroesOpen && opened.hash === "#/admin" && /Ember Crypt stats/.test(opened.adminText) && !/isn't in this build/.test(opened.adminText),
    JSON.stringify({ ...opened, adminText: opened.adminText.replace(/\s+/g, " ").slice(0, 180) }));
  await page.screenshot({ path: `${out}/02-home-dashboard${sfx}.png` });
  await page.locator('#admin [data-a="close"]').click();
  await page.waitForTimeout(400);
  const back = await page.evaluate(() => ({
    admin: !!document.getElementById("admin"),
    heroesOpen: !document.getElementById("heroes")?.hidden,
    hash: location.hash,
  }));
  C("closing the dashboard from home returns to character select (still not in play)",
    !back.admin && back.heroesOpen && back.hash !== "#/admin",
    JSON.stringify(back));

  await page.locator('#heroes [data-hact="pick"][data-slot="2"]').click();
  await page.waitForTimeout(1200);
  try { await page.locator("#np-later").click({ timeout: 2500 }); } catch {}
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  const inGameVis = await visibleIn(page, '.pbody-settings .set-col:not(.help) [data-act="mx-dash"]');
  C("in-game Settings left column has a visible Dashboard button at 852x393 (no scroll)", inGameVis.ok, JSON.stringify(inGameVis));
  await page.screenshot({ path: `${out}/03-settings-ingame${sfx}.png` });

  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.51 and its patch note", /1\.51/.test(body) && /dashboard/i.test(body) && /home screen|picking your character/i.test(body), (body.match(/[^\n]*1\.51[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/04-patch-note${sfx}.png` });

  await page.evaluate(() => document.querySelector(".pbody-settings .statsbox .mxbox [data-act='mx-dash']")?.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(200);
  const statsVis = await visibleIn(page, ".pbody-settings .statsbox .mxbox [data-act='mx-dash']");
  C("Settings → Play stats still has a Dashboard button", statsVis.ok, JSON.stringify(statsVis));
  await page.screenshot({ path: `${out}/05-settings-playstats${sfx}.png` });

  await page.locator(".pbody-settings .statsbox .mxbox [data-act='mx-dash']").click();
  await page.waitForTimeout(800);
  const fromSettings = await page.evaluate(() => {
    const t = document.getElementById("admin")?.innerText ?? "";
    return !!document.getElementById("admin") && /Ember Crypt stats/.test(t) && !/isn't in this build/.test(t);
  });
  C("Play stats Dashboard opens the stats dashboard", fromSettings);
  if (fromSettings) {
    await page.locator('#admin [data-a="close"]').click();
    await page.waitForTimeout(200);
  }

  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}

const passed = checks.every(Boolean);
console.log(passed ? `ALL ${checks.length} PASSED` : `FAILED ${checks.filter((x) => !x).length} of ${checks.length}`);
process.exit(passed ? 0 : 1);
