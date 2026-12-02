// v1.29 at 852x393 in Chromium and WebKit: Utility skill panel (Familiar + mods)
// and Rain of Fire leaving burning ground.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v129";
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
    p.skills = { wiz_ember_bolt: 10, wiz_meteor: 10, wiz_familiar: 10, wiz_ward: 10, wiz_ice_wall: 10, wiz_rain: 10, wiz_storm: 10, wiz_hail: 10 };
    p.modPts = { wiz_fam_cinder: 5, wiz_rain_hell: 5 };
    p.skillMods = { wiz_familiar: "wiz_fam_cinder", wiz_rain: "wiz_rain_hell" };
    p.slots = ["wiz_familiar", "wiz_rain", "wiz_ice_wall"];
    p.mainAtk = "wiz_ember_bolt";
    p.resource = 80;
    p.skillPoints = 4;
    __ec.ui.updateHud();
  });
  await page.evaluate(() => __ec.ui.open("skills"));
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".stab")].find((el) => el.textContent.includes("Utility"));
    const r = btn.getBoundingClientRect();
    const ev = (type) => btn.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
    ev("pointerdown"); ev("pointerup");
  });
  await page.waitForTimeout(150);
  const txt = await page.evaluate(() => (document.querySelector(".stree")?.innerText ?? "") + "\n" + (document.querySelector(".sdetail")?.innerText ?? ""));
  C("Utility tree lists Familiar, Energy Ward, Ice Wall", /Familiar/i.test(txt) && /Energy Ward/i.test(txt) && /Ice Wall/i.test(txt), txt.slice(0, 500));
  C("Familiar shows three modifiers", /Cinder/i.test(txt) && /Arc/i.test(txt) && /Rime/i.test(txt), txt.slice(0, 500));
  await page.screenshot({ path: `${out}/skills-utility${sfx}.png` });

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
      m.x = p.x + 2.0;
      m.y = p.y;
      m.hp = m.maxHp = 1e5;
      m.def = { ...m.def, speed: 0 };
    }
    p.resource = 100;
    g.player.action = null;
    g.castSkill("wiz_rain", g.derived());
    for (let i = 0; i < 50; i++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    __ec.ui.updateHud();
    const t2 = document.querySelector("#toast");
    if (t2) { t2.classList.remove("on"); t2.style.display = "none"; t2.textContent = ""; }
    __ec.ui.showTutorial(false);
    return {
      fields: g.spells.filter((s) => s.k === "stormfield").length,
      burning: g.monsters.filter((q) => q.burn && q.burn.t > 0 && q.state !== "dead").length,
      patches: g.patches.filter((q) => q.elem === "fire").length,
      inTown: g.inTown,
      floor: g.floor,
    };
  });
  C("Rain of Fire left a storm, a burn, or burning ground", fight.fields > 0 || fight.burning > 0 || fight.patches > 0, JSON.stringify(fight));
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${out}/rain-of-fire${sfx}.png` });
  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
const failed = checks.filter((c) => !c).length;
console.log(failed ? `${failed} failed of ${checks.length}` : `${checks.length}/${checks.length} passed`);
process.exit(failed ? 1 : 0);
