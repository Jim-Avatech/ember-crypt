// v1.17: in-game Report / Feedback: the form's logic, the attached context (never keys or save codes), the offline queue, the
// once-per-10-minutes prompt gate, the client call, the Supabase migration (RLS, no direct policies, admin-only reads) and the wiring.
import { beforeEach, describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { makeItem } from "../src/data/items";
import { SANCTUM_FLOOR } from "../src/data/acts";
import { Game, SAVE_VERSION, RESPEC_FREE, type GameEvents } from "../src/game";
import { ACCOUNT_KEY, MetricsClient } from "../src/metrics";
import {
  ActionLog, FB_CATEGORIES, FB_MAX, FeedbackQueue, FeedbackService, PROMPT_GAP_MS, PROMPT_KEY, PromptGate, QUEUE_KEY, QUEUE_MAX,
  buildContext, clampMessage, makeReport, trimPayload, type FeedbackReport,
} from "../src/feedback";
import swSrc from "../public/sw.js?raw";
import sql from "../supabase/migrations/20261130180000_feedback.sql?raw";
import mainSrc from "../src/main.ts?raw";
import uiSrc from "../src/ui.ts?raw";
import adminSrc from "../src/admin.ts?raw";
import feedbackSrc from "../src/feedback.ts?raw";
import feedbackUiSrc from "../src/feedbackUi.ts?raw";

class Mem {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const CFG = { url: "https://abcdefgh.supabase.co", key: "sb_publishable_TESTKEY_0123456789abcdef" };
const fake = (answer: (fn: string, b: Record<string, any>) => { status?: number; j: unknown } | "net") => {
  const calls: { url: string; headers: Record<string, string>; body: Record<string, any> }[] = [];
  const f = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    const fn = url.split("/rpc/")[1];
    const body = JSON.parse(init.body);
    calls.push({ url, headers: init.headers, body });
    const a = answer(fn, body);
    if (a === "net") throw new TypeError("network");
    return { status: a.status ?? 200, json: async () => a.j } as Response;
  }) as unknown as typeof fetch;
  return { f, calls };
};
const rep = (n = 1): FeedbackReport => makeReport("bug", `report ${n}`, { floor: 3, hero: { cls: "amazon", level: 9 } }, "1.17");

describe("v1.17 release", () => {
  it("version, patch note on top, cache v55+, no save migration, free respec kept", () => {
    expect(GAME_VERSION).toMatch(/^1\.(1[7-9]|[2-9]\d)/);
    const n = PATCH_NOTES.find((x) => x.version === "1.17")!;
    expect(n).toBeTruthy();
    const txt = n.notes.join(" ");
    expect(txt).toMatch(/Report \/ Feedback/);
    expect(txt).toMatch(/Thanks, logged/);
    expect(txt).toMatch(/every 10 minutes/);
    expect(txt).not.toMatch(/invite|secret|service/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(55|5[6-9]|[6-9][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
    expect(RESPEC_FREE).toBe(true);
  });
});

describe("report text", () => {
  it("four categories and a 1000-character cap", () => {
    expect(FB_CATEGORIES.map(([id]) => id)).toEqual(["bug", "balance", "idea", "other"]);
    expect(FB_MAX).toBe(1000);
    expect(clampMessage("x".repeat(2500)).length).toBe(1000);
    expect(clampMessage("  hello \r\n there  ")).toBe("hello \n there");
    expect(makeReport("idea", "y".repeat(1500), {}, "1.17").message.length).toBe(1000);
  });
  it("the form has a counter, a textarea capped at 1000, Send and Cancel, and says what is attached", () => {
    expect(feedbackUiSrc).toMatch(/maxlength="\$\{FB_MAX\}"/);
    expect(feedbackUiSrc).toMatch(/id="fb-send"/);
    expect(feedbackUiSrc).toMatch(/id="fb-cancel"/);
    expect(feedbackSrc).toMatch(/Never your save code/);
  });
});

describe("the action log (the last ~30 moments)", () => {
  it("keeps the newest 30, skips snapshots, flattens payloads", () => {
    const log = new ActionLog();
    for (let i = 0; i < 45; i++) log.push("kill", { i });
    log.push("snapshot", { big: "x" });
    const l = log.list();
    expect(l.length).toBe(30);
    expect(l[0].d.i).toBe(15);
    expect(l[29].d.i).toBe(44);
    expect(l.some((e) => e.type === "snapshot")).toBe(false);
    expect(trimPayload({ a: 1, b: "x".repeat(100), c: { deep: 1 }, d: [1], e: true, f: NaN })).toEqual({ a: 1, b: "x".repeat(40), e: true });
    expect(Object.keys(trimPayload(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, i])))).length).toBe(10);
  });
  it("remembers the latest death", () => {
    const log = new ActionLog();
    log.push("death", { cause_name: "Brute" });
    log.push("kill", {});
    expect(log.lastDeath()!.d.cause_name).toBe("Brute");
  });
});

