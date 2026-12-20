// v1.12: the early game is about half as hard and the climb to the same benchmark (floor 60 and all of Act IV) is steeper.
// Generic rules for every class: monster life, monster damage (elites build on it), boss hits, all from the floor.
import { describe, expect, it } from "vitest";
import { mlvlOf } from "../src/data/acts";
import { BAL, bossDmgMul } from "../src/balance";
import { SANCTUM_FLOOR, towerFloor } from "../src/data/acts";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import type { HeroClass } from "../src/data/skills";
import {
  ACT5_DMG, ACT5_HP, BIG_BOSS_HIT, BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_END, CURVE_HP0, CURVE_HP_POW, ELITE_DMG_EARLY, ELITE_DMG_OLD, Game, type GameEvents, type Monster,
  RESPEC_FREE, SAVE_VERSION, TOWER_DMG_GROWTH, TOWER_HP_GROWTH, bossEase, bossHitShare, curveDmg, curveHp, eliteDmgMul, heroLifeRef, postDmg, postHp, slamWarn,
} from "../src/game";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
// what v1.7.3 - v1.11 used (the "right now" this release halves)
const OLD = {
  hp: (f: number) => (f >= 60 ? 1 : 0.8 + 0.2 * (Math.max(1, f) - 1) / 59),
  dmg: (f: number) => (f >= 60 ? 1 : 0.65 + 0.35 * Math.pow((Math.max(1, f) - 1) / 59, 1.6)),
  ease: (f: number) => 0.45 + 0.55 * Math.max(0, Math.min(1, (f - 20) / 40)),
};
const CLASSES: HeroClass[] = ["barbarian", "amazon", "sorceress"];

