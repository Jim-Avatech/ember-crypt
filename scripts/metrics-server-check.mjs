// v1.11: checks the live metrics backend with two throw-away test players (no invite code any more; reads URL/keys from .env.local,
// prints no secrets): nickname-only join, ingest, idempotency, write isolation, open dashboard reads, direct table access refused.
// usage: node scripts/metrics-server-check.mjs   (creates two "zz-test-..." players and deletes them at the end)
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }));
const URLB = env.VITE_SUPABASE_URL, KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY;
const rpc = async (fn, body) => { const r = await fetch(`${URLB}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify(body) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, j }; };
let ok = 0, n = 0;
const check = (name, cond, info = "") => { n++; if (cond) ok++; console.log(cond ? "PASS" : "FAIL", name, cond ? "" : JSON.stringify(info).slice(0, 200)); };
const ev = (type, o = {}) => ({ id: randomUUID(), ts: Date.now(), type, ver: "1.11", acct: "x", sess: "s1", hid: "hztest", cls: "barbarian", lvl: 5, floor: 3, d: {}, ...o });
const sfx = Math.random().toString(36).slice(2, 7);
const A = (await rpc("join_player", { p_nickname: `zz-test-a-${sfx}`, p_device: `zzdeva${sfx}` })).j;
const B = (await rpc("join_player", { p_nickname: `zz-test-b-${sfx}`, p_device: `zzdevb${sfx}` })).j;
try {
  check("player A joins with a nickname only", A.ok === true && !!A.key && !!A.player, A);
  check("player B joins", B.ok === true && !!B.key, B);
  check("duplicate nickname refused, ignoring case and spaces", (await rpc("join_player", { p_nickname: `  ZZ-TEST-A-${sfx.toUpperCase()} `, p_device: `zzdevd${sfx}` })).j.error === "nickname_taken");
  check("bad nickname refused", (await rpc("join_player", { p_nickname: "<b>", p_device: `zzdeve${sfx}` })).j.error === "bad_nickname");
  check("too-short / too-long nicknames refused", (await rpc("join_player", { p_nickname: "a", p_device: `zzdevf${sfx}` })).j.error === "bad_nickname" && (await rpc("join_player", { p_nickname: "x".repeat(21), p_device: `zzdevg${sfx}` })).j.error === "bad_nickname");
  check("bad device id refused", (await rpc("join_player", { p_nickname: `zz-test-c-${sfx}`, p_device: "x" })).j.error === "bad_device");
  const re = (await rpc("join_player", { p_nickname: `zz-test-a-${sfx}`, p_device: `zzdeva${sfx}` })).j;
  check("same device re-joins as the same player with a fresh key", re.ok && re.player === A.player && re.key !== A.key, re);
  check("the old key stops working after a re-join", (await rpc("whoami", { p_key: A.key })).j.error === "bad_key");
  A.key = re.key;
  check("the client-facing join result carries no admin flag the client could trust", re.admin === undefined);

  const batch = [
    ev("session_start", { d: { standalone: false } }), ev("hero_create", { floor: 0, lvl: 1, d: { class: "barbarian" } }),
    ev("floor_enter", { d: { act: 1, lvl: 3, from: "stairs", attempt: 1 } }), ev("kills", { d: { n: 12, elites: 1, window_s: 30, by: { fallen: 12 } } }),
    ev("floor_clear", { d: { dur_s: 74.2, kills: 30, attempt: 1 } }), ev("death", { d: { cause: "fallen", cause_name: "Fallen", elem: "phys", attempt: 1 } }),
    ev("boss_kill", { d: { boss: "boss", final: false, ttk_s: 21.5 } }), ev("play", { floor: 0, d: { day: "2026-11-29", s: 300 } }),
    ev("gold_spend", { floor: 0, d: { sink: "craft", amount: 450 } }), ev("craft", { floor: 0, d: { base: "sword", cost: 450 } }),
    ev("snapshot", { floor: 0, d: { reason: "periodic", name: "Testy", max_floor: 4, tower_best: 0, kills: 40, life: { deaths: 1, crafts: 1, goldSpent: 450, bossKills: 1 }, stats: { str: 30 }, equip: { main: { b: "sword" } }, skills: { bash: 2 } } }),
    ev("bogus_type"), { ...ev("play"), d: { s: "NaN", day: "x" } }, { ...ev("kills"), id: "not-a-uuid" },
  ];
  const r1 = (await rpc("ingest_events", { p_key: A.key, p_events: batch })).j;
  check("ingest accepts the good events and skips the bad ones", r1.ok === true && r1.accepted === 11 && r1.skipped === 3, r1);
  const r2 = (await rpc("ingest_events", { p_key: A.key, p_events: batch })).j;
  check("sending the same batch again adds nothing (idempotent on event id)", r2.ok === true && r2.accepted === 1 /* the snapshot always refreshes the hero row */, r2);
  check("a wrong key cannot ingest", (await rpc("ingest_events", { p_key: "nope", p_events: batch })).j.error === "bad_key");
  check("an oversized batch is refused", (await rpc("ingest_events", { p_key: B.key, p_events: Array(51).fill(ev("play", { d: { day: "2026-11-29", s: 1 } })) })).j.error === "bad_batch");
  check("player B can ingest its own events", (await rpc("ingest_events", { p_key: B.key, p_events: [ev("death", { hid: "hbtest" })] })).j.accepted === 1);

  // the dashboard is open to every player
  const o = (await rpc("admin_overview", { p_key: B.key })).j;
  check("any player (B, not an admin) can read the overview, including A's play", o.ok === true && o.players >= 2 && Number(o.play_s) >= 300 && o.deaths >= 2 && Number(o.kills) >= 12, o);
  const p = (await rpc("admin_players", { p_key: B.key })).j;
  const h = p.heroes?.find((x) => x.hid === "hztest");
  check("B sees A's character row (level, floor, play, deaths, bosses, crafts, gold)", p.ok && h && h.level >= 5 && h.max_floor === 4 && Number(h.play_total_s) === 300 && h.deaths >= 1 && h.bosses >= 1 && h.crafts >= 1 && Number(h.gold_spent) >= 450, h);
  const hero = (await rpc("admin_hero", { p_key: B.key, p_player: A.player, p_hid: "hztest" })).j;
  check("B can inspect A's character (snapshot, play by day, deaths)", hero.ok && hero.snapshot?.equip?.main?.b === "sword" && hero.play_by_day.length === 1 && hero.recent_deaths.length === 1, hero);
  const bal = (await rpc("admin_balance", { p_key: B.key })).j;
  check("balance views return rows", bal.ok && bal.deaths_by_floor.some((x) => x.floor === 3 && x.deaths >= 1 && x.entries >= 1) && bal.clear_times.some((x) => x.floor === 3) && bal.kill_speed_floor.some((x) => x.floor === 3 && Number(x.kpm) === 24) && bal.early_by_ver.some((x) => x.ver === "1.11") && bal.bosses.some((x) => x.boss === "boss"), bal);
  check("a version filter works", (await rpc("admin_balance", { p_key: A.key, p_ver: "0.0" })).j.deaths_by_floor.length === 0);
  for (const fn of ["admin_overview", "admin_players", "admin_balance"]) check(`no key / a wrong key still gets nothing from ${fn}`, (await rpc(fn, { p_key: "" })).j.ok === false && (await rpc(fn, { p_key: "nope" })).j.ok === false);

  // write isolation: a player can only change their own rows
  const sel = await rpc("rename_player", { p_key: B.key, p_nickname: `zz-test-a-${sfx}` });
  check("B cannot rename itself onto A", sel.j.error === "nickname_taken");
  const delB = (await rpc("delete_my_data", { p_key: B.key })).j;
  const afterB = (await rpc("admin_players", { p_key: A.key })).j;
  check("B deleting its data leaves A's untouched", delB.ok === true && afterB.heroes.some((x) => x.hid === "hztest") && !afterB.players.some((x) => x.nickname === `zz-test-b-${sfx}`), afterB.players);

  // the Data API cannot touch the tables at all
  for (const t of ["players", "events", "heroes", "invite_codes"]) {
    const r = await fetch(`${URLB}/rest/v1/${t}?select=*`, { headers: { apikey: KEY } });
    check(`direct REST read of ${t} is refused`, r.status >= 400, r.status);
    const r2 = await fetch(`${URLB}/rest/v1/${t}?select=*`, { headers: { apikey: KEY, "Accept-Profile": "metrics" } });
    const txt = await r2.text();
    check(`direct REST read of metrics.${t} is refused (schema not exposed)`, r2.status >= 400 && !txt.includes(A.key), r2.status);
    const w = await fetch(`${URLB}/rest/v1/${t}?id=not.is.null`, { method: "PATCH", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ is_admin: true }) });
    check(`direct REST write to ${t} is refused`, w.status >= 400, w.status);
  }
  for (const fn of ["player_by_key", "is_admin", "can_view", "hash"]) {
    const w = await fetch(`${URLB}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ p_key: A.key }) });
    check(`helper ${fn} is not callable through the API`, w.status >= 400, w.status);
  }
  const me = (await rpc("whoami", { p_key: A.key })).j;
  check("whoami works", me.ok && me.nickname === `zz-test-a-${sfx}`, me);
  const rn = (await rpc("rename_player", { p_key: A.key, p_nickname: `zz-test-a2-${sfx}` })).j;
  check("a player can rename themself", rn.ok === true, rn);
} finally {
  if (A?.key) check("test player A deleted", (await rpc("delete_my_data", { p_key: A.key })).j.ok === true);
  if (B?.key) await rpc("delete_my_data", { p_key: B.key });
}
console.log(`${ok}/${n} checks passed`);
process.exit(ok === n ? 0 : 1);
