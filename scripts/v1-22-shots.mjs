// v1.22 at 852x393 in Chromium and WebKit: (1) the "Anything feel off?" card's Report / × work with another finger held and never
// fire twice, (2) auto mana potion for a held skill after 0.3 s (and taps still work), (3) sound: Settings Sound off → on builds a
// new AudioContext, and a context that stays silent shows "Tap for sound", one tap on it rebuilds. Network mocked. No page errors.
// usage: node scripts/v1-22-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v1-22";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => { errs.push(e.message); console.log("PAGEERR", e.stack?.split("\n").slice(0, 4).join(" | ")); });
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const ev = (f, a) => page.evaluate(f, a);
  await page.route("**/rest/v1/rpc/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
  // count AudioContexts; "mute" makes a context report suspended and ignore resume() (iOS after backgrounding)
  await page.addInitScript(() => {
    window.__ac = { made: 0, closed: 0, mute: false };
    const Real = window.AudioContext || window.webkitAudioContext;
    if (!Real) return;
    class Counting extends Real {
      constructor(...a) { super(...a); window.__ac.made++; }
      resume() { return window.__ac.mute ? Promise.resolve() : super.resume(); }
      close() { window.__ac.closed++; return super.close(); }
      get state() { return window.__ac.mute ? "suspended" : super.state; }
    }
    window.AudioContext = Counting; window.webkitAudioContext = Counting;
  });
  await page.goto(`${base}?debug&new&seed=21`);
  await page.waitForTimeout(800);
  await ev(() => {
    const s = __ec.game.toSave();
    s.player.cls = "amazon"; s.player.name = "Zed"; s.player.level = 30;
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1500);
  await ev(() => { __ec.game.maxFloor = 40; __ec.game.goDungeon(8); __ec.game.monsters = []; });
  await page.waitForTimeout(300);
  const tap = (sel) => page.locator(sel).first().tap({ force: true });
  const has = (sel) => page.locator(sel).count().then((n) => n > 0);
  const showCard = async () => {
    await ev(() => { localStorage.removeItem("ember-crypt-feedback-prompt-at"); __ec.fb.pending("boss"); });
    await page.waitForTimeout(3600);
  };

  // ---- (1) card with another finger held
  await showCard();
  C("the boss-kill card is up", await has(".fbcard"));
  await page.screenshot({ path: `${out}/01-card${sfx}.png` });
  const b = await page.locator(".fbgo").boundingBox();
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  // a finger held on the game (left thumb on the joystick area), then the other thumb lifts on Report
  const heldTap = async (target) => {
    if (ename === "chromium") {
      const cdp = await ctx.newCDPSession(page);
      const tb = await page.locator(target).boundingBox();
      const x = tb.x + tb.width / 2, y = tb.y + tb.height / 2;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 120, y: 280, id: 1 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 120, y: 280, id: 1 }, { x, y, id: 2 }] });
      await page.waitForTimeout(60);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ x, y, id: 2 }] });
      await page.waitForTimeout(250);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ x: 120, y: 280, id: 1 }] });
    } else {
      // WebKit has no multi-touch injection: send the events a held-finger tap produces (pointer events, NO click)
      await ev((sel) => {
        const c = document.querySelector("canvas");
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        const o = (id, x, y) => ({ pointerId: id, pointerType: "touch", isPrimary: id === 7, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y });
        c.dispatchEvent(new PointerEvent("pointerdown", o(7, 120, 280)));
        el.dispatchEvent(new PointerEvent("pointerdown", o(8, r.x + r.width / 2, r.y + r.height / 2)));
        el.dispatchEvent(new PointerEvent("pointerup", o(8, r.x + r.width / 2, r.y + r.height / 2)));
        c.dispatchEvent(new PointerEvent("pointerup", o(7, 120, 280)));
      }, target);
      await page.waitForTimeout(250);
    }
  };
  await heldTap(".fbgo");
  const forms1 = await page.locator(".fbform").count();
  C("Report with another finger held (no click is sent) opens the form, once", forms1 === 1 && !(await has(".fbcard")), String(forms1));
  await page.screenshot({ path: `${out}/02-form-after-held-tap${sfx}.png` });
  await tap("#fb-cancel");
  await page.waitForTimeout(300);
  await showCard();
  await heldTap(".fbx");
  C("× with another finger held dismisses the card", !(await has(".fbcard")) && !(await has(".fbform")));
  // a normal tap still works, exactly once (the click that follows the pointerup is swallowed)
  await showCard();
  await tap(".fbgo");
  await page.waitForTimeout(400);
  C("a plain tap on Report opens exactly one form", (await page.locator(".fbform").count()) === 1);
  await tap("#fb-cancel");
  await page.waitForTimeout(300);

  // ---- (2) auto mana potion, held skill
  await ev(() => { const g = __ec.game; g.player.skills.bash = 1; g.player.slots = ["bash", null, null]; g.player.mpPots = 3; g.player.manaLeft = 0; g.player.mana = 0; g.player.hp = g.player.maxHp ?? g.player.hp; });
  await page.waitForTimeout(200);
  const pots = () => ev(() => __ec.game.player.mpPots);
  const hold = (down) => ev((d) => {
    const el = document.querySelector("#btn-s0");
    const r = el.getBoundingClientRect();
    const o = { pointerId: 21, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
    el.dispatchEvent(new PointerEvent(d ? "pointerdown" : "pointerup", o));
  }, down);
  const p0 = await pots();
  await ev(() => { window.__mp = setInterval(() => { __ec.game.player.mana = Math.min(__ec.game.player.mana, 0); }, 16); });
  await hold(true);
  await page.waitForTimeout(150);
  const p1 = await pots();
  await page.waitForTimeout(450);
  const p2 = await pots();
  await hold(false);
  await ev(() => clearInterval(window.__mp));
  C(`holding Bash with no mana: nothing at 0.15 s (${p0}→${p1}), one potion by 0.6 s (${p2})`, p0 === 3 && p1 === 3 && p2 === 2, `${p0} ${p1} ${p2}`);
  await page.waitForTimeout(2500); // beyond the tap window, swings finished
  await ev(() => { const g = __ec.game; g.player.manaLeft = 0; g.player.mana = 0; });
  await hold(true); await page.waitForTimeout(120); await hold(false); // first press: "Not enough mana"
  await page.waitForTimeout(650); // the fallback swing finishes (a press during a swing isn't read); still inside 1.5 s
  await ev(() => { __ec.game.player.mana = 0; });
  await hold(true); await page.waitForTimeout(120); await hold(false); // second, separate press: drinks at once
  const p3 = await pots();
  C("two quick taps (second within 1.5 s) still drink one", p3 === 1, String(p3));
  await page.screenshot({ path: `${out}/03-auto-mana${sfx}.png` });

  // ---- (3) sound
  await page.locator('.mbtn[data-tab="settings"]').first().tap({ force: true });
  await page.waitForTimeout(500);
  const hasAudio = await ev(() => !!(window.AudioContext || window.webkitAudioContext));
  if (!hasAudio) C("(no Web Audio in this browser: sound checks skipped)", true);
  else {
    await tap('[data-act="testsnd"]'); // starts audio inside a tap
    await page.waitForTimeout(500);
    const a0 = await ev(() => ({ ...window.__ac }));
    await tap('[data-act="toggle"][data-key="sound"]'); // off
    await page.waitForTimeout(200);
    const aOff = await ev(() => ({ ...window.__ac }));
    await tap('[data-act="toggle"][data-key="sound"]'); // on
    await page.waitForTimeout(500);
    const aOn = await ev(() => ({ ...window.__ac, state: __ec.sfx.state, enabled: __ec.sfx.enabled }));
    C(`Sound off keeps the audio (${aOff.made} made); Sound back on builds a new one (${a0.made}→${aOn.made}), closes the old, and it runs`, aOff.made === a0.made && aOn.made === a0.made + 1 && aOn.closed === a0.closed + 1 && aOn.state === "running" && aOn.enabled, JSON.stringify({ a0, aOff, aOn }));
    // silent context: "Tap for sound" after ~0.3 s, one tap rebuilds it
    await tap('[data-act="close"], .pclose, #hud .x').catch(() => {});
    await ev(() => __ec.ui.close?.());
    await page.waitForTimeout(300);
    await ev(() => { window.__ac.mute = true; });
    const m0 = await ev(() => window.__ac.made);
    await ev(() => __ec.sfx.visibility(true)); // (a synthetic visibilitychange trips the SW-update handler, which is absent with serviceWorkers blocked)
    await tap("canvas"); // a tap: unlock() runs and checks again 0.3 s later
    await page.waitForTimeout(150);
    const early = await has(".sndhint");
    await page.waitForTimeout(450);
    C("a silent context: no hint at 0.15 s, 'Tap for sound' by 0.6 s", !early && (await has(".sndhint")), String(early));
    await page.screenshot({ path: `${out}/04-tap-for-sound${sfx}.png` });
    await ev(() => { window.__ac.mute = false; });
    await tap(".sndhint");
    await page.waitForTimeout(600);
    const aFix = await ev(() => ({ made: window.__ac.made, state: __ec.sfx.state }));
    C("one tap on the hint rebuilds the audio, it runs, and the hint is gone", aFix.made > m0 && aFix.state === "running" && !(await has(".sndhint")), JSON.stringify({ m0, aFix }));
  }
  C("no page errors", errs.length === 0, errs.join("|"));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
