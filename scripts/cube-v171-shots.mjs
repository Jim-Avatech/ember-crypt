// usage: node scripts/cube-v171-shots.mjs <baseUrl with ?debug support (dev server)> <outDir> [engine]
// v1.71 Horadric Cube stills at 852x393: main, temper, enchant (pick + keep/revert), masterwork, and a mote pickup.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5291/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v171-local";
const eng = process.argv[4] === "webkit" ? webkit : chromium;
const tag = process.argv[4] === "webkit" ? "-webkit" : "";
mkdirSync(out, { recursive: true });
const b = await eng.launch();
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: eng === chromium, hasTouch: true, serviceWorkers: "block" });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
await page.goto(base + "?debug&cb=" + Date.now(), { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
try { await page.locator('#heroes [data-hact="new"]').first().click({ timeout: 1500 }); await page.waitForTimeout(300); } catch {}
try {
  await page.locator('#heroes .hcls[data-cls="berserker"]').click({ timeout: 2500 });
  await page.locator("#hero-name").fill("Bjorn");
  await page.locator('#heroes [data-hact="create"]').click();
} catch { /* a fresh dev build starts straight in camp */ }
await page.waitForTimeout(1500);
try { await page.locator("#ann-play").click({ timeout: 1500 }); } catch {}
try { await page.locator("#np-later").click({ timeout: 1500 }); } catch {}
await page.waitForTimeout(400);
const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({ path: out + "/v171-" + n + tag + ".png" }); console.log("shot", n); };
// a level-70 hero with a rare amulet (ilvl 72) and Cube stock; stand by the Cube
const setup = await page.evaluate(() => {
  const ec = window.__ec;
  const g = ec.game;
  const p = g.player;
  p.level = 70;
  p.gold = 60000;
  g.mats = { c: 128, s: 38, p: 4 };
  g.matsRun = { c: 14, s: 3, p: 1 };
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const am = ec.items.makeItem("amulet", 72);
  am.q = "rare"; am.name = "Doom Talisman";
  am.mods = [{ s: "tiersk", v: 3, sk: "combat" }, { s: "ll", v: 7 }, { s: "life", v: 31 }, { s: "ares", v: 14 }];
  am.aff = ["tiersk", "ll", "life", "ares"];
  p.equip.amulet = am;
  g.player.x = 18.5; g.player.y = 16.6;
  const t = g.cubeTemper({ slot: "amulet" }, "utl", rnd);
  const e = g.cubeEnchant({ slot: "amulet" }, "life", rnd);
  g.cubeResolve({ slot: "amulet" }, true);
  g.events.changed();
  return { t, e, ctx: g.contextAction(), mats: g.mats };
});
console.log("setup", JSON.stringify(setup));
await page.waitForTimeout(500);
await shot("town-cube");
await page.locator("#btn-ctx").click({ timeout: 2000 }).catch(async () => page.evaluate(() => window.__ec.ui.open("cube")));
await page.waitForTimeout(500);
await page.evaluate(() => { const ui = window.__ec.ui; ui.cubeAt = { slot: "amulet" }; ui.cubeView = "main"; ui.refresh(); });
await shot("cube-main");
await page.locator('[data-act="cube-view"][data-v="temper"]').click();
await page.locator('[data-act="cube-cat"][data-c="off"]').click();
await shot("cube-temper");
await page.locator('[data-act="cube-view"][data-v="main"]').click();
await page.locator('[data-act="cube-view"][data-v="enchant"]').click();
await page.locator('[data-act="cube-line"]:not([disabled])').first().click();
await shot("cube-enchant");
await page.locator('[data-act="cube-enchant"]').click();
await shot("cube-enchant-keep");
await page.locator('[data-act="cube-keep"]').click();
await page.locator('[data-act="cube-view"][data-v="mw"]').click();
await shot("cube-masterwork");
await page.locator('[data-act="cube-mw"]').click();
await shot("cube-masterwork-done");
await page.locator('[data-act="cube-pick"]').click();
await shot("cube-pick");
const after = await page.evaluate(() => { const g = window.__ec.game; return { mats: g.mats, cube: g.player.equip.amulet.cube, mods: g.player.equip.amulet.mods }; });
console.log("after", JSON.stringify(after));
await page.locator('[data-act="close"]').click();
// mote pickup: Act I, a champion dies 1.6 tiles away; materials roll a sure drop
await page.evaluate(() => { const g = window.__ec.game; g.goDungeon(1); });
await page.waitForTimeout(800);
const mote = await page.evaluate(() => {
  const g = window.__ec.game;
  const p = g.player;
  const m = g.monsters.filter((x) => x.state !== "dead" && !x.minion && x.def.rank === "normal").sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  for (const o of g.monsters) if (o !== m) { o.state = "idle"; o.cd = 99; }
  const dirs = [[1.8, 0], [0, 1.8], [-1.8, 0], [0, -1.8], [1.25, 1.25], [-1.25, -1.25]];
  const ok = (x, y) => g.level.tiles[Math.floor(y) * g.level.w + Math.floor(x)] === 1;
  const d = dirs.find(([dx, dy]) => ok(p.x + dx, p.y + dy)) ?? [0.8, 0];
  m.x = p.x + d[0]; m.y = p.y + d[1];
  m.elite = 1;
  g.matRng = () => 0.01;
  g.kill(m);
  return { n: g.motes.length, before: { ...g.mats } };
});
console.log("mote", JSON.stringify(mote));
await page.waitForTimeout(60);
await shot("mote-drop");
await page.waitForTimeout(260);
await shot("mote-pickup");
await page.waitForTimeout(700);
await shot("mote-toast");
const fin = await page.evaluate(() => ({ mats: window.__ec.game.mats, motes: window.__ec.game.motes.length }));
console.log("final", JSON.stringify(fin), "errors", JSON.stringify(errs));
await b.close();
