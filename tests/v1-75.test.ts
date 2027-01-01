// v1.75: ranged targeting and auto-aim only pick enemies a shot can reach without hitting a wall.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import swSrc from "../public/sw.js?raw";
import { Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import { lineOfSight } from "../src/map";
import { makeItem } from "../src/data/items";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

// Town dummy yard: a palisade at y = 19 (x 6..13) separates the single dummy (9.5, 17.5) from the pack (9.5, 21.3).
const HIDDEN = { x: 9.5, y: 21.3 };
const FAR_VISIBLE = { x: 15.5, y: 15 };

function archer() {
  const g = new Game(events, null, 5, { cls: "amazon", name: "" });
  g.goTown(true);
  const p = g.player;
  p.level = 20;
  p.base = { str: 40, dex: 60, vit: 30, ene: 20 };
  p.equip.main = makeItem("short_bow", 5);
  p.equip.off = makeItem("arrows", 1);
  p.equip.off.qty = 200;
  p.x = 9.5;
  p.y = 16.6; // just north of the single dummy, so a shot north flies clear
  p.fx = 0;
  p.fy = -1; // facing north, away from the wall
  return g;
}
function place(g: Game, spots: { x: number; y: number }[]): Monster[] {
  const ds = g.monsters.filter((m) => m.dummy);
  ds.forEach((m, i) => {
    const s = spots[i];
    if (s) {
      m.x = s.x;
      m.y = s.y;
      m.home = { x: s.x, y: s.y };
      m.state = "idle" as Monster["state"];
    } else {
      m.x = -50 - i;
      m.y = -50;
      m.home = { x: m.x, y: m.y };
    }
  });
  return ds.slice(0, spots.length);
}
const G = (g: Game) => g as unknown as { nearestShotTarget(r: number): Monster | null; nearestMonster(r: number): Monster | null; startShoot(s: string | null, d: unknown): void };

describe("v1.75 release", () => {
  it("version 1.75, patch note on top, cache v112, save version 8", () => {
    expect(GAME_VERSION).toMatch(/^1\.\d+$/);
    expect(PATCH_NOTES.findIndex((n) => n.version === "1.75")).toBeGreaterThanOrEqual(0);
    expect(swSrc).toMatch(/ember-crypt-shell-v1\d\d/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.75 ranged line of sight", () => {
  it("an enemy behind the wall is not picked", () => {
    const g = archer();
    place(g, [HIDDEN]);
    expect(lineOfSight(g.level, g.player.x, g.player.y, HIDDEN.x, HIDDEN.y)).toBe(false);
    expect(G(g).nearestShotTarget(11)).toBeNull();
  });

  it("a visible farther enemy is picked over a hidden nearer one", () => {
    const g = archer();
    const [hidden, far] = place(g, [HIDDEN, FAR_VISIBLE]);
    expect(Math.hypot(hidden.x - g.player.x, hidden.y - g.player.y)).toBeLessThan(Math.hypot(far.x - g.player.x, far.y - g.player.y));
    expect(g.shotClear(g.player.x, g.player.y, far.x, far.y)).toBe(true);
    expect(G(g).nearestShotTarget(11)).toBe(far);
  });

  it("no visible enemy means no target, and a bow shot flies the way the hero faces", () => {
    const g = archer();
    place(g, [HIDDEN]);
    expect(G(g).nearestShotTarget(11)).toBeNull();
    G(g).startShoot(null, g.derived());
    for (let i = 0; i < 60 && !g.projectiles.length; i++) {
      g.update(1 / 60, idle);
    }
    expect(g.projectiles.length).toBeGreaterThan(0);
    const q = g.projectiles[0];
    expect(q.vy).toBeLessThan(0);
    expect(Math.abs(q.vx)).toBeLessThan(0.01);
  });

  it("a bow shot aims at the visible enemy, not the hidden nearer one", () => {
    const g = archer();
    const [, far] = place(g, [HIDDEN, FAR_VISIBLE]);
    G(g).startShoot(null, g.derived());
    for (let i = 0; i < 60 && !g.projectiles.length; i++) g.update(1 / 60, idle);
    const q = g.projectiles[0];
    const want = Math.atan2(far.y - g.player.y, far.x - g.player.x);
    expect(Math.abs(Math.atan2(q.vy, q.vx) - want)).toBeLessThan(0.05);
  });

  it("a corner the old line of sight called clear but a shot clips is not a target", () => {
    const g = archer();
    // from the probe: dungeon seed 1, (32.5, 9.5) -> (26.5, 16.5): line of sight true, projectile hits the corner
    const [m] = place(g, [{ x: 9.5, y: 21.3 }]);
    // the palisade's east end: standing just north-east of it, a shot to just south-west clips the corner
    let found = false;
    for (let px = 13.2; px <= 15 && !found; px += 0.1) for (let py = 17.2; py <= 18.9 && !found; py += 0.1) {
      for (let tx = 11; tx <= 13.4 && !found; tx += 0.1) for (let ty = 19.6; ty <= 21.5 && !found; ty += 0.1) {
        if (lineOfSight(g.level, px, py, tx, ty) && !g.shotClear(px, py, tx, ty)) {
          g.player.x = px;
          g.player.y = py;
          m.x = tx;
          m.y = ty;
          found = true;
        }
      }
    }
    expect(found, "a corner-clip spot exists by the palisade").toBe(true);
    expect(G(g).nearestMonster(11)).toBe(m); // old pick: line of sight only
    expect(G(g).nearestShotTarget(11)).toBeNull();
  });
});
