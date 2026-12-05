// v1.44 LIVE check (production build, no ?debug hooks, real taps): Settings shows the v1.44 note; a Wizard in camp casts Familiar
// (small, at the shoulder), walks to Hilde and opens the shop (total gold, carried + stash), then casts one Ultimate and all three
// Ultimate buttons count down the same shared cooldown. Saves are made by the local debug build.
// usage: node scripts/v144-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v144-live";
const local = process.argv[4] ?? "http://127.0.0.1:5191/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const mk = (slots) => p0.evaluate((slots) => {
  const s = __ec.game.toSave();
  s.player.cls = "wizard"; s.player.name = "Wynn"; s.player.level = 30;
  s.player.base = { str: 10, dex: 25, vit: 40, ene: 200 };
  s.player.skills = { wiz_ember_bolt: 8, wiz_familiar: 6, wiz_ward: 6, wiz_rain: 6, wiz_storm: 6, wiz_hail: 6 };
  s.player.skillMods = {}; s.player.modPts = {};
  s.player.skillPoints = 0;
  s.player.slots = slots;
  s.player.mainAtk = "wiz_ember_bolt";
  s.player.resource = 100;
  s.player.gold = 120; s.player.stashGold = 5000;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("battle_staff", 24) };
  return JSON.stringify(s);
}, slots);
const saveUtil = await mk(["wiz_familiar", "wiz_ward", "wiz_ember_bolt"]);
const saveUlt = await mk(["wiz_rain", "wiz_storm", "wiz_hail"]);
await b0.close();
const note = {};
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const errs = [];
  const boot = async (save) => {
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
      localStorage.setItem("ember-crypt-last-seen-ver", "1.44");
    }, save);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    return { ctx, page };
  };
  const centre = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  // A) patch note, Familiar, shop
  {
    const { ctx, page } = await boot(saveUtil);
    C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
    await page.locator('.mbtn[data-tab="settings"]').click();
    await page.waitForTimeout(500);
    const body = await page.locator("#panel").innerText();
    C("Settings shows v1.44 with the new patch note", /1\.44/.test(body) && /6\.5 s/.test(body) && /Familiar/.test(body) && /\+skill/.test(body), (body.match(/[^\n]*1\.44[^\n]*/) ?? [""])[0]);
    await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
    await page.locator("#panel-close, .pclose, [data-act='close']").first().click({ timeout: 3000 }).catch(() => page.keyboard.press("Escape"));
    await page.waitForTimeout(400);
    // Familiar: cast in camp
    const c0 = await centre(page, "#btn-s0");
    await page.touchscreen.tap(c0.x, c0.y);
    await page.waitForTimeout(1000);
    const buff = await page.evaluate(() => document.querySelector("#buffs")?.innerText ?? "");
    C("Familiar buff shows a 30s+ timer", /(3\d|4\d)s/.test(buff), JSON.stringify(buff));
    await page.screenshot({ path: `${out}/02-live-familiar-shoulder${sfx}.png` });
    await page.screenshot({ path: `${out}/02b-live-familiar-closeup${sfx}.png`, clip: { x: 340, y: 130, width: 180, height: 130 } });
    // walk to Hilde with the invisible stick (right, slightly up), checking for the trade button
    let trade = false;
    await page.mouse.move(150, 300); await page.mouse.down();
    for (let i = 0; i < 40 && !trade; i++) {
      await page.mouse.move(250, 292, { steps: 2 });
      await page.waitForTimeout(250);
      trade = await page.locator("#btn-ctx").isVisible().catch(() => false) && /Hilde/.test(await page.locator("#btn-ctx").innerText());
    }
    await page.mouse.up();
    if (!trade) { // try a second leg: up, then right
      await page.mouse.move(150, 300); await page.mouse.down();
      for (let i = 0; i < 30 && !trade; i++) {
        await page.mouse.move(185, 250, { steps: 2 });
        await page.waitForTimeout(250);
        trade = await page.locator("#btn-ctx").isVisible().catch(() => false) && /Hilde/.test(await page.locator("#btn-ctx").innerText());
      }
      await page.mouse.up();
    }
    C("walked up to Hilde: the Trade button shows", trade);
    if (trade) {
      const t = await centre(page, "#btn-ctx");
      await page.touchscreen.tap(t.x, t.y);
      await page.waitForTimeout(700);
      const gold = await page.locator("#panel .shopgold").innerText().catch(() => "");
      C("Hilde's shop shows total gold, carried + stash", /5,120 gold/.test(gold) && /120 carried \+ 5,000 stash/.test(gold), gold);
      await page.screenshot({ path: `${out}/03-live-shop-total-gold${sfx}.png` });
    }
    await ctx.close();
  }
  // B) shared Ultimate cooldown
  {
    const { ctx, page } = await boot(saveUlt);
    const c0 = await centre(page, "#btn-s0");
    await page.touchscreen.tap(c0.x, c0.y);
    await page.waitForTimeout(1600);
    const cds = await page.evaluate(() => [0, 1, 2].map((i) => document.querySelector(`#btn-s${i} .cdnum`)?.textContent ?? null));
    C("all three Ultimate buttons count down the same shared cooldown", cds.every((x) => x && Math.abs(parseFloat(x) - parseFloat(cds[0])) < 0.3 && parseFloat(x) > 3.5 && parseFloat(x) <= 6.5), JSON.stringify(cds));
    await page.screenshot({ path: `${out}/04-live-shared-ultimate-cooldown${sfx}.png` });
    await page.screenshot({ path: `${out}/04b-live-ultimate-buttons-closeup${sfx}.png`, clip: { x: 560, y: 190, width: 292, height: 200 } });
    note[`${ename}-cds`] = cds;
    await page.waitForTimeout(5500);
    const after = await page.evaluate(() => [0, 1, 2].map((i) => !!document.querySelector(`#btn-s${i} .cdnum`)));
    C("the countdown clears on all three when it ends", after.every((x) => !x), JSON.stringify(after));
    C("no page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
  }
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify(note, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
