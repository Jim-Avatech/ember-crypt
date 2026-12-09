// v1.66: screenshots of every screen at 852x393, Chromium + WebKit.
// usage: node scripts/v166-shots.mjs <baseUrl> <outDir> [flag e.g. kit=2]   (ONLY=chromium|webkit)
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5241/ember-crypt/";
const out = process.argv[3];
const flag = process.argv[4] ?? "";
mkdirSync(out, { recursive: true });
const q = (e = "") => `${base}?debug${flag ? "&" + flag : ""}${e}&cb=${Date.now()}`;
const fillBag = () => {
  const g = window.__ec.game;
  const { makeItem } = window.__ec.items;
  const put = (list, baseId, x, y, qq, ilvl = 24) => list.push({ item: Object.assign(makeItem(baseId, ilvl), qq ? { q: qq } : {}), x, y });
  g.player.bag.length = 0;
  put(g.player.bag, "armor", 0, 0, "rare"); put(g.player.bag, "sword", 3, 0, "magic"); put(g.player.bag, "ring", 5, 0, "magic");
  put(g.player.bag, "boots", 6, 2); put(g.player.bag, "amulet", 8, 0, "rare"); put(g.player.bag, "hp_potion", 9, 4); put(g.player.bag, "helm", 2, 5, "magic");
  g.player.gold = 24860; g.player.stashGold = 12400; g.player.level = 25; g.player.statPoints = 5; g.player.skillPoints = 4; g.maxFloor = 12; g.stashUnlockLevel = 25;
  g.events.changed();
};
const engines = [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY);
const errsAll = [];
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
  const tap = async (sel) => { const l = page.locator(sel).first(); await l.tap({ timeout: 4000 }).catch(() => l.click()); await page.waitForTimeout(250); };
  const tapAt = async (sel, n = 0) => { const bb = await page.locator(sel).nth(n).boundingBox(); if (!bb) return false; await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(350); return true; };
  const open = async (t) => { await ev((x) => window.__ec.ui.open(x), t); await page.waitForTimeout(450); await hideToast(); };
  const close = async () => { await ev(() => window.__ec.ui.close()); await page.waitForTimeout(200); };
  const skip = async () => { for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1000 }); } catch {} } };
  const newHero = async (cls, name) => {
    const nw = page.locator('#heroes [data-hact="new"]');
    if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
    await page.locator(`#heroes .hcls[data-cls="${cls}"]`).click();
    await page.locator("#hero-name").fill(name);
    await page.locator('#heroes [data-hact="create"]').click();
    await page.waitForTimeout(1800);
  };
  // fresh: what's-new card and nickname prompt are shown on a first launch (never closed by a click on the page)
  await page.goto(q("&select"));
  await ev(() => { localStorage.clear(); });
  await page.goto(q("&select"));
  await page.waitForTimeout(1500);
  await shot("20-hero-new-first");               // no heroes yet: New hero with Dashboard + Classic
  await newHero("berserker", "Ember");
  await page.waitForTimeout(500);
  const dynOk = await ev(async () => { try { await import("/ember-crypt/src/announce.ts"); return true; } catch { return false; } }); // production builds (and the live site) cannot open these by hand
  if (dynOk) {
  // overlays that only show on a first launch / after a new version: opened by hand through the dev server's modules
  await ev(async () => {
    const a = await import("/ember-crypt/src/announce.ts"); const pn = await import("/ember-crypt/src/data/patchNotes.ts");
    a.openAnnouncement({ current: pn.GAME_VERSION, notes: pn.PATCH_NOTES.slice(0, 2), more: 3 }, () => {});
  });
  await page.waitForTimeout(500); await shot("21-whatsnew"); await page.locator("#ann-play").click(); await page.waitForTimeout(400);
  await ev(async () => { const m = await import("/ember-crypt/src/nickPrompt.ts"); m.openNickPrompt({ submit: async () => null, later() {}, done() {} }); });
  await page.waitForTimeout(400); await shot("22-nickname"); await page.locator("#np-later").click(); await page.waitForTimeout(400);
  await ev(async () => { const f = await import("/ember-crypt/src/feedbackUi.ts"); f.showFeedbackCard({ kind: "death", onReport() {} }); });
  await page.waitForTimeout(500); await shot("23-feedback-card"); await ev(() => document.querySelector(".fbx")?.click()); await page.waitForTimeout(300);
  }
  await ev(() => { localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: false })); });
  await skip();
  await ev(fillBag);
  await hideToast();
  await page.waitForTimeout(300);
  await shot("01-hud-camp");
  await ev(() => window.__ec.game.travel(3));
  await page.waitForTimeout(1200); await hideToast();
  await shot("01-hud-crypt");
  await ev(() => window.__ec.game.goTown());
  await page.waitForTimeout(600);
  // tabs and panels
  await open("char"); await shot("02-character");
  await tap('[data-act="stat"][data-stat="str"]'); await close();
  await open("skills"); await shot("03-skills");
  await tapAt(".wskill", 1); await shot("03-skills-skill");
  await tapAt(".wmod", 0); await shot("03-skills-mod");
  await tap('.wtree[data-tree="bcombat"]'); await shot("03-skills-combat");
  await close();
  // item cards: compare sheet (bag item vs equipped), craft confirm
  await ev(() => { const g = window.__ec.game; const { makeItem } = window.__ec.items; g.player.equip.main = Object.assign(makeItem("sword", 20), { q: "rare" }); g.player.equip.armor = Object.assign(makeItem("armor", 18), { q: "magic" }); g.events.changed(); });
  await open("inv"); await tapAt(".bagwrap .grid .gi", 1); await shot("04-item-compare");
  await tapAt(".gi", 0); await close();
  await open("shop"); await tapAt(".vgrid .gi", 2); await shot("04-item-shop-compare"); await close();
  await open("craft"); await tapAt(".bagwrap .grid .gi", 1); await shot("04-craft-confirm"); await close();
  await open("wp"); await shot("05-waypoint"); await close();
  await open("arts"); await shot("06-artifacts"); await close();
  await open("guide"); await shot("07-guide"); await close();
  await open("settings"); await shot("08-settings"); await close();
  await open("shop"); await shot("09-shop"); await close();
  await open("stash"); await shot("09-stash"); await close();
  await open("inv"); await shot("09-inventory"); await close();
  // report form
  await ev(() => window.__ec.fb.open("bug")); await page.waitForTimeout(700); await shot("10-report");
  await ev(() => document.querySelector("#fb-cancel")?.click()); await page.waitForTimeout(400);
  // wildlance hero: HUD with the stance gem, skills with stance-flavoured trees
  await ev(() => window.__ec.ui.hooks?.heroes?.()); 
  await page.goto(q("&select")); await page.waitForTimeout(1500);
  await shot("11-hero-select");
  await tap('#heroes [data-hact="del"]'); await page.waitForTimeout(300); await shot("12-hero-delete"); await tap('#heroes [data-hact="del-no"]');
  await tap('#heroes [data-hact="new"]'); await page.waitForTimeout(300); await shot("13-hero-new");
  await page.locator('#heroes .hcls[data-cls="wildlance"]').click(); await page.waitForTimeout(250); await shot("13-hero-new-wildlance");
  await newHero("wildlance", "Lance");
  await skip();
  await ev(() => { const g = window.__ec.game; g.player.level = 25; g.player.skillPoints = 6; g.maxFloor = 12; g.events.changed(); });
  await ev(() => window.__ec.game.travel(2)); await page.waitForTimeout(1200); await hideToast();
  await shot("14-hud-wildlance");
  await open("skills"); await shot("15-skills-wildlance");
  await tapAt(".wskill", 0); await tapAt(".wmod", 1); await shot("15-skills-wildlance-mod"); await close();
  await open("char"); await shot("16-character-wildlance"); await close();
  // death
  await ev(() => { try { window.__ec.game.player.hp = 0; } catch (e) {} window.__ec.ui.showDeath(); });
  await page.waitForTimeout(700); await hideToast(); await shot("17-death");
  console.log(ename, "page errors:", errs.length, errs.slice(0, 3));
  errsAll.push(...errs);
  await br.close();
}
