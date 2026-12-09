// art/kit-panels-mocks: panel shots at 852x393 (Chromium; BOTH=1 adds WebKit), plus a layout audit
// (tiny tap targets, overflow, font sizes). usage: node scripts/kit-panels-after.mjs <baseUrl> <outDir> [kit=1|empty for old UI]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5211/ember-crypt/";
const kit = process.argv[4] ?? "kit=1";
const out = process.argv[3] ?? "/workspace/side-projects/ember-crypt-notes/screenshots/kit-panels-mocks";
mkdirSync(out, { recursive: true });
const audit = {};

const fill = () => {
  const g = window.__ec.game;
  const { makeItem, enchant } = window.__ec.items;
  const put = (list, baseId, x, y, extra = {}) => {
    let item = Object.assign(makeItem(baseId, extra.ilvl ?? 22), extra.q ? { q: extra.q } : {});
    list.push({ item, x, y });
  };
  g.player.bag.length = 0;
  put(g.player.bag, "armor", 0, 0, { q: "rare" });
  put(g.player.bag, "sword", 3, 0, { q: "magic" });
  put(g.player.bag, "ring", 5, 0, { q: "magic" });
  put(g.player.bag, "boots", 6, 2, {});
  put(g.player.bag, "amulet", 8, 0, { q: "rare" });
  put(g.player.bag, "hp_potion", 9, 4, { qty: 4 });
  put(g.player.bag, "gloves", 0, 4, {});
  put(g.player.bag, "helm", 2, 5, { q: "magic" });
  g.player.stash.length = 0;
  for (let i = 1; i < 10; i++) g.stashTabs[i] = [];
  put(g.player.stash, "great_sword", 7, 5, { q: "rare" });
  put(g.player.stash, "axe", 0, 0, { q: "magic" });
  put(g.player.stash, "shield", 2, 0, {});
  put(g.player.stash, "helm", 5, 2, { q: "magic" });
  put(g.player.stash, "boots", 8, 0, {});
  put(g.player.stash, "wand", 4, 6, { q: "rare" });
  put(g.player.stash, "ring", 0, 8, { q: "magic" });
  put(g.player.stash, "hp_potion", 2, 9, { qty: 6 });
  g.buyback.length = 0;
  for (const b of ["sword", "helm", "ring"]) { const it = Object.assign(makeItem(b, 20), { q: "magic" }); g.buyback.push(it); }
  g.player.gold = 24860;
  g.player.stashGold = 12400;
  g.player.level = 25;
  g.player.statPoints = 5;
  g.player.skillPoints = 3;
  g.maxFloor = 12;
  g.stashUnlockLevel = 25;
  g.events.changed();
};

