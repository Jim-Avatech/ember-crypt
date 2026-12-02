// v1.30 at 852x393 in Chromium and WebKit: skill panel showing three modifier choices
// (Ember Bolt: Blast / Arc / Cinder Frost) and a Cinder Frost hit that chills.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v130";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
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
  C("no page errors at select", errs.length === 0, errs[0] ?? "");
  C("viewport 852x393", page.viewportSize()?.width === 852 && page.viewportSize()?.height === 393);
  await page.locator('.hcls[data-cls="wizard"]').click();
  await page.waitForTimeout(200);
  await page.fill("#hero-name", "Wynn");
  await page.locator("[data-hact=create]").click();
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const g = __ec.game;
    const p = g.player;
    g.goTown(true);
    p.level = 24;
    p.base.ene = 200;
    p.skills = { wiz_ember_bolt: 10, wiz_spark: 10, wiz_frost_bolt: 10, wiz_meteor: 10, wiz_chain: 10, wiz_frost_orb: 10 };
    p.modPts = { wiz_ember_cinder: 5, wiz_spark_fork: 5, wiz_frost_rime: 5, wiz_meteor_crater: 5 };
    p.skillMods = { wiz_ember_bolt: "wiz_ember_cinder", wiz_spark: "wiz_spark_fork", wiz_frost_bolt: "wiz_frost_rime", wiz_meteor: "wiz_meteor_crater" };
    p.slots = ["wiz_meteor", "wiz_chain", "wiz_frost_orb"];
    p.mainAtk = "wiz_ember_bolt";
    p.resource = 80;
    p.skillPoints = 6;
    __ec.ui.updateHud();
  });
  await page.evaluate(() => __ec.ui.open("skills"));
  await page.waitForTimeout(250);
  const txt = await page.evaluate(() => (document.querySelector(".stree")?.innerText ?? "") + "\n" + (document.querySelector(".sdetail")?.innerText ?? document.body.innerText));
  C("Basic tree lists Ember Bolt as Blast, Arc and Cinder Frost", /Ember Bolt/i.test(txt) && /Blast/i.test(txt) && /Arc/i.test(txt) && /Cinder Frost/i.test(txt), txt.slice(0, 500));
  C("Cinder Frost is the chosen modifier", /Cinder Frost/i.test(txt) && /15%/.test(txt), txt.slice(0, 500));
  await page.screenshot({ path: `${out}/skills-mods${sfx}.png` });
  const fight = await page.evaluate(() => {
    const g = __ec.game;
    __ec.ui.close();
    __ec.ui.showTutorial(false);
    const toast = document.querySelector("#toast");
    if (toast) { toast.classList.remove("on"); toast.style.display = "none"; toast.textContent = ""; }
    g.maxFloor = Math.max(g.maxFloor ?? 0, 20);
    g.startFloor(8);
    const p = g.player;
    const room = g.level.start;
    p.x = room.cx + 0.5;
    p.y = room.cy + 0.5;
    const m = g.monsters.find((q) => q.def.rank === "normal" && !q.elite && q.state !== "dead");
    if (m) {
      m.x = p.x + 1.8;
      m.y = p.y;
      m.hp = m.maxHp = 1e5;
      m.def = { ...m.def, speed: 0 };
    }
    p.resource = 100;
    g.player.action = null;
    g.castSkill("wiz_ember_bolt", g.derived());
    for (let i = 0; i < 40; i++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    __ec.ui.updateHud();
    const t2 = document.querySelector("#toast");
    if (t2) { t2.classList.remove("on"); t2.style.display = "none"; t2.textContent = ""; }
    __ec.ui.showTutorial(false);
    return {
      chilled: g.monsters.filter((q) => (q.chillT ?? 0) > 0 && q.state !== "dead").length,
      taken: g.monsters.filter((q) => q.taken && q.taken.t > 0).length,
      inTown: g.inTown,
      floor: g.floor,
    };
  });
  C("Cinder Frost fight chilled an enemy or applied fire-taken", fight.chilled > 0 || fight.taken > 0, JSON.stringify(fight));
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${out}/cinder-frost${sfx}.png` });
  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
const failed = checks.filter((c) => !c).length;
console.log(failed ? `${failed} failed of ${checks.length}` : `${checks.length}/${checks.length} passed`);
process.exit(failed ? 1 : 0);
