// v1.11: stats are part of playing (no opt-in, no invite code): a nickname is the only step; the dashboard is open to every player.
import { beforeEach, describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { BATCH_SIZE, CONSENT_VERSION, TELE_KEY, TELE_QUEUE_KEY, Telemetry, isUuid, uuid, type Store } from "../src/telemetry";
import { ACCOUNT_KEY, MetricsClient, joinError, metricsConfig } from "../src/metrics";
import swSrc from "../public/sw.js?raw";
import migration1 from "../supabase/migrations/20261129100000_metrics.sql?raw";
import migration3 from "../supabase/migrations/20261129120000_nickname_only.sql?raw";
import adminSrc from "../src/admin.ts?raw";
import mainSrc from "../src/main.ts?raw";

class Mem implements Store {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
const CFG = { url: "https://abcdefgh.supabase.co", key: "sb_publishable_TESTKEY_0123456789abcdef" };
interface Call { url: string; headers: Record<string, string>; body: Record<string, any> }
const fake = (answers: Record<string, (b: Record<string, any>) => { status?: number; j: unknown } | "net">) => {
  const calls: Call[] = [];
  const f = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    const fn = url.split("/rpc/")[1];
    const body = JSON.parse(init.body);
    calls.push({ url, headers: init.headers, body });
    const a = answers[fn]?.(body) ?? { status: 404, j: {} };
    if (a === "net") throw new TypeError("network");
    return { status: a.status ?? 200, json: async () => a.j } as Response;
  }) as unknown as typeof fetch;
  return { f, calls };
};

let store: Mem;
let t = 1_800_000_000_000;
const make = () => new Telemetry({ store, ver: "1.11", now: () => t });
beforeEach(() => {
  store = new Mem();
  t = 1_800_000_000_000;
});

describe("v1.11 release", () => {
  it("version, patch note, cache v49+, data notice v3", () => {
    expect(GAME_VERSION).toMatch(/^1\.(1[1-9]|[2-9]\d)/);
    const n = PATCH_NOTES.find((x) => x.version === "1.11")!;
    expect(n.notes.join(" ")).toMatch(/nickname/i);
    expect(n.notes.join(" ")).toMatch(/no invite code/i);
    expect(n.notes.join(" ")).toMatch(/iPhone/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(49|[5-9][0-9])))/);
    expect(CONSENT_VERSION).toBe(3);
  });
});

describe("stats are part of playing", () => {
  it("event ids are uuids", () => {
    const tele = make();
    tele.track("kills", { hid: "hx" }, { n: 1 });
    expect(tele.peek().every((e) => isUuid(e.id))).toBe(true);
    expect(isUuid(uuid())).toBe(true);
    expect(isUuid("run-1")).toBe(false);
  });
  it("a fresh install records from the first launch, with no yes needed; events wait until there is a nickname", async () => {
    const tele = make();
    expect(tele.enabled).toBe(true);
    expect(tele.acct).toMatch(/^[a-z0-9]{8}$/);
    tele.track("kills", {}, { n: 1 });
    expect(tele.queued).toBe(2);
    expect(await tele.flush(true)).toBe(0); // no sender yet: nothing leaves the device
    expect(tele.queued).toBe(2);
  });
  it("with a sender (a nickname) the queue goes out in batches of 25; stopping holds it, nothing is lost", async () => {
    const tele = make();
    const got: number[] = [];
    tele.setSender({ schema: 1, name: "t", send: async (b) => (got.push(b.events.length), { ok: true }) });
    for (let i = 0; i < 30; i++) tele.track("kills", {}, { n: i });
    expect(await tele.flush(true)).toBe(31);
    expect(got).toEqual([BATCH_SIZE, 6]);
    tele.setConsent(false); // Settings → stop: wipes the queue and records nothing more
    tele.track("kills", {}, { n: 99 });
    expect(tele.queued).toBe(0);
    expect(await tele.flush(true)).toBe(0);
  });
  it("someone who turned stats off under an earlier version stays off (and their old queue is dropped)", () => {
    store.setItem(TELE_KEY, JSON.stringify({ v: 1, consent: "off", noticed: true, play: {}, dropped: 0 }));
    store.setItem(TELE_QUEUE_KEY, JSON.stringify([{ id: uuid(), ts: 5, type: "play", ver: "1.9.2", acct: "a", sess: "s", d: { s: 5 } }]));
    const tele = make();
    expect(tele.enabled).toBe(false);
    expect(tele.queued).toBe(0);
    tele.track("kills", {}, { n: 1 });
    expect(tele.queued).toBe(0);
    expect(tele.needsNotice).toBe(false);
  });
  it("players who opted in under 1.9.2 / 1.10 keep recording, are told once, and their short event ids become uuids", () => {
    store.setItem(TELE_KEY, JSON.stringify({ v: 1, consent: "on", cv: 1, acct: "olddev01", noticed: true, play: {}, dropped: 0 }));
    store.setItem(TELE_QUEUE_KEY, JSON.stringify([{ id: "abc-1", ts: 5, type: "play", ver: "1.9.2", acct: "olddev01", sess: "s", d: { s: 5, day: "2026-11-29" } }]));
    const tele = make();
    expect(tele.enabled).toBe(true);
    expect(tele.needsNotice).toBe(true);
    tele.markTold();
    expect(make().needsNotice).toBe(false);
    expect(make().peek().filter((e) => e.type === "play").every((e) => isUuid(e.id))).toBe(true);
  });
  it("turning it off then on again records again", () => {
    const tele = make();
    tele.setConsent(false);
    expect(tele.enabled).toBe(false);
    tele.setConsent(true);
    expect(tele.enabled).toBe(true);
    expect(tele.peek().some((e) => e.type === "session_start")).toBe(true);
  });
});

