/**
 * v1.17: in-game Report / Feedback: the pure logic (no DOM).
 *
 *  - ActionLog: a short in-memory ring of what just happened (the same events telemetry sees, trimmed), kept even when play
 *    stats are off. It only leaves the device inside a report the player chose to send.
 *  - buildContext: the facts attached to a report (version, class, level, where, gear, skills, life/mana, last moments, device).
 *    Never the save code, a key, or an IP: nothing from storage is copied except the nickname the player already chose.
 *  - FeedbackQueue: reports that could not be sent yet wait on the device and go out later (like telemetry batches).
 *  - PromptGate: the "Anything feel off?" card shows at most once every 10 minutes.
 *  - FeedbackService: ties them together (send now, else queue; flush later).
 */
import type { Game } from "./game";
import { actOf, isTower, towerLevel, levelInAct } from "./data/acts";
import { itemName, qualityOf, ilvlOf, type EquipSlot } from "./data/items";
import { SKILL_BY_ID } from "./data/skills";
import type { KV } from "./metrics";
import type { SendResult } from "./telemetry";

export const FB_MAX = 1000;
export const FB_CATEGORIES = [
  ["bug", "Bug"],
  ["balance", "Balance"],
  ["idea", "Idea"],
  ["other", "Other"],
] as const;
export type FbCategory = (typeof FB_CATEGORIES)[number][0];
export const isFbCategory = (c: unknown): c is FbCategory => FB_CATEGORIES.some(([id]) => id === c);

export const LOG_KEEP = 30;
export const QUEUE_KEY = "ember-crypt-feedback-q1";
export const QUEUE_MAX = 20;
export const PROMPT_KEY = "ember-crypt-feedback-prompt-at";
export const PROMPT_GAP_MS = 10 * 60_000;
export const PROMPT_SHOW_MS = 6000;
export const ATTACHED_TEXT =
  "Sent with your report: game version, your nickname, class, level and where you are, your gear and skills, life and mana, the last few things that happened, and your device and screen size. Never your save code or any password.";

export const clampMessage = (s: string) => String(s ?? "").replace(/\r\n?/g, "\n").trim().slice(0, FB_MAX);

