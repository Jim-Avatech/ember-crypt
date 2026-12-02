// v1.31 (not v1.3.1 — that script is scripts/v131-shots.mjs) at 852x393 in Chromium and WebKit:
// town dummy pack, Learn hint, learned Arc chain, burn ticks, frost on a dummy.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v1-31";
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

  const town = await page.evaluate(() => {
    const g = __ec.game;
    const p = g.player;
    g.goTown(true);
    p.level = 24;
    p.base.ene = 200;
    p.skills = { wiz_ember_bolt: 10, wiz_spark: 10, wiz_frost_bolt: 10 };
    p.skillPoints = 20;
    p.modPts = {};
    p.skillMods = {};
    p.slots = ["wiz_ember_bolt", "wiz_spark", "wiz_frost_bolt"];
    p.mainAtk = "wiz_ember_bolt";
    p.resource = 100;
    const dummies = g.monsters.filter((m) => m.dummy);
    const pack = dummies.filter((m) => Math.hypot(m.x - 9.5, m.y - 17.5) > 1);
    const one = dummies.find((m) => Math.hypot(m.x - 9.5, m.y - 17.5) < 0.3);
    if (pack[0]) { p.x = 12.6; p.y = 19.7; p.fx = -1; p.fy = 0; }
    __ec.ui.close();
    __ec.ui.showTutorial(false);
    const toast = document.querySelector("#toast");
    if (toast) { toast.classList.remove("on"); toast.style.display = "none"; toast.textContent = ""; }
    __ec.ui.updateHud();
    return { n: dummies.length, pack: pack.length, one: !!one };
  });
  C("town has 5 dummies (1 + pack of 4)", town.n === 5 && town.pack === 4, JSON.stringify(town));
  await page.waitForTimeout(50);
  await page.screenshot({ path: `${out}/dummy-pack${sfx}.png` });

  // Learn hint on the skills panel (pick without learning)
  const panel = await page.evaluate(() => {
    const g = __ec.game;
    g.pickMod("wiz_ember_bolt", "wiz_ember_arc");
    __ec.ui.open("skills");
    return document.body.innerText;
  });
  C("skills panel tells you to Learn the modifier", /Learn/i.test(panel) && /skill point/i.test(panel), panel.slice(0, 400));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/learn-hint${sfx}.png` });

  const arc = await page.evaluate(() => {
    const hideChrome = () => {
      const g = __ec.game;
      __ec.ui.close();
      __ec.ui.showTutorial(false);
      const toast = document.querySelector("#toast");
      if (toast) { toast.classList.remove("on"); toast.style.display = "none"; toast.textContent = ""; }
      return g;
    };
    const g = hideChrome();
    const p = g.player;
    p.skillPoints = 20;
    p.modPts = {};
    p.skillMods = {};
    g.learnMod("wiz_ember_bolt", "wiz_ember_arc");
    const pack = g.monsters.filter((m) => m.dummy && Math.hypot(m.x - 9.5, m.y - 17.5) > 1);
    const t = pack[0];
    p.x = t.x; p.y = t.y - 1.5; p.fx = 0; p.fy = 1;
    p.action = null;
    p.resource = 100;
    const before = g.dummyMeter()?.hits ?? 0;
    g.castSkill("wiz_ember_bolt", g.derived());
    for (let i = 0; i < 16; i++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    hideChrome();
    __ec.ui.updateHud();
    return { hits: (g.dummyMeter()?.hits ?? 0) - before, zaps: g.zaps.length, on: g.modOn("wiz_ember_bolt", "wiz_ember_arc") };
  });
  C("learned Arc chains in the pack", arc.on && arc.hits >= 2 && arc.zaps > 0, JSON.stringify(arc));
  await page.waitForTimeout(30);
  await page.screenshot({ path: `${out}/arc-chain${sfx}.png` });

  const burn = await page.evaluate(() => {
    const hideChrome = () => {
      const g = __ec.game;
      __ec.ui.close();
      __ec.ui.showTutorial(false);
      const toast = document.querySelector("#toast");
      if (toast) { toast.classList.remove("on"); toast.style.display = "none"; toast.textContent = ""; }
      return g;
    };
    const g = hideChrome();
    const p = g.player;
    p.skillPoints = 20;
    p.modPts = {};
    p.skillMods = {};
    g.learnMod("wiz_spark", "wiz_spark_flare");
    const one = g.monsters.find((m) => m.dummy && Math.hypot(m.x - 9.5, m.y - 17.5) < 0.3);
    p.x = one.x + 1.5; p.y = one.y; p.fx = -1; p.fy = 0;
    p.action = null;
    p.resource = 100;
    g.castSkill("wiz_spark", g.derived());
    for (let i = 0; i < 55; i++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    hideChrome();
    __ec.ui.updateHud();
    const d = g.monsters.find((m) => m.dummy && Math.hypot(m.x - 9.5, m.y - 17.5) < 0.3);
    return {
      burnT: d?.burn?.t ?? 0,
      floats: g.floaters.filter((f) => f.color === "#ff6a18").length,
      on: g.modOn("wiz_spark", "wiz_spark_flare"),
    };
  });
  C("learned Flare burns a dummy with visible orange numbers", burn.on && burn.burnT > 1 && burn.floats > 0, JSON.stringify(burn));
  await page.waitForTimeout(30);
  await page.screenshot({ path: `${out}/burn${sfx}.png` });

  const frost = await page.evaluate(() => {
    const hideChrome = () => {
      const g = __ec.game;
      __ec.ui.close();
      __ec.ui.showTutorial(false);
      const toast = document.querySelector("#toast");
      if (toast) { toast.classList.remove("on"); toast.style.display = "none"; toast.textContent = ""; }
      return g;
    };
    const g = hideChrome();
    const p = g.player;
    p.skillPoints = 20;
    p.modPts = {};
    p.skillMods = {};
    g.learnMod("wiz_ember_bolt", "wiz_ember_cinder");
    const one = g.monsters.find((m) => m.dummy && Math.hypot(m.x - 9.5, m.y - 17.5) < 0.3);
    for (const m of g.monsters) {
      if (!m.dummy) continue;
      m.burn = undefined; m.chillT = 0; m.frozenT = 0; m.taken = undefined;
    }
    g.floaters = [];

    p.x = one.x + 1.5; p.y = one.y; p.fx = -1; p.fy = 0;
    p.action = null;
    p.resource = 100;
    g.castSkill("wiz_ember_bolt", g.derived());
    for (let i = 0; i < 18; i++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    hideChrome();
    __ec.ui.updateHud();
    const d = g.monsters.find((m) => m.dummy && Math.hypot(m.x - 9.5, m.y - 17.5) < 0.3);
    return { chill: d?.chillT ?? 0, taken: d?.taken?.fire ?? 0, on: g.modOn("wiz_ember_bolt", "wiz_ember_cinder") };
  });
  C("learned Cinder Frost chills a dummy", frost.on && frost.chill > 1 && frost.taken > 0, JSON.stringify(frost));
  await page.waitForTimeout(30);
  await page.screenshot({ path: `${out}/frost${sfx}.png` });

  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
const failed = checks.filter((c) => !c).length;
console.log(failed ? `${failed} failed of ${checks.length}` : `${checks.length}/${checks.length} passed`);
process.exit(failed ? 1 : 0);
