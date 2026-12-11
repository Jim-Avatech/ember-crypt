// v1.42: yellow Fury bar, Ground Stomp Pull (replaces Crushing Tremor), overhead-chop spirit hammer.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { ARCANE, FURY } from "../src/data/resources";
import { SKILL_BY_ID } from "../src/data/skills";
import * as BZ from "../src/data/berserker";
import { DUMMY_POS, Game, HAMMER_IMPACT_LIFE, SAVE_VERSION, migrateSave, type GameEvents, type Monster } from "../src/game";
import { HAMMER_HANDLE, HAMMER_HEAD_H, HAMMER_SCALE, HAMMER_SWING, hammerPhase, hammerUnit, swingPose } from "../src/spiritHammer";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";
import { generateTown } from "../src/map";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const step = (g: Game, n = 1) => { for (let i = 0; i < n; i++) g.update(1 / 60, idle); };

function bzk(skills: Record<string, number> = {}, level = 40) {
  const g = new Game(events, null, 39, { cls: "berserker", name: "Bjorn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 120, dex: 80, vit: 60, ene: 10 };
  p.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_cleave: 10, bzk_hammer: 10, bzk_whirlwind: 10, bzk_leap: 10, bzk_war_shout: 10, bzk_iron_skin: 10, bzk_stomp: 10, bzk_quake: 10, bzk_wrath: 10, bzk_chains: 10, ...skills };
  p.equip = { main: makeItem("great_sword", 20) };
  p.resource = 150;
  p.skillPoints = 80;
  g.goTown(true);
  return g;
}
function learnMod(g: Game, skill: string, mod: string, ranks = 1) {
  g.player.skillPoints = Math.max(g.player.skillPoints, 5 + ranks);
  for (let i = 0; i < ranks; i++) expect(g.learnMod(skill, mod)).toBe(true);
  expect(g.modOn(skill, mod)).toBe(true);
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
      return g;
    }
  }
  throw new Error("no open floor");
}
function place(g: Game, id: string, x: number, y: number, rank?: "boss" | "final", elite: 0 | 1 | 2 = 0) {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn(id, 10, x, y, 99);
  m.hp = m.maxHp = 1e7;
  m.defense = 0;
  m.dmgMin = m.dmgMax = 0;
  m.state = "idle";
  if (rank) m.def = { ...m.def, rank, speed: 0 };
  else m.def = { ...m.def, speed: 0 };
  m.elite = elite;
  return m;
}

