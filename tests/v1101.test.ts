// v1.10.1: the dashboard asks the server for the admin flag instead of trusting what was stored.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { ACCOUNT_KEY, MetricsClient } from "../src/metrics";
import swSrc from "../public/sw.js?raw";
import mig from "../supabase/migrations/20261129110000_last_seen_checks.sql?raw";
import adminSrc from "../src/admin.ts?raw";

const CFG = { url: "https://abcdefgh.supabase.co", key: "sb_publishable_TESTKEY_0123456789abcdef" };
class Mem {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const server = (admin: () => boolean) =>
  (async (url: string, init: { body: string }) => {
    const fn = url.split("/rpc/")[1];
    const b = JSON.parse(init.body);
    const j = b.p_key !== "k1" ? { ok: false, error: "bad_key" } : fn === "whoami" ? { ok: true, nickname: "pangolin", admin: admin() } : { ok: false, error: "forbidden" };
    return { status: 200, json: async () => j } as Response;
  }) as unknown as typeof fetch;

describe("v1.10.1", () => {
  it("version, patch note, cache v48+", () => {
    expect(GAME_VERSION).toMatch(/^1\.10\.[1-9]|^1\.1[1-9]/);
    expect(PATCH_NOTES[0].notes.join(" ")).toMatch(/Try again/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(4[8-9]|[5-9][0-9])/);
  });
  it("an account stored with admin=false becomes admin after the server says so, and survives a reload", async () => {
    const store = new Mem();
    store.setItem(ACCOUNT_KEY, JSON.stringify({ player: "p", key: "k1", nickname: "pangolin", admin: false, joined: 1 }));
    let flag = false;
    const c = new MetricsClient(CFG, store, server(() => flag));
    const a = await c.refresh();
    expect(a.ok && a.account.admin).toBe(false);
    flag = true; // the developer ran the SQL
    const b = await c.refresh();
    expect(b.ok && b.account.admin).toBe(true);
    expect(new MetricsClient(CFG, store, server(() => flag)).account!.admin).toBe(true);
  });
  it("and loses it again when the server says no (the stored flag is only a hint)", async () => {
    const store = new Mem();
    store.setItem(ACCOUNT_KEY, JSON.stringify({ player: "p", key: "k1", nickname: "pangolin", admin: true, joined: 1 }));
    const c = new MetricsClient(CFG, store, server(() => false));
    const r = await c.refresh();
    expect(r.ok && r.account.admin).toBe(false);
  });
  it("a key the server doesn't know ends the local account (the Locked page then says: not joined)", async () => {
    const store = new Mem();
    store.setItem(ACCOUNT_KEY, JSON.stringify({ player: "p", key: "other", nickname: "x", admin: true, joined: 1 }));
    const c = new MetricsClient(CFG, store, server(() => true));
    expect(await c.refresh()).toEqual({ ok: false, error: "bad_key" });
    expect(c.joined).toBe(false);
  });
  it("the dashboard always re-asks on open and always offers Try again", () => {
    expect(adminSrc).toMatch(/void load\(true\)/);
    expect(adminSrc).toMatch(/id="ad-retry"/);
  });
  it("the migration bumps last_seen in whoami and the four admin reads, and changes no admin flag or grant", () => {
    for (const f of ["whoami", "admin_overview", "admin_players", "admin_hero", "admin_balance"]) expect(mig).toMatch(new RegExp(`create or replace function metrics\\.${f}\\(`));
    expect(mig.match(/set last_seen = now\(\)/g)).toHaveLength(5);
    expect(mig.match(/security definer set search_path = ''/g)).toHaveLength(5);
    expect(mig).not.toMatch(/is_admin\s*=\s*(true|false)/);
    expect(mig).not.toMatch(/\bgrant\b|\brevoke\b|create function public/i);
  });
});
