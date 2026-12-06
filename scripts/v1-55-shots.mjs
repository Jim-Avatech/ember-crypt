// v1.55 at 852x393 in Chromium and WebKit (debug build): a hero among live monsters never sees a "Miss" on a monster hit, takes
// damage on every hit that lands, nothing charges in the first seconds on a floor, and the Character sheet shows how much
// defense absorbs. Stills of the sheet and a fight.
// usage: node scripts/v1-55-shots.mjs [baseUrl] [outDir]   (base must be a ?debug build)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5197/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v1-55";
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
    p.level = 40;
    p.base = { str: 100, dex: 60, vit: 110, ene: 10 };
    const d = g.derived();
    const gr = g.graceUntil - g.time;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ms = g.monsters.filter((m) => m.state !== "dead").slice(0, 8);
    for (const m of ms) { m.x = p.x + 2 + Math.random() * 2; m.y = p.y + (Math.random() - 0.5) * 2; m.state = "chase"; m.homeX = m.x; m.homeY = m.y; }
    let hits = 0, miss = 0;
    const hp0 = d.maxHp;
    for (let i = 0; i < 30; i++) { p.hp = hp0; p.dead = false; await wait(100); }
    miss = g.floaters.filter((f) => f.text === "Miss").length;
    hits = g.floaters.filter((f) => /^-\d+/.test(f.text)).length;
    return { grace: gr, hits, miss, armorPct: d.armorPct, def: d.def };
  });
  C("grace after entering a floor is at least 3 s", r.grace >= 3, `grace=${r.grace.toFixed(2)}`);
  C("hits landed on the hero and no 'Miss' floated over any monster hit", r.hits > 0 && r.miss === 0, `hits=${r.hits} miss=${r.miss}`);
  C("armorPct is a sane share (0-75%)", r.armorPct >= 0 && r.armorPct <= 75, `${r.armorPct}% at def ${r.def}`);
  await page.screenshot({ path: `${out}/${ename}-fight.png` });
  await page.locator('.mbtn[data-tab="char"]').click();
  await page.waitForTimeout(500);
  const sheet = await page.locator("#panel").innerText();
  C("Character sheet Defense row: absorbs N% of physical damage", /Defense[\s\S]{0,40}absorbs \d+% of physical damage/i.test(sheet), (sheet.match(/Defense[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/${ename}-sheet.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
console.log(fail ? `${fail} FAILED` : "ALL PASS");
process.exit(fail ? 1 : 0);
