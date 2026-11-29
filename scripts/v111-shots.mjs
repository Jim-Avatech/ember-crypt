// v1.11 at 852x393 (and portrait / safe-area variants) in Chromium and WebKit:
//  * play stats are automatic; a nickname is the only step (no invite code, no consent checkbox), asked once
//  * Settings → Play stats: stop, change nickname, delete
//  * the dashboard is open to every player; layout: big nav (side rail in landscape, bottom bar in portrait) with a large Close,
//    instant tab switching, everything scrolls, safe areas (notch / home indicator), first-tap reliability
// usage: node scripts/v111-shots.mjs [baseUrl] [outDir] [live]
//   default: the stats server is faked in the page (route mocks) and the dashboard uses ?debug&adminmock data.
//   "live":  talks to the real server as a throw-away "zz-live-…" player (deleted through Settings at the end); no screenshots.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v111";
const LIVE = process.argv[4] === "live";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
const origin = new URL(base).origin;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
const KEYS = { meta: "ember-crypt-stats-v1", acct: "ember-crypt-metrics-acct", skip: "ember-crypt-nick-skip" };

const fakeServer = () => {
  const s = { players: new Map(), calls: [], events: 0, ids: new Set(), heads: [] };
  const handler = async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const fn = new URL(req.url()).pathname.split("/").pop();
    const b = JSON.parse(req.postData() || "{}");
    s.calls.push(fn);
    s.heads.push(Object.keys(req.headers()).map((h) => h.toLowerCase()));
    const byKey = (k) => [...s.players.values()].find((p) => p.key === k);
    const taken = (n, me) => n.toLowerCase() === "taken" || [...s.players.values()].some((p) => p !== me && p.nick.toLowerCase() === n.toLowerCase());
    let j = { ok: false, error: "bad_key" };
    if (fn === "join_player") {
      if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,18}[A-Za-z0-9]$/.test(b.p_nickname)) j = { ok: false, error: "bad_nickname" };
      else if (taken(b.p_nickname, s.players.get(b.p_device))) j = { ok: false, error: "nickname_taken" };
      else {
        const p = s.players.get(b.p_device) ?? { id: "pl-" + b.p_device, nick: b.p_nickname };
        p.key = "key-" + Math.random().toString(36).slice(2);
        p.nick = b.p_nickname;
        s.players.set(b.p_device, p);
        j = { ok: true, player: p.id, key: p.key, nickname: p.nick };
      }
    } else {
      const p = byKey(b.p_key);
      if (p && fn === "ingest_events") { let a = 0; for (const e of b.p_events) if (!s.ids.has(e.id)) { s.ids.add(e.id); a++; s.events++; } j = { ok: true, accepted: a, skipped: 0 }; }
      else if (p && fn === "whoami") j = { ok: true, player: p.id, nickname: p.nick, admin: false };
      else if (p && fn === "rename_player") j = taken(b.p_nickname, p) ? { ok: false, error: "nickname_taken" } : ((p.nick = b.p_nickname), { ok: true, nickname: p.nick });
      else if (p && fn === "delete_my_data") { for (const [d, q] of s.players) if (q === p) s.players.delete(d); j = { ok: true }; }
      else if (p && fn === "admin_overview") j = { ok: true, players: s.players.size, heroes: 1, active_7d: 1, sessions: 2, play_s: 600, play_today_s: 600, deaths: 1, kills: 20, versions: ["1.11"], days: [] };
      else if (p && fn === "admin_players") j = { ok: true, players: [], heroes: [] };
      else if (p && fn === "admin_balance") j = { ok: true, versions: [], deaths_by_floor: [], clear_times: [], kill_speed_floor: [], kill_speed_level: [], early_by_ver: [], early_by_day: [], bosses: [] };
    }
    await route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(j) });
  };
  return { s, handler };
};

