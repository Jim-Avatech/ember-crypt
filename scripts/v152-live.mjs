// v1.52 LIVE check (production, no ?debug hooks, real taps) at 852x393, Chromium and WebKit.
//  A. a real v1.51 save (hero level 31 + the old shared chest) loads: every old item is on tab 1, 5 tabs open.
//  B. a level-12 hero with a messy stash and backpack: 3 open tabs, 7 locked, locked-tab toast, Sort stash + backpack.
// A local debug build makes save B. Dismiss #ann-play first.
// usage: node scripts/v152-live.mjs [liveUrl] [outDir] [localDevUrlWithDebug]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const live = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v152-live";
const local = process.argv[4] ?? "http://127.0.0.1:5197/ember-crypt/";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const fixture = JSON.parse(readFileSync(new URL("../tests/fixtures/v151-stash-save.json", import.meta.url), "utf8"));

const fillMessy = () => {
  const g = window.__ec.game;
  const { makeItem } = window.__ec.items;
  const put = (list, baseId, x, y, extra = {}) => {
    const item = Object.assign(makeItem(baseId, extra.ilvl ?? 18), extra);
    list.push({ item, x, y });
  };
  g.player.stash.length = 0;
  for (let i = 1; i < 10; i++) g.stashTabs[i] = [];
  // Messy town stash (tab 1): large items pushed to the edges, potions split, holes in the middle.
  put(g.player.stash, "great_sword", 8, 6, { ilvl: 28, q: "rare", name: "Grim Edge" });
  put(g.player.stash, "axe", 0, 0, { ilvl: 16 });
  put(g.player.stash, "armor", 0, 6, { ilvl: 22, q: "magic" });
  put(g.player.stash, "sword", 6, 0, { ilvl: 12 });
  put(g.player.stash, "helm", 4, 4, { ilvl: 14 });
  put(g.player.stash, "boots", 8, 0, { ilvl: 11 });
  put(g.player.stash, "gloves", 3, 7, { ilvl: 10 });
  put(g.player.stash, "shield", 6, 5, { ilvl: 15 });
  put(g.player.stash, "belt", 3, 0, { ilvl: 9 });
  put(g.player.stash, "javelin", 2, 2, { ilvl: 8 });
  put(g.player.stash, "wand", 5, 7, { ilvl: 20 });
  put(g.player.stash, "ring", 9, 0, { ilvl: 18, q: "rare", name: "Ruby Ring" });
  put(g.player.stash, "ring", 5, 1, { ilvl: 7, q: "magic" });
  put(g.player.stash, "amulet", 2, 8, { ilvl: 16, q: "magic" });
  put(g.player.stash, "hp_potion", 2, 0, { qty: 6 });
  put(g.player.stash, "hp_potion", 7, 9, { qty: 5 });
  put(g.player.stash, "mp_potion", 4, 9, { qty: 3 });
  put(g.player.stash, "short_bow", 0, 3, { ilvl: 10 });
  // Tab 2: a few set-aside weapons so switching tabs is obvious
  put(g.stashTabs[1], "spear", 0, 0, { ilvl: 24, q: "rare", name: "Long Thorn" });
  put(g.stashTabs[1], "mace", 3, 0, { ilvl: 14 });
  put(g.stashTabs[1], "helm", 6, 2, { ilvl: 18 });
  // Messy backpack
  g.player.bag.length = 0;
  put(g.player.bag, "armor", 8, 5, { ilvl: 12 });
  put(g.player.bag, "sword", 0, 5, { ilvl: 8 });
  put(g.player.bag, "ring", 4, 2, { ilvl: 6, q: "magic" });
  put(g.player.bag, "hp_potion", 9, 0, { qty: 4 });
  put(g.player.bag, "hp_potion", 2, 6, { qty: 8 });
  put(g.player.bag, "boots", 5, 0, { ilvl: 9 });
  put(g.player.bag, "amulet", 3, 0, { ilvl: 11, q: "rare", name: "Amber Charm" });
  put(g.player.bag, "gloves", 7, 0, { ilvl: 8 });
  g.player.hpPots = 5;
  g.player.mpPots = 5; // fill the belt so bag potions stay in the bag
  g.player.stashGold = 12400;
  g.player.gold = 860;
  g.player.level = 25;
  g.player.kills = 8;
  g.maxFloor = 8; // skip the new-hero waypoint toast
  g.stashUnlockLevel = 25; // tabs 1–4 open (20 reached), 5–10 locked
  g.stashTab = 0;
  g.player.stash = g.stashTabs[0];
  g.events.changed();
};