describe("the context attached to a report", () => {
  it("has version, class, level, where, gear, skills, life/mana, death, recent moments, device, time", () => {
    const g = new Game(events, null, 11, { cls: "sorceress", name: "Zed" });
    g.player.equip.main = makeItem("wand", 10);
    const log = new ActionLog();
    log.push("death", { cause_name: "Cave Brute", boss: false });
    log.push("kill", { mon: "x" });
    const ctx = buildContext({ game: g, ver: "1.17", log, account: { player: "pid-1", nickname: "Tess" }, device: { ua: "UA", w: 393, h: 852, vw: 852, vh: 393, dpr: 3 }, now: 1_800_000_000_000 });
    expect(ctx.ver).toBe("1.17");
    expect(ctx.hero).toEqual({ cls: "sorceress", level: g.player.level });
    expect(ctx.where).toBe("town");
    expect(ctx.player).toEqual({ id: "pid-1", nickname: "Tess" });
    expect((ctx.gear as Record<string, string>).main).toMatch(/ilvl 10/);
    expect(Array.isArray(ctx.skills)).toBe(true);
    expect(ctx.life).toMatch(/^\d+\/\d+$/);
    expect(ctx.mana).toMatch(/^\d+\/\d+$/);
    expect((ctx.death as Record<string, unknown>).cause_name).toBe("Cave Brute");
    expect((ctx.recent as unknown[]).length).toBe(2);
    expect(ctx.device).toEqual({ ua: "UA", w: 393, h: 852, vw: 852, vh: 393, dpr: 3 });
    expect(ctx.at).toBe("2027-01-15T08:00:00.000Z");
  });
  it("in a dungeon and in the tower it says which floor", () => {
    const g = new Game(events, null, 11, { cls: "amazon", name: "" });
    g.maxFloor = 80;
    g.goDungeon(32);
    let ctx = buildContext({ game: g, ver: "1.17", log: new ActionLog() });
    expect(ctx.where).toBe("dungeon");
    expect(ctx.floor).toBe(32);
    expect(ctx.act).toBe(2);
    expect(ctx.level).toBe(12);
    expect(ctx.tower_floor).toBeNull();
    g.goDungeon(SANCTUM_FLOOR + 2);
    ctx = buildContext({ game: g, ver: "1.17", log: new ActionLog() });
    expect(ctx.where).toBe("tower");
    expect(ctx.tower_floor).toBe(1); // v1.74: floor 103 is pit level 1, floor 2
  });
  it("never carries a key, a save code, or anything from storage", () => {
    const g = new Game(events, null, 11, { cls: "barbarian", name: "" });
    const json = JSON.stringify(buildContext({ game: g, ver: "1.17", log: new ActionLog(), account: { player: "pid", nickname: "Tess" } }));
    expect(json).not.toMatch(/"key"|service_role|apikey|sb_publishable|save code|ember-crypt-/i);
    expect(feedbackSrc).not.toMatch(/localStorage|toSave|exportCode|service_role/);
  });
});

