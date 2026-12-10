// v1.67: two Wildlance bugs fixed so the skills hit as their text says (Spearfield, Fallout). Nothing else changes.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import * as WL from "../src/data/wildlance";
import { Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import { generateTown } from "../src/map";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const ALL = { wl_jab: 10, wl_sweep: 10, wl_skewer: 10, wl_fall: 10, wl_nova: 10, wl_lance: 10, wl_ward: 10, wl_tempo: 10, wl_mark: 10, wl_tempest: 10, wl_sky: 10, wl_conv: 10 };
type Fx = { k: string; pct: number; mult: number; tick?: number; life: number };
const fx = (g: Game) => (g as unknown as { wlFx: Fx[] }).wlFx;

function arena() {
  const g = new Game(events, null, 67, { cls: "wildlance", name: "Kaya" });
  const p = g.player;
  p.level = 40;
  p.base = { str: 90, dex: 90, vit: 60, ene: 10 };
  p.skills = { ...ALL };
  p.equip = { main: makeItem("spear", 24), chest: makeItem("armor", 10) };
  p.skillPoints = 80;
  g.goTown(true);
  g.goDungeon(1);
  g.monsters.length = 0;
  g.level = generateTown();
  const free = (x: number, y: number) => {
    for (let dx = -4; dx <= 4; dx += 0.5) for (let dy = -4; dy <= 4; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  outer: for (let y = 5; y < g.level.h - 5; y++) for (let x = 5; x < g.level.w - 5; x++) if (free(x + 0.5, y + 0.5)) { p.x = x + 0.5; p.y = y + 0.5; break outer; }
  return g;
}
function place(g: Game, x: number, y: number) {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn("zombie", 10, x, y, 99);
  m.hp = m.maxHp = 1e7;
  m.defense = 0;
  m.dmgMin = m.dmgMax = 0;
  m.state = "chase";
  return m;
}
function learn(g: Game, skill: string, mod: string) { g.player.skillPoints = 20; expect(g.learnMod(skill, mod)).toBe(true); }
/** every playerHit the game makes, with its options */
function spyHits(g: Game) {
  const calls: { dmgPct?: number; mult?: number }[] = [];
  const host = g as unknown as { playerHit: (m: Monster, h: unknown, o: { dmgPct?: number; mult?: number }) => boolean };
  const orig = host.playerHit.bind(g);
  host.playerHit = (m, h, o) => { calls.push({ dmgPct: o?.dmgPct, mult: o?.mult }); return orig(m, h, o); };
  return calls;
}

describe("v1.67 release", () => {
  it("version 1.67 or newer, a dated plain patch note, cache v104 or newer, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.67);
    const n = PATCH_NOTES.find((x) => x.version === "1.67")!;
    expect(n.date).toBe("2026-12-09");
    const t = n.notes.join(" ");
    expect(t).toMatch(/Spearfield/);
    expect(t).toMatch(/Fallout/);
    expect(t).toMatch(/harder than (their|its) text|harder than listed/i);
    expect(t).toMatch(/saves are safe/i);
    expect(n.notes.length).toBeLessThanOrEqual(5);
    expect(Number(swSrc.match(/ember-crypt-shell-v(\d+)/)![1])).toBeGreaterThanOrEqual(104);
    expect(SAVE_VERSION).toBe(8);
  });
  it("patch notes stay newest first", () => {
    const v = PATCH_NOTES.map((n) => Number(n.version));
    expect(v).toEqual([...v].sort((a, b) => b - a));
  });
});

describe("v1.67 Spearfield matches its text", () => {
  it("each pulse is the listed % of a weapon hit (not a full hit plus that %)", () => {
    const g = arena();
    learn(g, "wl_nova", "wl_nova_field");
    const p = g.player;
    place(g, p.x + 1.5, p.y);
    p.resource = 40;
    expect(g.castSkill("wl_nova", g.derived())).toBe(true);
    tick(g, 0.6);
    const calls = spyHits(g);
    tick(g, 2);
    const pct = WL.fieldPct(g.modLevel("wl_nova"));
    expect(calls.length).toBeGreaterThanOrEqual(3);
    for (const c of calls) {
      expect(c.dmgPct ?? 0).toBe(0);
      expect(c.mult).toBeCloseTo(pct / 100, 6);
    }
  });
  it("fields don't stack past the cap (1 in v1.67, FIELD_MAX from v1.69)", () => {
    const g = arena();
    learn(g, "wl_nova", "wl_nova_field");
    const p = g.player;
    place(g, p.x + 1.5, p.y);
    for (let i = 0; i < 3; i++) {
      p.resource = 40;
      p.action = null;
      expect(g.castSkill("wl_nova", g.derived())).toBe(true);
      tick(g, 0.7);
    }
    // v1.69 allows FIELD_MAX (2) fields at once; still no endless stacking
    expect(fx(g).filter((f) => f.k === "field").length).toBe(WL.FIELD_MAX);
  });
});

describe("v1.67 Fallout matches its text", () => {
  it("the listed % of the hit per second: two ticks a second at half that share each", () => {
    const g = arena();
    learn(g, "wl_fall", "wl_fall_fallout");
    const p = g.player;
    place(g, p.x + 3, p.y);
    p.resource = 40;
    expect(g.castSkill("wl_fall", g.derived())).toBe(true);
    let f: Fx | undefined;
    for (let i = 0; i < 120 && !f; i++) { tick(g, 1 / 60); f = fx(g).find((x) => x.k === "fallout"); }
    expect(f).toBeTruthy();
    const per = WL.falloutPct(g.modLevel("wl_fall")) / 100;
    expect(f!.tick).toBe(0.5);
    expect(f!.mult).toBeCloseTo(per / 2, 6);
    expect(f!.life).toBe(WL.FALLOUT_T);
  });
  it("Skybreak's beam keeps its per-tick share (its text is per 0.5 s)", () => {
    const g = arena();
    const p = g.player;
    place(g, p.x + 3, p.y);
    p.resource = 0;
    expect(g.castSkill("wl_sky", g.derived())).toBe(true);
    let f: Fx | undefined;
    for (let i = 0; i < 120 && !f; i++) { tick(g, 1 / 60); f = fx(g).find((x) => x.k === "beam"); }
    expect(f).toBeTruthy();
    expect(f!.mult).toBeCloseTo(WL.SKY_BEAM_PCT / 100, 6);
  });
});
