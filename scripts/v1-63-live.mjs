// v1.63 Season 2 live/preview check + screenshots at 852x393 in Chromium and WebKit.
// Classic (frozen v1.62) at <url>classic/ and Season 2 at <url>: an old save opens in both, Classic shows all six classes, Season 2 shows
// only the Wizard, Berserker and Wildlance (Classic heroes hidden, with a hint and a Classic button), old +skill lines greyed "(no effect)",
// +tier lines, Classic save keys untouched by Season 2, and both service workers side by side (Classic still opens offline).
// usage: node scripts/v1-63-live.mjs [url] [outDir]     (url = the Season 2 root, ending in /)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v163-live";
const isLive = /github\.io/.test(url);
const classic = `${url}classic/`;
mkdirSync(out, { recursive: true });
let fail = 0;
const results = [];
const check = (n, ok, i = "") => { if (!ok) fail++; results.push({ n, ok, i }); console.log(ok ? "PASS" : "FAIL", n, i); };
const q = (base, extra) => `${base}?${extra}&cb=${Date.now()}`;
const CLASSIC_SAVE = /^ember-crypt-(save|stash|last-slot|deleted)/;

async function dismiss(page) {
  try { await page.locator("#np-later").click({ timeout: 2500 }); } catch {}
  try { await page.locator("#ann-play").click({ timeout: 1500 }); } catch {}
}
async function create(page, cls, name) {
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(500); }
  await page.locator(`#heroes .hcls[data-cls="${cls}"]`).click();
  await page.waitForTimeout(300);
  await page.locator("#hero-name").fill(name);
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1800);
  await dismiss(page);
}
const heroNames = (page) => page.evaluate(() => [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((b) => b.textContent));

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" };
  const ctx = await br.newContext({ ...opts, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const shot = (name) => page.screenshot({ path: `${out}/${name}${sfx}.png` });

  if (isLive) {
    await page.goto(q(url, "plain"));
    await page.waitForTimeout(1500);
    C("live Season 2 has no debug hooks without ?debug", await page.evaluate(() => typeof window.__ec === "undefined"));
    await page.goto(q(classic, "plain"));
    await page.waitForTimeout(1500);
    C("live Classic has no debug hooks without ?debug", await page.evaluate(() => typeof window.__ec === "undefined"));
  }

  // ---- an "old" (pre-Season 2) device: an Amazon and a Wizard made in Classic, with a shared-stash item
  await page.goto(q(classic, "debug"));
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
    localStorage.setItem("ember-crypt-last-seen-ver", "1.63");
  });
  await page.goto(q(classic, "debug&select"));
  await page.waitForTimeout(1500);
  const nwc = page.locator('#heroes [data-hact="new"]');
  if (await nwc.count()) { await nwc.first().click(); await page.waitForTimeout(500); }
  const classicClasses = await page.evaluate(() => [...document.querySelectorAll("#heroes .hcls")].map((b) => b.dataset.cls));
  C("Classic: New hero offers all six classes", classicClasses.length === 6, classicClasses.join());
  await shot("01-classic-new-hero-six-classes");
  await create(page, "amazon", "Ama");
  await page.evaluate(() => { const g = window.__ec.game; g.player.level = 24; g.player.gold = 555; g.events.changed(); });
  await page.waitForTimeout(900);
  await page.goto(q(classic, "debug&select"));
  await page.waitForTimeout(1500);
  await create(page, "wizard", "Wiz");
  await page.evaluate(() => {
    const g = window.__ec.game, mk = window.__ec.items.makeItem;
    g.player.level = 31; g.player.gold = 777;
    const old = { ...mk("amulet", 30), uid: 9101, q: "magic", name: "Old Charm", mods: [{ s: "clsk", v: 2, sk: "sorceress" }, { s: "tabsk", v: 1, sk: "wcombat" }, { s: "ml", v: 4 }, { s: "life", v: 20 }] };
    g.player.bag = [{ item: old, x: 0, y: 0 }];
    g.events.changed();
  });
  await page.waitForTimeout(900);
  await page.goto(q(classic, "debug&select"));
  await page.waitForTimeout(1500);
  const classicList = await heroNames(page);
  C("Classic: both heroes listed", classicList.includes("Ama") && classicList.includes("Wiz"), classicList.join());
  await shot("02-classic-hero-list");
  // read the keys from a plain file on the same origin, after Classic's own leave-the-page save has run
  await page.goto(`${url}manifest.webmanifest`);
  const classicKeys = await page.evaluate((re) => Object.fromEntries(Object.keys(localStorage).filter((k) => new RegExp(re).test(k)).map((k) => [k, localStorage.getItem(k)])), CLASSIC_SAVE.source);

  // ---- Season 2 first launch: copies the Wizard (not the Amazon), Classic keys untouched
  await page.goto(q(url, "debug&select"));
  await page.waitForTimeout(1800);
  await dismiss(page);
  const s2 = await page.evaluate(() => ({
    names: [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((b) => b.textContent),
    note: document.querySelector("#heroes .hnote")?.textContent ?? "",
    classicBtn: !!document.querySelector('#heroes [data-hact="classic"]'),
    newText: document.querySelector('#heroes [data-hact="new"]')?.textContent ?? "",
  }));
  C("Season 2: only the Wizard is listed (the Amazon stays in Classic)", s2.names.join() === "Wiz", s2.names.join());
  // (v1.62 in ?debug&select also saves its level 1 Barbarian stand-in, so Classic may hold an extra Barbarian)
  const legacyN = classicList.filter((n) => n !== "Wiz").length;
  C("Season 2: hint counts the Classic heroes", new RegExp(`Your ${legacyN} Barbarian, Amazon or Sorceress hero(es are| is) in Classic`).test(s2.note), s2.note);
  C("Season 2: Classic button beside Dashboard", s2.classicBtn);
  await shot("03-season2-hero-list");
  await page.locator('#heroes [data-hact="new"]').click();
  await page.waitForTimeout(500);
  const s2Classes = await page.evaluate(() => [...document.querySelectorAll("#heroes .hcls")].map((b) => b.dataset.cls));
  C("Season 2: New hero offers only Wizard, Berserker, Wildlance", s2Classes.join() === "wizard,berserker,wildlance", s2Classes.join());
  await shot("04-season2-new-hero-three-classes");
  await page.locator('#heroes [data-hact="back"]').click();
  await page.waitForTimeout(500);
  await page.locator('#heroes .hcard[data-hact="pick"]').first().click();
  await page.waitForTimeout(1500);
  await dismiss(page);
  const wiz = await page.evaluate(() => { const p = window.__ec.game.player; return { name: p.name, cls: p.cls, lvl: p.level, gold: p.gold, bag: p.bag.length }; });
  C("Season 2: the old Wizard save opens (level, gold, bag)", wiz.name === "Wiz" && wiz.cls === "wizard" && wiz.lvl === 31 && wiz.gold === 777 && wiz.bag === 1, JSON.stringify(wiz));

  // old item: greyed "(no effect)" lines; a new +tier item
  await page.evaluate(() => {
    const g = window.__ec.game, mk = window.__ec.items.makeItem;
    const tier = { ...mk("amulet", 30), uid: 9102, q: "magic", name: "Tempered Amulet", mods: [{ s: "tiersk", v: 2, sk: "combat" }, { s: "ll", v: 5 }] };
    g.player.bag.push({ item: tier, x: 2, y: 0 });
    window.__ec.ui.open("inv");
  });
  await page.waitForTimeout(500);
  await page.locator('[data-src="bag"][data-uid="9101"]').click({ force: true });
  await page.waitForTimeout(400);
  const oldTip = await page.evaluate(() => ({ text: (document.querySelector(".cmpsheet")?.textContent ?? document.getElementById("panel")?.textContent ?? "").replace(/\s+/g, " "), inert: document.querySelectorAll(".mod.inert").length, color: getComputedStyle(document.querySelector(".mod.inert") ?? document.body).color }));
  C("old item: Sorceress +skills and mana leech greyed '(no effect)', the Wizard tree line still counts", oldTip.inert === 2 && /\(no effect\)/.test(oldTip.text), JSON.stringify({ inert: oldTip.inert, color: oldTip.color, t: oldTip.text.slice(0, 220) }));
  await shot("05-season2-old-item-no-effect");
  await page.locator('[data-act="cmp-close"]').click({ force: true }).catch(() => {});
  await page.waitForTimeout(200);
  await page.locator('[data-src="bag"][data-uid="9102"]').click({ force: true });
  await page.waitForTimeout(400);
  const tierTip = (await page.evaluate(() => document.querySelector(".cmpsheet")?.textContent ?? document.getElementById("panel")?.textContent ?? "")).replace(/\s+/g, " ");
  C("new item: '+2 to Combat Skills'", /\+2 to Combat Skills/.test(tierTip), tierTip.slice(0, 200));
  await shot("06-season2-tier-item");
  await page.locator(".pclose").click({ force: true }).catch(() => {});
  await page.evaluate(() => { const g = window.__ec.game; g.player.gold = 999; g.events.changed(); });
  await page.waitForTimeout(900);
  const s2keys = await page.evaluate(() => { const n = Number(localStorage.getItem("ember-crypt-s2-last-slot") ?? 1); return { s2: localStorage.getItem(n === 1 ? "ember-crypt-s2-save-v1" : `ember-crypt-s2-save-v1#${n}`), copied: !!localStorage.getItem("ember-crypt-s2-copied") }; });
  C("Season 2 saved to its own key (and marked the copy done)", !!s2keys.s2 && JSON.parse(s2keys.s2).player.gold === 999 && s2keys.copied);
  // telemetry carries season 2 (queued locally; a test device has no nickname, so nothing is sent): level the Wizard up once
  await page.evaluate(() => { const g = window.__ec.game; g.player.xp = 0; g.gainXp(100 * Math.pow(31, 1.9) + 10); });
  await page.waitForTimeout(300);
  const seasonTele = await page.evaluate(() => { const t = window.__ec.tele; const qd = t?.q ?? []; const s2 = qd.filter((e) => e.d?.season === 2); return { queued: qd.length, season2: s2.length, types: [...new Set(s2.map((e) => e.type))].slice(0, 6) }; });
  // (the queue is shared with Classic on this device, so Classic's own events without a season sit in it too)
  C("Season 2 telemetry events carry season 2", seasonTele.season2 > 0, JSON.stringify(seasonTele));
  await page.goto(`${url}manifest.webmanifest`);
  const classicAfter = await page.evaluate((re) => Object.fromEntries(Object.keys(localStorage).filter((k) => new RegExp(re).test(k)).map((k) => [k, localStorage.getItem(k)])), CLASSIC_SAVE.source);
  const same = JSON.stringify(Object.entries(classicKeys).sort()) === JSON.stringify(Object.entries(classicAfter).sort());
  const diff = [...new Set([...Object.keys(classicKeys), ...Object.keys(classicAfter)])].filter((k) => classicKeys[k] !== classicAfter[k]);
  C("every Classic save key is byte-for-byte unchanged after playing Season 2", same, `${Object.keys(classicKeys).length} keys; changed: ${diff.join() || "none"}`);


  // the Classic button goes to Classic, which still has both heroes; the Wizard there kept its Classic gold
  await page.goto(q(url, "debug&select"));
  await page.waitForTimeout(1500);
  await dismiss(page);
  await page.locator('#heroes [data-hact="classic"]').click();
  await page.waitForURL(/\/classic\//, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1800);
  C("Classic button opens /classic/", /\/classic\/$/.test(new URL(page.url()).pathname), page.url());
  await page.goto(q(classic, "debug&select"));
  await page.waitForTimeout(1500);
  const back = await heroNames(page);
  C("Classic still lists both heroes after Season 2", back.includes("Ama") && back.includes("Wiz"), back.join());
  const wizCard = page.locator("#heroes .hcard", { hasText: "Wiz" });
  await wizCard.first().click();
  await page.waitForTimeout(1500);
  await dismiss(page);
  const cw = await page.evaluate(() => { const p = window.__ec.game.player; return { name: p.name, lvl: p.level, gold: p.gold }; });
  C("Classic: the same old Wizard save opens with its Classic gold (777)", cw.name === "Wiz" && cw.lvl === 31 && cw.gold === 777, JSON.stringify(cw));
  await shot("07-classic-old-save-opens");
  await page.locator('.mbtn[data-tab="settings"]').click({ force: true }).catch(() => {});
  await page.waitForTimeout(400);
  const cset = ((await page.locator("#panel").innerText().catch(() => "")) || "").replace(/\s+/g, " ");
  C("Classic is the frozen v1.62 (Settings version)", /1\.62/.test(cset) && !/1\.63/.test(cset), cset.slice(0, 120));
  await page.locator(".pclose").click({ force: true }).catch(() => {});
  C("no page errors (seasons)", errs.filter((e) => !/serviceWorker|service worker|update/i.test(e)).length === 0, errs.join(" | "));
  await ctx.close();

  // ---- service workers side by side; Classic opens offline
  const sctx = await br.newContext({ ...opts, serviceWorkers: "allow" });
  const sp = await sctx.newPage();
  const ready = async (u) => {
    await sp.goto(u);
    await sp.waitForTimeout(1200);
    await sp.evaluate(() => navigator.serviceWorker?.ready.then(() => true)).catch(() => false);
    await sp.waitForTimeout(800);
    await sp.goto(u);
    await sp.waitForTimeout(1500);
  };
  await ready(classic);
  await ready(url);
  await ready(classic);
  const swState = await sp.evaluate(async () => ({
    scopes: navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort() : [],
    caches: self.caches ? (await caches.keys()).sort() : [],
    controller: navigator.serviceWorker?.controller?.scriptURL ?? null,
  }));
  const swOk = swState.scopes.length === 2 && swState.scopes.some((s) => /\/classic\/$/.test(s));
  C("two service workers: Season 2 at the root, Classic at /classic/ (Classic page controlled by Classic's)", swOk && /\/classic\/sw\.js$/.test(swState.controller ?? ""), JSON.stringify(swState));
  C("caches: Season 2 v100 and Classic's own both kept", swState.caches.includes("ember-crypt-shell-v100") && swState.caches.includes("ember-crypt-classic-shell-v1"), swState.caches.join());
  await sctx.setOffline(true);
  let offClassic = null, offS2 = null;
  try {
    await sp.goto(classic, { timeout: 15000 });
    await sp.waitForTimeout(2500);
    offClassic = await sp.evaluate(() => ({ boot: !!document.querySelector("canvas"), heroes: !!document.getElementById("heroes"), err: document.getElementById("boot")?.className ?? "" }));
  } catch (e) { offClassic = { error: String(e).slice(0, 120) }; }
  await sp.screenshot({ path: `${out}/08-classic-offline${sfx}.png` });
  try {
    await sp.goto(url, { timeout: 15000 });
    await sp.waitForTimeout(2500);
    offS2 = await sp.evaluate(() => ({ boot: !!document.querySelector("canvas"), heroes: !!document.getElementById("heroes"), err: document.getElementById("boot")?.className ?? "" }));
  } catch (e) { offS2 = { error: String(e).slice(0, 120) }; }
  await sp.screenshot({ path: `${out}/09-season2-offline${sfx}.png` });
  const soft = ename === "webkit" && !swOk; // Playwright's WebKit may not run service workers
  const offOk = (o) => o && o.boot && o.err !== "err";
  if (soft) console.log(`NOTE [${ename}] service workers did not register in this engine; offline checks skipped`, JSON.stringify(swState));
  else {
    C("offline: Classic still opens", offOk(offClassic), JSON.stringify(offClassic));
    C("offline: Season 2 opens", offOk(offS2), JSON.stringify(offS2));
  }
  await sctx.setOffline(false);
  await sctx.close();
  await br.close();
}

writeFileSync(`${out}/results.json`, JSON.stringify({ fail, results }, null, 2));
console.log(fail ? `FAILED ${fail}` : "ALL PASS", out);
process.exit(fail ? 1 : 0);
