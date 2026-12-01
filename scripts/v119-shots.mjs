// v1.19: the 🎤 is hidden in an iPhone / iPad Home Screen app (emulated: navigator.standalone, and display-mode: standalone on
// iPhone / iPad-as-Mac UAs) and the keyboard-mic hint is shown; Chromium (a normal tab), Android-style installed Chrome and a
// desktop-style context still show it. 852x393, Chromium and WebKit. The network is mocked; Web Speech is faked.
// usage: node scripts/v119-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v119";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
// env: what the page believes about itself
const init = (env) => `(() => {
  const env = ${JSON.stringify(env)};
  const def = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch {} };
  if (env.standalone !== undefined) def(navigator, "standalone", env.standalone);
  if (env.platform) def(navigator, "platform", env.platform);
  if (env.touch) def(navigator, "maxTouchPoints", env.touch);
  if (env.displayStandalone) { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => /display-mode:\\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q); }
  delete window.SpeechRecognition;
  window.webkitSpeechRecognition = class { start() { this.go = true; } stop() { setTimeout(() => this.onend && this.onend(), 10); } abort() {} };
})();`;
const cases = [
  { id: "ios-nav-standalone", label: "iPhone Home Screen app (navigator.standalone)", ua: IPHONE, env: { standalone: true }, hidden: true },
  { id: "ios-display-mode", label: "iPhone Home Screen app (display-mode: standalone only)", ua: IPHONE, env: { displayStandalone: true }, hidden: true },
  { id: "ipad-as-mac", label: "iPad reporting as a Mac, installed", ua: MAC, env: { platform: "MacIntel", touch: 5, displayStandalone: true }, hidden: true },
  { id: "ios-tab", label: "iPhone Safari tab (not installed)", ua: IPHONE, env: { standalone: false }, hidden: false },
  { id: "android-installed", label: "Android Chrome installed (display-mode standalone)", ua: ANDROID, env: { displayStandalone: true }, hidden: false },
  { id: "chromium-tab", label: "plain browser tab", ua: undefined, env: {}, hidden: false },
];
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const errs = [];
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  for (const c of cases) {
    const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block", ...(c.ua ? { userAgent: c.ua } : {}) });
    await ctx.addInitScript(init(c.env));
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.route("**/rest/v1/rpc/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, error: "bad_key" }) }));
    await page.goto(`${base}?debug&new&seed=21`);
    await page.waitForTimeout(700);
    await page.evaluate(() => {
      const s = __ec.game.toSave();
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "9.9");
    });
    await page.goto(`${base}?debug&slot=2`);
    await page.waitForTimeout(1500);
    await page.evaluate(() => __ec.fb.open("bug"));
    await page.waitForTimeout(250);
    const st = await page.evaluate(() => ({
      mic: !!document.querySelector("#fb-mic") && document.querySelector("#fb-mic").offsetParent !== null,
      note: document.querySelector("#fb-err").textContent,
      attach: document.querySelector("#fb-attach").textContent,
      send: !!document.querySelector("#fb-send") && !document.querySelector("#fb-send").disabled,
      typing: !document.querySelector("#fb-text").disabled,
    }));
    if (c.hidden) {
      C(`${c.label}: the 🎤 is hidden and the keyboard-mic hint is shown`, !st.mic && /keyboard's mic key/.test(st.note) && !/🎤/.test(st.attach), JSON.stringify(st));
      C(`${c.label}: typing and Send still work`, st.send && st.typing);
    } else {
      C(`${c.label}: the 🎤 is still shown (and no hint)`, st.mic && !/keyboard's mic/.test(st.note), JSON.stringify(st));
    }
    if (c.id === "ios-nav-standalone" || c.id === "chromium-tab") await page.screenshot({ path: `${out}/${c.id === "chromium-tab" ? "02-mic-shown-in-browser" : "01-mic-hidden-ios-standalone"}${sfx}.png` });
    await ctx.close();
  }
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