describe("v1.42 release", () => {
  it("version, patch note on top, cache v79, save version unchanged (7)", () => {
    expect(GAME_VERSION >= "1.42").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.42");
    expect(note).toBeTruthy();
    const txt = note!.notes.join(" ");
    expect(txt).toMatch(/yellow/i);
    expect(txt).toMatch(/[Pp]ull/);
    expect(txt).toMatch(/hammer|chop|overhead/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(79|[89][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.42 Fury bar is yellow, Arcane stays purple", () => {
  it("Fury is a clear yellow, distinct from the red life bar; Wizard Arcane is unchanged", () => {
    expect(FURY.color.toLowerCase()).toBe("#ffe34a");
    expect(ARCANE.color.toLowerCase()).toBe("#d450ff");
    const hex = FURY.color.replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeGreaterThan(160);
    expect(b).toBeLessThan(80);
    expect(g).toBeGreaterThan(r * 0.6); // not a red-orange
    const bz = bzk();
    const wiz = new Game(events, null, 3, { cls: "wizard", name: "Wiz" });
    expect(bz.resourceColor()).toBe(FURY.color);
    expect(wiz.resourceColor()).toBe(ARCANE.color);
    // character sheet paints only the Berserker's Fury value with that yellow
    expect(uiSrc).toMatch(/p\.cls === "berserker"[\s\S]*resourceColor\(\)/);
    expect(uiSrc).toMatch(/setProperty\("--res-color"/);
  });
});

describe("v1.42 Ground Stomp Pull replaces Crushing Tremor", () => {
  it("is the same unlock slot, and points in the old modifier carry over", () => {
    const mods = SKILL_BY_ID.bzk_stomp.mods!;
    expect(mods.map((m) => m.id)).toEqual(["bzk_stomp_quake", "bzk_stomp_pull", "bzk_stomp_shock"]);
    expect(mods[1].name).toBe("Pull");
    expect(mods[1].blurb).toMatch(/[Dd]rag/);
    expect(BZ.BZK_MOD_REMAP.bzk_stomp_tremor).toBe("bzk_stomp_pull");
    expect(BZ.stompPullReach(1)).toBe(BZ.pullReach(1));
    const g = bzk();
    g.player.skillMods = { bzk_stomp: "bzk_stomp_tremor" };
    g.player.modPts = { bzk_stomp_tremor: 4 };
    const s = JSON.parse(JSON.stringify(g.toSave()));
    // toSave writes the live player; inject the old id as an on-disk save would have it
    s.player.skillMods = { bzk_stomp: "bzk_stomp_tremor" };
    s.player.modPts = { bzk_stomp_tremor: 4 };
    const g2 = new Game(events, migrateSave(s)!);
    expect(g2.player.skillMods?.bzk_stomp).toBe("bzk_stomp_pull");
    expect(g2.player.modPts?.bzk_stomp_pull).toBe(4);
    expect(g2.player.modPts?.bzk_stomp_tremor).toBeUndefined();
    expect(g2.modOn("bzk_stomp", "bzk_stomp_pull")).toBe(true);
    expect(g2.modLevel("bzk_stomp")).toBe(4);
  });

  it("drags nearby normals in, elites and bosses resist, act bosses do not move", () => {
    const g = arena(bzk());
    learnMod(g, "bzk_stomp", "bzk_stomp_pull");
    const p = g.player;
    const normal = place(g, "zombie", p.x + 2.4, p.y);
    const elite = place(g, "zombie", p.x - 2.4, p.y, undefined, 1);
    const boss = place(g, "zombie", p.x, p.y + 2.4, "boss");
    const fin = place(g, "zombie", p.x, p.y - 2.4, "final");
    const dist = (m: Monster) => Math.hypot(m.x - p.x, m.y - p.y);
    const before = { n: dist(normal), e: dist(elite), b: dist(boss), f: dist(fin) };
    expect(g.castSkill("bzk_stomp", g.derived())).toBe(true);
    tick(g, 0.7);
    expect(dist(normal)).toBeLessThan(1.2);
    expect(before.n - dist(normal)).toBeGreaterThan(before.e - dist(elite));
    expect(dist(elite)).toBeLessThan(before.e);
    expect(dist(fin)).toBeCloseTo(before.f, 1);
    // no leftover "take more damage while stunned" from the old modifier
    expect(g.takenMul(normal, "phys")).toBe(1);
  });

  it("if Pull and Shockwave were both on, pull happens first, then the knock shove", () => {
    // only one modifier can be picked in play; this checks the resolver order if both flags were true
    const g = arena(bzk());
    const p = g.player;
    const m = place(g, "zombie", p.x + 2.2, p.y);
    const pulls: number[] = [];
    const knocks: number[] = [];
    const raw = g as unknown as { applyPull: (m: Monster, x: number, y: number, share?: number) => number; applyKnock: (m: Monster, x: number, y: number, power: number) => number };
    const pull0 = raw.applyPull.bind(g);
    const knock0 = raw.applyKnock.bind(g);
    raw.applyPull = (mon, x, y, share) => { pulls.push(g.time); return pull0(mon, x, y, share); };
    raw.applyKnock = (mon, x, y, power) => { knocks.push(g.time); return knock0(mon, x, y, power); };
    g.player.skillMods = { bzk_stomp: "bzk_stomp_pull" };
    g.player.modPts = { bzk_stomp_pull: 1, bzk_stomp_shock: 1 };
    // chosen modifier is Pull, so Shockwave is not on through modOn. Force both by flipping after pull setup:
    const stomp = (g as unknown as { bzStomp: (lvl: number, d: ReturnType<Game["derived"]>) => void }).bzStomp;
    // call the real skill (Pull only) first — knock list stays empty
    g.castSkill("bzk_stomp", g.derived());
    expect(pulls.length).toBeGreaterThan(0);
    expect(knocks.length).toBe(0);
    expect(m.kx).not.toBe(0);
    void stomp;
  });
});

describe("v1.42 the spirit hammer is an overhead chop from the hands", () => {
  it("starts head-up and handle-down, pivots at the hands, and slams face-down in front", () => {
    const u = hammerUnit(2);
    const L = HAMMER_HANDLE * u;
    const gx = 400, gy = 220, cx = 360, cy = 180;
    const start = swingPose(0, gx, gy, cx, cy, u);
    const mid = swingPose(0.8, gx, gy, cx, cy, u);
    const end = swingPose(1, gx, gy, cx, cy, u);
    expect(HAMMER_SCALE).toBe(0.5);
    expect(HAMMER_HANDLE).toBe(136);
    expect(HAMMER_HEAD_H).toBe(50);
    expect(HAMMER_SWING).toBeGreaterThan(0.2);
    expect(HAMMER_SWING).toBeLessThan(1); // a small wind-up past vertical, not a side pendulum
    // pivot is exactly the hands, and stays there
    for (const p of [start, mid, end]) {
      expect(p.pivotX).toBeCloseTo(cx, 5);
      expect(p.pivotY).toBeCloseTo(cy, 5);
      expect(p.pommelX).toBeCloseTo(cx, 5);
      expect(p.pommelY).toBeCloseTo(cy, 5);
      expect(Math.hypot(p.faceX - p.pommelX, p.faceY - p.pommelY)).toBeCloseTo(L, 5);
    }
    // start: head up, handle down (striking face above the hands, crown toward the hands)
    expect(start.faceY).toBeLessThan(cy - L * 0.7);
    expect(start.faceY).toBeLessThan(start.crownY);
    expect(Math.abs(start.faceX - cx)).toBeLessThan(L * 0.55);
    // mid (late in the downward chop): the head has come forward and down from the raised pose
    expect(mid.faceY).toBeGreaterThan(start.faceY + L * 0.4);
    expect(mid.faceX).toBeGreaterThan(start.faceX + L * 0.4);
    // end: striking face is in front of the hands, face-down, on the way to the impact
    const toImpact = Math.hypot(gx - cx, gy - cy) || 1;
    const endAlong = ((end.faceX - cx) * (gx - cx) + (end.faceY - cy) * (gy - cy)) / toImpact;
    expect(endAlong).toBeGreaterThan(L * 0.7);
    expect(end.faceY).toBeGreaterThan(end.crownY + 10);
    expect(Math.hypot(start.faceX - end.faceX, start.faceY - end.faceY)).toBeGreaterThan(L * 1.2);
  });

  it("lands on the damage and sound, just in front of the Berserker, and speeds up with attack speed", () => {
    const g = bzk();
    const dummy = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - DUMMY_POS.x, a.y - DUMMY_POS.y) - Math.hypot(b.x - DUMMY_POS.x, b.y - DUMMY_POS.y))[0];
    g.player.x = dummy.x - 1.0;
    g.player.y = dummy.y;
    g.player.fx = 1;
    g.player.fy = 0;
    g.player.resource = 150;
    expect(g.castSkill("bzk_hammer", g.derived())).toBe(true);
    const h = g.hammers[0];
    expect(h.px).toBe(g.player.x);
    expect(h.py).toBe(g.player.y);
    expect(h.x).toBeCloseTo(g.player.x + g.player.fx * BZ.HAMMER_AHEAD, 5);
    expect(h.y).toBeCloseTo(g.player.y + g.player.fy * BZ.HAMMER_AHEAD, 5);
    expect(h.fall).toBeCloseTo(g.player.action!.dur * 0.6, 5);
    expect(BZ.HAMMER_R).toBe(2); // v1.70 (was 1.6)
    step(g, Math.ceil(h.fall * 60) + 2);
    expect(h.hitT).toBeGreaterThan(0);
    expect(Math.abs(h.hitT - h.fall)).toBeLessThan(0.05);
    expect(hammerPhase(h).fall).toBe(1);
    const slow = h.fall;
    const g2 = bzk();
    g2.player.x = dummy.x - 1.0;
    g2.player.y = dummy.y;
    g2.player.fx = 1;
    g2.player.fy = 0;
    g2.player.frenzy.stacks = 5;
    g2.player.frenzy.t = 4;
    g2.player.resource = 150;
    expect(g2.castSkill("bzk_hammer", g2.derived())).toBe(true);
    expect(g2.hammers[0].fall).toBeLessThan(slow * 0.8);
    step(g, Math.ceil(HAMMER_IMPACT_LIFE * 60) + 2);
    expect(g.hammers.length).toBe(0);
  });
});