describe("v1.12 release", () => {
  it("version, patch note on top, cache v50+, free respec and the save shape untouched", () => {
    expect(GAME_VERSION).toMatch(/^1\.(1[2-9]|[2-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.12")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/half/);
    expect(txt).not.toMatch(/invite|key|secret/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(50|[5-9][1-9]|[6-9]0)))/);
    expect(RESPEC_FREE).toBe(true);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("the start (v1.12 halved v1.7.3's; v1.14 raised it 10%: life 0.44, damage 0.3575, boss share 0.35)", () => {
  it("constants", () => {
    expect([CURVE_HP0, CURVE_HP_POW, CURVE_DMG0, CURVE_DMG_POW, BOSS_EASE0, CURVE_END]).toEqual([0.44, 1.3, 0.3575, 1.6, 0.35, 60]);
  });
  it("floor 1 against v1.7.3: life and damage 55% (v1.14), boss share 78%; elites follow, they multiply the monster's hit", () => {
    expect(curveHp(1) / OLD.hp(1)).toBeCloseTo(0.55, 5);
    expect(curveDmg(1) / OLD.dmg(1)).toBeCloseTo(0.55, 5);
    expect(bossEase(1) / OLD.ease(1)).toBeCloseTo(0.35 / 0.45, 5);
    // a strong unique's hit = monster damage x elite multiplier: 55% of v1.7.3's on floor 1
    expect((curveDmg(1) * eliteDmgMul(2, true, 1)) / (OLD.dmg(1) * eliteDmgMul(2, true, 1))).toBeCloseTo(0.55, 5);
    expect(ELITE_DMG_EARLY).toEqual(BAL.eliteDmg.early); // v1.55: 1.1 / 1.0 / 1.1 (were 1.2 / 1.1 / 1.15)
  });
  it("all of Act I is eased: the boss share stays flat at half through floor 20", () => {
    for (let f = 1; f <= 20; f++) expect(bossEase(f)).toBe(BOSS_EASE0);
    for (let f = 1; f <= 20; f++) expect(curveHp(f) / OLD.hp(f)).toBeLessThan(0.7);
    for (let f = 1; f <= 20; f++) expect(curveDmg(f) / OLD.dmg(f)).toBeLessThan(0.7);
  });
  it("never trivial: monsters still hit for at least 1 and a floor-1 boss slam is a real hit", () => {
    for (const cls of CLASSES) {
      const g = new Game(events, null, 11, { cls, name: "" });
      g.goDungeon(1);
      const hp = g.derived().maxHp;
      const b = g.boss as Monster;
      expect(b.dmgMax).toBeGreaterThanOrEqual(4);
      expect((b.dmgMax * 1.6 + 1) / hp).toBeGreaterThan(0.1); // slam: at least 10% of a fresh hero's life
      for (const m of g.monsters) expect(m.dmgMin).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("the climb: monotonic, convex, steeper, and eased most at the start", () => {
  it("life, damage and boss share rise every floor (the boss share is flat through Act I)", () => {
    for (let f = 2; f <= 60; f++) {
      expect(curveHp(f)).toBeGreaterThan(curveHp(f - 1));
      expect(curveDmg(f)).toBeGreaterThan(curveDmg(f - 1));
      expect(bossEase(f)).toBeGreaterThanOrEqual(bossEase(f - 1));
      if (f > 20) expect(bossEase(f)).toBeGreaterThan(bossEase(f - 1));
    }
  });
  it("life and damage are convex (each step is at least as big as the one before)", () => {
    for (let f = 3; f <= 60; f++) {
      expect(curveHp(f) - curveHp(f - 1)).toBeGreaterThanOrEqual(curveHp(f - 1) - curveHp(f - 2) - 1e-12);
      expect(curveDmg(f) - curveDmg(f - 1)).toBeGreaterThanOrEqual(curveDmg(f - 1) - curveDmg(f - 2) - 1e-12);
    }
  });
  it("it is never harder than before on the way up, and the reduction fades toward floor 60 (steeper, not just lower)", () => {
    for (let f = 1; f < 60; f++) {
      expect(curveHp(f)).toBeLessThan(OLD.hp(f));
      expect(curveDmg(f)).toBeLessThan(OLD.dmg(f));
      expect(bossEase(f)).toBeLessThanOrEqual(OLD.ease(f) + 1e-12);
    }
    for (let f = 2; f <= 59; f++) {
      expect(curveHp(f) / OLD.hp(f)).toBeGreaterThanOrEqual(curveHp(f - 1) / OLD.hp(f - 1) - 1e-12);
      expect(curveDmg(f) / OLD.dmg(f)).toBeGreaterThanOrEqual(curveDmg(f - 1) / OLD.dmg(f - 1) - 1e-12);
    }
    // the climb from floor 1 to 60 is 0.56 for life (v1.7.3: 0.2) and 0.6425 for damage (v1.7.3: 0.35)
    expect(1 - curveHp(1)).toBeCloseTo(0.56);
    expect(1 - curveDmg(1)).toBeCloseTo(0.6425);
    // by floor 40 life and damage are still within ~20% of before (the mid acts are eased less than the start)
    expect(curveHp(40) / OLD.hp(40)).toBeGreaterThan(0.78);
    expect(curveDmg(40) / OLD.dmg(40)).toBeGreaterThan(0.78);
  });
});

describe("the benchmark is exactly what it was: floor 60, Act IV, Act V, the Sanctum and the Tower", () => {
  it("parity at 60 and through Act IV (61-80): life, damage, boss share and elites are exactly the old values", () => {
    for (const f of [60, 61, 65, 70, 75, 80]) {
      expect([curveHp(f), curveDmg(f), bossEase(f)]).toEqual([1, 1, 1]);
      expect(heroLifeRef(f)).toBeGreaterThan(0);
      expect(eliteDmgMul(2, true, f)).toBeCloseTo(ELITE_DMG_OLD.unique * ELITE_DMG_OLD.strong);
      expect(eliteDmgMul(1, false, f)).toBeCloseTo(ELITE_DMG_OLD.champion);
      expect(slamWarn(f)).toBeCloseTo(0.8);
    }
    // v1.55: the benchmark share is now scaled by bossDmgMul(monster level): bosses always land, so each hit is a bit smaller
    expect(bossHitShare(60)).toBeCloseTo(0.38 * bossDmgMul(mlvlOf(60)));
    expect(bossHitShare(80)).toBeCloseTo(0.38 * bossDmgMul(mlvlOf(80)));
    expect(bossHitShare(61)).toBeCloseTo(0.3 * bossDmgMul(mlvlOf(61)));
  });
  it("Act V, the Sanctum and the Tower: multipliers unchanged", () => {
    expect(ACT5_HP).toEqual([1.15, 1.35]);
    expect(ACT5_DMG).toEqual([1, 1]); // v1.55: Act V no longer adds damage (it adds life); the hit curve is dmgBend
    expect(curveHp(81)).toBeCloseTo(1.15);
    expect(curveHp(100)).toBeCloseTo(1.35);
    expect(curveDmg(81)).toBeCloseTo(1);
    expect(curveDmg(100)).toBeCloseTo(1);
    expect(curveHp(SANCTUM_FLOOR)).toBeCloseTo(1.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
    expect(TOWER_DMG_GROWTH).toBe(1.008); // v1.74: pit damage grows x1.008 per pit level (v1.55-v1.73: flat)
    for (const n of [1, 10, 50]) {
      expect(curveHp(towerFloor(n))).toBeCloseTo(1.35 * 1.055 ** n);
      expect(curveDmg(towerFloor(n))).toBeCloseTo(1.008 ** n);
      expect(curveHp(towerFloor(n))).toBeCloseTo(postHp(towerFloor(n)));
      expect(curveDmg(towerFloor(n))).toBeCloseTo(postDmg(towerFloor(n)));
    }
    expect(bossHitShare(SANCTUM_FLOOR)).toBeCloseTo(0.38 * bossDmgMul(mlvlOf(SANCTUM_FLOOR)) * BIG_BOSS_HIT);
  });
});

describe("generic for every class", () => {
  it("boss damage is fixed per floor whoever the hero is", () => {
    for (const f of [1, 10, 20, 40, 60]) {
      const dmg = (cls: HeroClass, lvl: number) => {
        const g = new Game(events, null, 11, { cls, name: "" });
        g.player.level = lvl;
        g.goDungeon(f);
        return [(g.boss as Monster).dmgMin, (g.boss as Monster).dmgMax];
      };
      expect(dmg("barbarian", 1)).toEqual(dmg("sorceress", 40));
      expect(dmg("amazon", 7)).toEqual(dmg("barbarian", 1));
    }
  });
  it("the curve and boss ease have no class key, and monsters scale from the floor alone", () => {
    expect(gameSrc).not.toMatch(/(curveHp|curveDmg|bossEase|CURVE_HP0|CURVE_DMG0|BOSS_EASE0)[^\n]*(cls|player\.cls|heroClass)\b/);
    const hpOf = (cls: HeroClass) => {
      const g = new Game(events, null, 11, { cls, name: "" });
      g.goDungeon(1);
      return g.monsters.map((m) => [m.maxHp, m.dmgMin, m.dmgMax].join()).join("|");
    };
    expect(hpOf("barbarian")).toBe(hpOf("sorceress"));
    expect(hpOf("amazon")).toBe(hpOf("sorceress"));
    expect(mlvlOf(1)).toBeGreaterThan(0);
  });
});
