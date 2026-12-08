// Settings sub-states (paste form, nickname form, delete-shared confirm, reset confirm, cloud box, feedback form, hero select) at 852x393.
// Works on the current (before) layout and the mocks: they keep every data-act. usage: node scripts/settings-states.mjs <baseUrl> <outDir> <prefix> [extraQuery]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const url = process.argv[2] ?? "http://localhost:5199/ember-crypt/";
const out = process.argv[3] ?? "screenshots/settings-before";
const pre = process.argv[4] ?? "20";
const extra = process.argv[5] ?? "";
mkdirSync(out, { recursive: true });
const q = (e2 = "") => `${url}?debug${extra ? "&" + extra : ""}${e2}&cb=${Date.now()}`;
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const shot = (n) => page.screenshot({ path: `${out}/${pre}-${n}${sfx}.png` });
  await page.goto(q());
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.63"); });
  await page.goto(q("&select"));
  await page.waitForTimeout(1200);
  await page.locator('#heroes .hcls[data-cls="wizard"]').click();
  await page.locator("#hero-name").fill("Ember");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1800);
  for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1500 }); } catch {} }
  await page.waitForTimeout(500);
  // walk into the crypt so "Return to Town" exists
  await page.evaluate(() => { const g = window.__ec.game; try { g.travel(1); } catch (e) {} });
  await page.waitForTimeout(800);
  const openSettings = async () => { await page.locator('.mbtn[data-tab="settings"]').click(); await page.waitForTimeout(400); };
  const tap = async (act, nth = 0) => { await page.locator(`#panel [data-act="${act}"]`).nth(nth).scrollIntoViewIfNeeded(); await page.locator(`#panel [data-act="${act}"]`).nth(nth).click(); await page.waitForTimeout(350); };
  const shotEl = async (sel, n) => { await page.locator(sel).first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(150); await shot(n); };
  await openSettings();
  await shotEl('#panel [data-act="recall"]', "in-crypt-return-to-town");
  await tap("imp-open"); await shotEl("#impcode", "paste-code-form");
  await tap("imp-open");
  await tap("exp-copy").catch(() => {}); await shotEl(".savemsg", "copy-code-message");
  await tap("mx-open").catch(() => {}); await shotEl("#mx-nick", "nickname-form");
  await tap("mx-cancel").catch(() => {});
  await tap("reset"); await shotEl('#panel [data-act="reset"]', "reset-confirm");
  // cloud section (needs ?cloud) shows in the save box if present
  if (await page.locator("#cloud-email").count()) await shotEl("#cloud-email", "cloud-signin");
  await page.locator('#panel [data-act="close"]').click().catch(() => {});
  await page.waitForTimeout(300);
  // feedback form
  await page.evaluate(() => window.__ec.fb.open("bug")).catch(() => {});
  await page.waitForTimeout(700);
  await shot("feedback-form");
  await page.keyboard.press("Escape");
  console.log(ename, "errors", errs.length, errs.slice(0, 2).join("|"));
  await br.close();
}
