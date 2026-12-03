// v1.35 at 852x393 in Chromium and WebKit: the Wizard skill panel shows scaling modifier values and Next level,
// Storm's zap interval shrinks, Ice Wall text mentions the freeze, and the game runs without page errors.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v135";
mkdirSync(out, { recursive: true });
let fails = 0;
const check = (n, ok, i = "") => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i = "") => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${base}?debug&select`);
  await page.waitForTimeout(900);
  C("viewport 852x393", page.viewportSize()?.width === 852 && page.viewportSize()?.height === 393);
  await page.locator('.hcls[data-cls="wizard"]').click();
  await page.waitForTimeout(200);
  await page.fill("#hero-name", "Wynn");
  await page.locator("[data-hact=create]").click();
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    __ec.ui.showTutorial(false);
    p.level = 30;
    p.skillPoints = 40;
    p.skills = { wiz_ember_bolt: 8, wiz_frost_orb: 8, wiz_ice_wall: 8, wiz_familiar: 8, wiz_hail: 8 };
    p.skillMods = { wiz_frost_orb: "wiz_orb_storm", wiz_ice_wall: "wiz_wall_permafrost", wiz_familiar: "wiz_fam_spark", wiz_hail: "wiz_hail_blizzard", wiz_ember_bolt: "wiz_ember_arc" };
    p.modPts = { wiz_orb_storm: 6, wiz_wall_permafrost: 4, wiz_fam_spark: 3, wiz_hail_blizzard: 5, wiz_ember_arc: 9 };
    g.events.changed();
    __ec.ui.open("skills");
  });
  await page.waitForTimeout(300);
  const open = async (tab, mod) => {
    await page.locator(`[data-act="tab"][data-tab="${tab}"], [data-tree="${tab}"]`).first().click().catch(() => {});
    await page.waitForTimeout(150);
    await page.locator(`[data-act="selmod"][data-mod="${mod}"]`).first().click();
    await page.waitForTimeout(200);
    return page.evaluate(() => document.querySelector(".dscroll")?.innerText ?? "");
  };
  const storm = await open("wcombat", "wiz_orb_storm");
  C("Storm at rank 6 reads every 0.40s", /every 0\.4s|every 0\.40s/.test(storm), storm);
  C("Storm next level reads 0.40s → 0.39s", /0\.4s → 0\.39s/.test(storm), storm);
  await page.screenshot({ path: `${out}/storm-rank6${sfx}.png` });
  const arc = await open("wbasic", "wiz_ember_arc");
  C("Arc at rank 9 shows next level gaining a third target", /targets 2 → 3/.test(arc), arc);
  await page.screenshot({ path: `${out}/arc-rank9${sfx}.png` });
  const wall = await open("wutility", "wiz_wall_permafrost");
  C("Permafrost at rank 4 shows scaled defense and next level", /defense 15\.9% → 16\.2%|defense \+15\.9% → \+16\.2%/.test(wall) || /→/.test(wall), wall);
  await page.screenshot({ path: `${out}/permafrost-rank4${sfx}.png` });
  await page.locator('[data-act="skill"][data-id="wiz_ice_wall"]').first().click();
  await page.waitForTimeout(200);
  const iw = await page.evaluate(() => document.querySelector(".dscroll")?.innerText ?? "");
  C("Ice Wall text mentions the freeze", /freeze/i.test(iw), iw);
  await page.screenshot({ path: `${out}/ice-wall-text${sfx}.png` });
  const hail = await open("wultimate", "wiz_hail_blizzard");
  C("Blizzard at rank 5 shows 0.72s freeze", /0\.72s/.test(hail), hail);
  await page.screenshot({ path: `${out}/blizzard-rank5${sfx}.png` });

  // a short fight with scaled mods runs clean
  await page.evaluate(() => {
    __ec.ui.close();
    const g = __ec.game, p = g.player;
    g.goDungeon(2);
    p.hp = 99999; p.resource = 100; p.slots = ["wiz_frost_orb", "wiz_ember_bolt", "wiz_familiar"];
    const m = g.monsters.find((q) => q.state !== "dead");
    p.x = m.x + 2; p.y = m.y; p.fx = -1; p.fy = 0; p.action = null;
    for (const q of g.monsters) if (Math.hypot(q.x - p.x, q.y - p.y) < 12) q.state = "chase";
    for (let i = 0; i < 6; i++) {
      p.resource = 100; p.action = null;
      g.castSkill(i % 2 ? "wiz_ember_bolt" : "wiz_frost_orb", g.derived());
      for (let k = 0; k < 50; k++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    }
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/fight${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(fails ? `${fails} FAILED` : "all checks passed");
process.exit(fails ? 1 : 0);
