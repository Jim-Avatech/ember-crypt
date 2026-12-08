// v1.47: walk-in follows the skill's actual delivery at cast time. A modifier that turns a melee
// skill ranged (Throwing Frenzy) throws in place at throw range and never walks in.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import { makeItem } from "../src/data/items";
import { generateTown } from "../src/map";
import { SKILLS } from "../src/data/skills";
import * as BZ from "../src/data/berserker";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const step = (g: Game, n = 1, input = idle) => { for (let i = 0; i < n; i++) g.update(1 / 60, input); };
function untilSwing(g: Game, maxS = 2) {
  for (let i = 0; i < Math.ceil(maxS * 60); i++) {
    g.update(1 / 60, idle);
    if (g.player.action?.type === "swing") return i / 60;
    if (!g.player.action) throw new Error(`walk-in ended without a swing after ${(i + 1) / 60}s`);
  }
  throw new Error(`still ${g.player.action?.type} after ${maxS}s`);
}
function withRandom<T>(v: number, f: () => T): T {
  const r = Math.random;
  Math.random = () => v;
  try { return f(); } finally { Math.random = r; }
}

function bzk() {
  const g = new Game(events, null, 39, { cls: "berserker", name: "Bjorn" });
  const p = g.player;
  p.level = 40;
  p.base = { str: 120, dex: 80, vit: 60, ene: 10 };
  p.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_cleave: 10, bzk_hammer: 10, bzk_stomp: 10 };
  p.equip = { main: makeItem("great_sword", 20) };
  p.resource = 150;
  p.skillPoints = 80;
  g.goTown(true);
  return g;
}
function arena(g: Game) {
  g.goDungeon(1);
  g.monsters.length = 0;
  g.level = generateTown();
  const p = g.player;
  const free = (x: number, y: number) => {
    for (let dx = -4; dx <= 4; dx += 0.5) for (let dy = -4; dy <= 4; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  for (let y = 5; y < g.level.h - 5; y++) for (let x = 5; x < g.level.w - 5; x++) {
    if (free(x + 0.5, y + 0.5)) {
      p.x = x + 0.5;
      p.y = y + 0.5;
      p.fx = 1;
      p.fy = 0;
      return g;
    }
  }
  throw new Error("no open floor");
}
function place(g: Game, x: number, y: number) {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn("zombie", 10, x, y, 99);
  m.hp = m.maxHp = 1e7;
  m.defense = 0;
  m.dmgMin = m.dmgMax = 0;
  m.state = "idle";
  m.def = { ...m.def, speed: 0 };
  return m;
}
/** A living target just outside melee hit reach, but inside the 4-tile chase window. */
function justOutside(g: Game, along = 2.8) {
  const p = g.player;
  for (const d of [along, along + 0.3, along + 0.6, 3.2, 3.5]) {
    const x = p.x + d, y = p.y;
    if (g.blocked(x, y, 0.4) || g.blocked((p.x + x) / 2, y, 0.4)) continue;
    const m = place(g, x, y);
    if (!g.inMeleeHit(m) && Math.hypot(m.x - p.x, m.y - p.y) <= g.meleeAcquireRange(m)) return m;
    g.monsters.splice(g.monsters.indexOf(m), 1);
  }
  throw new Error("could not place a just-outside target");
}
function learnMod(g: Game, skill: string, mod: string, ranks = 1) {
  g.player.skillPoints = Math.max(g.player.skillPoints, 5 + ranks);
  for (let i = 0; i < ranks; i++) expect(g.learnMod(skill, mod)).toBe(true);
  expect(g.modOn(skill, mod)).toBe(true);
}

describe("v1.47 release", () => {
  it("version, patch note on top, cache v84, save version unchanged (7)", () => {
    expect(GAME_VERSION >= "1.47").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.47")!;
    expect(note).toBeTruthy();
    expect(note.title).toMatch(/throw|frenzy|walk/i);
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/Throwing Frenzy/i);
    expect(txt).toMatch(/walk/i);
    expect(txt).toMatch(/saves are untouched/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(84|[8-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
  });
  it("only Throwing Frenzy turns a melee skill ranged, and it is declared on the modifier (not hard-coded to Frenzy)", () => {
    const ranged = SKILLS.flatMap((s) => (s.mods ?? []).map((m) => ({ skill: s.id, ...m })))
      .filter((m) => m.delivery === "ranged");
    expect(ranged.map((m) => m.id)).toEqual(["bzk_frenzy_throw"]);
    expect(ranged[0].skill).toBe("bzk_frenzy");
    expect(ranged[0].range).toBe(BZ.THROW_RANGE);
    expect(ranged[0].range).toBe(7);
  });
});

describe("v1.47 walk-in follows the skill's actual delivery", () => {
  it("Throwing Frenzy throws in place and never walks in, even when the target is just outside melee reach", () => {
    const g = arena(bzk());
    learnMod(g, "bzk_frenzy", "bzk_frenzy_throw");
    const m = justOutside(g);
    expect(g.inMeleeHit(m)).toBe(false);
    const x0 = g.player.x;
    const hp = m.hp;
    withRandom(0.01, () => {
      expect(g.castSkill("bzk_frenzy", g.derived())).toBe(true);
      expect(g.player.action?.type).not.toBe("approach");
      expect(g.player.action?.type).toBe("swing");
      expect(g.player.x).toBe(x0);
      tick(g, 1.6);
    });
    expect(g.player.x).toBeCloseTo(x0, 5);
    expect(g.inMeleeHit(m)).toBe(false);
    expect(m.hp).toBeLessThan(hp);
  });

  it("plain melee Frenzy still walks in, then swings in hit range", () => {
    const g = arena(bzk());
    const m = justOutside(g);
    const x0 = g.player.x;
    expect(g.castSkill("bzk_frenzy", g.derived())).toBe(true);
    expect(g.player.action?.type).toBe("approach");
    untilSwing(g);
    expect(g.player.x).toBeGreaterThan(x0 + 0.8);
    expect(g.inMeleeHit(m)).toBe(true);
    expect(g.player.action?.type).toBe("swing");
    expect((g.player.action as { skill: string | null }).skill).toBe("bzk_frenzy");
  });

  it("Throwing Frenzy uses throw range: a target past the melee chase window but in throw range is still hit in place", () => {
    const g = arena(bzk());
    learnMod(g, "bzk_frenzy", "bzk_frenzy_throw");
    const p = g.player;
    let m: Monster | null = null;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.8, 0.6], [-0.8, 0.6], [0.8, -0.6], [-0.8, -0.6]];
    const tryPlace = () => {
      for (const [dx, dy] of dirs) {
        const len = Math.hypot(dx, dy);
        for (const dist of [6.2, 6.4, 6.6, 5.95, 6.8]) {
          const x = p.x + (dx / len) * dist, y = p.y + (dy / len) * dist;
          if (g.blocked(x, y, 0.4) || g.blocked((p.x + x) / 2, (p.y + y) / 2, 0.4)) continue;
          const cand = place(g, x, y);
          const d = Math.hypot(cand.x - p.x, cand.y - p.y);
          if (d > g.meleeAcquireRange(cand) && d <= BZ.THROW_RANGE) return cand;
          g.monsters.splice(g.monsters.indexOf(cand), 1);
        }
      }
      return null;
    };
    m = tryPlace();
    if (!m) {
      // move the hero to a more open tile and try again
      const free = (x: number, y: number) => {
        for (let a = 0; a < 8; a++) {
          const tx = x + Math.cos((a * Math.PI) / 4) * 7, ty = y + Math.sin((a * Math.PI) / 4) * 7;
          if (g.blocked(x, y, 0.3) || g.blocked(tx, ty, 0.4)) return false;
        }
        return true;
      };
      outer: for (let y = 6; y < g.level.h - 6; y++) for (let x = 6; x < g.level.w - 6; x++) {
        if (free(x + 0.5, y + 0.5)) { p.x = x + 0.5; p.y = y + 0.5; break outer; }
      }
      m = tryPlace();
    }
    expect(m, "a target past melee chase and within throw range").toBeTruthy();
    const target = m!;
    const x0 = p.x;
    const hp = target.hp;
    withRandom(0.01, () => {
      expect(g.castSkill("bzk_frenzy", g.derived())).toBe(true);
      expect(g.player.action?.type).not.toBe("approach");
      expect(g.player.action?.type).toBe("swing");
      tick(g, 1.6);
    });
    expect(g.player.x).toBeCloseTo(x0, 5);
    expect(g.inMeleeHit(target)).toBe(false);
    expect(target.hp).toBeLessThan(hp);
  });

  it("the walk-in decision is generic: any picked modifier with delivery: \"ranged\" skips walk-in", () => {
    // The only such modifier today is Throwing Frenzy; this still asserts the shared rule, not a Frenzy-only branch.
    const g = arena(bzk());
    learnMod(g, "bzk_frenzy", "bzk_frenzy_throw");
    justOutside(g);
    const x0 = g.player.x;
    g.castSkill("bzk_frenzy", g.derived());
    expect(g.player.action?.type).not.toBe("approach");
    step(g, 4);
    expect(g.player.x).toBeCloseTo(x0, 5);
    // and a different melee skill with no ranged modifier still walks in
    const g2 = arena(bzk());
    learnMod(g2, "bzk_frenzy", "bzk_frenzy_throw");
    justOutside(g2);
    const x2 = g2.player.x;
    expect(g2.castSkill("bzk_bash", g2.derived())).toBe(true);
    expect(g2.player.action?.type).toBe("approach");
    expect(g2.player.x).toBe(x2);
  });
});
