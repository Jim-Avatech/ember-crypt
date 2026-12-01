// v1.26 at 852x393 in Chromium and WebKit: patch notes, mixed floor layouts, Meteor burning ground.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v126";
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
  const sorc = page.locator('.hcls[data-cls="sorceress"]');
  await sorc.click();
  await page.waitForTimeout(200);
  await page.fill("#hero-name", "Tess");
  await page.locator("[data-hact=create]").click();
  await page.waitForTimeout(800);
  const boot = await page.evaluate(() => {
    const g = __ec.game;
    const p = g.player;
    g.goTown(true);
    p.level = 24;
    p.base.ene = 200;
    p.skills = { ...(p.skills ?? {}), meteor: 20, fire_bolt: 20, fire_ball: 10 };
    p.slots = ["meteor", "fire_bolt", "fire_ball"];
    p.mainAtk = "meteor";
    p.mana = p.maxMana ?? 200;
    __ec.ui.updateHud();
    return { cls: p.cls, name: p.name, ver: document.body.innerText.includes("1.26") || document.querySelector(".ver, .version")?.textContent || "" };
  });
  C("created a Sorceress", boot.cls === "sorceress" && boot.name === "Tess", JSON.stringify(boot));

  await page.evaluate(() => __ec.ui.open("settings"));
  await page.waitForTimeout(200);
  const settings = await page.evaluate(() => document.body.innerText);
  C("patch notes mention 1.26 burning", /1\.26/.test(settings) && /burn/i.test(settings), settings.slice(0, 400));
  await page.screenshot({ path: `${out}/patch-notes${sfx}.png` });
  await page.evaluate(() => __ec.ui.close?.() || __ec.ui.open(null));
  await page.waitForTimeout(150);

  const floorInfo = await page.evaluate(() => {
    const g = __ec.game;
    // Act II so an open or mixed hall is likely; fall back to whatever we get
    g.startFloor(25);
    const p = g.player;
    p.x = g.level.rooms[1]?.cx + 0.5 ?? p.x;
    p.y = g.level.rooms[1]?.cy + 0.5 ?? p.y;
    // put a still pack next to the hero and drop a meteor on them
    const m = g.monsters.find((q) => q.def.rank === "normal" && !q.elite && q.state !== "dead");
    if (m) {
      m.x = p.x + 1.4;
      m.y = p.y;
      m.hp = m.maxHp = 1e5;
      m.def = { ...m.def, speed: 0 };
    }
    g.spells.push({ k: "meteor", x: p.x + 1.2, y: p.y, t: 0, delay: 0.05, dmg: 80, burn: 40 });
    for (let i = 0; i < 20; i++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    __ec.ui.updateHud();
    return {
      style: g.level.style,
      rooms: g.level.rooms.length,
      floor: g.floor,
      burning: g.monsters.filter((q) => q.burn && q.burn.t > 0 && q.state !== "dead").length,
      patches: g.patches.filter((q) => q.elem === "fire").length,
    };
  });
  C("dungeon floor generated", floorInfo.rooms >= 6 && floorInfo.floor === 25, JSON.stringify(floorInfo));
  C("Meteor left burning ground or a burning enemy", floorInfo.burning > 0 || floorInfo.patches > 0, JSON.stringify(floorInfo));
  await page.screenshot({ path: `${out}/meteor-burn${sfx}.png` });

  const tower = await page.evaluate(() => {
    const g = __ec.game;
    const { towerFloor } = __ec;
    const floor = typeof towerFloor === "function" ? towerFloor(3) : 104;
    g.startFloor(floor);
    return { style: g.level.style, rooms: g.level.rooms.length, floor: g.floor };
  });
  C("tower floor is linear (or a valid fallback)", tower.rooms >= 6 && (tower.style === "linear" || tower.style === "cluster"), JSON.stringify(tower));
  await page.screenshot({ path: `${out}/tower-linear${sfx}.png` });
  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
const failed = checks.filter((c) => !c).length;
console.log(failed ? `${failed} failed of ${checks.length}` : `${checks.length}/${checks.length} passed`);
process.exit(failed ? 1 : 0);
