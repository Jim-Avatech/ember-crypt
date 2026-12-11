// v1.46: Chain Blades spin out and sweep around the caster. No homing, per-enemy hit cooldown, blades don't stack on one target.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import { makeItem } from "../src/data/items";
import { generateTown } from "../src/map";
import { SKILL_BY_ID } from "../src/data/skills";
import * as BZ from "../src/data/berserker";
import swSrc from "../public/sw.js?raw";
import bzkSrc from "../src/data/berserker.ts?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };

function bzk(mods: Record<string, number> = {}) {
  const g = new Game(events, null, 11, { cls: "berserker", name: "Bjorn" });
  const p = g.player;
  p.level = 40;
  p.base = { str: 120, dex: 80, vit: 80, ene: 10 };
  p.skills = { bzk_chains: 10, ...mods };
  p.equip.main = makeItem("great_sword", 20);
  p.slots = ["bzk_chains", null, null];
  p.resource = 150;
  p.hp = 9999;
  p.skillPoints = 80;
  g.goTown(true);
  g.goDungeon(1);
  g.monsters.length = 0;
  g.level = generateTown();
  const free = (x: number, y: number) => {
    for (let dx = -5; dx <= 5; dx += 0.5) for (let dy = -5; dy <= 5; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  for (let y = 6; y < g.level.h - 6; y++) for (let x = 6; x < g.level.w - 6; x++) {
    if (free(x + 0.5, y + 0.5)) { p.x = x + 0.5; p.y = y + 0.5; p.fx = 1; p.fy = 0; return g; }
  }
  throw new Error("no floor");
}
function place(g: Game, x: number, y: number): Monster {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn("zombie", 10, x, y, 99);
  m.hp = m.maxHp = 1e8;
  m.defense = 0;
  m.dmgMin = m.dmgMax = 0;
  m.state = "idle";
  m.def = { ...m.def, speed: 0 };
  return m;
}
function hookHits(g: Game) {
  let hits = 0;
  const times: number[] = [];
  const g2 = g as unknown as { playerHit: (...a: unknown[]) => boolean };
  const ph = g2.playerHit.bind(g);
  g2.playerHit = (...a: unknown[]) => { hits++; times.push(g.time); return ph(...a); };
  return { count: () => hits, times: () => times };
}

describe("v1.46 release", () => {
  it("version, patch note, cache v83+, save version unchanged", () => {
    expect(GAME_VERSION >= "1.46").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.46")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/spin/i);
    expect(txt).toMatch(/home/i);
    expect(txt).toMatch(/saves are untouched/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(8[3-9]|9\d)))/);
    expect(SAVE_VERSION).toBe(8);
  });

  it("the skill text no longer talks about lashing or picking targets, and only the Berserker has this skill", () => {
    const s = SKILL_BY_ID.bzk_chains;
    expect(s.cls).toBe("berserker");
    const txt = `${s.blurb} ${s.effect?.(10) ?? ""} ${s.mods?.map((m) => `${m.blurb} ${m.effect?.(1, 10) ?? ""}`).join(" ")}`;
    expect(txt).toMatch(/spin/i);
    expect(txt).not.toMatch(/lash|home|homing|up to \d+ enemies/i);
    expect(txt).toMatch(/sweep|spin out/i);
    expect(BZ.CHAINS_BLADES).toBe(3);
    expect(BZ.CHAINS_HIT_CD).toBe(0.35); // v1.70 (was 0.45)
    expect(bzkSrc).not.toMatch(/CHAINS_TARGETS|CHAINS_TICK/);
    expect(gameSrc).not.toMatch(/bzChainsLash|spawnLash/);
  });
});

describe("v1.46 Chain Blades sweep a set orbit and do not home in", () => {
  it("spawns a fixed ring of blades that spin out from the caster", () => {
    const g = bzk();
    expect(g.castSkill("bzk_chains", g.derived())).toBe(true);
    const z = g.bzZones.find((q) => q.k === "chains")!;
    expect(z.blades).toHaveLength(3);
    const start = z.blades!.map((b) => b.a);
    tick(g, 0.3);
    expect(z.blades!.every((b) => b.r > 1)).toBe(true);
    expect(z.blades!.some((b, i) => b.a !== start[i])).toBe(true);
  });

  it("More Blades adds a fourth spinning blade", () => {
    const g = bzk();
    g.player.skillPoints = 10;
    expect(g.learnMod("bzk_chains", "bzk_chains_more")).toBe(true);
    expect(g.castSkill("bzk_chains", g.derived())).toBe(true);
    expect(g.bzZones[0].blades).toHaveLength(4);
  });

  it("a single target is hit clearly less often than the old 10 homing lashes (was 10 hits / ~1145 dmg)", () => {
    const g = bzk();
    const m = place(g, g.player.x + 2.2, g.player.y);
    const h = hookHits(g);
    expect(g.castSkill("bzk_chains", g.derived())).toBe(true);
    tick(g, 2.15);
    // v1.45 baseline: 10 hits, avg 1145 dmg. After: 4 hits, 440 dmg in the seeded probe.
    expect(h.count()).toBeGreaterThanOrEqual(3);
    expect(h.count()).toBeLessThanOrEqual(8); // v1.70: 3 s of blades, 0.3 s per-enemy cooldown (was 5)
    expect(m.maxHp - m.hp).toBeLessThan(2000);
    // per-enemy cooldown: hits are at least ~0.3 s apart
    const ts = h.times();
    for (let i = 1; i < ts.length; i++) expect(ts[i] - ts[i - 1]).toBeGreaterThan(0.25);
  });

  it("a pack still takes a reasonable amount of damage, spread across the enemies (was 30 hits / ~3441 total)", () => {
    const g = bzk();
    const mobs = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return place(g, g.player.x + Math.cos(a) * 2.4, g.player.y + Math.sin(a) * 2.4);
    });
    const h = hookHits(g);
    expect(g.castSkill("bzk_chains", g.derived())).toBe(true);
    tick(g, 2.15);
    const dmgs = mobs.map((m) => m.maxHp - m.hp);
    const hitCount = dmgs.filter((d) => d > 0).length;
    // v1.45 baseline: 30 hits, 3441 total, uneven (347–828 per target). After: 24 hits, 2992 total, more even.
    expect(h.count()).toBeGreaterThanOrEqual(18);
    expect(h.count()).toBeLessThanOrEqual(45); // v1.70 (was 30)
    expect(hitCount).toBeGreaterThanOrEqual(5);
    expect(dmgs.reduce((a, b) => a + b, 0)).toBeGreaterThan(2000);
  });

  it("several blades do not stack onto one target in the same moment", () => {
    const g = bzk();
    place(g, g.player.x + 2.2, g.player.y);
    const h = hookHits(g);
    expect(g.castSkill("bzk_chains", g.derived())).toBe(true);
    tick(g, 2.15);
    const ts = h.times();
    expect(ts.length).toBeGreaterThan(1);
    // no two hits in the same frame or within a sliver of a second
    for (let i = 1; i < ts.length; i++) expect(ts[i] - ts[i - 1]).toBeGreaterThan(0.2);
  });
});
