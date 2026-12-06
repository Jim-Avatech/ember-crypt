// v1.48 at 852x393 in Chromium and WebKit: Settings shows the v1.48 note; tapping − on a stat
// or − Point on a skill respecs immediately, with no confirmation pop-up. Respecs stay free.
// usage: node scripts/v148-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5193/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v148";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${base}?debug`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&select`);
  await page.waitForTimeout(1200);
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
  await page.locator('#heroes .hcls[data-cls="berserker"]').click();
  await page.locator("#hero-name").fill("Bjorn");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1500);
  try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}
  const start = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 40; p.base = { str: 120, dex: 80, vit: 80, ene: 10 };
    p.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_stomp: 10 };
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_frenzy", "bzk_bash", "bzk_stomp"];
    p.mainAtk = "bzk_bash";
    p.resource = 150;
    p.skillPoints = 0;
    p.statPoints = 0;
    p.gold = 0;
    p.stashGold = 0;
    g.events?.changed?.();
    return { vit: p.base.vit, bash: p.skills.bzk_bash, statPoints: p.statPoints, skillPoints: p.skillPoints };
  });
  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.48 and its patch note", /1\.48/.test(body) && /respec/i.test(body) && /confirm/i.test(body), (body.match(/[^\n]*1\.48[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/01-patch-note${sfx}.png` });
  await page.locator(".pclose").click();
  await page.waitForTimeout(200);

  await page.locator('.mbtn[data-tab="char"]').click();
  await page.waitForTimeout(400);
  await page.locator('.sminus[data-act="unstat"][data-stat="vit"]').click();
  await page.waitForTimeout(250);
  const afterStat = await page.evaluate(() => {
    const p = __ec.game.player;
    const dialog = document.querySelector('.rsp[role="dialog"][aria-label="Remove a point"], [data-act="respec-yes"]');
    const toast = document.querySelector("#toast")?.textContent ?? "";
    return { vit: p.base.vit, pts: p.statPoints, gold: p.gold, dialog: !!dialog, toast };
  });
  C("one tap on − removes a Vitality point with no pop-up, still free",
    afterStat.vit === start.vit - 1 && afterStat.pts === 1 && afterStat.gold === 0 && !afterStat.dialog && /Point removed/.test(afterStat.toast),
    JSON.stringify(afterStat));
  await page.screenshot({ path: `${out}/02-unstat-no-modal${sfx}.png` });
  await page.locator(".pclose").click();
  await page.waitForTimeout(200);

  await page.locator('.mbtn[data-tab="skills"]').click();
  await page.waitForTimeout(400);
  // select Bash in the tree if needed, then − Point
  const unskill = page.locator('[data-act="unskill"][data-id="bzk_bash"]');
  if (!(await unskill.count())) {
    const node = page.locator('[data-act="skill"][data-id="bzk_bash"]');
    if (await node.count()) { await node.first().click(); await page.waitForTimeout(200); }
  }
  await page.locator('[data-act="unskill"][data-id="bzk_bash"]').click();
  await page.waitForTimeout(250);
  const afterSkill = await page.evaluate(() => {
    const p = __ec.game.player;
    const dialog = document.querySelector('.rsp[role="dialog"][aria-label="Remove a point"], [data-act="respec-yes"]');
    const toast = document.querySelector("#toast")?.textContent ?? "";
    return { bash: p.skills.bzk_bash, pts: p.skillPoints, gold: p.gold, dialog: !!dialog, toast };
  });
  C("one tap on − Point removes a skill point with no pop-up, still free",
    afterSkill.bash === start.bash - 1 && afterSkill.pts === 1 && afterSkill.gold === 0 && !afterSkill.dialog && /Point removed/.test(afterSkill.toast),
    JSON.stringify(afterSkill));
  await page.screenshot({ path: `${out}/03-unskill-no-modal${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
