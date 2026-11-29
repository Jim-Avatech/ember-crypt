/**
 * v1.10: the optional link to the developer's private stats server (a free Supabase project).
 *
 * Friends join with an invite code + a nickname (no email). The server answers with a random write key that lives only
 * on this device; every upload and every admin read carries it. Nothing here runs unless the player turned stats on,
 * agreed to share AND joined: see Telemetry.sharing and the Settings "Share" box. The key in the build is the project's
 * public publishable key: it can only call the handful of functions the server exposes (RLS blocks everything else).
 *
 * Cloud saves are a separate, still-disabled feature (src/cloud.ts); this file uses its own env vars on purpose.
 */
import { TELE_SCHEMA, type Batch, type SendResult, type Sender } from "./telemetry";

export interface MetricsConfig {
  url: string;
  key: string;
}
/** the build's server settings, or null (no keys in this build: nothing can be shared) */
export function metricsConfig(env: Record<string, unknown>): MetricsConfig | null {
  const url = typeof env.VITE_METRICS_URL === "string" ? env.VITE_METRICS_URL.trim().replace(/\/+$/, "") : "";
  const key = typeof env.VITE_METRICS_KEY === "string" ? env.VITE_METRICS_KEY.trim() : "";
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key.length > 20 ? { url, key } : null;
}

export interface Account {
  player: string;
  key: string;
  nickname: string;
  admin: boolean;
  joined: number;
}
export const ACCOUNT_KEY = "ember-crypt-metrics-acct";
const DEVICE_KEY = "ember-crypt-device";

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
type Fetch = typeof fetch;

