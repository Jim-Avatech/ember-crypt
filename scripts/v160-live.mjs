// v1.60 Glaive and Halberd art + screenshots at 852x393 in Chromium and WebKit.
// Works on a local build or the live site: the live build is first checked for no debug hooks (plain URL),
// then driven with ?debug. Creates a Wildlance, equips a Glaive and a Halberd, and stills each weapon in
// hand plus both icons in the inventory.
// usage: node scripts/v160-live.mjs [url] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v160-live";
const isLive = /github\.io/.test(url);
mkdirSync(out, { recursive: true });
let fail = 0;
const results = [];
const check = (n, ok, i = "") => { if (!ok) fail++; results.push({ n, ok, i }); console.log(ok ? "PASS" : "FAIL", n, i); };
const q = (extra) => `${url}?${extra}&cb=${Date.now()}`;

async function poseAndZoom(page) {
  await page.evaluate(() => {
    const g = window.__ec.game, p = g.player, r = window.__ec.renderer;
    p.moving = false;
    p.fx = 1;
    p.fy = -1;
    p.action = { type: "swing", skill: "basic", t: 0.54, dur: 1, hitAt: [1], hands: [0], hitsDone: 1, target: null };
    const sx = r.cx(p.x, p.y);
    const sy = r.cy(p.x, p.y) - 22 * r.ascale;
    const c = r.canvas;
    c.style.imageRendering = "pixelated";
    c.style.transformOrigin = `${sx}px ${sy}px`;
    c.style.transform = "scale(3.5)";
    c.style.zIndex = "5";
    for (const el of document.querySelectorAll("#hud, #pad, #skills, .mbar, #minimap, #buffs, #toast, #announce, #np, .pmenu, #inv, #char, #bag, #paper")) {
      el.style.visibility = "hidden";
    }
    let n = c.parentElement;
    while (n && n !== document.body) {
      n.style.overflow = "visible";
      n = n.parentElement;
    }
  });
  await page.waitForTimeout(120);
}

async function resetView(page) {
  await page.evaluate(() => {
    const g = window.__ec.game, p = g.player, r = window.__ec.renderer;
    p.action = null;
    const c = r.canvas;
    c.style.transform = "";
    c.style.transformOrigin = "";
    c.style.zIndex = "";
    for (const el of document.querySelectorAll("#hud, #pad, #skills, .mbar, #minimap, #buffs, #toast, #announce, #np, .pmenu, #inv, #char, #bag, #paper")) {
      el.style.visibility = "";
    }
  });
}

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
    localStorage.setItem("ember-crypt-last-seen-ver", "1.60");
  });
  await page.goto(q("debug&select"));
  await page.waitForTimeout(1500);
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
  const card = page.locator('#heroes .hcls[data-cls="wildlance"]');
  C("hero select lists the Wildlance", (await card.count()) === 1);
  await card.click();
  await page.waitForTimeout(300);
  await shot("01-hero-select");
  await page.locator("#hero-name").fill("Kaya");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1800);
  try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}
  try { await page.locator("#ann-play").click({ timeout: 1500 }); } catch {}

  const looks = await page.evaluate(() => {
    const g = window.__ec.game, p = g.player;
    const mk = window.__ec.items.makeItem;
    p.equip.main = mk("glaive", 24);
    p.equip.off = null;
    p.bag = p.bag.filter((e) => e.item.baseId !== "halberd" && e.item.baseId !== "glaive");
    p.bag.push({ item: mk("halberd", 24), x: 0, y: 0 });
    const gl = window.__ec.data && null;
    return {
      cls: p.cls,
      main: p.equip.main?.baseId,
      mainLook: (window.__ec.renderer.playerLook(g).main),
      bag: p.bag.map((e) => e.item.baseId),
    };
  });
  C("a Glaive is in hand and looks like a glaive, not a pike", looks.main === "glaive" && looks.mainLook === "glaive", JSON.stringify(looks));
  await page.waitForTimeout(200);
  await poseAndZoom(page);
  await shot("02-glaive-in-hand");
  await resetView(page);

  const hal = await page.evaluate(() => {
    const g = window.__ec.game, p = g.player;
    const mk = window.__ec.items.makeItem;
    // swap: Halberd in hand, Glaive in the bag so both icons show together
    p.equip.main = mk("halberd", 24);
    p.equip.off = null;
    p.bag = p.bag.filter((e) => e.item.baseId !== "halberd" && e.item.baseId !== "glaive");
    p.bag.push({ item: mk("glaive", 24), x: 0, y: 0 });
    return { main: p.equip.main?.baseId, look: window.__ec.renderer.playerLook(g).main };
  });
  C("a Halberd is in hand and looks like a halberd, not a pike", hal.main === "halberd" && hal.look === "halberd", JSON.stringify(hal));
  await page.waitForTimeout(200);
  await poseAndZoom(page);
  await shot("03-halberd-in-hand");
  await resetView(page);

  const invBtn = page.locator('.mbtn[data-tab="inv"]');
  await invBtn.click({ force: true });
  await page.waitForTimeout(400);
  const inv = await page.evaluate(() => {
    const alts = [...document.querySelectorAll("#panel img, .gi img, .eqi img")].map((im) => im.getAttribute("alt") || "");
    return { alts, text: (document.querySelector("#inv, #bag, #paper")?.innerText || "").slice(0, 400) };
  });
  C("inventory shows both the Glaive and the Halberd", inv.alts.some((a) => /glaive/i.test(a)) && inv.alts.some((a) => /halberd/i.test(a)), JSON.stringify(inv.alts));
  await shot("04-inventory-both-icons");
  await page.locator(".pclose").click().catch(() => {});
  await page.waitForTimeout(200);

  await page.locator('.mbtn[data-tab="settings"]').click({ force: true }).catch(() => {});
  await page.waitForTimeout(400);
  const settings = (await page.locator("#panel").innerText().catch(() => "")) || "";
  C("version label is 1.60", /v?1\.60/.test(settings), settings.replace(/\s+/g, " ").slice(0, 180));
  await shot("05-settings-version");

  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}

writeFileSync(`${out}/results.json`, JSON.stringify({ fail, results }, null, 2));
console.log(fail ? `FAILED ${fail}` : "ALL PASS", out);
process.exit(fail ? 1 : 0);
