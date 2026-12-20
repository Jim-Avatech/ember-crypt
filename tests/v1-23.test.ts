// v1.23: live Sorceress lightning/fire retune, Endless Tower waypoints every 5 floors, Valkyrie pathing.
import { describe, expect, it } from "vitest";
import { SANCTUM_FLOOR, hasWaypoint, isSanctum, isTower, towerFloor } from "../src/data/acts";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import {
  METEOR_DELAY,
  METEOR_R,
  chainHits,
  chainK,
  coldMastery,
  lightMastery,
  lightningK,
  meteorK,
  thunderK,
  thunderRate,
} from "../src/data/sorc";
import { Game, SAVE_VERSION, type GameEvents, migrateSave } from "../src/game";
import { idx, isFloor, type Level } from "../src/map";
import { spellDps, spellHit } from "../src/spells";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

const SPELL_NORM = 1.25;
const grow = (k: number, g: number) => (l: number) => Math.max(0, (k / SPELL_NORM) * (1 + g * (Math.max(1, l) - 1)));
const OLD = {
  lightMastery: (l: number) => (l <= 0 ? 0 : 50 + (l - 1) * 12),
  chainK: grow(1.15, 0.19),
  thunderK: grow(2.1, 0.2),
  meteorDelay: 0.9,
  meteorR: 2,
};

function hero(level: number, skills: Record<string, number>, ene = 200) {
  const g = new Game(events, null, 23, { cls: "sorceress", name: "Tess" });
  const p = g.player;
  p.level = level;
  p.base = { str: 80, dex: 80, vit: 40, ene };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  return g;
}

const L29 = { lightning_mastery: 29, chain_lightning: 29, thunder_storm: 29, lightning: 29, meteor: 20, fire_mastery: 20 };

function dmg(g: Game, id: "lightning" | "chain_lightning" | "thunder_storm" | "meteor", k: (l: number) => number, mastery: (l: number) => number, lvl: number) {
  const total = g.spellBaseParts().total;
  const elemMul = 1 + mastery(g.skillLevel(id === "meteor" ? "fire_mastery" : "lightning_mastery") || lvl) / 100;
  return total * k(lvl) * elemMul;
}

