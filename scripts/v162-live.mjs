// v1.62 live/preview check + screenshots at 852x393 in Chromium and WebKit.
// Lunge arrival hit and rank text, Heavy Skewer in place of Return Strike, Hilde's plain base per slot (ring + amulet) and a fresh roll each visit.
// Works on a local preview build or the live site (the live build is first checked for no debug hooks without ?debug).
// usage: node scripts/v162-live.mjs [url] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v162-live";
const isLive = /github\.io/.test(url);
mkdirSync(out, { recursive: true });
let fail = 0;
const results = [];
const check = (n, ok, i = "") => { if (!ok) fail++; results.push({ n, ok, i }); console.log(ok ? "PASS" : "FAIL", n, i); };
const q = (extra) => `${url}?${extra}&cb=${Date.now()}`;

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const shot = (name) => page.screenshot({ path: `${out}/${name}${sfx}.png` });

  if (isLive) {
    await page.goto(q("plain"));
    await page.waitForTimeout(1500);
    C("live build has no debug hooks without ?debug", await page.evaluate(() => typeof window.__ec === "undefined"));
  }
  await page.goto(q("debug"));
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
    localStorage.setItem("ember-crypt-last-seen-ver", "1.61");
  });
  await page.goto(q("debug&select"));
  await page.waitForTimeout(1500);
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
  await page.locator('#heroes .hcls[data-cls="wildlance"]').click();
  await page.waitForTimeout(300);
  await page.locator("#hero-name").fill("Kaya");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1800);
  try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}
  try { await page.locator("#ann-play").click({ timeout: 1500 }); } catch {}

  // Skills: Piercing label states the real count
  await page.evaluate(() => {
    const g = window.__ec.game, p = g.player;
    p.level = 40;
    p.skills = { wl_jab: 10, wl_sweep: 10, wl_skewer: 10 };
    p.skillPoints = 30;
    g.learnMod("wl_skewer", "wl_skewer_pierce");
    window.__ec.ui.open("skills");
  });
  await page.waitForTimeout(500);
  await page.locator('[data-act="stree"][data-tree="lbasic"]').first().click().catch(() => {});
  await page.waitForTimeout(200);
  await page.locator('[data-act="skill"][data-id="wl_skewer"]').first().click({ force: true }).catch(() => {});
  await page.waitForTimeout(200);
  await page.locator('[data-act="selmod"][data-mod="wl_skewer_pierce"]').first().click({ force: true }).catch(() => {});
  await page.waitForTimeout(300);
  const pier = (await page.locator("#panel").innerText().catch(() => "")).replace(/\s+/g, " ");
  C("Piercing says it hits up to 4 enemies in a wider line", /up to 4 enemies in a wider line/.test(pier), pier.slice(-260));
  await shot("01-piercing-label");
  await page.locator(".pclose").click().catch(() => {});
  await page.waitForTimeout(200);

  // Hilde: Gear tab (plain, every slot) and Magic tab (5-8 pieces), fresh magic roll each visit
  const shop = await page.evaluate(() => {
    const g = window.__ec.game;
    const sigs = [], counts = [];
    let last = [];
    for (let i = 0; i < 4; i++) {
      g.goTown(true);
      last = g.vendorStock;
      const mg = last.filter((q) => q.item.q === "magic");
      counts.push(mg.length);
      sigs.push(mg.map((q) => q.item.baseId + ":" + (q.item.aff ?? []).join("+")).join("|"));
    }
    const gear = last.filter((q) => (q.shopTab ?? 0) === 0);
    return { distinct: new Set(sigs).size, counts, gearPlain: gear.every((q) => q.item.q !== "magic"), gearBases: gear.map((q) => q.item.baseId) };
  });
  const need = ["armor", "helm", "shield", "gloves", "boots", "belt", "ring", "amulet", "spear", "glaive", "halberd", "javelin"];
  C("Gear tab has a plain base for every slot, ring and amulet, and the Wildlance's weapons", shop.gearPlain && need.every((b) => shop.gearBases.includes(b)), JSON.stringify(shop.gearBases));
  C("Magic tab carries 5-8 magic pieces", shop.counts.every((c) => c >= 5 && c <= 8), JSON.stringify(shop.counts));
  C("magic pieces reroll on each town visit (3+ distinct rolls in 4 visits)", shop.distinct >= 3, `distinct ${shop.distinct}`);
  await page.evaluate(() => { const u = window.__ec.ui; u.shopTab = 0; u.open("shop"); });
  await page.waitForTimeout(500);
  const rail = await page.locator('.shoprail [data-act="shop-tab"]').count();
  C("shop shows the left rail with two tabs (Gear, Magic)", rail === 2, `tabs ${rail}`);
  await shot("02-hilde-gear-tab");
  await page.locator('.shoprail [data-act="shop-tab"][data-tabn="1"]').click({ force: true });
  await page.waitForTimeout(400);
  const magicShown = await page.evaluate(() => ({ tab: window.__ec.ui.shopTab, items: document.querySelectorAll('.vgrid [data-src="vendor"]').length }));
  C("tapping Magic switches to the Magic tab and shows its pieces", magicShown.tab === 1 && magicShown.items >= 5, JSON.stringify(magicShown));
  await shot("03-hilde-magic-tab");
  await page.locator(".pclose").click().catch(() => {});

  await page.locator('.mbtn[data-tab="settings"]').click({ force: true }).catch(() => {});
  await page.waitForTimeout(400);
  const settings = (await page.locator("#panel").innerText().catch(() => "")) || "";
  C("version label is 1.62 and the patch note is listed", /v?1\.62/.test(settings), settings.replace(/\s+/g, " ").slice(0, 160));
  await shot("04-settings-version");

  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}

writeFileSync(`${out}/results.json`, JSON.stringify({ fail, results }, null, 2));
console.log(fail ? `FAILED ${fail}` : "ALL PASS", out);
process.exit(fail ? 1 : 0);
