// v1.15 at 852x393 in Chromium and WebKit: an Amazon throws Poison Javelin and Plague Javelin at a monster in the real page;
// the monster is poisoned (a damage over time that follows it), takes poison damage after the javelin has landed, and the
// poison wears off; no page errors. usage: node scripts/v115-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v115";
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
    s.player.skills = { poison_javelin: 12, plague_javelin: 12, lightning_bolt: 12 };
    s.player.slots = ["poison_javelin", "plague_javelin", "lightning_bolt"];
    s.player.equip = { main: mk("javelin", 40) };
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1400);
  const setup = () => page.evaluate(() => {
    const g = __ec.game;
    g.goDungeon(1);
    const R = [...g.level.rooms].sort((a, b) => b.w * b.h - a.w * a.h)[0];
    const proto = g.monsters.find((m) => m.def.rank === "normal" && !m.elite);
    const ms = [0, 1, 2].map((i) => { const m = { ...proto, id: 9e6 + i, x: R.cx + 0.5 + i * 0.7, y: R.cy + 0.5 + (i % 2) * 0.6, state: "chase", hp: 1e9, maxHp: 1e9, kx: 0, ky: 0, poisons: undefined }; m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0 }; return m; });
    g.monsters = ms; g.allies = []; g.projectiles = []; g.patches = [];
    g.player.x = R.cx + 0.5 - 5; g.player.y = R.cy + 0.5; g.player.hp = 1e6; g.player.mana = 999;
  });
  const cast = (slot, frames) => page.evaluate(([slot, frames]) => {
    const g = __ec.game; const m0 = g.monsters[0];
    for (let i = 0; i < frames; i++) { g.player.mana = 999; g.player.hp = 1e6; g.player.x = m0.x - 5; g.player.y = m0.y; g.player.equip.main.qty = 1e6; g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [slot === 0, slot === 1, slot === 2] }); }
    return g.monsters.map((m) => ({ hp: 1e9 - m.hp, n: m.poisons?.length ?? 0 }));
  }, [slot, frames]);
  await setup();
  let r = await cast(0, 70);
  r = await cast(3, 10);
  C("Poison Javelin: the monster is poisoned", r[0].n > 0, JSON.stringify(r));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/01-poison-javelin${sfx}.png` });
  const hp0 = r[0].hp;
  r = await cast(3, 60);
  C("it keeps taking poison damage after the javelin landed", r[0].hp > hp0, JSON.stringify([hp0, r]));
  await cast(3, 60 * 6);
  r = await cast(3, 5);
  C("the poison wears off", r.every((m) => m.n === 0), JSON.stringify(r));
  await setup();
  r = await cast(1, 70);
  r = await cast(3, 20);
  C("Plague Javelin: the cloud poisons the pack", r.filter((m) => m.n > 0).length >= 2, JSON.stringify(r));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/02-plague-javelin${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