describe("queue and sending", () => {
  let store: Mem;
  beforeEach(() => (store = new Mem()));
  it("queue persists, dedupes, caps", () => {
    const q = new FeedbackQueue(store);
    const a = rep(1);
    q.add(a);
    q.add(a);
    expect(q.size).toBe(1);
    expect(new FeedbackQueue(store).all()[0].id).toBe(a.id);
    for (let i = 0; i < QUEUE_MAX + 5; i++) q.add(rep(i + 2));
    expect(q.size).toBe(QUEUE_MAX);
    q.remove(q.all()[0].id);
    expect(q.size).toBe(QUEUE_MAX - 1);
    store.setItem(QUEUE_KEY, "{bad json");
    expect(q.all()).toEqual([]);
  });
  it("send now when online; queue when offline; flush later in order; holds off after a failure", async () => {
    let now = 1000;
    let online = false;
    const sent: string[] = [];
    const svc = new FeedbackService(new FeedbackQueue(store), async (r) => {
      if (!online) return { ok: false };
      sent.push(r.id);
      return { ok: true };
    }, () => now);
    const a = rep(1);
    const b = rep(2);
    expect(await svc.submit(a)).toBe("queued");
    expect(await svc.submit(b)).toBe("queued");
    expect(svc.queue.size).toBe(2);
    online = true;
    expect(await svc.flush()).toBe(0); // still holding off after the failure
    now += 61_000;
    expect(await svc.flush()).toBe(2);
    expect(sent).toEqual([a.id, b.id]);
    expect(svc.queue.size).toBe(0);
    expect(await svc.submit(rep(3))).toBe("sent");
  });
  it("a force flush (back online) ignores the hold; a never-acceptable report is dropped, not retried forever", async () => {
    let mode: "down" | "up" | "bad" = "down";
    const svc = new FeedbackService(new FeedbackQueue(store), async () => (mode === "up" ? { ok: true } : mode === "bad" ? { ok: false, drop: true } : { ok: false, retryMs: 900_000 }));
    await svc.submit(rep(1));
    mode = "up";
    expect(await svc.flush()).toBe(0);
    expect(await svc.flush(true)).toBe(1);
    mode = "bad";
    expect(await svc.submit(rep(2))).toBe("sent");
    expect(svc.queue.size).toBe(0);
  });
});

