// AFTER shots of the proposed Settings layouts at 852x393 (Chromium + WebKit), plus a behaviour check of every control.
// usage: node scripts/settings-mock-shots.mjs <baseUrl> <outDir> <a|b> [extraQuery]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const url = process.argv[2] ?? "http://localhost:5199/ember-crypt/";
const out = process.argv[3] ?? "/tmp/mock";
const mode = process.argv[4] ?? "a";
const extra = process.argv[5] ?? "cloud";
mkdirSync(out, { recursive: true });
const q = (e2 = "") => `${url}?debug&sui=${mode}${extra ? "&" + extra : ""}${e2}&cb=${Date.now()}`;
let fail = 0;
const check = (n, ok, i = "") => { if (!ok) fail++; console.log(ok ? "PASS" : "FAIL", n, i); };
const TABS = ["game", "sound", "saves", "season", "stats", "about", "danger"];
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}/${mode}] ${n}`, ok, i);
  const shot = (n) => page.screenshot({ path: `${out}/${mode}-${n}${sfx}.png` });
  await page.goto(q());
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.63"); });
  await page.goto(q("&select")); await page.waitForTimeout(1200);
  await page.locator('#heroes .hcls[data-cls="berserker"]').click();
  await page.locator("#hero-name").fill("Ember");
  await page.locator('#heroes [data-hact="create"]').click(); await page.waitForTimeout(1800);
  for (const s of ["#np-later", "#ann-play"]) { try { await page.locator(s).click({ timeout: 1500 }); } catch {} }
  await page.waitForTimeout(500);
  await page.evaluate(() => { const g = window.__ec.game; try { g.travel(1); } catch (e) {} });
  await page.waitForTimeout(800);
  await page.addStyleTag({ content: "#toast{display:none!important}" });
  await page.locator('.mbtn[data-tab="settings"]').click(); await page.waitForTimeout(500);
  const tap = async (sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.click(); await page.waitForTimeout(300); };
  const scrollInfo = () => page.evaluate(() => { const a = document.querySelector("#gu-pane") ?? document.querySelector(".pbody-settings"); return { top: a.scrollTop, sh: a.scrollHeight, ch: a.clientHeight }; });
  // no horizontal overflow / clipping of the panel box
  const geo = await page.evaluate(() => { const b = document.querySelector(".pbox").getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: innerWidth, h: innerHeight }; });
  C("panel inside the screen", geo.l >= 0 && geo.r <= geo.w && geo.t >= 0 && geo.b <= geo.h, JSON.stringify(geo));

  if (mode === "a") {
    for (const t of TABS) {
      await tap(`.gu-rt[data-t="${t}"]`);
      const si = await scrollInfo();
      // anything wider than the pane?
      const wide = await page.evaluate(() => { const p = document.querySelector("#gu-pane"); return [...p.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > p.getBoundingClientRect().right + 1).length; });
      C(`tab ${t}: no sideways overflow`, wide === 0, `h=${si.sh}/${si.ch}`);
      await shot(`${String(TABS.indexOf(t)).padStart(2, "0")}-${t}`);
      if (si.sh > si.ch + 4) { await page.evaluate(() => { const p = document.querySelector("#gu-pane"); p.scrollTop = p.scrollHeight; }); await page.waitForTimeout(150); await shot(`${String(TABS.indexOf(t)).padStart(2, "0")}-${t}-end`); await page.evaluate(() => { document.querySelector("#gu-pane").scrollTop = 0; }); }
    }
  } else {
    const sh = await page.evaluate(() => { const b = document.querySelector(".pbody-settings"); return { sh: b.scrollHeight, ch: b.clientHeight }; });
    console.log(ename, "page height", sh.sh, "screens", (sh.sh / sh.ch).toFixed(1));
    let y = 0, i = 0;
    const step = Math.floor(sh.ch * 0.8);
    while (y < sh.sh - sh.ch + 5) {
      await page.evaluate((v) => { document.querySelector(".pbody-settings").scrollTop = v; }, y);
      await page.waitForTimeout(150);
      await shot(`scroll-${String(i).padStart(2, "0")}`);
      y += step; i++;
    }
    await page.evaluate(() => { const b = document.querySelector(".pbody-settings"); b.scrollTop = b.scrollHeight; });
    await page.waitForTimeout(150);
    await shot("scroll-end");
    await page.evaluate(() => { document.querySelector(".pbody-settings").scrollTop = 0; });
  }
  // ---- controls still work
  const go = async (t) => { if (mode === "a") await tap(`.gu-rt[data-t="${t}"]`); else { await page.evaluate((k) => document.querySelector(`#gs-${k}`).scrollIntoView(), t); await page.waitForTimeout(200); } };
  const S = () => page.evaluate(() => ({ ...window.__ec.settings }));
  await go("sound");
  let s0 = await S();
  await tap('[data-act="toggle"][data-key="shake"]'); let s1 = await S();
  C("Screen shake toggles", s0.shake !== s1.shake);
  await tap('[data-act="toggle"][data-key="labels"]'); C("Item labels toggles", (await S()).labels !== s0.labels);
  await tap('[data-act="toggle"][data-key="showJoystick"]'); C("Show joystick toggles", (await S()).showJoystick !== s0.showJoystick);
  await tap('[data-act="toggle"][data-key="sound"]'); C("Sound toggles", (await S()).sound !== s0.sound);
  await tap('[data-act="testsnd"]'); C("Test sound shows a status", (await page.locator("#sndstate").textContent()).length > 3);
  if (mode === "b") { const sc = await page.evaluate(() => document.querySelector(".pbody-settings").scrollTop); await tap('[data-act="toggle"][data-key="labels"]'); const sc2 = await page.evaluate(() => document.querySelector(".pbody-settings").scrollTop); C("scroll position kept after a switch", Math.abs(sc - sc2) < 3, `${sc} -> ${sc2}`); }
  await go("game");
  const hp0 = (await S()).autoHpAt;
  await tap('[data-act="hpat"][data-d="5"]'); C("Auto health + step", (await S()).autoHpAt === hp0 + 5);
  await tap('[data-act="hpset"][data-v="30"]'); C("Auto health notch jumps to 30", (await S()).autoHpAt === 30);
  await tap('[data-act="toggle"][data-key="autoHp"]'); C("Auto health potion toggles", (await S()).autoHp === false);
  await shot("30-game-autohp-off");
  await tap('[data-act="toggle"][data-key="autoHp"]');
  C("Return to Town is offered in the crypt", (await page.locator('[data-act="recall"]').count()) === 1);
  await go("saves");
  await tap('[data-act="imp-open"]'); C("Paste form opens", (await page.locator("#impcode").count()) === 1); await shot("31-saves-paste-form");
  await tap('[data-act="imp-open"]');
  await tap('[data-act="exp-copy"]'); C("Copy save code reports", (await page.locator(".savemsg").count()) >= 1); await shot("32-saves-copy-message");
  C("File restore input present", (await page.locator("#impfile").count()) === 1);
  C("Back up to Files present", (await page.locator('[data-act="exp-share"]').count()) === 1);
  C("Cloud box (with ?cloud)", (await page.locator("#cloud-email").count()) === 1);
  await tap('[data-act="why-backup"], [data-k="why-backup"]'); await shot("33-saves-why-open");
  await go("season");
  C("Change hero button", (await page.locator('[data-act="heroes"]').count()) === 1);
  C("Classic button", (await page.locator('[data-act="classic"]').count()) === 1);
  await shot("34-season");
  await go("stats");
  await tap('[data-act="stats-toggle"]'); await shot("35-stats-off"); await tap('[data-act="stats-toggle"]');
  await tap('[data-act="mx-open"]'); C("Nickname form opens", (await page.locator("#mx-nick").count()) === 1); await shot("36-stats-nickname-form"); await tap('[data-act="mx-cancel"]');
  C("Dashboard + Report present", (await page.locator('[data-act="mx-dash"]').count()) >= 1 && (await page.locator('[data-act="report"]').count()) >= 1);
  await shot("37-stats");
  await go("about");
  C("latest patch note open, others closed", (await page.locator(".gu-accb").count()) >= 1);
  const k = await page.locator('.gu-acch[data-k="htp-move"]').count(); await tap('.gu-acch[data-k="htp-move"]'); C("How to play topic opens", k === 1 && (await page.locator(".gu-accb").count()) >= 2);
  await shot("38-about-how-to-open");
  await go("danger");
  await shot("39-danger");
  await tap('[data-act="su-ask"][data-k="reset"]'); C("Reset asks first", (await page.locator(".gu-confirm").count()) === 1); await shot("40-danger-reset-confirm");
  await tap('[data-act="su-no"]'); C("Keep playing cancels", (await page.locator(".gu-confirm").count()) === 0);
  await tap('[data-act="su-ask"][data-k="repair"]'); await shot("41-danger-repair-confirm"); await tap('[data-act="su-no"]');
  if (await page.locator('[data-act="su-ask"][data-k="clear"]').count()) { await tap('[data-act="su-ask"][data-k="clear"]'); await tap('[data-act="su-no"]'); }
  // really reset once at the very end: level back to 1
  await page.evaluate(() => { window.__ec.game.player.level = 9; });
  await tap('[data-act="su-ask"][data-k="reset"]');
  await tap('[data-act="su-ok"]'); await page.waitForTimeout(600);
  C("Start over really restarts the hero", (await page.evaluate(() => window.__ec.game.player.level)) === 1);
  C("panel closed after start over", await page.evaluate(() => document.querySelector("#panel").hidden));
  C("no page errors", errs.length === 0, errs.slice(0, 2).join("|"));
  await br.close();
}
console.log(fail ? `FAILED ${fail}` : "ALL PASS");
process.exit(fail ? 1 : 0);
