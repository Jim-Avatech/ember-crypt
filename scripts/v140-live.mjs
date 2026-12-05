// v1.40 LIVE check (production build, real taps): Settings shows v1.40; the recorded sound sprite loads (hashed build file)
// and plays after the first tap; a levelled Berserker walks to the dummies and casts Hammer of the Ancients (screenshots of
// the spirit hammer falling and landing, plus a clip); the time from the Hammer swing sound to its impact sound is shorter
// after Frenzy stacks (attack speed). Chromium records the clip.
// usage: node scripts/v140-live.mjs [liveUrl] [outDir] [localUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v140-live";
const local = process.argv[4] ?? "http://127.0.0.1:5191/ember-crypt/";
mkdirSync(out, { recursive: true });
const clips = JSON.parse(readFileSync("src/assets/sfx/sfx.json", "utf8")).clips;
const clipAt = (off) => Object.entries(clips).find(([, [s]]) => Math.abs(s - off) < 0.005)?.[0] ?? `?${off}`;
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
// a levelled Berserker save made by the same game code (local build with ?debug)
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const s = __ec.game.toSave();
  s.player.cls = "berserker"; s.player.name = "Bjorn"; s.player.level = 24;
  s.player.base = { str: 90, dex: 60, vit: 60, ene: 10 };
  s.player.skills = { bzk_bash: 4, bzk_frenzy: 8, bzk_cleave: 2, bzk_hammer: 6, bzk_leap: 6, bzk_war_shout: 4, bzk_stomp: 2, bzk_wrath: 5 };
  s.player.skillPoints = 0;
  s.player.slots = ["bzk_frenzy", "bzk_hammer", "bzk_leap"];
  s.player.mainAtk = "bzk_frenzy";
  s.player.resource = 150;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("great_sword", 20) };
  return JSON.stringify(s);
});
await b0.close();
const instrument = () => {
  window.__plays = [];
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (w, off) { if (off !== undefined) window.__plays.push([off, performance.now()]); return st.apply(this, arguments); };
};
const marks = {};
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const errs = [];
  {
    const ctx = await br.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.40"); });
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(2000);
    C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
    const nw = page.locator('#heroes [data-hact="new"]');
    if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
    await page.locator('#heroes .hcls[data-cls="berserker"]').click();
    await page.locator("#hero-name").fill("Bjorn");
    await page.locator('#heroes [data-hact="create"]').click();
    await page.waitForTimeout(1800);
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    await page.locator('.mbtn[data-tab="settings"]').click();
    await page.waitForTimeout(400);
    const body = await page.locator("#panel").innerText();
    C("Settings shows v1.40 with the new patch note", /1\.40/.test(body) && /spirit hammer|sound/i.test(body), (body.match(/[^\n]*1\.40[^\n]*/) ?? [""])[0]);
    await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
    await ctx.close();
  }
  {
    const vdir = `/tmp/v140-live-video-${ename}-${Date.now()}`;
    const ctx = await br.newContext({ ...opts, ...(ename === "chromium" ? { recordVideo: { dir: vdir, size: { width: 852, height: 393 } } } : {}) });
    const page = await ctx.newPage();
    const t0 = Date.now();
    const mp3 = [];
    page.on("response", (r) => { if (/\.mp3(\?|$)/.test(r.url())) mp3.push(`${r.url().split("/").pop()} ${r.status()}`); });
    page.on("pageerror", (e) => errs.push(e.message));
    await page.addInitScript(instrument);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate((s) => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", s);
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "1.40");
    }, saveJson);
    mp3.length = 0;
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    C("the sound sprite loads live as a hashed build file", mp3.length >= 1 && mp3.every((m) => /^sfx-[\w-]+\.mp3 200$/.test(m)), mp3.join(", "));
    const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
    // walk toward the training dummies with the left-hand stick, Leap Attack in
    await page.mouse.move(200, 250); await page.mouse.down(); await page.mouse.move(180, 200, { steps: 3 });
    await page.waitForTimeout(1200);
    await page.mouse.up();
    await page.waitForTimeout(300);
    await tap("#btn-s2");
    await page.waitForTimeout(1600); // let any Frenzy stacks from earlier lapse (none yet) and Fury settle
    // Hammer, no Frenzy: a burst of screenshots through the fall and the impact
    await page.evaluate(() => (window.__plays.length = 0));
    marks[`${ename}-hammer1`] = (Date.now() - t0) / 1000;
    await tap("#btn-s1");
    for (let i = 0; i < 8; i++) await page.screenshot({ path: `/tmp/ecx/live-burst-${ename}-${i}.png` });
    await page.waitForTimeout(600);
    const p1 = await page.evaluate(() => window.__plays.slice());
    const n1 = p1.map(([o]) => clipAt(o));
    C("the Hammer plays the heavy swing and the hammer impact live", n1.some((n) => n.startsWith("swing_heavy")) && n1.some((n) => n.startsWith("hammer_")), n1.join(" "));
    const gap = (ps) => { const s = ps.find(([o]) => clipAt(o).startsWith("swing_heavy")); const h = ps.find(([o]) => clipAt(o).startsWith("hammer_")); return s && h ? (h[1] - s[1]) / 1000 : -1; };
    const g1 = gap(p1);
    // Frenzy x4, then Hammer again
    for (let k = 0; k < 4; k++) { await tap("#btn-s0"); await page.waitForTimeout(550); }
    await page.evaluate(() => (window.__plays.length = 0));
    marks[`${ename}-hammer2`] = (Date.now() - t0) / 1000;
    await tap("#btn-s1");
    await page.waitForTimeout(1200);
    const p2 = await page.evaluate(() => window.__plays.slice());
    const g2 = gap(p2);
    C("Frenzy, then Hammer: swing to impact is quicker than without Frenzy (live)", g1 > 0 && g2 > 0 && g2 < g1 * 0.85, `no Frenzy ${g1.toFixed(3)} s, after Frenzy ${g2.toFixed(3)} s`);
    await page.waitForTimeout(500);
    C("no page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
    if (ename === "chromium") { const f = readdirSync(vdir).find((x) => x.endsWith(".webm")); if (f) copyFileSync(`${vdir}/${f}`, `${out}/raw-clip.webm`); }
  }
  await br.close();
}
writeFileSync(`${out}/marks.json`, JSON.stringify(marks, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
