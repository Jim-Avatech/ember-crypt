// v1.43 LIVE check (production, real taps): Settings shows v1.43; a Berserker just
// outside a camp dummy walks in and lands a melee hit. Burst stills + a short clip.
// usage: node scripts/v143-live.mjs [liveUrl] [outDir] [localUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { copyFileSync, mkdirSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v143-live";
const local = process.argv[4] ?? "http://127.0.0.1:5184/ember-crypt/";
mkdirSync(out, { recursive: true });
mkdirSync("/tmp/ecx", { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "berserker"; s.player.name = "Bjorn"; s.player.level = 20;
  s.player.base = { str: 90, dex: 60, vit: 60, ene: 10 };
  s.player.skills = { bzk_bash: 4, bzk_stomp: 4 };
  s.player.slots = ["bzk_bash", "bzk_stomp", null];
  s.player.mainAtk = "bzk_bash";
  s.player.resource = 150;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("great_sword", 20) };
  // single camp dummy is at 9.5, 17.5; stand west, inside the 4-tile chase, outside hit reach
  s.player.x = 4.5; s.player.y = 17.5; s.town = true;
  return JSON.stringify(s);
});
await b0.close();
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
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.42"); });
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(2000);
    C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
    const ann = page.locator(".announce");
    if (await ann.count()) {
      const atxt = await ann.innerText();
      C("What's new card shows v1.43 walk-in notes", /1\.43/.test(atxt) && /walk|reach|melee/i.test(atxt), (atxt.match(/[^\n]*1\.43[^\n]*/) ?? [""])[0]);
      await page.screenshot({ path: `${out}/01-whats-new${sfx}.png` });
      await page.locator("#ann-play").click();
      await page.waitForTimeout(400);
    }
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
    C("Settings shows v1.43 with the walk-in patch note", /1\.43/.test(body) && /walk|reach|melee/i.test(body), (body.match(/[^\n]*1\.43[^\n]*/) ?? [""])[0]);
    await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
    await ctx.close();
  }
  {
    const vdir = `/tmp/v143-live-video-${ename}-${Date.now()}`;
    const ctx = await br.newContext({ ...opts, ...(ename === "chromium" ? { recordVideo: { dir: vdir, size: { width: 852, height: 393 } } } : {}) });
    const page = await ctx.newPage();
    const t0 = Date.now();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate((s) => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", s);
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "1.43");
    }, saveJson);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    await page.waitForTimeout(400);
    // spawn is (19.5, 17.5); the single dummy is (9.5, 17.5) — due west, up-left on screen.
    // Walk ~1.45 s (~6.5 tiles) and stop ~3.5 tiles short, inside the 4-tile chase window.
    await page.mouse.move(220, 260); await page.mouse.down(); await page.mouse.move(150, 190, { steps: 4 });
    await page.waitForTimeout(1450);
    await page.mouse.up();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/02-just-outside${sfx}.png` });
    const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
    marks[`${ename}-attack`] = (Date.now() - t0) / 1000;
    await tap("#btn-attack");
    for (let i = 0; i < 16; i++) await page.screenshot({ path: `/tmp/ecx/v143-live-burst-${ename}-${String(i).padStart(2, "0")}.png` });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/05-after-hit${sfx}.png` });
    C("no page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
    if (ename === "chromium") {
      const f = readdirSync(vdir).find((x) => x.endsWith(".webm"));
      if (f) copyFileSync(`${vdir}/${f}`, `${out}/raw-clip.webm`);
    }
  }
  // pick mid-walk and swing stills from the burst (file size jumps when the character moves / FX appear)
  const bursts = readdirSync("/tmp/ecx").filter((x) => x.startsWith(`v143-live-burst-${ename}-`) && x.endsWith(".png")).sort();
  if (bursts[2]) copyFileSync(`/tmp/ecx/${bursts[2]}`, `${out}/03-closing${sfx}.png`);
  if (bursts[Math.min(8, bursts.length - 1)]) copyFileSync(`/tmp/ecx/${bursts[Math.min(8, bursts.length - 1)]}`, `${out}/04-swing${sfx}.png`);
  await br.close();
}
if (existsSync(`${out}/raw-clip.webm`)) {
  const mp4 = `${out}/close-and-hit-clip.mp4`;
  const r = spawnSync("ffmpeg", ["-y", "-i", `${out}/raw-clip.webm`, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4], { encoding: "utf8" });
  check("ffmpeg wrote close-and-hit-clip.mp4", r.status === 0 && existsSync(mp4), r.status ? (r.stderr || "").slice(-200) : "");
}
writeFileSync(`${out}/marks.json`, JSON.stringify(marks, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
