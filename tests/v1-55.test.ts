// v1.55 (EC-17): enemy durability and the armor rework. Monsters always land; defense absorbs physical damage with
// diminishing returns; no hit is ever capped as a share of life (that would be cheesable); tiers, bosses, tower and
// chargers follow src/balance.ts. The Berserker sims (tests/ec17*.sim.test.ts) check the time-to-kill and burst targets.
import { describe, expect, it } from "vitest";
import { BAL, armorReduction, bossDmgMul, bossHpMul, dmgBend, matchedMlvl } from "../src/balance";
import { MONSTERS } from "../src/data/monsters";
import { mlvlOf, towerFloor } from "../src/data/acts";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID } from "../src/data/skills";
import * as BZ from "../src/data/berserker";
import { Game, type GameEvents, type Monster } from "../src/game";
import swSrc from "../public/sw.js?raw";
import guideSrc from "../src/guide.ts?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const phys = (n: number) => ({ ar: 0, mlvl: 40, dmgMin: n, dmgMax: n, elem: "phys" as const, big: false });
const spawn = (g: Game, kind: keyof typeof MONSTERS, ml: number) => (g as unknown as { spawn: (k: string, ml: number, x: number, y: number, p: number) => Monster }).spawn(kind, ml, 5, 5, 1);

describe("v1.55 release", () => {
  it("version, patch note on top, cache v92", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.55);
    const n = PATCH_NOTES.find((x) => x.version === "1.55")!;
    expect(n).toBeTruthy();
    expect(n.notes.join(" ")).toMatch(/always land/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(92|9[3-9]|\d{3})))/);
  });
});

describe("v1.55 armor: absorbs physical damage, never makes enemies miss", () => {
  it("absorbed share is bounded, rises with defense, has diminishing returns and never reaches immunity", () => {
    const ml = 60;
    let prev = 0;
    let prevStep = Infinity;
    for (const d of [0, 100, 200, 400, 800, 1600, 3200, 6400, 100000]) {
      const r = armorReduction(d, ml);
      expect(r).toBeGreaterThanOrEqual(prev);
      expect(r).toBeLessThan(BAL.armorMax + 1e-9);
      expect(r).toBeLessThan(0.76);
      prev = r;
    }
    // each extra 200 defense adds less than the 200 before it
    for (let d = 0; d < 6000; d += 200) {
      const step = armorReduction(d + 200, ml) - armorReduction(d, ml);
      expect(step).toBeLessThan(prevStep);
      prevStep = step;
    }
    expect(armorReduction(0, ml)).toBe(0);
    // weaker (lower level) enemies are cut more than stronger ones
    expect(armorReduction(500, 20)).toBeGreaterThan(armorReduction(500, 80));
  });
  it("10x the defense never gives more than the cap, 4x is nowhere near immune", () => {
    expect(armorReduction(10000, 90)).toBeLessThanOrEqual(0.75);
    expect(armorReduction(2000, 70)).toBeLessThan(0.6);
  });
  it("physical hits are cut by defense; fire/cold/lightning/poison are cut by resistances only", () => {
    const g = new Game(events, null, 3, { cls: "barbarian", name: "" });
    g.goDungeon(1);
    const lost = (def: number, elem: "phys" | "fire") => {
      const p = g.player;
      p.hp = 1e6;
      const d = { ...g.derived(), def, res: { fire: 0, cold: 0, light: 0, poison: 0 } };
      g.hurtPlayer({ ...phys(1000), elem }, d, true);
      return 1e6 - p.hp;
    };
    expect(lost(0, "phys")).toBeGreaterThan(900);
    expect(lost(3000, "phys")).toBeLessThan(lost(0, "phys") * 0.8);
    expect(lost(3000, "phys")).toBeGreaterThan(lost(0, "phys") * 0.2);
    expect(Math.abs(lost(3000, "fire") - lost(0, "fire"))).toBeLessThan(30);
  });
  it("every attack that reaches you lands: no roll, no Miss, whatever the defense", () => {
    const g = new Game(events, null, 3, { cls: "barbarian", name: "" });
    g.goDungeon(1);
    const p = g.player;
    for (let i = 0; i < 300; i++) {
      p.hp = 1000;
      const d = { ...g.derived(), def: 1e6 };
      g.hurtPlayer({ ...phys(50), ar: 0 }, d, true);
      expect(p.hp, `hit ${i}`).toBeLessThan(1000);
    }
    expect(g.floaters.some((f) => f.text === "Miss")).toBe(false);
  });
  it("there is no cap on a hit as a share of life: a big enough hit still kills", () => {
    const g = new Game(events, null, 3, { cls: "barbarian", name: "" });
    g.goDungeon(1);
    const d = g.derived();
    g.player.hp = d.maxHp;
    g.hurtPlayer(phys(d.maxHp * 10), d, true);
    expect(g.player.dead || g.player.hp <= 0).toBe(true);
  });
  it("the character sheet stat and the Item Guide explain it", () => {
    const g = new Game(events, null, 3, { cls: "barbarian", name: "" });
    g.goDungeon(1);
    expect(g.derived().armorPct).toBe(Math.round(100 * armorReduction(g.derived().def, matchedMlvl(g.player.level))));
    expect(guideSrc).toMatch(/never makes enemies miss/);
    expect(SKILL_BY_ID.taunt.effect!(5)).not.toMatch(/attack rating/i);
  });
});

