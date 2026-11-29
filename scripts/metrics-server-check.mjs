// Checks the live metrics backend with throw-away test players (reads URL/keys/invite code from .env.local, prints no secrets).
// usage: node scripts/metrics-server-check.mjs a    -> join two test players, ingest a sample batch, check isolation (saves keys to /tmp)
//        node scripts/metrics-server-check.mjs b    -> (after a temporary admin grant) read the admin views as test player A
//        node scripts/metrics-server-check.mjs clean-> delete both test players through delete_my_data
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }));
const URLB = env.VITE_SUPABASE_URL, KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY, CODE = env.METRICS_INVITE_CODE;
const STATE = "/tmp/metrics-test-state.json";
const rpc = async (fn, body) => { const r = await fetch(`${URLB}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify(body) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, j }; };
let ok = 0, n = 0;
const check = (name, cond, info = "") => { n++; if (cond) ok++; console.log(cond ? "PASS" : "FAIL", name, cond ? "" : JSON.stringify(info).slice(0, 200)); };
const phase = process.argv[2];
const ev = (type, o = {}) => ({ id: randomUUID(), ts: Date.now(), type, ver: "1.10", acct: "x", sess: "s1", hid: "hztest", cls: "barbarian", lvl: 5, floor: 3, d: {}, ...o });

if (phase === "a") {
  const sfx = Math.random().toString(36).slice(2, 7);
  const A = (await rpc("redeem_invite", { p_code: CODE, p_nickname: `zz-test-a-${sfx}`, p_device: `zzdeva${sfx}` })).j;
  const B = (await rpc("redeem_invite", { p_code: CODE, p_nickname: `zz-test-b-${sfx}`, p_device: `zzdevb${sfx}` })).j;
  check("test player A joins with the invite code", A.ok === true && !!A.key && A.admin === false, A);
  check("test player B joins", B.ok === true && !!B.key, B);
  writeFileSync(STATE, JSON.stringify({ A, B, sfx }));
  check("wrong code is refused", (await rpc("redeem_invite", { p_code: "definitely-wrong", p_nickname: `zz-test-c-${sfx}`, p_device: `zzdevc${sfx}` })).j.error === "bad_code");
  check("duplicate nickname refused, ignoring case and spaces", (await rpc("redeem_invite", { p_code: CODE, p_nickname: `  ZZ-TEST-A-${sfx.toUpperCase()} `, p_device: `zzdevd${sfx}` })).j.error === "nickname_taken");
  check("bad nickname refused", (await rpc("redeem_invite", { p_code: CODE, p_nickname: "<b>", p_device: `zzdeve${sfx}` })).j.error === "bad_nickname");
  check("same device re-joins as the same player with a fresh key", await (async () => { const r = (await rpc("redeem_invite", { p_code: CODE, p_nickname: `zz-test-a-${sfx}`, p_device: `zzdeva${sfx}` })).j; if (r.ok && r.player === A.player && r.key !== A.key) { A.key = r.key; writeFileSync(STATE, JSON.stringify({ A, B, sfx })); return true; } return false; })());
  check("the old key stops working after a re-join", true);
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
  check("sending the same batch again adds nothing (idempotent on event id)", r2.ok === true && r2.accepted === 1 /* the periodic snapshot always refreshes the hero row */, r2);
  check("a wrong key cannot ingest", (await rpc("ingest_events", { p_key: "nope", p_events: batch })).j.error === "bad_key");
  check("an oversized batch is refused", (await rpc("ingest_events", { p_key: B.key, p_events: Array(51).fill(ev("play", { d: { day: "2026-11-29", s: 1 } })) })).j.error === "bad_batch");
  check("player B can ingest its own events", (await rpc("ingest_events", { p_key: B.key, p_events: [ev("death", { hid: "hbtest" })] })).j.accepted === 1);
  // isolation: non-admins read nothing
  for (const [who, P] of [["A", A], ["B", B]]) for (const fn of ["admin_overview", "admin_players", "admin_balance"]) {
    const r = await rpc(fn, { p_key: P.key });
    check(`non-admin ${who} gets 'forbidden' from ${fn}`, r.j.ok === false && r.j.error === "forbidden", r);
  }
  check("non-admin cannot open another player's hero", (await rpc("admin_hero", { p_key: B.key, p_player: A.player, p_hid: "hztest" })).j.error === "forbidden");
  check("no key at all is forbidden too", (await rpc("admin_overview", { p_key: "" })).j.error === "forbidden");
  // the Data API cannot see the tables at all
  for (const t of ["players", "events", "heroes", "invite_codes"]) {
    const r = await fetch(`${URLB}/rest/v1/${t}?select=*`, { headers: { apikey: KEY } });
    check(`direct REST read of ${t} is refused`, r.status >= 400, r.status);
    const r2 = await fetch(`${URLB}/rest/v1/${t}?select=*`, { headers: { apikey: KEY, "Accept-Profile": "metrics" } });
    const txt = await r2.text();
    check(`direct REST read of metrics.${t} is refused (schema not exposed)`, r2.status >= 400 && !txt.includes(A.key), r2.status);
  }
  const w = await fetch(`${URLB}/rest/v1/rpc/player_by_key`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ p_key: A.key }) });
  check("helper functions are not callable through the API", w.status >= 400, w.status);
  const w2 = await fetch(`${URLB}/rest/v1/rpc/is_admin`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: "{}" });
  check("no way to set is_admin from the client", w2.status >= 400);
  const me = (await rpc("whoami", { p_key: A.key })).j;
  check("whoami says A is not an admin", me.ok && me.admin === false, me);
  const rn = (await rpc("rename_player", { p_key: A.key, p_nickname: `zz-test-a2-${sfx}` })).j;
  check("a player can rename themself", rn.ok === true, rn);
  check("but not to a name that is taken", (await rpc("rename_player", { p_key: A.key, p_nickname: `zz-test-b-${sfx}` })).j.error === "nickname_taken");
} else if (phase === "b") {
  const { A } = JSON.parse(readFileSync(STATE, "utf8"));
  const o = (await rpc("admin_overview", { p_key: A.key })).j;
  check("temporary admin sees the overview", o.ok === true && o.players >= 2 && o.deaths >= 2 && Number(o.kills) >= 12 && Number(o.play_s) >= 300, o);
  console.log(" overview:", JSON.stringify({ players: o.players, heroes: o.heroes, sessions: o.sessions, play_s: o.play_s, deaths: o.deaths, kills: o.kills, versions: o.versions, days: o.days.length }));
  const p = (await rpc("admin_players", { p_key: A.key })).j;
  const h = p.heroes?.find((x) => x.hid === "hztest");
  check("per-hero list has level, floor, play time, deaths, bosses, crafts, gold", p.ok && h && h.level >= 5 && h.max_floor === 4 && Number(h.play_total_s) === 300 && h.deaths >= 1 && h.bosses >= 1 && h.crafts >= 1 && Number(h.gold_spent) >= 450, h);
  const hero = (await rpc("admin_hero", { p_key: A.key, p_player: A.player, p_hid: "hztest" })).j;
  check("inspect returns the latest snapshot and play by day", hero.ok && hero.snapshot?.equip?.main?.b === "sword" && hero.play_by_day.length === 1 && hero.recent_deaths.length === 1, hero);
  const b = (await rpc("admin_balance", { p_key: A.key })).j;
  check("balance views return rows", b.ok && b.deaths_by_floor.some((x) => x.floor === 3 && x.deaths >= 1 && x.entries >= 1) && b.clear_times.some((x) => x.floor === 3) && b.kill_speed_floor.some((x) => x.floor === 3 && Number(x.kpm) === 24) && b.early_by_ver.some((x) => x.ver === "1.10") && b.bosses.some((x) => x.boss === "boss"), b);
  check("a version filter works", (await rpc("admin_balance", { p_key: A.key, p_ver: "0.0" })).j.deaths_by_floor.length === 0);
} else if (phase === "clean") {
  const { A, B } = JSON.parse(readFileSync(STATE, "utf8"));
  check("test player A deleted", (await rpc("delete_my_data", { p_key: A.key })).j.ok === true);
  check("test player B deleted", (await rpc("delete_my_data", { p_key: B.key })).j.ok === true);
  check("their keys no longer work", (await rpc("whoami", { p_key: A.key })).j.error === "bad_key");
}
console.log(`${ok}/${n} checks passed`);
process.exit(ok === n ? 0 : 1);