describe("metrics client: nickname-only", () => {
  it("only a real supabase url and a key make a config", () => {
    expect(metricsConfig({ VITE_METRICS_URL: CFG.url + "/", VITE_METRICS_KEY: CFG.key })).toEqual(CFG);
    expect(metricsConfig({})).toBeNull();
    expect(metricsConfig({ VITE_METRICS_URL: "http://evil.example.com", VITE_METRICS_KEY: CFG.key })).toBeNull();
    expect(metricsConfig({ VITE_METRICS_URL: CFG.url, VITE_METRICS_KEY: "" })).toBeNull();
  });
  it("joining sends only the nickname and the device id (no code), with only the apikey header, and keeps the account on the device", async () => {
    const s = fake({ join_player: () => ({ j: { ok: true, player: "p1", key: "k".repeat(48), nickname: "Tess" } }) });
    store.setItem("ember-crypt-device", "dev12345");
    const c = new MetricsClient(CFG, store, s.f);
    const r = await c.join(" Tess ");
    expect(r.ok).toBe(true);
    expect(s.calls[0].url).toBe(`${CFG.url}/rest/v1/rpc/join_player`);
    expect(s.calls[0].body).toEqual({ p_nickname: "Tess", p_device: "dev12345" });
    expect(Object.keys(s.calls[0].headers).map((h) => h.toLowerCase()).sort()).toEqual(["apikey", "content-type"]);
    expect(c.joined).toBe(true);
    expect(c.account!.nickname).toBe("Tess");
    expect(new MetricsClient(CFG, store, s.f).account!.player).toBe("p1");
    expect(Object.keys(c.account!).sort()).toEqual(["joined", "key", "nickname", "player"]); // no admin flag is kept or trusted
  });
  it("a refused join keeps nothing and gives a plain message", async () => {
    for (const e of ["nickname_taken", "bad_nickname", "too_many_attempts"]) {
      const c = new MetricsClient(CFG, store, fake({ join_player: () => ({ j: { ok: false, error: e } }) }).f);
      expect(await c.join("Tess")).toEqual({ ok: false, error: e });
      expect(c.joined).toBe(false);
      expect(joinError(e).length).toBeGreaterThan(10);
    }
    expect(await new MetricsClient(CFG, store, fake({ join_player: () => "net" }).f).join("Tess")).toEqual({ ok: false, error: "offline" });
  });
  const joined = (answers: Parameters<typeof fake>[0]) => {
    store.setItem(ACCOUNT_KEY, JSON.stringify({ player: "p1", key: "secretkey", nickname: "Tess", joined: 1 }));
    const s = fake(answers);
    return { c: new MetricsClient(CFG, store, s.f), ...s };
  };
  it("the sender posts batches of at most 25 with only the schema's fields, keyed by the write key; a retry repeats the same ids", async () => {
    let n = 0;
    const { c, calls } = joined({ ingest_events: () => (n++ === 0 ? { status: 503, j: {} } : { j: { ok: true } }) });
    const tele = make();
    tele.setSender(c.sender());
    for (let i = 0; i < 30; i++) tele.track("kills", { hid: "hx", cls: "amazon", lvl: 3, floor: 2 }, { n: i });
    expect(await tele.flush(true)).toBe(0);
    t += 60_000;
    expect(await tele.flush(true)).toBe(31);
    expect(calls.map((x) => x.body.p_events.length)).toEqual([25, 25, 6]);
    expect(calls[1].body.p_events.map((e: { id: string }) => e.id)).toEqual(calls[0].body.p_events.map((e: { id: string }) => e.id));
    expect(calls[0].body.p_key).toBe("secretkey");
    expect(Object.keys(calls[0].body.p_events[1]).sort()).toEqual(["cls", "d", "floor", "hid", "id", "lvl", "sess", "ts", "type", "ver"]);
    expect(calls[0].body.p_events[1].acct).toBeUndefined();
  });
  it("a key the server no longer knows ends the account here and keeps the events", async () => {
    const { c } = joined({ ingest_events: () => ({ j: { ok: false, error: "bad_key" } }) });
    const tele = make();
    tele.setSender(c.sender());
    expect(await tele.flush(true)).toBe(0);
    expect(c.joined).toBe(false);
    expect(store.getItem(ACCOUNT_KEY)).toBeNull();
    expect(tele.queued).toBeGreaterThan(0);
  });
  it("rename and delete use the write key; delete forgets the account; a dashboard read passes key + filter", async () => {
    const { c, calls } = joined({
      rename_player: (b) => ({ j: { ok: true, nickname: b.p_nickname } }),
      delete_my_data: () => ({ j: { ok: true } }),
      admin_balance: () => ({ j: { ok: true, deaths_by_floor: [] } }),
    });
    expect(await c.rename(" Tess2 ")).toEqual({ ok: true, nickname: "Tess2" });
    const r = await c.read("admin_balance", { p_ver: "1.11" });
    expect(r.ok).toBe(true);
    expect(calls[1].body).toEqual({ p_key: "secretkey", p_ver: "1.11" });
    expect(await c.deleteMine()).toEqual({ ok: true });
    expect(c.joined).toBe(false);
    expect(calls.every((x) => x.body.p_key === "secretkey")).toBe(true);
  });
  it("a read the server refuses for an unknown key drops the local account", async () => {
    const { c } = joined({ admin_overview: () => ({ j: { ok: false, error: "bad_key" } }) });
    expect(await c.read("admin_overview")).toEqual({ ok: false, error: "bad_key" });
    expect(c.joined).toBe(false);
  });
});

