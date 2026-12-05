// v1.45 at 852x393 in Chromium and WebKit: Settings shows the v1.45 note; Earthquake lava rifts, Ground Stomp dirt splash
// (with Pull hint), iron Chain Blades, and the Berserker's streaming fiery mane are the default look.
// usage: node scripts/v145-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5192/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v145";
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
    p.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_stomp: 10, bzk_quake: 10, bzk_chains: 10, bzk_leap: 10 };
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_stomp", "bzk_quake", "bzk_chains"];
    p.mainAtk = "bzk_bash";
    p.resource = 150;
    p.skillPoints = 80;
    g.learnMod("bzk_stomp", "bzk_stomp_pull");
    g.events?.changed?.();
  });
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(400);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.45 and its patch note", /1\.45/.test(body) && /rift/i.test(body) && /splash/i.test(body) && /cleaver/i.test(body) && /mane|hair/i.test(body), (body.match(/[^\n]*1\.45[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-patch-note${sfx}.png` });
  await page.locator(".pclose").click();
  await page.waitForTimeout(200);

  const stage = async () => page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.goTown(true);
    for (const m of g.monsters) { m.x = 2; m.y = 2; m.state = "idle"; }
    p.x = 18; p.y = 18; p.fx = 1; p.fy = 0; p.action = null; p.moveTarget = null;
    g.sorcCd = {}; g.rings = []; g.gfx = []; g.lashes = []; g.bzZones = []; g.zaps = [];
    const ring = (r, n, off) => Array.from({ length: n }, (_, i) => [Math.cos(off + (i / n) * 6.283) * r, Math.sin(off + (i / n) * 6.283) * r]);
    for (const [dx, dy] of [...ring(2.0, 3, 0.5), ...ring(3.0, 4, 1.2)]) {
      const m = g.spawn("zombie", 10, p.x + dx, p.y + dy, 99);
      m.hp = m.maxHp = 1e8; m.defense = 0; m.dmgMin = m.dmgMax = 0; m.state = "idle";
      m.def = { ...m.def, speed: 0 };
    }
    return { x: p.x, y: p.y };
  });
  const snapFx = () => page.evaluate(() => ({
    quake: __ec.game.gfx.filter((f) => f.k === "quake").map((f) => ({ cracks: f.cracks.length, parts: f.parts.length, pulses: f.pulses })),
    stomp: __ec.game.gfx.filter((f) => f.k === "stomp").map((f) => ({ parts: f.parts.length, pull: f.pull })),
    lashes: __ec.game.lashes.length,
    bloodZaps: __ec.game.zaps.filter((z) => z.tint === "blood").length,
  }));

  await stage();
  await page.waitForTimeout(400);
  await page.evaluate(() => { __ec.game.sorcCd = {}; __ec.game.castSkill("bzk_quake", __ec.game.derived()); });
  await page.waitForTimeout(700);
  const q = await snapFx();
  C("Earthquake spawned lava-rift fx", q.quake.length === 1 && q.quake[0].cracks > 2 && q.quake[0].parts > 0, JSON.stringify(q));
  await page.screenshot({ path: `${out}/02-earthquake-rifts${sfx}.png` });

  await stage();
  await page.waitForTimeout(300);
  await page.evaluate(() => { __ec.game.sorcCd = {}; __ec.game.castSkill("bzk_stomp", __ec.game.derived()); });
  await page.waitForTimeout(180);
  const st = await snapFx();
  C("Ground Stomp spawned a dirt splash with Pull hint", st.stomp.length === 1 && st.stomp[0].parts > 0 && st.stomp[0].pull > 0, JSON.stringify(st));
  await page.screenshot({ path: `${out}/03-stomp-splash${sfx}.png` });

  await stage();
  await page.waitForTimeout(300);
  await page.evaluate(() => { __ec.game.sorcCd = {}; __ec.game.castSkill("bzk_chains", __ec.game.derived()); });
  await page.waitForTimeout(350);
  const ch = await snapFx();
  C("Chain Blades spawned iron lashes and no red rays", ch.lashes > 0 && ch.bloodZaps === 0, JSON.stringify(ch));
  await page.screenshot({ path: `${out}/04-chain-blades${sfx}.png` });

  // hair close-up in camp, camera settled
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.goTown(true);
    for (const m of g.monsters) { m.x = 2; m.y = 2; }
    p.x = 18; p.y = 18; p.fx = 1; p.fy = 0; p.action = null; p.moving = false;
  });
  for (let i = 0; i < 90; i++) await page.evaluate(() => __ec.game.update(1 / 30, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] }));
  await page.waitForTimeout(200);
  const pos = await page.evaluate(() => { const r = __ec.renderer, p = __ec.game.player; return { x: r.cx(p.x, p.y), y: r.cy(p.x, p.y) }; });
  await page.screenshot({ path: `${out}/05-hair-mane${sfx}.png` });
  await page.screenshot({ path: `${out}/05b-hair-closeup${sfx}.png`, clip: { x: Math.round(pos.x - 45), y: Math.round(pos.y - 90), width: 90, height: 60 } });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
