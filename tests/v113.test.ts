// v1.13: return (up) staircases. Every level you can go down into has one in its entrance room; it takes you to the level
// above, standing on the down stairs you came by; level 1 leads back to camp (the waypoint stone); no save change.
import { describe, expect, it } from "vitest";
import { ARTIFACTS, MAX_FLOOR, SANCTUM_FLOOR, hasWaypoint, towerFloor } from "../src/data/acts";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import type { HeroClass } from "../src/data/skills";
import { FLOOR_KEEP_MS, Game, type GameEvents, type Monster, RESPEC_FREE, SAVE_VERSION, TOWER_PORTAL_MS } from "../src/game";
import { entranceStairs, exitStairs, generateLevel, isFloor } from "../src/map";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const kill = (g: Game, m: Monster) => (g as unknown as { kill(m: Monster): void }).kill(m);
const blocked = (g: Game, x: number, y: number, r: number) => (g as unknown as { blocked(x: number, y: number, r: number): boolean }).blocked(x, y, r);
function clockGame(seed = 7, cls: HeroClass = "barbarian") {
  const g = new Game(events, null, seed, { cls, name: "" });
  let t = 1_000_000;
  g.now = () => t;
  return { g, tick: (ms: number) => (t += ms) };
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** play floor f: kill its boss (the down stairs open) and take them */
function clearAndDescend(g: Game) {
  const f = g.floor;
  kill(g, g.boss as Monster);
  expect(g.stairs).not.toBeNull();
  g.player.x = g.stairs!.x;
  g.player.y = g.stairs!.y;
  expect(g.contextAction()).toBe("descend");
  g.descend();
  expect(g.floor).toBe(f + 1);
}
const walkTo = (g: Game, p: { x: number; y: number }) => { g.player.x = p.x; g.player.y = p.y; };

describe("v1.13 release", () => {
  it("version, patch note on top, cache v51+, free respec kept, save shape untouched", () => {
    expect(GAME_VERSION).toMatch(/^1\.(1[3-9]|[2-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.13")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/back up/);
    expect(txt).not.toMatch(/invite|secret/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(51|5[2-9]|[6-9][0-9])))/);
    expect(RESPEC_FREE).toBe(true);
    expect(SAVE_VERSION).toBe(8);
    const { g } = clockGame();
    g.goDungeon(3);
    expect(JSON.stringify(g.toSave())).not.toMatch(/return|entrance|upStairs|ascend/i);
  });
});

describe("the return staircase is there as soon as you arrive", () => {
  it("every level 1-101 and tower floors 2+ have one, in the entrance room, on open floor, near but not under you or the waypoint", () => {
    for (const f of [...Array.from({ length: SANCTUM_FLOOR }, (_, i) => i + 1), towerFloor(1, 2), towerFloor(7, 3)]) {
      const { g } = clockGame(11);
      g.goDungeon(f);
      const r = g.returnStairs();
      expect(r, `floor ${f}`).not.toBeNull();
      expect(isFloor(g.level, Math.floor(r!.x), Math.floor(r!.y)), `floor ${f} on floor`).toBe(true);
      expect(blocked(g, r!.x, r!.y, 0.4), `floor ${f} not in a wall`).toBe(false);
      const d = dist(r!, g.player);
      expect(d, `floor ${f}`).toBeGreaterThan(2);
      expect(d, `floor ${f}`).toBeLessThan(6);
      expect(dist(r!, g.level.waypoint), `floor ${f} not on the waypoint`).toBeGreaterThan(2);
      expect(g.nearReturn()).toBe(false); // you do not arrive standing on it
      expect(g.contextAction()).toBe(hasWaypoint(f) ? "waypoint" : null); // never "ascend" on arrival
      if (f !== SANCTUM_FLOOR) expect(g.boss!.state).not.toBe("dead"); // and it needs no boss kill
    }
  });
  it("camp has none, and the first tower floor (entered by its portal, not by stairs) has none", () => {
    const { g } = clockGame();
    expect(g.returnStairs()).toBeNull();
    g.player.towerOpen = true;
    expect(g.enterTower()).toBe(true);
    expect(g.floor).toBe(towerFloor(1));
    expect(g.hasReturn()).toBe(false);
    expect(g.returnStairs()).toBeNull();
    expect(g.ascend()).toBe(false);
  });
  it("standing near it offers 'ascend' and the down stairs keep priority", () => {
    const { g } = clockGame();
    g.goDungeon(2);
    walkTo(g, g.returnStairs()!);
    expect(g.contextAction()).toBe("ascend");
    kill(g, g.boss as Monster);
    walkTo(g, g.stairs!);
    expect(g.contextAction()).toBe("descend");
  });
  it("its position is a pure function of the layout (same every visit, memoised per level)", () => {
    const a = generateLevel(1234);
    const b = generateLevel(1234);
    expect(entranceStairs(a)).toEqual(entranceStairs(b));
    expect(entranceStairs(a)).toBe(entranceStairs(a));
    expect(exitStairs(a)).toEqual(exitStairs(b));
  });
});

describe("using it lands you on the down stairs you came by", () => {
  it("kept level: as you left it, standing on the down stairs", () => {
    const { g } = clockGame(5);
    g.goDungeon(4);
    const boss = g.boss as Monster;
    clearAndDescend(g);
    const spot = { ...exitStairs(g.floorCache.get(4)!.snap.level) };
    walkTo(g, g.returnStairs()!);
    expect(g.ascend()).toBe(true);
    expect(g.floor).toBe(4);
    expect(g.player.x).toBe(spot.x);
    expect(g.player.y).toBe(spot.y);
    expect(g.player.x).not.toBe(g.level.spawn.x);
    expect(g.boss).toBe(boss);
    expect(boss.state).toBe("dead"); // as you left it
    expect(g.stairs).toEqual(spot);
    expect(g.nearStairs()).toBe(true);
    expect(blocked(g, g.player.x, g.player.y, 0.4)).toBe(false);
    expect(g.contextAction()).toBe("descend"); // one tap and you are back down at that level's entrance
    g.descend();
    expect(g.floor).toBe(5);
    expect(g.player.x).toBe(g.level.spawn.x);
  });
  it("expired level: a fresh copy of the same layout, and you still land on the same spot (its stairs have not opened yet)", () => {
    const { g, tick } = clockGame(5);
    g.goDungeon(4);
    const tiles = Array.from(g.level.tiles);
    clearAndDescend(g);
    const spot = { ...g.floorCache.get(4)!.snap.level.bossRoom };
    tick(FLOOR_KEEP_MS + 1000);
    walkTo(g, g.returnStairs()!);
    g.ascend();
    expect(g.floor).toBe(4);
    expect(Array.from(g.level.tiles)).toEqual(tiles);
    expect(g.player.x).toBe(spot.cx + 0.5);
    expect(g.player.y).toBe(spot.cy + 2.5);
    expect(g.stairs).toBeNull(); // the boss lives again, the stairs are not open
    expect((g.boss as Monster).state).not.toBe("dead");
    expect(blocked(g, g.player.x, g.player.y, 0.4)).toBe(false);
    expect(g.player.dead).toBe(false);
  });
  it("the spot is the same one the stairs open on when the boss dies", () => {
    const { g } = clockGame(9);
    for (const f of [1, 5, 12, 20, 33, 60, 80, 100]) {
      g.goDungeon(f);
      kill(g, g.boss as Monster);
      expect(g.stairs).toEqual(exitStairs(g.level));
    }
  });
  it("every level's landing spot is on open floor, away from walls (never inside one)", () => {
    for (let f = 1; f <= SANCTUM_FLOOR; f++) {
      const { g } = clockGame(21);
      g.goDungeon(f);
      const s = exitStairs(g.level);
      expect(isFloor(g.level, Math.floor(s.x), Math.floor(s.y)), `floor ${f}`).toBe(true);
      expect(s.x - Math.floor(s.x)).toBeCloseTo(0.5);
      expect(blocked(g, s.x, s.y, 0.4), `floor ${f}`).toBe(false);
    }
  });
  it("a long way down and back up: every level lands on the stairs that led into the level below", () => {
    const { g } = clockGame(3);
    const spots: Record<number, { x: number; y: number }> = {};
    for (let f = 1; f <= 6; f++) {
      g.goDungeon(f);
      kill(g, g.boss as Monster);
      spots[f] = { ...g.stairs! };
      walkTo(g, g.stairs!);
      if (f < 6) g.descend();
    }
    g.goDungeon(7);
    for (let f = 7; f > 1; f--) {
      expect(g.floor).toBe(f);
      walkTo(g, g.returnStairs()!);
      expect(g.ascend()).toBe(true);
      expect(g.floor).toBe(f - 1);
      expect(g.player.x).toBe(f - 1 === 6 ? exitStairs(g.level).x : spots[f - 1].x);
      expect(g.player.y).toBe(f - 1 === 6 ? exitStairs(g.level).y : spots[f - 1].y);
    }
  });
  it("every class lands in the same place (no class key anywhere in it)", () => {
    const at = (cls: HeroClass) => {
      const { g } = clockGame(13, cls);
      g.goDungeon(9);
      g.ascend();
      return [g.floor, g.player.x, g.player.y];
    };
    expect(at("amazon")).toEqual(at("barbarian"));
    expect(at("sorceress")).toEqual(at("barbarian"));
    expect(gameSrc).not.toMatch(/(ascend|hasReturn|returnStairs|nearReturn)\([^)]*\)[^\n]*(cls ===|\.cls\b)/);
  });
});

describe("level 1, acts, waypoints, Sanctum and the tower", () => {
  it("level 1 goes back to Ember Camp, onto the waypoint stone you went in by, with camp's normal arrival (full life, camp state)", () => {
    const { g } = clockGame();
    g.goDungeon(1);
    g.player.hp = 5;
    walkTo(g, g.returnStairs()!);
    expect(g.ascend()).toBe(true);
    expect(g.inTown).toBe(true);
    expect(g.player.x).toBe(g.level.waypoint.x);
    expect(g.player.y).toBe(g.level.waypoint.y);
    expect(g.nearWaypoint()).toBe(true);
    expect(g.contextAction()).toBe("waypoint");
    expect(g.player.hp).toBeGreaterThan(5);
    expect(blocked(g, g.player.x, g.player.y, 0.4)).toBe(false);
    expect(g.returnStairs()).toBeNull();
  });
  it("act boundary: Act N level 1 returns to Act N-1 level 20, on that level's down stairs", () => {
    for (const f of [21, 41, 61, 81]) {
      const { g } = clockGame(2);
      g.goDungeon(f);
      expect(g.hasReturn()).toBe(true);
      walkTo(g, g.returnStairs()!);
      g.ascend();
      expect(g.floor).toBe(f - 1);
      expect(g.player).toMatchObject({ x: exitStairs(g.level).x, y: exitStairs(g.level).y });
      expect((g.boss as Monster).def.rank).toBe("final");
    }
  });
  it("after a waypoint trip it still goes to the previous level's down stairs (not to the spawn, not to town)", () => {
    const { g } = clockGame(4);
    g.maxFloor = 30;
    g.travel(11);
    expect(g.floor).toBe(11);
    walkTo(g, g.returnStairs()!);
    g.ascend();
    expect(g.floor).toBe(10);
    expect(g.inTown).toBe(false);
    expect(g.player.x).toBe(exitStairs(g.level).x);
    expect(g.player.x).not.toBe(g.level.spawn.x);
  });
  it("the Sanctum returns to Act V's last level at its down stairs", () => {
    const { g } = clockGame(6);
    g.goDungeon(MAX_FLOOR);
    kill(g, g.boss as Monster);
    walkTo(g, g.stairs!);
    g.descend();
    expect(g.floor).toBe(SANCTUM_FLOOR);
    expect(g.returnStairs()).not.toBeNull();
    walkTo(g, g.returnStairs()!);
    g.ascend();
    expect(g.floor).toBe(MAX_FLOOR);
    expect(g.player.x).toBe(exitStairs(g.level).x);
    expect(g.player.y).toBe(exitStairs(g.level).y);
    expect(g.altar).toBeNull();
  });
  it("tower floors 2+ go back down to the floor you climbed from; the run and its portal rules are untouched", () => {
    const { g, tick } = clockGame(8);
    g.player.towerOpen = true;
    g.enterTower();
    expect(g.towerRun).not.toBeNull();
    kill(g, g.boss as Monster);
    walkTo(g, g.stairs!);
    g.descend(); // the tower's stairs climb: floor 2
    expect(g.floor).toBe(towerFloor(1, 2));
    walkTo(g, g.returnStairs()!);
    expect(g.ascend()).toBe(true);
    expect(g.floor).toBe(towerFloor(1, 1));
    expect(g.player.x).toBe(exitStairs(g.level).x);
    expect(g.towerRun).not.toBeNull();
    // the camp portal from the tower still opens for 5 minutes and closes the run when it expires
    g.startRecall();
    (g as unknown as { finishRecall(): void }).finishRecall();
    expect(g.portal?.floor).toBe(towerFloor(1));
    tick(TOWER_PORTAL_MS + 1000);
    g.update(1 / 30, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    expect(g.portal).toBeNull();
    expect(g.towerRun).toBeNull();
  });
});

describe("what stays as it was", () => {
  it("going down, the town button / portal, waypoints and the tower stairs still behave", () => {
    const { g } = clockGame(1);
    g.goDungeon(1);
    kill(g, g.boss as Monster);
    walkTo(g, g.stairs!);
    g.descend();
    expect(g.floor).toBe(2);
    expect(g.player.x).toBe(g.level.spawn.x);
    g.goTown();
    expect(g.inTown).toBe(true);
    expect(g.player.x).toBe(g.level.spawn.x);
    g.travel(2);
    expect(g.floor).toBe(2);
    expect(g.player.x).toBe(g.level.spawn.x);
    expect(ARTIFACTS.length).toBe(4);
  });
  it("the hero's position and a kept level survive going up and down (monsters heal, killed ones stay dead)", () => {
    const { g } = clockGame(12);
    g.goDungeon(3);
    const mons = g.monsters;
    const victim = mons.find((m) => !m.elite && m.def.rank === "normal")!;
    kill(g, victim);
    clearAndDescend(g);
    walkTo(g, g.returnStairs()!);
    g.ascend();
    expect(g.monsters).toBe(mons);
    expect(victim.state).toBe("dead");
  });
});
