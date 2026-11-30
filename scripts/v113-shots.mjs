// v1.13 at 852x393 in Chromium and WebKit: the return (up) staircase (visible on arrival, distinct from the down stairs),
// the ↩ button, going back up to the down stairs you took, level 1 -> camp, an act boundary, and the down stairs still working.
// usage: node scripts/v113-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v113";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const ev = (f, a) => page.evaluate(f, a);
  const shot = (n) => page.screenshot({ path: `${out}/${n}${sfx}.png` });
  const st = () => ev(() => ({ floor: __ec.game.floor, town: __ec.game.inTown, x: __ec.game.player.x, y: __ec.game.player.y, ctx: __ec.game.contextAction(), btn: document.querySelector("#btn-ctx")?.hidden ? "" : document.querySelector("#btn-ctx")?.textContent, rs: __ec.game.returnStairs(), stairs: __ec.game.stairs }));
  const tapCtx = async () => { await page.locator("#btn-ctx").tap({ force: true }); await page.waitForTimeout(500); };

  await page.goto(`${base}manifest.webmanifest`);
  await ev(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&new&seed=41`);
  await page.waitForTimeout(1200);
  C("camp has no return staircase", (await st()).rs === null && (await st()).town);

  // ---- level 1: arrive, see the return stairs, no button yet
  await ev(() => __ec.game.goDungeon(1));
  await page.waitForTimeout(600);
  let s = await st();
  C("level 1: a return staircase is there on arrival, a few tiles away, and no button is showing for it", !!s.rs && Math.hypot(s.rs.x - s.x, s.rs.y - s.y) > 2 && Math.hypot(s.rs.x - s.x, s.rs.y - s.y) < 6 && s.ctx !== "ascend", JSON.stringify(s));
  await shot("01-level1-return-stairs");
  // walk onto it: the button says where it goes
  await ev(() => { const r = __ec.game.returnStairs(); __ec.game.player.x = r.x; __ec.game.player.y = r.y; });
  await page.waitForTimeout(500);
  s = await st();
  C("on the stairs the button reads 'Back to Ember Camp'", s.ctx === "ascend" && /Back to Ember Camp/.test(s.btn ?? ""), JSON.stringify(s));
  await shot("02-level1-button");
  await tapCtx();
  s = await st();
  const wp = await ev(() => __ec.game.level.waypoint);
  C("tapping it takes you to camp, onto the waypoint stone you went in by", s.town && Math.abs(s.x - wp.x) < 0.01 && Math.abs(s.y - wp.y) < 0.01, JSON.stringify(s));
  await shot("03-camp-after-return");

  // ---- level 1 -> kill boss -> descend by the real button -> return stairs on level 2 -> back up onto the down stairs
  await ev(() => { __ec.game.travel(1); });
  await page.waitForTimeout(500);
  await ev(() => { const g = __ec.game; g.kill(g.boss); const p = g.player; p.x = g.stairs.x; p.y = g.stairs.y; });
  await page.waitForTimeout(600);
  s = await st();
  const spot = s.stairs;
  C("level 1 boss dead: the down stairs button says 'Descend to Level 2'", s.ctx === "descend" && /Descend to Level 2/.test(s.btn ?? ""), JSON.stringify(s));
  await shot("04-down-stairs-button");
  await tapCtx();
  s = await st();
  C("level 2: the return staircase is there", s.floor === 2 && !!s.rs && s.stairs === null, JSON.stringify(s));
  await shot("05-level2-return-stairs");
  await ev(() => { const r = __ec.game.returnStairs(); __ec.game.player.x = r.x + 0.3; __ec.game.player.y = r.y; });
  await page.waitForTimeout(500);
  s = await st();
  C("the button reads 'Back to Level 1'", s.ctx === "ascend" && /Back to Level 1/.test(s.btn ?? ""), JSON.stringify(s));
  await tapCtx();
  s = await st();
  C("tapping it lands on level 1's down stairs (the spot you went in), level as you left it", s.floor === 1 && Math.abs(s.x - spot.x) < 0.01 && Math.abs(s.y - spot.y) < 0.01 && !!s.stairs && s.ctx === "descend", JSON.stringify({ s, spot }));
  await shot("06-back-on-the-down-stairs");
  // the two staircases look different when both are on screen
  await ev(() => { const g = __ec.game; const r = g.returnStairs(); const t = g.stairs; g.player.x = (r.x + t.x) / 2; g.player.y = (r.y + t.y) / 2; });
  // down again by the button and straight back up twice: no stuck state
  await ev(() => { const g = __ec.game; g.player.x = g.stairs.x; g.player.y = g.stairs.y; });
  await page.waitForTimeout(400);
  await tapCtx();
  await ev(() => { const r = __ec.game.returnStairs(); __ec.game.player.x = r.x; __ec.game.player.y = r.y; });
  await page.waitForTimeout(400);
  await tapCtx();
  s = await st();
  C("down and up again: still on level 1's down stairs", s.floor === 1 && Math.abs(s.x - spot.x) < 0.01, JSON.stringify(s));

  // ---- act boundary
  await ev(() => { __ec.game.maxFloor = 40; __ec.game.travel(21); });
  await page.waitForTimeout(600);
  await ev(() => { const r = __ec.game.returnStairs(); __ec.game.player.x = r.x; __ec.game.player.y = r.y; });
  await page.waitForTimeout(500);
  s = await st();
  C("Act II level 1: the button reads 'Back to Act I, Level 20'", s.ctx === "ascend" && /Back to Act I, Level 20/.test(s.btn ?? ""), JSON.stringify(s));
  await shot("07-act-boundary-button");
  await tapCtx();
  const exit = await ev(() => { const g = __ec.game; return { floor: g.floor, x: g.player.x, y: g.player.y, bossRoom: g.level.bossRoom, rank: g.boss?.def.rank }; });
  C("it lands on Act I level 20 at that level's down-stair spot (boss lair, a fresh level)", exit.floor === 20 && exit.x === exit.bossRoom.cx + 0.5 && exit.y === exit.bossRoom.cy + 2.5 && exit.rank === "final", JSON.stringify(exit));
  await shot("08-act-I-level-20-landing");
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