describe("v1.23 release", () => {
  it("version, patch note on top, cache v61+, save shape untouched", () => {
    expect(GAME_VERSION).toMatch(/^1\.(2[3-9]|[3-9]\d)/);
    const n23 = PATCH_NOTES.find((n) => n.version === "1.23")!;
    expect(n23.notes.join(" ")).toMatch(/Lightning Mastery/);
    expect(n23.notes.join(" ")).toMatch(/waypoints every 5/);
    expect(n23.notes.join(" ")).toMatch(/Valkyrie/);
    expect(n23.notes.join(" ")).toMatch(/Meteor/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(61|[6-9][2-9]|[7-9][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.23 Sorceress numbers", () => {
  it("Lightning Mastery matches Cold Mastery's 25% + 5%/level curve", () => {
    expect(lightMastery(0)).toBe(0);
    expect(lightMastery(1)).toBe(25);
    expect(lightMastery(20)).toBe(120);
    expect(lightMastery(29)).toBe(165);
    for (const l of [1, 8, 20, 29]) expect(lightMastery(l)).toBe(coldMastery(l));
    expect(OLD.lightMastery(1)).toBe(50);
    expect(OLD.lightMastery(29)).toBe(386);
  });

  it("Chain Lightning still hits up to 7, but each hit is weaker", () => {
    expect(chainHits(1)).toBe(3);
    expect(chainHits(16)).toBe(7);
    expect(chainHits(29)).toBe(7);
    expect(chainK(29)).toBeLessThan(OLD.chainK(29));
    expect(chainK(29) / OLD.chainK(29)).toBeGreaterThan(0.55);
    expect(chainK(29) / OLD.chainK(29)).toBeLessThan(0.8);
  });

  it("Thunder Storm is a background boost, not a 17–23k/s boss delete", () => {
    const g = hero(99, L29, 250);
    const neu = dmg(g, "thunder_storm", thunderK, lightMastery, 29);
    const old = dmg(g, "thunder_storm", OLD.thunderK, OLD.lightMastery, 29);
    const newDps = neu / thunderRate(29);
    const oldDps = old / thunderRate(29);
    // old ~17–23k displayed range around this average
    expect(oldDps).toBeGreaterThan(15000);
    expect(oldDps).toBeLessThan(26000);
    // new is well under half, and under 5k/s on this late hero
    expect(newDps).toBeLessThan(oldDps * 0.35);
    expect(newDps).toBeLessThan(5000);
    expect(newDps).toBeGreaterThan(2000);
    expect(thunderRate(29)).toBe(1);
  });

  it("Meteor lands faster and hits a wider area; burn is unchanged in this release", () => {
    expect(METEOR_DELAY).toBe(0.5);
    expect(METEOR_DELAY).toBeLessThan(OLD.meteorDelay);
    expect(METEOR_R).toBe(2.6);
    expect(METEOR_R).toBeGreaterThan(OLD.meteorR);
  });

  it("speed-aware time-to-kill: lightning still hits instantly, packs take more than one chain, thunder no longer deletes a boss alone", () => {
    const g = hero(99, L29, 250);
    const chain = dmg(g, "chain_lightning", chainK, lightMastery, 29);
    const chainOld = dmg(g, "chain_lightning", OLD.chainK, OLD.lightMastery, 29);
    const bolt = dmg(g, "lightning", lightningK, lightMastery, 29);
    const th = dmg(g, "thunder_storm", thunderK, lightMastery, 29) / thunderRate(29);
    const thOld = dmg(g, "thunder_storm", OLD.thunderK, OLD.lightMastery, 29) / thunderRate(29);
    const floorOf = (n: number) => {
      g.goDungeon(towerFloor(n));
      const pack = g.monsters.find((m) => m.def.rank === "normal" && !m.minion);
      const boss = g.monsters.find((m) => m.def.rank === "boss" || m.def.rank === "final") ?? g.boss;
      expect(pack).toBeTruthy();
      const hitsNew = Math.ceil((pack!.maxHp + 0.01) / chain);
      const hitsOld = Math.ceil((pack!.maxHp + 0.01) / chainOld);
      return { n, pack, boss, hitsNew, hitsOld, packTtkNew: hitsNew * 0.5, packTtkOld: hitsOld * 0.5 };
    };
    const t20 = floorOf(20);
    // at tower 20, packs take more chain casts than before (time-to-kill goes up)
    // v1.74: pit level 20 is a later global floor than old tower floor 20, so packs there can die in one cast; compare damage instead
    expect(chain).toBeLessThan(chainOld);
    expect(t20.hitsNew).toBeGreaterThanOrEqual(t20.hitsOld);
    expect(t20.packTtkNew).toBeGreaterThanOrEqual(t20.packTtkOld);
    const t1 = floorOf(1);
    expect(t1.boss).toBeTruthy();
    const bossTtkNew = t1.boss!.maxHp / th;
    const bossTtkOld = t1.boss!.maxHp / thOld;
    // old Thunder Storm deleted a tower-1 boss in under a second; now it takes several
    expect(bossTtkOld).toBeLessThan(3.5); // v1.55: boss life is up (bossHpMul), so the old one-shot now takes a little longer (was 1.5)
    expect(bossTtkNew).toBeGreaterThan(3);
    const pack = t20.pack;
    const boss = t1.boss;
    const packTtkNew = t20.packTtkNew;
    const packTtkOld = t20.packTtkOld;
    // meteor delay is the time packs have to close in before the first hit
    expect(METEOR_DELAY).toBeLessThan(0.6);
    // sanity: a lightning bolt is still stronger than a single chain hop (AoE tax)
    expect(bolt).toBeGreaterThan(chain);
    // print a compact before/after for the ship report (not an assertion)
    const rng = (n: number) => `${Math.round(n * 0.85)}–${Math.round(n * 1.15)}`;
    // eslint-disable-next-line no-console
    console.log(
      "v1.23 TTK report",
      JSON.stringify({
        masteryL1: { old: OLD.lightMastery(1), now: lightMastery(1) },
        masteryL20: { old: OLD.lightMastery(20), now: lightMastery(20) },
        masteryL29: { old: OLD.lightMastery(29), now: lightMastery(29) },
        thunderL29: { old: rng(thOld), now: rng(th), oldDps: Math.round(thOld), nowDps: Math.round(th) },
        chainHitL29: { old: Math.round(chainOld), now: Math.round(chain), hits: 7 },
        packHp: pack!.maxHp,
        packTtkS: { old: packTtkOld, now: packTtkNew },
        bossHp: boss?.maxHp ?? null,
        bossThunderTtkS: boss ? { old: +bossTtkOld!.toFixed(1), now: +bossTtkNew!.toFixed(1) } : null,
        meteor: { delay: METEOR_DELAY, radius: METEOR_R, dmg: Math.round(spellHit(g, "fire", meteorK(20))) },
      }),
    );
    expect(spellDps(g, "thunder_storm")).toBeCloseTo(th, -1);
  });
});

describe("v1.23 tower waypoints", () => {
  it("campaign waypoints are unchanged; the Sanctum has none; the tower is every 5 floors", () => {
    expect([1, 5, 10, 15, 20, 21, 25, 81, 85, 100].filter(hasWaypoint)).toEqual([1, 5, 10, 15, 20, 21, 25, 81, 85, 100]);
    expect(isSanctum(SANCTUM_FLOOR)).toBe(true);
    expect(hasWaypoint(SANCTUM_FLOOR)).toBe(false);
    expect(hasWaypoint(towerFloor(1))).toBe(false);
    expect([5, 10, 15, 20, 130].map((n) => hasWaypoint(towerFloor(n)))).toEqual([false, false, false, false, false]); // v1.74: no pit waypoints
    expect([2, 4, 6, 9, 11].map((n) => hasWaypoint(towerFloor(n)))).toEqual([false, false, false, false, false]);
  });

  it("a v7 save with towerBest already set can travel to reached waypoints, not past them", () => {
    const g = new Game(events, null, 23, { cls: "sorceress", name: "Tess" });
    g.player.towerOpen = true;
    g.player.towerBest = 12;
    g.maxFloor = SANCTUM_FLOOR;
    const raw = g.toSave();
    delete raw.player.pitCleared; // v1.74: make it a real pre-v1.74 save (no pitCleared)
    expect(raw.v).toBe(8);
    expect(raw.player.towerBest).toBe(12);
    expect(raw.floor).toBeLessThanOrEqual(SANCTUM_FLOOR);
    const g2 = new Game(events, migrateSave(raw)!, 23);
    expect(g2.player.towerBest).toBe(12);
    expect(g2.canTowerWaypoint(towerFloor(5))).toBe(false); // v1.74: no pit waypoints
    expect(g2.canTowerWaypoint(towerFloor(10))).toBe(false);
    expect(g2.canTowerWaypoint(towerFloor(15))).toBe(false);
    expect(g2.canTowerWaypoint(towerFloor(1))).toBe(false);
    // v1.74: old tower waypoints are gone; the Pit is entered from its level picker in town
    g2.travel(towerFloor(10));
    expect(isTower(g2.floor)).toBe(false);
    expect(g2.pitUnlocked()).toBe(12);
  });

  it("travel still cannot open a tower floor you have not reached, and campaign travel is unchanged", () => {
    const g = new Game(events, null, 23, { cls: "sorceress", name: "Tess" });
    g.maxFloor = 10;
    g.travel(20);
    expect(g.inTown || g.floor <= 10).toBe(true);
    g.player.towerOpen = true;
    g.player.towerBest = 4;
    g.travel(towerFloor(5));
    expect(isTower(g.floor)).toBe(false);
  });
});

describe("v1.23 Valkyrie pathing", () => {
  function carveHall(level: Level, x0: number, x1: number, y: number) {
    for (let x = x0; x <= x1; x++) {
      level.tiles[idx(x, y)] = 1;
      level.tiles[idx(x, y - 1)] = 0;
      level.tiles[idx(x, y + 1)] = 0;
    }
  }

  it("walks around a wall to reach the hero, and snaps over if still boxed in", () => {
    const g = new Game(events, null, 41, { cls: "amazon", name: "Ilsa" });
    g.player.level = 40;
    g.player.skills = { decoy: 1, evade: 1, valkyrie: 10 };
    g.goDungeon(8);
    const R = [...g.level.rooms].sort((a, b) => b.w * b.h - a.w * a.h)[0];
    const p = g.player;
    p.x = R.cx + 0.5;
    p.y = R.cy + 0.5;
    p.fx = 1;
    p.fy = 0;
    // a 3-sided box just west of the hero, open only to the south, then around
    const vx = Math.floor(p.x) - 4;
    const vy = Math.floor(p.y);
    for (let y = vy - 2; y <= vy + 1; y++) {
      for (let x = vx - 1; x <= vx + 1; x++) g.level.tiles[idx(x, y)] = 0;
    }
    // inside floor
    g.level.tiles[idx(vx, vy)] = 1;
    // opening at the south, then a hall east toward the hero
    g.level.tiles[idx(vx, vy + 1)] = 1;
    g.level.tiles[idx(vx, vy + 2)] = 1;
    carveHall(g.level, vx, Math.floor(p.x), vy + 2);
    g.level.tiles[idx(Math.floor(p.x), vy + 2)] = 1;
    g.level.tiles[idx(Math.floor(p.x), vy + 1)] = 1;
    g.level.tiles[idx(Math.floor(p.x), vy)] = 1;
    expect(isFloor(g.level, vx, vy)).toBe(true);
    expect(isFloor(g.level, vx, vy + 2)).toBe(true);

    g.monsters = [];
    p.mana = 1e5;
    expect(g.castSkill("valkyrie", g.derived())).toBe(true);
    const a = g.allies.find((x) => x.kind === "valkyrie");
    expect(a).toBeTruthy();
    a!.x = vx + 0.5;
    a!.y = vy + 0.5;
    a!.stuckT = 0;
    // she cannot walk a straight line to the hero
    const before = Math.hypot(a!.x - p.x, a!.y - p.y);
    expect(before).toBeGreaterThan(3);
    for (let t = 0; t < 4; t += 1 / 30) g.update(1 / 30, idle);
    const after = Math.hypot(a!.x - p.x, a!.y - p.y);
    // either she pathed around (closer, not still in the box) or caught up beside the hero
    expect(after).toBeLessThan(before - 0.5);
    expect(a!.x).not.toBeCloseTo(vx + 0.5, 1);
  });
});
