// v1.42 at 852x393 in Chromium and WebKit: yellow Fury bar, Stomp Pull, overhead-chop spirit hammer.
// usage: node scripts/v142-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5183/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v142";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${base}?debug`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&select`);
  await page.waitForTimeout(1200);
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
  await page.locator('#heroes .hcls[data-cls="berserker"]').click();
  await page.locator("#hero-name").fill("Bjorn");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1500);
  try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}
  const colour = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 30; p.base = { str: 90, dex: 60, vit: 60, ene: 10 };
    p.skills = { bzk_frenzy: 6, bzk_hammer: 6, bzk_stomp: 10 };
    p.skillPoints = 20;
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_frenzy", "bzk_hammer", "bzk_stomp"];
    p.resource = 150; g.events?.changed?.();
    return { fury: g.resourceColor(), name: g.resourceName() };
  });
  C("Fury resource color is yellow", /^#ff[e-f][0-9a-f][0-4][0-9a-f]$/i.test(colour.fury) && colour.name === "Fury", JSON.stringify(colour));
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.x = d.x - 1.6; p.y = d.y; p.fx = 1; p.fy = 0; p.action = null;
    const u = g.update.bind(g); window.__slow = 1;
    g.update = (dt, i) => { p.fx = 1; p.fy = 0; return u(dt * window.__slow, i); };
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/00-yellow-fury-bar${sfx}.png` });
  const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
  await page.evaluate(() => { window.__slow = 0.035; });
  await tap("#btn-s1");
  await page.waitForFunction(() => { const h = __ec.game.hammers[0]; return h && h.hitT < 0 && h.t >= h.fall * 0.08; }, null, { timeout: 15000 });
  await page.screenshot({ path: `${out}/01-hammer-raised${sfx}.png` });
  await page.waitForFunction(() => { const h = __ec.game.hammers[0]; return h && h.hitT < 0 && h.t >= h.fall * 0.8; }, null, { timeout: 15000 });
  await page.screenshot({ path: `${out}/02-hammer-mid-swing${sfx}.png` });
  const mid = await page.evaluate(() => { const h = __ec.game.hammers[0]; return { n: __ec.game.hammers.length, hitT: h.hitT, frac: h.t / h.fall }; });
  C("spirit hammer is mid-chop (not yet landed)", mid.n === 1 && mid.hitT < 0 && mid.frac >= 0.75, JSON.stringify(mid));
  await page.waitForFunction(() => { const h = __ec.game.hammers[0]; return h && h.hitT >= 0 && h.t - h.hitT >= 0.1; }, null, { timeout: 15000 });
  await page.screenshot({ path: `${out}/03-hammer-impact${sfx}.png` });
  const hit = await page.evaluate(() => { const h = __ec.game.hammers[0]; return { fall: h.fall, hitT: h.hitT, ahead: h.x - h.px, ay: h.y - h.py }; });
  C("spirit hammer lands on the swing's hit, just in front", Math.abs(hit.hitT - hit.fall) < 0.05 && hit.ahead > 1, JSON.stringify(hit));
  await page.evaluate(() => (window.__slow = 1));

  // Ground Stomp Pull: spawn a few zombies in the open and drag them in
  const pull = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.learnMod("bzk_stomp", "bzk_stomp_pull");
    p.action = null; g.hammers = [];
    // stand in a clear patch of camp, away from the dummy pack
    p.x = 18; p.y = 18; p.fx = 1; p.fy = 0;
    const spawn = (x, y) => {
      const m = g.spawn("zombie", 8, x, y, 99);
      m.hp = m.maxHp = 1e6; m.defense = 0; m.dmgMin = m.dmgMax = 0; m.state = "idle";
      m.def = { ...m.def, speed: 0 };
      return { i: g.monsters.indexOf(m), x: m.x, y: m.y };
    };
    const spots = [spawn(p.x + 2.4, p.y), spawn(p.x - 2.4, p.y), spawn(p.x, p.y + 2.4)];
    return { ok: g.modOn("bzk_stomp", "bzk_stomp_pull"), spots };
  });
  C("Stomp Pull modifier is trained", pull.ok, JSON.stringify(pull));
  await page.waitForTimeout(200);
  await page.evaluate(() => (window.__slow = 0.08));
  await tap("#btn-s2");
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/04-stomp-pull${sfx}.png` });
  const after = await page.evaluate((spots) => {
    const g = __ec.game, p = g.player;
    return spots.map((s) => {
      const m = g.monsters[s.i];
      const before = Math.hypot(s.x - p.x, s.y - p.y);
      const now = Math.hypot(m.x - p.x, m.y - p.y);
      return { before, now, closer: now < before - 0.4 };
    });
  }, pull.spots);
  C("Stomp Pull dragged the nearby zombies inward", after.every((r) => r.closer), JSON.stringify(after));
  await page.evaluate(() => (window.__slow = 1));
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
