// EC-15 mocks at 852x393: town-stash tabs (A = top, B = side) and auto-sort
// before/after for the town stash and the backpack.
// usage: node scripts/ec15-stash-mocks.mjs [baseUrl] [outDir]
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5197/ember-crypt/";
const out = process.argv[3] ?? "screenshots/ec15-stash-mocks";
mkdirSync(out, { recursive: true });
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
  g.stashUnlockLevel = 25; // tabs 1–4 open, 5–10 locked
  g.stashTab = 0;
  g.player.stash = g.stashTabs[0] = g.player.stash;
  g.events.changed();
};

const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));

const ev = (fn) => page.evaluate(fn);
const hideToast = () => ev(() => {
  const t = document.getElementById("toast");
  if (t) { t.classList.remove("on"); t.style.transition = "none"; t.style.opacity = "0"; }
  const ui = window.__ec?.ui; if (ui) ui.toastT = 0;
});


await page.goto(`${base}?debug&adminmock`);
await ev(() => {
  localStorage.clear();
  localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
});
await page.goto(`${base}?debug&new&adminmock&seed=7`);
await page.waitForTimeout(800);
try { await page.locator("#np-later").click({ timeout: 2500 }); } catch {}

await ev(fillMessy);
await ev(() => { window.__ec.ui.stashLayout = "top"; window.__ec.ui.open("stash"); });
await page.waitForTimeout(2200); // let the new-hero waypoint toast fire, then dismiss it
await hideToast();
const aInfo = await ev(() => ({
  tab: window.__ec.ui.stashLayout,
  tabs: document.querySelectorAll(".stabstrip.top .stabn").length,
  locked: document.querySelectorAll(".stabstrip .stabn.locked").length,
  sort: !!document.querySelector('[data-act="stash-sort"]') && !!document.querySelector('[data-act="bag-sort"]'),
  c: window.__ec.ui.C,
  noScroll: (() => {
    const b = document.querySelector(".pbody-stash");
    return !!b && b.scrollHeight <= b.clientHeight + 8 && b.scrollWidth <= b.clientWidth + 8;
  })(),
}));
check("A (top tabs): 10 tabs, 6 locked, both Sort buttons, fits 852x393", aInfo.tab === "top" && aInfo.tabs === 10 && aInfo.locked === 6 && aInfo.sort && aInfo.noScroll, JSON.stringify(aInfo));
await hideToast();
await page.waitForTimeout(50);
console.log("A toast", await ev(() => ({ on: document.getElementById("toast")?.classList.contains("on"), text: document.getElementById("toast")?.textContent })));
await page.screenshot({ path: `${out}/A-town-stash-tabs.png` });

await ev(() => { window.__ec.ui.stashLayout = "side"; window.__ec.ui.open("stash"); });
await page.waitForTimeout(300);
await hideToast();
const bInfo = await ev(() => ({
  tab: window.__ec.ui.stashLayout,
  tabs: document.querySelectorAll(".stabstrip.side .stabn").length,
  locked: document.querySelectorAll(".stabstrip .stabn.locked").length,
  c: window.__ec.ui.C,
  noScroll: (() => {
    const b = document.querySelector(".pbody-stash");
    return !!b && b.scrollHeight <= b.clientHeight + 8 && b.scrollWidth <= b.clientWidth + 8;
  })(),
}));
check("B (side tabs): 10 tabs, 6 locked, cells no smaller than A, fits 852x393", bInfo.tab === "side" && bInfo.tabs === 10 && bInfo.locked === 6 && bInfo.c >= aInfo.c && bInfo.noScroll, JSON.stringify({ a: aInfo.c, ...bInfo }));
await page.screenshot({ path: `${out}/B-town-stash-tabs.png` });
await page.screenshot({ path: `${out}/sort-stash-before.png` });
await page.screenshot({ path: `${out}/sort-bag-before.png` });

await page.locator('[data-act="stash-tab"][data-tabn="1"]').click();
await page.waitForTimeout(250);
await hideToast();
const tab2 = await ev(() => ({
  tab: window.__ec.game.stashTab,
  items: window.__ec.game.player.stash.length,
  label: document.querySelector(".sgold span")?.textContent ?? "",
}));
check("Tab 2 opens a different shared grid", tab2.tab === 1 && tab2.items === 3 && /tab 2/.test(tab2.label), JSON.stringify(tab2));
await page.screenshot({ path: `${out}/B-tab2.png` });