describe("the app wiring", () => {
  it("the dashboard no longer has an admin gate or an invite step on the client", () => {
    expect(adminSrc).not.toMatch(/notadmin|is_admin|isAdmin/);
    expect(mainSrc).not.toMatch(/p_code|redeem_invite|mx-rename|isAdmin/);
  });
  it("the game-wide touchmove rule lets the dashboard and the nickname prompt scroll (this was the 'can't scroll' bug)", () => {
    expect(mainSrc).toMatch(/closest\?\.\("\.pbody, \.ccard, \.hbox, #admin, \.nickprompt(, \.fbform)?(, \.annscroll)?"\)/);
  });
  it("the dashboard keeps its nav out of the redraw path and uses dvh + safe areas", () => {
    expect(adminSrc).toMatch(/100dvh/);
    expect(adminSrc).toMatch(/var\(--sab\)/);
    expect(adminSrc).toMatch(/min-height:56px/);
    expect(adminSrc).toMatch(/min-height:0/);
    expect(adminSrc).toMatch(/touch-action:pan-x pan-y/);
  });
});

describe("secrets and the server schema", () => {
  const files = {
    ...import.meta.glob("../{src,tests,scripts,supabase,public}/**/*.{ts,js,mjs,sql,json,css,html}", { query: "?raw", import: "default", eager: true }),
    ...import.meta.glob("../README.md", { query: "?raw", import: "default", eager: true }),
    ...import.meta.glob("../index.html", { query: "?raw", import: "default", eager: true }),
  } as Record<string, string>;
  it("no key, JWT or invite code is committed anywhere in the repo", () => {
    const bad = [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, /sb_secret_[A-Za-z0-9]/, /sb_publishable_[A-Za-z0-9]{12,}/, /service_role['"]?\s*[:=]\s*['"][A-Za-z0-9._-]{20,}/, /\bEMBER-[0-9A-Z]{4,}/];
    expect(Object.keys(files).length).toBeGreaterThan(80);
    for (const [p, txt] of Object.entries(files)) {
      if (p.endsWith("v111.test.ts")) continue;
      for (const re of bad) expect(re.test(txt), `${p} matches ${re}`).toBe(false);
    }
  });
  it("the schema keeps the model: RLS on every table, no definer in public, invoker wrappers, hashed invites, is_admin never assigned", () => {
    const sql = migration1 + migration3;
    const tables = [...migration1.matchAll(/create table metrics\.(\w+)/g)].map((m) => m[1]);
    expect(tables.sort()).toEqual(["events", "heroes", "invite_codes", "players", "redeem_attempts"]);
    for (const tb of tables) expect(sql).toMatch(new RegExp(`alter table metrics\\.${tb} enable row level security`));
    expect(sql).not.toMatch(/create (or replace )?function public\.\w+[^;]*security definer/i);
    for (const m of sql.matchAll(/create function public\.(\w+)[\s\S]*?\$\$;/g)) expect(m[0]).toMatch(/security invoker/);
    expect(sql).not.toMatch(/user_metadata/);
    expect(migration1).toMatch(/code_hash/);
    expect(sql).not.toMatch(/is_admin\s*=\s*(true|p_)/);
    expect(migration1).toMatch(/is_admin\s+boolean not null default false/);
  });
  it("nickname-only join: no invite lookup, throttled, same-device re-join; reads only need a valid key; writes stay on the caller's rows", () => {
    const join = migration3.slice(migration3.indexOf("create function metrics.join_player"), migration3.indexOf("create function public.join_player"));
    expect(join).not.toMatch(/invite/i);
    expect(join).toMatch(/>= 30/);
    expect(join).toMatch(/where device = p_device/);
    expect(migration3.match(/not metrics\.can_view\(v_pl\)/g)).toHaveLength(4);
    expect(migration3).not.toMatch(/not v_pl\.is_admin/);
    expect(migration3.replace(/--.*$/gm, "")).not.toMatch(/ingest_events|rename_player|delete_my_data/); // the write paths are untouched
  });
});