// ---------------------------------------------------------------------------------------------------------------- action log
export interface LogEntry {
  t: number;
  type: string;
  d: Record<string, string | number | boolean>;
}
/** a small, flat copy of an event payload: scalars only, short strings, at most 10 keys */
export function trimPayload(d: Record<string, unknown> | undefined): LogEntry["d"] {
  const out: LogEntry["d"] = {};
  let n = 0;
  for (const [k, v] of Object.entries(d ?? {})) {
    if (n >= 10) break;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, 40);
    else continue;
    n++;
  }
  return out;
}
export class ActionLog {
  private items: LogEntry[] = [];
  constructor(private keep = LOG_KEEP, private clock: () => number = () => Date.now()) {}
  push(type: string, d?: Record<string, unknown>) {
    if (type === "snapshot") return; // big, and not a moment
    this.items.push({ t: this.clock(), type: String(type).slice(0, 24), d: trimPayload(d) });
    if (this.items.length > this.keep) this.items.splice(0, this.items.length - this.keep);
  }
  list(): LogEntry[] {
    return this.items.slice();
  }
  /** the latest death in the log (the cause shows up in the report) */
  lastDeath(): LogEntry | null {
    for (let i = this.items.length - 1; i >= 0; i--) if (this.items[i].type === "death") return this.items[i];
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------- context
export interface DeviceInfo {
  ua: string;
  w: number;
  h: number;
  vw: number;
  vh: number;
  dpr: number;
  lang?: string;
}
export function deviceInfo(): DeviceInfo {
  const n = typeof navigator !== "undefined" ? navigator : undefined;
  const s = typeof screen !== "undefined" ? screen : undefined;
  const w = typeof window !== "undefined" ? window : undefined;
  return {
    ua: String(n?.userAgent ?? "").slice(0, 200),
    w: s?.width ?? 0,
    h: s?.height ?? 0,
    vw: w?.innerWidth ?? 0,
    vh: w?.innerHeight ?? 0,
    dpr: w?.devicePixelRatio ?? 1,
    lang: n?.language,
  };
}

const SLOT_ORDER: EquipSlot[] = ["main", "off", "head", "chest", "gloves", "boots", "belt", "ring1", "ring2", "amulet"];

export interface ContextInput {
  game: Game;
  ver: string;
  log: ActionLog;
  account?: { player?: string; nickname?: string } | null;
  device?: DeviceInfo;
  now?: number;
  /** v1.63: 2 = Season 2 (reports without it are from Classic or from before the split) */
  season?: number;
}
export function buildContext(o: ContextInput): Record<string, unknown> {
  const g = o.game;
  const p = g.player;
  const d = g.derived();
  const floor = g.inTown ? 0 : g.floor;
  const where = g.inTown ? "town" : isTower(g.floor) ? "tower" : "dungeon";
  const gear: Record<string, string> = {};
  for (const slot of SLOT_ORDER) {
    const it = p.equip[slot];
    if (it) gear[slot] = `${itemName(it).slice(0, 40)} (${qualityOf(it)}, ilvl ${ilvlOf(it)})`;
  }
  const skills: string[] = [];
  for (const id of p.slots) {
    if (!id) continue;
    skills.push(`${SKILL_BY_ID[id]?.name ?? id} L${g.skillLevel(id)}`);
  }
  const dead = o.log.lastDeath();
  const ctx: Record<string, unknown> = {
    ver: o.ver,
    ...(o.season !== undefined ? { season: o.season } : {}),
    at: new Date(o.now ?? Date.now()).toISOString(),
    player: o.account?.player ? { id: o.account.player, nickname: o.account.nickname ?? null } : null,
    hero: { cls: p.cls, level: p.level },
    where,
    act: g.inTown ? null : actOf(g.floor),
    level: g.inTown ? null : levelInAct(g.floor),
    floor,
    tower_floor: isTower(g.floor) && !g.inTown ? towerLevel(g.floor) : null,
    life: `${Math.round(p.hp)}/${Math.round(d.maxHp)}`,
    mana: `${Math.round(p.mana)}/${Math.round(d.maxMana)}`,
    gear,
    skills,
    death: dead ? { ...dead.d, ago_s: Math.round(((o.now ?? Date.now()) - dead.t) / 1000) } : null,
    recent: o.log.list().map((e) => ({ s: Math.round(((o.now ?? Date.now()) - e.t) / 1000), type: e.type, ...e.d })),
    device: o.device ?? deviceInfo(),
  };
  return ctx;
}

// ---------------------------------------------------------------------------------------------------------------- reports + queue
export interface FeedbackReport {
  id: string;
  ts: number;
  category: FbCategory;
  message: string;
  ver: string;
  cls?: string;
  lvl?: number;
  floor?: number;
  context: Record<string, unknown>;
}
export function uuid(): string {
  const c = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const h = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${h(8)}-${h(4)}-4${h(3)}-${"89ab"[Math.floor(Math.random() * 4)]}${h(3)}-${h(12)}`;
}
export function makeReport(category: FbCategory, message: string, context: Record<string, unknown>, ver: string, now = Date.now()): FeedbackReport {
  const hero = (context.hero ?? {}) as { cls?: string; level?: number };
  return {
    id: uuid(),
    ts: now,
    category,
    message: clampMessage(message),
    ver,
    cls: hero.cls,
    lvl: hero.level,
    floor: typeof context.floor === "number" ? context.floor : undefined,
    context,
  };
}

export class FeedbackQueue {
  constructor(private store: KV | null, private max = QUEUE_MAX) {}
  all(): FeedbackReport[] {
    try {
      const raw = this.store?.getItem(QUEUE_KEY);
      const a = raw ? JSON.parse(raw) : [];
      return Array.isArray(a) ? a.filter((r) => r && typeof r.id === "string" && typeof r.message === "string") : [];
    } catch {
      return [];
    }
  }
  private save(a: FeedbackReport[]) {
    try {
      if (!a.length) this.store?.removeItem(QUEUE_KEY);
      else this.store?.setItem(QUEUE_KEY, JSON.stringify(a));
    } catch {
      /* full or private mode: the queue just stays smaller */
    }
  }
  add(r: FeedbackReport) {
    const a = this.all().filter((x) => x.id !== r.id);
    a.push(r);
    while (a.length > this.max) a.shift();
    this.save(a);
  }
  remove(id: string) {
    this.save(this.all().filter((x) => x.id !== id));
  }
  get size() {
    return this.all().length;
  }
}

/** the "Anything feel off?" card: at most once per gap, remembered across reloads */
export class PromptGate {
  constructor(private store: KV | null, private gap = PROMPT_GAP_MS, private clock: () => number = () => Date.now()) {}
  private last(): number {
    try {
      return Number(this.store?.getItem(PROMPT_KEY)) || 0;
    } catch {
      return 0;
    }
  }
  due(): boolean {
    const l = this.last();
    const n = this.clock();
    return !(l && n >= l && n - l < this.gap);
  }
  mark() {
    try {
      this.store?.setItem(PROMPT_KEY, String(this.clock()));
    } catch {
      /* ignore */
    }
  }
}

export type Delivery = "sent" | "queued";
export class FeedbackService {
  private holdUntil = 0;
  private busy = false;
  constructor(
    readonly queue: FeedbackQueue,
    private send: (r: FeedbackReport) => Promise<SendResult>,
    private clock: () => number = () => Date.now(),
  ) {}
  /** send now; if that fails the report waits on the device (and goes out on a later flush) */
  async submit(r: FeedbackReport): Promise<Delivery> {
    let res: SendResult;
    try {
      res = await this.send(r);
    } catch {
      res = { ok: false };
    }
    if (res.ok) return "sent";
    if (!res.drop) {
      this.queue.add(r);
      this.holdUntil = this.clock() + (res.retryMs ?? 60_000);
      return "queued";
    }
    return "sent"; // the server can never take it (bad shape): nothing to keep
  }
  /** try the queued reports, oldest first; stops at the first failure. Returns how many went out. */
  async flush(force = false): Promise<number> {
    if (this.busy || (!force && this.clock() < this.holdUntil)) return 0;
    this.busy = true;
    let n = 0;
    try {
      for (const r of this.queue.all()) {
        let res: SendResult;
        try {
          res = await this.send(r);
        } catch {
          res = { ok: false };
        }
        if (res.ok || res.drop) {
          this.queue.remove(r.id);
          if (res.ok) n++;
        } else {
          this.holdUntil = this.clock() + (res.retryMs ?? 60_000);
          break;
        }
      }
    } finally {
      this.busy = false;
    }
    return n;
  }
}
