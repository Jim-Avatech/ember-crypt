// v1.47 LIVE check (production, no ?debug hooks, real taps): Settings and What's new show v1.47;
// a Berserker with Throwing Frenzy in camp. Still + a short clip.
// A local debug build makes the save. Dismiss #ann-play first. Saves do not store position.
// usage: node scripts/v147-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync, rmSync, existsSync, readdirSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v147-live";
const local = process.argv[4] ?? "http://127.0.0.1:5193/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveWithMod = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "berserker"; s.player.name = "Bjorn"; s.player.level = 40;
  s.player.base = { str: 120, dex: 80, vit: 80, ene: 10 };
  s.player.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_stomp: 10 };
  s.player.slots = ["bzk_frenzy", "bzk_stomp", null];
  s.player.mainAtk = "bzk_bash";
  s.player.resource = 150;
  s.player.skillPoints = 80;
  s.player.equip = { ...s.player.equip, main: __ec.items.makeItem("great_sword", 20) };
  s.player.skillMods = { bzk_frenzy: "bzk_frenzy_throw" };
  s.player.modPts = { bzk_frenzy_throw: 1 };
  s.town = true;
  return JSON.stringify(s);
});
await b0.close();

const centre = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const errs = [];
  const boot = async (shotAnn = false) => {
    const ctx = await br.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate((s) => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", s);
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "1.46");
    }, saveWithMod);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    const ann = page.locator(".announce");
    let annText = null;
    if (await ann.count()) {
      annText = await ann.innerText();
      if (shotAnn) await page.screenshot({ path: `${out}/01-whats-new${sfx}.png` });
      await page.locator("#ann-play").click();
      await page.waitForTimeout(500);
    }
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    return { ctx, page, annText };
  };

  {
    const { ctx, page, annText } = await boot(true);
    C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
    C("What's new card shows v1.47", !!(annText && /1\.47/.test(annText) && /Throwing Frenzy/i.test(annText)), annText ? ((annText.match(/[^\n]*1\.47[^\n]*/) ?? [annText.slice(0, 180)])[0]) : "card missing");
    await page.locator('.mbtn[data-tab="settings"]').click();
    await page.waitForTimeout(500);
    await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(200);
    const body = await page.locator("#panel").innerText();
    C("Settings shows v1.47 with the new patch note", /1\.47/.test(body) && /Throwing Frenzy/i.test(body) && /walk/i.test(body), (body.match(/[^\n]*1\.47[^\n]*/) ?? [""])[0]);
    await page.screenshot({ path: `${out}/01-live-patch-note${sfx}.png` });
    await page.locator("#panel-close, .pclose, [data-act='close']").first().click({ timeout: 3000 }).catch(() => page.keyboard.press("Escape"));
    await page.waitForTimeout(400);
    await ctx.close();
  }

  {
    const vdir = `/tmp/v147-live-video-${ename}`;
    rmSync(vdir, { recursive: true, force: true });
    mkdirSync(vdir, { recursive: true });
    const ctx = await br.newContext({ ...opts, ...(ename === "chromium" ? { recordVideo: { dir: vdir, size: { width: 852, height: 393 } } } : {}) });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate((s) => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", s);
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "1.47");
    }, saveWithMod);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
    // Cast Throwing Frenzy in camp (may or may not have a dummy in range from spawn).
    const c0 = await centre(page, "#btn-s0");
    await page.touchscreen.tap(c0.x, c0.y);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/02-live-throw-frenzy${sfx}.png` });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/03-live-throw-frenzy-after${sfx}.png` });
    C("no page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
    if (ename === "chromium") {
      const files = existsSync(vdir) ? readdirSync(vdir).filter((f) => f.endsWith(".webm")) : [];
      if (files[0]) {
        const src = `${vdir}/${files[0]}`;
        const dest = `${out}/02-live-throw-frenzy-clip.mp4`;
        try {
          execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-vf", "scale=1704:786:flags=lanczos", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", dest]);
          console.log("wrote", dest);
        } catch (e) {
          console.log("ffmpeg failed, keeping webm", e.message);
          renameSync(src, `${out}/02-live-throw-frenzy-clip.webm`);
        }
      } else console.log("no video file in", vdir);
    }
  }
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString() }, null, 1));
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