/** plain-language text for the server's error codes */
export const JOIN_ERRORS: Record<string, string> = {
  bad_code: "That invite code isn't right.",
  too_many_attempts: "Too many tries. Wait a few minutes and try again.",
  bad_nickname: "Nicknames are 2 to 20 letters, numbers, spaces or . _ - (start and end with a letter or number).",
  nickname_taken: "That nickname is taken. Try another.",
  bad_device: "This device can't join right now.",
  bad_key: "This device's link to the stats server is no longer valid. Join again.",
  offline: "Couldn't reach the stats server. Check your connection.",
  unavailable: "The stats server isn't available in this build.",
};
export const joinError = (code: string) => JOIN_ERRORS[code] ?? "Something went wrong. Try again in a bit.";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export class MetricsClient {
  private acct: Account | null = null;
  constructor(readonly cfg: MetricsConfig, private store: KV | null, private fetchFn: Fetch = (...a) => fetch(...a)) {
    this.acct = this.read();
  }

  // ------------------------------------------------------------------ account (on this device only)
  get account(): Account | null {
    return this.acct;
  }
  get joined(): boolean {
    return !!this.acct;
  }
  private read(): Account | null {
    try {
      const j = JSON.parse(this.store?.getItem(ACCOUNT_KEY) ?? "null");
      if (j && typeof j.player === "string" && typeof j.key === "string" && typeof j.nickname === "string")
        return { player: j.player, key: j.key, nickname: j.nickname, admin: j.admin === true, joined: Number(j.joined) || 0 };
    } catch {
      /* unreadable: treat as not joined */
    }
    return null;
  }
  private write(a: Account | null) {
    this.acct = a;
    try {
      if (a) this.store?.setItem(ACCOUNT_KEY, JSON.stringify(a));
      else this.store?.removeItem(ACCOUNT_KEY);
    } catch {
      /* storage full: the account lives for this visit only */
    }
  }
  /** forget the account on this device (the server copy stays unless deleteMine ran) */
  forget() {
    this.write(null);
  }
  private device(): string {
    try {
      const d = this.store?.getItem(DEVICE_KEY);
      if (d && d.length >= 6) return d;
    } catch {
      /* fall through */
    }
    return Math.random().toString(36).slice(2, 10).padEnd(8, "x");
  }

  // ------------------------------------------------------------------ calls
  private async call<T = Record<string, unknown>>(fn: string, body: Record<string, unknown>, ms = 15000): Promise<{ status: number; j: T & { ok?: boolean; error?: string } } | null> {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
    try {
      const r = await this.fetchFn(`${this.cfg.url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { apikey: this.cfg.key, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: ctl?.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      let j: unknown = null;
      try {
        j = await r.json();
      } catch {
        /* not json */
      }
      return { status: r.status, j: (j && typeof j === "object" ? j : {}) as T & { ok?: boolean; error?: string } };
    } catch {
      return null;
    } finally {
      if (t) clearTimeout(t);
    }
  }

  /** Join (or re-join from this device) with the invite code and a nickname. */
  async join(code: string, nickname: string): Promise<Result<{ account: Account }>> {
    const r = await this.call<{ player?: string; key?: string; nickname?: string; admin?: boolean }>("redeem_invite", { p_code: code.trim(), p_nickname: nickname.trim(), p_device: this.device() });
    if (!r) return { ok: false, error: "offline" };
    const j = r.j;
    if (j.ok !== true || !j.player || !j.key) return { ok: false, error: j.error ?? "unavailable" };
    const a: Account = { player: j.player, key: j.key, nickname: j.nickname ?? nickname.trim(), admin: j.admin === true, joined: Date.now() };
    this.write(a);
    return { ok: true, account: a };
  }

  async rename(nickname: string): Promise<Result<{ nickname: string }>> {
    const a = this.acct;
    if (!a) return { ok: false, error: "bad_key" };
    const r = await this.call<{ nickname?: string }>("rename_player", { p_key: a.key, p_nickname: nickname.trim() });
    if (!r) return { ok: false, error: "offline" };
    if (r.j.ok !== true) {
      if (r.j.error === "bad_key") this.write(null);
      return { ok: false, error: r.j.error ?? "unavailable" };
    }
    this.write({ ...a, nickname: r.j.nickname ?? nickname.trim() });
    return { ok: true, nickname: this.acct!.nickname };
  }

  /** Delete everything the server holds for this player, then forget the account here. */
  async deleteMine(): Promise<Result> {
    const a = this.acct;
    if (!a) return { ok: true };
    const r = await this.call("delete_my_data", { p_key: a.key });
    if (!r) return { ok: false, error: "offline" };
    if (r.j.ok !== true && r.j.error !== "bad_key") return { ok: false, error: r.j.error ?? "unavailable" };
    this.write(null);
    return { ok: true };
  }

  /** Ask the server who we are (refreshes the nickname and the admin flag; the flag is only ever set on the server). */
  async refresh(): Promise<Result<{ account: Account }>> {
    const a = this.acct;
    if (!a) return { ok: false, error: "bad_key" };
    const r = await this.call<{ nickname?: string; admin?: boolean }>("whoami", { p_key: a.key });
    if (!r) return { ok: false, error: "offline" };
    if (r.j.ok !== true) {
      if (r.j.error === "bad_key") this.write(null);
      return { ok: false, error: r.j.error ?? "unavailable" };
    }
    this.write({ ...a, nickname: r.j.nickname ?? a.nickname, admin: r.j.admin === true });
    return { ok: true, account: this.acct! };
  }

  /** An admin read (admin_overview / admin_players / admin_hero / admin_balance). The server decides who is allowed. */
  async admin<T = unknown>(fn: "admin_overview" | "admin_players" | "admin_hero" | "admin_balance", args: Record<string, unknown> = {}): Promise<Result<{ data: T }>> {
    const a = this.acct;
    if (!a) return { ok: false, error: "bad_key" };
    const r = await this.call<Record<string, unknown>>(fn, { p_key: a.key, ...args }, 30000);
    if (!r) return { ok: false, error: "offline" };
    if (r.j.ok !== true) return { ok: false, error: r.j.error ?? "unavailable" };
    return { ok: true, data: r.j as T };
  }

  // ------------------------------------------------------------------ the Telemetry sender
  sender(): Sender {
    return new SupabaseSender(this);
  }
  /** @internal used by the sender */
  async ingest(events: Batch["events"]): Promise<SendResult> {
    const a = this.acct;
    if (!a) return { ok: false, retryMs: 10 * 60_000 };
    const r = await this.call<{ admin?: boolean }>("ingest_events", { p_key: a.key, p_events: events });
    if (!r) return { ok: false };
    const j = r.j;
    if (j.ok === true) {
      if ((j.admin === true) !== a.admin) this.write({ ...a, admin: j.admin === true });
      return { ok: true };
    }
    switch (j.error) {
      case "bad_key":
        this.write(null); // the server no longer knows this key (deleted or reset): sharing stops until they join again
        return { ok: false, retryMs: 60 * 60_000 };
      case "rate_limited":
        return { ok: false, retryMs: 15 * 60_000 };
      case "bad_batch":
        return { ok: false, drop: true };
    }
    if (r.status === 400) return { ok: false, drop: true }; // the server will never accept this body
    if (r.status === 401 || r.status === 403 || r.status === 404) return { ok: false, retryMs: 30 * 60_000 };
    return { ok: false };
  }
}

class SupabaseSender implements Sender {
  readonly schema = TELE_SCHEMA;
  readonly name = "stats server";
  constructor(private c: MetricsClient) {}
  send(batch: Batch): Promise<SendResult> {
    // the server stores the batch's events as they are (it has its own checks); only what the schema lists goes out
    const events = batch.events.map((e) => ({ id: e.id, ts: e.ts, type: e.type, ver: e.ver, sess: e.sess, hid: e.hid, cls: e.cls, lvl: e.lvl, floor: e.floor, d: e.d }));
    return this.c.ingest(events as Batch["events"]);
  }
}
