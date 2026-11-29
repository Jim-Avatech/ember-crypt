// v1.10.1 at 852x393 in Chromium and WebKit: the dashboard asks the server whether this account is an admin every time
// (open, Try again, and whenever Settings → Play stats is shown). The stats server is faked in the page; the admin flag is
// flipped between steps like the developer's SQL would.
// usage: node scripts/v1101-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v1101";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
const CODE = "EMBER-DEMO";

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const ev = (f, a) => page.evaluate(f, a);
  const S = { admin: false, key: "", calls: [], offline: false };
  await page.route("**/rest/v1/rpc/*", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (S.offline) return route.abort();
    const fn = new URL(req.url()).pathname.split("/").pop();
    const b = JSON.parse(req.postData() || "{}");
    S.calls.push(fn);
    let j = { ok: false, error: "bad_key" };
    if (fn === "redeem_invite") { S.key = "k-" + Math.random().toString(36).slice(2); j = String(b.p_code).toLowerCase() === CODE.toLowerCase() ? { ok: true, player: "p1", key: S.key, nickname: b.p_nickname, admin: S.admin } : { ok: false, error: "bad_code" }; }
    else if (b.p_key === S.key && S.key) {
      if (fn === "ingest_events") j = { ok: true, accepted: 0, skipped: 0, admin: S.admin };
      else if (fn === "whoami") j = { ok: true, nickname: "pangolin", admin: S.admin };
      else if (fn === "admin_overview") j = S.admin ? { ok: true, players: 1, heroes: 1, active_7d: 1, sessions: 2, play_s: 600, play_today_s: 600, deaths: 1, kills: 20, versions: ["1.10.1"], days: [] } : { ok: false, error: "forbidden" };
      else if (fn === "admin_players") j = S.admin ? { ok: true, players: [], heroes: [] } : { ok: false, error: "forbidden" };
      else if (fn === "admin_balance") j = S.admin ? { ok: true, versions: [], deaths_by_floor: [], clear_times: [], kill_speed_floor: [], kill_speed_level: [], early_by_ver: [], early_by_day: [], bosses: [] } : { ok: false, error: "forbidden" };
    }
    await route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(j) });
  });
  const txt = (sel) => ev((s) => document.querySelector(s)?.innerText ?? "", sel);

  // join as a normal player
  await page.goto(`${base}manifest.webmanifest`);
  await ev(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&new&seed=9`);
  await page.waitForTimeout(1200);
  await ev(() => __ec.ui.open("settings"));
  await page.waitForTimeout(300);
  await page.locator('[data-act="stats-toggle"]').tap();
  await page.locator('[data-act="mx-open"]').tap();
  await page.locator("#mx-code").fill(CODE);
  await page.locator("#mx-nick").fill("pangolin");
  await page.locator('[data-act="mx-join"]').tap();
  await page.waitForTimeout(1500);
  C("joined as a normal player; no Dashboard button", /Sharing as pangolin/.test(await txt(".mxbox")) && !(await ev(() => document.querySelector('[data-act="mx-dash"]'))));

  // the developer sets is_admin; the player never rejoins. Opening Settings asks the server and the button appears.
  S.admin = true;
  await ev(() => { __ec.ui.close(); __ec.ui.open("settings"); });
  await page.waitForTimeout(1500);
  C("Settings asks the server when shown: the Dashboard button appears without rejoining", !!(await ev(() => document.querySelector('[data-act="mx-dash"]'))), String(S.calls.slice(-3)));
  await ev(() => document.querySelector(".mxbox")?.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: `${out}/01-dashboard-button${sfx}.png` });
  await page.locator('[data-act="mx-dash"]').tap();
  await page.waitForTimeout(2000);
  C("the dashboard opens (not locked)", /Overview/.test(await txt("#admin")) && !/Locked/.test(await txt("#admin")), (await txt("#admin")).slice(0, 80));
  C("opening it called whoami and the admin reads", S.calls.includes("whoami") && S.calls.includes("admin_overview") && S.calls.includes("admin_players") && S.calls.includes("admin_balance"));
  await page.locator("#ad-x").tap();

  // an admin flag taken away: Locked, with the reason, Try again; then granted again: Try again opens it without closing
  S.admin = false;
  await ev(() => { location.hash = "#/admin"; });
  await page.waitForTimeout(1800);
  const lk = await txt("#admin");
  C("not admin: Locked with the reason, the account, the time, and Try again", /Locked/.test(lk) && /isn.t an admin/.test(lk) && /Account: pangolin/.test(lk) && /checked/.test(lk) && /admin=false/.test(lk) && !!(await ev(() => document.querySelector("#ad-retry"))), lk.replace(/\s+/g, " "));
  await page.screenshot({ path: `${out}/02-locked-not-admin${sfx}.png` });
  S.admin = true;
  const n0 = S.calls.length;
  await page.locator("#ad-retry").tap();
  await page.waitForTimeout(2000);
  C("Try again re-asks the server and opens the dashboard", S.calls.length > n0 && /Overview/.test(await txt("#admin")) && !/Locked/.test(await txt("#admin")));
  await page.locator("#ad-x").tap();

  // offline
  S.offline = true;
  await ev(() => { location.hash = "#/admin"; });
  await page.waitForTimeout(1800);
  const off = await txt("#admin");
  C("offline: Locked says it couldn't reach the server, with Try again", /Couldn.t reach the stats server/.test(off) && !!(await ev(() => document.querySelector("#ad-retry"))), off.replace(/\s+/g, " "));
  S.offline = false;
  await page.locator("#ad-retry").tap();
  await page.waitForTimeout(1800);
  C("back online: Try again works", /Overview/.test(await txt("#admin")));
  await page.locator("#ad-x").tap();

  // a browser that never joined (e.g. Safari vs the Home Screen app keep separate storage)
  await ev(() => localStorage.removeItem("ember-crypt-metrics-acct"));
  await page.goto(`${base}?debug#/admin`);
  await page.waitForTimeout(1800);
  const nj = await txt("#admin");
  C("never joined here: Locked explains each browser / Home Screen app keeps its own data, with Try again", /Not joined on this device/.test(nj) && /Home Screen app/.test(nj) && !!(await ev(() => document.querySelector("#ad-retry"))), nj.replace(/\s+/g, " "));
  await page.screenshot({ path: `${out}/03-locked-not-joined${sfx}.png` });
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
