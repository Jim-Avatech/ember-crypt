// v1.42 LIVE check (production, real taps): Settings shows v1.42; a Berserker in camp shows a yellow
// Fury bar next to the red life bar; Hammer of the Ancients is an overhead chop (raised, mid-swing,
// impact burst stills + a clip); Ground Stomp Pull is trained and used if we can reach enemies.
// usage: node scripts/v142-live.mjs [liveUrl] [outDir] [localUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v142-live";
const local = process.argv[4] ?? "http://127.0.0.1:5183/ember-crypt/";
mkdirSync(out, { recursive: true });
mkdirSync("/tmp/ecx", { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "berserker"; s.player.name = "Bjorn"; s.player.level = 30;
  s.player.base = { str: 90, dex: 60, vit: 60, ene: 10 };
  s.player.skills = { bzk_bash: 4, bzk_frenzy: 8, bzk_cleave: 2, bzk_hammer: 6, bzk_leap: 6, bzk_war_shout: 4, bzk_stomp: 10, bzk_wrath: 5 };
  s.player.skillMods = { bzk_stomp: "bzk_stomp_pull" };
  s.player.modPts = { bzk_stomp_pull: 3 };
  s.player.skillPoints = 0;
  s.player.slots = ["bzk_frenzy", "bzk_hammer", "bzk_stomp"];
  s.player.mainAtk = "bzk_frenzy";
  s.player.resource = 150;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("great_sword", 20) };
  return JSON.stringify(s);
});
await b0.close();
const marks = {};
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const errs = [];
  {
    const ctx = await br.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.42"); });
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(2000);
    C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
    const nw = page.locator('#heroes [data-hact="new"]');
    if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
    await page.locator('#heroes .hcls[data-cls="berserker"]').click();
    await page.locator("#hero-name").fill("Bjorn");
    await page.locator('#heroes [data-hact="create"]').click();
    await page.waitForTimeout(1800);
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    await page.locator('.mbtn[data-tab="settings"]').click();
    await page.waitForTimeout(400);
    const body = await page.locator("#panel").innerText();
    C("Settings shows v1.42 with the new patch note", /1\.42/.test(body) && /yellow/i.test(body) && /[Pp]ull/.test(body), (body.match(/[^\n]*1\.42[^\n]*/) ?? [""])[0]);
    await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
    await ctx.close();
  }
  {
    const vdir = `/tmp/v142-live-video-${ename}-${Date.now()}`;
    const ctx = await br.newContext({ ...opts, ...(ename === "chromium" ? { recordVideo: { dir: vdir, size: { width: 852, height: 393 } } } : {}) });
    const page = await ctx.newPage();
    const t0 = Date.now();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate((s) => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", s);
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "1.42");
    }, saveJson);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/02-yellow-fury-bar${sfx}.png` });
    const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
    // walk toward the training dummies, then Hammer (burst stills catch raised / mid / impact)
    await page.mouse.move(200, 250); await page.mouse.down(); await page.mouse.move(180, 200, { steps: 3 });
    await page.waitForTimeout(1400);
    await page.mouse.up();
    await page.waitForTimeout(300);
    marks[`${ename}-hammer`] = (Date.now() - t0) / 1000;
    await tap("#btn-s1");
    for (let i = 0; i < 12; i++) await page.screenshot({ path: `/tmp/ecx/v142-live-burst-${ename}-${i}.png` });
    await page.waitForTimeout(900);
    C("no page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
    if (ename === "chromium") { const f = readdirSync(vdir).find((x) => x.endsWith(".webm")); if (f) copyFileSync(`${vdir}/${f}`, `${out}/raw-clip.webm`); }
  }
  await br.close();
}
writeFileSync(`${out}/marks.json`, JSON.stringify(marks, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
