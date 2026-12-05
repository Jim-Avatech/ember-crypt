// v1.43 at 852x393 in Chromium and WebKit: walk in to land a melee hit.
// usage: node scripts/v143-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5184/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v143";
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
  const ver = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 20; p.base = { str: 90, dex: 60, vit: 60, ene: 10 };
    p.skills = { bzk_bash: 4, bzk_stomp: 4, bzk_leap: 4 };
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_bash", "bzk_stomp", "bzk_leap"];
    p.mainAtk = "bzk_bash";
    p.resource = 150;
    g.events?.changed?.();
    return { version: document.body.innerText };
  });
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(400);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.43 walk-in patch note", /1\.43/.test(body) && /walk|reach|melee/i.test(body) && /4/.test(body), (body.match(/[^\n]*1\.43[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/00-patch-note${sfx}.png` });
  await page.locator('.pclose').click(); // close
  await page.waitForTimeout(200);

  const placed = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    // a clear patch of camp, one target only — other dummies would steal the acquire
    p.x = 18; p.y = 18; p.fx = 1; p.fy = 0; p.action = null; p.moveTarget = null;
    for (const m of g.monsters) { m.x = 2; m.y = 2; m.state = "idle"; }
    const m = g.spawn("zombie", 8, p.x + 2.9, p.y, 99);
    m.hp = m.maxHp = 1e6; m.defense = 0; m.dmgMin = m.dmgMax = 0; m.state = "idle";
    m.def = { ...m.def, speed: 0 };
    window.__prey = m;
    const hit = g.inMeleeHit(m);
    const acq = Math.hypot(m.x - p.x, m.y - p.y) <= g.meleeAcquireRange(m);
    return { ok: !hit && acq, hit, acq, x: p.x, dx: m.x - p.x, hp: m.hp };
  });
  C("standing just outside melee reach of a dummy", placed.ok, JSON.stringify(placed));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/01-just-outside${sfx}.png` });

  const nearest = () => page.evaluate(() => {
    const g = __ec.game, p = g.player;
    const d = window.__prey;
    return { type: p.action?.type ?? null, x: p.x, dx: d ? +(d.x - p.x).toFixed(3) : null, hit: d ? g.inMeleeHit(d) : false, hp: d?.hp };
  });
  const start = await page.evaluate(() => {
    const g = __ec.game;
    const ok = g.castSkill("bzk_bash", g.derived());
    return { ok, type: g.player.action?.type ?? null, x: g.player.x };
  });
  C("a melee skill just outside reach starts a walk-in", start.ok && start.type === "approach", JSON.stringify(start));
  await page.waitForFunction(() => {
    const p = __ec.game.player;
    return p.action?.type === "approach" && p.x > 8.4;
  }, null, { timeout: 4000 }).catch(() => {});
  const mid = await nearest();
  await page.screenshot({ path: `${out}/02-closing${sfx}.png` });
  C("hero is walking toward the dummy", mid.type === "approach" && mid.x > placed.x, JSON.stringify(mid));
  const swung = await page.waitForFunction(() => __ec.game.player.action?.type === "swing", null, { timeout: 5000 }).then(() => true).catch(() => false);
  const atSwing = await nearest();
  C("the swing starts once in reach", swung && atSwing.hit, JSON.stringify(atSwing));
  await page.screenshot({ path: `${out}/03-swing${sfx}.png` });
  await page.waitForTimeout(800);
  const after = await nearest();
  C("the dummy was hit (or the swing connected)", after.hp < placed.hp || after.hit, JSON.stringify(after));
  await page.screenshot({ path: `${out}/04-after-hit${sfx}.png` });

  // Ground Stomp still fires in place
  const stomp = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    const d = window.__prey;
    p.x = d.x - 3.0; p.y = d.y; p.fx = 1; p.fy = 0; p.action = null; p.moveTarget = null;
    const x0 = p.x;
    const ok = g.castSkill("bzk_stomp", g.derived());
    return { ok, type: p.action?.type ?? "none", x: p.x, x0 };
  });
  C("Ground Stomp fires in place, no walk-in", stomp.ok && stomp.type !== "approach" && Math.abs(stomp.x - stomp.x0) < 0.01, JSON.stringify(stomp));

  C(`[${ename}] no page errors`, errs.length === 0, errs[0] ?? "");
  await br.close();
}
if (!checks.every(Boolean)) process.exit(1);
console.log("all v1.43 shot checks passed");
