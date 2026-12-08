// v1.15: Poison Javelin and Plague Javelin brought up to the lightning line. Poison is now a real damage over time on the
// monster (it follows it); Poison Javelin poisons what it hits and puffs gas where it lands. Measured through the real game
// loop (tests/javSim.ts): at equal hero and skill level Poison Javelin is within ~15-25% of Lightning Bolt on one target and
// ~75% on a pack; Plague Javelin is at least Bolt on one target and beats it on a pack. Fury/Strike are untouched.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID, lightningBoltDmg, plagueDps, poisonJavDps } from "../src/data/skills";
import { Game, type GameEvents, type Monster, POISON_JAV_DUR, POISON_LINGER, POISON_STACKS, POISON_TICK, PJ_BURST_MUL, PJ_TRAIL_MUL, RESPEC_FREE, SAVE_VERSION } from "../src/game";
import { javSim } from "./javSim";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const press = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

describe("v1.15 release", () => {
  it("version, patch note on top, cache v53+, free respec kept, save shape untouched", () => {
    expect(GAME_VERSION).toMatch(/^1\.(1[5-9]|[2-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.15")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/Poison Javelin/);
    expect(txt).toMatch(/Plague Javelin/);
    expect(txt).not.toMatch(/invite|key|secret/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(53|5[4-9]|[6-9][0-9])))/);
    expect(RESPEC_FREE).toBe(true);
    expect(SAVE_VERSION).toBe(8);
  });
  it("monsters' poison is transient: nothing about it reaches a save", () => {
    const g = new Game(events, null, 3, { cls: "amazon", name: "" });
    g.goDungeon(1);
    (g.monsters[0] as Monster).poisons = [{ key: 1, t: 2, dps: 5 }];
    expect(JSON.stringify(g.toSave())).not.toMatch(/poisons|poisonTick/);
  });
});

describe("the numbers", () => {
  it("constants", () => {
    expect([POISON_JAV_DUR, POISON_LINGER, POISON_TICK, POISON_STACKS, PJ_TRAIL_MUL, PJ_BURST_MUL]).toEqual([4, 1.5, 0.5, 12, 0.5, 0.5]);
    expect([1, 5, 10, 20].map(poisonJavDps)).toEqual([16, 40, 70, 130]);
    expect([1, 5, 10, 20].map(plagueDps)).toEqual([20, 46, 79, 144]);
    expect(lightningBoltDmg(20)).toBe(680); // the lightning line is untouched
  });
  it("skill text says what it does", () => {
    expect(SKILL_BY_ID.poison_javelin.effect!(10)).toMatch(/70% of your hit per second for 4s/);
    expect(SKILL_BY_ID.plague_javelin.effect!(10)).toMatch(/79% .* 3s/);
  });
});

/** an Amazon at hero level 40 with a javelin, facing a harmless, unkillable, stationary monster */
function arena(skill: string, lvl: number) {
  const g = new Game(events, null, 11, { cls: "amazon", name: "" });
  const p = g.player;
  p.level = 40;
  p.base.dex = 200; p.base.str = 100;
  p.equip = { main: makeItem("javelin", 40) };
  g.goDungeon(1);
  p.skills = { [skill]: lvl };
  p.slots = [skill, "", ""];
  const R = [...g.level.rooms].sort((a, b) => b.w * b.h - a.w * a.h)[0];
  const proto = g.monsters.find((m) => m.def.rank === "normal" && !m.elite)!;
  const m = { ...proto, id: 9e6, fuse: -1, x: R.cx + 0.5, y: R.cy + 0.5, state: "chase", hp: 1e9, maxHp: 1e9, kx: 0, ky: 0, frozenT: 0, chillT: 0, stunT: 0 } as Monster;
  m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0 } as Monster["def"];
  g.monsters = [m];
  g.allies = []; g.projectiles = []; g.patches = [];
  p.x = m.x - 5; p.y = m.y;
  const run = (secs: number, hold: boolean, keepHp = true) => {
    for (let i = 0; i < secs * 60; i++) {
      p.mana = 999; p.hp = 1e6; p.moveTarget = null; p.equip.main!.qty = 1e6; p.x = m.x - 5; p.y = m.y;
      press.skills[0] = hold;
      g.update(1 / 60, press);
      if (keepHp && m.hp < 5e8) m.hp = 1e9;
    }
  };
  return { g, m, run };
}

