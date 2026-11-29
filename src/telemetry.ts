/**
 * Opt-in play statistics. v1.9.2 recorded them ON THIS DEVICE; v1.10 can also share them with the developer.
 *
 * This module never touches the network. Events are batched into a persistent queue (localStorage, survives reloads
 * and offline play) and handed to a `Sender` (src/metrics.ts) only when ALL of these hold: stats are turned on, the
 * player agreed to share (consent version CONSENT_VERSION) and a sender is plugged in (which needs a joined account).
 * Consent is off by default and is stored apart from the hero saves (so a restored backup can never switch it on).
 *
 * Events carry their own uuid, so a retried batch is idempotent on the server.
 */
export const TELE_SCHEMA = 1;
export const TELE_KEY = "ember-crypt-stats-v1"; // consent, account id, session, play-time ledger
export const TELE_QUEUE_KEY = "ember-crypt-stats-q1"; // the unsent events
const DEVICE_KEY = "ember-crypt-device"; // shared with cloud.ts, so one random id names this device

/** where an event happened (all optional: account-level events have no hero) */
export interface MetricCtx {
  hid?: string;
  cls?: string;
  lvl?: number;
  /** 0 = camp */
  floor?: number;
}

export interface TeleEvent {
  /** unique per event; a retried send carries the same id */
  id: string;
  /** ms since epoch */
  ts: number;
  type: string;
  /** game version that produced it (balance changes are compared by this) */
  ver: string;
  /** this device's random account id */
  acct: string;
  /** play session id */
  sess: string;
  hid?: string;
  cls?: string;
  lvl?: number;
  floor?: number;
  d: Record<string, unknown>;
}

/** what a Sender receives: a small, versioned envelope */
export interface Batch {
  schema: typeof TELE_SCHEMA;
  ver: string;
  acct: string;
  /** when this batch was cut */
  sent: number;
  events: TeleEvent[];
}
export interface SendResult {
  ok: boolean;
  /** not ok: wait this long before retrying (default: the usual backoff) */
  retryMs?: number;
  /** ok = false but the server will never accept this batch (bad schema): drop it instead of retrying */
  drop?: boolean;
}
export interface Sender {
  readonly schema: typeof TELE_SCHEMA;
  readonly name: string;
  send(batch: Batch): Promise<SendResult>;
}

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export type Consent = "on" | "off" | undefined;
/**
 * Version of the consent wording. 1 = stats stay on this device. 2 (v1.10) = they may also be shared with the developer
 * under a nickname. Uploading needs the player to have agreed at THIS version; anyone who agreed to 1 is asked again,
 * and until then their stats stay on the device. A version that sends more data must bump this and ask again.
 */
export const CONSENT_VERSION = 2;

interface SessionState {
  id: string;
  start: number;
  last: number;
  active: number;
}
interface Meta {
  v: 1;
  consent?: "on" | "off";
  decidedAt?: number;
  /** version of the consent wording that was agreed to (a later version that sends data asks again) */
  cv?: number;
  /** the one-time "new: optional play stats" note has been shown */
  noticed?: boolean;
  /** consent version the player agreed to SHARE at (stats upload only when this equals CONSENT_VERSION) */
  share?: number;
  /** the "stats can now be shared, you must opt in" note has been shown */
  reprompted?: boolean;
  acct?: string;
  sess?: SessionState;
  /** active play seconds by local day: a = whole account, h = per hero */
  play: Record<string, { a: number; h: Record<string, number> }>;
  dropped: number;
}

export const IDLE_MS = 120_000; // no input for this long = not playing
export const SESSION_GAP_MS = 10 * 60_000; // away longer than this = a new session
export const PLAY_FLUSH_S = 300; // emit a play event after this many active seconds
export const SNAPSHOT_EVERY_S = 300; // periodic hero snapshot
export const BATCH_SIZE = 25;
export const QUEUE_MAX = 2500;
export const QUEUE_BYTES = 700_000;
const LEDGER_DAYS = 120;

