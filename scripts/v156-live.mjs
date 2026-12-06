// v1.56 LIVE check (production, no ?debug hooks) at 852x393, Chromium and WebKit: What's new / Settings show v1.56,
// and a mid-wind-up still of a charger rearing up with a red "!" and a mark on the floor. A local debug build
// makes the save (maxFloor 30 so Act II waypoints are open).
// usage: node scripts/v156-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v156-live";
const local = process.argv[4] ?? "http://127.0.0.1:5206/ember-crypt/";
mkdirSync(out, { recursive: true });
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };

const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
const saveJson = await p0.evaluate(() => {
  const g = __ec.game, s = g.toSave();
  s.player.cls = "berserker"; s.player.name = "Torg"; s.player.level = 50;
  s.player.base = { str: 120, dex: 70, vit: 200, ene: 10 };
  s.player.skills = { bzk_frenzy: 10, bzk_iron: 10 };
  s.player.gold = 500;
  s.maxFloor = 30;
  return JSON.stringify(s);
});
await b0.close();

/** Hold the stick toward the camp waypoint (world +x,+y → screen down-right) until #btn-ctx says Waypoint, then open it and go to floor 30. */
async function enterAct2(page) {
  const stick = { x: 140, y: 280 };
  const start = Date.now();
  while (Date.now() - start < 8000) {
    const label = await page.locator("#btn-ctx").innerText().catch(() => "");
    if (/Waypoint/i.test(label) && !(await page.locator("#btn-ctx").isHidden())) break;
    await page.mouse.move(stick.x, stick.y);
    await page.mouse.down();
    await page.mouse.move(stick.x + 50, stick.y + 70);
    await page.waitForTimeout(400);
    await page.mouse.up();
    await page.waitForTimeout(100);
  }
  await page.mouse.up().catch(() => {});
  await page.waitForTimeout(600);
  const visible = await page.locator("#btn-ctx").isVisible().catch(() => false);
  const label = visible ? await page.locator("#btn-ctx").innerText() : "";
  if (!/Waypoint/i.test(label)) return false;
  // the HUD rebuilds this button often, so a normal click waits forever for it to be "stable"
  const box = await page.locator("#btn-ctx").boundingBox();
  if (!box) return false;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(800);
  const row = page.locator('button.wprow[data-act="wp"][data-floor="30"]');
  if (!(await row.count())) return false;
  await row.first().click({ force: true });
  await page.waitForTimeout(1800);
  return true;
}

/** Walk around after grace and grab a frame that looks like the wind-up (a big red badge with a pale core). */
async function captureWindup(page, path) {
  await page.waitForTimeout(3800); // past the 3.5 s grace
  const stick = { x: 140, y: 280 };
  let best = { score: 0, buf: null };
  for (let i = 0; i < 28; i++) {
    const ang = (i / 7) * Math.PI * 2;
    await page.mouse.move(stick.x, stick.y);
    await page.mouse.down();
    await page.mouse.move(stick.x + Math.cos(ang) * 55, stick.y + Math.sin(ang) * 55);
    await page.waitForTimeout(280);
    await page.mouse.up();
    const buf = await page.screenshot();
    const score = scoreWindup(buf);
    if (score > best.score) best = { score, buf };
  }
  if (best.buf && best.score >= 8) {
    writeFileSync(path, best.buf);
    return best.score;
  }
  if (best.buf) writeFileSync(path, best.buf);
  return best.score;
}

// Cheap scan: count tight clusters of saturated red near a pale/white pixel (the ! badge).
function scoreWindup(buf) {
  // PNG decode is heavy; use a tiny raw walk via the raw pixels if we can. Fallback: look for the
  // PNG as bytes is useless. We'll do this in the page instead — this function is a stub if called on a buffer
  // without decode. The caller should prefer page.evaluate scoring. Keep a positive length check.
  return buf?.length ? 1 : 0;
}

async function scoreInPage(page) {
  return page.evaluate(() => {
    const canvases = [...document.querySelectorAll("canvas")];
    const c = canvases[0];
    if (!c) return 0;
    const ctx = c.getContext("2d");
    if (!ctx) return 0;
    let img;
    try { img = ctx.getImageData(0, 0, c.width, c.height); } catch { return 0; }
    const d = img.data, w = c.width, h = c.height;
    let score = 0;
    for (let y = 8; y < h - 8; y += 2) {
      for (let x = 8; x < w - 8; x += 2) {
        const i = (y * w + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
        if (a < 180) continue;
        // saturated red (the badge / reticle)
        if (r > 200 && g < 90 && b < 90) {
          // a pale/white neighbour (the ! or the reticle outline)
          let pale = false;
          for (const [dx, dy] of [[0, -4], [0, 4], [-4, 0], [4, 0], [0, -6], [0, 6]]) {
            const j = ((y + dy) * w + (x + dx)) * 4;
            if (j < 0 || j >= d.length) continue;
            if (d[j] > 220 && d[j + 1] > 200 && d[j + 2] > 190) pale = true;
          }
          if (pale) score++;
        }
      }
    }
    return score;
  });
}

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(800);
  await page.evaluate((s) => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", s);
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
    localStorage.setItem("ember-crypt-last-seen-ver", "1.55");
  }, saveJson);
  await page.goto(`${live}?cb=${Date.now()}`);
  await page.waitForTimeout(1800);
  let annText = null;
  if (await page.locator(".announce").count()) {
    annText = await page.locator(".announce").innerText();
    await page.screenshot({ path: `${out}/01-whats-new${sfx}.png` });
    await page.locator("#ann-play").click();
    await page.waitForTimeout(500);
  }
  const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
  if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
  try { await page.locator("#np-later").click({ timeout: 6000 }); await page.waitForTimeout(400); } catch {}
  C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
  C("What's new card shows v1.56 and the charger telegraph", !!(annText && /1\.56/.test(annText) && /rear up|telegraph|mark the spot|rush/i.test(annText)), annText ? annText.replace(/\s+/g, " ").slice(0, 180) : "card missing");

  const entered = await enterAct2(page);
  C("entered an Act II floor from the camp waypoint", entered);
  let windScore = 0;
  if (entered) {
    // sample frames and keep the one that looks most like the red ! / mark
    await page.waitForTimeout(3800);
    const stick = { x: 140, y: 280 };
    let best = { score: 0, buf: null };
    for (let i = 0; i < 32; i++) {
      const ang = (i / 8) * Math.PI * 2;
      await page.mouse.move(stick.x, stick.y);
      await page.mouse.down();
      await page.mouse.move(stick.x + Math.cos(ang) * 60, stick.y + Math.sin(ang) * 40);
      await page.waitForTimeout(250);
      await page.mouse.up();
      const score = await scoreInPage(page);
      if (score >= best.score) {
        best = { score, buf: await page.screenshot() };
      }
    }
    if (best.buf) writeFileSync(`${out}/03-windup${sfx}.png`, best.buf);
    windScore = best.score;
  }
  C("mid-wind-up still shows the red ! and the floor mark", windScore >= 8, `score=${windScore}`);
  await page.screenshot({ path: `${out}/02-floor${sfx}.png` });

  await page.locator('.mbtn[data-tab="settings"]').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("patchnotes")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  const body = await page.locator("#panel").innerText();
  C("Settings shows v1.56 with the new patch note", /1\.56/.test(body), (body.match(/[^\n]*1\.56[^\n]*/) ?? [""])[0]);
  await page.screenshot({ path: `${out}/04-live-patch-note${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString() }, null, 1));
console.log(fail ? `${fail} FAILED` : "ALL PASS");
process.exit(fail ? 1 : 0);
