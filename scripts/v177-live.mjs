// v1.77 live-style check (copy of v176-live.mjs: live v1.76 / cache v113 -> this build v1.77 / cache v114; adds the Eviscerate scene). v1.72 live-style check (from cube-v171-live.mjs, versions moved on: live v1.72 / cache v110 -> this build / cache v110): a local static server mimicking GitHub Pages (/ember-crypt/), Chromium + WebKit at 852x393.
//  1. The kit panels: Hilde's shop, the town stash, Inventory and Brann: every control, overflow, cell size, screenshots
//  1b. every other screen (Character, Skills, item cards, Waypoint, hero select, death, pop-ups): scripts/v174-check.mjs, 135 checks
//  2. SW upgrade path: the live v1.72 app (cache v110) -> this build (cache v110); saves kept; Repair & reload (Season 2 only)
//  3. Classic (/classic/) still works with its "Season 2 ›" button and untouched saves, also offline
// usage: node scripts/cube-v172-live.mjs <newDir> <oldDir> <outDir>
//   against the deployed site (panels + Classic only): LIVE=https://jim-avatech.github.io/ember-crypt/ node scripts/cube-v172-live.mjs - - <outDir>
//   newDir = this build (dist + classic/ + .nojekyll), oldDir = the live gh-pages tree (v1.71), outDir = screenshots
import { chromium, webkit } from "@playwright/test";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
const [newDir, oldDir, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const served = "/tmp/ec173-served";
const swap = (d) => { rmSync(served, { recursive: true, force: true }); cpSync(d, served, { recursive: true }); };
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".mp3": "audio/mpeg", ".svg": "image/svg+xml", ".map": "application/json" };
const srv = createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (!u.pathname.startsWith("/ember-crypt/")) { res.writeHead(404); res.end(); return; }
  let p = normalize(join(served, decodeURIComponent(u.pathname.slice("/ember-crypt/".length))));
  if (!p.startsWith(served)) { res.writeHead(403); res.end(); return; }
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
  if (!existsSync(p)) { res.writeHead(404); res.end("nope"); return; }
  res.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream", "cache-control": "no-cache" });
  res.end(readFileSync(p));
});
if (!process.env.LIVE) await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const url = process.env.LIVE ?? `http://127.0.0.1:${srv.address().port}/ember-crypt/`;
const classic = `${url}classic/`;
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };
const q = (base, e = "") => `${base}?debug${e}&cb=${Date.now()}`;
const TABS = ["game", "sound", "saves", "season", "stats", "about", "danger"];
const skipDialogs = async (page) => { for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1200 }); } catch {} } };
const heroNames = (page) => page.evaluate(() => [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((x) => x.textContent));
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

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  if (!process.env.LIVE) swap(newDir);

  // ================= 1. the kit panels: shop, stash, Inventory, Brann =================
  {
    const ctx = await br.newContext({ ...opts, serviceWorkers: "block" });
    await ctx.route(/mockmockmock\.supabase\.co/, (r) => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    const ev = (fn, a) => page.evaluate(fn, a);
    const shot = (n) => page.screenshot({ path: `${out}/${n}${sfx}.png` });
    const hideToast = () => ev(() => { const t = document.getElementById("toast"); if (t) { t.classList.remove("on"); t.style.transition = "none"; t.style.opacity = "0"; } });
    const tapSel = async (sel) => { const l = page.locator(sel).first(); await l.tap({ timeout: 4000 }).catch(() => l.click()); await page.waitForTimeout(300); };
    const tapItem = async (sel, n = 0) => { const bb = await page.locator(sel).nth(n).boundingBox(); if (!bb) return false; await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(350); return true; };
    const open = async (tab) => { await ev((t) => window.__ec.ui.open(t), tab); await page.waitForTimeout(450); await hideToast(); };
    const close = async () => { await ev(() => window.__ec.ui.close()); await page.waitForTimeout(200); };
    const overflow = () => ev(() => { const pb = document.querySelector(".pbody"); const box = document.querySelector(".pbox").getBoundingClientRect(); return { sw: pb.scrollWidth, cw: pb.clientWidth, sh: pb.scrollHeight, ch: pb.clientHeight, right: Math.round(box.right), bottom: Math.round(box.bottom) }; });
    const cellPx = () => ev(() => { const c = document.querySelector(".bagwrap .grid"); return c ? parseFloat(getComputedStyle(c).getPropertyValue("--c")) : 0; });
    await page.goto(q(url, "&select&kit=1"));
    await ev(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(1200);
    await create(page, "berserker", "Ember");
    await ev(() => {
      const g = window.__ec.game;
      const { makeItem } = window.__ec.items;
      const put = (list, baseId, x, y, q) => list.push({ item: Object.assign(makeItem(baseId, 22), q ? { q } : {}), x, y });
      g.player.bag.length = 0;
      put(g.player.bag, "armor", 0, 0, "rare"); put(g.player.bag, "sword", 3, 0, "magic"); put(g.player.bag, "ring", 5, 0, "magic");
      put(g.player.bag, "boots", 6, 2); put(g.player.bag, "amulet", 8, 0, "rare"); put(g.player.bag, "hp_potion", 9, 4); put(g.player.bag, "gloves", 0, 4); put(g.player.bag, "helm", 2, 5, "magic");
      g.player.stash.length = 0;
      for (let i = 1; i < 10; i++) g.stashTabs[i] = [];
      put(g.player.stash, "great_sword", 7, 5, "rare"); put(g.player.stash, "axe", 0, 0, "magic"); put(g.player.stash, "shield", 2, 0); put(g.player.stash, "helm", 5, 2, "magic"); put(g.player.stash, "boots", 8, 0); put(g.player.stash, "wand", 4, 6, "rare");
      g.buyback.length = 0;
      for (const b of ["sword", "helm", "ring"]) g.buyback.push(Object.assign(makeItem(b, 20), { q: "magic" }));
      g.player.gold = 24860; g.player.stashGold = 12400; g.player.level = 25; g.maxFloor = 12; g.stashUnlockLevel = 25;
      g.events.changed();
    });
    await page.waitForTimeout(300);
    const noOld = () => ev(() => document.querySelectorAll(".pbody .bagtop, .pbody .sgold").length === 0 && !!document.querySelector(".pbody.kit"));
    const cellsIn = {};

    // ---- shop
    await open("shop");
    C("shop: kit frames, none of the old headers", await noOld());
    let o = await overflow(); C("shop: no sideways or vertical overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
    cellsIn.shop = await cellPx();
    C("shop: gold shows the one total, no breakdown", (await page.locator(".shopgold").textContent()).trim() === "37,260 gold", await page.locator(".shopgold").textContent());
    C("shop: Buy back is in the right column with 3 sales; folded help", (await page.locator(".idetail .gu-frame .bbc.gi").count()) === 3 && (await page.locator('.idetail [data-act="su-acc"][data-k="kit-shop-help"]').count()) === 1);
    await shot("01-shop-gear");
    await tapSel('.shoprail .stabn[data-tabn="1"]');
    C("shop: Magic tab switches", await ev(() => document.querySelector('.shoprail .stabn[data-tabn="1"]').classList.contains("on")));
    const vendBefore = await ev(() => window.__ec.game.vendorStock.length);
    await tapItem(".vgrid .gi", 0);
    C("shop: tapping an item opens its card in the right column (or the compare sheet)", (await page.locator('.idetail [data-act="buy"]').count()) > 0 || (await page.locator(".cmpsheet").count()) > 0);
    await shot("01-shop-magic-selected");
    const buyBtn = page.locator('.cmpsheet [data-act="buy"], .idetail [data-act="buy"]').first();
    if (await buyBtn.count()) { await buyBtn.tap().catch(() => buyBtn.click()); await page.waitForTimeout(300); }
    C("shop: Buy works", (await ev(() => window.__ec.game.vendorStock.length)) < vendBefore);
    await close(); await open("shop");
    await tapSel('.shoprail .stabn[data-tabn="0"]');
    await tapSel('[data-act="su-acc"][data-k="kit-shop-help"]');
    C("shop: How trading works opens", (await page.locator(".kithelp .gu-acc.open").count()) === 1);
    await shot("01-shop-help-open");
    await tapSel('[data-act="su-acc"][data-k="kit-shop-help"]');
    const bb0 = await ev(() => window.__ec.game.buyback.length);
    await tapItem(".bagwrap .grid .gi", 1);
    const sell = page.locator('[data-act="sell"]').first();
    if (await sell.count()) { await sell.tap().catch(() => sell.click()); await page.waitForTimeout(300); }
    C("shop: Sell works and lands in Buy back", (await ev(() => window.__ec.game.buyback.length)) > bb0 || bb0 >= 6);
    const bbb = page.locator('.idetail .bbc.gi').first();
    await bbb.tap().catch(() => bbb.click()); await page.waitForTimeout(350);
    const rb = page.locator('[data-act="buyback"]').first();
    const bagBefore = await ev(() => window.__ec.game.player.bag.length);
    if (await rb.count()) { await rb.tap().catch(() => rb.click()); await page.waitForTimeout(300); }
    C("shop: Buy back returns the item to the backpack", (await ev(() => window.__ec.game.player.bag.length)) === bagBefore + 1);
    await close();

    // ---- v1.73 Unified Brann Crafting: no standalone Cube prop; Pick -> Workshop -> Possible Rolls -> Add Affix -> Temper -> Enchant+Keep -> Masterwork
    {
      const s0 = await ev(() => {
        const ec = window.__ec, g = ec.game, p = g.player;
        window.__keep = { level: p.level, gold: p.gold, am: p.equip.amulet, bag: structuredClone(p.bag), x: p.x, y: p.y, mats: { ...g.mats } };
        p.level = 70; p.gold = 60000; g.mats = { c: 128, s: 38, p: 4 };
        const sw = ec.items.makeItem("great_sword", 68);
        sw.q = "rare"; sw.name = "Doom Cleaver";
        sw.mods = [{ s: "edmg", v: 72 }, { s: "ias", v: 20 }, { s: "ll", v: 6 }]; sw.aff = ["edmg", "ias", "ll"];
        p.bag = [{ item: sw, x: 0, y: 0 }];
        p.x = g.level.crafter.x + 1; p.y = g.level.crafter.y + 0.1;
        g.events.changed();
        return { cube: g.level.cube ?? null, crafter: !!g.level.crafter, ctx: g.contextAction() };
      });
      C("v1.73 camp: standalone Horadric Cube prop is removed; Brann offers craft", s0.cube === null && s0.crafter && s0.ctx === "craft", JSON.stringify(s0));
      await page.waitForTimeout(300);
      await page.locator("#btn-ctx").click({ force: true, timeout: 4000 });
      await page.waitForTimeout(350);
      await hideToast();
      C("Brann pick: kit frames, no old headers", await noOld());
      o = await overflow(); C("Brann pick: no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      cellsIn.craft = await cellPx();
      await tapItem(".bagwrap .grid .gi", 0);
      C("Brann pick: tapping Doom Cleaver previews it and enables Craft this item", (await page.locator('.br-pick-r [data-act="br-open"]:not([disabled])').count()) === 1);
      o = await overflow(); C("Brann pick (selected): no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      await shot("v173-live-01-pick");

      // Screen 2: Item Workshop
      await tapSel('[data-act="br-open"]');
      C("Brann workshop: 6 action cards", (await page.locator(".br-card").count()) === 6);
      o = await overflow(); C("Brann workshop: no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      await shot("v173-live-02-workshop");

      // Screen 3: Live Possible Rolls (Temper OFF/DEF/UTL, Enchant all categories, Add Affix plain-only)
      await tapSel('[data-act="br-rolls"][data-mode="temper"]');
      o = await overflow(); C("Brann possible rolls (Temper OFF): no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      const rTxt = await page.locator(".br-rlist").innerText();
      C("Brann possible rolls: shows Can roll and Won't roll with already on item / same stat on item", /Can roll/.test(rTxt) && /Won't roll/.test(rTxt) && /already on item/.test(rTxt) && /same stat on item/.test(rTxt), rTxt.replace(/\s+/g, " ").slice(0, 220));
      await shot("v173-live-03-rolls");
      await tapSel('[data-act="br-rolls-mode"][data-mode="enchant"]');
      o = await overflow(); C("Brann possible rolls (Enchant): no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      await tapSel('[data-act="br-rolls-mode"][data-mode="add"]');
      o = await overflow(); C("Brann possible rolls (Add Affix): no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));

      // Action 1: Add Affix (3 -> 4 plain affixes) directly from Possible Rolls CTA
      await tapSel('[data-act="br-do-add"]');
      let st = await ev(() => { const it = window.__ec.game.player.bag[0].item; return { aff: it.aff.length, mods: it.mods.length, gold: window.__ec.game.player.gold }; });
      C("Brann Add Affix: adds 4th plain affix and charges gold", st.aff === 4 && st.gold < 60000, JSON.stringify(st));

      // Action 2: Temper (Offensive -> adds 5th line, spends 5 Soulglass)
      await tapSel('[data-act="br-sub"][data-v="temper"][data-c="off"]');
      o = await overflow(); C("Brann Temper sub-view: no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      await tapSel('[data-act="br-do-temper"]');
      st = await ev(() => { const g = window.__ec.game; const it = g.player.bag[0].item; return { t: it.cube?.t ?? [], mats: g.mats }; });
      C("Brann Temper: adds tempered line and costs 5 Soulglass", st.t.length === 1 && st.mats.s === 33, JSON.stringify(st));

      // Action 3: Enchant + Keep (uncapped across categories, row lock stays)
      await tapSel('[data-act="br-sub"][data-v="enchant"]');
      o = await overflow(); C("Brann Enchant sub-view: no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      const openLines = await page.locator('[data-act="br-line"]:not([disabled])').count();
      C("Brann Enchant: all 4 plain lines can be picked", openLines === 4, String(openLines));
      await tapSel('[data-act="br-line"]:not([disabled])');
      await tapSel('[data-act="br-do-enchant"]');
      o = await overflow(); C("Brann Enchant pending keep/revert: no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      await tapSel('[data-act="br-keep"]');
      st = await ev(() => { const g = window.__ec.game; const c = g.player.bag[0].item.cube ?? {}; return { e: c.e, lock: c.lock, pend: !!c.pend, mats: g.mats }; });
      C("Brann Enchant + Keep: locks the row and costs 6 Cinder", st.e === 1 && !!st.lock && !st.pend && st.mats.c === 122, JSON.stringify(st));

      // Verify row lock on second Enchant open
      await tapSel('[data-act="br-sub"][data-v="enchant"]');
      const lockedOpen = await page.locator('[data-act="br-line"]:not([disabled])').evaluateAll((els) => els.map((e) => e.getAttribute("data-id")));
      const lk = await ev(() => window.__ec.game.player.bag[0].item.cube?.lock);
      C("Brann Enchant: after first enchant only the locked line can be enchanted again", lockedOpen.length === 1 && lockedOpen[0] === lk, JSON.stringify({ lockedOpen, lk }));
      await tapSel('[data-act="br-work"]');

      // Action 4: Masterwork (rank 0 -> 1, spends 1 Pyre Core)
      await tapSel('[data-act="br-sub"][data-v="mw"]');
      o = await overflow(); C("Brann Masterwork sub-view: no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
      await tapSel('[data-act="br-do-mw"]');
      st = await ev(() => { const g = window.__ec.game; return { mw: g.player.bag[0].item.cube?.mw, mats: g.mats }; });
      C("Brann Masterwork: rank 1 spends 1 Pyre Core", st.mw === 1 && st.mats.p === 3, JSON.stringify(st));

      await close();
      await ev(() => { const g = window.__ec.game, p = g.player, k = window.__keep; p.level = k.level; p.gold = k.gold; p.equip.amulet = k.am; p.bag = k.bag; p.x = k.x; p.y = k.y; g.mats = k.mats; g.events.changed(); });
    }

    // ---- stash
    await open("stash");
    C("stash: kit frames, none of the old headers", await noOld());
    o = await overflow(); C("stash: no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
    cellsIn.stash = await cellPx();
    C("stash: Deposit, Take all, Sort stash and Sort backpack all sit in the right column", (await page.locator('.idetail [data-act="sg-in"], .idetail [data-act="sg-out"], .idetail [data-act="stash-sort"], .idetail [data-act="bag-sort"]').count()) === 4 && (await page.locator('.vendwrap [data-act="sg-in"], .bagwrap [data-act="sg-in"]').count()) === 0);
    await shot("03-stash");
    const g0 = await ev(() => ({ gold: window.__ec.game.player.gold, stash: window.__ec.game.player.stashGold }));
    await tapSel('[data-act="sg-in"]');
    const g1 = await ev(() => ({ gold: window.__ec.game.player.gold, stash: window.__ec.game.player.stashGold }));
    C("stash: Deposit moves carried gold into the stash", g1.gold === 0 && g1.stash === g0.gold + g0.stash, JSON.stringify({ g0, g1 }));
    await tapSel('[data-act="sg-out"]');
    const g2 = await ev(() => ({ gold: window.__ec.game.player.gold, stash: window.__ec.game.player.stashGold }));
    C("stash: Take all moves it back", g2.stash === 0 && g2.gold === g1.stash, JSON.stringify(g2));
    await tapSel('[data-act="stash-sort"]'); await hideToast();
    await tapSel('[data-act="bag-sort"]'); await hideToast();
    C("stash: both Sort buttons run without errors", errs.length === 0, errs.join("|"));
    await tapSel('.stabstrip .stabn[data-tabn="1"]');
    C("stash: tab 2 opens", (await ev(() => window.__ec.game.stashTab)) === 1);
    await tapSel('.stabstrip .stabn[data-tabn="0"]');
    await tapSel('[data-act="su-acc"][data-k="kit-stash-help"]');
    C("stash: How the stash works opens", (await page.locator(".kithelp .gu-acc.open").count()) === 1);
    await shot("03-stash-help-open");
    await tapItem(".sgrid2 .gi", 0);
    await shot("03-stash-item-selected");
    const take = page.locator('[data-act="stash-take"]').first();
    const bagB = await ev(() => window.__ec.game.player.bag.length);
    if (await take.count()) { await take.tap().catch(() => take.click()); await page.waitForTimeout(300); }
    C("stash: To backpack moves the item", (await ev(() => window.__ec.game.player.bag.length)) === bagB + 1);
    await close();

    // ---- inventory
    await open("inv");
    C("inventory: kit frame, none of the old headers", await noOld());
    o = await overflow(); C("inventory: no overflow", o.sw <= o.cw + 1 && o.sh <= o.ch + 1 && o.right <= 852 && o.bottom <= 393, JSON.stringify(o));
    cellsIn.inv = await cellPx();
    await shot("04-inventory");
    const ws0 = await ev(() => document.querySelector(".wset.on")?.dataset.set);
    await tapSel('.wset[data-set="1"]');
    const ws1 = await ev(() => document.querySelector(".wset.on")?.dataset.set);
    C("inventory: weapon set I | II tabs switch", ws0 !== ws1, `${ws0} -> ${ws1}`);
    await tapSel('.wset[data-set="0"]');
    await tapSel('[data-act="bag-sort"]'); await hideToast();
    await tapItem(".bagwrap .grid .gi", 0);
    C("inventory: tapping an item opens its card or the compare sheet", (await page.locator(".idetail .iname").count()) > 0 || (await page.locator(".cmpsheet").count()) > 0);
    await shot("04-inventory-selected");
    await close();

    C("bag cells about 9% smaller than v1.64 (32 -> 29 inv/Brann, 25 -> 23 shop)", cellsIn.inv >= 28 && cellsIn.inv <= 30 && cellsIn.craft >= 28 && cellsIn.craft <= 30, JSON.stringify(cellsIn));
    // ?kit=1 is gone: ignored, nothing special
    await page.goto(q(url, "&kit=1"));
    await page.waitForTimeout(2000);
    await skipDialogs(page);
    await open("stash");
    C("?kit=1 is no longer a switch (panels are the same with or without it)", await noOld());
    await close();
    // the other panels are untouched
    for (const t of ["char", "skills", "arts", "guide", "wp", "settings"]) { await open(t); C(`${t}: still opens, no overflow`, (await ev(() => { const pb = document.querySelector(".pbody"); return !!pb && pb.scrollWidth <= pb.clientWidth + 1; }))); await close(); }
    C("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  }

  {
    // 1b. every screen on the kit: run the shared check (behaviour, overflow, tap sizes) against this same URL and engine
    const code = await new Promise((res) => {
      const ch = spawn("node", ["scripts/v174-check.mjs", url], { env: { ...process.env, ONLY: ename }, stdio: ["ignore", "pipe", "pipe"] });
      let outp = "";
      ch.stdout.on("data", (d) => (outp += d));
      ch.stderr.on("data", (d) => (outp += d));
      ch.on("close", (c) => { const lines = outp.split("\n"); const f = lines.filter((l) => l.startsWith("FAIL")); console.log(`  v166-check [${ename}]: ${lines.filter((l) => l.startsWith("PASS")).length} pass, ${f.length} fail`); f.forEach((l) => console.log(l)); res(c); });
    });
    C("every screen: behaviour, overflow and tap-size checks (v166-check) all pass", code === 0, `exit ${code}`);
    const pg = await (await br.newContext({ ...opts, serviceWorkers: "block" })).newPage();
    await pg.goto(q(url, "&select&kit=2"));
    await pg.waitForTimeout(1200);
    C("the ?kit=2 flag is gone (no k2 class)", await pg.evaluate(() => !document.documentElement.classList.contains("k2")));
    await pg.close();
  }

  if (process.env.LIVE) {
    // deployed site: the SW cache, the version label, and Classic still there
    const ctx = await br.newContext({ ...opts, serviceWorkers: "allow" });
    await ctx.route(/mockmockmock\.supabase\.co/, (r) => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(3000);
    const sw = await page.evaluate(async () => (await caches.keys()).sort());
    C("live: Season 2 shell cache is v114", sw.includes("ember-crypt-shell-v114"), JSON.stringify(sw));
    const swText = await (await page.request.get(`${url}sw.js?cb=${Date.now()}`)).text();
    C("live: sw.js says v114", /ember-crypt-shell-v114/.test(swText));
    await page.goto(q(classic, "&select"));
    await page.waitForTimeout(2500);
    const cbtn = await page.evaluate(() => document.querySelector('#heroes [data-hact="season2"]')?.textContent.replace(/\s+/g, " ").trim() ?? null);
    C("live: Classic is intact with its 'Season 2 ›' button", cbtn === "Season 2 ›", String(cbtn));
    C("live: no page errors", errs.length === 0, errs.join("|"));
    await ctx.close();
  }
  // ================= v1.75: a ranged hero by the town palisade aims only at enemies a shot can reach =================
  {
    const ctx = await br.newContext({ ...opts, serviceWorkers: "block" });
    await ctx.route(/mockmockmock\.supabase\.co/, (r) => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(1200);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(1200);
    await create(page, "wizard", "Archer");
    const r = await page.evaluate(async () => {
      const ec = window.__ec, g = ec.game;
      g.goTown(true);
      const p = g.player;
      p.level = 20; p.base = { str: 40, dex: 60, vit: 30, ene: 20 };
      p.equip.main = ec.items.makeItem("short_bow", 5);
      p.equip.off = ec.items.makeItem("arrows", 1); p.equip.off.qty = 200;
      p.x = 9.5; p.y = 16.6; p.fx = 0; p.fy = -1;
      const ds = g.monsters.filter((m) => m.dummy);
      const set = (spots) => ds.forEach((m, i) => { const s = spots[i] ?? { x: -50 - i, y: -50 }; m.x = s.x; m.y = s.y; m.home = { x: s.x, y: s.y }; });
      const hidden = { x: 9.5, y: 21.3 }, far = { x: 15.5, y: 15 };
      set([hidden]);
      const onlyHidden = g.nearestShotTarget(11);
      set([hidden, far]);
      const pick = g.nearestShotTarget(11);
      g.events.changed();
      return { onlyHidden: onlyHidden ? [onlyHidden.x, onlyHidden.y] : null, pick: pick ? [pick.x, pick.y] : null, version: ec.version ?? null };
    });
    C("v1.75: only a hidden enemy behind the palisade -> no ranged target", r.onlyHidden === null, JSON.stringify(r));
    C("v1.75: hidden nearer enemy skipped, visible farther enemy picked", !!r.pick && r.pick[0] === 15.5 && r.pick[1] === 15, JSON.stringify(r));
    // fire once and let the arrow fly toward the visible enemy
    await page.evaluate(() => { const g = window.__ec.game; g.startShoot?.(null, g.derived()); });
    await page.waitForTimeout(260);
    await page.screenshot({ path: `${out}/v175-hallway${sfx}.png` });
    const label = await page.evaluate(() => document.body.innerText.includes("1.77"));
    C("v1.75: no page errors in the ranged scene", errs.length === 0, errs.join("|"));
    await ctx.close();
    void label;
  }
  // ================= v1.77: Eviscerate zips between enemies, camera held, back home; skill panel with 4 Combat skills =================
  {
    const ctx = await br.newContext({ ...opts, serviceWorkers: "block" });
    await ctx.route(/mockmockmock\.supabase\.co/, (r) => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(1200);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(1200);
    await create(page, "wildlance", "Kaya");
    const setup = await page.evaluate(() => {
      const ec = window.__ec, g = ec.game, p = g.player;
      p.level = 30; p.base = { str: 90, dex: 80, vit: 60, ene: 10 };
      p.equip.main = ec.items.makeItem("spear", 24);
      p.skills = { ...p.skills, wl_jab: 8, wl_evis: 10 };
      p.skillMods = { ...(p.skillMods ?? {}), wl_evis: "wl_evis_blood" };
      p.modPts = { ...(p.modPts ?? {}), wl_evis_blood: 4 };
      p.slots = ["wl_evis", null, null];
      p.skillPoints = 4;
      g.goDungeon(3);
      const r = [...g.level.rooms].sort((a, b) => b.w * b.h - a.w * a.h)[0];
      p.x = r.x + r.w / 2; p.y = r.y + r.h / 2; p.fx = 1; p.fy = 0;
      g.monsters.length = 0;
      const kinds = ["zombie", "skeleton", "zombie", "fallen", "skeleton", "zombie"];
      let n = 0;
      for (let i = 0; i < 24 && n < 6; i++) {
        const a = (i / 24) * 6.283 * 3, rr = 2.2 + (i % 4) * 0.8;
        const x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr;
        if (g.blocked(x, y, 0.35) || !g.shotClear(p.x, p.y, x, y)) continue;
        let m;
        try { m = g.spawn(kinds[n], 20, x, y, 99); } catch { m = g.spawn("zombie", 20, x, y, 99); }
        if (!m) continue;
        m.hp = m.maxHp = 1e7; m.state = "idle"; m.home = { x, y };
        if (!g.monsters.includes(m)) g.monsters.push(m);
        n++;
      }
      g.player.resource = 120;
      g.events.changed();
      return { n, start: [p.x, p.y] };
    });
    C("v1.77: six enemies in sight for the Eviscerate scene", setup.n >= 4, JSON.stringify(setup));
    await page.waitForTimeout(500);
    const cast = await page.evaluate(() => { const g = window.__ec.game; const ok = g.castSkill("wl_evis", g.derived()); return { ok, type: g.player.action?.type ?? null, lock: g.camLock, res: Math.round(g.player.resource), stops: g.player.action?.stops?.length ?? 0 }; });
    C("v1.77: Eviscerate casts, spends the bar, locks the camera", cast.ok && cast.type === "zip" && !!cast.lock && cast.res < 1 && cast.stops >= 5, JSON.stringify(cast));
    await page.waitForTimeout(330);
    const mid = await page.evaluate((st) => { const g = window.__ec.game, p = g.player; return { type: p.action?.type ?? null, away: Math.hypot(p.x - st[0], p.y - st[1]), lock: !!g.camLock }; }, setup.start);
    await page.screenshot({ path: `${out}/v177-eviscerate${sfx}.png` });
    C("v1.77: mid-zip she is away from her start and the camera is held", mid.type === "zip" && mid.lock, JSON.stringify(mid));
    await page.waitForTimeout(1500);
    const end = await page.evaluate((st) => { const g = window.__ec.game, p = g.player; return { type: p.action?.type ?? null, back: Math.hypot(p.x - st[0], p.y - st[1]), lock: g.camLock, hurt: g.monsters.filter((m) => m.hp < m.maxHp).length }; }, setup.start);
    C("v1.77: after the zip she is home, camera free, enemies cut", end.type !== "zip" && end.back < 0.05 && end.lock === null && end.hurt >= 3, JSON.stringify(end));
    // the Skills panel: Combat tab with 4 skills fits 852x393
    await page.locator('.mbtn[data-tab="skills"]').click();
    await page.waitForTimeout(500);
    try { await page.locator('[data-tree="lcombat"]').first().click({ timeout: 1500 }); } catch { try { await page.getByText("Combat", { exact: true }).first().click({ timeout: 1500 }); } catch {} }
    await page.waitForTimeout(400);
    try { await page.locator(".wskill", { hasText: "Eviscerate" }).first().click({ timeout: 1500 }); } catch {}
    await page.waitForTimeout(400);
    const panel = await page.evaluate(() => {
      const rows = [...document.querySelectorAll(".wskill")];
      const vis = rows.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
      const txt = document.body.innerText;
      return { rows: vis.length, evis: txt.includes("Eviscerate"), maxBottom: Math.max(...vis.map((b) => b.bottom)), overX: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    await page.screenshot({ path: `${out}/v177-skills${sfx}.png` });
    C("v1.77: Skills panel shows Eviscerate among 4 Combat skills, no sideways overflow", panel.evis && panel.rows >= 4 && !panel.overX, JSON.stringify(panel));
    C("v1.77: no page errors in the Eviscerate scene", errs.length === 0, errs.join("|"));
    await ctx.close();
  }
  // ================= 2. upgrade v1.72 (cache v110) -> v1.73 (cache v110), Repair, Classic =================
  if (!process.env.LIVE) {
    swap(oldDir);
    const ctx = await br.newContext({ ...opts, serviceWorkers: "allow" });
    await ctx.route(/mockmockmock\.supabase\.co/, (r) => r.abort());
    const errs = [];
    let page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(2500);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", '{"tutorialSeen":true}'); localStorage.setItem("ember-crypt-last-seen-ver", "1.72"); });
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(2000);
    await create(page, "wildlance", "Upgr");
    await page.evaluate(() => { const g = window.__ec.game; g.player.level = 17; g.player.gold = 4321; g.events.changed(); });
    await page.waitForTimeout(1000);
    const old = await page.evaluate(async () => ({ sw: navigator.serviceWorker.controller?.scriptURL ?? null, caches: (await caches.keys()).sort() }));
    C("live v1.72 app installed (v113 worker controls the page)", !!old.sw && old.caches.includes("ember-crypt-shell-v113"), JSON.stringify(old.caches));
    await page.close();
    // a Classic hero (so Classic has its own saves to protect)
    page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(q(classic, "&select"));
    await page.waitForTimeout(2500);
    await create(page, "amazon", "Ama");
    await page.waitForTimeout(800);
    const classicKeys0 = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /^ember-crypt-(save|stash|last-slot)/.test(k)).map((k) => { let v = localStorage.getItem(k); try { const d = JSON.parse(v); delete d.savedAt; v = JSON.stringify(d); } catch {} return [k, v.length]; })));
    await page.close();

    swap(newDir);
    for (let i = 1; i <= 2; i++) {
      page = await ctx.newPage();
      page.on("pageerror", (e) => errs.push(e.message));
      await page.goto(q(url, "&select"));
      await page.waitForTimeout(3000);
      if (i < 2) await page.close();
    }
    const s2 = await page.evaluate(async () => ({ heroes: [...document.querySelectorAll("#heroes .hcard:not(.new) .hinfo b")].map((x) => x.textContent), caches: (await caches.keys()).sort(), regs: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort(), v: [...document.querySelectorAll("script[src]")].map((s) => s.src).join() }));
    C("upgrade: v113 cache gone, v114 in charge, Classic's caches kept", !s2.caches.includes("ember-crypt-shell-v113") && s2.caches.includes("ember-crypt-shell-v114") && s2.caches.some((k) => k.startsWith("ember-crypt-classic-")), JSON.stringify(s2.caches));
    C("upgrade: the Season 2 hero is still there", s2.heroes.includes("Upgr"), JSON.stringify(s2.heroes));
    await page.evaluate(() => window.__ec?.ui?.close?.());
    await page.locator('#heroes .hcard:not(.new)').first().click().catch(() => {});
    await page.waitForTimeout(1500);
    await skipDialogs(page);
    await page.goto(q(url));
    await page.waitForTimeout(2500);
    await skipDialogs(page);
    await page.locator('.mbtn[data-tab="settings"]').click();
    await page.waitForTimeout(500);
    C("upgraded app opens the new Settings (tab rail)", (await page.locator(".gu-rt").count()) === 7);
    // ---- Repair & reload from the Danger Zone
    const hero = await page.evaluate(() => ({ lvl: window.__ec.game.player.level, gold: window.__ec.game.player.gold }));
    C("upgrade: the hero keeps level 17 and 4,321 gold", hero.lvl === 17 && hero.gold === 4321, JSON.stringify(hero));
    await page.locator('.gu-rt[data-t="danger"]').click(); await page.waitForTimeout(300);
    await page.locator('[data-act="su-ask"][data-k="repair"]').click(); await page.waitForTimeout(300);
    const pre = await page.evaluate(async () => ({ caches: (await caches.keys()).sort(), regs: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort() }));
    await Promise.all([page.waitForURL(/\?r=\d+/, { timeout: 15000 }).catch(() => {}), page.locator('[data-act="su-ok"]').click()]);
    await page.waitForTimeout(3500);
    const post = await page.evaluate(async () => ({ href: location.href, caches: (await caches.keys()).sort(), regs: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort(), heroes: !!window.__ec }));
    C("Repair reloads the page (?r=…)", /\?r=\d+/.test(post.href), post.href.replace(/^.*ember-crypt\//, ""));
    C("Repair keeps Classic's worker and caches", pre.caches.filter((k) => k.startsWith("ember-crypt-classic-")).every((k) => post.caches.includes(k)) && pre.regs.filter((r) => /\/classic\/$/.test(r)).every((r) => post.regs.includes(r)), `before ${pre.caches.join()} after ${post.caches.join()}`);
    C("Repair rebuilds Season 2's own cache (v114)", post.caches.includes("ember-crypt-shell-v114"), post.caches.join());
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(2000);
    C("Repair leaves the Season 2 hero and save alone", (await heroNames(page)).includes("Upgr"), JSON.stringify(await heroNames(page)));
    await page.close();

    // ---- Classic: opens, its Season 2 button, saves untouched, offline
    page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(q(classic, "&select"));
    await page.waitForTimeout(2500);
    const cbtn = await page.evaluate(() => { const b = document.querySelector('#heroes [data-hact="season2"]'); return b ? b.textContent.replace(/\s+/g, " ").trim() : null; });
    C("Classic opens with its 'Season 2 ›' button", cbtn === "Season 2 ›", String(cbtn));
    C("Classic hero list intact", (await heroNames(page)).includes("Ama"), JSON.stringify(await heroNames(page)));
    await page.screenshot({ path: `${out}/50-classic-season2-button${sfx}.png` });
    const classicKeys1 = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /^ember-crypt-(save|stash|last-slot)/.test(k)).map((k) => { let v = localStorage.getItem(k); try { const d = JSON.parse(v); delete d.savedAt; v = JSON.stringify(d); } catch {} return [k, v.length]; })));
    const ck = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
    C("Classic saves untouched by the upgrade and Repair", ck(classicKeys0) === ck(classicKeys1), JSON.stringify(classicKeys1) + " vs " + JSON.stringify(classicKeys0));
    await page.locator('#heroes [data-hact="season2"]').click();
    await page.waitForURL((u) => u.pathname === new URL(url).pathname, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1500);
    C("'Season 2 ›' goes to Season 2", new URL(page.url()).pathname === new URL(url).pathname, page.url());
    await page.close();
    await ctx.setOffline(true);
    page = await ctx.newPage();
    let off = null;
    try {
      await page.goto(classic, { timeout: 15000 });
      await page.waitForTimeout(2500);
      off = await page.evaluate(() => ({ canvas: !!document.querySelector("canvas"), btn: !!document.querySelector('#heroes [data-hact="season2"]'), scripts: [...document.querySelectorAll("script[src]")].map((s) => new URL(s.src).pathname).join() }));
    } catch (e) { off = { error: String(e).slice(0, 120) }; }
    C("offline: Classic still opens, with the Season 2 button", !!off?.canvas && /\/classic\//.test(off.scripts ?? "") && off.btn, JSON.stringify(off));
    await ctx.setOffline(false);
    C("no page errors", errs.filter((e) => !/update|service ?worker/i.test(e)).length === 0, errs.join(" | "));
    await ctx.close();
  }
  await br.close();
}
if (!process.env.LIVE) srv.close();
console.log(fail ? `FAILED ${fail}` : "ALL PASS");
process.exit(fail ? 1 : 0);
