// v1.39 at 852x393 in Chromium and WebKit: create a Berserker through the real New hero screen, then use a Basic,
// Combat, Utility and Ultimate skill from the real skill buttons on the town dummy and in a dungeon.
// usage: node scripts/v139-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5191/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v139";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${base}?debug`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&select`);
  await page.waitForTimeout(1200);
  // the hero screen: New hero → Berserker
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
  await page.locator('#heroes .hcls[data-cls="berserker"]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/01-new-hero-berserker${sfx}.png` });
  const btxt = await page.locator("#heroes").innerText();
  C("New hero lists the Berserker next to the four classes", /Berserker/.test(btxt) && /Barbarian/.test(btxt) && /Wizard/.test(btxt));
  await page.locator("#hero-name").fill("Bjorn");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1500);
  try { await page.locator("#np-later").click({ timeout: 3000 }); await page.waitForTimeout(300); } catch {}
  const st = () => page.evaluate(() => { const g = __ec.game, p = g.player; return { cls: p.cls, name: p.name, res: Math.round((p.resource ?? 0) * 10) / 10, max: g.resourceMax(), lvl: p.level, mp: p.mpPots, wrath: p.bz?.wrath ?? 0, shout: p.bz?.shout ?? 0, stun: g.monsters.filter((m) => m.stunT > 0).length }; });
  const s0 = await st();
  C("the new hero is a level 1 Berserker with an empty 150 Fury bar and no mana potions", s0.cls === "berserker" && s0.name === "Bjorn" && s0.res === 0 && s0.max === 150 && s0.mp === 0, JSON.stringify(s0));
  await page.screenshot({ path: `${out}/02-camp-new-berserker${sfx}.png` });
  // spend the level 1 point on Bash in the real Skills panel
  await page.locator('.mbtn[data-tab="skills"]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-act="skill"][data-id="bzk_bash"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-act="learn"][data-id="bzk_bash"]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/03-skills-basic-bash${sfx}.png` });
  const panel = await page.locator("#panel").innerText();
  C("Skills panel: Basic / Combat Lv 6 / Utility Lv 12 / Ultimates Lv 18", /Basic/.test(panel) && /Combat\s*Lv 6/.test(panel) && /Utility\s*Lv 12/.test(panel) && /Ultimates\s*Lv 18/.test(panel), panel.slice(0, 200).replace(/\n/g, " | "));
  const slots = await page.evaluate(() => __ec.game.player.slots);
  C("learning Bash puts it on button 1", slots[0] === "bzk_bash", JSON.stringify(slots));
  await page.locator("#panel .pclose").click();
  await page.waitForTimeout(250);
  const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tap = async (sel) => { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); };
  const toDummy = () => page.evaluate(() => {
    const g = __ec.game, p = g.player;
    const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.x = d.x - 1.0; p.y = d.y; p.fx = 1; p.fy = 0; p.action = null;
  });
  await toDummy();
  await page.waitForTimeout(250);
  await tap("#btn-s0");
  await page.waitForTimeout(1100);
  const s1 = await st();
  C("Basic: Bash on the town dummy builds 20 Fury", s1.res === 20, JSON.stringify(s1));
  // level the hero up (as if played to 24) and give it a full kit; keep the same save, then use the real buttons
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 24; p.skillPoints = 0;
    p.base = { str: 90, dex: 60, vit: 60, ene: 10 };
    p.skills = { bzk_bash: 6, bzk_frenzy: 6, bzk_cleave: 4, bzk_hammer: 6, bzk_whirlwind: 4, bzk_leap: 4, bzk_war_shout: 4, bzk_iron_skin: 2, bzk_stomp: 4, bzk_quake: 3, bzk_wrath: 4, bzk_chains: 3 };
    p.skillMods = { bzk_war_shout: "bzk_shout_surge", bzk_leap: "bzk_leap_pull" };
    p.modPts = { bzk_shout_surge: 1, bzk_leap_pull: 1 };
    p.equip.main = __ec.items.makeItem("great_sword", 20);
    p.slots = ["bzk_frenzy", "bzk_hammer", "bzk_war_shout"];
    p.mainAtk = "bzk_cleave";
    p.resource = 0;
    g.events?.changed?.();
  });
  await page.waitForTimeout(300);
  await toDummy();
  await tap("#btn-s0");
  await page.waitForTimeout(1100);
  const s2 = await st();
  C("Basic: Frenzy (two-handed sword) on the dummy builds 20", s2.res === 20, JSON.stringify(s2));
  await toDummy();
  await tap("#btn-s0");
  await page.waitForTimeout(1100);
  await toDummy();
  await tap("#btn-s0");
  await page.waitForTimeout(1100);
  const s3 = await st();
  C("three Frenzy casts: 60 Fury", s3.res === 60, JSON.stringify(s3));
  await toDummy();
  await tap("#btn-s1");
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/04-hammer-slam${sfx}.png` });
  await page.waitForTimeout(1100);
  const s4 = await st();
  C("Combat: Hammer of the Ancients costs 40 (60 → 20)", s4.res === 20, JSON.stringify(s4));
  await tap("#btn-s2");
  await page.waitForTimeout(600);
  const s5 = await st();
  C("Utility: War Shout is free and starts a long buff", s5.res === 20 && s5.shout > 20, JSON.stringify(s5));
  await toDummy();
  await tap("#btn-s0");
  await page.waitForTimeout(1100);
  const s6 = await st();
  C("Fury Surge: the next Frenzy builds 30 (20 → 50)", s6.res === 50, JSON.stringify(s6));
  await page.screenshot({ path: `${out}/05-fury-surge${sfx}.png` });
  // Ultimate: Unbridled Wrath from a button
  await page.evaluate(() => { const p = __ec.game.player; p.slots = ["bzk_frenzy", "bzk_wrath", "bzk_stomp"]; p.resource = 140; __ec.game.events?.changed?.(); });
  await page.waitForTimeout(250);
  await tap("#btn-s1");
  await page.waitForTimeout(350);
  const s7 = await st();
  C("Ultimate: Unbridled Wrath is up", s7.wrath > 0, JSON.stringify(s7));
  await toDummy();
  await tap("#btn-s0");
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/06-unbridled-wrath${sfx}.png` });
  await page.waitForTimeout(900);
  // main ⚔ button holds Cleave
  await toDummy();
  await tap("#btn-attack");
  await page.waitForTimeout(900);

  // the dungeon: Stomp stuns a real pack, Leap Pull, Combat and Ultimates work there too
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    g.goDungeon(1);
    const near = g.monsters.filter((m) => m.state !== "dead").sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const m = near[0];
    p.x = m.x - 1.2; p.y = m.y; p.action = null;
    for (const o of near.slice(0, 6)) { o.maxHp = o.hp = 1e6; o.dmgMin = o.dmgMax = 0; o.x = m.x + (Math.random() - 0.5) * 1.5; o.y = m.y + (Math.random() - 0.5) * 1.5; o.state = "chase"; }
    p.hp = 9999; p.resource = 120;
  });
  await page.waitForTimeout(300);
  await tap("#btn-s2");
  await page.waitForTimeout(150);
  const s8 = await st();
  C("Utility in a dungeon: Ground Stomp stuns the pack", s8.stun >= 1, JSON.stringify(s8));
  await page.screenshot({ path: `${out}/07-dungeon-stomp${sfx}.png` });
  await page.evaluate(() => { const p = __ec.game.player; p.slots = ["bzk_cleave", "bzk_leap", "bzk_quake"]; p.action = null; __ec.game.events?.changed?.(); });
  await page.waitForTimeout(250);
  await tap("#btn-s0");
  await page.waitForTimeout(900);
  const s9 = await st();
  C("Basic in a dungeon: Cleave builds Fury", s9.res > 120, JSON.stringify(s9));
  await tap("#btn-s1");
  await page.waitForTimeout(800);
  const s10 = await st();
  C("Combat in a dungeon: Leap Attack costs 40", s10.res === Math.min(150, s9.res) - 40, JSON.stringify(s10));
  await tap("#btn-s2");
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/08-dungeon-earthquake${sfx}.png` });
  const cd = await page.evaluate(() => (__ec.game.sorcCd.bzk_quake ?? 0) > __ec.game.time);
  C("Ultimate in a dungeon: Earthquake goes on its 5 s cooldown", cd);
  // the char sheet reads Fury
  await page.locator('.mbtn[data-tab="char"]').click();
  await page.waitForTimeout(400);
  const sheet = await page.evaluate(() => [...document.querySelectorAll(".kv")].find((e) => /Fury/.test(e.textContent))?.textContent ?? "");
  C("Char sheet shows Fury x / 150", /Fury\s*\d+\s*\/\s*150/.test(sheet), sheet);
  await page.locator("#panel .pclose").click();
  await page.waitForTimeout(250);
  // a skills panel with modifiers at level 24
  await page.locator('.mbtn[data-tab="skills"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-act="stree"][data-tree="butility"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-act="selmod"][data-mod="bzk_shout_surge"]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/09-skills-fury-surge${sfx}.png` });
  const mtxt = await page.locator("#panel").innerText();
  C("Fury Surge modifier page opens", /Fury Surge/.test(mtxt) && /rage/i.test(mtxt) && /×1\.5/.test(mtxt), mtxt.slice(0, 300).replace(/\n/g, " | "));
  await page.locator("#panel .pclose").click();
  console.log(`[${ename}] errors:`, errs.length);
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);
