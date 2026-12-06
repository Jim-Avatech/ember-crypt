// v1.53 at 852x393 in Chromium and WebKit: the joystick never sticks. A touch goes down and drags, then the browser
// "forgets" the pointerup (we never send it). Each safety net must stop the hero: lost capture, the last touch ending,
// the page going to the background, window blur. A normal touch release still works.
// usage: node scripts/v1-53-shots.mjs [baseUrl] [outDir]   (base must be a ?debug build)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5197/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v153";
mkdirSync(out, { recursive: true });
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${base}?debug&new&seed=7`);
  await page.evaluate(() => { localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&new&seed=7`);
  await page.waitForTimeout(900);
  try { await page.locator("#np-later").click({ timeout: 2000 }); } catch {}
  const pos = () => page.evaluate(() => ({ x: window.__ec.game.player.x, y: window.__ec.game.player.y, joy: window.__ec.input.joyId }));
  const fire = (kind, id, x, y) => page.evaluate(([k, i, px, py]) => {
    const t = document.querySelector("canvas");
    t.dispatchEvent(new PointerEvent(k, { pointerId: i, pointerType: "touch", clientX: px, clientY: py, bubbles: true, cancelable: true, isPrimary: true }));
  }, [kind, id, x, y]);
  const moved = async (ms = 500) => { const a = await pos(); await page.waitForTimeout(ms); const b = await pos(); return Math.hypot(b.x - a.x, b.y - a.y); };
  const grab = async (id) => { await fire("pointerdown", id, 150, 300); await fire("pointermove", id, 215, 300); await page.waitForTimeout(250); };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);

  await grab(11);
  C("held joystick moves the hero", (await moved()) > 0.3);
  await page.screenshot({ path: `${out}/${ename}-held.png` });
  await fire("pointerup", 11, 215, 300);
  C("normal pointerup stops the hero", (await moved()) < 0.01);

  await grab(12);
  await fire("lostpointercapture", 12, 215, 300);
  C("lost capture (no pointerup) stops the hero", (await moved()) < 0.01 && (await pos()).joy === null);

  await grab(13);
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  C("page hidden stops the hero", (await moved()) < 0.01 && (await pos()).joy === null);
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); });

  await grab(14);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  C("window blur stops the hero", (await moved()) < 0.01 && (await pos()).joy === null);

  if (ename === "chromium") {
    await grab(15);
    await page.evaluate(() => window.dispatchEvent(new TouchEvent("touchend", { touches: [], bubbles: true })));
    C("last touch ended (touchend, none left) stops the hero", (await moved()) < 0.01 && (await pos()).joy === null);
  }

  await grab(16);
  C("a new touch grabs the joystick again after a stuck one", (await moved()) > 0.3);
  await page.screenshot({ path: `${out}/${ename}-regrab.png` });
  await fire("pointerup", 16, 215, 300);
  C("no page errors", errs.length === 0, errs.join("|"));
  await br.close();
}
console.log(fail ? `${fail} FAILED` : "ALL PASS");
process.exit(fail ? 1 : 0);
