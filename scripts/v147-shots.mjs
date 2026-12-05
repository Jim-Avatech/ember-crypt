// v1.47 at 852x393 in Chromium and WebKit: Settings shows the v1.47 note; Throwing Frenzy throws
// in place at throw range and does not walk in on a target just outside melee reach.
// usage: node scripts/v147-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5193/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v147";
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
    p.level = 40; p.base = { str: 120, dex: 80, vit: 80, ene: 10 };
    p.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_stomp: 10 };
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_frenzy", "bzk_bash", "bzk_stomp"];
    p.mainAtk = "bzk_bash";
    p.resource = 150;
    p.skillPoints = 80;
    g.learnMod("bzk_frenzy", "bzk_frenzy_throw");
    g.events?.changed?.();
  });
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.47 and its patch note", /1\.47/.test(body) && /Throwing Frenzy/i.test(body) && /walk/i.test(body), (body.match(/[^\n]*1\.47[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-patch-note${sfx}.png` });
  await page.locator(".pclose").click();
  await page.waitForTimeout(200);

  const snap = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.goTown(true);
    for (const m of g.monsters) { m.x = 2; m.y = 2; m.state = "idle"; }
    p.x = 18; p.y = 18; p.fx = 1; p.fy = 0; p.action = null; p.resource = 150;
    g.projectiles = [];
    const m = g.spawn("zombie", 10, p.x + 3.1, p.y, 99);
    m.hp = m.maxHp = 1e8; m.defense = 0; m.dmgMin = m.dmgMax = 0; m.state = "idle";
    m.def = { ...m.def, speed: 0 };
    const inMelee = g.inMeleeHit(m);
    const x0 = p.x;
    const started = g.castSkill("bzk_frenzy", g.derived());
    return {
      started, action: p.action?.type ?? null, inMelee, moved: Math.abs(p.x - x0) > 0.01,
      x0, x: p.x, dist: Math.hypot(m.x - p.x, m.y - p.y),
    };
  });
  C("Throwing Frenzy starts a swing in place, not a walk-in, against a just-outside target",
    snap.started && snap.action === "swing" && !snap.inMelee && !snap.moved, JSON.stringify(snap));
  await page.screenshot({ path: `${out}/02-throw-frenzy-inplace${sfx}.png` });
  // wait for the swing's hit frame so the returning weapon is in the air (WebKit can be a beat slower)
  let mid = { action: null, x: 18, projectiles: 0, kinds: [] };
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(80);
    mid = await page.evaluate(() => {
      const g = __ec.game, p = g.player;
      return {
        action: p.action?.type ?? null,
        x: p.x,
        projectiles: (g.projectiles ?? []).length,
        kinds: (g.projectiles ?? []).map((q) => q.kind ?? q.skill),
      };
    });
    if (mid.projectiles > 0) break;
  }
  C("a thrown weapon is in the air and the hero has not walked in", mid.projectiles > 0 && mid.action !== "approach", JSON.stringify(mid));
  await page.screenshot({ path: `${out}/03-throw-frenzy-flight${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
