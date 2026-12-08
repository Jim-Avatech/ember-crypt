// v1.45: Earthquake lava rifts, Ground Stomp dirt splash, iron Chain Blades, Berserker fiery mane.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import { makeItem } from "../src/data/items";
import { generateTown } from "../src/map";
import swSrc from "../public/sw.js?raw";
import vfxSrc from "../src/vfx.ts?raw";
import lookSrc from "../src/berserkerLook.ts?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };

function berserker() {
  const g = new Game(events, null, 11, { cls: "berserker", name: "Bjorn" });
  const p = g.player;
  p.level = 40;
  p.base = { str: 120, dex: 80, vit: 80, ene: 10 };
  p.skills = { bzk_bash: 10, bzk_stomp: 10, bzk_quake: 10, bzk_chains: 10 };
  p.equip.main = makeItem("great_sword", 20);
  p.slots = ["bzk_stomp", "bzk_quake", "bzk_chains"];
  p.resource = 150;
  p.hp = 9999;
  p.skillPoints = 80;
  g.goTown(true);
  return g;
}
function learnMod(g: Game, skill: string, mod: string) {
  g.player.skillPoints = Math.max(g.player.skillPoints, 8);
  expect(g.learnMod(skill, mod)).toBe(true);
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
function place(g: Game, x: number, y: number): Monster {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn("zombie", 10, x, y, 99);
  m.hp = m.maxHp = 1e8;
  m.defense = 0;
  m.dmgMin = m.dmgMax = 0;
  m.state = "idle";
  m.def = { ...m.def, speed: 0 };
  return m;
}

describe("v1.45 release", () => {
  it("version, patch note, cache v82+, save version unchanged", () => {
    expect(GAME_VERSION >= "1.45").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.45")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/rift/i);
    expect(txt).toMatch(/splash/i);
    expect(txt).toMatch(/cleaver/i);
    expect(txt).toMatch(/mane|hair/i);
    expect(txt).toMatch(/saves are untouched/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(8[2-9]|9\d)))/);
    expect(SAVE_VERSION).toBe(8);
  });

  it("drops the mock URL flags, the unpicked variants, the old red rays and the glowing eyes", () => {
    expect(vfxSrc).not.toMatch(/parseFx|quakefx|stompfx|chainsfx|hairfx/);
    expect(vfxSrc).not.toMatch(/FxVariant|export const FX/);
    expect(lookSrc).not.toMatch(/burning eyes|FX\.hair/);
    expect(gameSrc).not.toMatch(/tint: "blood"/);
    expect(gameSrc).not.toMatch(/FX\.(quake|stomp|chains)/);
  });
});

describe("v1.45 picked VFX is the default (visual only)", () => {
  it("Earthquake spawns lava-rift ground fx, not the old orange ring", () => {
    const g = berserker();
    arena(g);
    g.rings = [];
    expect(g.castSkill("bzk_quake", g.derived())).toBe(true);
    expect(g.gfx.some((f) => f.k === "quake")).toBe(true);
    const q = g.gfx.find((f) => f.k === "quake")!;
    expect(q.cracks.length).toBeGreaterThan(2);
    expect(q.parts.length).toBeGreaterThan(0);
    expect(g.rings.filter((r) => r.color.startsWith("rgba(200,120,60,") || r.color.startsWith("rgba(190,110,50,")).length).toBe(0);
    tick(g, 0.6);
    expect(g.gfx.some((f) => f.k === "quake" && f.pulses >= 1)).toBe(true);
  });

  it("Ground Stomp spawns a dirt splash and records Pull reach for the hint", () => {
    const g = berserker();
    arena(g);
    learnMod(g, "bzk_stomp", "bzk_stomp_pull");
    g.rings = [];
    expect(g.castSkill("bzk_stomp", g.derived())).toBe(true);
    const s = g.gfx.find((f) => f.k === "stomp");
    expect(s).toBeTruthy();
    expect(s!.pull).toBeGreaterThan(0);
    expect(s!.parts.some((p) => p.k === "clod" || p.k === "rock" || p.k === "dust")).toBe(true);
    expect(s!.cracks.length).toBe(0); // dirt splash, not the unpicked crack-star
  });

  it("Chain Blades spawn spinning blades, not red death-ray zaps", () => {
    const g = berserker();
    arena(g);
    g.zaps = [];
    place(g, g.player.x + 2, g.player.y);
    expect(g.castSkill("bzk_chains", g.derived())).toBe(true);
    const z = g.bzZones.find((q) => q.k === "chains");
    expect(z?.blades?.length).toBeGreaterThanOrEqual(3);
    tick(g, 0.4);
    expect(g.zaps.filter((q) => (q as { tint?: string }).tint === "blood").length).toBe(0);
  });
});
