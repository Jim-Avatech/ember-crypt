// v1.39 LIVE check (production build has no ?debug hooks): 1) a fresh visitor creates a Berserker on the real New hero
// screen and it plays; 2) a levelled Berserker save made from the same game code is loaded, walks to the dummies, Leaps in,
// builds Fury with Frenzy and pops Unbridled Wrath, all with real taps. Chromium records a clip.
// usage: node scripts/v139-live.mjs [liveUrl] [outDir] [localDevUrl]
import { chromium, webkit } from "@playwright/test";
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v139-live";
const local = process.argv[4] ?? "http://127.0.0.1:5191/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const s = __ec.game.toSave();
  s.player.cls = "berserker"; s.player.name = "Bjorn"; s.player.level = 24;
  s.player.base = { str: 90, dex: 60, vit: 60, ene: 10 };
  s.player.skills = { bzk_bash: 4, bzk_frenzy: 8, bzk_cleave: 2, bzk_hammer: 4, bzk_leap: 6, bzk_war_shout: 4, bzk_stomp: 2, bzk_wrath: 5 };
  s.player.skillMods = { bzk_war_shout: "bzk_shout_surge", bzk_leap: "bzk_leap_pull" };
  s.player.modPts = { bzk_shout_surge: 1, bzk_leap_pull: 1 };
  s.player.skillPoints = 0;
  s.player.slots = ["bzk_frenzy", "bzk_wrath", "bzk_leap"];
  s.player.mainAtk = "bzk_frenzy";
  s.player.resource = 130;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("great_sword", 20) };
  return JSON.stringify(s);
});
await b0.close();
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const errs = [];
  // 1) a brand-new visitor
  {
    const ctx = await br.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.39"); });
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(2000);
    C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
    const nw = page.locator('#heroes [data-hact="new"]');
    if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
    await page.locator('#heroes .hcls[data-cls="berserker"]').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/01-live-class-select-berserker${sfx}.png` });
    C("live New hero screen offers the Berserker", /Create Berserker/.test(await page.locator("#heroes").innerText()));
    await page.locator("#hero-name").fill("Bjorn");
    await page.locator('#heroes [data-hact="create"]').click();
    await page.waitForTimeout(1800);
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    await page.locator('.mbtn[data-tab="char"]').click();
    await page.waitForTimeout(400);
    const sheet = (await page.locator("#panel").innerText()).replace(/\s+/g, " ");
    C("the new live hero is a Berserker with Fury 0 / 150", /Berserker/.test(sheet) && /Fury\s*0\s*\/\s*150/.test(sheet), (sheet.match(/Fury[^A-Z]*/) ?? [""])[0]);
    await page.locator("#panel .pclose").click();
    await page.locator('.mbtn[data-tab="settings"]').click();
    await page.waitForTimeout(400);
    const body = await page.locator("#panel").innerText();
    C("Settings shows v1.39 with the Berserker note", /1\.39/.test(body) && /Berserker/.test(body), (body.match(/[^\n]*1\.39[^\n]*/) ?? [""])[0]);
    await page.screenshot({ path: `${out}/02-live-patch-note${sfx}.png` });
    await ctx.close();
  }
  // 2) a levelled Berserker in camp
  {
    const vdir = `/tmp/v139-live-video-${ename}-${Date.now()}`;
    const ctx = await br.newContext({ ...opts, ...(ename === "chromium" ? { recordVideo: { dir: vdir, size: { width: 852, height: 393 } } } : {}) });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate((s) => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", s);
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "1.39");
    }, saveJson);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    const fury = async () => {
      await page.locator('.mbtn[data-tab="char"]').click();
      await page.waitForTimeout(300);
      const t = await page.evaluate(() => [...document.querySelectorAll(".kv")].find((e) => /Fury/.test(e.textContent))?.textContent ?? "");
      await page.locator("#panel .pclose").click();
      await page.waitForTimeout(200);
      const m = t.match(/(\d+)\s*\/\s*(\d+)/);
      return m ? +m[1] : -1;
    };
    const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
    const f0 = await fury();
    C("the saved Berserker loads with 130 Fury", f0 === 130, String(f0));
    // walk toward the training dummies with the left-hand stick
    await page.mouse.move(200, 250); await page.mouse.down(); await page.mouse.move(180, 200, { steps: 3 });
    await page.waitForTimeout(1200);
    await page.mouse.up();
    await page.waitForTimeout(300);
    await tap("#btn-s2"); // Leap Attack onto the dummies
    await page.waitForTimeout(900);
    const f1 = await fury();
    C("Leap Attack costs 40 Fury live (130 → 90)", f1 === 90, String(f1));
    for (let k = 0; k < 3; k++) { await tap("#btn-s0"); await page.waitForTimeout(650); }
    const f2 = await fury();
    C("Frenzy on the dummies builds Fury back up live (to 150 max)", f2 === 150, String(f2));
    await tap("#btn-s0");
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/03-live-high-fury-combat${sfx}.png` });
    await page.waitForTimeout(500);
    await tap("#btn-s1"); // Unbridled Wrath
    await page.waitForTimeout(250);
    await tap("#btn-s0");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/04-live-unbridled-wrath${sfx}.png` });
    for (let k = 0; k < 3; k++) { await tap("#btn-s0"); await page.waitForTimeout(500); }
    const buffs = await page.evaluate(() => document.body.innerText);
    await page.waitForTimeout(400);
    C("no page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
    if (ename === "chromium") { const f = readdirSync(vdir).find((x) => x.endsWith(".webm")); if (f) copyFileSync(`${vdir}/${f}`, `${out}/raw-clip.webm`); }
  }
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
