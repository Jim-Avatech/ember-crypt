// art/polearm-mocks only: 852x393 shots of Glaive and Halberd variants A/B, in hand and as bag icons.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.argv[2] ?? "http://127.0.0.1:5261/ember-crypt/";
const out = process.argv[3] ?? "/workspace/side-projects/ember-crypt/screenshots/polearm-mocks";
mkdirSync(out, { recursive: true });

const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: "block" });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e.message)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });

await page.goto(`${url}?debug&select&cb=${Date.now()}`);
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  localStorage.setItem("ember-crypt-last-seen-ver", "1.59");
});
await page.goto(`${url}?debug&select&cb=${Date.now()}`);
await page.waitForTimeout(1200);
const nw = page.locator('#heroes [data-hact="new"]');
if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(300); }
await page.locator('#heroes .hcls[data-cls="wildlance"]').click();
await page.waitForTimeout(200);
await page.locator("#hero-name").fill("Kaya");
await page.locator('#heroes [data-hact="create"]').click();
await page.waitForTimeout(1500);
try { await page.locator("#np-later").click({ timeout: 2500 }); } catch {}
try { await page.locator("#ann-play").click({ timeout: 1200 }); } catch {}

await page.evaluate(() => {
  const g = window.__ec.game, p = g.player;
  p.level = 20;
  p.base = { str: 90, dex: 70, vit: 60, ene: 10 };
  p.hp = 999;
});
await page.waitForTimeout(400);

async function poseAndZoom() {
  await page.evaluate(() => {
    const g = window.__ec.game, p = g.player, r = window.__ec.renderer;
    p.moving = false;
    p.fx = 1;
    p.fy = -1;
    p.action = { type: "swing", skill: "basic", t: 0.54, dur: 1, hitAt: [1], hands: [0], hitsDone: 1, target: null };
    const sx = r.cx(p.x, p.y);
    const sy = r.cy(p.x, p.y) - 22 * r.ascale;
    const c = r.canvas;
    c.style.imageRendering = "pixelated";
    c.style.transformOrigin = `${sx}px ${sy}px`;
    c.style.transform = "scale(3.5)";
    c.style.zIndex = "5";
    for (const el of document.querySelectorAll("#hud, #pad, #skills, .mbar, #minimap, #buffs, #toast, #announce, #np, .pmenu, #inv, #char, #bag, #paper")) {
      el.style.visibility = "hidden";
    }
    let n = c.parentElement;
    while (n && n !== document.body) {
      n.style.overflow = "visible";
      n = n.parentElement;
    }
  });
  await page.waitForTimeout(120);
}

async function resetView() {
  await page.evaluate(() => {
    const g = window.__ec.game, p = g.player, r = window.__ec.renderer;
    p.action = null;
    const c = r.canvas;
    c.style.transform = "";
    c.style.transformOrigin = "";
    c.style.zIndex = "";
    for (const el of document.querySelectorAll("#hud, #pad, #skills, .mbar, #minimap, #buffs, #toast, #announce, #np, .pmenu, #inv, #char, #bag, #paper")) {
      el.style.visibility = "";
    }
  });
}

async function show(weapon, variant, label, title) {
  await page.evaluate(({ weapon, variant }) => {
    window.__polearmVariant = variant;
    const g = window.__ec.game, p = g.player;
    p.equip.main = { uid: 9100 + (weapon === "halberd" ? 2 : 0) + (variant === "B" ? 1 : 0), baseId: weapon, ilvl: 24 };
    p.equip.off = null;
    p.action = null;
  }, { weapon, variant });
  await poseAndZoom();
  await page.screenshot({ path: `${out}/${label}-in-hand.png` });
  await resetView();

  const inv = page.locator('.mbtn[data-tab="inv"]');
  if (await inv.count()) await inv.click({ force: true });
  await page.waitForTimeout(350);
  const dataUrl = await page.evaluate(() => {
    const img = document.querySelector('[data-eq="main"] img, .eqi[data-eq="main"] img, #paper img, .eqslot img');
    return img ? img.src : "";
  });
  if (!dataUrl) errs.push(`no icon url for ${label}`);
  await page.evaluate(({ dataUrl, title }) => {
    document.getElementById("polearm-icon-studio")?.remove();
    const d = document.createElement("div");
    d.id = "polearm-icon-studio";
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#16110d;display:flex;align-items:center;justify-content:center;gap:40px;font-family:Georgia,'Times New Roman',serif;color:#e8dcc8;";
    d.innerHTML = `<img src="${dataUrl}" alt="" style="height:300px;width:auto;image-rendering:pixelated;background:#2a2118;padding:12px;border:1px solid #5a4a38;"/>`
      + `<div style="font-size:22px;letter-spacing:0.04em">${title}</div>`;
    document.body.appendChild(d);
  }, { dataUrl, title });
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${out}/${label}-icon.png` });
  await page.evaluate(() => document.getElementById("polearm-icon-studio")?.remove());
  await page.locator(".pclose").click().catch(() => {});
  await page.waitForTimeout(150);
}

await show("glaive", "A", "glaive-A", "Glaive A");
await show("glaive", "B", "glaive-B", "Glaive B");
await show("halberd", "A", "halberd-A", "Halberd A");
await show("halberd", "B", "halberd-B", "Halberd B");

writeFileSync(`${out}/notes.json`, JSON.stringify({
  at: new Date().toISOString(),
  url,
  errs,
  variants: {
    "glaive-A": "Sleek long naginata: thin light shaft and a long curved single-edge blade.",
    "glaive-B": "Still sleek and fast, a slightly shorter hooked fauchard with a slim belly (not an axe).",
    "halberd-A": "Heavy classic halberd: thick dark shaft, long top spike, side axe and rear beak.",
    "halberd-B": "Heavier war-halberd: thicker shaft, shorter spike, a broader axe and a deeper hook.",
  },
}, null, 2));
console.log("errs", errs);
console.log("wrote", out);
await ctx.close();
await br.close();
