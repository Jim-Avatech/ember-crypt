// EC-17 charger wind-up telegraph MOCKS (branch ec17-charge-mocks, not shipped). Stills at 852x393 mid wind-up, both styles.
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "http://127.0.0.1:5199/ember-crypt/";
const out = process.argv[3];
const br = await chromium.launch();
for (const style of ["A", "B"]) {
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("ERR", e.message));
  await page.goto(`${base}?debug&new&seed=7`);
  await page.evaluate(() => localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })));
  await page.goto(`${base}?debug&new&seed=7`);
  await page.waitForTimeout(900);
  try { await page.locator("#np-later").click({ timeout: 2000 }); } catch {}
  const info = await page.evaluate(async (style) => {
    const g = __ec.game, p = g.player;
    g.goDungeon(30);
    g.graceUntil = 0;
    g.chargeWind = 0.9; g.chargeMock = style;
    const ch = g.monsters.filter((m) => m.state !== "dead" && m.def.behavior === "charger")[0];
    for (const m of g.monsters) if (m !== ch) { m.x = -99; m.y = -99; m.state = "idle"; }
    if (!ch) return "no charger on this floor";
    ch.x = p.x + 4.2; ch.y = p.y + 0.3; ch.state = "chase"; ch.cd = 0;
    g.hurtPlayer && (p.invuln = 99);
    return ch.def.name;
  }, style);
  console.log(style, info);
  // wait until the wind-up is under way, then shoot early and late
  for (const [tag, ms] of [["early", 250], ["late", 450]]) {
    await page.evaluate(async () => {});
    await page.waitForFunction(() => __ec.game.monsters.some((m) => m.cw > 0), null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(ms);
    await page.screenshot({ path: `${out}/mock-${style}-${tag}.png` });
    // re-arm for the next shot
    await page.evaluate(() => { const g = __ec.game; const ch = g.monsters.find((m) => m.def.behavior === "charger" && m.state !== "dead"); const p = g.player; ch.cw = 0; ch.charging = 0; ch.x = p.x + 4.2; ch.y = p.y + 0.3; ch.cd = 0; });
    await page.waitForTimeout(100);
  }
  await ctx.close();
}
await br.close();