const engines = process.env.ONLY === "webkit" ? [[webkit, "webkit"]] : [[chromium, "chromium"], ...(process.env.BOTH ? [[webkit, "webkit"]] : [])];
for (const [engine, ename] of engines) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const ev = (fn, a) => page.evaluate(fn, a);
  const shot = (n) => page.screenshot({ path: `${out}/${n}${sfx}.png` });
  const hideToast = () => ev(() => { const t = document.getElementById("toast"); if (t) { t.classList.remove("on"); t.style.transition = "none"; t.style.opacity = "0"; } });
  const tap = async (sel) => { await page.locator(sel).first().tap({ timeout: 4000 }).catch(() => page.locator(sel).first().click()); };

  // hero select (first run: no heroes)
  await page.goto(`${base}?debug&select&${kit}&cb=${Date.now()}`);
  await ev(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&select&${kit}&cb=${Date.now()}`);
  await page.waitForTimeout(1200);
  await shot("08-hero-new");
  await tap('#heroes .hcls[data-cls="berserker"]');
  await page.locator("#hero-name").fill("Ember");
  await tap('#heroes [data-hact="create"]');
  await page.waitForTimeout(1800);
  for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1200 }); } catch {} }
  await ev(fill);
  await page.waitForTimeout(300);
  await hideToast();
  await shot("10-hud-camp");

  const doAudit = async (name, rootSel) => {
    audit[`${ename}:${name}`] = await ev((rs) => {
      const root = document.querySelector(rs) ?? document.body;
      const small = [];
      for (const b of root.querySelectorAll("button, [data-act], [data-hact], input")) {
        const r = b.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.height < 40 || r.width < 40) small.push(`${b.className.toString().split(" ")[0]}${b.dataset.act ? "[" + b.dataset.act + "]" : ""}:${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      const tinyText = [];
      for (const e of root.querySelectorAll("*")) {
        if (!e.childNodes.length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const fs = parseFloat(getComputedStyle(e).fontSize);
        if (fs < 11) tinyText.push(`${e.className.toString().split(" ")[0]}:${fs}px`);
      }
      const box = root.getBoundingClientRect();
      return { smallTargets: [...new Set(small)], tinyText: [...new Set(tinyText)], box: [Math.round(box.left), Math.round(box.top), Math.round(box.right), Math.round(box.bottom)], scroll: [root.scrollHeight, root.clientHeight] };
    }, rootSel);
  };

  const open = async (tab) => { await ev((t) => window.__ec.ui.open(t), tab); await page.waitForTimeout(500); await hideToast(); };
  const close = async () => { await ev(() => window.__ec.ui.close()); await page.waitForTimeout(200); };

  await open("shop"); await shot("01-shop-gear"); await doAudit("shop", ".pbox");
  await tap('.shoprail .stabn[data-tabn="1"]'); await page.waitForTimeout(300); await shot("01-shop-magic");
  await tap('.shoprail .stabn[data-tabn="0"]'); await page.waitForTimeout(300);
  // select a vendor item -> compare sheet
  const vi = page.locator('.vgrid .gi').first();
  if (await vi.count()) { const bb = await vi.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(400); await shot("01-shop-item-selected"); await doAudit("shop-compare", ".cmpsheet"); }
  await close();

  await open("craft"); await shot("02-craft"); await doAudit("craft", ".pbox");
  const bi = page.locator('.bagwrap .gi').nth(1);
  if (await bi.count()) { const bb = await bi.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(400); await shot("02-craft-confirm"); }
  await close();

  await open("stash"); await shot("03-stash"); await doAudit("stash", ".pbox");
  const si = page.locator('.sgrid2 .gi').first();
  if (await si.count()) { const bb = await si.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(400); await shot("03-stash-item-compare"); }
  await close();

  await open("inv"); await shot("04-inventory"); await doAudit("inv", ".pbox");
  const ii = page.locator('.bagwrap .gi').nth(1);
  if (await ii.count()) { const bb = await ii.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(400); await shot("04-inventory-compare"); await doAudit("inv-compare", ".cmpsheet"); }
  await close();

  await open("char"); await shot("05-character"); await doAudit("char", ".pbox"); await close();
  await open("skills"); await shot("06-skills"); await doAudit("skills", ".pbox"); await close();
  await open("arts"); await shot("11-artifacts"); await close();
  await open("guide"); await shot("12-guide"); await close();
  await open("wp"); await shot("13-waypoint"); await close();
  await open("settings"); await shot("14-settings-today"); await close();

  // hero select with heroes
  await ev(() => window.__ec.ui.hooks?.heroes?.() ?? null);
  await page.waitForTimeout(600);
  if (!(await page.locator("#heroes:not([hidden])").count())) {
    await ev(() => { document.querySelectorAll("#heroes").forEach((h) => (h.hidden = false)); });
  }
  await shot("09-hero-select"); await doAudit("heroes", "#heroes");
  await page.keyboard.press("Escape");
  try { await tap('#heroes [data-hact="close"]'); } catch {}
  await ev(() => { const h = document.getElementById("heroes"); if (h) h.hidden = true; });

  // death screen
  await ev(() => { try { window.__ec.game.player.hp = 0; } catch (e) {} window.__ec.ui.showDeath(); });
  await page.waitForTimeout(600); await hideToast();
  await shot("07-death"); await doAudit("death", "#death");
  console.log(ename, "page errors:", errs.length, errs.slice(0, 3));
  await br.close();
}
writeFileSync(`${out}/audit.json`, JSON.stringify(audit, null, 1));