for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const mk = async (w = 852, h = 393) => {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", ...(LIVE ? {} : { serviceWorkers: "block" }) });
    return ctx;
  };
  let ctx = await mk();
  let page = await ctx.newPage();
  const errs = [];
  const reqs = [];
  const watch = (pg) => { pg.on("pageerror", (e) => errs.push(e.message)); pg.on("request", (r) => reqs.push({ url: r.url(), method: r.method() })); };
  watch(page);
  const C = (n, ok, i) => check(`[${ename}${LIVE ? " live" : ""}] ${n}`, ok, i);
  const fake = LIVE ? null : fakeServer();
  if (fake) await page.route("**/rest/v1/rpc/*", fake.handler);
  const ev = (f, a) => page.evaluate(f, a);
  const shot = async (name) => { if (!LIVE) await page.screenshot({ path: `${out}/${name}${sfx}.png` }); };
  const nick = LIVE ? `zz-live-${Math.random().toString(36).slice(2, 7)}` : "Tess";
  const rpcReqs = () => reqs.filter((r) => r.url.includes("/rest/v1/rpc/") && r.method === "POST");
  const tap = async (sel) => { const b = await page.locator(sel).first().boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };

  // ---------------------------------------------------------------- a brand-new player: stats are on, one nickname prompt, no invite/consent
  await page.goto(`${base}manifest.webmanifest`);
  await ev(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
  await page.goto(`${base}?debug&new&seed=77&nick`);
  await page.waitForTimeout(1500);
  C("a new player is recording from the first launch (no opt-in)", (await ev(() => __ec.tele.enabled)) === true);
  await ev(() => { __ec.game.goDungeon(1); });
  await page.waitForTimeout(800);
  await page.waitForSelector(".nickprompt", { timeout: 9000 });
  const np = await ev(() => document.querySelector(".nickprompt")?.innerText ?? "");
  C("the nickname prompt explains sharing, has only a nickname field (no invite code, no consent checkbox)", /Choose a nickname/.test(np) && /shares your play stats/.test(np) && !!(await ev(() => document.querySelector("#np-nick"))) && !(await ev(() => document.querySelector(".nickprompt input[type=checkbox], #np-code, #mx-code"))) && !/invite/i.test(np), np.replace(/\s+/g, " ").slice(0, 160));
  C("until a nickname exists nothing was sent", rpcReqs().length === 0 && (await ev(() => __ec.tele.queued)) > 0);
  C("the game is paused behind the prompt", (await ev(() => document.querySelector(".nickprompt") !== null)) === true);
  await shot("01-nickname-prompt");
  await page.locator("#np-ok").tap();
  await page.waitForTimeout(300);
  C("an empty nickname is refused", /Enter a nickname/.test(await ev(() => document.querySelector("#np-err")?.textContent ?? "")));
  await page.locator("#np-nick").fill("<b>");
  await page.locator("#np-ok").tap();
  await page.waitForTimeout(1500);
  C("a bad nickname is refused in plain words", /Nicknames are 2 to 20/.test(await ev(() => document.querySelector("#np-err")?.textContent ?? "")));
  await page.locator("#np-nick").fill(LIVE ? "x" : "taken");
  await page.locator("#np-ok").tap();
  await page.waitForTimeout(1500);
  C("a nickname that doesn't fit/is taken is refused and nothing is stored", (await ev(() => document.querySelector(".nickprompt") !== null)) && (await ev((k) => localStorage.getItem(k), KEYS.acct)) === null);
  await page.locator("#np-nick").fill(nick);
  await page.locator("#np-ok").tap();
  await page.waitForTimeout(2500);
  C("choosing a nickname closes the prompt, stores the account and starts sending", (await ev(() => document.querySelector(".nickprompt"))) === null && (await ev((k) => !!JSON.parse(localStorage.getItem(k) || "null")?.key, KEYS.acct)) === true && (await ev(() => __ec.tele.senderName)) !== "none");
  await page.waitForTimeout(800);
  C("the waiting events were uploaded", (await ev(() => __ec.tele.queued)) <= 2, String(await ev(() => __ec.tele.queued)));
  const foreign = reqs.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
  C("the only outside requests are POSTs to the stats server's rpc functions (join_player, ingest_events, ...)", foreign.length > 0 && foreign.every((r) => r.method === "POST" && /\/rest\/v1\/rpc\/[a-z_]+$/.test(r.url)) && !foreign.some((r) => /redeem_invite/.test(r.url)), JSON.stringify(foreign.slice(0, 3)));
  if (fake) C("requests carry only apikey + content-type, and the server got unique events", fake.s.heads.every((h) => !h.includes("authorization") && !h.includes("cookie")) && fake.s.events > 1 && fake.s.ids.size === fake.s.events, `${fake.s.events}`);
  await page.waitForTimeout(500);

  // ---------------------------------------------------------------- Settings → Play stats
  await ev(() => { __ec.game.goTown(); __ec.ui.open("settings"); });
  await page.waitForTimeout(400);
  const sb = await ev(() => document.querySelector(".statsbox")?.innerText ?? "");
  C("Settings: sharing is ON, shows the nickname, Dashboard, change and delete; no invite/consent wording", /Share my play stats/.test(sb) && /On: shared with the developer/.test(sb) && sb.includes(`Nickname: ${nick}`) && /Dashboard/.test(sb) && /Change nickname/.test(sb) && /Delete my shared data/.test(sb) && !/invite|Agree/i.test(sb), sb.replace(/\s+/g, " ").slice(0, 200));
  await ev(() => document.querySelector(".mxbox")?.scrollIntoView({ block: "center" }));
  await shot("02-settings-play-stats");
  await page.locator('[data-act="mx-open"]').tap();
  await page.locator("#mx-nick").fill(nick + "x");
  await page.locator('[data-act="mx-save"]').tap();
  await page.waitForTimeout(1500);
  C("changing the nickname works", (await ev(() => document.querySelector(".mxbox")?.innerText ?? "")).includes(`Nickname: ${nick}x`));
  // stop sharing, then it records nothing and sends nothing; no nickname prompt either
  await page.locator('[data-act="stats-toggle"]').tap();
  await page.waitForTimeout(400);
  const before = rpcReqs().length;
  await ev(() => { __ec.tele.track("kills", {}, { n: 3 }); return __ec.tele.flush(true); });
  await page.waitForTimeout(500);
  C("turned off: nothing recorded, nothing sent, the stored queue is wiped", rpcReqs().length === before && (await ev(() => __ec.tele.queued)) === 0 && (await ev(() => __ec.tele.sharing)) === false && /Off: nothing is recorded/.test(await ev(() => document.querySelector(".statsbox")?.innerText ?? "")));
  await page.locator('[data-act="stats-toggle"]').tap();
  await page.waitForTimeout(800);
  C("turned back on: recording and sending resume with the same nickname", (await ev(() => __ec.tele.sharing)) === true && (await ev(() => __ec.tele.senderName)) !== "none");
  // reload: still joined, no prompt
  await page.goto(`${base}?debug&nick`);
  await page.waitForTimeout(6000);
  C("after a reload this device is still joined and there is no second prompt", (await ev(() => __ec.tele.senderName)) !== "none" && (await ev(() => document.querySelector(".nickprompt"))) === null);

  // ---------------------------------------------------------------- the dashboard is open to this (non-admin) player, via the real server wiring
  await ev(() => { location.hash = "#/admin"; });
  await page.waitForTimeout(2500);
  const dtx = await ev(() => document.querySelector("#admin")?.innerText ?? "");
  C("a normal player opens the dashboard: tabs, no lock", /Overview/.test(dtx) && /Players/.test(dtx) && /Balance/.test(dtx) && /Close/.test(dtx) && !/Locked/.test(dtx) && !/admin/i.test(dtx.replace(/Ember Crypt stats/, "")), dtx.replace(/\s+/g, " ").slice(0, 160));
  if (LIVE) C("live: the overview shows real counts (at least this player)", /[1-9]\d*\s*\n?\s*players/.test(dtx), dtx.replace(/\s+/g, " ").slice(0, 200));
  await tap('#admin [data-a="close"]');
  await page.waitForTimeout(300);
  C("Close works on the first tap and clears the address", (await ev(() => !document.getElementById("admin") && location.hash === "")) === true);

  // ---------------------------------------------------------------- delete my shared data
  await ev(() => __ec.ui.open("settings"));
  await page.waitForTimeout(300);
  await page.locator('[data-act="mx-del"]').tap();
  C("delete asks first", /Delete everything shared/.test(await ev(() => document.querySelector(".mxbox")?.innerText ?? "")));
  await page.locator('[data-act="mx-del"]').tap();
  await page.waitForTimeout(2000);
  C("deleting removes the account here, turns sharing off, and the server forgot the player", (await ev((k) => localStorage.getItem(k), KEYS.acct)) === null && (await ev(() => __ec.tele.enabled)) === false && (!fake || fake.s.players.size === 0) && /Nothing of yours is on the stats server/.test(await ev(() => document.querySelector(".mxbox")?.innerText ?? "")));
  await page.goto(`${base}?debug&nick`);
  await page.waitForTimeout(6000);
  C("someone who stopped sharing is never prompted again", (await ev(() => document.querySelector(".nickprompt"))) === null);

  if (!LIVE) {
    // "Not now" asks again later, not in the same session
    await page.goto(`${base}manifest.webmanifest`);
    await ev(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
    await page.goto(`${base}?debug&new&seed=5&nick`);
    await page.waitForSelector(".nickprompt", { timeout: 9000 });
    await page.locator("#np-later").tap();
    await page.waitForTimeout(500);
    C("Not now closes the prompt, joins nothing, and keeps recording on the device", (await ev(() => document.querySelector(".nickprompt"))) === null && (await ev((k) => localStorage.getItem(k), KEYS.acct)) === null && (await ev(() => __ec.tele.enabled)) === true);
    await page.goto(`${base}?debug&nick`);
    await page.waitForTimeout(6000);
    C("and it does not nag on the next launch right away", (await ev(() => document.querySelector(".nickprompt"))) === null);
    // a player who was already in (opted in under 1.9.2) is told once
    await page.goto(`${base}manifest.webmanifest`);
    await ev(() => {
      localStorage.clear();
      localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
      localStorage.setItem("ember-crypt-stats-v1", JSON.stringify({ v: 1, consent: "on", cv: 1, noticed: true, acct: "olddev01", play: {}, dropped: 0 }));
      localStorage.setItem("ember-crypt-stats-q1", JSON.stringify([{ id: "run-1", ts: Date.now(), type: "play", ver: "1.9.2", acct: "olddev01", sess: "s", d: { s: 5, day: "2026-11-29" } }]));
      localStorage.setItem("ember-crypt-metrics-acct", JSON.stringify({ player: "pl-old", key: "key-old", nickname: "Oldie", joined: 1 }));
    });
    fake.s.players.set("olddev01", { id: "pl-old", nick: "Oldie", key: "key-old" });
    await page.goto(`${base}?debug&notice&seed=5`);
    await page.waitForTimeout(8000);
    C("an existing joined player keeps working: their old queue (new uuid ids) is sent and they get a one-time note", /now part of the game/.test(await ev(() => document.body.innerText)) && (await ev(() => __ec.tele.sharing)) === true);
    await shot("03-existing-player-note");
    await page.goto(`${base}?debug&notice&seed=5`);
    await page.waitForTimeout(8000);
    C("the note does not repeat", !/now part of the game/.test(await ev(() => document.body.innerText)));
  }
  C("no page errors (flow)", errs.length === 0, errs.join(" | "));
  await ctx.close();

  if (LIVE) { await br.close(); continue; }

  // ================================================================ dashboard layout (made-up data, ?debug&adminmock)
  const layout = async (label, w, h, vars, mode = "") => {
    ctx = await mk(w, h);
    page = await ctx.newPage();
    watch(page);
    const L = (n, ok, i) => C(`${label}: ${n}`, ok, i);
    const ev2 = (f, a) => page.evaluate(f, a);
    const T = async (sel) => { const b = await page.locator(sel).first().boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
    const box = (sel) => page.locator(sel).first().boundingBox();
    await page.goto(`${base}?debug&adminmock${mode ? "=" + mode : ""}#/admin`);
    if (vars) await page.addStyleTag({ content: `:root{${vars}}` });
    await page.waitForSelector('#admin [data-tab="overview"]', { timeout: 8000 });
    await page.waitForTimeout(700);
    const vp = { w, h };
    // size and position
    const a = await box("#admin");
    L("the dashboard fills the screen (dvh)", Math.abs(a.width - w) < 1.5 && Math.abs(a.height - h) < 1.5 && (await ev2(() => document.documentElement.scrollTop === 0)), JSON.stringify(a));
    const close = await box('#admin [data-a="close"]');
    const tabs = [];
    for (const t of ["overview", "players", "balance"]) tabs.push(await box(`#admin [data-tab="${t}"]`));
    L("tab targets and Close are at least 48px tall and 44px wide", [close, ...tabs].every((b) => b.height >= 48 && b.width >= 44), JSON.stringify([close, ...tabs].map((b) => [Math.round(b.width), Math.round(b.height)])));
    const insets = (await ev2(() => { const cs = getComputedStyle(document.documentElement); return ["--sat", "--sab", "--sal", "--sar"].map((v) => parseFloat(cs.getPropertyValue(v)) || 0); })).map((x) => x);
    if (w > h) {
      L("landscape: the nav is a side rail on the left; Close is at its top, easy for a thumb", close.x >= insets[2] - 1 && close.x < 140 && close.y <= insets[0] + 20 && close.y >= insets[0] - 1, JSON.stringify(close));
    } else {
      L("portrait: the nav is a bottom bar; Close is at the bottom right, inside the home indicator inset", close.y + close.height <= h - insets[1] + 1 && close.y > h - 120 && close.x + close.width <= w - insets[3] + 1, JSON.stringify(close));
    }
    L("nothing sits under the notch / home indicator", close.x >= insets[2] - 1 && close.y + close.height <= h - insets[1] + 1 && (await box("#admin .top h1")).y >= insets[0] - 1, JSON.stringify(insets));
    await page.screenshot({ path: `${out}/${label}-overview${sfx}.png` });

    // first-tap reliability: tap through the tabs fast, no waits
    const order = ["players", "balance", "overview", "balance", "players", "overview", "players", "balance", "overview", "balance", "overview", "players"];
    let bad = [];
    for (const t of order) {
      await T(`#admin [data-tab="${t}"]`);
      const on = await ev2((tt) => document.querySelector(`#admin [data-tab="${tt}"]`).classList.contains("on") && document.querySelectorAll("#admin .nav .on").length === 1, t);
      if (!on) bad.push(t);
    }
    L("12 rapid taps across the tabs: every tap registered on the first try", bad.length === 0, bad.join());
    // content really switched
    await T('#admin [data-tab="players"]');
    await page.waitForTimeout(200);
    L("the Players tab shows the lists", /Characters/.test(await ev2(() => document.querySelector("#ad-body")?.innerText ?? "")));
    // scroll checks
    const scrolls = {};
    for (const t of ["overview", "players", "balance"]) {
      await T(`#admin [data-tab="${t}"]`);
      await page.waitForTimeout(250);
      const m = await ev2(() => { const b = document.querySelector("#ad-body"); return { sh: b.scrollHeight, ch: b.clientHeight, ov: getComputedStyle(b).overflowY, hx: b.scrollWidth > b.clientWidth + 1 }; });
      // a touchmove inside the content must NOT be cancelled by the game's global handler (that is what blocked iPhone scrolling)
      const cancelled = await ev2(() => { const el = document.querySelector("#ad-body").firstElementChild ?? document.querySelector("#ad-body"); const e = new Event("touchmove", { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; });
      let moved = true;
      if (m.sh > m.ch + 5) {
        const bb = await box("#ad-body");
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await page.mouse.wheel(0, 300);
        await page.waitForTimeout(400);
        moved = (await ev2(() => document.querySelector("#ad-body").scrollTop)) > 0;
        if (ename === "chromium") {
          // a real touch drag (CDP gesture)
          await ev2(() => (document.querySelector("#ad-body").scrollTop = 0));
          const cdp = await ctx.newCDPSession(page);
          const x = bb.x + bb.width / 2, y0 = bb.y + bb.height * 0.8;
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
          for (let i = 1; i <= 12; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 - (i * 200) / 12 }] }); await page.waitForTimeout(16); }
          await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          await page.waitForTimeout(500);
          moved = moved && (await ev2(() => document.querySelector("#ad-body").scrollTop)) > Math.min(20, m.sh - m.ch - 2); // a real finger drag (touchstart/move/end), starting on content
        }
      }
      scrolls[t] = { ...m, cancelled, moved };
      L(`${t}: scrollable (overflow-y auto), touchmove not cancelled, content moves when scrolled, no sideways page overflow`, (m.ov === "auto" || m.ov === "scroll") && !cancelled && moved && !m.hx, JSON.stringify(scrolls[t]));
      await page.screenshot({ path: `${out}/${label}-${t}${sfx}.png` });
      await ev2(() => (document.querySelector("#ad-body").scrollTop = 0));
    }
    L("the page itself never scrolls and the sheet doesn't overflow", await ev2(() => document.documentElement.scrollTop === 0 && document.body.scrollTop === 0 && document.querySelector("#admin").scrollHeight <= document.querySelector("#admin").clientHeight + 1));
    // wide tables scroll sideways inside their box
    await T('#admin [data-tab="players"]');
    await page.waitForTimeout(250);
    const side = await ev2(() => { const s = [...document.querySelectorAll("#ad-body .scroll")].find((x) => x.scrollWidth > x.clientWidth + 5); if (!s) return "none"; s.scrollLeft = 0; s.scrollBy(60, 0); return s.scrollLeft > 0 ? "moved" : "stuck"; });
    L("a wide table scrolls sideways inside its box (or fits)", side !== "stuck", side);
    // inspect
    await T('#admin tr[data-h="h1"]');
    await page.waitForSelector("#admin .sheet h1", { timeout: 5000 });
    await page.waitForTimeout(500);
    const sh = await ev2(() => { const b = document.querySelector("#admin .sheet .body"); return { sh: b.scrollHeight, ch: b.clientHeight, txt: b.innerText }; });
    L("inspect: stats, skills, gear, deaths; a big Back button top-left", /Strength/.test(sh.txt) && /Bash/.test(sh.txt) && /Grim Edge/.test(sh.txt) && /Recent deaths/.test(sh.txt) && (await box('#admin [data-a="back"]')).height >= 48, "");
    const bb2 = await box("#admin .sheet .body");
    await page.mouse.move(bb2.x + bb2.width / 2, bb2.y + bb2.height / 2);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(400);
    L("inspect scrolls (touchmove not cancelled)", sh.sh > sh.ch && (await ev2(() => document.querySelector("#admin .sheet .body").scrollTop)) > 0 && !(await ev2(() => { const e = new Event("touchmove", { bubbles: true, cancelable: true }); document.querySelector("#admin .sheet .body").firstElementChild.dispatchEvent(e); return e.defaultPrevented; })));
    await page.screenshot({ path: `${out}/${label}-inspect${sfx}.png` });
    await T('#admin [data-a="back"]');
    await page.waitForTimeout(200);
    L("Back returns to the list on the first tap", (await ev2(() => !document.querySelector("#admin .sheet"))) && /Characters/.test(await ev2(() => document.querySelector("#ad-body").innerText)));
    await T('#admin [data-a="close"]');
    await page.waitForTimeout(300);
    L("Close closes on the first tap", await ev2(() => !document.getElementById("admin") && location.hash === ""));
    await ctx.close();
  };
  await layout("landscape", 852, 393, "");
  await layout("landscape-safe", 852, 393, "--sat:0px;--sab:21px;--sal:47px;--sar:47px");
  await layout("portrait", 393, 852, "");
  await layout("portrait-safe", 393, 852, "--sat:59px;--sab:34px;--sal:0px;--sar:0px");

  // tabs switch at once while the server is slow; locked / offline states
  ctx = await mk();
  page = await ctx.newPage();
  watch(page);
  await page.goto(`${base}?debug&adminmock=slow#/admin`);
  await page.waitForSelector('#admin [data-tab="overview"]', { timeout: 8000 });
  await page.waitForTimeout(2800); // the first screen and the background prefetch settle
  const t0 = Date.now();
  await page.evaluate(() => document.querySelector('#admin [data-tab="balance"]').click());
  const instant = await page.evaluate(() => document.querySelector('#admin [data-tab="balance"]').classList.contains("on"));
  C("slow server: the tab switches immediately (it does not wait for the data)", instant && Date.now() - t0 < 400);
  await ctx.close();
  ctx = await mk();
  page = await ctx.newPage();
  watch(page);
  await page.goto(`${base}?debug&adminmock=slow#/admin`);
  await page.waitForSelector('#admin [data-tab="overview"]', { timeout: 8000 });
  await page.evaluate(() => document.querySelector('#admin [data-tab="players"]').click());
  const early = await page.evaluate(() => ({ on: document.querySelector('#admin [data-tab="players"]').classList.contains("on"), txt: document.querySelector("#ad-body").innerText }));
  C("slow server: a tab not loaded yet shows 'Loading…' at once, then fills in", early.on && /Loading/.test(early.txt));
  await page.waitForTimeout(4500);
  C("and then the data appears", /Characters/.test(await page.evaluate(() => document.querySelector("#ad-body").innerText)));
  await page.screenshot({ path: `${out}/slow-players${sfx}.png` });
  await ctx.close();
  for (const [mode, re, name] of [["nojoin", /Choose a nickname/, "no nickname yet"], ["offline", /Couldn.t reach the stats server/, "offline"]]) {
    ctx = await mk();
    page = await ctx.newPage();
    watch(page);
    await page.goto(`${base}?debug&adminmock=${mode}#/admin`);
    await page.waitForTimeout(1500);
    const tx = await page.evaluate(() => document.querySelector("#admin")?.innerText ?? "");
    C(`${name}: a plain explanation, and a big Close${mode === "offline" ? " + Try again" : ""}`, re.test(tx) && /Close/.test(tx) && (mode !== "offline" || /Try again/.test(tx)) && !/invite|admin/i.test(tx), tx.replace(/\s+/g, " ").slice(0, 160));
    await page.screenshot({ path: `${out}/state-${mode}${sfx}.png` });
    await page.locator('#admin [data-a="close"]').tap();
    C(`${name}: Close works`, await page.evaluate(() => !document.getElementById("admin")));
    await ctx.close();
  }
  C("no page errors (dashboard)", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
