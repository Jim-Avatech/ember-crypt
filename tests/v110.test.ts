// v1.10: optional sharing of play stats with the developer (invite code + nickname), the sender, and consent v2.
import { beforeEach, describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { BATCH_SIZE, CONSENT_VERSION, TELE_KEY, TELE_QUEUE_KEY, Telemetry, isUuid, uuid, type Store } from "../src/telemetry";
import { ACCOUNT_KEY, MetricsClient, joinError, metricsConfig } from "../src/metrics";
import swSrc from "../public/sw.js?raw";
import migration from "../supabase/migrations/20261129100000_metrics.sql?raw";

class Mem implements Store {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
const CFG = { url: "https://abcdefgh.supabase.co", key: "sb_publishable_TESTKEY_0123456789abcdef" };
interface Call { url: string; headers: Record<string, string>; body: Record<string, any> }
/** a fake server: answers by function name */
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
const make = () => new Telemetry({ store, ver: "1.10", now: () => t });
beforeEach(() => {
  store = new Mem();
  t = 1_800_000_000_000;
});

describe("v1.10 release", () => {
  it("version, patch note, cache v47+, consent version 2", () => {
    expect(GAME_VERSION).toMatch(/^1\.1[0-9]/);
    const n = PATCH_NOTES.find((x) => x.version === "1.10")!;
    expect(n.notes.join(" ")).toMatch(/invite code/i);
    expect(n.notes.join(" ")).toMatch(/nickname/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(4[7-9]|[5-9][0-9])/);
    expect(CONSENT_VERSION).toBe(2);
  });
});

describe("consent v2: nothing is sent unless on + agreed to share + joined", () => {
  it("event ids are uuids", () => {
    const tele = make();
    tele.setConsent(true);
    tele.track("kills", { hid: "hx" }, { n: 1 });
    expect(tele.peek().every((e) => isUuid(e.id))).toBe(true);
    expect(isUuid(uuid())).toBe(true);
    expect(isUuid("run-1")).toBe(false);
  });
  it("turning stats on records locally but does not share", async () => {
    const tele = make();
    tele.setConsent(true);
    expect(tele.enabled).toBe(true);
    expect(tele.sharing).toBe(false);
    let sent = 0;
    tele.setSender({ schema: 1, name: "t", send: async () => ((sent++), { ok: true }) });
    tele.track("kills", {}, { n: 1 });
    expect(await tele.flush(true)).toBe(0);
    expect(sent).toBe(0);
    expect(tele.queued).toBeGreaterThan(0); // still waiting on the device
  });
  it("agreeing to share (and only then) lets the queue go; stopping holds it again, nothing is lost", async () => {
    const tele = make();
    tele.setConsent(true);
    tele.setShare(true);
    expect(tele.sharing).toBe(true);
    const got: number[] = [];
    tele.setSender({ schema: 1, name: "t", send: async (b) => (got.push(b.events.length), { ok: true }) });
    for (let i = 0; i < 30; i++) tele.track("kills", {}, { n: i });
    expect(await tele.flush(true)).toBe(31);
    expect(got).toEqual([BATCH_SIZE, 6]);
    tele.setShare(false);
    tele.track("kills", {}, { n: 99 });
    expect(await tele.flush(true)).toBe(0);
    expect(tele.queued).toBe(1);
    tele.setShare(true);
    expect(await tele.flush(true)).toBe(1);
  });
  it("sharing cannot be agreed to while stats are off", () => {
    const tele = make();
    tele.setShare(true);
    expect(tele.sharing).toBe(false);
    expect(tele.enabled).toBe(false);
  });
  it("turning stats off wipes the agreement; turning them on again asks again", () => {
    const tele = make();
    tele.setConsent(true);
    tele.setShare(true);
    tele.setConsent(false);
    expect(tele.sharing).toBe(false);
    tele.setConsent(true);
    expect(tele.sharing).toBe(false);
    expect(tele.needsReconsent).toBe(true);
  });
  it("someone who agreed to the old device-only wording (v1) is asked again and shares nothing until they say yes", async () => {
    store.setItem(TELE_KEY, JSON.stringify({ v: 1, consent: "on", cv: 1, acct: "olddev01", noticed: true, play: {}, dropped: 0 }));
    store.setItem(TELE_QUEUE_KEY, JSON.stringify([{ id: "abc-1", ts: 5, type: "play", ver: "1.9.2", acct: "olddev01", sess: "s", d: { s: 5, day: "2026-11-29" } }]));
    const tele = make();
    expect(tele.enabled).toBe(true);
    expect(tele.needsReconsent).toBe(true);
    expect(tele.reprompted).toBe(false);
    expect(tele.sharing).toBe(false);
    let sent = 0;
    tele.setSender({ schema: 1, name: "t", send: async () => ((sent++), { ok: true }) });
    await tele.flush(true);
    expect(sent).toBe(0);
    tele.markReprompted();
    expect(make().reprompted).toBe(true);
    tele.setShare(true);
    expect(make().sharing).toBe(true);
    expect(make().needsReconsent).toBe(false);
    // the old short id became a uuid so the server accepts it
    expect(make().peek().filter((e) => e.type === "play").every((e) => isUuid(e.id))).toBe(true);
  });
  it("a fresh install is not asked anything and nothing is on", () => {
    const tele = make();
    expect(tele.enabled).toBe(false);
    expect(tele.needsReconsent).toBe(false);
    expect(tele.reprompted).toBe(true);
  });
});

describe("metrics client", () => {
  it("only a real supabase url and a key make a config", () => {
    expect(metricsConfig({ VITE_METRICS_URL: CFG.url + "/", VITE_METRICS_KEY: CFG.key })).toEqual(CFG);
    expect(metricsConfig({})).toBeNull();
    expect(metricsConfig({ VITE_METRICS_URL: "http://evil.example.com", VITE_METRICS_KEY: CFG.key })).toBeNull();
    expect(metricsConfig({ VITE_METRICS_URL: CFG.url, VITE_METRICS_KEY: "" })).toBeNull();
  });

  it("joining sends the code, nickname and device id with only the apikey header, and keeps the account on the device", async () => {
    const s = fake({ redeem_invite: () => ({ j: { ok: true, player: "p1", key: "k".repeat(48), nickname: "Tess", admin: false } }) });
    store.setItem("ember-crypt-device", "dev12345");
    const c = new MetricsClient(CFG, store, s.f);
    const r = await c.join("  CODE-123 ", " Tess ");
    expect(r.ok).toBe(true);
    expect(s.calls[0].url).toBe(`${CFG.url}/rest/v1/rpc/redeem_invite`);
    expect(s.calls[0].body).toEqual({ p_code: "CODE-123", p_nickname: "Tess", p_device: "dev12345" });
    expect(Object.keys(s.calls[0].headers).map((h) => h.toLowerCase()).sort()).toEqual(["apikey", "content-type"]);
    expect(c.joined).toBe(true);
    expect(c.account!.nickname).toBe("Tess");
    expect(c.account!.admin).toBe(false);
    // a reload still knows the account
    expect(new MetricsClient(CFG, store, s.f).account!.player).toBe("p1");
  });
  it("a refused join keeps nothing and gives a plain message", async () => {
    for (const e of ["bad_code", "nickname_taken", "bad_nickname", "too_many_attempts"]) {
      const c = new MetricsClient(CFG, store, fake({ redeem_invite: () => ({ j: { ok: false, error: e } }) }).f);
      const r = await c.join("x", "Tess");
      expect(r).toEqual({ ok: false, error: e });
      expect(c.joined).toBe(false);
      expect(joinError(e).length).toBeGreaterThan(10);
    }
    const off = new MetricsClient(CFG, store, fake({ redeem_invite: () => "net" }).f);
    expect(await off.join("x", "Tess")).toEqual({ ok: false, error: "offline" });
  });

  const joined = (answers: Parameters<typeof fake>[0]) => {
    store.setItem(ACCOUNT_KEY, JSON.stringify({ player: "p1", key: "secretkey", nickname: "Tess", admin: false, joined: 1 }));
    const s = fake(answers);
    return { c: new MetricsClient(CFG, store, s.f), ...s };
  };
  it("the sender posts at most one batch at a time with only the schema's fields, keyed by the write key", async () => {
    const { c, calls } = joined({ ingest_events: (b) => ({ j: { ok: true, accepted: b.p_events.length, skipped: 0, admin: false } }) });
    const tele = make();
    tele.setConsent(true);
    tele.setShare(true);
    tele.setSender(c.sender());
    for (let i = 0; i < 30; i++) tele.track("kills", { hid: "hx", cls: "amazon", lvl: 3, floor: 2 }, { n: i });
    expect(await tele.flush(true)).toBe(31);
    expect(calls.map((x) => x.body.p_events.length)).toEqual([25, 6]);
    expect(calls[0].body.p_key).toBe("secretkey");
    const e = calls[0].body.p_events[1];
    expect(Object.keys(e).sort()).toEqual(["cls", "d", "floor", "hid", "id", "lvl", "sess", "ts", "type", "ver"]);
    expect(isUuid(e.id)).toBe(true);
    expect(e.acct).toBeUndefined(); // the device id is not sent with events
  });
  it("a retry sends the same event ids (idempotent on the server)", async () => {
    let n = 0;
    const { c, calls } = joined({ ingest_events: () => (n++ === 0 ? { status: 503, j: {} } : { j: { ok: true } }) });
    const tele = make();
    tele.setConsent(true);
    tele.setShare(true);
    tele.setSender(c.sender());
    expect(await tele.flush(true)).toBe(0);
    t += 60_000;
    expect(await tele.flush(true)).toBeGreaterThan(0);
    expect(calls[1].body.p_events.map((e: { id: string }) => e.id)).toEqual(calls[0].body.p_events.map((e: { id: string }) => e.id));
  });
  it("a key the server no longer knows ends the account here and keeps the events", async () => {
    const { c } = joined({ ingest_events: () => ({ j: { ok: false, error: "bad_key" } }) });
    const tele = make();
    tele.setConsent(true);
    tele.setShare(true);
    tele.setSender(c.sender());
    expect(await tele.flush(true)).toBe(0);
    expect(c.joined).toBe(false);
    expect(store.getItem(ACCOUNT_KEY)).toBeNull();
    expect(tele.queued).toBeGreaterThan(0);
  });
  it("rename, delete and whoami use the write key; delete forgets the account", async () => {
    const { c, calls } = joined({
      rename_player: (b) => ({ j: { ok: true, nickname: b.p_nickname } }),
      whoami: () => ({ j: { ok: true, nickname: "Tess2", admin: true } }),
      delete_my_data: () => ({ j: { ok: true } }),
    });
    expect(await c.rename(" Tess2 ")).toEqual({ ok: true, nickname: "Tess2" });
    expect(c.account!.nickname).toBe("Tess2");
    const w = await c.refresh();
    expect(w.ok && w.account.admin).toBe(true); // the admin flag only ever comes from the server
    expect(await c.deleteMine()).toEqual({ ok: true });
    expect(c.joined).toBe(false);
    expect(calls.every((x) => x.body.p_key === "secretkey")).toBe(true);
  });
  it("the client has no way to make itself an admin: a stored admin flag is only a display hint", async () => {
    store.setItem(ACCOUNT_KEY, JSON.stringify({ player: "p1", key: "k", nickname: "Tess", admin: true, joined: 1 }));
    const c = new MetricsClient(CFG, store, fake({ admin_overview: () => ({ j: { ok: false, error: "forbidden" } }) }).f);
    expect(await c.admin("admin_overview")).toEqual({ ok: false, error: "forbidden" });
  });
  it("admin reads pass the key and arguments", async () => {
    const { c, calls } = joined({ admin_balance: () => ({ j: { ok: true, deaths_by_floor: [] } }) });
    const r = await c.admin("admin_balance", { p_ver: "1.10" });
    expect(r.ok).toBe(true);
    expect(calls[0].body).toEqual({ p_key: "secretkey", p_ver: "1.10" });
  });
});

describe("secrets and the server schema", () => {
  // every source, script, test, SQL file and the README, read as text by the bundler
  const files = {
    ...import.meta.glob("../{src,tests,scripts,supabase,public}/**/*.{ts,js,mjs,sql,json,css,html}", { query: "?raw", import: "default", eager: true }),
    ...import.meta.glob("../README.md", { query: "?raw", import: "default", eager: true }),
    ...import.meta.glob("../index.html", { query: "?raw", import: "default", eager: true }),
  } as Record<string, string>;
  it("no key, JWT or invite code is committed anywhere in the repo", () => {
    const bad = [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, /sb_secret_[A-Za-z0-9]/, /sb_publishable_[A-Za-z0-9]{12,}/, /service_role['"]?\s*[:=]\s*['"][A-Za-z0-9._-]{20,}/];
    expect(Object.keys(files).length).toBeGreaterThan(80);
    for (const [p, txt] of Object.entries(files)) {
      if (p.endsWith("v110.test.ts")) continue;
      for (const re of bad) expect(re.test(txt), `${p} matches ${re}`).toBe(false);
    }
  });
  it("the migration keeps the model: RLS on every table, no definer in public, invoker views, hashed invite, admin never set by a client", () => {
    const sql = migration;
    const tables = [...sql.matchAll(/create table metrics\.(\w+)/g)].map((m) => m[1]);
    expect(tables.sort()).toEqual(["events", "heroes", "invite_codes", "players", "redeem_attempts"]);
    for (const tb of tables) expect(sql).toMatch(new RegExp(`alter table metrics\\.${tb} enable row level security`));
    expect(sql).not.toMatch(/create (or replace )?function public\.\w+[^;]*security definer/i);
    for (const m of sql.matchAll(/create function public\.(\w+)[\s\S]*?\$\$;/g)) expect(m[0]).toMatch(/security invoker/);
    expect(sql).not.toMatch(/user_metadata/);
    expect(sql).toMatch(/code_hash/);
    expect(sql).not.toMatch(/is_admin\s*=\s*(true|p_)/); // nothing in the API functions assigns admin
    expect(sql).toMatch(/is_admin\s+boolean not null default false/);
  });
});