describe("the prompt gate: at most once per 10 minutes", () => {
  it("shows, then waits, then shows again; survives a reload", () => {
    const store = new Mem();
    let now = 5_000_000;
    const g = new PromptGate(store, PROMPT_GAP_MS, () => now);
    expect(PROMPT_GAP_MS).toBe(600_000);
    expect(g.due()).toBe(true);
    g.mark();
    expect(g.due()).toBe(false);
    now += 599_000;
    expect(new PromptGate(store, PROMPT_GAP_MS, () => now).due()).toBe(false);
    now += 2_000;
    expect(g.due()).toBe(true);
    now -= 3_000_000; // clock went backwards: not stuck forever
    store.setItem(PROMPT_KEY, String(now + 9_000_000));
    expect(g.due()).toBe(true);
  });
  it("is wired to deaths and boss kills; the card never pauses the game", () => {
    expect(mainSrc).toMatch(/fbPending = \{ kind: "death"/);
    expect(mainSrc).toMatch(/fbPending = \{ kind: "boss"/);
    expect(mainSrc).toMatch(/fbGate\.due\(\)/);
    expect(mainSrc).toMatch(/nickPromptOpen\(\) \|\| feedbackOpen\(\)( \|\| announcementOpen\(\))?;/); // only the FORM (and the announcement) pause
    expect(mainSrc).not.toMatch(/paused = [^;]*feedbackCardOpen/);
    expect(feedbackUiSrc).toMatch(/PROMPT_SHOW_MS/);
  });
});

describe("MetricsClient.sendFeedback", () => {
  it("works without an account (anonymous: device id only); with an account the key goes along", async () => {
    const store = new Mem();
    const s = fake(() => ({ j: { ok: true } }));
    const c = new MetricsClient(CFG, store, s.f);
    expect((await c.sendFeedback({ id: "i", message: "m", category: "bug" })).ok).toBe(true);
    expect(s.calls[0].url).toBe(`${CFG.url}/rest/v1/rpc/submit_feedback`);
    expect(s.calls[0].body.p_key).toBeUndefined();
    expect(s.calls[0].body.p_report.device).toMatch(/^[a-z0-9]{6,}$/);
    expect(store.getItem("ember-crypt-device")).toBe(s.calls[0].body.p_report.device);
    store.setItem(ACCOUNT_KEY, JSON.stringify({ player: "p1", key: "k".repeat(48), nickname: "Tess", joined: 1 }));
    const c2 = new MetricsClient(CFG, store, s.f);
    await c2.sendFeedback({ id: "i2", message: "m", category: "bug" });
    expect(s.calls[1].body.p_key).toBe("k".repeat(48));
    expect(Object.keys(s.calls[1].headers).map((h) => h.toLowerCase()).sort()).toEqual(["apikey", "content-type"]);
  });
  it("maps rate limits, bad reports, offline", async () => {
    const mk = (a: any) => new MetricsClient(CFG, new Mem(), fake(() => a).f);
    expect(await mk({ j: { ok: false, error: "rate_limited" } }).sendFeedback({})).toEqual({ ok: false, retryMs: 900_000 });
    expect(await mk({ j: { ok: false, error: "bad_report" } }).sendFeedback({})).toEqual({ ok: false, drop: true });
    expect(await mk("net").sendFeedback({})).toEqual({ ok: false });
  });
});

describe("the Supabase migration", () => {
  it("a feedback table with status/reply, RLS on, no direct policies, nothing granted to anon on the table", () => {
    expect(sql).toMatch(/create table public\.feedback/);
    expect(sql).toMatch(/status\s+text not null default 'new' check \(status in \('new', 'triaged', 'planned', 'fixed', 'wontfix'\)\)/);
    expect(sql).toMatch(/\breply\b\s+text/);
    expect(sql).toMatch(/char_length\(message\) between 1 and 1000/);
    expect(sql).toMatch(/alter table public\.feedback enable row level security/);
    expect(sql).toMatch(/revoke all on public\.feedback from public, anon, authenticated/);
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).not.toMatch(/grant (select|insert|update|delete|all) on public\.feedback/i);
  });
  it("anon can only submit; reads and triage need an admin player; no service_role anywhere", () => {
    expect(sql).toMatch(/function metrics\.submit_feedback\(p_report jsonb, p_key text default null\)/);
    expect(sql).toMatch(/rate_limited/);
    expect(sql).toMatch(/on conflict \(id\) do nothing/);
    expect((sql.match(/not coalesce\(v_pl\.is_admin, false\)/g) ?? []).length).toBe(2);
    expect(sql).toMatch(/security definer set search_path = ''/);
    expect(sql).toMatch(/delete from public\.feedback where player_id = v_pl\.id/);
    expect(sql).not.toMatch(/service_role/);
    for (const f of [feedbackSrc, feedbackUiSrc, mainSrc, adminSrc]) expect(f).not.toMatch(/service_role/);
  });
});

describe("entries and the admin tab", () => {
  it("✉ in the menu's tab row opens the form (v1.64: the duplicate button in Settings is gone)", () => {
    expect(uiSrc).toMatch(/data-act="report" aria-label="Report or feedback"/);
    expect(uiSrc).not.toMatch(/✉ Report \/ Feedback/);
    expect(uiSrc).toMatch(/case "report":/);
    expect(mainSrc).toMatch(/report: fbSvc \? \(\) => openFeedback\("bug"\)/);
  });
  it("admins get a Feedback tab (newest first from the server); non-admins never load it", () => {
    expect(adminSrc).toMatch(/id: "feedback", icon: "✉", label: "Feedback", fn: "admin_feedback"/);
    expect(adminSrc).toMatch(/TABS\.filter\(\(t\) => t\.id !== "feedback" \|\| canReadFeedback\)/);
    expect(adminSrc).toMatch(/admin_feedback_set/);
    expect(sql).toMatch(/order by created_at desc/);
  });
});