/** how much we hate losing an event when the queue is full (low goes first) */
const KEEP: Record<string, number> = {
  kills: 1, play: 2, floor_enter: 3, floor_clear: 3, floor_leave: 4, craft: 4, gold_spend: 4, tower_floor: 5,
  snapshot: 5, level_up: 6, death: 7, boss_kill: 7, session_start: 6, session_end: 6, hero_create: 7,
};

const dayOf = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID.test(s);
export const uuid = (): string => {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
const rid = (n = 8) => {
  let s = "";
  while (s.length < n) s += Math.random().toString(36).slice(2);
  return s.slice(0, n);
};

export class Telemetry {
  private store: Store | null;
  private now: () => number;
  readonly ver: string;
  private meta: Meta;
  private q: TeleEvent[] = [];
  private sender: Sender | null = null;
  private hid: string | undefined;
  private cls: string | undefined;
  private lastActivity = 0;
  private lastTick = 0;
  private hidden = false;
  /** active seconds not yet sent as a play event, by "day|hid" */
  private pending = new Map<string, number>();
  private sinceSnap = 0;
  private saveT = 0;
  private busy = false;
  private failUntil = 0;
  private fails = 0;
  /** called after anything the Settings screen shows changes */
  onChange: (() => void) | null = null;

  constructor(opts: { store: Store | null; ver: string; now?: () => number }) {
    this.store = opts.store;
    this.ver = opts.ver;
    this.now = opts.now ?? (() => Date.now());
    this.meta = this.readMeta();
    this.q = this.readQueue();
    this.lastTick = this.now();
    this.lastActivity = this.lastTick;
    // stats you turned off earlier never come back by themselves
    if (this.meta.consent !== "on") this.q = [];
    if (this.enabled) this.openSession(this.now());
  }

  // ------------------------------------------------------------------ consent
  get consent(): Consent {
    return this.meta.consent;
  }
  get enabled(): boolean {
    return this.meta.consent === "on";
  }
  /** false until the player has chosen once (the first-run note shows while this is false) */
  get decided(): boolean {
    return this.meta.consent !== undefined;
  }
  /** the player agreed to share stats with the developer (at the current wording) */
  get shareConsent(): boolean {
    return this.enabled && this.meta.share === CONSENT_VERSION;
  }
  /** Stats may leave the device: turned on AND agreed to share. (A sender also needs a joined account.) */
  get sharing(): boolean {
    return this.shareConsent;
  }
  /** turned on under the old, device-only wording: recording continues, uploading waits for a fresh yes */
  get needsReconsent(): boolean {
    return this.enabled && this.meta.share !== CONSENT_VERSION;
  }
  /** true once the "you can now share, opt in" note has been shown (or isn't needed) */
  get reprompted(): boolean {
    return !!this.meta.reprompted || !this.needsReconsent;
  }
  markReprompted() {
    this.meta.reprompted = true;
    this.persist(true);
  }
  /** Agree (or stop agreeing) to share. Agreeing needs stats to be on. */
  setShare(on: boolean) {
    if (on && !this.enabled) return;
    if (on) {
      this.meta.share = CONSENT_VERSION;
      this.meta.cv = CONSENT_VERSION;
      this.meta.reprompted = true;
    } else {
      delete this.meta.share;
      this.meta.reprompted = true;
    }
    this.failUntil = 0;
    this.persist(true);
    this.onChange?.();
  }
  setConsent(on: boolean) {
    const t = this.now();
    if (on === this.enabled && this.decided) return;
    if (on) {
      this.meta.consent = "on";
      this.meta.decidedAt = t;
      this.meta.cv = 1; // recorded on the device only; sharing is a separate yes (setShare)
      this.meta.acct = this.meta.acct ?? this.deviceId();
      this.lastTick = t;
      this.lastActivity = t;
      this.openSession(t);
    } else {
      // off: forget everything gathered so far (queue, play ledger, session); keep only the answer
      this.meta = { v: 1, consent: "off", decidedAt: t, noticed: true, play: {}, dropped: 0 };
      this.q = [];
      this.pending.clear();
      this.sinceSnap = 0;
    }
    this.persist(true);
    this.onChange?.();
  }
  /** Used by "Clear queued stats": empties the queue and the play ledger, keeps consent. */
  clear() {
    this.q = [];
    this.pending.clear();
    this.meta.play = {};
    this.meta.dropped = 0;
    this.persist(true);
    this.onChange?.();
  }

  /** the first-run note: show it once, then call markNoticed() */
  get noticed(): boolean {
    return !!this.meta.noticed || this.decided;
  }
  markNoticed() {
    this.meta.noticed = true;
    try {
      this.store?.setItem(TELE_KEY, JSON.stringify(this.meta));
    } catch {
      /* full */
    }
  }

  /** the storage this uses (the metrics account is kept beside it) */
  get storage(): Store | null {
    return this.store;
  }
  /** this device's account id (random, no personal data) */
  get acct(): string {
    return this.meta.acct ?? "";
  }
  private deviceId(): string {
    try {
      let d = this.store?.getItem(DEVICE_KEY);
      if (!d) {
        d = rid(8);
        this.store?.setItem(DEVICE_KEY, d);
      }
      return d;
    } catch {
      return rid(8);
    }
  }

  // ------------------------------------------------------------------ sender
  /** Plug in a backend (later). Pass null to unplug. */
  setSender(s: Sender | null) {
    if (s && s.schema !== TELE_SCHEMA) throw new Error(`telemetry sender schema ${s.schema} not supported`);
    this.sender = s;
  }
  get senderName(): string {
    return this.sender?.name ?? "none";
  }

  // ------------------------------------------------------------------ recording
  /** Record one event (ignored unless consent is on). */
  track(type: string, ctx: MetricCtx = {}, d: Record<string, unknown> = {}, at?: number) {
    if (!this.enabled) return;
    const t = at ?? this.now();
    const ev: TeleEvent = {
      id: uuid(), ts: t, type, ver: this.ver, acct: this.meta.acct!, sess: this.meta.sess?.id ?? "",
      ...(ctx.hid ? { hid: ctx.hid } : {}), ...(ctx.cls ? { cls: ctx.cls } : {}),
      ...(ctx.lvl !== undefined ? { lvl: ctx.lvl } : {}), ...(ctx.floor !== undefined ? { floor: ctx.floor } : {}),
      d,
    };
    // a newer routine snapshot replaces the unsent older one for the same hero
    if (type === "snapshot" && d.reason === "periodic") {
      this.q = this.q.filter((e) => !(e.type === "snapshot" && e.d.reason === "periodic" && e.hid === ev.hid));
    }
    this.q.push(ev);
    this.trim();
    this.persist();
    this.onChange?.();
  }

  /** The hero being played changed (or none: the hero screen). Settles play time for the one before. */
  setHero(hid: string | undefined, cls?: string) {
    if (hid === this.hid) {
      this.cls = cls;
      return;
    }
    this.accrue();
    this.flushPlay();
    this.hid = hid;
    this.cls = cls;
    this.sinceSnap = 0;
  }

  /** Any tap, key or drag (the app calls this from its input listeners). */
  activity(t = this.now()) {
    this.lastActivity = t;
  }

  /** The page was hidden / shown again. */
  visibility(hidden: boolean) {
    if (!this.enabled) return;
    const t = this.now();
    if (hidden) {
      this.accrue();
      this.flushPlay();
      this.hidden = true;
      this.touchSession(t);
      this.persist(true);
      return;
    }
    this.hidden = false;
    this.lastTick = t;
    this.lastActivity = t; // coming back counts as being here
    this.openSession(t);
  }

  /** Call about once a second. Counts play time, cuts play events, and tries to send. Returns true when a hero snapshot is due. */
  tick(): boolean {
    if (!this.enabled) return false;
    const gained = this.accrue();
    let snapDue = false;
    if (gained > 0 && this.hid) {
      this.sinceSnap += gained;
      if (this.sinceSnap >= SNAPSHOT_EVERY_S) {
        this.sinceSnap = 0;
        snapDue = true;
      }
    }
    if (this.pendingTotal() >= PLAY_FLUSH_S) this.flushPlay();
    this.touchSession(this.now());
    this.saveT += 1;
    if (this.saveT >= 10) this.persist(true);
    void this.flush();
    return snapDue;
  }

  private pendingTotal(): number {
    let s = 0;
    for (const v of this.pending.values()) s += v;
    return s;
  }

  /** Add the seconds since the last tick when the player is really here. */
  private accrue(): number {
    const t = this.now();
    const dt = Math.max(0, Math.min(3, (t - this.lastTick) / 1000));
    this.lastTick = t;
    if (!this.enabled || this.hidden || t - this.lastActivity > IDLE_MS || dt <= 0) return 0;
    const day = dayOf(t);
    const led = (this.meta.play[day] ??= { a: 0, h: {} });
    led.a += dt;
    const key = `${day}|${this.hid ?? ""}`;
    if (this.hid) led.h[this.hid] = (led.h[this.hid] ?? 0) + dt;
    this.pending.set(key, (this.pending.get(key) ?? 0) + dt);
    if (this.meta.sess) this.meta.sess.active += dt;
    return dt;
  }

  /** Emit what has been played since the last play event (one per day and hero). */
  flushPlay() {
    if (!this.enabled) return;
    const t = this.now();
    for (const [key, s] of this.pending) {
      const sec = Math.round(s);
      if (sec <= 0) continue;
      const [day, hid] = key.split("|");
      this.track("play", hid ? { hid, ...(hid === this.hid && this.cls ? { cls: this.cls } : {}) } : {}, { day, s: sec }, t);
    }
    this.pending.clear();
  }

  // ------------------------------------------------------------------ sessions
  private touchSession(t: number) {
    if (this.meta.sess) this.meta.sess.last = t;
  }
  /** Start a session unless the last one ended less than SESSION_GAP_MS ago (then it simply continues). */
  private openSession(t: number) {
    const s = this.meta.sess;
    if (s && t - s.last <= SESSION_GAP_MS) {
      s.last = t;
      return;
    }
    if (s) this.track("session_end", {}, { dur_s: Math.round((s.last - s.start) / 1000), active_s: Math.round(s.active), inferred: true }, s.last);
    this.meta.sess = { id: rid(10), start: t, last: t, active: 0 };
    const standalone = typeof matchMedia === "function" && matchMedia("(display-mode: standalone)").matches;
    this.track("session_start", {}, { standalone, schema: TELE_SCHEMA });
  }

  // ------------------------------------------------------------------ queue
  get queued(): number {
    return this.q.length;
  }
  get droppedCount(): number {
    return this.meta.dropped;
  }
  /** a copy of the unsent events (tests and a future "show me what's queued") */
  peek(): TeleEvent[] {
    return this.q.map((e) => ({ ...e }));
  }
  /** play time today in seconds (account, or one hero) */
  playToday(hid?: string): number {
    const day = this.meta.play[dayOf(this.now())];
    if (!day) return 0;
    return Math.round(hid ? day.h[hid] ?? 0 : day.a);
  }
  /** play time by day, newest last */
  playByDay(hid?: string): { day: string; s: number }[] {
    return Object.keys(this.meta.play).sort().map((day) => ({ day, s: Math.round(hid ? this.meta.play[day].h[hid] ?? 0 : this.meta.play[day].a) }));
  }

  private trim() {
    const bytes = () => this.q.reduce((n, e) => n + 120 + JSON.stringify(e.d).length, 0);
    if (this.q.length <= QUEUE_MAX && (this.q.length < 400 || bytes() <= QUEUE_BYTES)) return;
    // drop the least valuable, oldest events first until it fits (deaths, boss kills and level-ups go last)
    const order = this.q.map((e, i) => ({ i, k: KEEP[e.type] ?? 3 })).sort((a, b) => a.k - b.k || a.i - b.i);
    const drop = new Set<number>();
    let n = this.q.length;
    let b = bytes();
    const target = Math.floor(QUEUE_MAX * 0.9);
    for (const o of order) {
      if (n <= target && b <= QUEUE_BYTES * 0.9) break;
      drop.add(o.i);
      n--;
      b -= 120 + JSON.stringify(this.q[o.i].d).length;
    }
    this.meta.dropped += drop.size;
    this.q = this.q.filter((_, i) => !drop.has(i));
  }

  /**
   * Send queued events (oldest first, BATCH_SIZE at a time) when a sender is plugged in and the browser is online.
   * Returns how many were accepted. With no sender nothing happens and the events stay queued.
   */
  async flush(force = false): Promise<number> {
    const s = this.sender;
    if (!s || !this.sharing || this.busy || !this.q.length) return 0;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return 0;
    if (!force && this.now() < this.failUntil) return 0;
    this.busy = true;
    let sent = 0;
    try {
      while (this.q.length && this.sharing) {
        const events = this.q.slice(0, BATCH_SIZE);
        const batch: Batch = { schema: TELE_SCHEMA, ver: this.ver, acct: this.meta.acct!, sent: this.now(), events };
        let r: SendResult;
        try {
          r = await s.send(batch);
        } catch {
          r = { ok: false };
        }
        if (r.ok || r.drop) {
          const ids = new Set(events.map((e) => e.id));
          this.q = this.q.filter((e) => !ids.has(e.id));
          if (r.ok) sent += events.length;
          this.fails = 0;
          this.persist();
        } else {
          this.fails++;
          this.failUntil = this.now() + (r.retryMs ?? Math.min(15 * 60_000, 5000 * 2 ** Math.min(8, this.fails - 1)));
          break;
        }
      }
    } finally {
      this.busy = false;
    }
    if (sent) this.onChange?.();
    return sent;
  }

  // ------------------------------------------------------------------ storage
  private readMeta(): Meta {
    const blank: Meta = { v: 1, play: {}, dropped: 0 };
    try {
      const raw = this.store?.getItem(TELE_KEY);
      if (!raw) return blank;
      const j = JSON.parse(raw) as Partial<Meta>;
      const play: Meta["play"] = {};
      const days = Object.keys(j.play ?? {}).sort().slice(-LEDGER_DAYS);
      for (const d of days) {
        const e = j.play![d];
        if (e && Number.isFinite(e.a)) play[d] = { a: e.a, h: e.h && typeof e.h === "object" ? e.h : {} };
      }
      const s = j.sess;
      return {
        v: 1, consent: j.consent === "on" || j.consent === "off" ? j.consent : undefined, decidedAt: Number(j.decidedAt) || undefined,
        cv: Number(j.cv) || undefined, noticed: j.noticed === true,
        share: Number(j.share) || undefined, reprompted: j.reprompted === true,
        acct: typeof j.acct === "string" ? j.acct : undefined, play, dropped: Number(j.dropped) || 0,
        sess: s && typeof s.id === "string" && Number.isFinite(s.last) ? { id: s.id, start: Number(s.start) || s.last, last: s.last, active: Number(s.active) || 0 } : undefined,
      };
    } catch {
      return blank;
    }
  }
  private readQueue(): TeleEvent[] {
    try {
      const j = JSON.parse(this.store?.getItem(TELE_QUEUE_KEY) ?? "[]");
      if (!Array.isArray(j)) return [];
      // events queued by v1.9.2 had short ids; the server wants uuids (they were never sent, so a new id is safe)
      return j
        .filter((e): e is TeleEvent => !!e && typeof e.id === "string" && typeof e.type === "string" && Number.isFinite(e.ts))
        .map((e) => (isUuid(e.id) ? e : { ...e, id: uuid() }));
    } catch {
      return [];
    }
  }
  private saveSoon = 0;
  /** Write now (`now`) or within a couple of seconds. */
  persist(now = false) {
    this.saveT = 0;
    if (!this.store) return;
    const write = () => {
      this.saveSoon = 0;
      try {
        // drop old ledger days
        const days = Object.keys(this.meta.play).sort();
        for (const d of days.slice(0, Math.max(0, days.length - LEDGER_DAYS))) delete this.meta.play[d];
        this.store!.setItem(TELE_KEY, JSON.stringify(this.meta));
        this.store!.setItem(TELE_QUEUE_KEY, JSON.stringify(this.q));
      } catch {
        // storage full: shed the oldest half of the queue and try once more next time
        this.q = this.q.slice(Math.floor(this.q.length / 2));
        this.meta.dropped += 1;
      }
    };
    if (now) {
      if (this.saveSoon) clearTimeout(this.saveSoon);
      write();
    } else if (!this.saveSoon) {
      this.saveSoon = setTimeout(write, 2000) as unknown as number;
    }
  }
}
