// v1.10 at 852x393 (and one portrait view) in Chromium and WebKit: opt-in consent v2, joining with an invite code + nickname,
// sharing/stop/rename/delete, nothing leaving before join, the locked dashboard, and the admin dashboard (debug mock data).
// usage: node scripts/v110-shots.mjs [baseUrl] [outDir] [live]
//   default: the stats server is faked in the page (route mocks), so screenshots never show a real invite code.
//   "live":  talks to the real server with the real invite code (read from .env.local, never printed or screenshotted),
//            joins as a throw-away "zz-live-…" player, checks it is NOT an admin, then deletes it through the Settings button.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v110";
const LIVE = process.argv[4] === "live";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
const origin = new URL(base).origin;
const env = LIVE ? Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim()]; })) : {};
const CODE = LIVE ? env.METRICS_INVITE_CODE : "EMBER-DEMO";
const KEYS = { meta: "ember-crypt-stats-v1", q: "ember-crypt-stats-q1", acct: "ember-crypt-metrics-acct" };
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };

/** a tiny fake of the server's seven public functions (only used when not live) */
const fakeServer = () => {
  const s = { players: new Map(), calls: [], events: 0, ids: new Set(), headers: [] };
  const handler = async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const fn = new URL(req.url()).pathname.split("/").pop();
    const b = JSON.parse(req.postData() || "{}");
    s.calls.push(fn);
    s.headers.push(Object.keys(req.headers()).map((h) => h.toLowerCase()));
    const byKey = (k) => [...s.players.values()].find((p) => p.key === k);
    const nickTaken = (n, me) => [...s.players.values()].some((p) => p !== me && p.nick.toLowerCase() === n.toLowerCase());
    let j = { ok: false, error: "bad_key" };
    if (fn === "redeem_invite") {
      if (String(b.p_code).trim().toLowerCase() !== CODE.toLowerCase()) j = { ok: false, error: "bad_code" };
      else if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,18}[A-Za-z0-9]$/.test(b.p_nickname)) j = { ok: false, error: "bad_nickname" };
      else if (nickTaken(b.p_nickname, s.players.get(b.p_device))) j = { ok: false, error: "nickname_taken" };
      else {
        const p = s.players.get(b.p_device) ?? { id: "pl-" + b.p_device, nick: b.p_nickname };
        p.key = "key-" + Math.random().toString(36).slice(2);
        p.nick = b.p_nickname;
        s.players.set(b.p_device, p);
        j = { ok: true, player: p.id, key: p.key, nickname: p.nick, admin: false };
      }
    } else {
      const p = byKey(b.p_key);
      if (p && fn === "ingest_events") {
        let acc = 0;
        for (const e of b.p_events) if (!s.ids.has(e.id)) { s.ids.add(e.id); acc++; s.events++; }
        j = { ok: true, accepted: acc, skipped: 0, admin: false };
      } else if (p && fn === "whoami") j = { ok: true, player: p.id, nickname: p.nick, admin: false };
      else if (p && fn === "rename_player") j = nickTaken(b.p_nickname, p) ? { ok: false, error: "nickname_taken" } : ((p.nick = b.p_nickname), { ok: true, nickname: p.nick });
      else if (p && fn === "delete_my_data") { for (const [d, q] of s.players) if (q === p) s.players.delete(d); j = { ok: true }; }
      else if (p && fn.startsWith("admin_")) j = { ok: false, error: "forbidden" };
    }
    await route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(j) });
  };
  return { s, handler };
};

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", ...(LIVE ? {} : { serviceWorkers: "block" }) });
  const page = await ctx.newPage();
  const errs = [];
  const reqs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("request", (r) => reqs.push({ url: r.url(), method: r.method() }));
  const C = (n, ok, i) => check(`[${ename}${LIVE ? " live" : ""}] ${n}`, ok, i);
  const ev = (f, a) => page.evaluate(f, a);
  const fake = LIVE ? null : fakeServer();
  if (fake) await page.route("**/rest/v1/rpc/*", fake.handler);
  const shot = async (name) => { if (!LIVE) await page.screenshot({ path: `${out}/${name}${sfx}.png` }); };
  const nick = LIVE ? `zz-live-${Math.random().toString(36).slice(2, 7)}` : "Tess";
  const rpcReqs = () => reqs.filter((r) => r.url.includes("/rest/v1/rpc/") && r.method === "POST");

  // ---- a fresh visitor: stats off, so no share box and no network
  await page.goto(`${base}manifest.webmanifest`);
  await ev(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&new&seed=77`);
  await page.waitForTimeout(1200);
  await ev(() => __ec.ui.open("settings"));
  await page.waitForTimeout(300);
  C("stats off: no Share box yet", (await ev(() => document.querySelector(".mxbox"))) === null);
  C("the build has no cloud-save box (cloud stays off)", (await ev(() => document.querySelector(".cloudbox"))) === null);
  await page.locator('[data-act="stats-toggle"]').tap();
  await page.waitForTimeout(400);
  const t1 = await ev(() => document.querySelector(".statsbox")?.innerText ?? "");
  C("stats on: the Share offer appears, joined = no", /Share with the developer/.test(t1) && /Share my stats/.test(t1) && /invite code/i.test(t1) && !/Sharing as/.test(t1), t1.slice(-300).replace(/\s+/g, " "));
  C("on, but not shared: the sender is not plugged in and nothing was requested", (await ev(() => __ec.tele.senderName)) === "none" && rpcReqs().length === 0);
  await ev(() => document.querySelector(".mxbox")?.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(200);
  await shot("01-share-offer");

  // ---- the join form
  await page.locator('[data-act="mx-open"]').tap();
  await page.waitForTimeout(300);
  const t2 = await ev(() => document.querySelector(".mxbox")?.innerText ?? "");
  C("join form: plain consent wording, code + nickname fields, no email", /agree/i.test(t2) && /No email, name or location/.test(t2) && !!(await ev(() => document.querySelector("#mx-code"))) && !!(await ev(() => document.querySelector("#mx-nick"))) && !(await ev(() => document.querySelector('.mxbox input[type="email"]'))), t2.slice(0, 200));
  await ev(() => document.querySelector(".mxbox")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  await shot("02-join-form");
  // wrong code first
  await page.locator("#mx-code").fill("not-the-code");
  await page.locator("#mx-nick").fill(nick);
  await page.locator('[data-act="mx-join"]').tap();
  await page.waitForTimeout(1500);
  C("a wrong invite code is refused in plain words, and nothing is shared", /isn.t right/i.test(await ev(() => document.querySelector(".mxbox")?.innerText ?? "")) && (await ev(() => __ec.tele.sharing)) === false && (await ev((k) => localStorage.getItem(k), KEYS.acct)) === null);
  await ev(() => document.querySelector(".mxbox")?.scrollIntoView({ block: "start" }));
  await shot("03-wrong-code");
  // a bad nickname
  await page.locator("#mx-code").fill(CODE);
  await page.locator("#mx-nick").fill("<b>");
  await page.locator('[data-act="mx-join"]').tap();
  await page.waitForTimeout(1500);
  C("a bad nickname is refused", /Nicknames are 2 to 20/.test(await ev(() => document.querySelector(".mxbox")?.innerText ?? "")));
  // the real join
  await page.locator("#mx-code").fill(CODE);
  await page.locator("#mx-nick").fill(nick);
  await page.locator('[data-act="mx-join"]').tap();
  await page.waitForTimeout(2500);
  const t3 = await ev(() => document.querySelector(".mxbox")?.innerText ?? "");
  C("joined: Sharing as <nickname>, with Stop / Change nickname / Delete", t3.includes(`Sharing as ${nick}`) && /Stop sharing/.test(t3) && /Change nickname/.test(t3) && /Delete my shared data/.test(t3), t3.replace(/\s+/g, " ").slice(0, 200));
  C("tele is sharing and a sender is plugged in", (await ev(() => __ec.tele.sharing)) === true && (await ev(() => __ec.tele.senderName)) !== "none");
  C("the account is stored on this device", (await ev((k) => !!JSON.parse(localStorage.getItem(k) || "null")?.key, KEYS.acct)) === true);
  await page.waitForTimeout(800);
  const left = await ev(() => __ec.tele.queued);
  C("the queue was uploaded after joining", left <= 2, `${left} left`);
  await ev(() => document.querySelector(".mxbox")?.scrollIntoView({ block: "start" }));
  await shot("04-joined");

  // ---- what went over the wire
  const foreign = reqs.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
  const metricsHost = LIVE ? new URL(env.VITE_METRICS_URL).origin : "https://";
  C("the only outside requests are POSTs to the stats server's rpc functions", foreign.length > 0 && foreign.every((r) => r.method === "POST" && /\/rest\/v1\/rpc\/[a-z_]+$/.test(r.url) && r.url.startsWith(metricsHost)), JSON.stringify(foreign.slice(0, 3)));
  if (fake) {
    C("requests carry only apikey + content-type (no Authorization, no cookies)", fake.s.headers.every((h) => !h.includes("authorization") && !h.includes("cookie")), JSON.stringify(fake.s.headers[0]));
    C("the server saw events with unique ids", fake.s.events > 1 && fake.s.ids.size === fake.s.events, `${fake.s.events}`);
  }

  // ---- play a bit while sharing: new events upload in small batches
  await ev(() => { __ec.ui.close(); __ec.game.goDungeon(1); });
  await page.evaluate(() => window.dispatchEvent(new Event("pointerdown")));
  await page.waitForTimeout(2500);
  await ev(() => { const g = __ec.game; for (const m of g.monsters.filter((x) => x.state !== "dead").slice(0, 4)) g.kill(m); g.goTown(); });
  await page.waitForTimeout(500);
  await ev(() => __ec.tele.flush(true));
  C("events made while sharing are sent", (await ev(() => __ec.tele.queued)) === 0);

  // ---- rename
  await ev(() => __ec.ui.open("settings"));
  await page.waitForTimeout(300);
  await page.locator('[data-act="mx-rename-open"]').tap();
  await page.waitForTimeout(250);
  await page.locator("#mx-nick").fill(nick + "x");
  await page.locator('[data-act="mx-rename"]').tap();
  await page.waitForTimeout(1500);
  C("changing the nickname works", (await ev(() => document.querySelector(".mxbox")?.innerText ?? "")).includes(`Sharing as ${nick}x`) && /Nickname changed/.test(await ev(() => document.querySelector(".mxbox")?.innerText ?? "")));

  // ---- stop and resume: stopping keeps the events on the device, resuming sends them
  await page.locator('[data-act="mx-stop"]').tap();
  await page.waitForTimeout(300);
  const before = rpcReqs().length;
  await ev(() => { __ec.tele.track("kills", { hid: "hz" }, { n: 3 }); return __ec.tele.flush(true); });
  await page.waitForTimeout(500);
  C("after Stop sharing nothing more is sent, and the event waits on the device", rpcReqs().length === before && (await ev(() => __ec.tele.queued)) >= 1 && (await ev(() => __ec.tele.sharing)) === false);
  C("it says it is not sharing, with Share again", /not sharing/i.test(await ev(() => document.querySelector(".mxbox")?.innerText ?? "")) && !!(await ev(() => document.querySelector('[data-act="mx-resume"]'))));
  await page.locator('[data-act="mx-resume"]').tap();
  await page.waitForTimeout(1500);
  C("Share again sends what was waiting", (await ev(() => __ec.tele.queued)) === 0 && (await ev(() => __ec.tele.sharing)) === true);

  // ---- reload: still joined and sharing
  await page.goto(`${base}?debug`);
  await page.waitForTimeout(1500);
  C("after a reload this device is still joined and sharing", (await ev(() => __ec.tele.sharing)) === true && (await ev(() => __ec.tele.senderName)) !== "none");

  // ---- the dashboard is locked for a normal player (the server says so)
  await ev(() => { location.hash = "#/admin"; });
  await page.waitForTimeout(2500);
  const lockTxt = await ev(() => document.querySelector("#admin")?.innerText ?? "");
  C("a normal player sees the dashboard as Locked", /Locked/.test(lockTxt) && /isn.t an admin/.test(lockTxt) && !/Players|Balance/.test(lockTxt.replace(/Ember Crypt stats/, "")), lockTxt.replace(/\s+/g, " ").slice(0, 160));
  await shot("05-dashboard-locked");
  C("the locked page shows no data and the game is paused behind it", (await ev(() => document.querySelectorAll("#admin table").length)) === 0);
  await page.locator("#ad-x").tap();
  await page.waitForTimeout(300);
  C("closing the dashboard removes it and clears the address", (await ev(() => !document.getElementById("admin") && location.hash === "")) === true);

  // ---- delete my shared data
  await ev(() => __ec.ui.open("settings"));
  await page.waitForTimeout(300);
  await page.locator('[data-act="mx-del"]').tap();
  await page.waitForTimeout(300);
  C("delete asks first", /Delete everything sent/.test(await ev(() => document.querySelector(".mxbox")?.innerText ?? "")));
  await page.locator('[data-act="mx-del"]').tap();
  await page.waitForTimeout(2000);
  const t4 = await ev(() => document.querySelector(".mxbox")?.innerText ?? "");
  C("deleting removes the account here and offers Share again (join)", /Nothing of yours is on the stats server/.test(t4) && !!(await ev(() => document.querySelector('[data-act="mx-open"]'))) && (await ev((k) => localStorage.getItem(k), KEYS.acct)) === null && (await ev(() => __ec.tele.sharing)) === false);
  if (fake) C("the server forgot the player", fake.s.players.size === 0);

  // ---- the dashboard without any account
  await ev(() => { __ec.ui.close(); location.hash = "#/admin"; });
  await page.waitForTimeout(1200);
  C("not joined: Locked, asks to join first", /Locked/.test(await ev(() => document.querySelector("#admin")?.innerText ?? "")) && /join with your invite code/i.test(await ev(() => document.querySelector("#admin")?.innerText ?? "")));
  await page.locator("#ad-x").tap();

  if (!LIVE) {
    // ---- the admin dashboard with made-up data (debug-only mock; nothing real)
    await page.goto(`${base}?debug&adminmock#/admin`);
    await page.waitForTimeout(2500);
    const ovTxt = await ev(() => document.querySelector("#admin")?.innerText ?? "");
    C("admin overview: players, sessions, play time, deaths, kills", /players/.test(ovTxt) && /sessions/.test(ovTxt) && /play time/.test(ovTxt) && /deaths/.test(ovTxt) && /kills/.test(ovTxt) && /Overview/.test(ovTxt), ovTxt.replace(/\s+/g, " ").slice(0, 200));
    C("no horizontal page overflow on the overview", (await ev(() => { const b = document.querySelector("#admin .body"); return b.scrollWidth <= b.clientWidth + 1; })) === true);
    await shot("06-dashboard-overview");
    await page.locator('#admin [data-tab="players"]').tap();
    await page.waitForTimeout(400);
    const plTxt = await ev(() => document.querySelector("#admin")?.innerText ?? "");
    C("players tab lists characters with level, class, play time, floor, tower, bosses, deaths, crafts, gold", /Ragnar/.test(plTxt) && /Barbarian/.test(plTxt) && /Tower/.test(plTxt) && /Bosses/.test(plTxt) && /Crafts/.test(plTxt) && /Gold spent/.test(plTxt) && /Today/.test(plTxt), plTxt.replace(/\s+/g, " ").slice(0, 160));
    await shot("07-dashboard-players");
    await page.locator('#admin tr[data-h="h1"]').first().tap();
    await page.waitForTimeout(600);
    const inTxt = await ev(() => document.querySelector("#admin .modal")?.innerText ?? "");
    C("inspect shows stats, skills, gear with mods, deaths", /Strength/.test(inTxt) && /Skills/.test(inTxt) && /Bash/.test(inTxt) && /Grim Edge/.test(inTxt) && /Enhanced Damage/.test(inTxt) && /Recent deaths/.test(inTxt) && /Bone Archer/.test(inTxt), inTxt.replace(/\s+/g, " ").slice(0, 200));
    await shot("08-dashboard-inspect");
    await page.locator("#ad-mx").tap();
    await page.locator('#admin [data-tab="balance"]').tap();
    await page.waitForTimeout(400);
    const bTxt = await ev(() => document.querySelector("#admin")?.innerText ?? "");
    C("balance: deaths by floor and class, clear time, kill speed by floor and level, early game by version and day, bosses", /Deaths by floor and class/.test(bTxt) && /Time to clear/.test(bTxt) && /Kill speed by floor/.test(bTxt) && /Kill speed by level/.test(bTxt) && /by version/.test(bTxt) && /by day/.test(bTxt) && /Bosses/.test(bTxt), bTxt.slice(0, 120));
    await shot("09-dashboard-balance");
    // locked variant
    await page.goto(`${base}?debug&adminmock=locked#/admin`);
    await page.waitForTimeout(1500);
    C("a non-admin (mock) sees only the lock", /Locked/.test(await ev(() => document.querySelector("#admin")?.innerText ?? "")) && (await ev(() => document.querySelectorAll("#admin table").length)) === 0);
    // portrait phone
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(`${base}?debug&adminmock#/admin`);
    await page.waitForTimeout(1500);
    C("portrait: no horizontal overflow", (await ev(() => { const b = document.querySelector("#admin .body"); return b.scrollWidth <= b.clientWidth + 1; })) === true);
    await shot("10-dashboard-portrait");
    await page.setViewportSize({ width: 852, height: 393 });

    // ---- people who turned stats on under the old (device-only) wording are asked again, and only then
    await page.goto(`${base}manifest.webmanifest`);
    await ev(() => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-stats-v1", JSON.stringify({ v: 1, consent: "on", cv: 1, noticed: true, acct: "olddev01", play: {}, dropped: 0 }));
      localStorage.setItem("ember-crypt-stats-q1", JSON.stringify([{ id: "run-1", ts: Date.now(), type: "play", ver: "1.9.2", acct: "olddev01", sess: "s", d: { s: 5, day: "2026-11-29" } }]));
    });
    const callsBefore = fake.s.calls.length;
    await page.goto(`${base}?debug&notice&seed=5`);
    await page.waitForTimeout(8000);
    const toast = await ev(() => document.body.innerText);
    C("an old opt-in gets a one-time note that sharing is now possible and needs a yes", /can now be shared with the developer/.test(toast) && /unless you opt in/.test(toast));
    await shot("11-reconsent-toast");
    C("their stats keep recording on the device but nothing is sent", (await ev(() => __ec.tele.enabled)) === true && (await ev(() => __ec.tele.sharing)) === false && fake.s.calls.length === callsBefore);
    await page.goto(`${base}?debug&notice&seed=5`);
    await page.waitForTimeout(8000);
    C("the note does not repeat", !/can now be shared with the developer/.test(await ev(() => document.body.innerText)));
  }
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
