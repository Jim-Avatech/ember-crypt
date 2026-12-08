// v1.16: Plague Javelin pierces (the shared Pierce chance, like Poison Javelin and the arrows) and makes its poison cloud at
// EVERY monster it hits. The clouds of one throw share an id, so a monster standing in several of them is poisoned once by
// that throw (the entry refreshes) and a pierce line cannot multiply the damage. Damage constants are unchanged.
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { plagueDps, pierceChance } from "../src/data/skills";
import { Game, type GameEvents, type Monster, PIERCING_SKILLS, RESPEC_FREE, SAVE_VERSION } from "../src/game";
import { javSim } from "./javSim";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const press = (on: boolean) => ({ mx: 0, my: 0, mag: 0, attack: false, skills: [on, false, false] });
afterEach(() => vi.restoreAllMocks());

describe("v1.16 release", () => {
  it("version, patch note on top, cache v54+, free respec kept, save shape untouched, damage constants unchanged", () => {
    expect(GAME_VERSION).toMatch(/^1\.(1[6-9]|[2-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.16")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/Plague Javelin/);
    expect(txt).toMatch(/pierce/i);
    expect(txt).not.toMatch(/invite|key|secret/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(54|5[5-9]|[6-9][0-9])))/);
    expect(RESPEC_FREE).toBe(true);
    expect(SAVE_VERSION).toBe(8);
    expect([1, 5, 10, 20].map(plagueDps)).toEqual([20, 46, 79, 144]); // as in v1.15
  });
  it("Plague Javelin uses the shared pierce set and chance, with no class check", () => {
    expect(PIERCING_SKILLS.has("plague_javelin")).toBe(true);
    expect(PIERCING_SKILLS.has("poison_javelin")).toBe(true);
    expect(gameSrc).not.toMatch(/plague_javelin[^\n]*cls ===/);
  });
});

/** an Amazon (hero 40, javelin) with N harmless, unkillable monsters in a line `gap` tiles apart, 5 tiles in front of her */
function line(n: number, gap: number, pierceLvl: number) {
  const g = new Game(events, null, 11, { cls: "amazon", name: "" });
  const p = g.player;
  p.level = 40; p.base.dex = 200; p.base.str = 100;
  p.equip = { main: makeItem("javelin", 40) };
  g.goDungeon(1);
  p.skills = { plague_javelin: 10, ...(pierceLvl ? { pierce: pierceLvl } : {}) };
  p.slots = ["plague_javelin", "", ""];
  const R = [...g.level.rooms].sort((a, b) => b.w * b.h - a.w * a.h)[0];
  const proto = g.monsters.find((m) => m.def.rank === "normal" && !m.elite)!;
  const ms: Monster[] = Array.from({ length: n }, (_, i) => {
    const m = { ...proto, id: 9e6 + i, fuse: -1, x: R.cx + 0.5 + i * gap, y: R.cy + 0.5, state: "chase", hp: 1e9, maxHp: 1e9, kx: 0, ky: 0, frozenT: 0, chillT: 0, stunT: 0 } as Monster;
    m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0 } as Monster["def"];
    return m;
  });
  g.monsters = ms; g.allies = []; g.projectiles = []; g.patches = [];
  const px = ms[0].x - 5;
  const step = (on: boolean) => { p.mana = 999; p.hp = 1e6; p.x = px; p.y = ms[0].y; p.moveTarget = null; p.equip.main!.qty = 1e6; g.update(1 / 60, press(on)); ms.forEach((m) => { if (m.hp < 5e8) m.hp = 1e9; }); };
  /** one throw: hold until a javelin is in the air, release, fly it out */
  const throwOnce = () => {
    for (let i = 0; i < 300 && !g.projectiles.length; i++) step(true);
    for (let i = 0; i < 300 && g.projectiles.length; i++) step(false);
  };
  return { g, ms, step, throwOnce };
}