// ---- behaviour checks: every control on the kit panels still works (both engines) ----
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const ev = (fn, a) => page.evaluate(fn, a);
  let fails = 0;
  const C = (n, ok, i = "") => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", `[${ename}]`, n, i); };
  const tapSel = async (sel) => { const l = page.locator(sel).first(); await l.tap({ timeout: 4000 }).catch(() => l.click()); await page.waitForTimeout(300); };
  const tapItem = async (sel, n = 0) => { const bb = await page.locator(sel).nth(n).boundingBox(); if (!bb) return false; await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(350); return true; };
  const hideToast = () => ev(() => { const t = document.getElementById("toast"); if (t) { t.classList.remove("on"); t.style.transition = "none"; t.style.opacity = "0"; } });
  const shot = (n) => page.screenshot({ path: `${out}/${n}${sfx}.png` });
  await page.goto(`${base}?debug&select&${kit}&cb=${Date.now()}`);
  await ev(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&select&${kit}&cb=${Date.now()}`);
  await page.waitForTimeout(1200);
  await tapSel('#heroes .hcls[data-cls="berserker"]');
  await page.locator("#hero-name").fill("Ember");
  await tapSel('#heroes [data-hact="create"]');
  await page.waitForTimeout(1800);
  for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1200 }); } catch {} }
  await ev(fill);
  const kitOn = kit.includes("kit=1");
  const open = async (tab) => { await ev((t) => window.__ec.ui.open(t), tab); await page.waitForTimeout(450); await hideToast(); };
  const close = async () => { await ev(() => window.__ec.ui.close()); await page.waitForTimeout(200); };
  const hasKit = () => ev(() => !!document.querySelector(".pbody.kit"));
  const overflow = () => ev(() => { const pb = document.querySelector(".pbody"); const box = document.querySelector(".pbox").getBoundingClientRect(); return { sw: pb.scrollWidth, cw: pb.clientWidth, right: Math.round(box.right), sh: pb.scrollHeight, ch: pb.clientHeight }; });

  // shop
  await open("shop");
  C("shop: kit class " + (kitOn ? "on" : "off"), (await hasKit()) === kitOn);
  let o = await overflow(); C("shop: no sideways overflow", o.sw <= o.cw + 1, JSON.stringify(o));
  await tapSel('.shoprail .stabn[data-tabn="1"]');
  C("shop: Magic tab switches", (await ev(() => document.querySelector('.shoprail .stabn[data-tabn="1"]').classList.contains("on"))));
  await shot("01-shop-magic");
  const vendBefore = await ev(() => window.__ec.game.vendorStock.length);
  await tapItem(".vgrid .gi", 0);
  const buyVisible = await page.locator('[data-act="buy"], [data-act="buyback"]').count();
  C("shop: tapping a magic item opens its card / compare", buyVisible > 0 || (await page.locator(".cmpsheet").count()) > 0, `buy buttons ${buyVisible}`);
  await shot("01-shop-magic-selected");
  const buyBtn = page.locator('.cmpsheet [data-act="buy"], .idetail [data-act="buy"]').first();
  if (await buyBtn.count()) { await buyBtn.tap().catch(() => buyBtn.click()); await page.waitForTimeout(300); }
  const bagN = await ev(() => window.__ec.game.player.bag.length);
  C("shop: Buy works", (await ev(() => window.__ec.game.vendorStock.length)) < vendBefore, `bag ${bagN}`);
  await close(); await open("shop");
  await tapSel('.shoprail .stabn[data-tabn="0"]');
  if (kitOn) {
    await tapSel('[data-act="su-acc"][data-k="kit-shop-help"]');
    C("shop: How trading works opens", (await page.locator(".kithelp .gu-acc.open").count()) === 1);
    await shot("01-shop-help-open");
    await tapSel('[data-act="su-acc"][data-k="kit-shop-help"]');
  }
  // sell a bag item
  await tapItem(".bagwrap .grid .gi", 1);
  const sell = page.locator('[data-act="sell"]').first();
  if (await sell.count()) { await sell.tap().catch(() => sell.click()); await page.waitForTimeout(300); C("shop: Sell works", (await ev(() => window.__ec.game.buyback.length)) > 3); }
  else C("shop: Sell button reachable", false);
  await close();

  // stash
  await open("stash");
  o = await overflow(); C("stash: no sideways overflow", o.sw <= o.cw + 1, JSON.stringify(o));
  const g0 = await ev(() => ({ gold: window.__ec.game.player.gold, stash: window.__ec.game.player.stashGold }));
  await tapSel('[data-act="sg-in"]');
  const g1 = await ev(() => ({ gold: window.__ec.game.player.gold, stash: window.__ec.game.player.stashGold }));
  C("stash: Deposit moves carried gold to the stash", g1.gold === 0 && g1.stash === g0.gold + g0.stash, JSON.stringify({ g0, g1 }));
  await tapSel('[data-act="sg-out"]');
  const g2 = await ev(() => ({ gold: window.__ec.game.player.gold, stash: window.__ec.game.player.stashGold }));
  C("stash: Take moves it back", g2.stash === 0 && g2.gold === g1.stash, JSON.stringify(g2));
  await tapSel('[data-act="stash-sort"]');
  await hideToast();
  C("stash: Sort stash tab runs", true);
  await tapSel('.stabstrip .stabn[data-tabn="1"]');
  C("stash: tab 2 opens", (await ev(() => window.__ec.game.stashTab)) === 1);
  await tapSel('.stabstrip .stabn[data-tabn="0"]');
  if (kitOn) {
    await tapSel('[data-act="su-acc"][data-k="kit-stash-help"]');
    C("stash: How the stash works opens", (await page.locator(".kithelp .gu-acc.open").count()) === 1);
    await shot("03-stash-help-open");
  }
  // select a stash item and move it to the backpack
  await tapItem(".sgrid2 .gi", 0);
  await shot("03-stash-item-compare");
  const take = page.locator('[data-act="stash-take"]').first();
  const bagB = await ev(() => window.__ec.game.player.bag.length);
  if (await take.count()) { await take.tap().catch(() => take.click()); await page.waitForTimeout(300); }
  C("stash: To backpack moves the item", (await ev(() => window.__ec.game.player.bag.length)) === bagB + 1);
  await close();

  // inventory
  await open("inv");
  o = await overflow(); C("inventory: no sideways overflow", o.sw <= o.cw + 1, JSON.stringify(o));
  await tapSel('[data-act="bag-sort"]'); await hideToast();
  const ws0 = await ev(() => document.querySelector(".wset.on")?.dataset.set);
  await tapSel('.wset[data-set="1"]');
  const ws1 = await ev(() => document.querySelector(".wset.on")?.dataset.set);
  C("inventory: Weapons II tab switches the viewed set", ws0 !== ws1, `${ws0} -> ${ws1}`);
  await shot("04-inventory-set2");
  await tapSel('.wset[data-set="0"]');
  await tapItem(".bagwrap .grid .gi", 0);
  await shot("04-inventory-compare");
  C("inventory: compare sheet opens", (await page.locator(".cmpsheet").count()) === 1);
  await close();

  // craft
  await open("craft");
  o = await overflow(); C("craft: no sideways overflow", o.sw <= o.cw + 1, JSON.stringify(o));
  await tapItem(".bagwrap .grid .gi", 1);
  C("craft: tapping gear opens Brann's confirm", (await page.locator(".craftov").count()) === 1);
  await shot("02-craft-confirm");
  await close();
  C("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  console.log(ename, "fails", fails);
  await br.close();
}
