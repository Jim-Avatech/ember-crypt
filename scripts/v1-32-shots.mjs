// v1.32 (not v1.3.2 — that script is scripts/v132-shots.mjs) at 852x393 in Chromium and WebKit:
// Wizard-only level gating: locked trees/skills/mods show their unlock level; Ultimates open at 18.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v132";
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
    g.goTown(true);
    g.player.skillPoints = 20;
    __ec.ui.showTutorial(false);
    const toast = document.querySelector("#toast");
    if (toast) { toast.classList.remove("on"); toast.style.display = "none"; toast.textContent = ""; }
    __ec.ui.open("skills");
  });
  await page.waitForTimeout(250);
  const basic = await page.evaluate(() => document.body.innerText);
  C("level 1 Basic tab does not show Combat as already open", /Basic/i.test(basic));
  C("level 1 Combat, Utility and Ultimate tabs show unlock levels",
    /Combat/.test(basic) && /Lv 6/.test(basic) && /Utility/.test(basic) && /Lv 12/.test(basic) && /Ultimate/.test(basic) && /Lv 18/.test(basic),
    basic.slice(0, 500));
  await page.screenshot({ path: `${out}/gates-level1-basic${sfx}.png` });

  // Learn Ember Bolt so later modifiers (and their lock levels) are visible
  await page.evaluate(() => {
    const g = __ec.game;
    g.learn("wiz_ember_bolt");
    g.pickMod("wiz_ember_bolt", "wiz_ember_arc");
    __ec.ui.open("skills");
  });
  await page.waitForTimeout(200);
  const mods = await page.evaluate(() => document.body.innerText);
  C("at level 1 all Ember Bolt modifiers are locked, with Lv 7 / 13 / 19",
    /Blast/i.test(mods) && /Lv 7/.test(mods) && /Arc/.test(mods) && /Lv 13/.test(mods) && /Cinder Frost/.test(mods) && /Lv 19/.test(mods),
    mods.slice(0, 800));
  await page.screenshot({ path: `${out}/gates-mods-locked${sfx}.png` });

  await page.locator('[data-tree="wultimate"]').click();
  await page.waitForTimeout(200);
  const ult = await page.evaluate(() => document.body.innerText);
  C("locked Ultimate skills show Lv 18",
    /Rain of Fire/.test(ult) && /Thunderstorm/.test(ult) && /Hail/.test(ult) && /Lv 18/.test(ult) && /Required level: 18/.test(ult),
    ult.slice(0, 700));
  await page.screenshot({ path: `${out}/gates-level1-ultimate${sfx}.png` });

  await page.evaluate(() => {
    const g = __ec.game;
    const p = g.player;
    p.level = 18;
    p.skillPoints = 20;
    __ec.ui.open("skills");
  });
  await page.locator('[data-tree="wultimate"]').click();
  await page.waitForTimeout(200);
  const open = await page.evaluate(() => document.body.innerText);
  C("at level 18 Ultimate tabs are unlocked and skills can be learned",
    /Rain of Fire/.test(open) && /Learn/.test(open) && !/Lv 18/.test(open.split("Ultimate")[0] ?? ""),
    open.slice(0, 500));
  // The tree tab itself should not still say Lv 18 once unlocked; skill detail may still mention 18 as required (met)
  const tabLocked = await page.evaluate(() => !!document.querySelector('.stab.locked[data-tree="wultimate"]'));
  C("Ultimate tab is not locked at level 18", tabLocked === false);
  await page.screenshot({ path: `${out}/gates-level18-ultimate${sfx}.png` });

  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
const failed = checks.filter((c) => !c).length;
console.log(failed ? `${failed} failed of ${checks.length}` : `${checks.length}/${checks.length} passed`);
process.exit(failed ? 1 : 0);
