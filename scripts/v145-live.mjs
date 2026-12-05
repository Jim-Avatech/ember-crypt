// v1.45 LIVE check (production build, no ?debug hooks, real taps): Settings and What's new show v1.45; a Berserker in camp
// shows the fiery mane, then Earthquake lava rifts, Ground Stomp dirt splash and iron Chain Blades on the dummy pack.
// A local debug build makes the save. Saves do not store position — walk with the stick.
// usage: node scripts/v145-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v145-live";
const local = process.argv[4] ?? "http://127.0.0.1:5192/ember-crypt/";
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
  s.player.skills = { bzk_bash: 10, bzk_stomp: 10, bzk_quake: 10, bzk_chains: 10, bzk_leap: 10 };
  s.player.skillMods = { bzk_stomp: "bzk_stomp_pull" };
  s.player.modPts = { bzk_stomp_pull: 1 };
  s.player.slots = ["bzk_stomp", "bzk_quake", "bzk_chains"];
  s.player.mainAtk = "bzk_bash";
  s.player.resource = 150;
  s.player.skillPoints = 0;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("great_sword", 20) };
  s.town = true;
  return JSON.stringify(s);
});
await b0.close();

const centre = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const walk = async (page, mx, my, ms) => {
  // invisible joystick: hold left-stick origin and drag toward (mx,my) screen delta
  await page.mouse.move(150, 300);
  await page.mouse.down();
  await page.mouse.move(150 + mx, 300 + my, { steps: 4 });
  await page.waitForTimeout(ms);
  await page.mouse.up();
};

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const errs = [];
  const boot = async (shotAnn = false) => {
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
    }, saveJson);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    const ann = page.locator(".announce");
    let annText = null;
    if (await ann.count()) {
      annText = await ann.innerText();
      if (shotAnn) await page.screenshot({ path: `${out}/01-whats-new${sfx}.png` });
      await page.locator("#ann-play").click();
      await page.waitForTimeout(500);
    }
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    return { ctx, page, annText };
  };

  {
    const { ctx, page, annText } = await boot(true);
    C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
    C("What's new card shows v1.45", !!(annText && /1\.45/.test(annText) && /rift|splash|cleaver|mane|hair/i.test(annText)), annText ? ((annText.match(/[^\n]*1\.45[^\n]*/) ?? [annText.slice(0, 180)])[0]) : "card missing");
    await page.locator('.mbtn[data-tab="settings"]').click();
    await page.waitForTimeout(500);
    const body = await page.locator("#panel").innerText();
    C("Settings shows v1.45 with the new patch note", /1\.45/.test(body) && /rift/i.test(body) && /splash/i.test(body) && /cleaver/i.test(body), (body.match(/[^\n]*1\.45[^\n]*/) ?? [""])[0]);
    await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
    await page.locator("#panel-close, .pclose, [data-act='close']").first().click({ timeout: 3000 }).catch(() => page.keyboard.press("Escape"));
    await page.waitForTimeout(400);
    // hair still at spawn before we walk off
    await page.screenshot({ path: `${out}/02-live-hair-mane${sfx}.png` });
    await page.screenshot({ path: `${out}/02b-live-hair-closeup${sfx}.png`, clip: { x: 330, y: 110, width: 200, height: 160 } });
    await ctx.close();
  }

  {
    const { ctx, page } = await boot();
    const ann = page.locator("#ann-play");
    if (await ann.count()) { await ann.click(); await page.waitForTimeout(400); }
    // spawn (19.5, 17.5); dummy pack is south-west around (9.5, 22.5). Walk around the palisade on the east (right/down), then left to the pack.
    // iso: world +x is down-right, +y is down-left. Stick right = +x, stick down = +x+y roughly.
    await walk(page, 80, 70, 1800); // south-east around the wall
    await walk(page, -90, 50, 2200); // west/south toward the pack
    await walk(page, -40, 30, 800);
    await page.screenshot({ path: `${out}/03-at-dummy-pack${sfx}.png` });
    // skill buttons: s0 stomp, s1 quake, s2 chains
    const tapSkill = async (sel, wait) => {
      const c = await centre(page, sel);
      await page.touchscreen.tap(c.x, c.y);
      await page.waitForTimeout(wait);
    };
    await tapSkill("#btn-s1", 700);
    await page.screenshot({ path: `${out}/04-live-earthquake${sfx}.png` });
    await page.waitForTimeout(3500); // let rifts cool a bit and quake cooldown isn't needed (5s, we wait)
    await tapSkill("#btn-s0", 180);
    await page.screenshot({ path: `${out}/05-live-stomp${sfx}.png` });
    await page.waitForTimeout(800);
    await tapSkill("#btn-s2", 350);
    await page.screenshot({ path: `${out}/06-live-chains${sfx}.png` });
    C("no page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
  }
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString() }, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
