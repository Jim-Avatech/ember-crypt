// v1.41 at 852x393 in Chromium and WebKit: the spirit hammer is smaller and swings in an arc (handle pivot, head strikes face-down).
// usage: node scripts/v141-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5182/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v141";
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
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 24; p.base = { str: 90, dex: 60, vit: 60, ene: 10 };
    p.skills = { bzk_frenzy: 6, bzk_hammer: 6 };
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_frenzy", "bzk_hammer", null]; p.resource = 150; g.events?.changed?.();
    const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.x = d.x - 1.6; p.y = d.y + 0.3; p.fx = 1; p.fy = 0; p.action = null;
    const u = g.update.bind(g); window.__slow = 1; g.update = (dt, i) => u(dt * window.__slow, i);
  });
  const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
  await page.waitForTimeout(300);
  await page.evaluate(() => { __ec.game.player.frenzy.stacks = 0; window.__slow = 0.06; });
  await tap("#btn-s1");
  await page.waitForFunction(() => { const h = __ec.game.hammers[0]; return h && h.t >= h.fall * 0.6; }, null, { timeout: 15000 });
  await page.screenshot({ path: `${out}/01-spirit-hammer-swinging${sfx}.png` });
  const mid = await page.evaluate(() => {
    const h = __ec.game.hammers[0];
    return { n: __ec.game.hammers.length, hitT: h.hitT, t: h.t, fall: h.fall, px: h.px, py: h.py };
  });
  C("a spirit hammer is in mid-swing (not yet landed)", mid.n === 1 && mid.hitT < 0 && mid.t < mid.fall, JSON.stringify(mid));
  await page.waitForFunction(() => { const h = __ec.game.hammers[0]; return h && h.hitT >= 0 && h.t - h.hitT >= 0.1; }, null, { timeout: 15000 });
  await page.screenshot({ path: `${out}/02-spirit-hammer-impact${sfx}.png` });
  const hit = await page.evaluate(() => { const h = __ec.game.hammers[0]; return { fall: h.fall, hitT: h.hitT }; });
  C("the spirit hammer lands on the swing's hit", Math.abs(hit.hitT - hit.fall) < 0.05, JSON.stringify(hit));
  await page.evaluate(() => (window.__slow = 1));
  // Frenzy, then Hammer is still faster
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.action = null; p.resource = 150; p.frenzy.stacks = 0; p.frenzy.t = 0; g.hammers = [];
    const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.x = d.x - 1.0; p.y = d.y; p.fx = 1; p.fy = 0;
  });
  await tap("#btn-s1");
  await page.waitForTimeout(80);
  const slow = await page.evaluate(() => __ec.game.player.action?.dur ?? 0);
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const g = __ec.game, p = g.player; p.action = null; p.resource = 150; g.hammers = []; });
  for (let i = 0; i < 3; i++) { await tap("#btn-s0"); await page.waitForTimeout(700); }
  await page.evaluate(() => { __ec.game.player.resource = 150; __ec.game.player.action = null; });
  await tap("#btn-s1");
  await page.waitForTimeout(80);
  const fast = await page.evaluate(() => ({ dur: __ec.game.player.action?.dur ?? 0, stacks: __ec.game.player.frenzy.stacks }));
  C("Frenzy, then Hammer is still faster", fast.stacks >= 2 && fast.dur > 0 && fast.dur < slow * 0.85, JSON.stringify({ slow, fast }));
  console.log(`[${ename}] errors:`, errs.length);
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
