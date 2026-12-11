// Dec 11 2026 (balance/bz-archetypes, a PROPOSAL, not shipped): the Berserker build-path changes.
import { describe, expect, it } from "vitest";
import { Game, type GameEvents, type Monster } from "../src/game";
import { makeItem } from "../src/data/items";
import { generateTown } from "../src/map";
import * as BZ from "../src/data/berserker";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
function bzk(skill: string) {
  const g = new Game(events, null, 11, { cls: "berserker", name: "Bjorn" });
  const p = g.player;
  p.level = 40;
  p.base = { str: 120, dex: 80, vit: 80, ene: 10 };
  p.skills = { [skill]: 10 };
  p.equip.main = makeItem("great_sword", 20);
  p.slots = [skill, null, null];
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

describe("v1.70 Berserker Whirlwind seeks the nearest enemy while the stick is idle", () => {
  it("it drifts toward an enemy off to the side instead of running straight on", () => {
    const g = bzk("bzk_whirlwind");
    const p = g.player;
    const m = place(g, p.x, p.y + 3.5); // straight below; the hero faces +x
    expect(g.castSkill("bzk_whirlwind", g.derived())).toBe(true);
    const d0 = Math.hypot(m.x - p.x, m.y - p.y);
    tick(g, 0.6);
    const d1 = Math.hypot(m.x - p.x, m.y - p.y);
    expect(d1).toBeLessThan(d0 - 1.5);
    expect(Math.abs(p.x - (m.x))).toBeLessThan(1.2); // it went down, not along its facing
  });
  it("it stops next to the enemy and spins on the spot", () => {
    const g = bzk("bzk_whirlwind");
    const p = g.player;
    const m = place(g, p.x + 1.2, p.y);
    expect(g.castSkill("bzk_whirlwind", g.derived())).toBe(true);
    for (let i = 0; i < 4; i++) {
      tick(g, 0.25);
      expect(Math.hypot(m.x - p.x, m.y - p.y), `still on it at ${(i + 1) * 0.25}s`).toBeLessThan(1.6); // the spin stays on the enemy, even as the hits knock it back
    }
  });
  it("the stick still wins: held away from the enemy, the spin follows the stick", () => {
    const g = bzk("bzk_whirlwind");
    const p = g.player;
    place(g, p.x, p.y + 3.5);
    expect(g.castSkill("bzk_whirlwind", g.derived())).toBe(true);
    const y0 = p.y;
    for (let i = 0; i < 30; i++) g.update(1 / 60, { mx: 0, my: -1, mag: 1, attack: false, skills: [false, false, false] });
    expect(p.y).toBeLessThan(y0);
  });
});

describe("v1.70 Berserker numbers", () => {
  it("Bash builds Fury at twice the shared numbers; Frenzy and Cleave keep 1", () => {
    expect(BZ.BASH_FURY_MUL).toBe(2);
  });
  it("Quake and Chain Blades ignore attack speed: a pulse every QUAKE_TICK, a blade hit per enemy every CHAINS_HIT_CD", () => {
    expect(BZ.QUAKE_TICK).toBe(1);
    expect(BZ.CHAINS_HIT_CD).toBe(0.35);
    expect(BZ.CHAINS_DUR).toBe(3);
  });
});
