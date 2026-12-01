// v1.20 at 852x393 in Chromium and WebKit: the admin Feedback tab shows source and "fixed in", opens on "Open"
// (new + triaged + planned), and the chips filter. Mock data only: nothing real is read or sent.
// usage: node scripts/v120-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, existsSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v120";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.route("**/rest/v1/rpc/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, error: "bad_key" }) }));
  const tap = (sel) => page.locator(sel).first().tap({ force: true });
  const list = () => page.evaluate(() => [...document.querySelectorAll("#admin .fbc")].map((e) => ({
    m: e.querySelector(".fbm").textContent.slice(0, 24), src: e.querySelector(".t-src")?.textContent, fix: e.querySelector(".t-fixed")?.textContent ?? null,
  })));
  await page.goto(`${base}?debug&adminmock#/admin`);
  await page.waitForTimeout(1200);
  await tap('#admin [data-tab="feedback"]');
  await page.waitForTimeout(400);
  const chips = await page.evaluate(() => [...document.querySelectorAll("#admin [data-fbf]")].map((b) => b.textContent.trim() + (b.classList.contains("on") ? "*" : "")));
  C("chips: Open (selected), All, then the five statuses", chips.length === 7 && /^Open 3\*$/.test(chips[0]) && /^All 4$/.test(chips[1]), JSON.stringify(chips));
  let l = await list();
  C("it opens on Open: new + triaged + planned only (3), each with its source", l.length === 3 && l.every((x) => x.src && !x.fix), JSON.stringify(l));
  await page.screenshot({ path: `${out}/01-feedback-open${sfx}.png` });
  await tap('#admin [data-fbf=""]');
  await page.waitForTimeout(250);
  l = await list();
  const fixed = l.find((x) => /Poison javelins/.test(x.m));
  C("All shows 4, and the fixed one says its source (chat) and 'fixed in v1.15'", l.length === 4 && fixed && fixed.src === "chat" && fixed.fix === "fixed in v1.15", JSON.stringify(l));
  const fixInput = await page.evaluate(() => document.querySelector("#admin .fbfix[value='v1.15']")?.getBoundingClientRect().toJSON() ?? null);
  C("the fixed-in box is there, at least 44px tall, on screen", fixInput && fixInput.height >= 44 && fixInput.right <= 852, JSON.stringify(fixInput));
  await page.screenshot({ path: `${out}/02-feedback-all${sfx}.png` });
  await tap('#admin [data-fbf="fixed"]');
  await page.waitForTimeout(250);
  l = await list();
  C("the 'fixed' chip shows just the fixed one", l.length === 1 && l[0].fix === "fixed in v1.15", JSON.stringify(l));
  await tap('#admin [data-fbf="open"]');
  await page.waitForTimeout(250);
  C("tapping Open again goes back to 3", (await list()).length === 3);
  C("no page errors", errs.length === 0, errs.join("|"));
  await br.close();
}
for (const f of ["01-feedback-open", "02-feedback-all", "01-feedback-open-webkit", "02-feedback-all-webkit"]) check(`screenshot ${f}.png exists`, existsSync(`${out}/${f}.png`));
const bad = checks.filter((x) => !x).length;
console.log(bad ? `${bad} FAILED` : `ALL ${checks.length} CHECKS PASSED`);
process.exit(bad ? 1 : 0);
