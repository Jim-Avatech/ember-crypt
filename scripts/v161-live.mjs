// v1.61 live/preview check + screenshots at 852x393 in Chromium and WebKit.
// Lunge arrival hit and rank text, Heavy Skewer in place of Return Strike, Hilde's plain base per slot (ring + amulet) and a fresh roll each visit.
// Works on a local preview build or the live site (the live build is first checked for no debug hooks without ?debug).
// usage: node scripts/v161-live.mjs [url] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v161-live";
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

  // a Wildlance with Lunge at rank 2
  await page.evaluate(() => {
    const g = window.__ec.game, p = g.player;
    p.level = 40;
    p.skills = { wl_jab: 10, wl_sweep: 10, wl_skewer: 10 };
    p.skillPoints = 30;
    g.learnMod("wl_jab", "wl_jab_lunge");
    g.learnMod("wl_jab", "wl_jab_lunge");
    window.__ec.ui.open("skills");
  });
  await page.waitForTimeout(500);
  await page.locator('[data-act="stree"][data-tree="lbasic"]').first().click().catch(() => {});
  await page.waitForTimeout(200);
  await page.locator('[data-act="skill"][data-id="wl_jab"]').first().click({ force: true }).catch(() => {});
  await page.waitForTimeout(200);
  await page.locator('[data-act="selmod"][data-mod="wl_jab_lunge"]').first().click({ force: true }).catch(() => {});
  await page.waitForTimeout(300);
  const lung = (await page.locator("#panel").innerText().catch(() => "")).replace(/\s+/g, " ");
  C("Lunge at rank 2 shows its range and the rank-3 step (3.25 now, 3.5 next)", /3\.25/.test(lung) && /3\.5/.test(lung), lung.slice(0, 260));
  await shot("01-lunge-rank2-next-rank");

  await page.locator('[data-act="skill"][data-id="wl_skewer"]').first().click({ force: true }).catch(() => {});
  await page.waitForTimeout(300);
  const sk = (await page.locator("#panel").innerText().catch(() => "")).replace(/\s+/g, " ");
  C("Skewer Throw lists Piercing, Heavy Skewer and Splinter, no Return Strike", /Piercing/.test(sk) && /Heavy Skewer/.test(sk) && /Splinter/.test(sk) && !/Return Strike/.test(sk), sk.slice(0, 260));
  await page.locator('[data-act="selmod"][data-mod="wl_skewer_heavy"]').first().click({ force: true }).catch(() => {});
  await page.waitForTimeout(300);
  await shot("02-heavy-skewer");
  await page.locator(".pclose").click().catch(() => {});
  await page.waitForTimeout(200);

  // Lunge in camp: the arrival jab fires the moment she lands
  const lunge = await page.evaluate(async () => {
    const g = window.__ec.game, p = g.player;
    g.goTown(true);
    g.player.x = g.monsters.find((m) => m.dummy).x - 3.4;
    g.player.y = g.monsters.find((m) => m.dummy).y;
    g.player.action = null;
    const x0 = g.player.x;
    g.castSkill("wl_jab", g.derived());
    await new Promise((r) => setTimeout(r, 500));
    return { moved: g.player.x - x0, combo: g.player.wl?.combo ?? 0 };
  });
  C("Lunge dashes and lands its arrival jab (combo of two follow-ups armed)", lunge.moved > 1.5 && lunge.combo === 2, JSON.stringify(lunge));

  // Hilde: a base for every slot and a new magic roll on each visit
  const shop = await page.evaluate(() => {
    const g = window.__ec.game;
    const sigs = [];
    let last = null;
    for (let i = 0; i < 4; i++) {
      g.goTown(true);
      last = g.vendorStock.map((q) => q.item);
      sigs.push(last.filter((it) => it.q === "magic").map((it) => it.baseId + ":" + (it.aff ?? []).join("+")).join("|"));
    }
    const plain = new Set(last.filter((it) => it.q !== "magic").map((it) => it.baseId));
    return { distinct: new Set(sigs).size, plain: [...plain], total: last.length };
  });
  const need = ["armor", "helm", "shield", "gloves", "boots", "belt", "ring", "amulet", "spear", "glaive", "halberd", "javelin"];
  C("Hilde's plain stock has every slot, ring and amulet, and the Wildlance's weapons", need.every((b) => shop.plain.includes(b)), JSON.stringify(shop.plain));
  C("magic pieces reroll on each town visit (3+ distinct rolls in 4 visits)", shop.distinct >= 3, `distinct ${shop.distinct}`);
  await page.evaluate(() => window.__ec.ui.open("shop"));
  await page.waitForTimeout(500);
  await shot("03-hilde-shop");
  await page.locator(".pclose").click().catch(() => {});

  await page.locator('.mbtn[data-tab="settings"]').click({ force: true }).catch(() => {});
  await page.waitForTimeout(400);
  const settings = (await page.locator("#panel").innerText().catch(() => "")) || "";
  C("version label is 1.61 and the patch note is listed", /v?1\.61/.test(settings), settings.replace(/\s+/g, " ").slice(0, 160));
  await shot("04-settings-version");

  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}

writeFileSync(`${out}/results.json`, JSON.stringify({ fail, results }, null, 2));
console.log(fail ? `FAILED ${fail}` : "ALL PASS", out);
process.exit(fail ? 1 : 0);