await page.locator('[data-act="stash-tab"][data-tabn="0"]').click();
await page.waitForTimeout(200);
await page.locator('[data-act="stash-tab"][data-tabn="5"]').click();
await page.waitForTimeout(250);
const locked = await ev(() => ({
  tab: window.__ec.game.stashTab,
  toast: document.getElementById("toast")?.textContent ?? "",
  on: document.getElementById("toast")?.classList.contains("on"),
}));
check("Locked tab 6 explains the unlock level and stays on tab 1", locked.tab === 0 && locked.on && /Tab 6 unlocks when any hero reaches level 40/.test(locked.toast), JSON.stringify(locked));
await page.screenshot({ path: `${out}/B-tab-locked.png` });

await ev(() => { window.__ec.ui.open("stash"); });
await page.waitForTimeout(200);
await page.locator('[data-act="stash-sort"]').click();
await page.waitForTimeout(300);
const afterStash = await ev(() => {
  const s = window.__ec.game.player.stash;
  const gs = s.find((e) => e.item.baseId === "great_sword");
  const pots = s.filter((e) => e.item.baseId === "hp_potion");
  return { n: s.length, gs, potN: pots.length, potQty: pots.reduce((n, e) => n + (e.item.qty ?? 1), 0), toast: document.getElementById("toast")?.textContent ?? "" };
});
check("Sort packs the town stash: great sword at 0,0 and potions stacked", afterStash.gs?.x === 0 && afterStash.gs?.y === 0 && afterStash.potN === 1 && afterStash.potQty === 11 && /Sorted the town stash/.test(afterStash.toast), JSON.stringify(afterStash));
await page.screenshot({ path: `${out}/sort-stash-after.png` });

await page.locator('[data-act="bag-sort"]').click();
await page.waitForTimeout(300);
const afterBag = await ev(() => {
  const b = window.__ec.game.player.bag;
  const armor = b.find((e) => e.item.baseId === "armor");
  const pots = b.filter((e) => e.item.baseId === "hp_potion");
  return { n: b.length, armor, potN: pots.length, potQty: pots.reduce((n, e) => n + (e.item.qty ?? 1), 0) };
});
check("Sort packs the backpack: armor at 0,0 and potions stacked", afterBag.armor?.x === 0 && afterBag.armor?.y === 0 && afterBag.potN === 1 && afterBag.potQty === 12, JSON.stringify(afterBag));
await page.screenshot({ path: `${out}/sort-bag-after.png` });

await ev(() => { window.__ec.ui.open("inv"); });
await page.waitForTimeout(300);
await hideToast();
const inv = await ev(() => !!document.querySelector('.bagwrap [data-act="bag-sort"]'));
check("Inventory backpack also has a Sort button", inv);
await page.screenshot({ path: `${out}/inventory-sort.png` });

await ev(() => {
  window.__ec.game.stashUnlockLevel = 80;
  window.__ec.ui.stashLayout = "side";
  window.__ec.ui.open("stash");
});
await page.waitForTimeout(300);
await hideToast();
const all = await ev(() => ({
  unlocked: window.__ec.game.stashUnlocked(),
  locked: document.querySelectorAll(".stabstrip .stabn.locked").length,
  tabs: document.querySelectorAll(".stabstrip.side .stabn").length,
}));
check("At high level all 10 side tabs are open", all.unlocked === 10 && all.locked === 0 && all.tabs === 10, JSON.stringify(all));
await page.screenshot({ path: `${out}/B-all-tabs-unlocked.png` });

await ev(() => {
  window.__ec.game.stashUnlockLevel = 80;
  window.__ec.ui.stashLayout = "top";
  window.__ec.ui.open("stash");
});
await page.waitForTimeout(300);
await hideToast();
await page.screenshot({ path: `${out}/A-all-tabs-unlocked.png` });

check("no page errors", errs.length === 0, errs.join(" | "));
await br.close();

const passed = checks.every(Boolean);
writeFileSync(`${out}/results.txt`, checks.map((ok, i) => `${ok ? "PASS" : "FAIL"} ${i}`).join("\n") + `\n${passed ? "ALL PASS" : "FAILED"}\n`);
console.log(passed ? "ALL PASS" : "FAILED");
process.exit(passed ? 0 : 1);
