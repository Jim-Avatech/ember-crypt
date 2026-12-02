// v1.33 at 852x393 in Chromium and WebKit: the Wizard-only skill panel (left tabs, vertical
// skill rows, round element-icon modifiers, damage copy) plus learn / remove-point in that panel.
// Other classes keep the existing tree. Not v1.3.3 — that would have been scripts/v133-shots.mjs.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:5177/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v133";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };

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
  C("no page errors at select", errs.length === 0, errs[0] ?? "");
  C("viewport 852x393", page.viewportSize()?.width === 852 && page.viewportSize()?.height === 393);

  await page.locator('.hcls[data-cls="wizard"]').click();
  await page.waitForTimeout(200);
  await page.fill("#hero-name", "Wynn");
  await page.locator("[data-hact=create]").click();
  await page.waitForTimeout(800);

  // Combat tab, Meteor selected (rank 6), Crater already learned
  await page.evaluate(() => {
    const g = __ec.game;
    g.goTown(true);
    const p = g.player;
    p.level = 14;
    p.skillPoints = 8;
    p.skills = { wiz_ember_bolt: 5, wiz_meteor: 6, wiz_chain: 3 };
    p.modPts = { wiz_meteor_crater: 2 };
    p.skillMods = { wiz_meteor: "wiz_meteor_crater" };
    p.gold = 10000;
  });
  await hideChrome(page);
  await page.evaluate(() => {
    __ec.ui.open("skills");
    document.querySelector('.wtree[data-tree="wcombat"]')?.dispatchEvent(new Event("click", { bubbles: true }));
  });
  // open() then click tree via UI actions — use the real act path
  await page.locator('.wtree[data-tree="wcombat"]').click();
  await page.locator('.wskill[data-id="wiz_meteor"]').click();
  await page.waitForTimeout(250);

  const combat = await page.evaluate(() => document.body.innerText);
  C("Wizard panel is the new layout (left tabs, no old tree grid)",
    !!(await page.$(".wpanel")) && !(await page.$(".sgrid")),
    "wpanel/sgrid");
  C("Combat tab is attached / selected",
    await page.evaluate(() => document.querySelector('.wtree[data-tree="wcombat"]')?.classList.contains("on")));
  C("Meteor damage text at rank 6",
    /Hits for 394% base damage/.test(combat) && /238% burning damage over 3 seconds/.test(combat),
    combat.slice(0, 600));
  C("Next level shows impact and burn",
    /Next level:/.test(combat) && /394% → 434%/.test(combat) && /238% → 259%/.test(combat));
  C("modifiers are circular and in unlock order: Crater, Thunderfall, Comet Frost",
    await page.evaluate(() => {
      const names = [...document.querySelectorAll(".wrow.on .wmod .nm")].map((n) => n.textContent.trim());
      return names.join("|") === "Crater|Thunderfall|Comet Frost"
        && [...document.querySelectorAll(".wrow.on .wmod")].every((el) => getComputedStyle(el.querySelector(".ico")).borderRadius.includes("50%"));
    }));
  C("each modifier shows its unlock level under the name",
    await page.evaluate(() => {
      const metas = [...document.querySelectorAll(".wrow.on .wmod .meta")].map((n) => n.textContent.trim());
      return metas.join("|") === "Lv 12|Lv 18|Lv 24";
    }));
  await page.screenshot({ path: `${out}/combat-skill${sfx}.png` });

  // Modifier detail
  await page.locator('.wmod[data-mod="wiz_meteor_crater"]').click();
  await page.waitForTimeout(200);
  const modTxt = await page.evaluate(() => document.body.innerText);
  C("Crater detail shows radius, burn duration and total burn, plus next level",
    /Widens the blast to a radius of 2\.86/.test(modTxt)
      && /3\.3 seconds/.test(modTxt)
      && /261% burning/.test(modTxt)
      && /2\.86 → 2\.90/.test(modTxt)
      && /261% → 273%/.test(modTxt),
    modTxt.slice(0, 700));
  C("invest and remove buttons are in the detail pane",
    await page.evaluate(() => !!(document.querySelector('.wdetail [data-act="learnmod"]') && document.querySelector('.wdetail [data-act="unmod"]'))));
  await page.screenshot({ path: `${out}/modifier-detail${sfx}.png` });

  // Learn and remove-point flow
  await page.evaluate(() => {
    const g = __ec.game;
    const p = g.player;
    p.level = 14;
    p.skillPoints = 5;
    p.skills = { wiz_ember_bolt: 5, wiz_meteor: 6 };
    p.modPts = {};
    p.skillMods = {};
    __ec.ui.open("skills");
  });
  await page.locator('.wtree[data-tree="wcombat"]').click();
  await page.locator('.wskill[data-id="wiz_meteor"]').click();
  await page.locator('.wmod[data-mod="wiz_meteor_crater"]').click();
  await page.waitForTimeout(150);
  const ptsBefore = await page.evaluate(() => __ec.game.player.skillPoints);
  await page.locator('.wdetail [data-act="learnmod"]').click();
  await page.waitForTimeout(200);
  const afterLearn = await page.evaluate(() => ({
    pts: __ec.game.player.skillPoints,
    ml: __ec.game.player.modPts?.wiz_meteor_crater ?? 0,
    live: __ec.game.modOn("wiz_meteor", "wiz_meteor_crater"),
    text: document.body.innerText,
  }));
  C("Learn spends a skill point and turns Crater on",
    afterLearn.pts === ptsBefore - 1 && afterLearn.ml === 1 && afterLearn.live === true && /Active/.test(afterLearn.text),
    JSON.stringify({ ptsBefore, ...afterLearn, text: afterLearn.text.slice(0, 200) }));
  await page.screenshot({ path: `${out}/learn-crater${sfx}.png` });

  await page.locator('.wdetail [data-act="unmod"]').click();
  await page.waitForTimeout(150);
  C("remove-point confirm is open",
    await page.evaluate(() => !!document.querySelector('[data-act="respec-yes"]')));
  await page.locator('[data-act="respec-yes"]').click();
  await page.waitForTimeout(250);
  await hideChrome(page);
  const afterUn = await page.evaluate(() => ({
    pts: __ec.game.player.skillPoints,
    ml: __ec.game.player.modPts?.wiz_meteor_crater ?? 0,
    live: __ec.game.modOn("wiz_meteor", "wiz_meteor_crater"),
  }));
  C("removing the point refunds it and turns the modifier off",
    afterUn.pts === ptsBefore && afterUn.ml === 0 && afterUn.live === false,
    JSON.stringify(afterUn));
  await page.screenshot({ path: `${out}/remove-point${sfx}.png` });

  // Locked Ultimates at low level
  await page.evaluate(() => {
    const g = __ec.game;
    const p = g.player;
    p.level = 8;
    p.skillPoints = 6;
    p.skills = { wiz_ember_bolt: 3, wiz_meteor: 1 };
    p.modPts = {};
    p.skillMods = {};
    __ec.ui.open("skills");
  });
  await hideChrome(page);
  await page.locator('.wtree[data-tree="wultimate"]').click();
  await page.locator('.wskill[data-id="wiz_rain"]').click();
  await page.waitForTimeout(200);
  const ult = await page.evaluate(() => document.body.innerText);
  C("Ultimates tab at level 8 is locked and shows Lv 18",
    await page.evaluate(() => !!document.querySelector('.wtree.locked[data-tree="wultimate"]'))
      && /Lv 18/.test(ult)
      && /Required level: 18/.test(ult)
      && /At level 1:/.test(ult)
      && /106% base damage/.test(ult),
    ult.slice(0, 700));
  C("Ultimate modifiers are in unlock order with their levels",
    await page.evaluate(() => {
      const row = document.querySelector('.wskill[data-id="wiz_rain"]')?.closest(".wrow");
      const names = [...row.querySelectorAll(".wmod .nm")].map((n) => n.textContent.trim());
      const metas = [...row.querySelectorAll(".wmod .meta")].map((n) => n.textContent.trim());
      return names.join("|") === "Firestorm|Ember Storm|Ash and Ice" && metas.join("|") === "Lv 24|Lv 30|Lv 36";
    }));
  await page.screenshot({ path: `${out}/ultimates-locked${sfx}.png` });

  // Other classes keep the existing tree (fresh context so hero select actually opens)
  const ctx2 = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page2 = await ctx2.newPage();
  page2.on("pageerror", (e) => errs.push(e.message));
  await page2.goto(`${base}?debug&select`);
  await page2.waitForTimeout(900);
  await page2.locator('.hcls[data-cls="barbarian"]').click();
  await page2.waitForTimeout(150);
  await page2.fill("#hero-name", "Bor");
  await page2.locator("[data-hact=create]").click();
  await page2.waitForTimeout(700);
  await hideChrome(page2);
  await page2.evaluate(() => { __ec.game.goTown(true); __ec.ui.open("skills"); });
  await page2.waitForTimeout(200);
  C("Barbarian still uses the existing skill tree, not the Wizard panel",
    !!(await page2.$(".sgrid")) && !!(await page2.$(".snode")) && !(await page2.$(".wpanel")));
  await page2.screenshot({ path: `${out}/barbarian-tree${sfx}.png` });
  await ctx2.close();

  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}

const failed = checks.filter((c) => !c).length;
console.log(failed ? `${failed} failed of ${checks.length}` : `${checks.length}/${checks.length} passed`);
process.exit(failed ? 1 : 0);
