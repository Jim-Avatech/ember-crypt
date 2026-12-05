// v1.40 at 852x393 in Chromium and WebKit: the recorded sounds load and play after the first tap, Hammer of the Ancients'
// spirit hammer (mid-fall and impact, slowed down for the screenshots), and Frenzy → Hammer is faster.
// usage: node scripts/v140-shots.mjs [baseUrl] [outDir]   (a dev server or a build opened with ?debug)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5181/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v140";
mkdirSync(out, { recursive: true });
const clips = JSON.parse(readFileSync("src/assets/sfx/sfx.json", "utf8")).clips;
const clipAt = (off) => Object.entries(clips).find(([, [s]]) => Math.abs(s - off) < 0.005)?.[0] ?? `?${off}`;
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  const mp3 = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("request", (r) => { if (/\.mp3(\?|$)/.test(r.url())) mp3.push(r.url().split("/").pop()); });
  await page.addInitScript(() => {
    window.__plays = [];
    const st = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (w, off) { if (off !== undefined) window.__plays.push(off); return st.apply(this, arguments); };
  });
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${base}?debug`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  mp3.length = 0; // count the sprite fetches of the page we play on
  await page.goto(`${base}?debug&select`);
  await page.waitForTimeout(1200);
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
  await page.locator('#heroes .hcls[data-cls="berserker"]').click();
  await page.locator("#hero-name").fill("Bjorn");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1500);
  try { await page.locator("#np-later").click({ timeout: 3000 }); await page.waitForTimeout(300); } catch {}
  // sounds: the sprite is a hashed build file, decoded before any tap
  await page.waitForFunction(() => __ec.sfx.v2 && __ec.sfx.v2.ready, null, { timeout: 15000 }).catch(() => {});
  const snd = await page.evaluate(() => ({ v2: !!__ec.sfx.v2, ready: !!__ec.sfx.v2?.ready }));
  C("the new sound set is on by default and its sprite is loaded and decoded", snd.v2 && snd.ready, JSON.stringify(snd) + " " + mp3.join(","));
  if (!mp3.some((u) => u.includes("?import"))) C("the sprite is a hashed build file (assets/sfx-<hash>.mp3), fetched once", mp3.length === 1 && /^sfx-[\w-]+\.mp3$/.test(mp3[0]), mp3.join(","));
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 24; p.base = { str: 90, dex: 60, vit: 60, ene: 10 };
    p.skills = { bzk_bash: 6, bzk_frenzy: 6, bzk_hammer: 6 };
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_frenzy", "bzk_hammer", null]; p.resource = 150; g.events?.changed?.();
  });
  const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
  const toDummy = () => page.evaluate(() => {
    const g = __ec.game, p = g.player;
    const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.x = d.x - 1.0; p.y = d.y; p.fx = 1; p.fy = 0; p.action = null; p.resource = 150;
  });
  await toDummy();
  await page.waitForTimeout(300);
  // Hammer without Frenzy (also the first real tap: unlocks audio on iOS)
  await page.evaluate(() => { window.__plays.length = 0; __ec.game.player.frenzy.stacks = 0; });
  await tap("#btn-s1");
  await page.waitForTimeout(60);
  const h0 = await page.evaluate(() => ({ dur: __ec.game.player.action?.dur ?? 0, hammers: __ec.game.hammers.length, state: __ec.sfx.state }));
  await page.waitForTimeout(1300);
  const plays = await page.evaluate(() => window.__plays.slice());
  const names = plays.map(clipAt);
  C("after the first tap the audio runs (iOS unlock)", h0.state === "running", h0.state);
  C("Hammer plays the heavy swing and the hammer impact from the new set", names.some((n) => n.startsWith("swing_heavy")) && names.some((n) => n.startsWith("hammer_")), names.join(" "));
  C("Hammer summons a spirit hammer", h0.hammers === 1, JSON.stringify(h0));
  // Frenzy three times, then Hammer
  await toDummy();
  for (let i = 0; i < 3; i++) { await tap("#btn-s0"); await page.waitForTimeout(700); }
  const stacks = await page.evaluate(() => __ec.game.player.frenzy.stacks);
  await page.evaluate(() => { __ec.game.player.resource = 150; });
  await tap("#btn-s1");
  await page.waitForTimeout(60);
  const h1 = await page.evaluate(() => ({ dur: __ec.game.player.action?.type === "swing" ? __ec.game.player.action.dur : 0, fall: __ec.game.hammers.at(-1)?.fall ?? 0 }));
  C("Frenzy, then Hammer: the slam is faster than without Frenzy", stacks >= 2 && h1.dur > 0 && h1.dur < h0.dur * 0.85, JSON.stringify({ stacks, before: h0.dur, after: h1.dur, fall: h1.fall }));
  await page.waitForTimeout(1500);
  // the spirit hammer, slowed right down for the screenshots
  await toDummy();
  await page.evaluate(() => {
    const g = __ec.game;
    g.player.frenzy.stacks = 0;
    if (!window.__slowed) { const u = g.update.bind(g); g.update = (dt, i) => u(dt * window.__slow, i); window.__slowed = true; }
    window.__slow = 0.08;
  });
  await tap("#btn-s1");
  await page.waitForFunction(() => { const h = __ec.game.hammers[0]; return h && h.t >= h.fall * 0.55; }, null, { timeout: 15000 });
  await page.screenshot({ path: `${out}/01-spirit-hammer-falling${sfx}.png` });
  await page.waitForFunction(() => { const h = __ec.game.hammers[0]; return h && h.hitT >= 0 && h.t - h.hitT >= 0.12; }, null, { timeout: 15000 });
  await page.screenshot({ path: `${out}/02-spirit-hammer-impact${sfx}.png` });
  const hit = await page.evaluate(() => { const h = __ec.game.hammers[0]; return { fall: h.fall, hitT: h.hitT }; });
  C("the spirit hammer lands on the swing's hit", Math.abs(hit.hitT - hit.fall) < 0.05, JSON.stringify(hit));
  await page.evaluate(() => (window.__slow = 1));
  console.log(`[${ename}] errors:`, errs.length);
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