describe("Plague Javelin pierces and clouds every monster it hits", () => {
  it("with Pierce (forced to proc): one cloud per monster hit, all of one throw's clouds share an id", () => {
    vi.spyOn(Math, "random").mockReturnValue(0); // every chance() succeeds
    const { g, ms, throwOnce } = line(3, 2.4, 10);
    throwOnce();
    const clouds = g.patches.filter((p) => p.elem === "poison");
    expect(clouds.length, "a cloud at each of the three monsters").toBe(3);
    expect(new Set(clouds.map((c) => c.id)).size, "one id for the whole throw").toBe(1);
    expect(clouds.map((c) => c.x).sort((a, b) => a - b).every((x, i, a) => i === 0 || x > a[i - 1] + 1)).toBe(true);
    for (const c of clouds) expect(ms.some((m) => Math.hypot(m.x - c.x, m.y - c.y) < 1.5)).toBe(true);
  });
  it("without a Pierce proc it stops at the first monster and makes one cloud, as before", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.999); // no chance() succeeds (hits still land: 0.999 is not a miss roll for this hero)
    const { g, throwOnce } = line(3, 2.4, 0);
    throwOnce();
    expect(g.patches.filter((p) => p.elem === "poison").length).toBeLessThanOrEqual(1);
  });
  it("overlapping clouds of one throw do not multiply: each monster holds ONE poison entry, at one cloud's rate", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { g, ms, step, throwOnce } = line(4, 1.0, 10); // 1 tile apart: every monster sits inside three or four clouds
    throwOnce();
    for (let i = 0; i < 20; i++) step(false);
    const one = (m: Monster) => m.poisons!.filter((e) => e.key < 0);
    for (const m of ms) {
      expect(one(m).length, "a single refreshed entry per throw").toBe(1);
      expect(m.poisons!.length).toBe(1);
    }
    const rates = new Set(ms.map((m) => one(m)[0].dps));
    expect(rates.size, "the same rate everywhere").toBe(1);
    // the damage a monster in the middle of the pile takes equals what it takes in a lone cloud
    const lone = line(1, 1, 0);
    vi.spyOn(Math, "random").mockReturnValue(0);
    lone.throwOnce();
    for (let i = 0; i < 20; i++) lone.step(false);
    expect(one(ms[1])[0].dps).toBeCloseTo(lone.ms[0].poisons!.filter((e) => e.key < 0)[0].dps, 6);
    const dmg = (x: { g: Game; ms: Monster[]; step: (o: boolean) => void }, m: Monster) => { const h0 = 1e9; let t = 0; for (let i = 0; i < 60 * 5; i++) { const b = m.hp; x.step(false); t += Math.max(0, b - m.hp); } return t + (h0 - m.hp) * 0; };
    expect(dmg({ g, ms, step }, ms[1])).toBeLessThan(dmg(lone, lone.ms[0]) * 1.2 + 1);
  });
  it("two separate throws still stack (as in v1.15)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { ms, throwOnce } = line(1, 1, 0);
    throwOnce();
    throwOnce();
    expect(ms[0].poisons!.filter((e) => e.key < 0).length).toBe(2);
  });
});

describe("Plague Javelin against Lightning Bolt, a pack walking at the hero (real game loop)", () => {
  const plague = (hero: number, l: number, pack: number, pierce: number) => javSim("plague_javelin", hero, l, pack, 12, 11, true, pierce).dps;
  for (const [hero, l] of [[60, 20], [30, 10]] as const) {
    it(`hero ${hero}, skill level ${l}: one target unchanged by Pierce, a pack gains from it but not absurdly`, () => {
      const bolt5 = javSim("lightning_bolt", hero, l, 5, 12, 11, true).dps;
      const none1 = plague(hero, l, 1, 0), p1 = plague(hero, l, 1, 20);
      const none5 = plague(hero, l, 5, 0), p5 = plague(hero, l, 5, 20);
      expect(p1 / none1).toBeGreaterThan(0.92);
      expect(p1 / none1).toBeLessThan(1.08);
      expect(p5 / none5, "a pack gains with Pierce").toBeGreaterThan(1.1);
      expect(p5 / none5, "but nowhere near a multiple").toBeLessThan(1.6);
      expect(p5 / bolt5).toBeLessThan(2.0);
      expect(pierceChance(20)).toBe(79);
    });
  }
});
