// v1.9.2: stable hero ids, play-stat events from the game, and the opt-in on-device queue (no network).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Game, type GameEvents, type Monster, SAVE_VERSION, heroIdFor, migrateSave } from "../src/game";
import { makeItem } from "../src/data/items";
import { addItem } from "../src/inventory";
import { towerFloor } from "../src/data/acts";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { BATCH_SIZE, IDLE_MS, QUEUE_MAX, SESSION_GAP_MS, TELE_KEY, TELE_QUEUE_KEY, TELE_SCHEMA, Telemetry, isUuid, type Batch, type MetricCtx, type SendResult, type Sender, type Store } from "../src/telemetry";
import teleSrc from "../src/telemetry.ts?raw";
import swSrc from "../public/sw.js?raw";

class Mem implements Store {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
type Ev = { type: string; ctx: MetricCtx; d: Record<string, unknown> };
const rec = () => {
  const log: Ev[] = [];
  const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {}, metric: (type, ctx, d) => log.push({ type, ctx, d }) };
  return { log, events, of: (t: string) => log.filter((e) => e.type === t) };
};
const mk = (cls: "barbarian" | "amazon" | "sorceress" = "barbarian", seed = 1234) => {
  const r = rec();
  const g = new Game(r.events, null, seed, { cls, name: "Tester" });
  return { g, ...r };
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const priv = (g: Game) => g as any;

describe("v1.9.2 release", () => {
  it("version, patch note, cache v46+", () => {
    expect(GAME_VERSION).toMatch(/^1\.(9\.(2|[3-9])|[1-9][0-9])/);
    const note = PATCH_NOTES.find((n) => n.version === "1.9.2")!;
    expect(note.notes.join(" ")).toMatch(/stable id/i);
    expect(note.notes.join(" ")).toMatch(/play stats/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(4[6-9]|[5-9][0-9])))/);
  });
  it("the save version did not change (the new fields are additive)", () => {
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("hero ids", () => {
  it("a new hero gets an id, and it is saved and reloaded unchanged", () => {
    const { g } = mk();
    const id = g.player.hid!;
    expect(id).toMatch(/^h[0-9a-z]+$/);
    const d = JSON.parse(JSON.stringify(g.toSave()));
    expect(d.player.hid).toBe(id);
    const again = new Game(rec().events, migrateSave(d));
    expect(again.player.hid).toBe(id);
  });
  it("heroes with different seeds (also a deleted hero's slot reused) never share an id", () => {
    const ids = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) ids.add(mk("barbarian", seed * 7919).g.player.hid!);
    expect(ids.size).toBe(200);
    // slot reuse = a brand-new hero (new random seed) in the same slot: a different id
    const first = mk("amazon", 5000).g.player.hid;
    const reused = mk("amazon", 5001).g.player.hid;
    expect(first).not.toBe(reused);
  });
  it("a save from before 1.9.2 (no id, no counters) loads, gets an id from its seed, and is the same id on every device", () => {
    const { g } = mk("sorceress", 777);
    const old = JSON.parse(JSON.stringify(g.toSave()));
    delete old.player.hid;
    delete old.player.life;
    const a = new Game(rec().events, migrateSave(JSON.parse(JSON.stringify(old))));
    const b = new Game(rec().events, migrateSave(JSON.parse(JSON.stringify(old))));
    expect(a.player.hid).toBe(heroIdFor(777));
    expect(b.player.hid).toBe(a.player.hid);
    expect(a.toSave().player.hid).toBe(heroIdFor(777));
    expect(a.player.life).toEqual({ deaths: 0, crafts: 0, goldSpent: 0, bossKills: 0 });
  });
  it("a damaged id or counter block is repaired, never crashes the load", () => {
    const { g } = mk();
    const d = JSON.parse(JSON.stringify(g.toSave()));
    d.player.hid = "<script>";
    d.player.life = { deaths: -4, crafts: "x", goldSpent: 12.9 };
    const m = migrateSave(d)!;
    expect(m.player.hid).toBeUndefined();
    expect(m.player.life).toEqual({ deaths: 0, crafts: 0, goldSpent: 12, bossKills: 0 });
    expect(new Game(rec().events, m).player.hid).toBe(heroIdFor(d.seed));
  });
});

describe("game events", () => {
  it("hero_create for a new hero only, with the stable id in every event", () => {
    const r = rec();
    const g = new Game(r.events, null, 42, { cls: "amazon", name: "Ana" });
    expect(r.of("hero_create")).toHaveLength(1);
    expect(r.log[0].ctx.hid).toBe(g.player.hid);
    const r2 = rec();
    new Game(r2.events, JSON.parse(JSON.stringify(g.toSave())));
    expect(r2.of("hero_create")).toHaveLength(0);
  });

  it("floor_enter, kills batch, floor_clear and floor_leave carry the floor, time and counts", () => {
    const { g, log, of } = mk();
    g.goDungeon(1);
    expect(of("floor_enter")).toHaveLength(1);
    expect(of("floor_enter")[0].ctx).toMatchObject({ floor: 1, cls: "barbarian", lvl: 1 });
    expect(of("floor_enter")[0].d).toMatchObject({ act: 1, lvl: 1, from: "town", resumed: false, attempt: 1 });
    // fight for 12 s of floor time, then kill everything
    for (let i = 0; i < 120; i++) g.update(0.1, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    const mons = g.monsters.filter((m: Monster) => m.state !== "dead");
    expect(mons.length).toBeGreaterThan(3);
    for (const m of mons) priv(g).kill(m);
    const clear = of("floor_clear");
    expect(clear).toHaveLength(1);
    expect(clear[0].d.kills).toBe(mons.length);
    expect(clear[0].d.dur_s as number).toBeCloseTo(12, 0);
    g.goTown();
    const kills = of("kills");
    expect(kills).toHaveLength(1);
    expect(kills[0].d.n).toBe(mons.length);
    expect(kills[0].d.by).toBeTypeOf("object");
    expect(Object.values(kills[0].d.by as Record<string, number>).reduce((a, b) => a + b, 0)).toBe(mons.length);
    const leave = of("floor_leave");
    expect(leave).toHaveLength(1);
    expect(leave[0].ctx.floor).toBe(1);
    expect(leave[0].d).toMatchObject({ kills: mons.length, result: "cleared", attempt: 1 });
    expect(leave[0].d.dur_s as number).toBeCloseTo(12, 0);
    // order: enter before clear before kills before leave
    const order = log.map((e) => e.type).filter((t) => ["floor_enter", "floor_clear", "kills", "floor_leave"].includes(t));
    expect(order).toEqual(["floor_enter", "floor_clear", "kills", "floor_leave"]);
  });

  it("time spent in camp or paused menus is not floor time, and a 30 s fight cuts a kills batch", () => {
    const { g, of } = mk();
    g.goDungeon(1);
    const m = g.monsters.find((x: Monster) => x.state !== "dead")!;
    priv(g).kill(m);
    for (let i = 0; i < 320; i++) g.update(0.1, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    expect(of("kills").length).toBeGreaterThanOrEqual(1); // cut after 30 s
    g.goTown();
    const t0 = of("floor_leave")[0].d.dur_s as number;
    for (let i = 0; i < 200; i++) g.update(0.1, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    expect(t0).toBeCloseTo(32, 0);
    expect(of("floor_leave")).toHaveLength(1); // nothing new while in camp
  });

  it("a death records floor, class, level and who did it, and ends the floor visit as died", () => {
    const { g, of } = mk("sorceress");
    g.player.level = 6;
    g.goDungeon(3);
    const m = g.monsters.find((x: Monster) => x.state !== "dead")!;
    g.hurtPlayer({ ar: 999, mlvl: 99, dmgMin: 9999, dmgMax: 9999, elem: "fire", big: false }, g.derived(), false, "melee", m);
    const d = of("death");
    expect(d).toHaveLength(1);
    expect(d[0].ctx).toMatchObject({ floor: 3, cls: "sorceress", lvl: 6 });
    expect(d[0].d).toMatchObject({ cause: m.def.kind, cause_name: m.def.name, elem: "fire", act: 1, lvl: 3, attempt: 1, deaths: 1 });
    expect(g.player.life!.deaths).toBe(1);
    expect(of("floor_leave")[0].d.result).toBe("died");
    // a second hit while dead (poison tick, stray shot) is not a second death
    g.hurtPlayer({ ar: 999, mlvl: 99, dmgMin: 99, dmgMax: 99, elem: "fire", big: false }, g.derived(), false, "melee", m);
    expect(of("death")).toHaveLength(1);
    g.respawn();
    expect(of("floor_leave")).toHaveLength(1);
  });

  it("poison finishing the hero is a death by that monster, flagged as damage over time", () => {
    const { g, of } = mk();
    g.goDungeon(2);
    const m = g.monsters.find((x: Monster) => x.state !== "dead")!;
    g.player.hp = 3;
    g.hurtPlayer({ ar: 999, mlvl: 99, dmgMin: 2, dmgMax: 2, elem: "poison", big: false }, g.derived(), false, "melee", m);
    g.player.hp = 1;
    g.player.poison = { t: 5, dps: 50 };
    g.update(0.5, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    const d = of("death");
    expect(d).toHaveLength(1);
    expect(d[0].d).toMatchObject({ dot: true, elem: "poison", cause: m.def.kind });
  });

  it("boss kills record the boss, how long the fight took and what it cost", () => {
    const { g, of } = mk();
    g.goDungeon(1);
    const boss = g.boss!;
    expect(boss).toBeTruthy();
    boss.state = "chase";
    for (let i = 0; i < 50; i++) g.update(0.1, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] }); // 5 s of fight
    priv(g).kill(boss);
    const b = of("boss_kill");
    expect(b).toHaveLength(1);
    expect(b[0].d.boss).toBe(boss.def.kind);
    expect(b[0].d.final).toBe(false);
    expect(b[0].d.ttk_s as number).toBeGreaterThan(3);
    expect(b[0].d.ttk_s as number).toBeLessThan(7);
    expect(g.player.life!.bossKills).toBe(1);
  });

  it("level_up carries the new level and sends a snapshot", () => {
    const { g, of } = mk();
    g.gainXp(5000);
    const lv = of("level_up");
    expect(lv.length).toBeGreaterThan(0);
    expect(lv.at(-1)!.d.level).toBe(g.player.level);
    expect(lv.at(-1)!.ctx.lvl).toBe(g.player.level);
    expect(of("snapshot").some((s) => s.d.reason === "level_up")).toBe(true);
  });

  it("crafts and gold spent: the shop, Brann and a respec each report their own sink", () => {
    const { g, of } = mk();
    g.player.level = 40;
    g.player.gold = 100000;
    const it = makeItem("sword", 20);
    addItem(g.player.bag, it);
    const g0 = g.player.gold;
    expect(g.craft({ uid: it.uid })).toBeNull();
    const c = of("craft");
    expect(c).toHaveLength(1);
    expect(c[0].d).toMatchObject({ base: "sword", rarity: "normal", ilvl: 20 });
    expect(c[0].d.cost).toBe(g0 - g.player.gold);
    expect(g.player.life!.crafts).toBe(1);
    const sp = of("gold_spend");
    expect(sp).toHaveLength(1);
    expect(sp[0].d).toMatchObject({ sink: "craft", amount: c[0].d.cost });
    // shop
    g.restock();
    const e = g.vendorStock.find((q) => q.item.baseId === "hp_potion")!;
    expect(g.buy(e.item.uid)).toBeNull();
    expect(of("gold_spend").at(-1)!.d.sink).toBe("potion");
    const total = of("gold_spend").reduce((n, x) => n + (x.d.amount as number), 0);
    expect(g.player.life!.goldSpent).toBe(total);
    expect(g0 - g.player.gold).toBe(total);
  });

  it("each tower floor reports tower_floor with time, and floors there still enter and leave", () => {
    const { g, of } = mk();
    g.player.towerOpen = true;
    g.goDungeon(towerFloor(1));
    for (let i = 0; i < 100; i++) g.update(0.1, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    g.goDungeon(towerFloor(1, 2));
    g.goTown();
    const t = of("tower_floor");
    expect(t.map((x) => x.d.tower_floor)).toEqual([1, 1]); // v1.74: both floors are pit level 1
    expect(t[0].d.dur_s as number).toBeCloseTo(10, 0);
    expect(of("floor_enter").map((x) => x.d.tower)).toEqual([1, 1]);
    expect(of("floor_enter")[1].d.from).toBe("stairs");
  });

  it("returning through the camp portal is a floor entry marked portal, and a re-entry counts as the next attempt", () => {
    const { g, of } = mk();
    const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
    g.goDungeon(2);
    g.startRecall();
    for (let i = 0; i < 20; i++) g.update(0.1, idle);
    expect(g.inTown).toBe(true);
    expect(g.usePortal()).toBe(true);
    const e = of("floor_enter");
    expect(e.map((x) => x.d.attempt)).toEqual([1, 2]);
    expect(e[1].d).toMatchObject({ from: "portal", resumed: true });
    expect(of("floor_leave")).toHaveLength(1);
  });

  it("a snapshot has what the inspect view needs: level, gear (both sets), stats, skills, counters", () => {
    const { g, of } = mk("amazon");
    g.player.skills = { jab: 3 };
    g.metricSnapshot("test");
    const s = of("snapshot").at(-1)!;
    expect(s.ctx).toMatchObject({ hid: g.player.hid, cls: "amazon", lvl: 1 });
    expect(s.d).toMatchObject({ reason: "test", name: "Tester", max_floor: 1 });
    expect((s.d.equip as Record<string, { b: string }>).main.b).toBe("javelin");
    expect(s.d.stats).toMatchObject({ str: expect.any(Number), dex: expect.any(Number) });
    expect(s.d.skills).toEqual({ jab: 3 });
    expect(s.d).toHaveProperty("res");
    expect(s.d).toHaveProperty("life");
    expect(JSON.stringify(s.d).length).toBeLessThan(8000);
    expect(s.d).not.toHaveProperty("bag");
  });

  it("with no metric hook (tests, simulations) nothing changes and nothing throws", () => {
    const g = new Game({ sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} }, null, 9, { cls: "barbarian", name: "Q" });
    g.goDungeon(1);
    for (const m of g.monsters.slice(0, 4)) priv(g).kill(m);
    g.goTown();
    g.metricSnapshot("x");
    g.metricEnd();
    expect(g.player.kills).toBe(4);
  });
});

describe("opt-in queue (no network)", () => {
  let t = Date.UTC(2026, 10, 29, 12, 0, 0);
  const clock = () => t;
  const advance = (s: number) => { t += s * 1000; };
  let store: Mem;
  const make = () => new Telemetry({ store, ver: "1.9.2", now: clock });
  beforeEach(() => {
    t = new Date(2026, 10, 29, 12, 0, 0).getTime();
    store = new Mem();
    vi.useRealTimers();
  });

  it("v1.11: recording is on by default (part of playing); stopped, nothing is queued and the queue stays empty", () => {
    const tele = make();
    expect(tele.consent).toBeUndefined();
    expect(tele.decided).toBe(false);
    expect(tele.enabled).toBe(true);
    tele.setHero("hx", "barbarian");
    tele.track("death", { hid: "hx" }, {});
    expect(tele.peek().map((e) => e.type)).toEqual(["session_start", "death"]);
    tele.setConsent(false);
    tele.setHero("hx", "barbarian");
    tele.track("death", { hid: "hx" }, {});
    tele.tick();
    tele.visibility(true);
    expect(tele.queued).toBe(0);
    expect(store.getItem(TELE_QUEUE_KEY)).toBe("[]");
  });

  it("turning it on starts a session; events carry version, account, session and hero; they survive a reload", () => {
    const tele = make();
    tele.setConsent(true);
    tele.track("death", { hid: "hx", cls: "amazon", lvl: 12, floor: 7 }, { cause: "x" });
    tele.persist(true);
    const q = tele.peek();
    expect(q.map((e) => e.type)).toEqual(["session_start", "death"]);
    expect(q.every((e) => e.ver === "1.9.2" && !!e.acct && !!e.sess && !!e.id && e.ts === t)).toBe(true);
    expect(q[1]).toMatchObject({ hid: "hx", cls: "amazon", lvl: 12, floor: 7, d: { cause: "x" } });
    expect(new Set(q.map((e) => e.id)).size).toBe(2);
    const tele2 = make(); // "reload"
    expect(tele2.enabled).toBe(true);
    expect(tele2.peek().map((e) => e.id)).toEqual(q.map((e) => e.id));
    expect(tele2.acct).toBe(tele.acct);
    // a quick reload continues the same session: no second session_start
    expect(tele2.peek().filter((e) => e.type === "session_start")).toHaveLength(1);
  });

  it("coming back after a long gap ends the old session (at its last moment) and starts a new one", () => {
    const tele = make();
    tele.setConsent(true);
    tele.setHero("hx", "barbarian");
    tele.activity();
    for (let i = 0; i < 30; i++) { advance(1); tele.tick(); }
    tele.persist(true);
    advance(SESSION_GAP_MS / 1000 + 60);
    const tele2 = make();
    const types = tele2.peek().map((e) => e.type);
    expect(types.filter((x) => x === "session_start")).toHaveLength(2);
    const end = tele2.peek().find((e) => e.type === "session_end")!;
    expect(end.d.inferred).toBe(true);
    expect(end.d.active_s as number).toBeGreaterThanOrEqual(29);
    expect(end.ts).toBeLessThan(t - SESSION_GAP_MS);
  });

  it("play time counts only active, visible time; idle and hidden time do not count", () => {
    const tele = make();
    tele.setConsent(true);
    tele.setHero("hx", "barbarian");
    tele.activity();
    for (let i = 0; i < 60; i++) { advance(1); tele.tick(); tele.activity(); } // 60 s playing
    expect(tele.playToday()).toBe(60);
    expect(tele.playToday("hx")).toBe(60);
    for (let i = 0; i < IDLE_MS / 1000 + 100; i++) { advance(1); tele.tick(); } // walks away
    expect(tele.playToday()).toBeLessThanOrEqual(60 + IDLE_MS / 1000);
    expect(tele.playToday()).toBeGreaterThanOrEqual(60 + IDLE_MS / 1000 - 3);
    const before = tele.playToday();
    tele.activity();
    tele.visibility(true); // app hidden
    for (let i = 0; i < 100; i++) { advance(1); tele.tick(); tele.activity(); }
    expect(tele.playToday()).toBe(before);
    tele.visibility(false);
    advance(1); tele.tick();
    advance(5); tele.activity(); tele.tick();
    expect(tele.playToday()).toBeGreaterThan(before);
  });

  it("play time is kept per hero and per day (account total = all heroes)", () => {
    const tele = make();
    tele.setConsent(true);
    tele.setHero("hA", "barbarian");
    for (let i = 0; i < 40; i++) { advance(1); tele.activity(); tele.tick(); }
    tele.setHero("hB", "amazon");
    for (let i = 0; i < 20; i++) { advance(1); tele.activity(); tele.tick(); }
    expect(tele.playToday("hA")).toBe(40);
    expect(tele.playToday("hB")).toBe(20);
    expect(tele.playToday()).toBe(60);
    // next day
    t = new Date(2026, 10, 30, 0, 0, 5).getTime();
    tele.activity();
    for (let i = 0; i < 10; i++) { advance(1); tele.activity(); tele.tick(); }
    const days = tele.playByDay();
    expect(days.map((d) => d.day)).toEqual(["2026-11-29", "2026-11-30"]);
    expect(days[0].s).toBe(60);
    expect(days[1].s).toBeGreaterThanOrEqual(9);
    // play events: swapping heroes settled hero A's time
    const plays = tele.peek().filter((e) => e.type === "play");
    expect(plays.find((e) => e.hid === "hA")!.d).toMatchObject({ day: "2026-11-29", s: 40 });
  });

  it("a play event goes out every few minutes of play, and a snapshot is due every five", () => {
    const tele = make();
    tele.setConsent(true);
    tele.setHero("hx", "barbarian");
    let snaps = 0;
    for (let i = 0; i < 640; i++) { advance(1); tele.activity(); if (tele.tick()) snaps++; }
    expect(snaps).toBe(2);
    expect(tele.peek().filter((e) => e.type === "play").length).toBeGreaterThanOrEqual(2);
  });

  it("a newer routine snapshot replaces the unsent older one; milestone snapshots all stay", () => {
    const tele = make();
    tele.setConsent(true);
    for (let i = 0; i < 5; i++) tele.track("snapshot", { hid: "hx" }, { reason: "periodic", i });
    tele.track("snapshot", { hid: "hy" }, { reason: "periodic" });
    tele.track("snapshot", { hid: "hx" }, { reason: "level_up" });
    tele.track("snapshot", { hid: "hx" }, { reason: "level_up" });
    const s = tele.peek().filter((e) => e.type === "snapshot");
    expect(s.filter((e) => e.d.reason === "periodic" && e.hid === "hx")).toHaveLength(1);
    expect(s.find((e) => e.d.reason === "periodic" && e.hid === "hx")!.d.i).toBe(4);
    expect(s.filter((e) => e.d.reason === "level_up")).toHaveLength(2);
    expect(s.filter((e) => e.hid === "hy")).toHaveLength(1);
  });

  it("with no sender events just wait; the sender gets small versioned batches, oldest first, and a retry is idempotent", async () => {
    const tele = make();
    tele.setConsent(true);
    for (let i = 0; i < 60; i++) tele.track("kills", { hid: "hx" }, { n: i });
    expect(await tele.flush()).toBe(0);
    expect(tele.queued).toBe(61);
    const seen: Batch[] = [];
    let fail = 1;
    const sender: Sender = {
      schema: TELE_SCHEMA, name: "test",
      async send(b): Promise<SendResult> {
        if (fail-- > 0) return { ok: false, retryMs: 1000 };
        seen.push(b);
        return { ok: true };
      },
    };
    tele.setSender(sender);
    expect(await tele.flush()).toBe(0); // first send fails: nothing lost
    expect(tele.queued).toBe(61);
    expect(await tele.flush()).toBe(0); // still backing off
    advance(2);
    expect(await tele.flush()).toBe(61);
    expect(tele.queued).toBe(0);
    expect(seen.map((b) => b.events.length)).toEqual([BATCH_SIZE, BATCH_SIZE, 11]);
    expect(seen.every((b) => b.schema === TELE_SCHEMA && b.ver === "1.9.2" && b.acct === tele.acct)).toBe(true);
    expect(seen[0].events[0].type).toBe("session_start");
    const ids = seen.flatMap((b) => b.events.map((e) => e.id));
    expect(new Set(ids).size).toBe(61);
  });

  it("a sender for another schema is refused, and a batch the server refuses for good is dropped", async () => {
    const tele = make();
    tele.setConsent(true);
    expect(() => tele.setSender({ schema: 2 as unknown as 1, name: "x", send: async () => ({ ok: true }) })).toThrow();
    tele.setSender({ schema: TELE_SCHEMA, name: "rejects", send: async () => ({ ok: false, drop: true }) });
    await tele.flush();
    expect(tele.queued).toBe(0);
  });

  it("turning it off wipes the queue, the play ledger and the stored copy, and nothing records afterwards", () => {
    const tele = make();
    tele.setConsent(true);
    tele.setHero("hx", "barbarian");
    for (let i = 0; i < 20; i++) { advance(1); tele.activity(); tele.tick(); }
    tele.track("death", { hid: "hx" }, {});
    tele.persist(true);
    expect(JSON.parse(store.getItem(TELE_QUEUE_KEY)!).length).toBeGreaterThan(0);
    tele.setConsent(false);
    expect(tele.queued).toBe(0);
    expect(tele.playToday()).toBe(0);
    expect(JSON.parse(store.getItem(TELE_QUEUE_KEY)!)).toEqual([]);
    expect(JSON.parse(store.getItem(TELE_KEY)!)).toMatchObject({ consent: "off" });
    tele.track("death", { hid: "hx" }, {});
    advance(1); tele.activity(); tele.tick();
    expect(tele.queued).toBe(0);
    expect(make().enabled).toBe(false); // still off after a reload
  });

  it("a queue left behind from before consent was turned off never comes back", () => {
    store.setItem(TELE_QUEUE_KEY, JSON.stringify([{ id: "a-1", ts: 1, type: "death", ver: "1.9.2", acct: "a", sess: "s", d: {} }]));
    store.setItem(TELE_KEY, JSON.stringify({ v: 1, consent: "off", play: {}, dropped: 0 }));
    expect(make().queued).toBe(0);
  });

  it("clear empties the stored stats but keeps consent", () => {
    const tele = make();
    tele.setConsent(true);
    tele.track("death", { hid: "hx" }, {});
    tele.clear();
    expect(tele.queued).toBe(0);
    expect(tele.enabled).toBe(true);
  });

  it("a full queue sheds the least valuable events first and never the deaths", () => {
    const tele = make();
    tele.setConsent(true);
    for (let i = 0; i < 5; i++) tele.track("death", { hid: "hx" }, { i });
    for (let i = 0; i < QUEUE_MAX + 300; i++) tele.track("kills", { hid: "hx" }, { n: 1 });
    expect(tele.queued).toBeLessThanOrEqual(QUEUE_MAX);
    expect(tele.peek().filter((e) => e.type === "death")).toHaveLength(5);
    expect(tele.droppedCount).toBeGreaterThan(0);
  });

  it("a damaged stored queue or ledger is ignored instead of crashing", () => {
    store.setItem(TELE_KEY, "{not json");
    store.setItem(TELE_QUEUE_KEY, "[1,2,{");
    const tele = make();
    expect(tele.consent).toBeUndefined(); // an unreadable setting is "never chosen": on by default, nothing carried over
    expect(tele.queued).toBe(1); // just this session's start
    store.setItem(TELE_KEY, JSON.stringify({ v: 1, consent: "on", acct: "zz", play: { "2026-11-29": { a: "bad" } }, dropped: "?" }));
    store.setItem(TELE_QUEUE_KEY, JSON.stringify([null, { id: 3 }, { id: "ok", ts: 5, type: "play", ver: "1", acct: "zz", sess: "s", d: {} }]));
    const t2 = make();
    const kept = t2.peek().filter((e) => e.type === "play"); // the short v1.9.2 id was swapped for a uuid (it was never sent)
    expect(kept).toHaveLength(1);
    expect(isUuid(kept[0].id)).toBe(true);
    expect(t2.playToday()).toBe(0);
  });

  it("the first-run note shows once, and not at all after a choice", () => {
    const tele = make();
    expect(tele.noticed).toBe(false);
    tele.markNoticed();
    expect(make().noticed).toBe(true);
    const fresh = new Telemetry({ store: new Mem(), ver: "1", now: clock });
    fresh.setConsent(false);
    expect(fresh.noticed).toBe(true);
  });

  it("the module never touches the network", () => {
    expect(teleSrc).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|new Image/);
    const spy = vi.fn(() => { throw new Error("network!"); });
    vi.stubGlobal("fetch", spy);
    const tele = make();
    tele.setConsent(true);
    tele.track("death", { hid: "hx" }, {});
    void tele.flush(true);
    tele.visibility(true);
    expect(spy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
