// v1.59 Wildlance AoE trim + short skill-button labels + screenshots at 852x393 in Chromium and WebKit. Works on a local build or the live site:
// the live build is first checked for no debug hooks (plain URL), then driven with ?debug for the fight.
// Creates a Wildlance from hero select, fights with each element (tapping the stance gem in the old mana button's
// spot), fires a spend-all skill and an Ultimate, opens her skill tree, and checks the HUD (no mana button, the gem
// where it was, the teal Surge ring around her).
// usage: node scripts/v159-live.mjs [url] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.argv[2] ?? "https://jim-avatech.github.io/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v159-live";
const isLive = /github\.io/.test(url);
mkdirSync(out, { recursive: true });
let fail = 0;
const results = [];
const check = (n, ok, i = "") => { if (!ok) fail++; results.push({ n, ok, i }); console.log(ok ? "PASS" : "FAIL", n, i); };
const q = (extra) => `${url}?${extra}&cb=${Date.now()}`;

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const shot = (name) => page.screenshot({ path: `${out}/${name}${sfx}.png` });

  if (isLive) {
    await page.goto(q("plain"));
    await page.waitForTimeout(1500);
    C("live build has no debug hooks without ?debug", await page.evaluate(() => typeof window.__ec === "undefined"));
  }
  await page.goto(q("debug"));
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.59"); });
  await page.goto(q("debug&select"));
  await page.waitForTimeout(1500);
  const ver = await page.evaluate(() => document.body.innerText.match(/v?1\.5\d/)?.[0] ?? "");
  const nw = page.locator('#heroes [data-hact="new"]');
  if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
  const card = page.locator('#heroes .hcls[data-cls="wildlance"]');
  C("hero select lists the Wildlance", (await card.count()) === 1);
  await card.click();
  await page.waitForTimeout(300);
  await shot("01-hero-select");
  await page.locator("#hero-name").fill("Kaya");
  await page.locator('#heroes [data-hact="create"]').click();
  await page.waitForTimeout(1800);
  try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}
  try { await page.locator("#ann-play").click({ timeout: 1500 }); } catch {}
  const start = await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    return { cls: p.cls, name: p.name, main: p.equip.main?.baseId, usesMana: g.usesMana(), res: g.resourceName(), max: g.resourceMax(), color: g.resourceColor(), ver: __ec.data ? "" : "" };
  });
  C("created a Wildlance with a spear, Surge (teal, 150) and no mana", start.cls === "wildlance" && start.name === "Kaya" && start.main === "spear" && !start.usesMana && start.res === "Surge" && start.max === 150 && start.color === "#3fd9c4", JSON.stringify(start));

  // a level-20 Wildlance in a dungeon with a harmless pack in front of her
  await page.evaluate(() => {
    const g = __ec.game, p = g.player;
    p.level = 20;
    p.base = { str: 80, dex: 70, vit: 60, ene: 10 };
    p.skills = { wl_jab: 6, wl_sweep: 6, wl_skewer: 4, wl_fall: 5, wl_nova: 5, wl_lance: 3, wl_ward: 2, wl_tempo: 2, wl_mark: 2, wl_tempest: 2, wl_sky: 1, wl_conv: 1 };
    p.skillPoints = 10;
    g.learnMod("wl_nova", "wl_nova_mega");
    p.slots = ["wl_nova", "wl_tempest", "wl_fall"];
    p.mainAtk = "wl_sweep";
    g.goDungeon(6);
    window.__wlPack = () => {
      const g = __ec.game, p = g.player;
      for (const m of g.monsters) { m.x = -99; m.y = -99; m.state = "idle"; m.hp = 0; m.state = "dead"; }
      g.monsters = g.monsters.filter((m) => m.state !== "dead");
      const ms = [];
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        let x = p.x + Math.cos(a) * 1.6, y = p.y + Math.sin(a) * 1.6;
        if (g.blocked(x, y, 0.3)) { x = p.x + 0.4 + i * 0.3; y = p.y; }
        const m = g.spawn("zombie", 6, x, y, 77);
        m.hp = m.maxHp = 1e6; m.dmgMin = m.dmgMax = 0; m.def = { ...m.def, speed: 0 }; m.state = "chase";
        ms.push(m);
      }
      return ms.length;
    };
    window.__wlPack();
  });
  await page.waitForTimeout(300);

  // the HUD: the mana button is gone and the stance gem sits in its spot; the Surge ring is teal
  const hud = await page.evaluate(() => {
    const mp = document.getElementById("btn-mp"), eb = document.getElementById("btn-elem");
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    const cs = getComputedStyle(eb);
    return { mpShown: !!mp && getComputedStyle(mp).display !== "none", elemShown: !!eb && !eb.hidden && cs.display !== "none", elem: eb ? r(eb) : null, right: cs.right, bottom: cs.bottom, label: eb?.innerText };
  });
  // where a mana class has its button (measured on the same page by showing it for a moment)
  const mpSpot = await page.evaluate(() => {
    const mp = document.getElementById("btn-mp");
    const old = [mp.style.display, mp.className];
    mp.style.display = ""; mp.classList.remove("hidden");
    const b = mp.getBoundingClientRect();
    mp.style.display = old[0]; mp.className = old[1];
    return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
  });
  C("no mana button for the Wildlance", !hud.mpShown);
  C("the stance gem shows in the mana button's spot", hud.elemShown && hud.elem && Math.abs(hud.elem.x - mpSpot.x) <= 2 && Math.abs(hud.elem.y - mpSpot.y) <= 2, JSON.stringify({ gem: hud.elem, mp: mpSpot, label: hud.label }));
  await page.evaluate(() => { const g = __ec.game; g.player.resource = 100; g.player.hp = g.derived().maxHp; });
  await page.waitForTimeout(250);
  await shot("02-hud-gem-and-surge-ring");
  const labs = await page.evaluate(() => [...document.querySelectorAll(".sbtn .n")].map((n) => n.textContent));
  C("HUD skill buttons use short labels (Tempest, Nova) and not the full names", labs.includes("Tempest") && labs.includes("Nova") && labs.includes("Spearfall") && !labs.some((s) => /Tempest of|Resonant Nova|Splitting Lance|Elemental Ward|Primal Convergence/.test(s ?? "")), JSON.stringify(labs));

  // fight with each element: tap the gem, swing, check the status on the pack
  const ELEMS = [["fire", "Fire"], ["light", "Lightning"], ["cold", "Frost"], ["poison", "Poison"]];
  for (let i = 0; i < ELEMS.length; i++) {
    const [el, name] = ELEMS[i];
    if (i > 0) { await page.locator("#btn-elem").tap(); await page.waitForTimeout(200); }
    if (el === "poison") await page.evaluate(() => { __ec.game.player.level = 20; });
    const r = await page.evaluate(async (el) => {
      const g = __ec.game, p = g.player;
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      window.__wlPack();
      const ms = g.monsters.filter((m) => m.state !== "dead");
      p.action = null;
      for (let k = 0; k < 3; k++) { p.action = null; g.castSkill("wl_sweep", g.derived()); await wait(380); }
      const st = ms.map((m) => ({ burn: !!(m.burn && m.burn.t > 0), shock: !!(m.taken && m.taken.t > 0 && m.taken.all > 0), chill: (m.chillT ?? 0) > 0, poison: (m.poisons?.length ?? 0) > 0, hurt: m.maxHp - m.hp }));
      return { stance: g.stance(), label: document.querySelector("#btn-elem b")?.textContent, st, surge: p.resource };
    }, el);
    const key = el === "fire" ? "burn" : el === "light" ? "shock" : el === "cold" ? "chill" : "poison";
    C(`${name}: the gem shows ${name} and her hits apply it`, r.stance === el && r.label === name && r.st.some((s) => s[key] && s.hurt > 0), JSON.stringify({ stance: r.stance, label: r.label, any: r.st.filter((s) => s[key]).length, surge: Math.round(r.surge) }));
    await shot(`0${3 + i}-combat-${el}`);
  }
  await page.locator("#btn-elem").tap(); // back to Fire
  await page.waitForTimeout(150);

  // a spend-all skill: Mega Slam with a full bar spends everything
  const sa = await page.evaluate(async () => {
    const g = __ec.game, p = g.player;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    window.__wlPack();
    const ms = g.monsters.filter((m) => m.state !== "dead");
    p.action = null;
    p.resource = 150;
    const ok = g.castSkill("wl_nova", g.derived());
    const after = p.resource;
    await wait(120);
    return { ok, after, hurt: ms.reduce((a, m) => a + (m.maxHp - m.hp), 0) };
  });
  C("spend-all (Mega Slam) fires with a full bar, spends it all and hits the pack", sa.ok && sa.after === 0 && sa.hurt > 0, JSON.stringify(sa));
  await shot("07-spend-all-mega-slam");
  await page.waitForTimeout(600);

  // an Ultimate: Tempest of Spears (the three share one 6.5 s cooldown)
  const ult = await page.evaluate(async () => {
    const g = __ec.game, p = g.player;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    window.__wlPack();
    const ms = g.monsters.filter((m) => m.state !== "dead");
    p.action = null;
    const ok = g.castSkill("wl_tempest", g.derived());
    await wait(900);
    const sky = g.castSkill("wl_sky", g.derived());
    return { ok, skyBlocked: !sky, hurt: ms.reduce((a, m) => a + (m.maxHp - m.hp), 0) };
  });
  C("Ultimate (Tempest of Spears) rains spears on the pack; the others wait on the shared cooldown", ult.ok && ult.skyBlocked && ult.hurt > 0, JSON.stringify(ult));
  await shot("08-ultimate-tempest");
  await page.waitForTimeout(2400);

  // her skill tree
  await page.locator('.mbtn[data-tab="skills"]').click();
  await page.waitForTimeout(400);
  const basic = await page.locator("#panel").innerText();
  C("skill tree Basic tab uses full names (Sweeping Arc, not Sweep)", /Sweeping Arc/.test(basic) && /Spear Jab/.test(basic), basic.replace(/\s+/g, " ").slice(0, 160));
  await page.locator('#panel [data-tree="lcombat"]').click();
  await page.waitForTimeout(250);
  const combat = await page.locator("#panel").innerText();
  await page.locator('#panel [data-tree="lultimate"]').click();
  await page.waitForTimeout(250);
  const ultTab = await page.locator("#panel").innerText();
  C("skill tree still uses full names (Resonant Nova, Tempest of Spears)", /Resonant Nova/.test(combat) && /Tempest of Spears/.test(ultTab), JSON.stringify({ combat: combat.replace(/\s+/g, " ").slice(0, 140), ult: ultTab.replace(/\s+/g, " ").slice(0, 140) }));
  await shot("09-skill-tree");

  await page.locator(".pclose").click().catch(() => {});
  await page.waitForTimeout(200);
  // character sheet: Surge in teal, no mana or mana leech rows
  await page.locator('.mbtn[data-tab="char"]').click().catch(() => {});
  await page.waitForTimeout(400);
  const sheet = (await page.locator("#panel").innerText().catch(() => "")) || "";
  C("character sheet shows Surge, no mana", /Surge/.test(sheet) && !/\bMana\b/.test(sheet) && !/mana leech/i.test(sheet), (sheet.match(/[^\n]*Surge[^\n]*/) ?? [""])[0]);
  await shot("10-character-sheet");
  await page.locator(".pclose").click().catch(() => {});
  await page.locator('.mbtn[data-tab="settings"]').click().catch(() => {});
  await page.waitForTimeout(400);
  const settings = (await page.locator("#panel").innerText().catch(() => "")) || "";
  C("version label is 1.59", /v?1\.59/.test(settings), settings.replace(/\s+/g, " ").slice(0, 180));
  await shot("11-settings-version");
  C("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
  await br.close();
}
writeFileSync(`${out}/notes.json`, JSON.stringify({ at: new Date().toISOString(), url, results }, null, 1));
console.log(fail ? `${fail} FAILED` : "ALL PASS");
process.exit(fail ? 1 : 0);
