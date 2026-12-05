// MOCK perf probe: ms per renderer.render() with the effects off vs on at the busiest moment. Desktop headless Chromium, so only the ratio matters.
import { chromium } from "@playwright/test";
const base = "http://127.0.0.1:5185/ember-crypt/";
const br = await chromium.launch();
const page = await (await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
await page.goto(`${base}?debug`);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
await page.goto(`${base}?debug&select`);
await page.waitForTimeout(1200);
const nw = page.locator('#heroes [data-hact="new"]'); if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
await page.locator('#heroes .hcls[data-cls="berserker"]').click();
await page.locator("#hero-name").fill("Bjorn");
await page.locator('#heroes [data-hact="create"]').click();
await page.waitForTimeout(1500);
try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}
const res = await page.evaluate(async () => {
  const g = __ec.game, p = g.player, R = __ec.renderer;
  p.level = 40; p.skills = { bzk_stomp: 10, bzk_quake: 10, bzk_chains: 10 }; p.slots = ["bzk_stomp", "bzk_quake", "bzk_chains"]; p.resource = 110; p.hp = 9999;
  const u = g.update.bind(g); g.update = () => {};
  g.goDungeon(1); g.monsters.length = 0;
  for (let i = 0; i < 8; i++) { const m = g.spawn("zombie", 10, p.x + Math.cos(i) * 2.3, p.y + Math.sin(i) * 2.3, 99); m.hp = m.maxHp = 1e8; m.dmgMin = m.dmgMax = 0; m.def = { ...m.def, speed: 0 }; }
  const noInput = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  const bench = async (label, skill, advance) => {
    g.sorcCd = {}; g.gfx = []; g.lashes = [];
    for (let i = 0; i < 20; i++) u(1 / 60, noInput);
    g.player.action = null; if (skill) g.castSkill(skill, g.derived());
    for (let i = 0; i < advance; i++) u(1 / 60, noInput);
    const t = []; let maxParts = 0;
    for (let i = 0; i < 90; i++) {
      u(1 / 60, noInput);
      const a = performance.now(); R.render(g, 1 / 60, true); t.push(performance.now() - a);
      maxParts = Math.max(maxParts, g.gfx.reduce((s, f) => s + f.parts.length, 0));
    }
    t.sort((a, b) => a - b);
    return { label, medianMs: +t[45].toFixed(2), p95Ms: +t[85].toFixed(2), maxGfxParts: maxParts };
  };
  const out = [];
  for (const [what, v] of [["quake", "off"], ["quake", "a"], ["quake", "b"], ["stomp", "off"], ["stomp", "a"], ["stomp", "b"], ["chains", "off"], ["chains", "a"], ["chains", "b"]]) {
    __ec.fx.quake = __ec.fx.stomp = __ec.fx.chains = __ec.fx.hair = "off"; __ec.fx[what] = v;
    const sk = { quake: "bzk_quake", stomp: "bzk_stomp", chains: "bzk_chains" }[what];
    out.push({ what, v, ...(await bench(`${what}-${v}`, sk, what === "stomp" ? 3 : 12)) });
  }
  out.push({ what: "idle", ...(await bench("idle", null, 0)) });
  for (const v of ["off", "a", "b"]) { __ec.fx.hair = v; out.push({ what: "hair", v, ...(await bench("hair-" + v, null, 0)) }); }
  return out;
});
for (const r of res) console.log(JSON.stringify(r));
await br.close();
