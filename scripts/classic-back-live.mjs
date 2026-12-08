// Classic back-button check (live or preview) at 852x393 in Chromium and WebKit.
// Classic (/classic/): "Season 2 ›" shows beside Dashboard on the hero list (and on the empty New hero screen), it opens Season 2 (/),
// saves are untouched, Classic still works offline, Classic's worker cache is classic-shell-v2.
// usage: node scripts/classic-back-live.mjs [url ending /ember-crypt/] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/classic-back-button";
const classic = `${url}classic/`;
mkdirSync(out, { recursive: true });
let fail = 0;
const results = [];
const check = (n, ok, i = "") => { if (!ok) fail++; results.push({ n, ok, i }); console.log(ok ? "PASS" : "FAIL", n, i); };
const q = (base, extra) => `${base}?${extra}&cb=${Date.now()}`;
const SAVE = /^ember-crypt-(s2-)?(save|stash|last-slot|deleted|copied)/;

async function create(page, cls, name) {
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(500); }
  await page.locator(`#heroes .hcls[data-cls="${cls}"]`).click();
  await page.waitForTimeout(300);
  await page.locator("#hero-name").fill(name);
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1800);
  for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1500 }); } catch {} }
}
const keys = (page) => page.evaluate((re) => Object.fromEntries(Object.keys(localStorage).filter((k) => new RegExp(re).test(k)).map((k) => [k, localStorage.getItem(k)])), SAVE.source);

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" };
  const ctx = await br.newContext({ ...opts, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const shot = (name) => page.screenshot({ path: `${out}/${name}${sfx}.png` });

  // an empty device: Classic's New hero screen has the button too
  await page.goto(q(classic, "debug"));
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", '{"tutorialSeen":true}'); localStorage.setItem("ember-crypt-last-seen-ver", "1.63"); });
  await page.goto(q(classic, "debug&select"));
  await page.waitForTimeout(1500);
  const emptyBtn = await page.evaluate(() => { const b = document.querySelector('#heroes [data-hact="season2"]'); return b ? { text: b.textContent, title: document.querySelector("#heroes .htitle")?.textContent } : null; });
  await shot("02-classic-new-hero-empty-season2-button");
  // old-style device: an Amazon (Classic class) and a Wizard
  await create(page, "amazon", "Ama");
  await page.evaluate(() => { const g = window.__ec.game; g.player.level = 24; g.player.gold = 555; g.events.changed(); });
  await page.waitForTimeout(800);
  await page.goto(q(classic, "debug&select"));
  await page.waitForTimeout(1500);
  await create(page, "wizard", "Wiz");
  await page.goto(q(classic, "debug&select"));
  await page.waitForTimeout(1500);
  const btn = await page.evaluate(() => {
    const b = document.querySelector('#heroes [data-hact="season2"]');
    const d = document.querySelector('#heroes [data-hact="dash"]');
    if (!b || !d) return null;
    const rb = b.getBoundingClientRect(), rd = d.getBoundingClientRect();
    return { text: b.textContent.replace(/\s+/g, " ").trim(), cls: b.className, rightOfDash: rb.left >= rd.right - 1, sameRow: Math.abs(rb.top - rd.top) < 4, w: Math.round(rb.width), h: Math.round(rb.height) };
  });
  C("Classic hero list: a 'Season 2 ›' button beside (right of) Dashboard", !!btn && /^Season 2 ›$/.test(btn.text) && btn.rightOfDash && btn.sameRow && /gbtn/.test(btn.cls), JSON.stringify(btn));
  C("Classic empty New hero screen: the button is there too", !!emptyBtn && /Season 2/.test(emptyBtn.text), JSON.stringify(emptyBtn));
  await shot("01-classic-hero-list-season2-button");
  const before = await keys(page);
  await page.locator('#heroes [data-hact="season2"]').click();
  await page.waitForURL((u) => u.pathname === new URL(url).pathname, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(2000);
  for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1500 }); } catch {} }
  const landed = new URL(page.url()).pathname;
  const s2 = await page.evaluate(() => ({ heroes: [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((x) => x.textContent), classicBtn: !!document.querySelector('#heroes [data-hact="classic"]') }));
  C("'Season 2 ›' opens Season 2 (the root)", landed === new URL(url).pathname, page.url());
  C("Season 2 shows the copied Wizard and its Classic button", s2.heroes.includes("Wiz") && !s2.heroes.includes("Ama") && s2.classicBtn, JSON.stringify(s2));
  await shot("03-season2-after-button");
  await page.goto(`${url}manifest.webmanifest`);
  const after = await keys(page);
  // the hero behind the select may save itself when the page is left (normal autosave), which only moves its savedAt forward:
  // compare everything else, and report savedAt
  const savedAtOnly = [];
  for (const k of Object.keys(before)) if (before[k] !== after[k]) {
    const strip = (v) => { try { const d = JSON.parse(v); const at = d.savedAt; delete d.savedAt; return { at, body: JSON.stringify(d) }; } catch { return { at: null, body: v }; } };
    const a = strip(before[k]), b = strip(after[k] ?? "");
    if (a.body === b.body) { savedAtOnly.push(`${k} savedAt ${a.at} -> ${b.at}`); before[k] = after[k]; }
  }
  for (const k of Object.keys(before)) if (before[k] !== after[k]) {
    const strip = (v) => { try { const d = JSON.parse(v); const at = d.savedAt; delete d.savedAt; return { at, body: JSON.stringify(d) }; } catch { return { at: null, body: v }; } };
    const a = strip(before[k]), b = strip(after[k] ?? "");
    console.log(`   diff ${k}: same except savedAt = ${a.body === b.body}; savedAt ${a.at} -> ${b.at}`);
    if (a.body === b.body) before[k] = after[k];
  }
  const changedClassic = Object.keys(before).filter((k) => !k.startsWith("ember-crypt-s2-") && before[k] !== after[k]);
  const lostClassic = Object.keys(before).filter((k) => !(k in after));
  C("Classic saves untouched by going to Season 2", changedClassic.length === 0 && lostClassic.length === 0, `classic keys ${Object.keys(before).filter((k) => !k.startsWith("ember-crypt-s2-")).length}; changed ${changedClassic.join() || "none"}; lost ${lostClassic.join() || "none"}${savedAtOnly.length ? "; only the save time moved: " + savedAtOnly.join() : ""}`);
  // and back to Classic through Season 2's button, heroes still there
  await page.locator('#heroes [data-hact="classic"]').click().catch(() => {});
  await page.waitForTimeout(3500);
  await page.goto(q(classic, "debug&select"));
  await page.waitForTimeout(1500);
  const back = await page.evaluate(() => [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((x) => x.textContent));
  C("back in Classic: both heroes still listed", back.includes("Ama") && back.includes("Wiz"), back.join());
  await shot("04-classic-again-heroes-kept");
  C("no page errors", errs.filter((e) => !/update|service ?worker/i.test(e)).length === 0, errs.join(" | "));
  await ctx.close();

  // service workers: Classic v2, offline
  const sctx = await br.newContext({ ...opts, serviceWorkers: "allow" });
  const sp = await sctx.newPage();
  for (const u of [url, classic, url, classic]) { await sp.goto(u); await sp.waitForTimeout(1200); await sp.evaluate(() => navigator.serviceWorker?.ready.then(() => true)).catch(() => {}); await sp.waitForTimeout(800); }
  const swState = await sp.evaluate(async () => ({ scopes: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort(), caches: (await caches.keys()).sort(), controller: navigator.serviceWorker.controller?.scriptURL ?? null }));
  C("Classic's worker cache is classic-shell-v2 (old classic-shell-v1 gone); Season 2's v100 kept", swState.caches.includes("ember-crypt-classic-shell-v2") && !swState.caches.includes("ember-crypt-classic-shell-v1") && swState.caches.includes("ember-crypt-shell-v100"), JSON.stringify(swState));
  await sctx.setOffline(true);
  let off = null;
  try {
    await sp.goto(classic, { timeout: 15000 });
    await sp.waitForTimeout(2500);
    off = await sp.evaluate(() => ({ canvas: !!document.querySelector("canvas"), btn: !!document.querySelector('#heroes [data-hact="season2"]'), scripts: [...document.querySelectorAll("script[src]")].map((s) => new URL(s.src).pathname).join() }));
  } catch (e) { off = { error: String(e).slice(0, 120) }; }
  C("offline: Classic still opens, with the Season 2 button", !!off?.canvas && /\/classic\//.test(off.scripts ?? "") && off.btn, JSON.stringify(off));
  await sp.screenshot({ path: `${out}/05-classic-offline${sfx}.png` });
  await sctx.setOffline(false);
  await sctx.close();
  await br.close();
}
writeFileSync(`${out}/results.json`, JSON.stringify({ fail, results }, null, 2));
console.log(fail ? `FAILED ${fail}` : "ALL PASS", out);
process.exit(fail ? 1 : 0);
