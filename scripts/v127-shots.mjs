// v1.27 at 852x393 in Chromium and WebKit: Wizard Combat tree (Meteor, Chain, Frost Orb + modifiers)
// and a Meteor fight that leaves burning ground.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v127";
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
    p.skills = { wiz_ember_bolt: 10, wiz_spark: 5, wiz_frost_bolt: 5, wiz_meteor: 10, wiz_chain: 10, wiz_frost_orb: 10 };
    p.modPts = { wiz_ember_blast: 5, wiz_meteor_crater: 5 };
    p.skillMods = { wiz_ember_bolt: "wiz_ember_blast", wiz_meteor: "wiz_meteor_crater" };
    p.slots = ["wiz_meteor", "wiz_chain", "wiz_frost_orb"];
    p.mainAtk = "wiz_ember_bolt";
    p.resource = 80;
    p.skillPoints = 4;
    __ec.ui.updateHud();
  });
  await page.evaluate(() => __ec.ui.open("skills"));
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".stab")].find((el) => el.textContent.includes("Combat"));
    const r = btn.getBoundingClientRect();
    const ev = (type) => btn.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
    ev("pointerdown"); ev("pointerup");
  });
  await page.waitForTimeout(150);
  const combat = await page.evaluate(() => (document.querySelector(".stree")?.innerText ?? "") + "\n" + (document.querySelector(".sdetail")?.innerText ?? ""));
  C("Combat tree lists the three spenders", /Meteor/i.test(combat) && /Chain Lightning/i.test(combat) && /Frost Orb/i.test(combat), combat.slice(0, 400));
  C("Meteor modifier Crater is shown", /Crater/i.test(combat), combat.slice(0, 400));
  await page.screenshot({ path: `${out}/skills-combat${sfx}.png` });

  const fight = await page.evaluate(() => {
    const g = __ec.game;
    __ec.ui.close();
    __ec.ui.showTutorial(false);
    const toast = document.querySelector("#toast");
    if (toast) toast.classList.remove("on");
    g.maxFloor = Math.max(g.maxFloor ?? 0, 20);
    g.startFloor(8);
    const p = g.player;
    const room = g.level.start;
    p.x = room.cx + 0.5;
    p.y = room.cy + 0.5;
    const m = g.monsters.find((q) => q.def.rank === "normal" && !q.elite && q.state !== "dead");
    if (m) {
      m.x = p.x + 2.2;
      m.y = p.y;
      m.hp = m.maxHp = 1e5;
      m.def = { ...m.def, speed: 0 };
    }
    p.resource = 100;
    g.spells.push({ k: "meteor", x: p.x + 2.0, y: p.y, t: 0, delay: 0.05, dmg: 90, burn: 45, r: 2.8, burnT: 3.8 });
    for (let i = 0; i < 36; i++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    __ec.ui.updateHud();
    const toast2 = document.querySelector("#toast");
    if (toast2) toast2.classList.remove("on");
    return {
      burning: g.monsters.filter((q) => q.burn && q.burn.t > 0 && q.state !== "dead").length,
      patches: g.patches.filter((q) => q.elem === "fire").length,
      inTown: g.inTown,
      floor: g.floor,
    };
  });
  C("Meteor fight left burning ground or a burning enemy", fight.burning > 0 || fight.patches > 0, JSON.stringify(fight));
  await page.evaluate(() => {
    __ec.ui.showTutorial(false);
    const t = document.querySelector("#toast");
    if (t) { t.classList.remove("on"); t.style.display = "none"; t.textContent = ""; }
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${out}/meteor-burn${sfx}.png` });
  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
const failed = checks.filter((c) => !c).length;
console.log(failed ? `${failed} failed of ${checks.length}` : `${checks.length}/${checks.length} passed`);
process.exit(failed ? 1 : 0);
