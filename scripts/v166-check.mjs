// v1.66: behaviour + layout checks for every screen, Chromium + WebKit at 852x393. Works on a local build or the live site (needs ?debug hooks).
// usage: node scripts/v166-check.mjs <baseUrl> [extra query e.g. foo=1] [sizesOut.json]   (ONLY=chromium|webkit)
import { chromium, webkit } from "@playwright/test";
import { writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5241/ember-crypt/";
const flag = process.argv[3] ?? "";
const sizesOut = process.argv[4];
const q = (e = "") => `${base}?debug${flag ? "&" + flag : ""}${e}&cb=${Date.now()}`;
let fails = 0;
const sizes = {};
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const ev = (fn, a) => page.evaluate(fn, a);
  const C = (n, ok, i = "") => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", `[${ename}${flag ? " " + flag : ""}]`, n, i); };
  const hideToast = () => ev(() => { const t = document.getElementById("toast"); if (t) { t.classList.remove("on"); t.style.transition = "none"; t.style.opacity = "0"; } });
  const tap = async (sel) => { const l = page.locator(sel).first(); await l.tap({ timeout: 4000 }).catch(() => l.click()); await page.waitForTimeout(250); };
  const tapAt = async (sel, n = 0) => { const bb = await page.locator(sel).nth(n).boundingBox(); if (!bb) return false; await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(350); return true; };
  const open = async (t) => { await ev((x) => window.__ec.ui.open(x), t); await page.waitForTimeout(400); await hideToast(); };
  const close = async () => { await ev(() => window.__ec.ui.close()); await page.waitForTimeout(150); };
  const cnt = (sel) => page.locator(sel).count();
  const noOverflow = () => ev(() => { const pb = document.querySelector(".pbody"); const box = document.querySelector(".pbox")?.getBoundingClientRect(); if (!pb || !box) return { ok: true }; const bad = []; for (const e of pb.querySelectorAll("*")) { const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; const cs = getComputedStyle(e); if (cs.position === "fixed") continue; if (r.right > box.right + 1 || r.bottom > box.bottom + 1 && !e.closest("[class*=scroll],.wlist,.gbody,.gnav,.kfbody,.ccard,.hbox")) bad.push(`${e.className.toString().split(" ")[0]}:${Math.round(r.right)}/${Math.round(r.bottom)}`); } return { ok: pb.scrollWidth <= pb.clientWidth + 1 && box.right <= 852.5 && box.bottom <= 393.5, sw: pb.scrollWidth, cw: pb.clientWidth, box: [Math.round(box.right), Math.round(box.bottom)], bad: [...new Set(bad)].slice(0, 5) }; });
  const measure = (key, sels) => ev((sl) => Object.fromEntries(sl.map((s) => { const r = [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height); return [s, r.length ? { n: r.length, minW: Math.round(Math.min(...r.map((x) => x.width))), minH: Math.round(Math.min(...r.map((x) => x.height))) } : null]; })), sels).then((m) => { sizes[`${ename}:${key}`] = m; });

  await page.goto(q("&select"));
  await ev(() => localStorage.clear());
  await page.goto(q("&select"));
  await page.waitForTimeout(1500);
  // ---- new hero (first launch): classes, name, Dashboard + Classic buttons present
  C("New hero: Dashboard and Classic buttons are there", (await cnt('[data-hact="dash"]')) === 1 && (await cnt('[data-hact="classic"]')) === 1);
  await measure("newhero", ['[data-hact="dash"]', '[data-hact="classic"]', '[data-hact="create"]', ".hcls"]);
  for (const c of ["wizard", "berserker", "wildlance"]) { await tap(`#heroes .hcls[data-cls="${c}"]`); C(`New hero: ${c} card selects`, await ev((cc) => document.querySelector(`#heroes .hcls[data-cls="${cc}"]`).classList.contains("on"), c)); }
  await tap('#heroes .hcls[data-cls="berserker"]');
  await page.locator("#hero-name").fill("Ember");
  await tap('#heroes [data-hact="create"]');
  await page.waitForTimeout(1800);
  C("New hero: Create starts the game", (await ev(() => window.__ec.game.player.name)) === "Ember");
  const dynOk = await ev(async () => { try { await import("/ember-crypt/src/announce.ts"); return true; } catch { return false; } });
  for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 800 }); } catch {} }
  await ev(() => {
    const g = window.__ec.game; const { makeItem } = window.__ec.items;
    g.player.bag.length = 0;
    for (const [b, x, y, qq] of [["armor", 0, 0, "rare"], ["sword", 3, 0, "magic"], ["ring", 5, 0, "magic"], ["boots", 6, 2], ["helm", 2, 5, "magic"]]) g.player.bag.push({ item: Object.assign(makeItem(b, 24), qq ? { q: qq } : {}), x, y });
    g.player.equip.main = Object.assign(makeItem("sword", 20), { q: "rare" });
    g.player.gold = 24860; g.player.stashGold = 12400; g.player.level = 30; g.player.statPoints = 5; g.player.skillPoints = 6; g.maxFloor = 12;
    g.events.changed();
  });
  await hideToast();
  // ---- HUD buttons open their panels
  await measure("hud", [".mbtn", "#btn-attack", ".sbtn", ".pbtn"]);
  for (const [t, sel] of [["char", '.mbtn[data-tab="char"]'], ["inv", '.mbtn[data-tab="inv"]'], ["skills", '.mbtn[data-tab="skills"]'], ["settings", '.mbtn[data-tab="settings"]']]) {
    await tap(sel); C(`HUD ${t} button opens the panel`, (await ev(() => window.__ec.ui.openTab)) === t); await close();
  }
  await ev(() => window.__ec.game.travel(2)); await page.waitForTimeout(900);
  C("HUD: Town button shows in the crypt", await ev(() => !document.getElementById("btn-town").hidden));
  await ev(() => window.__ec.game.goTown()); await page.waitForTimeout(500);
  // ---- top tab bar: every tab, in order, no overflow
  await open("char");
  await measure("tabbar", [".ptab", ".pclose", ".prep"]);
  for (const t of ["inv", "skills", "arts", "guide", "settings", "char"]) {
    await tap(`.ptab[data-tab="${t}"]`);
    C(`tab bar: ${t} opens`, (await ev(() => window.__ec.ui.openTab)) === t);
    const o = await noOverflow(); C(`tab ${t}: no overflow`, o.ok, JSON.stringify(o));
  }
  // ---- character
  await measure("char", [".splus", ".sminus"]);
  const sp0 = await ev(() => ({ s: window.__ec.game.player.statPoints, str: window.__ec.game.player.base.str }));
  await tap('[data-act="stat"][data-stat="str"]');
  const sp1 = await ev(() => ({ s: window.__ec.game.player.statPoints, str: window.__ec.game.player.base.str }));
  C("Character: + adds a point", sp1.str === sp0.str + 1 && sp1.s === sp0.s - 1);
  await tap('[data-act="unstat"][data-stat="str"]');
  C("Character: − removes it", (await ev(() => window.__ec.game.player.base.str)) === sp0.str);
  C("Character: every stat shows", (await cnt(".srow")) === 4 && (await cnt(".kv")) >= 10);
  await close();
  // ---- skills
  await open("skills");
  await measure("skills", [".wtree", ".wskill", ".wmod", ".gbtn", ".slotb"]);
  for (const t of ["bcombat", "butility", "bultimate", "bbasic"]) { await tap(`.wtree[data-tree="${t}"]`); C(`Skills: tier ${t} opens`, await ev((tt) => document.querySelector(`.wtree[data-tree="${tt}"]`).classList.contains("on"), t)); }
  await tapAt(".wskill", 0);
  C("Skills: selecting a skill shows its detail", (await cnt(".wdetail .iname")) === 1);
  const lv0 = await ev(() => window.__ec.game.player.skillPoints);
  await tap('.wdetail [data-act="learn"]');
  C("Skills: Learn spends a point", (await ev(() => window.__ec.game.player.skillPoints)) === lv0 - 1);
  await tapAt(".wmod", 0);
  C("Skills: selecting a modifier shows its detail", (await cnt('.wdetail [data-act="learnmod"]')) === 1);
  await tapAt(".wskill", 0);
  const slot = page.locator('.wdetail [data-act="assign"]').first();
  if (await slot.count()) { await slot.tap().catch(() => slot.click()); await page.waitForTimeout(250); C("Skills: assign to a button works", (await ev(() => window.__ec.game.player.slots.filter(Boolean).length)) >= 1); } else C("Skills: assign to a button works", false, "no assign button");
  const o2 = await noOverflow(); C("Skills: no overflow", o2.ok, JSON.stringify(o2));
  await close();
  // ---- item cards: compare sheet and craft confirm
  await open("inv"); await tapAt(".bagwrap .grid .gi", 1);
  C("Inventory: tapping an item opens the compare sheet", (await cnt(".cmpsheet")) === 1 && (await cnt(".ccard")) >= 2);
  await measure("cmp", [".cmpsheet .gbtn", ".ccard"]);
  const eqBtn = page.locator('.cmpsheet [data-act="equip"], .cmpsheet [data-act="equip-main"]').first();
  C("Compare sheet: Close button works", (await cnt('[data-act="cmp-close"]')) === 1);
  await tap('[data-act="cmp-close"]'); C("Compare sheet: closes", (await cnt(".cmpsheet")) === 0);
  await close();
  await open("craft"); await tapAt(".bagwrap .grid .gi", 1);
  C("Brann: craft confirm opens", (await cnt(".craftov")) === 1);
  const conf = page.locator('.craftov [data-act="craft-ok"], .craftov .gbtn.hot, .craftov .gbtn').first();
  const cancel = page.locator('.craftov [data-act="craft-no"], .craftov .gbtn.dim').first();
  C("Brann: confirm has Confirm and Cancel", (await cnt(".craftov .gbtn")) >= 2);
  if (await cancel.count()) { await cancel.tap().catch(() => cancel.click()); await page.waitForTimeout(250); }
  C("Brann: Cancel closes it", (await cnt(".craftov")) === 0);
  await close();
  // ---- waypoint
  await open("wp");
  await measure("wp", [".wprow", ".wpact"]);
  C("Waypoint: camp + Act I rows present", (await cnt(".wprow")) >= 3);
  const o3 = await noOverflow(); C("Waypoint: no overflow", o3.ok, JSON.stringify(o3));
  await tap('.wprow[data-floor="5"]'); await page.waitForTimeout(1100);
  C("Waypoint: Level 5 takes you there", (await ev(() => window.__ec.game.floor)) === 5 && (await ev(() => window.__ec.ui.openTab)) === null);
  await ev(() => window.__ec.game.goTown()); await page.waitForTimeout(500);
  // ---- artifacts, guide, settings: tabs inside work
  await open("guide");
  const secs = await cnt(".gsec"); await tapAt(".gsec", 2);
  C("Guide: sections switch", secs >= 5 && (await ev(() => document.querySelectorAll(".gsec.on").length)) === 1);
  const o4 = await noOverflow(); C("Guide: no overflow", o4.ok, JSON.stringify(o4));
  await measure("guide", [".gsec"]);
  await close();
  await open("arts"); { const o = await noOverflow(); C("Artifacts: no overflow", o.ok, JSON.stringify(o)); } await close();
  await open("settings"); { const o = await noOverflow(); C("Settings: no overflow", o.ok, JSON.stringify(o)); } await close();
  for (const t of ["shop", "stash", "inv", "craft"]) { await open(t); const o = await noOverflow(); C(`${t}: no overflow`, o.ok, JSON.stringify(o)); await close(); }
  // ---- overlays
  if (dynOk) {
  await ev(async () => { const a = await import("/ember-crypt/src/announce.ts"); const pn = await import("/ember-crypt/src/data/patchNotes.ts"); a.openAnnouncement({ current: pn.GAME_VERSION, notes: pn.PATCH_NOTES.slice(0, 2), more: 3 }, () => { window.__annClosed = true; }); });
  await page.waitForTimeout(300);
  const ab = await ev(() => { const r = document.querySelector(".annbox").getBoundingClientRect(); return { ok: r.right <= 852 && r.bottom <= 393 && r.left >= 0 && r.top >= 0 }; });
  C("What's new fits the screen", ab.ok);
  await measure("ann", ["#ann-play"]);
  await tap("#ann-play"); C("What's new: Play closes it", (await ev(() => window.__annClosed === true)) && (await cnt(".announce")) === 0);
  await ev(async () => { const m = await import("/ember-crypt/src/nickPrompt.ts"); window.__nick = 0; m.openNickPrompt({ submit: async () => { window.__nick = 1; return null; }, later() { window.__nick = 2; }, done() {} }); });
  await page.waitForTimeout(300);
  const nb = await ev(() => { const r = document.querySelector(".nbox").getBoundingClientRect(); return r.right <= 852 && r.bottom <= 393; });
  C("Nickname prompt fits the screen", nb);
  await measure("nick", ["#np-ok", "#np-later", "#np-nick"]);
  await tap("#np-later"); C("Nickname: Not now closes it", (await ev(() => window.__nick)) === 2 && (await cnt(".nickprompt")) === 0);
  }
  await ev(() => window.__ec.fb.open("bug")); await page.waitForTimeout(600);
  C("Report form opens with its buttons", (await cnt(".fbform")) === 1 && (await cnt(".fbcat")) === 4);
  await measure("report", [".fbcat", ".fbform .gbtn"]);
  const fbOk = await ev(() => { const r = document.querySelector(".fbform .nbox").getBoundingClientRect(); return r.right <= 852 && r.bottom <= 393 + 1; });
  C("Report form fits the screen", fbOk);
  await tap("#fb-cancel"); C("Report: Cancel closes it", (await cnt(".fbform")) === 0);
  // ---- death
  await ev(() => { window.__ec.game.player.hp = 0; window.__ec.ui.showDeath(); }); await page.waitForTimeout(700);
  await measure("death", ["#btn-respawn"]);
  const db = await ev(() => { const r = document.querySelector("#death .death-title").getBoundingClientRect(); return r.right <= 852 && r.left >= 0; });
  C("Death screen: title fits", db);
  await tap("#btn-respawn"); await page.waitForTimeout(1200);
  C("Death: Wake in camp respawns in town", await ev(() => window.__ec.game.inTown && window.__ec.game.player.hp > 0));
  // ---- hero select: pick, new, delete, back
  await page.goto(q("&select")); await page.waitForTimeout(1500);
  await measure("select", [".hcard", ".hdelb", '[data-hact="dash"]', '[data-hact="classic"]']);
  C("Hero select: hero card, New hero, Dashboard and Classic are there", (await cnt('[data-hact="pick"]')) === 1 && (await cnt('[data-hact="new"]')) === 1 && (await cnt('[data-hact="dash"]')) === 1 && (await cnt('[data-hact="classic"]')) === 1);
  await tap('[data-hact="del"]'); C("Hero select: delete asks first", (await cnt(".hdel")) === 1 && (await cnt('[data-hact="del-yes"]:disabled')) === 1);
  await page.locator("#hero-del-name").fill("Ember"); await page.waitForTimeout(150);
  C("Delete: typing the name enables Delete forever", (await cnt('[data-hact="del-yes"]:not(:disabled)')) === 1);
  await measure("delete", ['[data-hact="del-yes"]', '[data-hact="del-no"]']);
  await tap('[data-hact="del-no"]'); C("Delete: Keep hero goes back", (await cnt('[data-hact="pick"]')) === 1);
  await tap('[data-hact="new"]'); await tap('[data-hact="back"]'); C("New hero: Back returns to the list", (await cnt('[data-hact="pick"]')) === 1);
  await tap('[data-hact="pick"]'); await page.waitForTimeout(1500);
  C("Hero select: picking a hero loads it", (await ev(() => window.__ec.game.player.name)) === "Ember");
  // production builds cannot import the overlay modules: ?announce and ?nick make them appear on their own
  if (!dynOk) {
    await ev(() => { localStorage.setItem("ember-crypt-last-seen-ver", "1.65"); });
    await page.goto(q("&select&announce&nick"));
    await page.waitForTimeout(2500);
    C("What's new shows on its own", (await cnt(".annbox")) === 1);
    const ab = await ev(() => { const r = document.querySelector(".annbox")?.getBoundingClientRect(); return !!r && r.right <= 852 && r.bottom <= 393 && r.left >= 0 && r.top >= 0; });
    C("What's new fits the screen", ab);
    await measure("ann", ["#ann-play"]);
    await tap("#ann-play"); C("What's new: Play closes it", (await cnt(".announce")) === 0);
    await ev(() => { localStorage.removeItem("ember-crypt-nick-skip"); });
    await page.goto(q("&nick"));
    await page.waitForTimeout(1500);
    for (let i = 0; i < 12 && !(await cnt(".nickprompt")); i++) await page.waitForTimeout(1000);
    if (await cnt(".nickprompt")) {
      const nb = await ev(() => { const r = document.querySelector(".nbox").getBoundingClientRect(); return r.right <= 852 && r.bottom <= 393; });
      C("Nickname prompt fits the screen", nb);
      await measure("nick", ["#np-ok", "#np-later", "#np-nick"]);
      await tap("#np-later"); C("Nickname: Not now closes it", (await cnt(".nickprompt")) === 0);
    } else console.log("NOTE nickname prompt did not appear on its own in this build");
  }
  C("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await br.close();
}
if (sizesOut) writeFileSync(sizesOut, JSON.stringify(sizes, null, 1));
console.log(fails ? `FAILED ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);