describe("v1.55 damage curve, tiers, bosses, tower, chargers", () => {
  it("the damage bend is below 1 (monsters always land), never rises with depth and stays above half", () => {
    expect(dmgBend(1)).toBe(BAL.dmgKnots[0][1]);
    expect(dmgBend(1)).toBeLessThan(1);
    let prev = dmgBend(1);
    for (let f = 1; f <= 160; f++) {
      expect(dmgBend(f)).toBeLessThanOrEqual(prev + 1e-9);
      expect(dmgBend(f)).toBeGreaterThan(0.5);
      prev = dmgBend(f);
    }
  });
  it("champions and uniques have BAL life (x normal), bosses scale with monster level", () => {
    const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
    g.goDungeon(30);
    const a = spawn(g, "husk", 30);
    const b = spawn(g, "husk", 30);
    g.makeElite(b, 1, [], "");
    expect(b.maxHp / a.maxHp).toBeCloseTo(BAL.champHp, 1);
    const c = spawn(g, "husk", 30);
    g.makeElite(c, 2, [], "Uniq");
    expect(c.maxHp / a.maxHp).toBeCloseTo(BAL.uniqueHp, 1);
    expect(BAL.champHp).toBeGreaterThan(2.5);
    expect(BAL.uniqueHp).toBeGreaterThan(4);
    for (let m = 1; m < 89; m++) expect(bossHpMul(m + 1)).toBeGreaterThanOrEqual(bossHpMul(m) - 1e-9);
    expect(bossHpMul(89)).toBeGreaterThan(bossHpMul(26));
    expect(bossDmgMul(89)).toBeLessThanOrEqual(1);
  });
  it("tower: hits stop growing past the level cap (life keeps climbing)", () => {
    const at = (n: number) => {
      const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
      g.goDungeon(towerFloor(n));
      const m = spawn(g, "husk", mlvlOf(towerFloor(n)));
      return { hit: m.dmgMax, hp: m.maxHp };
    };
    const a = at(30);
    const b = at(60);
    expect(mlvlOf(towerFloor(30))).toBeGreaterThan(BAL.dmgMlCap);
    expect(b.hit).toBeGreaterThan(a.hit); // v1.74: pit damage grows x1.012 a pit level
    expect(b.hit).toBeLessThan(a.hit * 1.6);
    expect(b.hp).toBeGreaterThan(a.hp * 2);
  });
  it("a charger's charge is no stronger than its hit, and nothing charges in the first seconds on a floor", () => {
    expect(BAL.charge).toBe(1);
    expect(BAL.graceS).toBeGreaterThanOrEqual(3);
    const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
    g.goDungeon(10);
    expect(g.graceUntil).toBeGreaterThanOrEqual(g.time + BAL.graceS - 0.01);
    expect(gameSrc).toMatch(/this\.time >= this\.graceUntil/);
  });
  it("elites and champions give more XP and better drops than before, and there are more champion packs", () => {
    expect(BAL.champXp).toBeGreaterThan(3);
    expect(BAL.uniqueXp).toBeGreaterThan(5);
    expect(BAL.champDrop).toBeGreaterThan(0.25);
    expect(BAL.uniqueDrop).toBeGreaterThan(0.5);
    expect(BAL.champPackAdd).toBeGreaterThan(0);
  });
});

describe("v1.55 single-target picks beat the sweep on elites", () => {
  it("Savage Frenzy and Hammer of the Ancients carry the new numbers", () => {
    expect(BZ.savagePct(20)).toBeCloseTo(BAL.savageBase + BAL.savageGrow * 19);
    expect(BZ.savagePct(20) * 5).toBeGreaterThan(60); // +60%+ damage at full stacks
    expect(BZ.hammerVsElite()).toBe(BAL.hammerElite);
    expect(SKILL_BY_ID.bzk_hammer.effect!(5)).toMatch(/champions, uniques and bosses/);
    expect(gameSrc).toMatch(/vsElite: BZ\.hammerVsElite\(\)/);
  });
});
