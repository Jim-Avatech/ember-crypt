// v1.36: Frost Orb visuals at 852x393 in Chromium and WebKit: mid-flight on a dark dungeon floor, in town, with Storm zaps.
// usage: node scripts/v1-36-shots.mjs [baseUrl] [outDir] [prefix]   (prefix "before" / "after")
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v136";
const prefix = process.argv[4] ?? "after";
mkdirSync(out, { recursive: true });
let fails = 0;
const check = (n, ok, i = "") => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
const IDLE = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${base}?debug&select`);
  await page.waitForTimeout(900);
  await page.locator('.hcls[data-cls="wizard"]').click();
  await page.waitForTimeout(200);
  await page.fill("#hero-name", "Wynn");
  await page.locator("[data-hact=create]").click();
  await page.waitForTimeout(800);
  const cast = (where, storm) => page.evaluate(({ where, storm }) => {
    const g = __ec.game, p = g.player;
    __ec.ui.showTutorial(false);
    p.level = 30; p.skillPoints = 40;
    p.skills = { wiz_frost_orb: 10 };
    p.slots = ["wiz_frost_orb", null, null];
    p.skillMods = storm ? { wiz_frost_orb: "wiz_orb_storm" } : {};
    p.modPts = storm ? { wiz_orb_storm: 5 } : {};
    p.hp = 99999; p.resource = 100;
    if (where === "town") g.goTown(true); else g.goDungeon(1);
    // a free run of floor in front of her; keep monsters out of the way except two targets for zaps
    let best = null;
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      let n = 0; while (n < 7 && !g.blocked(p.x + dx * (n + 1), p.y + dy * (n + 1), 0.3)) n++;
      if (!best || n > best.n) best = { dx, dy, n };
    }
    if (where === "dungeon") g.monsters = g.monsters.filter((m) => Math.hypot(m.x - p.x, m.y - p.y) > 25);
    p.fx = best.dx; p.fy = best.dy; p.action = null;
    if (storm && where === "dungeon") {
      const proto = g.monsters[0];
      if (proto) for (let i = 0; i < 2; i++) { const m = { ...proto, id: 9000 + i, x: p.x + best.dx * 3 + best.dy * (i ? 1.4 : -1.4), y: p.y + best.dy * 3 + best.dx * (i ? 1.4 : -1.4), state: "chase", hp: 1e7, maxHp: 1e7, kx: 0, ky: 0, elite: 0 }; m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0, rank: "normal" }; g.monsters.push(m); }
    }
    g.castSkill("wiz_frost_orb", g.derived());
    for (let k = 0; k < 75; k++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    window.__ecShot = true;
    return { orbs: g.spells.filter((s) => s.k === "wizorb").length, where };
  }, { where, storm });
  const shot = async (name) => { await page.evaluate(() => { const t = document.querySelector("#toast"); if (t) { t.style.display = "none"; } __ec.ui.showTutorial(false); }); await page.waitForTimeout(40); await page.screenshot({ path: `${out}/${name}${sfx}.png` }); };
  let r = await cast("dungeon", false);
  check(`[${ename}] orb in flight (dungeon)`, r.orbs === 1, JSON.stringify(r));
  await shot(`frost-orb-${prefix}`);
  r = await cast("dungeon", true);
  check(`[${ename}] orb with Storm in flight`, r.orbs === 1, JSON.stringify(r));
  await page.evaluate(() => { for (let k = 0; k < 12; k++) __ec.game.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] }); });
  await shot(`frost-orb-storm-${prefix}`);
  r = await cast("town", false);
  check(`[${ename}] orb in flight (town)`, r.orbs === 1, JSON.stringify(r));
  await shot(`frost-orb-town${prefix === "after" ? "" : "-before"}`);
  check(`[${ename}] no page errors`, errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(fails ? `${fails} FAILED` : "all checks passed");
process.exit(fails ? 1 : 0);
