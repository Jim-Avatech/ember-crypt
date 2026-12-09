// Patch-note bars in the Settings mocks (A: About tab, B: patch notes section) at 852x393, Chromium + WebKit.
// Checks: full list (88 bars), all collapsed at first, version + date on each bar, one bar open at a time, body lazy (not in the DOM
// while collapsed), scroll position kept when a bar opens, 44px touch targets, aria-expanded, no sideways overflow.
// Also measures render time and DOM node counts. usage: node scripts/settings-patchnotes-shots.mjs <baseUrl> <outDir>
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.argv[2] ?? "http://localhost:5199/ember-crypt/";
const out = process.argv[3] ?? "/workspace/side-projects/ember-crypt-notes/screenshots/settings-mocks";
mkdirSync(out, { recursive: true });
const q = (mode, e2 = "") => `${url}?debug&sui=${mode}${e2}&cb=${Date.now()}`;
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };
const perf = {};
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  for (const mode of ["a", "b"]) {
    const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    const C = (n, ok, i) => check(`[${ename}/${mode}] ${n}`, ok, i);
    const shot = (n) => page.screenshot({ path: `${out}/${n}${sfx}.png` });
    await page.goto(q(mode));
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.63"); });
    await page.goto(q(mode, "&select")); await page.waitForTimeout(1200);
    await page.locator('#heroes .hcls[data-cls="berserker"]').click();
    await page.locator("#hero-name").fill("Ember");
    await page.locator('#heroes [data-hact="create"]').click(); await page.waitForTimeout(1800);
    for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1500 }); } catch {} }
    await page.addStyleTag({ content: "#toast{display:none!important}" });
    await page.locator('.mbtn[data-tab="settings"]').click(); await page.waitForTimeout(400);
    if (mode === "a") { await page.locator('.gu-rt[data-t="about"]').click(); await page.waitForTimeout(300); }
    else { await page.evaluate(() => document.querySelector("#gs-about").scrollIntoView()); await page.waitForTimeout(300); }
    const scroller = mode === "a" ? "#gu-pane" : ".pbody-settings";
    // scroll so the Patch notes frame is at the top of the view
    const toNotes = () => page.evaluate((sc) => { const s = document.querySelector(sc); const f = [...document.querySelectorAll(".gu-frame")].find((x) => /Patch notes/.test(x.querySelector(".gu-fh")?.textContent ?? "")); const top = f.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop; s.scrollTop = top - (sc === ".pbody-settings" ? 76 : 2); }, scroller);
    await toNotes(); await page.waitForTimeout(200);
    const st = await page.evaluate(() => {
      const bars = [...document.querySelectorAll(".gu-pn")];
      const info = bars.map((b) => { const btn = b.querySelector(".gu-pnb"); const r = btn.getBoundingClientRect(); return { v: btn.querySelector(".gu-pnv").textContent, d: btn.querySelector(".gu-pnd")?.textContent ?? "", open: b.classList.contains("open"), exp: btn.getAttribute("aria-expanded"), h: Math.round(r.height), tag: btn.tagName }; });
      return { n: bars.length, open: info.filter((x) => x.open).length, bodies: document.querySelectorAll(".gu-pnc").length, older: [...document.querySelectorAll(".gu-acch")].filter((x) => /Older versions/.test(x.textContent)).length, first: info[0], second: info[1], last: info[info.length - 1], minH: Math.min(...info.map((x) => x.h)), allButton: info.every((x) => x.tag === "BUTTON"), noDate: info.filter((x) => !x.d).length, frame: [...document.querySelectorAll(".gu-fh")].map((x) => x.textContent.trim()).filter((t) => /Patch/.test(t))[0] };
    });
    C("full list: every patch note is its own bar", st.n === 88, `${st.n} bars`);
    C("newest first (v1.63, then v1.62) and oldest last (v0.8.1)", st.first.v === "v1.63" && st.second.v === "v1.62" && st.last.v === "v0.8.1", `${st.first.v} ${st.second.v} … ${st.last.v}`);
    C("all bars collapsed at first, no bodies in the DOM", st.open === 0 && st.bodies === 0, `open=${st.open} bodies=${st.bodies}`);
    C("no 'Older versions' fold left", st.older === 0);
    C("every bar shows a date", st.noDate === 0, `first ${st.first.d}, last ${st.last.d}`);
    C("bars are buttons, at least 44px tall", st.allButton && st.minH >= 44, `min ${st.minH}px`);
    C("aria-expanded=false on collapsed bars", st.first.exp === "false");
    await shot(`pn-${mode}-about-collapsed`);
    // open one bar (v1.62, second)
    const scrollTop = () => page.evaluate((sc) => document.querySelector(sc).scrollTop, scroller);
    const t0 = await scrollTop();
    const barTop = () => page.evaluate((sc) => { const b = document.querySelector('.gu-pnb[data-k="pn-1.62"]'); return b.getBoundingClientRect().top; }, scroller);
    const bt0 = await barTop();
    await page.locator('.gu-pnb[data-k="pn-1.62"]').click(); await page.waitForTimeout(300);
    const t1 = await scrollTop(), bt1 = await barTop();
    const o1 = await page.evaluate(() => ({ open: [...document.querySelectorAll(".gu-pn.open .gu-pnv")].map((x) => x.textContent), bodies: document.querySelectorAll(".gu-pnc").length, exp: document.querySelector('.gu-pnb[data-k="pn-1.62"]').getAttribute("aria-expanded"), text: document.querySelector("#pn-1\\.62-b")?.textContent.replace(/\s+/g, " ").slice(0, 80) }));
    C("tapping a bar opens it (body built, aria-expanded=true)", o1.open.length === 1 && o1.open[0] === "v1.62" && o1.bodies === 1 && o1.exp === "true", JSON.stringify(o1));
    C("scroll position kept when a bar opens", Math.abs(t0 - t1) < 2 && Math.abs(bt0 - bt1) < 2, `scroll ${t0}->${t1}, bar top ${Math.round(bt0)}->${Math.round(bt1)}`);
    await shot(`pn-${mode}-about-one-expanded`);
    // open another: the first closes
    await page.locator('.gu-pnb[data-k="pn-1.40"]').click(); await page.waitForTimeout(300);
    const o2 = await page.evaluate(() => [...document.querySelectorAll(".gu-pn.open .gu-pnv")].map((x) => x.textContent));
    C("opening another bar closes the first (one open at a time)", o2.length === 1 && o2[0] === "v1.40", JSON.stringify(o2));
    await page.locator('.gu-pnb[data-k="pn-1.40"]').click(); await page.waitForTimeout(300);
    const o3 = await page.evaluate(() => document.querySelectorAll(".gu-pn.open").length);
    C("tapping the open bar closes it", o3 === 0);
    // sideways overflow
    const wide = await page.evaluate((sc) => { const p = document.querySelector(sc); return [...p.querySelectorAll(".gu-pn *")].filter((e) => e.getBoundingClientRect().right > p.getBoundingClientRect().right + 1).length; }, scroller);
    C("no sideways overflow in the bars", wide === 0);
    // ---- render timing: redraw the panel 20x collapsed and with one note expanded
    const timing = await page.evaluate(async () => {
      const ui = window.__ec.ui;
      const run = (openV) => {
        ui.suPatch = openV;
        ui.renderPanel(); // warm
        const t = performance.now();
        for (let i = 0; i < 20; i++) ui.renderPanel();
        const ms = (performance.now() - t) / 20;
        const nodes = document.querySelector("#panel").getElementsByTagName("*").length;
        const noteNodes = [...document.querySelectorAll(".gu-pn")].reduce((a, b) => a + b.getElementsByTagName("*").length + 1, 0);
        return { ms: +ms.toFixed(2), nodes, noteNodes };
      };
      const collapsed = run("");
      const one = run("1.62");
      // what if every body were built (not lazy)?
      const all = (() => { return null; })();
      ui.suPatch = "";
      ui.renderPanel();
      return { collapsed, one };
    });
    perf[`${ename}-${mode}`] = timing;
    console.log(`[${ename}/${mode}] render ms:`, JSON.stringify(timing));
    C("no page errors", errs.length === 0, errs.slice(0, 2).join("|"));
    await ctx.close();
  }
  await br.close();
}
writeFileSync(`${out}/pn-render-timing.json`, JSON.stringify(perf, null, 1));
console.log(fail ? `FAILED ${fail}` : "ALL PASS");
process.exit(fail ? 1 : 0);
