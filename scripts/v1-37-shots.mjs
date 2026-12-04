// v1.37: a Wizard crafts a wand with Brann; no attack stats, only Wizard +skills. 852x393 in Chromium and WebKit.
// usage: node scripts/v1-37-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5194/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v137";
mkdirSync(out, { recursive: true });
let fails = 0;
const check = (n, ok, i = "") => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${base}?debug&select`);
  await page.waitForTimeout(900);
  await page.locator('.hcls[data-cls="wizard"]').click();
  await page.waitForTimeout(200);
  await page.fill("#hero-name", "Wynn");
  await page.locator("[data-hact=create]").click();
  await page.waitForTimeout(800);
  const uid = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.goTown(true);
    p.gold = 999999;
    const w = __ec.items.makeItem("wand", 30);
    w.uid = 777001;
    const bag = p.bag;
    // reuse the wand already in the bag slot list
    const cur = bag.find((e) => e.item.baseId === "wand");
    if (cur) { cur.item = w; } else throw new Error("no wand in bag");
    __ec.ui.open("craft");
    return w.uid;
  });
  await page.waitForTimeout(200);
  await page.locator(`[data-src="bag"][data-uid="${uid}"]`).tap();
  await page.waitForTimeout(150);
  await page.locator('[data-act="craft-yes"]').tap();
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(150); await page.locator('[data-act="craft-again"]').tap();
    await page.waitForTimeout(150); await page.locator('[data-act="craft-yes"]').tap();
  }
  await page.waitForTimeout(250);
  const res = await page.evaluate((u) => {
    const it = __ec.game.player.bag.find((e) => e.item.uid === u).item;
    return { mods: it.mods, aff: it.aff, q: it.q };
  }, uid);
  const bad = (res.mods ?? []).filter((m) => ["edmg", "mindmg", "maxdmg", "ar", "ias"].includes(m.s));
  const sk = (res.mods ?? []).filter((m) => ["skill", "clsk", "tabsk"].includes(m.s));
  check(`[${ename}] crafted wand has 3 affixes`, (res.aff ?? []).length === 3, JSON.stringify(res));
  check(`[${ename}] no attack stats on the crafted wand`, bad.length === 0, JSON.stringify(bad));
  check(`[${ename}] any +skill is Wizard's`, sk.every((m) => m.s === "clsk" ? m.sk === "wizard" : m.s === "tabsk" ? ["wbasic", "wcombat", "wutility", "wultimate"].includes(m.sk) : true), JSON.stringify(sk));
  check(`[${ename}] no page errors`, errs.length === 0, errs.join("|"));
  await page.screenshot({ path: `${out}/crafted-caster-tooltip${sfx}.png` });
  console.log(ename, JSON.stringify(res.mods));
  await br.close();
}
console.log(fails ? `${fails} FAILED` : "all checks passed");
process.exit(fails ? 1 : 0);
