// v1.57 at 852x393 in Chromium and WebKit (debug build): chargers rush immediately (no 0.8 s wind-up,
// no red !, no floor mark). Charge damage and the 3.5 s floor-entry grace are unchanged.
// usage: node scripts/v1-57-shots.mjs [baseUrl] [outDir]   (base must be a ?debug build)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5217/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v1-57";
mkdirSync(out, { recursive: true });
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${base}?debug&new&seed=7`);
  await page.evaluate(() => { localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&new&seed=7`);
  await page.waitForTimeout(900);
  try { await page.locator("#np-later").click({ timeout: 2000 }); } catch {}
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const r = await page.evaluate(async () => {
    const g = __ec.game, p = g.player;
    g.goDungeon(30);
    const grace = g.graceUntil - g.time;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let ch = g.monsters.find((m) => m.state !== "dead" && m.def.behavior === "charger");
    if (!ch) return { grace, blocked: true, charging: 0, wind: 0, err: "no charger" };
    for (const m of g.monsters) if (m !== ch && m.state !== "dead") { m.x = -99; m.y = -99; m.state = "idle"; }
    ch.x = p.x + 4.2; ch.y = p.y + 0.3; ch.state = "chase"; ch.cd = 0;
    p.invuln = 99;
    await wait(400);
    const blocked = (ch.cw || 0) <= 0 && ch.charging <= 0;
    g.graceUntil = 0;
    ch.cd = 0; ch.charging = 0; if ("cw" in ch) ch.cw = 0;
    ch.x = p.x + 4.2; ch.y = p.y + 0.3; ch.state = "chase";
    const t0 = Date.now();
    let charging = 0, wind = 0;
    while (Date.now() - t0 < 2500) {
      if (ch.charging > 0) { charging = ch.charging; wind = ch.cw || 0; break; }
      await wait(50);
    }
    return { grace, blocked, charging, wind, name: ch.def.name, hasCw: "cw" in ch && ch.cw > 0 };
  });
  C("grace after entering a floor is at least 3 s", r.grace >= 3, `grace=${Number(r.grace).toFixed(2)}`);
  C("nothing charges during grace", r.blocked === true, JSON.stringify({ blocked: r.blocked, err: r.err }));
  C("after grace, a charger rushes immediately (no wind-up)", r.charging > 0 && !r.wind && !r.hasCw, `charging=${r.charging} wind=${r.wind} ${r.name || r.err || ""}`);
  await page.screenshot({ path: `${out}/${ename}-charge.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
console.log(fail ? `${fail} FAILED` : "ALL PASS");
process.exit(fail ? 1 : 0);
