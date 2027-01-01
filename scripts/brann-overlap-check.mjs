// Brann workshop overlap check: the right column must never cover the backpack / paperdoll / left column.
// Opens Brann fresh (first open), with an item picked, and every workshop sub-screen, plus Inventory, Hilde's shop and the town stash.
// Chromium + WebKit at 852x393 and common phone landscape sizes.
// usage: node scripts/brann-overlap-check.mjs [baseUrl] [outDir]
//   with no baseUrl it serves ./dist itself (build first).
import { chromium, webkit } from "@playwright/test";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const base = process.argv[2] && process.argv[2] !== "-" ? process.argv[2] : null;
const out = process.argv[3] ?? null;
if (out) mkdirSync(out, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".mp3": "audio/mpeg", ".svg": "image/svg+xml" };
let srv = null;
let url = base;
if (!url) {
  const root = "dist";
  srv = createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    let p = normalize(join(root, decodeURIComponent(u.pathname.replace(/^\/ember-crypt\//, ""))));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
    if (!existsSync(p)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream" });
    res.end(readFileSync(p));
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${srv.address().port}/ember-crypt/`;
}
const SIZES = [[852, 393], [844, 390], [932, 430], [896, 414], [740, 360], [667, 375]];
let fail = 0, pass = 0;
const check = (n, ok, i = "") => { if (ok) pass++; else fail++; console.log(ok ? "PASS" : "FAIL", n, i); };

// For each column, how far any visible element of an earlier column reaches into it (clipped overflow ignored).
const scan = () => {
  const pb = document.querySelector(".pbody");
  if (!pb) return { issues: ["no panel"], cols: "" };
  const cols = [...pb.children].filter((e) => e.getBoundingClientRect().width > 0);
  const issues = [];
  const clippedBy = (e, stop) => {
    const b = e.getBoundingClientRect();
    for (let a = e.parentElement; a && a !== stop; a = a.parentElement) {
      const o = getComputedStyle(a);
      if ((o.overflowX !== "visible" || o.overflow !== "visible") && b.right > a.getBoundingClientRect().right + 0.5) return true;
    }
    return false;
  };
  for (let i = 1; i < cols.length; i++) {
    const R = cols[i].getBoundingClientRect();
    let worst = 0, who = "";
    for (let j = 0; j < i; j++) {
      for (const e of [cols[j], ...cols[j].querySelectorAll("*")]) {
        const b = e.getBoundingClientRect();
        if (!b.width || !b.height || getComputedStyle(e).visibility === "hidden") continue;
        if (clippedBy(e, pb)) continue;
        const vert = Math.min(b.bottom, R.bottom) - Math.max(b.top, R.top);
        const ov = b.right - R.left;
        if (vert > 1 && ov > worst + 0.5) { worst = ov; who = String(e.className || e.tagName); }
      }
    }
    if (worst > 0.5) issues.push(`${cols[i].className} covered by ${worst.toFixed(1)}px (${who})`);
  }
  // the backpack grid itself must end before the next column starts
  const bag = pb.querySelector(".bagwrap .grid");
  if (bag && cols.length > 1) {
    const host = cols.find((c) => c.contains(bag));
    const next = cols[cols.indexOf(host) + 1];
    if (next) { const ov = bag.getBoundingClientRect().right - next.getBoundingClientRect().left; if (ov > 0.5) issues.push(`backpack grid runs ${ov.toFixed(1)}px into ${next.className}`); }
  }
  const last = cols[cols.length - 1]?.getBoundingClientRect();
  if (last && last.right > pb.getBoundingClientRect().right + 0.5) issues.push("right column runs past the panel");
  return { issues, cols: cols.map((c) => c.className).join(" | "), view: window.__ec.ui.openTab };
};

const skipDialogs = async (page) => { for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1200 }); } catch {} } };
async function create(page, cls, name) {
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(500); }
  await page.locator(`#heroes .hcls[data-cls="${cls}"]`).click();
  await page.waitForTimeout(300);
  await page.locator("#hero-name").fill(name);
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1800);
  await skipDialogs(page);
}

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const br = await engine.launch();
  for (const [w, h] of SIZES) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
    await ctx.route(/supabase\.co/, (r) => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    const q = (e = "") => `${url}?debug${e}&cb=${Date.now()}`;
    await page.goto(q("&select"));
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
    await page.goto(q("&select"));
    await page.waitForTimeout(1200);
    await create(page, "berserker", "Ember");
    await page.evaluate(() => {
      const g = window.__ec.game; const { makeItem } = window.__ec.items;
      const put = (list, baseId, x, y, qq) => list.push({ item: Object.assign(makeItem(baseId, 22), qq ? { q: qq } : {}), x, y });
      g.player.bag.length = 0;
      put(g.player.bag, "armor", 0, 0, "rare"); put(g.player.bag, "sword", 3, 0, "magic"); put(g.player.bag, "ring", 5, 0, "magic");
      put(g.player.bag, "boots", 6, 2); put(g.player.bag, "amulet", 8, 0, "rare"); put(g.player.bag, "gloves", 0, 4); put(g.player.bag, "helm", 2, 5, "magic");
      g.player.stash.length = 0;
      put(g.player.stash, "great_sword", 7, 5, "rare"); put(g.player.stash, "axe", 0, 0, "magic");
      g.player.level = 70; g.player.gold = 60000; g.mats = { c: 128, s: 38, p: 4 };
      g.events.changed();
    });
    const tag = `[${ename} ${w}x${h}]`;
    const shot = async (n) => { if (out) await page.screenshot({ path: `${out}/${n}-${ename}-${w}x${h}.png` }); };
    const look = async (label, ms = 250) => { await page.waitForTimeout(ms); const s = await page.evaluate(scan); check(`${tag} ${label}: no column overlap`, s.issues.length === 0, s.issues.join("; ") || s.cols); };
    const open = async (tab) => { await page.evaluate((t) => window.__ec.ui.open(t), tab); };
    const tap = async (sel) => { const l = page.locator(sel).first(); if (!(await l.count())) return false; await l.tap({ timeout: 3000 }).catch(() => l.click({ force: true })); await page.waitForTimeout(250); return true; };

    for (const t of ["inv", "shop", "stash"]) { await open(t); await look(t); }
    await page.evaluate(() => window.__ec.ui.close());

    // first open of Brann, measured straight away and after it settles
    await open("craft");
    await look("Brann first open (pick screen)", 30);
    await shot("brann-pick");
    await look("Brann pick screen settled", 700);
    await tap('.pbody-craft .bagwrap .gi');
    await look("Brann pick screen, item selected");
    await tap('[data-act="br-open"]');
    await look("Brann workshop");
    await shot("brann-workshop");
    for (const v of ["add", "temper", "enchant", "mw", "sock", "gems"]) {
      const ok = await tap(`.pbody-craft [data-act="br-sub"][data-v="${v}"]`);
      if (!ok) { check(`${tag} Brann ${v}: reachable`, false); continue; }
      await look(`Brann ${v}`);
      if (v === "temper" || v === "enchant" || v === "add") {
        if (await tap('.pbody-craft [data-act="br-rolls"]')) { await look(`Brann ${v} possible rolls`); await tap('[data-act="br-rolls-back"]'); }
      }
      // back to the workshop grid (Add Affix's back button is br-rolls-back)
      for (const b of ['[data-act="br-work"]', '[data-act="br-rolls-back"]', '[data-act="br-pick"]']) {
        if (await page.locator('.pbody-craft [data-act="br-sub"][data-v="sock"]').count()) break;
        await tap(b);
      }
      if (!(await page.locator('.pbody-craft [data-act="br-sub"][data-v="sock"]').count())) {
        await tap('[data-act="br-open"]');
      }
    }
    // back to the pick screen, then Combine gems from the pick screen
    await tap('[data-act="br-pick"]');
    await look("Brann back on pick screen");
    await open("craft");
    if (await tap('[data-act="br-gems-pick"]')) await look("Brann combine gems from pick");
    // close and reopen: later opens too
    await page.evaluate(() => window.__ec.ui.close());
    await open("craft");
    await look("Brann reopened", 30);
    check(`${tag} no page errors`, errs.length === 0, errs.join(" | "));
    await ctx.close();
  }
  await br.close();
}
srv?.close();
console.log(fail ? `FAILED ${fail} of ${pass + fail}` : `ALL PASS (${pass})`);
process.exit(fail ? 1 : 0);
