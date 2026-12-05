// v1.41: Hammer of the Ancients' spirit hammer is half the size and swings in an arc (handle pivot, head strikes face-down).
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import * as BZ from "../src/data/berserker";
import { DUMMY_POS, Game, HAMMER_IMPACT_LIFE, SAVE_VERSION, type GameEvents } from "../src/game";
import { HAMMER_HANDLE, HAMMER_HEAD_H, HAMMER_SCALE, HAMMER_SWING, hammerPhase, hammerUnit, swingPose } from "../src/spiritHammer";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const step = (g: Game, n = 1) => { for (let i = 0; i < n; i++) g.update(1 / 60, idle); };

function bzk() {
  const g = new Game(events, null, 39, { cls: "berserker", name: "Bjorn" });
  const p = g.player;
  p.level = 24;
  p.base = { str: 90, dex: 60, vit: 60, ene: 10 };
  p.skills = { bzk_hammer: 10, bzk_frenzy: 10 };
  p.equip = { main: makeItem("great_sword", 20) };
  p.resource = 150;
  g.goTown(true);
  const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - DUMMY_POS.x, a.y - DUMMY_POS.y) - Math.hypot(b.x - DUMMY_POS.x, b.y - DUMMY_POS.y))[0];
  p.x = d.x - 1.0;
  p.y = d.y;
  p.fx = 1;
  p.fy = 0;
  p.resource = 150;
  return g;
}

describe("v1.41 release", () => {
  it("version, patch note on top, cache v78, save version unchanged (7)", () => {
    expect(GAME_VERSION).toBe("1.41");
    expect(PATCH_NOTES[0].version).toBe("1.41");
    const txt = PATCH_NOTES[0].notes.join(" ");
    expect(txt).toMatch(/half/i);
    expect(txt).toMatch(/swing/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v78/);
    expect(SAVE_VERSION).toBe(7);
  });
});

describe("v1.41 the spirit hammer is half the size and swings like a real hammer", () => {
  it("is half the v1.40 size (same handle and head proportions)", () => {
    expect(HAMMER_SCALE).toBe(0.5);
    expect(hammerUnit(2)).toBeCloseTo(0.62, 5);
    expect(hammerUnit(2)).toBeCloseTo(1.24 * HAMMER_SCALE, 5); // 1.24 was the v1.40 unit at scale 2
    expect(HAMMER_HANDLE).toBe(136);
    expect(HAMMER_HEAD_H).toBe(50);
  });

  it("pivots at the handle, the head rides an arc, and the striking face hits the ground face-down", () => {
    const u = hammerUnit(2);
    const L = HAMMER_HANDLE * u;
    // caster to the left and above the impact, as on the phone when you face a dummy
    const gx = 400, gy = 220, cx = 360, cy = 180;
    const start = swingPose(0, gx, gy, cx, cy, u);
    const mid = swingPose(0.55, gx, gy, cx, cy, u);
    const end = swingPose(1, gx, gy, cx, cy, u);
    // rigid handle: every pose keeps the striking face a handle-length from the pommel
    for (const p of [start, mid, end]) {
      expect(Math.hypot(p.faceX - p.pommelX, p.faceY - p.pommelY)).toBeCloseTo(L, 5);
      expect(p.pivotX).toBeCloseTo(p.pommelX, 5);
      expect(p.pivotY).toBeCloseTo(p.pommelY, 5);
    }
    // the pivot stays put (a real swing, not a falling tip)
    expect(start.pivotX).toBeCloseTo(end.pivotX, 5);
    expect(start.pivotY).toBeCloseTo(end.pivotY, 5);
    expect(mid.pivotX).toBeCloseTo(end.pivotX, 5);
    // pivot is near/above the caster, not on the head at the impact
    expect(Math.hypot(end.pivotX - cx, end.pivotY - cy)).toBeLessThan(L * 0.85);
    expect(end.pivotY).toBeLessThan(gy - L * 0.4);
    // at the start the head is raised; at the end the striking face is on the impact
    expect(start.faceY).toBeLessThan(gy - L * 0.4);
    expect(end.faceX).toBeCloseTo(gx, 5);
    expect(end.faceY).toBeCloseTo(gy, 5);
    // the head actually travels (an arc, not a tip around the head)
    expect(Math.hypot(start.faceX - end.faceX, start.faceY - end.faceY)).toBeGreaterThan(L * 1.2);
    expect(HAMMER_SWING).toBeGreaterThan(1.5);
    // through the last part of the swing, the striking face is below the crown (head-first, not landing on the top of the head)
    for (const t of [0.75, 0.85, 0.95, 1]) {
      const p = swingPose(t, gx, gy, cx, cy, u);
      expect(p.faceY, `fall ${t}`).toBeGreaterThan(p.crownY + 10);
    }
  });

  it("the swing still lands on the damage and sound, and speeds up with attack speed; damage reach is unchanged", () => {
    const g = bzk();
    expect(g.castSkill("bzk_hammer", g.derived())).toBe(true);
    const h = g.hammers[0];
    expect(h.px).toBe(g.player.x);
    expect(h.py).toBe(g.player.y);
    expect(h.fall).toBeCloseTo(g.player.action!.dur * 0.6, 5);
    expect(BZ.HAMMER_R).toBe(1.6);
    step(g, Math.ceil(h.fall * 60) + 2);
    expect(h.hitT).toBeGreaterThan(0);
    expect(Math.abs(h.hitT - h.fall)).toBeLessThan(0.05);
    expect(hammerPhase(h).fall).toBe(1);
    const slow = h.fall;
    // with Frenzy stacks the swing is shorter (same rule as v1.40)
    const g2 = bzk();
    g2.player.frenzy.stacks = 5;
    g2.player.frenzy.t = 4;
    expect(g2.castSkill("bzk_hammer", g2.derived())).toBe(true);
    expect(g2.hammers[0].fall).toBeLessThan(slow * 0.8);
    step(g, Math.ceil(HAMMER_IMPACT_LIFE * 60) + 2);
    expect(g.hammers.length).toBe(0);
  });
});
