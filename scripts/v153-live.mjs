// v1.53 LIVE check (production, no ?debug hooks) at 852x393, Chromium and WebKit: What's new / Settings show v1.53, and the
// joystick lets go when the browser never sends a pointerup (the on-screen stick, "Show joystick" on, drops on page-hidden / blur / lost capture).
// A local debug build makes the save. usage: node scripts/v153-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v153-live";
const local = process.argv[4] ?? "http://127.0.0.1:5197/ember-crypt/";
mkdirSync(out, { recursive: true });
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => { const s = __ec.game.toSave(); s.player.cls = "barbarian"; s.player.name = "Garr"; s.player.level = 12; s.player.skills = { bash: 1 }; return JSON.stringify(s); });
await b0.close();
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message + " @" + ((e.stack || "").split("\n")[1] || "").trim().slice(0, 120)));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(800);
  await page.evaluate((s) => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", s);
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true, showJoystick: true }));
    localStorage.setItem("ember-crypt-last-seen-ver", "1.52");
  }, saveJson);
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(1800);
  let annText = null;
  if (await page.locator(".announce").count()) {
    annText = await page.locator(".announce").innerText();
    await page.screenshot({ path: `${out}/01-whats-new${sfx}.png` });
    await page.locator("#ann-play").click();
    await page.waitForTimeout(500);
  }
  C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
  C("What's new card shows v1.53 joystick fix", !!(annText && /1\.53/.test(annText) && /joystick/i.test(annText)), annText ? annText.replace(/\s+/g, " ").slice(0, 160) : "card missing");
  const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
  if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
  try { await page.locator("#np-later").click({ timeout: 5000 }); await page.waitForTimeout(400); } catch {}

  const joyOn = () => page.evaluate(() => document.getElementById("joy")?.classList.contains("on") ?? false);
  const fire = (kind, id, x, y) => page.evaluate(([k, i, px, py]) => {
    document.querySelector("canvas").dispatchEvent(new PointerEvent(k, { pointerId: i, pointerType: "touch", clientX: px, clientY: py, bubbles: true, cancelable: true, isPrimary: true }));
  }, [kind, id, x, y]);
  const grab = async (id) => { await fire("pointerdown", id, 150, 300); await fire("pointermove", id, 215, 300); await page.waitForTimeout(300); };
  await grab(21);
  C("stick shows while the thumb is down", await joyOn());
  await page.screenshot({ path: `${out}/02-stick-held${sfx}.png` });
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(300);
  C("page sent to the background with no pointerup: the stick lets go", !(await joyOn()));
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); });
  await grab(22);
  await fire("lostpointercapture", 22, 215, 300);
  await page.waitForTimeout(300);
  C("lost pointer capture with no pointerup: the stick lets go", !(await joyOn()));
  await grab(23);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(300);
  C("window blur with no pointerup: the stick lets go", !(await joyOn()));
  await grab(24);
  await fire("pointerup", 24, 215, 300);
  await page.waitForTimeout(300);
  C("a normal release still lets go", !(await joyOn()));
  await page.screenshot({ path: `${out}/03-stick-released${sfx}.png` });

  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.53 with the new patch note", /1\.53/.test(body) && /joystick/i.test(body), (body.match(/[^\n]*1\.53[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/04-live-patch-note${sfx}.png` });
  // serviceWorkers are blocked in this test, so the SW update hook (on a visibilitychange we fire) has no registration: ignore that one
  const real = errs.filter((m) => !/\bupdate\b/.test(m));
  C("no page errors (besides the blocked-service-worker update hook)", real.length === 0, real.join("|"));
  await br.close();
}
console.log(fail ? `${fail} FAILED` : "ALL PASS");
process.exit(fail ? 1 : 0);
