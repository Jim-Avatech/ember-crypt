// v1.18 at 852x393 (and 393x852 for portrait) in Chromium and WebKit:
//  - "A new version is live" announcement: landscape + portrait, scrolls, Play, shows once, first-ever launch is silent,
//    queued ahead of the tutorial hint and the stats prompt
//  - the Report / Feedback form rotated to portrait (typed text kept, still paused, Send above a (simulated) keyboard) and back
//  - the 🎤 dictate button: idle, listening, appending with the 1000 cap, refused, and the unsupported fallback
// The network is mocked and Web Speech is faked (a real microphone can't be used here); nothing is sent anywhere.
// usage: node scripts/v118-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v118";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };

// a controllable visual viewport (what iOS shrinks when the keyboard opens) and a fake Web Speech
const initScript = (mode) => `(() => {
  const t = new EventTarget();
  const vv = Object.assign(t, { width: innerWidth, height: innerHeight, offsetTop: 0, offsetLeft: 0, scale: 1 });
  let kb = 0;
  const sync = () => { vv.width = innerWidth; vv.height = Math.max(100, innerHeight - kb); t.dispatchEvent(new Event("resize")); };
  addEventListener("resize", sync);
  window.__kb = (h) => { kb = h; sync(); };
  Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
  const mode = ${JSON.stringify(mode)};
  delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
  if (mode !== "none") {
    class Rec {
      constructor() { window.__rec = this; this.started = false; }
      start() { this.started = true; if (mode === "denied") setTimeout(() => { this.onerror && this.onerror({ error: "service-not-allowed" }); this.onend && this.onend(); }, 30); }
      stop() { this.started = false; setTimeout(() => this.onend && this.onend(), 20); }
      abort() { this.started = false; }
      say(items, idx = 0) { this.onresult && this.onresult({ resultIndex: idx, results: items.map(([x, f]) => Object.assign([{ transcript: x }], { isFinal: f })) }); }
    }
    window.webkitSpeechRecognition = Rec;
  }
})();`;

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const errs = [];
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const open = async ({ w = 852, h = 393, speech = "fake" } = {}) => {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
    await ctx.addInitScript(initScript(speech));
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.route("**/rest/v1/rpc/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, error: "bad_key" }) }));
    return { ctx, page };
  };
  /** a returning player: a saved hero, a last-seen version (or none), the tutorial not yet seen */
  const seed = async (page, { lastSeen, tutorialSeen = true } = {}) => {
    await page.goto(`${base}?debug&new&seed=21`);
    await page.waitForTimeout(700);
    await page.evaluate(([lastSeen, tutorialSeen]) => {
      const s = __ec.game.toSave();
      s.player.cls = "sorceress"; s.player.name = "Zed"; s.player.level = 24;
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen }));
      if (lastSeen) localStorage.setItem("ember-crypt-last-seen-ver", lastSeen);
    }, [lastSeen, tutorialSeen]);
  };
  const has = (page, sel) => page.locator(sel).count().then((n) => n > 0);
  const tap = (page, sel) => page.locator(sel).first().tap({ force: true });
  const box = (page, sel) => page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().toJSON(), sel);

  // ================================================================= the announcement, landscape
  {
    const { ctx, page } = await open();
    await seed(page, { lastSeen: "1.16", tutorialSeen: false });
    await page.goto(`${base}?debug&slot=2&announce&nick`);
    await page.waitForTimeout(1500);
    C("a returning player sees the announcement before play", await has(page, ".announce"));
    const a = await page.evaluate(() => ({
      head: document.querySelector(".annhead b").textContent,
      vers: [...document.querySelectorAll(".annver h3")].map((h) => h.textContent.trim().split(" ")[0]),
      foot: document.querySelector(".annfoot p").textContent,
      box: document.querySelector(".annbox").getBoundingClientRect().toJSON(),
      play: document.querySelector("#ann-play").getBoundingClientRect().toJSON(),
      sc: { h: document.querySelector(".annscroll").scrollHeight, c: document.querySelector(".annscroll").clientHeight },
      tutorial: document.getElementById("tutorial").hidden,
    }));
    const cur = a.head.match(/v([\d.]+)/)?.[1];
    C("heading names the new version; notes newest first (current first, the oldest unseen last)", /^A new version is live: v1\.\d+/.test(a.head) && a.vers[0] === `v${cur}` && a.vers.length >= 2 && a.vers[a.vers.length - 1] === "v1.17", JSON.stringify(a));
    C("the note at the bottom: all patch notes can be viewed in Settings", a.foot === "All patch notes can be viewed in Settings.", a.foot);
    C("it fits 852x393 with a big Play button always visible", a.box.bottom <= 393 && a.box.top >= 0 && a.play.height >= 52 && a.play.bottom <= 393 && a.play.width > 300, JSON.stringify([a.box, a.play]));
    C("the notes area scrolls when long", a.sc.h > a.sc.c, JSON.stringify(a.sc));
    C("the tutorial hint waits behind it", a.tutorial === true);
    await page.screenshot({ path: `${out}/01-announcement${sfx}.png` });
    // scroll by touch (the global touchmove rule must let it)
    const before = await page.evaluate(() => document.querySelector(".annscroll").scrollTop);
    await page.evaluate(() => { document.querySelector(".annscroll").scrollTop = 9999; });
    await page.waitForTimeout(100);
    C("it scrolls to the end", (await page.evaluate(() => document.querySelector(".annscroll").scrollTop)) > before);
    const t0 = await page.evaluate(() => __ec.game.time);
    await page.waitForTimeout(500);
    C("the game is paused while it is up", (await page.evaluate(() => __ec.game.time)) === t0);
    await page.waitForTimeout(4200);
    C("the nickname (stats) prompt waits for it", !(await has(page, ".nickprompt")));
    await tap(page, "#ann-play");
    await page.waitForTimeout(250);
    C("Play closes it and the tutorial hint comes back", !(await has(page, ".announce")) && (await page.evaluate(() => document.getElementById("tutorial").hidden)) === false);
    await page.waitForTimeout(4800);
    C("then the nickname prompt shows (one at a time, announcement first)", await has(page, ".nickprompt"));
    C("last-seen is stored apart from the save", (await page.evaluate(() => localStorage.getItem("ember-crypt-last-seen-ver"))) === cur && !/last-seen/.test(await page.evaluate(() => localStorage.getItem("ember-crypt-save-v1#2"))));
    await page.goto(`${base}?debug&slot=2&announce`);
    await page.waitForTimeout(1500);
    C("opening the same version again shows nothing", !(await has(page, ".announce")));
    // a long skip: five versions and a count of the rest
    await page.evaluate(() => localStorage.setItem("ember-crypt-last-seen-ver", "1.10"));
    await page.goto(`${base}?debug&slot=2&announce`);
    await page.waitForTimeout(1500);
    const far = await page.evaluate(() => ({ n: document.querySelectorAll(".annver").length, more: document.querySelector(".annmore")?.textContent ?? "" }));
    C("skipped many versions: capped at 5 with a pointer to Settings", far.n === 5 && /older version/.test(far.more) && /Settings/.test(far.more), JSON.stringify(far));
    await ctx.close();
  }
  // a brand-new player: nothing, recorded silently
  {
    const { ctx, page } = await open();
    await page.goto(`${base}?debug&new&seed=21&announce`);
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => localStorage.getItem("ember-crypt-last-seen-ver"));
    C("first-ever launch: no announcement, current version recorded silently", !(await has(page, ".announce")) && /^1\.\d+/.test(st ?? ""), String(st));
    await ctx.close();
  }
  // ================================================================= the announcement, portrait
  {
    const { ctx, page } = await open({ w: 393, h: 852 });
    await seed(page, { lastSeen: "1.15" });
    await page.goto(`${base}?debug&slot=2&announce`);
    await page.waitForTimeout(1500);
    const a = await page.evaluate(() => ({ box: document.querySelector(".annbox").getBoundingClientRect().toJSON(), play: document.querySelector("#ann-play").getBoundingClientRect().toJSON(), n: document.querySelectorAll(".annver").length }));
    C("portrait: the announcement fits 393x852, Play reachable", a.box.right <= 393 && a.box.bottom <= 852 && a.play.bottom <= 852 && a.play.height >= 52 && a.n >= 3, JSON.stringify(a));
    await page.screenshot({ path: `${out}/02-announcement-portrait${sfx}.png` });
    await tap(page, "#ann-play");
    await page.waitForTimeout(250);
    C("closing it in portrait leaves the usual rotate prompt", !(await has(page, ".announce")) && (await page.evaluate(() => getComputedStyle(document.getElementById("rotate")).display)) === "flex");
    await ctx.close();
  }

  // ================================================================= the feedback form: landscape → portrait → keyboard → back
  {
    const { ctx, page } = await open();
    await seed(page, { lastSeen: "9.9" });
    await page.goto(`${base}?debug&slot=2`);
    await page.waitForTimeout(1500);
    await page.evaluate(() => __ec.fb.open("balance"));
    await page.waitForTimeout(250);
    await page.locator("#fb-text").tap({ force: true });
    const TXT = "Two Cave Brutes took me from full to dead on floor 8.";
    await page.keyboard.type(TXT);
    C("landscape: the form is as before (not portrait layout)", !(await page.evaluate(() => document.querySelector(".fbform").classList.contains("fbp"))));
    await page.setViewportSize({ width: 393, height: 852 });
    await page.waitForTimeout(500);
    const p = await page.evaluate(() => ({
      fbp: document.querySelector(".fbform").classList.contains("fbp"),
      val: document.querySelector("#fb-text").value,
      ta: document.querySelector("#fb-text").getBoundingClientRect().toJSON(),
      send: document.querySelector("#fb-send").getBoundingClientRect().toJSON(),
      cancel: document.querySelector("#fb-cancel").getBoundingClientRect().toJSON(),
      cats: [...document.querySelectorAll(".fbcat")].map((b) => b.getBoundingClientRect().toJSON()),
      on: document.querySelector(".fbcat.on")?.dataset.cat,
      time: __ec.game.time,
    }));
    C("rotated to portrait: the portrait layout turns on and the typed text is kept", p.fbp && p.val === TXT && p.on === "balance", JSON.stringify([p.fbp, p.val, p.on]));
    C("portrait: a full-width tall text box (>= 300px tall)", p.ta.width >= 393 - 40 && p.ta.height >= 300, JSON.stringify(p.ta));
    C("portrait: four category chips in a row across the top, 44px tall", p.cats.length === 4 && p.cats.every((c) => c.height >= 44 && c.top < 120 && c.right <= 393), JSON.stringify(p.cats[0]));
    C("portrait: Send and Cancel are on screen, full width, 44px+", p.send.bottom <= 852 && p.cancel.bottom <= 852 && p.send.height >= 44 && p.send.width > 150, JSON.stringify([p.send, p.cancel]));
    await page.waitForTimeout(400);
    C("the game stays paused while the form is open", (await page.evaluate(() => __ec.game.time)) === p.time);
    await page.screenshot({ path: `${out}/03-feedback-portrait${sfx}.png` });
    // the keyboard comes up (the visual viewport shrinks): Send stays above it
    await page.evaluate(() => window.__kb(340));
    await page.waitForTimeout(300);
    const k = await page.evaluate(() => ({
      form: document.querySelector(".fbform").getBoundingClientRect().toJSON(),
      send: document.querySelector("#fb-send").getBoundingClientRect().toJSON(),
      ta: document.querySelector("#fb-text").getBoundingClientRect().toJSON(),
      kb: document.querySelector(".fbform").classList.contains("fbkb"),
      fbp: document.querySelector(".fbform").classList.contains("fbp"),
    }));
    C("keyboard up (portrait): the form shrinks to what is above it, Send stays visible, still portrait", Math.abs(k.form.height - (852 - 340)) < 2 && k.send.bottom <= 852 - 340 && k.ta.height >= 100 && k.kb && k.fbp, JSON.stringify(k));
    await page.screenshot({ path: `${out}/04-feedback-portrait-keyboard${sfx}.png` });
    await page.evaluate(() => window.__kb(0));
    await page.waitForTimeout(200);
    // back to landscape with the form still open
    await page.setViewportSize({ width: 852, height: 393 });
    await page.waitForTimeout(500);
    const l = await page.evaluate(() => ({ fbp: document.querySelector(".fbform").classList.contains("fbp"), val: document.querySelector("#fb-text").value, send: document.querySelector("#fb-send").getBoundingClientRect().toJSON() }));
    C("back to landscape: text kept, landscape layout, Send on screen", !l.fbp && l.val === TXT && l.send.bottom <= 393, JSON.stringify(l));
    await page.evaluate(() => window.__kb(200));
    await page.waitForTimeout(300);
    const lk = await page.evaluate(() => ({ send: document.querySelector("#fb-send").getBoundingClientRect().toJSON(), vh: window.visualViewport.height }));
    C("keyboard up in landscape: Send is still above it", lk.send.bottom <= lk.vh + 1 && lk.send.top >= 0, JSON.stringify(lk));
    await page.evaluate(() => window.__kb(0));
    // close while portrait → the existing rotate prompt
    await page.setViewportSize({ width: 393, height: 852 });
    await page.waitForTimeout(400);
    await tap(page, "#fb-cancel");
    await page.waitForTimeout(250);
    C("closing the form in portrait returns to the rotate-to-landscape screen", !(await has(page, ".fbform")) && (await page.evaluate(() => getComputedStyle(document.getElementById("rotate")).display)) === "flex");
    await ctx.close();
  }

  // ================================================================= dictation
  {
    const { ctx, page } = await open();
    await seed(page, { lastSeen: "9.9" });
    await page.goto(`${base}?debug&slot=2`);
    await page.waitForTimeout(1500);
    await page.evaluate(() => __ec.fb.open("bug"));
    await page.waitForTimeout(250);
    const m0 = await box(page, "#fb-mic");
    C("the 🎤 button is there, 44x44, inside the box", !!m0 && m0.width >= 44 && m0.height >= 44);
    C("form still fits 852x393 with the mic", (await box(page, ".fbbox")).bottom <= 393);
    await page.screenshot({ path: `${out}/05-mic-idle${sfx}.png` });
    await tap(page, "#fb-mic");
    await page.waitForTimeout(250);
    const s = await page.evaluate(() => ({ on: document.querySelector("#fb-mic").classList.contains("on"), pressed: document.querySelector("#fb-mic").getAttribute("aria-pressed"), note: document.querySelector("#fb-err").textContent, listening: document.querySelector(".fbform").classList.contains("listening"), started: window.__rec?.started }));
    C("tap starts listening: obvious state (red button, ⏹, box outline, 'Listening…' note)", s.on && s.pressed === "true" && /Listening/.test(s.note) && s.listening && s.started, JSON.stringify(s));
    await page.evaluate(() => window.__rec.say([["my game freez", false]]));
    await page.waitForTimeout(100);
    C("what is being heard shows live", /my game freez/.test(await page.textContent("#fb-err")));
    await page.screenshot({ path: `${out}/06-mic-listening${sfx}.png` });
    await page.evaluate(() => window.__rec.say([["my game freezes on floor three", true]]));
    await page.waitForTimeout(100);
    C("the final words are appended to the box", (await page.inputValue("#fb-text")) === "my game freezes on floor three");
    await page.evaluate(() => window.__rec.say([["my game freezes on floor three", true], ["when I open the bag", true]], 1));
    await page.waitForTimeout(100);
    C("the next phrase is appended after a space", (await page.inputValue("#fb-text")) === "my game freezes on floor three when I open the bag");
    await tap(page, "#fb-mic");
    await page.waitForTimeout(300);
    const s2 = await page.evaluate(() => ({ on: document.querySelector("#fb-mic").classList.contains("on"), pressed: document.querySelector("#fb-mic").getAttribute("aria-pressed"), count: document.querySelector("#fb-count").textContent }));
    C("tap again stops it; the counter counted the dictation", !s2.on && s2.pressed === "false" && s2.count === `${"my game freezes on floor three when I open the bag".length}/1000`, JSON.stringify(s2));
    await page.locator("#fb-text").tap({ force: true });
    await page.keyboard.type(" !");
    C("the dictated text is editable", (await page.inputValue("#fb-text")).endsWith("bag !"));
    // the cap
    await page.evaluate(() => { const t = document.querySelector("#fb-text"); t.value = "x".repeat(990); t.dispatchEvent(new Event("input")); });
    await tap(page, "#fb-mic");
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__rec.say([["this is much longer than ten characters", true]]));
    await page.waitForTimeout(300);
    C("dictation respects the 1000-character cap and stops at it", (await page.inputValue("#fb-text")).length === 1000 && !(await page.evaluate(() => document.querySelector("#fb-mic").classList.contains("on"))) && /1000/.test(await page.textContent("#fb-err")));
    // in portrait too
    await page.evaluate(() => { const t = document.querySelector("#fb-text"); t.value = ""; t.dispatchEvent(new Event("input")); });
    await page.setViewportSize({ width: 393, height: 852 });
    await page.waitForTimeout(400);
    await tap(page, "#fb-mic");
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__rec.say([["it also works upright", false]]));
    await page.waitForTimeout(150);
    const pm = await box(page, "#fb-mic");
    C("portrait: the mic is inside the tall box and listening shows", pm.width >= 44 && pm.right <= 393 && pm.bottom <= 852 && /Listening|upright/.test(await page.textContent("#fb-err")));
    await page.screenshot({ path: `${out}/07-mic-listening-portrait${sfx}.png` });
    await ctx.close();
  }
  // a refusal (iOS Home Screen app on older iOS, or "no" to the mic): the button goes away, a hint stays
  {
    const { ctx, page } = await open({ speech: "denied" });
    await seed(page, { lastSeen: "9.9" });
    await page.goto(`${base}?debug&slot=2`);
    await page.waitForTimeout(1500);
    await page.evaluate(() => __ec.fb.open("bug"));
    await page.waitForTimeout(250);
    await tap(page, "#fb-mic");
    await page.waitForTimeout(400);
    C("refused: the mic hides and the form says to use the keyboard's mic", !(await page.evaluate(() => document.querySelector("#fb-mic").offsetParent !== null)) && /keyboard's mic/.test(await page.textContent("#fb-err")));
    C("refused: typing and Send still work", await page.locator("#fb-text").isEnabled() && await page.locator("#fb-send").isEnabled());
    await ctx.close();
  }
  // unsupported: no button, a hint, no errors
  {
    const { ctx, page } = await open({ speech: "none" });
    await seed(page, { lastSeen: "9.9" });
    await page.goto(`${base}?debug&slot=2`);
    await page.waitForTimeout(1500);
    await page.evaluate(() => __ec.fb.open("bug"));
    await page.waitForTimeout(250);
    C("unsupported browser: no mic button, a hint to use the keyboard's mic", !(await has(page, "#fb-mic")) && /keyboard's mic/.test(await page.textContent("#fb-err")));
    C("unsupported: the long note doesn't promise a mic", !/🎤/.test(await page.textContent("#fb-attach")));
    await page.screenshot({ path: `${out}/08-mic-unsupported${sfx}.png` });
    await ctx.close();
  }
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
