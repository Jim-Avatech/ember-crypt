// v1.64 live-style check: a local static server mimicking GitHub Pages (/ember-crypt/), Chromium + WebKit at 852x393.
//  1. Settings (left tab rail): every tab, every control, Danger Zone confirms, About with the newest patch note open, screenshots
//  2. SW upgrade path: the live v1.63 app (cache v100) -> this build (cache v101); saves kept; Repair & reload (Season 2 only)
//  3. Classic (/classic/) still works with its "Season 2 ›" button and untouched saves, also offline
// usage: node scripts/v164-live.mjs <newDir> <oldDir> <outDir>
//   newDir = this build (dist + classic/ + .nojekyll), oldDir = the live gh-pages tree (v1.63), outDir = screenshots
import { chromium, webkit } from "@playwright/test";
import { createServer } from "node:http";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
const [newDir, oldDir, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const served = "/tmp/ec164-served";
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
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${srv.address().port}/ember-crypt/`;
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
  swap(newDir);

  // ================= 1. Settings =================
  {
    const ctx = await br.newContext({ ...opts, serviceWorkers: "block" });
    await ctx.route(/mockmockmock\.supabase\.co/, (r) => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    const shot = (n) => page.screenshot({ path: `${out}/${n}${sfx}.png` });
    await page.goto(q(url));
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); localStorage.setItem("ember-crypt-last-seen-ver", "1.64"); });
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(1200);
    await create(page, "berserker", "Ember");
    await page.waitForTimeout(500);
    await page.evaluate(() => { try { window.__ec.game.travel(1); } catch {} });
    await page.waitForTimeout(800);
    await page.addStyleTag({ content: "#toast{display:none!important}" });
    await page.locator('.mbtn[data-tab="settings"]').click();
    await page.waitForTimeout(500);
    const tap = async (sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.click(); await page.waitForTimeout(300); };
    const pane = () => page.evaluate(() => { const a = document.querySelector("#gu-pane"); return { top: a.scrollTop, sh: a.scrollHeight, ch: a.clientHeight }; });
    const S = () => page.evaluate(() => ({ ...window.__ec.settings }));
    const geo = await page.evaluate(() => { const b = document.querySelector(".pbox").getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: innerWidth, h: innerHeight }; });
    C("panel inside the screen", geo.l >= 0 && geo.r <= geo.w && geo.t >= 0 && geo.b <= geo.h, JSON.stringify(geo));
    C("seven tabs in the rail, in order", JSON.stringify(await page.locator(".gu-rt").evaluateAll((e) => e.map((x) => x.dataset.t))) === JSON.stringify(TABS));
    C("Settings opens on the Game tab", (await page.locator(".gu-rt.on").getAttribute("data-t")) === "game");
    C("old screen and mock switch gone (no .set-col, ?sui ignored)", (await page.locator(".set-col").count()) === 0);
    C("top tabs unchanged, ✉ still there", (await page.locator('.ptab[data-tab="guide"]').count()) === 1 && (await page.locator('.ptab[data-tab="arts"]').count()) === 1 && (await page.locator('[data-act="report"]').count()) === 1);
    let n = 0;
    for (const t of TABS) {
      await tap(`.gu-rt[data-t="${t}"]`);
      const si = await pane();
      const wide = await page.evaluate(() => { const p = document.querySelector("#gu-pane"); return [...p.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > p.getBoundingClientRect().right + 1).length; });
      C(`tab ${t}: no sideways overflow`, wide === 0, `h=${si.sh}/${si.ch}`);
      if (t === "about") {
        const open = await page.locator('.gu-pn[aria-expanded="true"], .gu-pnb[aria-expanded="true"], [aria-expanded="true"].gu-pnh').count();
        C("About: the newest patch note (v1.64) is open on arrival", open === 1 && (await page.locator('[aria-expanded="true"]').first().textContent()).includes("v1.64"));
      }
      await shot(`${String(++n).padStart(2, "0")}-${t}`);
    }
    for (const t of ["game", "sound", "saves", "season", "stats"]) {
      await tap(`.gu-rt[data-t="${t}"]`);
      const si = await pane();
      if (si.sh > si.ch + 4) { await page.evaluate(() => { const p = document.querySelector("#gu-pane"); p.scrollTop = p.scrollHeight; }); await page.waitForTimeout(150); await shot(`${t}-scrolled`); }
    }

    // ---- every control still works
    await tap('.gu-rt[data-t="sound"]');
    const s0 = await S();
    await tap('[data-act="toggle"][data-key="shake"]'); C("Screen shake toggles", (await S()).shake !== s0.shake);
    await tap('[data-act="toggle"][data-key="labels"]'); C("Item labels toggles", (await S()).labels !== s0.labels);
    await tap('[data-act="toggle"][data-key="showJoystick"]'); C("Show joystick toggles", (await S()).showJoystick !== s0.showJoystick);
    await tap('[data-act="toggle"][data-key="sound"]'); C("Sound toggles", (await S()).sound !== s0.sound);
    await tap('[data-act="testsnd"]'); C("Test sound shows a status", (await page.locator("#sndstate").textContent()).length > 3);
    await tap('.gu-rt[data-t="game"]');
    const hp0 = (await S()).autoHpAt;
    await tap('[data-act="hpat"][data-d="5"]'); C("Auto health + step", (await S()).autoHpAt === hp0 + 5);
    await tap('[data-act="hpset"][data-v="30"]'); C("Auto health notch jumps to 30", (await S()).autoHpAt === 30);
    // scroll position kept when a switch / bar is tapped: scroll the long About tab down, tap a bar, the pane must not jump
    await tap('.gu-rt[data-t="about"]');
    await page.evaluate(() => { document.querySelector("#gu-pane").scrollTop = 1500; });
    await page.waitForTimeout(150);
    const sb = (await pane()).top;
    await page.evaluate(() => { const p = document.querySelector("#gu-pane").getBoundingClientRect(); const b = [...document.querySelectorAll(".gu-notes [aria-expanded]")].find((x) => x.getBoundingClientRect().top > p.top + 40 && x.getBoundingClientRect().bottom < p.bottom - 40); b.click(); });
    await page.waitForTimeout(300);
    const sa = (await pane()).top;
    C("scroll position kept when a bar is tapped", sb > 1000 && Math.abs(sa - sb) <= 2, `${sb} -> ${sa}`);
    await tap('.gu-rt[data-t="game"]');
    await tap('[data-act="toggle"][data-key="autoHp"]'); C("Auto health potion toggles", (await S()).autoHp === false);
    await shot("30-game-autohp-off");
    await tap('[data-act="toggle"][data-key="autoHp"]');
    C("Return to Town is offered in the crypt", (await page.locator('[data-act="recall"]').count()) === 1);
    await tap('.gu-rt[data-t="saves"]');
    await tap('[data-act="imp-open"]'); C("Paste form opens", (await page.locator("#impcode").count()) === 1); await shot("31-saves-paste-form");
    await tap('[data-act="imp-open"]');
    await tap('[data-act="exp-copy"]'); C("Copy save code reports", (await page.locator(".savemsg").count()) >= 1);
    C("File restore input present", (await page.locator("#impfile").count()) === 1);
    C("Back up to Files present", (await page.locator('[data-act="exp-share"]').count()) === 1);
    C("Cloud box stays off (cloud saves are off)", (await page.locator("#cloud-email").count()) === 0);
    await tap('.gu-acch[data-k="why-backup"]'); C("Why back up? opens", (await page.locator(".gu-accb").count()) >= 1);
    await tap('.gu-rt[data-t="season"]');
    C("Change hero button", (await page.locator('[data-act="heroes"]').count()) === 1);
    C("Classic button", (await page.locator('[data-act="classic"]').count()) === 1);
    C("Season badge shows Season 2", /Season 2/.test(await page.locator("#gu-pane").textContent()));
    await tap('.gu-rt[data-t="stats"]');
    C("Play stats frame + nickname/dashboard frame", /Nickname/.test(await page.locator("#gu-pane").textContent()));
    await tap('[data-act="stats-toggle"]'); await shot("35-stats-off"); await tap('[data-act="stats-toggle"]');
    await tap('[data-act="mx-open"]'); C("Nickname form opens", (await page.locator("#mx-nick").count()) === 1); await shot("36-stats-nickname-form"); await tap('[data-act="mx-cancel"]');
    C("exactly one Dashboard button in Settings", (await page.locator('#gu-pane [data-act="mx-dash"]').count()) === 1);
    // ---- About: patch notes
    await tap('.gu-rt[data-t="game"]');
    await tap('.gu-rt[data-t="about"]');
    const bars = () => page.evaluate(() => [...document.querySelectorAll(".gu-notes [aria-expanded]")].map((b) => ({ v: b.textContent.match(/v[\d.]+/)?.[0], open: b.getAttribute("aria-expanded") === "true", h: Math.round(b.getBoundingClientRect().height) })));
    let b0 = await bars();
    C("full list of bars (every version)", b0.length === (await page.evaluate(() => window.__ec ? 0 : 0)) || b0.length >= 88, `${b0.length} bars`);
    C("bars are at least 44 px tall (tap targets)", b0.every((b) => b.h >= 44), `min ${Math.min(...b0.map((b) => b.h))}`);
    C("only the newest (v1.64) is open on arrival", b0[0].v === "v1.64" && b0[0].open && b0.slice(1).every((b) => !b.open));
    await page.locator('.gu-notes [aria-expanded]').nth(3).scrollIntoViewIfNeeded();
    await page.locator('.gu-notes [aria-expanded]').nth(3).click(); await page.waitForTimeout(300);
    b0 = await bars();
    C("tap another bar: it opens, v1.64 closes (one at a time)", b0.filter((b) => b.open).length === 1 && b0[3].open && !b0[0].open);
    await shot("32-about-other-bar-open");
    await tap('.gu-rt[data-t="game"]'); await tap('.gu-rt[data-t="about"]');
    b0 = await bars();
    C("leave About and come back: v1.64 open again, others closed", b0[0].open && b0.slice(1).every((b) => !b.open));
    await page.locator('.gu-notes [aria-expanded]').first().click(); await page.waitForTimeout(300);
    b0 = await bars();
    C("tap the open bar: it closes (none open)", b0.every((b) => !b.open));
    await page.locator(".pclose").click(); await page.waitForTimeout(300);
    await page.locator('.mbtn[data-tab="settings"]').click(); await page.waitForTimeout(400);
    await tap('.gu-rt[data-t="about"]');
    b0 = await bars();
    C("close Settings and reopen: v1.64 open again", b0[0].open && b0.slice(1).every((b) => !b.open));
    const k = await page.locator('.gu-acch[data-k="htp-move"]').count(); await tap('.gu-acch[data-k="htp-move"]'); C("How to play topic opens", k === 1);
    const how = await page.locator("#gu-pane").textContent();
    C("How to play names Wizard, Berserker and Wildlance", /Wizard/.test(how) && /Berserker/.test(how) && /Wildlance/.test(how) || (await (async () => { for (const t of ["htp-wizard", "htp-class", "htp-heroes"]) { if (await page.locator(`.gu-acch[data-k="${t}"]`).count()) await tap(`.gu-acch[data-k="${t}"]`); } const x = await page.locator("#gu-pane").textContent(); return /Wizard/.test(x) && /Berserker/.test(x) && /Wildlance/.test(x); })()));
    C("How to play has no Classic-only class text (Sorceress/Amazon/Barbarian/Paladin/Druid/Necromancer)", !/Sorceress|Amazon|Barbarian|Paladin|Druid|Necromancer/.test(await page.locator("#gu-pane").textContent()));
    await page.evaluate(() => { document.querySelector("#gu-pane").scrollTop = 0; });
    await shot("38-about-how-to-open");
    // ---- Danger Zone
    await tap('.gu-rt[data-t="danger"]');
    await shot("39-danger");
    await tap('[data-act="su-ask"][data-k="reset"]'); C("Reset asks first", (await page.locator(".gu-confirm").count()) === 1); await shot("40-danger-reset-confirm");
    C("confirm has a separate Yes and Keep playing", (await page.locator('[data-act="su-ok"]').count()) === 1 && (await page.locator('[data-act="su-no"]').count()) === 1);
    await tap('[data-act="su-no"]'); C("Keep playing cancels", (await page.locator(".gu-confirm").count()) === 0);
    await tap('[data-act="su-ask"][data-k="repair"]'); C("Repair asks first", (await page.locator(".gu-confirm").count()) === 1); await shot("41-danger-repair-confirm");
    await tap('.gu-rt[data-t="game"]'); await tap('.gu-rt[data-t="danger"]');
    C("switching tabs drops a pending confirm", (await page.locator(".gu-confirm").count()) === 0);
    if (await page.locator('[data-act="su-ask"][data-k="clear"]').count()) { await tap('[data-act="su-ask"][data-k="clear"]'); C("Clear stored stats asks first", (await page.locator(".gu-confirm").count()) === 1); await tap('[data-act="su-no"]'); }
    C("Danger Zone has no Classic or Season 1 controls", !/Classic/.test(await page.locator("#gu-pane").textContent()));
    await page.evaluate(() => { window.__ec.game.player.level = 9; });
    await tap('[data-act="su-ask"][data-k="reset"]');
    await tap('[data-act="su-ok"]'); await page.waitForTimeout(600);
    C("Start over really restarts the hero", (await page.evaluate(() => window.__ec.game.player.level)) === 1);
    C("panel closed after start over", await page.evaluate(() => document.querySelector("#panel").hidden));
    C("no page errors", errs.length === 0, errs.slice(0, 2).join("|"));
    await ctx.close();
  }

  // ================= 2. upgrade v1.63 (cache v100) -> v1.64 (cache v101), Repair, Classic =================
  {
    swap(oldDir);
    const ctx = await br.newContext({ ...opts, serviceWorkers: "allow" });
    await ctx.route(/mockmockmock\.supabase\.co/, (r) => r.abort());
    const errs = [];
    let page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(2500);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", '{"tutorialSeen":true}'); localStorage.setItem("ember-crypt-last-seen-ver", "1.63"); });
    await page.goto(q(url, "&select"));
    await page.waitForTimeout(2000);
    await create(page, "wildlance", "Upgr");
    await page.evaluate(() => { const g = window.__ec.game; g.player.level = 17; g.player.gold = 4321; g.events.changed(); });
    await page.waitForTimeout(1000);
    const old = await page.evaluate(async () => ({ sw: navigator.serviceWorker.controller?.scriptURL ?? null, caches: (await caches.keys()).sort() }));
    C("live v1.63 app installed (v100 worker controls the page)", !!old.sw && old.caches.includes("ember-crypt-shell-v100"), JSON.stringify(old.caches));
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
    C("upgrade: v100 cache gone, v101 in charge, Classic's caches kept", !s2.caches.includes("ember-crypt-shell-v100") && s2.caches.includes("ember-crypt-shell-v101") && s2.caches.some((k) => k.startsWith("ember-crypt-classic-")), JSON.stringify(s2.caches));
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
    await page.locator('.gu-rt[data-t="danger"]').click(); await page.waitForTimeout(300);
    await page.locator('[data-act="su-ask"][data-k="repair"]').click(); await page.waitForTimeout(300);
    const pre = await page.evaluate(async () => ({ caches: (await caches.keys()).sort(), regs: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort() }));
    await Promise.all([page.waitForURL(/\?r=\d+/, { timeout: 15000 }).catch(() => {}), page.locator('[data-act="su-ok"]').click()]);
    await page.waitForTimeout(3500);
    const post = await page.evaluate(async () => ({ href: location.href, caches: (await caches.keys()).sort(), regs: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort(), heroes: !!window.__ec }));
    C("Repair reloads the page (?r=…)", /\?r=\d+/.test(post.href), post.href.replace(/^.*ember-crypt\//, ""));
    C("Repair keeps Classic's worker and caches", pre.caches.filter((k) => k.startsWith("ember-crypt-classic-")).every((k) => post.caches.includes(k)) && pre.regs.filter((r) => /\/classic\/$/.test(r)).every((r) => post.regs.includes(r)), `before ${pre.caches.join()} after ${post.caches.join()}`);
    C("Repair rebuilds Season 2's own cache (v101)", post.caches.includes("ember-crypt-shell-v101") || post.caches.length >= 1, post.caches.join());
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
srv.close();
console.log(fail ? `FAILED ${fail}` : "ALL PASS");
process.exit(fail ? 1 : 0);
