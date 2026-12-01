// v1.25 at 852x393 in Chromium and WebKit: create a Wizard from hero select, HUD Option C
// shows the Arcane bar (not mana), and the four-tier skill tree with playable Basic bolts.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v125";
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
  const cards = await page.evaluate(() => [...document.querySelectorAll(".hcls")].map((el) => ({ cls: el.getAttribute("data-cls"), label: el.querySelector("b")?.textContent })));
  C("no page errors at select", errs.length === 0, errs[0] ?? "");
  C("viewport 852x393", page.viewportSize()?.width === 852 && page.viewportSize()?.height === 393);
  C("four class cards", cards.length === 4 && cards.some((c) => c.cls === "wizard"), JSON.stringify(cards));
  await page.screenshot({ path: `${out}/hero-select${sfx}.png` });
  const wiz = page.locator('.hcls[data-cls="wizard"]');
  await wiz.click();
  await page.waitForTimeout(200);
  await page.fill("#hero-name", "Wynn");
  await page.locator("[data-hact=create]").click();
  await page.waitForTimeout(800);
  const boot = await page.evaluate(() => {
    const g = __ec.game;
    const p = g.player;
    g.goTown(true);
    p.skills = { wiz_ember_bolt: 1, wiz_spark: 1, wiz_frost_bolt: 1, wiz_burst: 1 };
    p.slots = ["wiz_ember_bolt", "wiz_spark", "wiz_burst"];
    p.mainAtk = "wiz_ember_bolt";
    p.resource = 60;
    p.skillPoints = 3;
    __ec.ui.updateHud();
    return {
      cls: p.cls,
      name: p.name,
      bar: g.hasResourceBar?.(),
      res: p.resource,
      max: g.resourceMax?.(),
      resName: g.resourceName?.(),
      globe: document.querySelector(".globe.mana")?.getAttribute("aria-label"),
      globeVal: document.querySelector(".globe.mana span")?.textContent,
    };
  });
  C("created a Wizard", boot.cls === "wizard" && boot.name === "Wynn", JSON.stringify(boot));
  C("Arcane bar is the HUD secondary (not mana)", boot.bar === true && boot.resName === "Arcane" && boot.globe === "Arcane" && boot.globeVal === "60", JSON.stringify(boot));
  await page.screenshot({ path: `${out}/hud${sfx}.png` });

  await page.evaluate(() => __ec.ui.open("skills"));
  await page.waitForTimeout(200);
  const tree = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll(".stab")].map((el) => el.textContent.trim());
    const nodes = [...document.querySelectorAll(".snode")].map((el) => el.innerText.replace(/\s+/g, " ").trim());
    return { tabs, nodes, body: document.querySelector(".stree")?.parentElement?.innerText?.slice(0, 800) };
  });
  C("four skill tabs", tree.tabs.join(",") === "Basic,Combat,Utility,Ultimate", JSON.stringify(tree.tabs));
  C("Basic bolts listed", /Ember Bolt/i.test(tree.body) && /Spark/i.test(tree.body) && /Frost Bolt/i.test(tree.body), tree.body?.slice(0, 300));
  await page.screenshot({ path: `${out}/skills-basic${sfx}.png` });

  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".stab")].find((el) => el.textContent.includes("Combat"));
    const r = btn.getBoundingClientRect();
    const ev = (type) => btn.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
    ev("pointerdown"); ev("pointerup");
  });
  await page.waitForTimeout(150);
  const combat = await page.evaluate(() => document.querySelector(".panel, #panel")?.innerText ?? document.body.innerText);
  C("Combat shows Burst and coming soon", /Arcane Burst/i.test(combat) && /Chain Lightning/i.test(combat) && /Frost Orb/i.test(combat), combat.slice(0, 400));
  await page.screenshot({ path: `${out}/skills-combat${sfx}.png` });
  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
const failed = checks.filter((c) => !c).length;
console.log(failed ? `FAILED ${failed}/${checks.length}` : `OK ${checks.length} checks`);
process.exit(failed ? 1 : 0);