const b0 = await chromium.launch();
const p0 = await (await b0.newContext({ viewport: { width: 852, height: 393 } })).newPage();
await p0.goto(`${local}?debug&new&seed=21`);
await p0.waitForTimeout(800);
await p0.evaluate(fillMessy);
const saveB = await p0.evaluate(() => {
  const s = window.__ec.game.toSave();
  s.player.cls = "barbarian"; s.player.name = "Garr"; s.player.level = 12; s.stashOpen = 3;
  s.stashAt = Date.now() + 3600e3; // newer than the empty chest the first page load writes (newest wins)
  return JSON.stringify(s);
});
await b0.close();

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const opts = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" };
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const errs = [];

  const start = async (setup) => {
    const ctx = await br.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(800);
    await page.evaluate(setup.fn, setup.arg);
    await page.goto(`${live}?cb=${Date.now()}`);
    await page.waitForTimeout(1800);
    let annText = null;
    if (await page.locator(".announce").count()) {
      annText = await page.locator(".announce").innerText();
      await page.locator("#ann-play").click();
      await page.waitForTimeout(500);
    }
    const card = page.locator('#heroes [data-hact="pick"][data-slot="2"]');
    if (await card.count()) { await card.first().click(); await page.waitForTimeout(1800); }
    try { await page.locator("#np-later").click({ timeout: 5000 }); await page.waitForTimeout(400); } catch {}
    return { ctx, page, annText };
  };
  // production has no debug hooks: walk from the spawn to the camp chest with the invisible stick, tap "Open stash"
  const openStash = async (page) => {
    let near = false;
    await page.mouse.move(150, 300); await page.mouse.down();
    for (let i = 0; i < 30 && !near; i++) {
      await page.mouse.move(80, 260, { steps: 2 });
      await page.waitForTimeout(250);
      near = (await page.locator("#btn-ctx").isVisible().catch(() => false)) && /stash/i.test(await page.locator("#btn-ctx").innerText());
    }
    await page.mouse.up();
    if (!near) return false;
    const bb = await page.locator("#btn-ctx").boundingBox();
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(700);
    return !!(await page.locator(".pbody-stash").count());
  };
  const hideToast = (page) => page.evaluate(() => { const t = document.getElementById("toast"); if (t) { t.classList.remove("on"); t.style.transition = "none"; t.style.opacity = "0"; } });

  // ---------- A. real v1.51 save
  {
    const { ctx, page, annText } = await start({ fn: ({ s, sh }) => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
      localStorage.setItem("ember-crypt-stash-shared", JSON.stringify(sh));
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "1.51");
    }, arg: { s: fixture.save, sh: fixture.shared } });
    C("live build has no debug hooks (production)", await page.evaluate(() => typeof window.__ec === "undefined"));
    C("What's new card shows v1.52 and the tabs note", !!(annText && /1\.52/.test(annText) && /tab/i.test(annText)), (annText ?? "card missing").replace(/\s+/g, " ").slice(0, 160));
    await page.screenshot({ path: `${out}/A0-hero-select${sfx}.png` }).catch(() => {});
    const opened = await openStash(page);
    C("town stash panel opens", opened);
    const info = await page.evaluate(() => ({
      tabs: document.querySelectorAll(".stabstrip .stabn").length,
      locked: document.querySelectorAll(".stabstrip .stabn.locked").length,
      label: document.querySelector(".sgold span")?.textContent ?? "",
      items: document.querySelectorAll(".pbody-stash .vendwrap .gi").length,
      sort: !!document.querySelector('[data-act="stash-sort"]') && !!document.querySelector('[data-act="bag-sort"]'),
    }));
    // v1.51 rule, kept: the newest copy wins. Here the shared chest (3 items) is newer than this hero's own old copy (5).
    C("v1.51 save (level 31): 10 tabs, 5 open, 5 locked, Sort buttons, on tab 1 with the newest v1.51 chest (3 items)", info.tabs === 10 && info.locked === 5 && info.sort && /tab 1 · 3 items/.test(info.label) && info.items === fixture.shared.items.length, JSON.stringify(info));
    await hideToast(page);
    await page.screenshot({ path: `${out}/A1-v151-save-tab1${sfx}.png` });
    await ctx.close();
  }

  // ---------- B. level-12 hero
  {
    const { ctx, page } = await start({ fn: (s) => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-save-v1#2", s);
      localStorage.setItem("ember-crypt-last-slot", "2");
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-last-seen-ver", "1.51");
    }, arg: saveB });
    const opened = await openStash(page);
    C("town stash panel opens", opened);
    await page.waitForTimeout(2500);
    await hideToast(page);
    const info = await page.evaluate(() => {
      const b = document.querySelector(".pbody-stash");
      return {
        tabs: document.querySelectorAll(".stabstrip .stabn").length,
        locked: document.querySelectorAll(".stabstrip .stabn.locked").length,
        label: document.querySelector(".sgold span")?.textContent ?? "",
        noScroll: !!b && b.scrollHeight <= b.clientHeight + 8 && b.scrollWidth <= b.clientWidth + 8,
        docFits: document.documentElement.scrollWidth <= 852 && document.documentElement.scrollHeight <= 393,
        first: document.querySelector(".stabstrip .stabn")?.textContent,
      };
    });
    C("level-12 hero: 10 tabs, 3 open, 7 locked, fits 852x393", info.tabs === 10 && info.locked === 7 && info.noScroll && info.docFits && /tab 1/.test(info.label), JSON.stringify(info));
    await page.screenshot({ path: `${out}/B1-tabs-3-open${sfx}.png` });

    await page.locator('[data-act="stash-tab"][data-tabn="1"]').click();
    await page.waitForTimeout(300);
    await hideToast(page);
    const t2 = await page.evaluate(() => ({ label: document.querySelector(".sgold span")?.textContent ?? "", items: document.querySelectorAll(".pbody-stash .vendwrap .gi").length }));
    C("tab 2 opens its own grid (3 items)", /tab 2/.test(t2.label) && t2.items === 3, JSON.stringify(t2));
    await page.screenshot({ path: `${out}/B2-tab2${sfx}.png` });
    await page.locator('[data-act="stash-tab"][data-tabn="0"]').click();
    await page.waitForTimeout(250);
    await page.locator('[data-act="stash-tab"][data-tabn="3"]').click();
    await page.waitForTimeout(300);
    const toast = await page.evaluate(() => ({ text: document.getElementById("toast")?.textContent ?? "", on: document.getElementById("toast")?.classList.contains("on"), label: document.querySelector(".sgold span")?.textContent ?? "" }));
    C("locked tab 4 says it opens at level 20, and stays on tab 1", toast.on && /Tab 4 opens when any hero reaches level 20/.test(toast.text) && /tab 1/.test(toast.label), JSON.stringify(toast));
    await page.screenshot({ path: `${out}/B3-locked-toast${sfx}.png` });
    await page.waitForTimeout(3500);

    await page.screenshot({ path: `${out}/B4-sort-stash-before${sfx}.png` });
    const read = () => page.evaluate(() => [...document.querySelectorAll(".pbody-stash .vendwrap .gi")].map((e) => [e.dataset.uid, e.style.left, e.style.top].join(":")));
    const n0 = (await read()).length;
    await page.locator('[data-act="stash-sort"]').click();
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ n: document.querySelectorAll(".pbody-stash .vendwrap .gi").length, label: document.querySelector(".sgold span")?.textContent ?? "", toast: document.getElementById("toast")?.textContent ?? "" }));
    C("Sort on the town stash: toast shown, no item lost or added (17 stays 17)", /Sorted this stash tab/.test(after.toast) && after.n === n0 && n0 === 17, JSON.stringify({ n0, ...after }));
    await page.screenshot({ path: `${out}/B5-sort-stash-after${sfx}.png` });
    await page.locator('[data-act="stash-sort"]').click();
    await page.waitForTimeout(300);
    const again = await page.evaluate(() => document.getElementById("toast")?.textContent ?? "");
    C("Sort again says Already packed", /Already packed/.test(again), again);

    await page.waitForTimeout(3500);
    await page.locator('[data-act="bag-sort"]').click();
    await page.waitForTimeout(400);
    const bag = await page.evaluate(() => document.getElementById("toast")?.textContent ?? "");
    C("Sort on the backpack works", /Sorted your backpack/.test(bag), bag);
    await page.screenshot({ path: `${out}/B6-sort-bag-after${sfx}.png` });

    // reload: the sorted layout and tab count survive a reload
    await page.waitForTimeout(800);
    await page.reload();
    await page.waitForTimeout(1800);
    const saved = await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem("ember-crypt-save-v1#2") ?? "{}");
      const sh = JSON.parse(localStorage.getItem("ember-crypt-stash-shared-v8") ?? "{}");
      return { v: raw.v, tabs: raw.stashTabs?.length, t1: raw.stashTabs?.[0]?.length, sharedV: sh.v, open: sh.open };
    });
    C("save is v8 with 10 tabs; shared key v8; 17 items on tab 1", saved.v === 8 && saved.tabs === 10 && saved.t1 === 17 && saved.sharedV === 8 && saved.open === 3, JSON.stringify(saved));
    await ctx.close();
  }
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}

const passed = checks.every(Boolean);
writeFileSync(`${out}/notes.json`, JSON.stringify({ passed, total: checks.length, failed: checks.filter((x) => !x).length }, null, 2));
console.log(passed ? `ALL ${checks.length} PASSED` : `FAILED ${checks.filter((x) => !x).length} of ${checks.length}`);
process.exit(passed ? 0 : 1);
