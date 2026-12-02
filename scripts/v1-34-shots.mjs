// v1.34 at 852x393 in Chromium and WebKit: DPS counter over the dummy group, Wizard Utility buff in the top bar with
// a timer, and a +mana item showing as Arcane on a Wizard. (v1.34, not v134: the screenshots go to screenshots/v134.)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v134";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const IDLE = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

async function hideChrome(page) {
  await page.evaluate(() => {
    __ec.ui.showTutorial(false);
    const toast = document.querySelector("#toast");
    if (toast) { toast.classList.remove("on"); toast.style.display = "none"; toast.textContent = ""; }
  });
}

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

  // ---- 1. DPS counter over the dummy group while hitting it
  const grp = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.goTown(true);
    p.level = 14;
    p.skills = { wiz_ember_bolt: 5, wiz_spark: 3 };
    p.slots = ["wiz_ember_bolt", "wiz_spark", null];
    p.mainAtk = "wiz_ember_bolt";
    p.resource = 100;
    const pack = g.monsters.filter((m) => m.dummy && Math.hypot(m.x - 9.5, m.y - 17.5) > 1);
    const t = pack[0];
    p.x = t.x; p.y = t.y - 1.5; p.fx = 0; p.fy = 1;
    p.action = null;
    for (let i = 0; i < 6; i++) {
      p.resource = 100; p.action = null; p.x = t.x; p.y = t.y - 1.5; p.fx = 0; p.fy = 1;
      g.castSkill("wiz_ember_bolt", g.derived());
      for (let k = 0; k < 40; k++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    }
    return { group: g.dummyMeter("group")?.hits ?? 0, main: g.dummyMeter("main")?.hits ?? 0, n: pack.length };
  });
  await hideChrome(page);
  await page.evaluate(() => { __ec.ui.close(); __ec.ui.updateHud(); });
  await page.waitForTimeout(60);
  C("hits landed on the group; the single dummy has no meter", grp.group > 0 && grp.main === 0, JSON.stringify(grp));
  await page.screenshot({ path: `${out}/dps-on-group${sfx}.png` });

  // the single dummy gets its own meter over itself
  const one = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    const m = g.monsters.find((x) => x.dummy && Math.hypot(x.x - 9.5, x.y - 17.5) < 0.3);
    p.x = m.x + 1.6; p.y = m.y; p.fx = -1; p.fy = 0; p.action = null;
    for (let i = 0; i < 4; i++) {
      p.resource = 100; p.action = null;
      g.castSkill("wiz_ember_bolt", g.derived());
      for (let k = 0; k < 40; k++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    }
    return { main: g.dummyMeter("main")?.hits ?? 0 };
  });
  C("the single dummy now has its own meter", one.main > 0, JSON.stringify(one));
  await page.waitForTimeout(60);
  await page.screenshot({ path: `${out}/dps-on-main-dummy${sfx}.png` });

  // ---- 2. Wizard Utility buff in the top bar with a timer
  const buff = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 20;
    p.skills = { wiz_ember_bolt: 5, wiz_familiar: 5, wiz_ward: 5, wiz_ice_wall: 5 };
    p.slots = ["wiz_familiar", "wiz_ward", "wiz_ice_wall"];
    p.x = 9.5; p.y = 14.5; p.action = null;
    g.castSkill("wiz_ward", g.derived());
    let wardMax = 0;
    for (let k = 0; k < 30; k++) { g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] }); wardMax = Math.max(wardMax, p.sb?.ward ?? 0); }
    window.__wardMax = wardMax;
    g.sorcCd = {};
    g.castSkill("wiz_familiar", g.derived());
    for (let k = 0; k < 30; k++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    g.castSkill("wiz_ice_wall", g.derived());
    for (let k = 0; k < 30; k++) g.update(1 / 60, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    __ec.ui.close();
    __ec.ui.updateHud();
    return g.timedBuffs().map((b) => `${b.id}:${b.left.toFixed(1)}/${b.full.toFixed(1)}`);
  });
  await hideChrome(page);
  await page.waitForTimeout(150);
  const bar = await page.evaluate(() => [...document.querySelectorAll("#buffs .tbuff")].map((e) => ({ id: e.dataset.id, txt: e.textContent.trim(), w: e.getBoundingClientRect().width, top: e.getBoundingClientRect().top })));
  C("timedBuffs lists Familiar, Energy Ward and Ice Wall", ["wiz_familiar", "wiz_ward", "wiz_ice_wall"].every((id) => buff.some((s) => s.startsWith(id))), buff.join(" "));
  C("the top bar shows an icon and a countdown for each", ["wiz_familiar", "wiz_ward", "wiz_ice_wall"].every((id) => bar.some((b) => b.id === id && /\d+/.test(b.txt) && b.w > 10 && b.top < 80)), JSON.stringify(bar));
  const wardFull = await page.evaluate(() => window.__wardMax);
  C("Energy Ward lasts 3x (lvl 5: 20.25 s, was 6.75 s)", Math.abs(wardFull - 20.25) < 0.06, String(wardFull));
  await page.screenshot({ path: `${out}/wizard-buff-bar${sfx}.png` });

  // ---- 3. +mana shows as Arcane for the Wizard: compare sheet, then the Character sheet
  const sample = await page.evaluate(() => {
    const g = __ec.game, p = g.player, mk = __ec.items.makeItem;
    p.base.str = 200;
    const worn = mk("belt", 20); worn.q = "magic"; worn.name = "Serpent's Belt"; worn.mods = [{ s: "mana", v: 12 }];
    const bag = mk("belt", 20); bag.q = "magic"; bag.name = "Drake's Belt"; bag.mods = [{ s: "mana", v: 18 }];
    const cap = mk("helm", 20); cap.q = "magic"; cap.name = "Snake's Helm"; cap.mods = [{ s: "mana", v: 12 }];
    p.equip.head = cap;
    p.equip.belt = worn;
    p.bag = [{ item: bag, x: 0, y: 0 }];
    g.events.changed();
    __ec.ui.open("inv");
    return { max: g.resourceMax(), regen: g.resourceRegen(), derived: { resMax: g.derived().resMax, resRegen: g.derived().resRegen } };
  });
  await hideChrome(page);
  await page.waitForTimeout(400);
  await page.locator('.gi[data-src="bag"]').first().click();
  await page.waitForTimeout(250);
  const sheet = await page.evaluate(() => document.querySelector(".cmpsheet")?.innerText ?? document.body.innerText);
  C("the item reads '+18 to Arcane' with its regen line, never 'to Mana'", /\+18 to Arcane/.test(sheet) && /\+0\.40 Arcane per second/.test(sheet) && !/to Mana/.test(sheet), sheet.slice(0, 500));
  C("both cards (bag +18, worn +12) read Arcane with regen 0.40 and 0.27 per second", /\+12 to Arcane/.test(sheet) && /\+0\.27 Arcane per second/.test(sheet) && /\+0\.40 Arcane per second/.test(sheet), JSON.stringify(sheet));
  await page.screenshot({ path: `${out}/arcane-affix-tooltip${sfx}.png` });
  console.log("sample (worn helm +12 and belt +12; bag belt +18 not worn):", JSON.stringify(sample));

  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.equip.belt = p.bag[0].item; p.bag = [];
    g.events.changed();
    __ec.ui.close(); __ec.ui.open("char");
  });
  await hideChrome(page);
  await page.waitForTimeout(300);
  const chr = await page.evaluate(() => ({ txt: document.body.innerText, max: __ec.game.resourceMax(), regen: __ec.game.resourceRegen() }));
  C("Character sheet: Arcane x / 130 and Arcane regen 0.67 / s", /Arcane\s*\n?\s*\d+ \/ 130/.test(chr.txt) && /Arcane regen\s*\n?\s*0\.67 \/ s/.test(chr.txt) && !/Mana\s*\n?\s*\d+ \/ \d+/.test(chr.txt), chr.txt.slice(0, 600));
  await page.screenshot({ path: `${out}/arcane-stat-sheet${sfx}.png` });
  console.log("worn helm +12 and belt +18:", JSON.stringify({ max: chr.max, regen: chr.regen }));

  C("no page errors", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
