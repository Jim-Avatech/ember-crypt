// v1.48 LIVE check (production, no ?debug hooks, real taps): Settings and What's new show v1.48;
// one tap on − respecs a stat with no confirmation pop-up. Still.
// A local debug build makes the save. Dismiss #ann-play first.
// usage: node scripts/v148-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v148-live";
const local = process.argv[4] ?? "http://127.0.0.1:5193/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "berserker"; s.player.name = "Bjorn"; s.player.level = 40;
  s.player.base = { str: 120, dex: 80, vit: 80, ene: 10 };
  s.player.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_stomp: 10 };
  s.player.slots = ["bzk_frenzy", "bzk_bash", "bzk_stomp"];
  s.player.mainAtk = "bzk_bash";
  s.player.resource = 150;
  s.player.skillPoints = 0;
  s.player.statPoints = 0;
  s.player.gold = 0;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("great_sword", 20) };
  s.town = true;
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
    localStorage.setItem("ember-crypt-last-seen-ver", "1.47");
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
  const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
  if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
  try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
  C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
  C("What's new card shows v1.48", !!(annText && /1\.48/.test(annText) && /respec/i.test(annText)), annText ? ((annText.match(/[^\n]*1\.48[^\n]*/) ?? [annText.slice(0, 180)])[0]) : "card missing");
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.48 with the new patch note", /1\.48/.test(body) && /respec/i.test(body) && /confirm/i.test(body), (body.match(/[^\n]*1\.48[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
  await page.locator("#panel-close, .pclose, [data-act='close']").first().click({ timeout: 3000 }).catch(() => page.keyboard.press("Escape"));
  await page.waitForTimeout(400);

  await page.locator('.mbtn[data-tab="char"]').click();
  await page.waitForTimeout(500);
  const vitBefore = await page.locator(".srow").filter({ hasText: "Vitality" }).locator(".sval").innerText();
  await page.locator('.sminus[data-act="unstat"][data-stat="vit"]').click();
  await page.waitForTimeout(400);
  const dialog = await page.locator('.rsp[role="dialog"][aria-label="Remove a point"], [data-act="respec-yes"]').count();
  const vitAfter = await page.locator(".srow").filter({ hasText: "Vitality" }).locator(".sval").innerText();
  const toast = (await page.locator("#toast").textContent().catch(() => "")) ?? "";
  const pts = await page.evaluate(() => document.body.innerText);
  C("one tap on − respecs Vitality with no confirmation pop-up",
    dialog === 0 && vitAfter !== vitBefore && /Point removed|stat point|Stat points/i.test(pts + toast),
    JSON.stringify({ vitBefore, vitAfter, dialog, toast: toast.trim().slice(0, 80) }));
  await page.screenshot({ path: `${out}/02-live-unstat-no-modal${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString() }, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
