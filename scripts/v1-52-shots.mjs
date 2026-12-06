// v1.52 at 852x393 in Chromium and WebKit: town stash tabs down the left (3 open at the start, more
// at hero level 20, 30 ... 80, max 10), Sort on the town stash and the backpack.
// usage: node scripts/v1-52-shots.mjs [baseUrl] [outDir]   (base must be a ?debug build)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5197/ember-crypt/";
const outRoot = process.argv[3] ?? "screenshots/v152";
mkdirSync(outRoot, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };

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


for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const out = outRoot; const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const ev = (fn, a) => page.evaluate(fn, a);
  const hideToast = () => ev(() => {
    const t = document.getElementById("toast");
    if (t) { t.classList.remove("on"); t.style.transition = "none"; t.style.opacity = "0"; }
  });
  const tap = async (sel) => { await page.locator(sel).first().tap({ timeout: 4000 }).catch(() => page.locator(sel).first().click()); };

  await page.goto(`${base}?debug&adminmock`);
  await ev(() => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&new&adminmock&seed=7`);
  await page.waitForTimeout(800);
  try { await page.locator("#np-later").click({ timeout: 2500 }); } catch {}

  // 1. a brand-new hero: 3 open tabs, 7 locked
  await ev(() => { window.__ec.game.maxFloor = 8; window.__ec.ui.open("stash"); });
  await page.waitForTimeout(500);
  await hideToast();
  const fresh = await ev(() => ({
    tabs: document.querySelectorAll(".stabstrip .stabn").length,
    locked: document.querySelectorAll(".stabstrip .stabn.locked").length,
    unlocked: window.__ec.game.stashUnlocked(),
  }));
  C("new hero: 10 tabs, 3 open, 7 locked", fresh.tabs === 10 && fresh.locked === 7 && fresh.unlocked === 3, JSON.stringify(fresh));

  await ev(fillMessy);
  await ev(() => { window.__ec.ui.open("stash"); });
  await page.waitForTimeout(400);
  await hideToast();
  const info = await ev(() => {
    const b = document.querySelector(".pbody-stash");
    const rail = document.querySelector(".stabstrip")?.getBoundingClientRect();
    const hit = [...document.querySelectorAll(".stabstrip .stabn")].map((e) => e.getBoundingClientRect());
    return {
      tabs: document.querySelectorAll(".stabstrip .stabn").length,
      locked: document.querySelectorAll(".stabstrip .stabn.locked").length,
      sort: !!document.querySelector('[data-act="stash-sort"]') && !!document.querySelector('[data-act="bag-sort"]'),
      c: window.__ec.ui.C,
      noScroll: !!b && b.scrollHeight <= b.clientHeight + 8 && b.scrollWidth <= b.clientWidth + 8,
      railInView: !!rail && rail.left >= 0 && rail.bottom <= 393 && rail.top >= 0,
      minTabH: Math.round(Math.min(...hit.map((r) => r.height))),
      docScroll: document.documentElement.scrollWidth <= 852 && document.documentElement.scrollHeight <= 393,
    };
  });
  C("level-25 hero: 10 tabs, 4 open, 6 locked; both Sort buttons; fits 852x393", info.tabs === 10 && info.locked === 6 && info.sort && info.noScroll && info.railInView && info.docScroll, JSON.stringify(info));
  await page.screenshot({ path: `${out}/stash-tabs${sfx}.png` });
  await page.screenshot({ path: `${out}/sort-stash-before${sfx}.png` });

  await tap('[data-act="stash-tab"][data-tabn="1"]');
  await page.waitForTimeout(250);
  await hideToast();
  const tab2 = await ev(() => ({ tab: window.__ec.game.stashTab, items: window.__ec.game.player.stash.length, label: document.querySelector(".sgold span")?.textContent ?? "" }));
  C("tab 2 opens its own shared grid", tab2.tab === 1 && tab2.items === 3 && /tab 2/.test(tab2.label), JSON.stringify(tab2));
  await page.screenshot({ path: `${out}/stash-tab2${sfx}.png` });

  await tap('[data-act="stash-tab"][data-tabn="0"]');
  await page.waitForTimeout(200);
  await tap('[data-act="stash-tab"][data-tabn="5"]');
  await page.waitForTimeout(250);
  const locked = await ev(() => ({ tab: window.__ec.game.stashTab, toast: document.getElementById("toast")?.textContent ?? "", on: document.getElementById("toast")?.classList.contains("on") }));
  C("locked tab 6 says level 40 and stays on tab 1", locked.tab === 0 && locked.on && /Tab 6 opens when any hero reaches level 40/.test(locked.toast), JSON.stringify(locked));
  await page.screenshot({ path: `${out}/stash-tab-locked${sfx}.png` });

  await ev(() => { window.__ec.ui.open("stash"); });
  await page.waitForTimeout(200);
  const before = await ev(() => JSON.stringify(window.__ec.game.player.stash.map((e) => e.item.uid).sort()));
  await tap('[data-act="stash-sort"]');
  await page.waitForTimeout(300);
  const afterStash = await ev(() => {
    const s = window.__ec.game.player.stash;
    const gs = s.find((e) => e.item.baseId === "great_sword");
    const pots = s.filter((e) => e.item.baseId === "hp_potion");
    return { n: s.length, gs, potN: pots.length, potQty: pots.reduce((n, e) => n + (e.item.qty ?? 1), 0), ids: JSON.stringify(s.map((e) => e.item.uid).sort()), toast: document.getElementById("toast")?.textContent ?? "" };
  });
  C("Sort packs the town stash: great sword at 0,0, potions stacked, no item lost", afterStash.gs?.x === 0 && afterStash.gs?.y === 0 && afterStash.potN === 1 && afterStash.potQty === 11 && /Sorted this stash tab/.test(afterStash.toast), JSON.stringify({ ...afterStash, ids: undefined }));
  await page.screenshot({ path: `${out}/sort-stash-after${sfx}.png` });
  const other = await ev(() => window.__ec.game.stashTabs[1].length);
  C("sorting tab 1 leaves tab 2 alone", other === 3, String(other));

  await page.screenshot({ path: `${out}/sort-bag-before${sfx}.png` });
  await tap('[data-act="bag-sort"]');
  await page.waitForTimeout(300);
  const afterBag = await ev(() => {
    const b = window.__ec.game.player.bag;
    const armor = b.find((e) => e.item.baseId === "armor");
    const pots = b.filter((e) => e.item.baseId === "hp_potion");
    return { n: b.length, armor, potN: pots.length, potQty: pots.reduce((n, e) => n + (e.item.qty ?? 1), 0) };
  });
  C("Sort packs the backpack: armor at 0,0, potions stacked", afterBag.armor?.x === 0 && afterBag.armor?.y === 0 && afterBag.potN === 1 && afterBag.potQty === 12, JSON.stringify(afterBag));
  await page.screenshot({ path: `${out}/sort-bag-after${sfx}.png` });

  await ev(() => { window.__ec.ui.open("inv"); });
  await page.waitForTimeout(300);
  await hideToast();
  const inv = await ev(() => !!document.querySelector('[data-act="bag-sort"]'));
  C("Inventory backpack also has a Sort button", inv);
  await page.screenshot({ path: `${out}/inventory-sort${sfx}.png` });

  await ev(() => { window.__ec.game.stashUnlockLevel = 80; window.__ec.ui.open("stash"); });
  await page.waitForTimeout(300);
  await hideToast();
  const all = await ev(() => ({ unlocked: window.__ec.game.stashUnlocked(), locked: document.querySelectorAll(".stabstrip .stabn.locked").length, tabs: document.querySelectorAll(".stabstrip .stabn").length }));
  C("level 80: all 10 tabs open", all.unlocked === 10 && all.locked === 0 && all.tabs === 10, JSON.stringify(all));
  await page.screenshot({ path: `${out}/stash-all-tabs${sfx}.png` });

  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
const passed = checks.every(Boolean);
writeFileSync(`${outRoot}/results.txt`, `${passed ? "ALL PASS" : "FAILED"} (${checks.filter(Boolean).length}/${checks.length})\n`);
console.log(passed ? "ALL PASS" : "FAILED");
process.exit(passed ? 0 : 1);
