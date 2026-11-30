// v1.16 at 852x393 in Chromium and WebKit: an Amazon throws Plague Javelin at a line of monsters. With Pierce it passes
// through and leaves a poison cloud at EVERY monster it hits; the clouds of one throw share an id, each monster holds one
// poison entry from that throw; without Pierce it still stops at the first. usage: node scripts/v116-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v116";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${base}?debug&new&seed=21`);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = __ec.game.toSave();
    const mk = __ec.items.makeItem;
    s.player.cls = "amazon"; s.player.name = "Vala"; s.player.level = 40; s.player.base.dex = 140; s.player.base.str = 80;
    s.player.skills = { plague_javelin: 12, pierce: 12 };
    s.player.slots = ["plague_javelin", "", ""];
    s.player.equip = { main: mk("javelin", 40) };
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1400);
  // a line of 4 monsters 2.4 tiles apart; one throw (Math.random pinned so the Pierce chance procs, or never procs)
  const run = (mode) => page.evaluate((mode) => {
    const g = __ec.game;
    g.goDungeon(1);
    g.player.skills = { plague_javelin: 12, ...(mode === "none" ? {} : { pierce: 12 }) };
    const R = [...g.level.rooms].sort((a, b) => b.w * b.h - a.w * a.h)[0];
    const proto = g.monsters.find((m) => m.def.rank === "normal" && !m.elite);
    const ms = [0, 1, 2, 3].map((i) => { const m = { ...proto, id: 9e6 + i, x: R.cx + 0.5 + i * 2.4, y: R.cy + 0.5, state: "chase", hp: 1e9, maxHp: 1e9, kx: 0, ky: 0, poisons: undefined }; m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0 }; return m; });
    g.monsters = ms; g.allies = []; g.projectiles = []; g.patches = [];
    const px = ms[0].x - 5;
    const real = Math.random;
    Math.random = () => (mode === "none" ? 0.999 : 0);
    const step = (on) => { g.player.mana = 999; g.player.hp = 1e6; g.player.x = px; g.player.y = ms[0].y; g.player.equip.main.qty = 1e6; g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [on, false, false] }); ms.forEach((m) => { if (m.hp < 5e8) m.hp = 1e9; }); };
    for (let i = 0; i < 300 && !g.projectiles.length; i++) step(true);
    // fly until the javelin is gone, cast released
    for (let i = 0; i < 200 && g.projectiles.length; i++) step(false);
    Math.random = real;
    const clouds = g.patches.filter((p) => p.elem === "poison");
    return { clouds: clouds.length, ids: new Set(clouds.map((c) => c.id)).size, poisoned: ms.map((m) => m.poisons?.length ?? 0), inAir: g.projectiles.length };
  }, mode);
  await run("pierce"); // warm
  let r = await run("pierce");
  C("with Pierce: a cloud at every monster it hit (3+ of 4)", r.clouds >= 3, JSON.stringify(r));
  C("the clouds of one throw share one id", r.ids === 1, JSON.stringify(r));
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/01-plague-pierce${sfx}.png` });
  // let the clouds sit: every monster holds ONE entry from the throw
  await page.evaluate(() => { for (let i = 0; i < 40; i++) __ec.game.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] }); });
  r = await page.evaluate(() => __ec.game.monsters.map((m) => m.poisons?.length ?? 0));
  C("each monster holds one poison entry from the throw (no multiplying)", r.every((n) => n <= 1) && r.filter((n) => n === 1).length >= 3, JSON.stringify(r));
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/02-plague-pierce-poisoned${sfx}.png` });
  r = await run("none");
  C("without Pierce it still stops at the first monster (one cloud)", r.clouds === 1, JSON.stringify(r));
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