describe("poison is a real damage over time", () => {
  it("Poison Javelin poisons the monster it hits, and it keeps burning after the javelin is long gone", () => {
    const { m, run } = arena("poison_javelin", 10);
    run(0.6, true);
    run(0.01, false);
    expect(m.poisons?.length ?? 0).toBeGreaterThan(0);
    const before = m.hp;
    run(1.0, false, false);
    expect(before - m.hp, "still taking damage with nothing in flight").toBeGreaterThan(0);
  });
  it("casts stack, up to POISON_STACKS, and a poison wears off after its duration", () => {
    const { m, run } = arena("poison_javelin", 10);
    run(2.2, true);
    const n = m.poisons!.length;
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThanOrEqual(POISON_STACKS);
    run(POISON_JAV_DUR + 3, false);
    expect(m.poisons?.length ?? 0).toBe(0);
  });
  it("a cloud refreshes its own poison (it does not stack on itself) and the poison lingers after the monster leaves it", () => {
    const { g, m, run } = arena("plague_javelin", 5);
    for (let i = 0; i < 300 && !g.patches.length; i++) run(1 / 60, true); // one cast, until its cloud lands
    run(1 / 60, false);
    run(0.6, false);
    const clouds = g.patches.length; // one cloud per cast
    expect(clouds).toBeGreaterThan(0);
    const cloudPoison = () => m.poisons!.filter((e) => e.key < 0);
    expect(cloudPoison().length).toBe(clouds);
    run(1.0, false);
    expect(cloudPoison().length, "each cloud keeps ONE entry however long the monster stands in it").toBe(g.patches.length);
    // walk away from the cloud: the poison stays for POISON_LINGER, then ends
    g.patches = [];
    const left = m.hp;
    run(1.0, false, false);
    expect(left - m.hp).toBeGreaterThan(0);
    run(POISON_LINGER + 2, false);
    expect(m.poisons?.length ?? 0).toBe(0);
  });
  it("it scales with the skill level, including +skills from gear (same skillLevel() for every class)", () => {
    const dmg = (lvl: number) => { const { m, run } = arena("poison_javelin", lvl); run(6, true, false); return 1e9 - m.hp; };
    expect(dmg(10)).toBeGreaterThan(dmg(2) * 1.5);
    expect(gameSrc).toMatch(/poisonJavDps\(lvl\)/);
    expect(gameSrc).not.toMatch(/cls === "amazon"[^\n]*poisonOn/);
  });
});

describe("poison against lightning at equal investment (real game loop, a pack walking at the hero)", () => {
  const dps = (s: Parameters<typeof javSim>[0], hero: number, l: number, pack: number) => javSim(s, hero, l, pack, 12, 11, true).dps;
  for (const [hero, l] of [[60, 10], [60, 20], [30, 10]] as const) {
    it(`hero ${hero}, skill level ${l}`, () => {
      const bolt1 = dps("lightning_bolt", hero, l, 1);
      const bolt5 = dps("lightning_bolt", hero, l, 5);
      const pj1 = dps("poison_javelin", hero, l, 1);
      const pj5 = dps("poison_javelin", hero, l, 5);
      const pl1 = dps("plague_javelin", hero, l, 1);
      const pl5 = dps("plague_javelin", hero, l, 5);
      expect(pj1 / bolt1, "Poison Javelin, one target").toBeGreaterThan(0.75);
      expect(pj1 / bolt1).toBeLessThan(1.25);
      expect(pj5 / bolt5, "Poison Javelin, a pack").toBeGreaterThan(0.6);
      expect(pl1 / bolt1, "Plague Javelin, one target").toBeGreaterThan(0.9);
      expect(pl1 / bolt1).toBeLessThan(1.4);
      expect(pl5 / bolt5, "Plague Javelin, a pack").toBeGreaterThan(1.0);
      expect(pl5 / bolt5).toBeLessThan(1.8);
    });
  }
});
