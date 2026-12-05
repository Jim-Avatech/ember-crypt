// v1.46 at 852x393 in Chromium and WebKit: Settings shows the v1.46 note; Chain Blades spin out and sweep a set orbit
// (no homing lashes) and hit a pack they pass through.
// usage: node scripts/v146-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5193/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v146";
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
    p.skills = { bzk_bash: 10, bzk_chains: 10, bzk_stomp: 10, bzk_quake: 10 };
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_chains", "bzk_stomp", "bzk_quake"];
    p.mainAtk = "bzk_bash";
    p.resource = 150;
    p.skillPoints = 80;
    g.events?.changed?.();
  });
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(400);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.46 and its patch note", /1\.46/.test(body) && /spin/i.test(body) && /home/i.test(body), (body.match(/[^\n]*1\.46[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-patch-note${sfx}.png` });
  await page.locator(".pclose").click();
  await page.waitForTimeout(200);

  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.goTown(true);
    for (const m of g.monsters) { m.x = 2; m.y = 2; m.state = "idle"; }
    p.x = 18; p.y = 18; p.fx = 1; p.fy = 0; p.action = null;
    g.sorcCd = {}; g.zaps = []; g.lashes = []; g.bzZones = [];
    const ring = (r, n, off) => Array.from({ length: n }, (_, i) => [Math.cos(off + (i / n) * 6.283) * r, Math.sin(off + (i / n) * 6.283) * r]);
    for (const [dx, dy] of ring(2.4, 6, 0.2)) {
      const m = g.spawn("zombie", 10, p.x + dx, p.y + dy, 99);
      m.hp = m.maxHp = 1e8; m.defense = 0; m.dmgMin = m.dmgMax = 0; m.state = "idle";
      m.def = { ...m.def, speed: 0 };
    }
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => { __ec.game.sorcCd = {}; __ec.game.castSkill("bzk_chains", __ec.game.derived()); });
  await page.waitForTimeout(350);
  const snap = await page.evaluate(() => {
    const z = __ec.game.bzZones.find((q) => q.k === "chains");
    return {
      blades: z?.blades?.length ?? 0,
      radii: (z?.blades ?? []).map((b) => +b.r.toFixed(2)),
      bloodZaps: __ec.game.zaps.filter((q) => q.tint === "blood").length,
      lashesToTargets: (__ec.game.lashes ?? []).filter((l) => l.tx != null).length,
    };
  });
  C("three blades spun out on a set orbit, no red rays or homing lashes", snap.blades === 3 && snap.radii.every((r) => r > 1) && snap.bloodZaps === 0 && snap.lashesToTargets === 0, JSON.stringify(snap));
  await page.screenshot({ path: `${out}/02-chains-spin${sfx}.png` });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/03-chains-mid${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
