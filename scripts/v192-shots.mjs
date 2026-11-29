// v1.9.2 at 852x393 in Chromium and WebKit: hero ids saved with each hero, the Play stats box (off by default),
// events queued on the device after opting in, the queue surviving a reload, switching off wiping it, and no network use.
// usage: node scripts/v192-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v192";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
const origin = new URL(base).origin;

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  const reqs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("request", (r) => reqs.push({ url: r.url(), method: r.method() }));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const ev = (f, a) => page.evaluate(f, a);
  const KEYS = { meta: "ember-crypt-stats-v1", q: "ember-crypt-stats-q1" };

  // ---- hero ids: two heroes saved without ids (as 1.9.1 wrote them), then loaded
  await page.goto(`${base}?debug&new&seed=31`);
  await page.waitForTimeout(800);
  const saves = await ev(() => {
    const mk = (seed, cls, name) => {
      const s = __ec.game.toSave();
      s.seed = seed; s.player.cls = cls; s.player.name = name;
      delete s.player.hid; delete s.player.life;
      return JSON.stringify(s);
    };
    return [mk(1111, "barbarian", "Old Bear"), mk(2222, "amazon", "Old Amy")];
  });
  // write them from a page that is not the game (the game saves itself when it is left)
  await page.goto(`${base}manifest.webmanifest`);
  await ev((sv) => {
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1", sv[0]);
    localStorage.setItem("ember-crypt-save-v1#2", sv[1]);
    localStorage.setItem("ember-crypt-last-slot", "1");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  }, saves);
  await page.goto(`${base}?debug`);
  await page.waitForTimeout(1500);
  const id1 = await ev(() => __ec.game.player.hid);
  const nm1 = await ev(() => __ec.game.player.name);
  await page.goto(`${base}manifest.webmanifest`); // leaving the game saves it
  const saved1 = await ev(() => JSON.parse(localStorage.getItem("ember-crypt-save-v1")).player.hid);
  C("an older hero (no id) gets an id from its seed and keeps it in its save", id1 === "h" + (1111).toString(36) && id1 === saved1 && nm1 === "Old Bear", `${id1} ${saved1}`);
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1500);
  const id2 = await ev(() => __ec.game.player.hid);
  C("the second hero has a different id", !!id2 && id2 !== id1, `${id2}`);
  await page.goto(`${base}?debug&slot=1`);
  await page.waitForTimeout(1200);
  C("reloading hero 1 gives the same id", (await ev(() => __ec.game.player.hid)) === id1);

  // ---- off by default: playing writes no stats
  await ev(() => { __ec.game.goDungeon(1); });
  await page.waitForTimeout(2500);
  C("off by default: no stats stored while playing", (await ev((k) => localStorage.getItem(k.meta) === null && localStorage.getItem(k.q) === null, KEYS)) === true);
  await ev(() => { __ec.game.goTown(); __ec.ui.open("settings"); });
  await page.waitForTimeout(400);
  const box = await ev(() => document.querySelector(".statsbox")?.innerText ?? "");
  C("Settings has a Play stats box, off, with the plain wording", /Play stats/.test(box) && /Record my play stats/.test(box) && /nothing is sent anywhere/i.test(box) && /asked again/i.test(box) && !/Clear stored stats/.test(box), box.slice(0, 200).replace(/\s+/g, " "));
  C("the toggle reads off", (await ev(() => document.querySelector('[data-act="stats-toggle"]')?.getAttribute("aria-checked"))) === "false");
  await ev(() => document.querySelector(".statsbox")?.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/01-play-stats-off${sfx}.png` });

  // ---- opt in
  await page.locator('[data-act="stats-toggle"]').tap();
  await page.waitForTimeout(400);
  C("tapping the toggle turns it on", (await ev(() => __ec.tele.enabled)) === true && (await ev(() => document.querySelector('[data-act="stats-toggle"]')?.getAttribute("aria-checked"))) === "true");
  const box2 = await ev(() => document.querySelector(".statsbox")?.innerText ?? "");
  C("it then shows today's play and the stored count, plus Clear", /Today: \d+ min played/.test(box2) && /event/.test(box2) && /Clear stored stats/.test(box2) && /not shared/.test(box2), box2.slice(-160).replace(/\s+/g, " "));
  await ev(() => document.querySelector(".statsbox")?.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/02-play-stats-on${sfx}.png` });
  await ev(() => __ec.ui.close());

  // ---- play a little: descend, fight, die-free, return
  await ev(() => { __ec.game.goDungeon(1); });
  await page.evaluate(() => window.dispatchEvent(new Event("pointerdown")));
  await page.waitForTimeout(3500);
  await ev(() => {
    const g = __ec.game;
    const alive = g.monsters.filter((m) => m.state !== "dead");
    for (const m of alive.slice(0, 5)) g.kill(m);
    g.gainXp(3000);
  });
  await ev(() => { __ec.game.goTown(); });
  await page.waitForTimeout(500);
  const q = await ev(() => __ec.tele.peek());
  const types = q.map((e) => e.type);
  for (const t of ["session_start", "floor_enter", "kills", "floor_leave", "level_up", "snapshot"]) C(`queued: ${t}`, types.includes(t), types.join(","));
  C("every event carries the game version and the same hero id", q.filter((e) => e.type !== "session_start").every((e) => e.ver === "1.9.2" && e.hid === id1) && q.every((e) => e.ver === "1.9.2"), "");
  const leave = q.find((e) => e.type === "floor_leave");
  C("floor_leave has time and kills", leave && leave.d.dur_s > 2 && leave.d.kills === 5 && leave.floor === 1, JSON.stringify(leave?.d));
  const snap = q.filter((e) => e.type === "snapshot").at(-1);
  C("snapshot has gear, stats and skills", snap && snap.d.equip?.main && snap.d.stats?.str > 0 && snap.d.skills && snap.lvl >= 2, JSON.stringify(snap?.d).slice(0, 120));
  C("play time is being counted", (await ev(() => __ec.tele.playToday())) >= 2, String(await ev(() => __ec.tele.playToday())));

  // ---- survives a reload (queue is in localStorage)
  await ev(() => __ec.tele.persist(true));
  const n1 = await ev(() => __ec.tele.queued);
  await page.goto(`${base}?debug`);
  await page.waitForTimeout(1500);
  const after = await ev(() => ({ on: __ec.tele.enabled, n: __ec.tele.queued, ids: __ec.tele.peek().map((e) => e.id) }));
  C("after a reload it is still on and the queue is still there", after.on && after.n >= n1 && q.every((e) => after.ids.includes(e.id)), `${n1} -> ${after.n}`);

  // ---- no network
  const foreign = reqs.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
  const posts = reqs.filter((r) => r.method !== "GET" && r.method !== "HEAD");
  C("no request left the page and none was a POST", foreign.length === 0 && posts.length === 0, JSON.stringify([...foreign, ...posts].slice(0, 3)));

  // ---- off wipes
  await ev(() => __ec.ui.open("settings"));
  await page.waitForTimeout(300);
  await page.locator('[data-act="stats-toggle"]').tap();
  await page.waitForTimeout(300);
  const off = await ev((k) => ({ q: localStorage.getItem(k.q), meta: JSON.parse(localStorage.getItem(k.meta)), enabled: __ec.tele.enabled, n: __ec.tele.queued }), KEYS);
  C("turning it off wipes the stored queue and play ledger", !off.enabled && off.n === 0 && off.q === "[]" && off.meta.consent === "off" && Object.keys(off.meta.play).length === 0, JSON.stringify(off).slice(0, 160));
  await ev(() => { __ec.ui.close(); __ec.game.goDungeon(1); });
  await page.waitForTimeout(1500);
  C("and nothing is recorded afterwards", (await ev(() => __ec.tele.queued)) === 0);
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
