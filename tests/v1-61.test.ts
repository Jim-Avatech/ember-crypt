// v1.61: Lunge lands on arrival, modifier rank text, Heavy Skewer (Return Strike removed), Hilde's stock.
import { describe, expect, it } from "vitest";
import { makeItem, ITEM_BASES } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID, SKILLS } from "../src/data/skills";
import * as WL from "../src/data/wildlance";
import { CLASS_WEAPONS, Game, SAVE_VERSION, VENDOR_LEVEL_SLACK, migrateSave, type GameEvents, type Monster } from "../src/game";
import { generateTown } from "../src/map";
import { firstFloorOf } from "../src/data/acts";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const ALL = { wl_jab: 10, wl_sweep: 10, wl_skewer: 10, wl_fall: 10, wl_nova: 10, wl_lance: 10, wl_ward: 10, wl_tempo: 10, wl_mark: 10, wl_tempest: 10, wl_sky: 10, wl_conv: 10 };

function wl(level = 40) {
  const g = new Game(events, null, 61, { cls: "wildlance", name: "Kaya" });
  const p = g.player;
  p.level = level;
  p.base = { str: 90, dex: 90, vit: 60, ene: 10 };
  p.skills = { ...ALL };
  p.equip = { main: makeItem("spear", 24), chest: makeItem("armor", 10) };
  p.resource = 0;
  p.skillPoints = 80;
  g.goTown(true);
  return g;
}
function learnMod(g: Game, skill: string, mod: string, n = 1) {
  g.player.skillPoints = Math.max(g.player.skillPoints, 8);
  for (let i = 0; i < n; i++) expect(g.learnMod(skill, mod)).toBe(true);
  expect(g.modOn(skill, mod)).toBe(true);
}
function arena(g: Game) {
  g.goDungeon(1);
  g.monsters.length = 0;
  g.level = generateTown();
  const p = g.player;
  const free = (x: number, y: number) => {
    for (let dx = -6; dx <= 6; dx += 0.5) for (let dy = -4; dy <= 4; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  for (let y = 5; y < g.level.h - 5; y++) for (let x = 5; x < g.level.w - 5; x++) {
    if (free(x + 0.5, y + 0.5)) { p.x = x + 0.5; p.y = y + 0.5; return g; }
  }
  throw new Error("no open floor");
}
function place(g: Game, x: number, y: number): Monster {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn("zombie", 10, x, y, 99);
  m.hp = m.maxHp = 1e7;
  m.defense = 0;
  m.dmgMin = m.dmgMax = 0;
  m.state = "chase";
  return m;
}
function withRandom<T>(v: number, f: () => T): T {
  const r = Math.random;
  Math.random = () => v;
  try { return f(); } finally { Math.random = r; }
}
const lost = (m: Monster) => m.maxHp - m.hp;

describe("v1.61 release", () => {
  it("version, patch note, cache v98, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.61);
    const note = PATCH_NOTES.find((n) => n.version === "1.61")!;
    expect(note.title.toLowerCase()).toMatch(/lunge/);
    const text = note.notes.join(" ");
    expect(text).toMatch(/Heavy Skewer/);
    expect(text).toMatch(/Return Strike/);
    expect(text).toMatch(/Hilde/);
    expect(text).toMatch(/saves are safe/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:9[89]))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.61 modifier rank text", () => {
  it("rank 1 and rank 2 read differently on every modifier whose numbers really rise", () => {
    const ids = ["wl_jab_lunge", "wl_lance_long", "wl_ward_fleet", "wl_tempest_linger", "wl_sky_beam", "wl_conv_over", "bzk_bash_concuss", "bzk_hammer_stagger", "bzk_stomp_quake"];
    for (const id of ids) {
      const m = SKILLS.flatMap((s) => s.mods ?? []).find((x) => x.id === id)!;
      expect(m, id).toBeTruthy();
      expect(m.effect!(1, 1), id).not.toBe(m.effect!(2, 1));
    }
  });
  it("Lunge range is +0.25 tiles a rank, capped at 5", () => {
    expect([1, 2, 3, 4].map(WL.lungeRange)).toEqual([3, 3.25, 3.5, 3.75]);
    expect(WL.lungeRange(9)).toBe(5);
    expect(WL.lungeRange(10)).toBe(5);
    expect(SKILL_BY_ID.wl_jab.mods!.find((m) => m.id === "wl_jab_lunge")!.effect!(2, 1)).toMatch(/3\.25/);
  });
});

describe("v1.61 Lunge", () => {
  it("the first jab lands on a target that keeps running, and the next two do not lunge again", () => {
    const g = arena(wl());
    learnMod(g, "wl_jab", "wl_jab_lunge");
    const p = g.player;
    const m = place(g, p.x + 3.6, p.y);
    withRandom(0.999, () => {
      g.castSkill("wl_jab", g.derived());
      for (let i = 0; i < 40; i++) {
        m.x += 7 / 60; // running away faster than she walks
        g.update(1 / 60, idle);
      }
    });
    expect(lost(m)).toBeGreaterThan(0);
    expect(p.wl!.combo).toBe(2);
    // beat two: no second dash, she walks in instead
    const x0 = p.x;
    m.x = p.x + 3.6;
    g.castSkill("wl_jab", g.derived());
    expect(p.wl!.combo).toBe(1);
    tick(g, 0.1);
    expect(p.x - x0).toBeLessThan(1.2);
  });
});

describe("v1.61 Heavy Skewer", () => {
  it("Return Strike is gone; Heavy Skewer is one harder hit, well under a double hit", () => {
    expect(SKILL_BY_ID.wl_skewer.mods!.map((m) => m.id)).toEqual(["wl_skewer_pierce", "wl_skewer_heavy", "wl_skewer_splinter"]);
    expect(WL.heavyPct(1)).toBe(45);
    expect(WL.heavyPct(2)).toBe(47);
    expect(WL.heavyPct(40)).toBe(70);
    const hit = (heavy: boolean) => {
      const g = arena(wl());
      if (heavy) learnMod(g, "wl_skewer", "wl_skewer_heavy");
      const p = g.player;
      const m = place(g, p.x + 3, p.y);
      withRandom(0.01, () => { g.castSkill("wl_skewer", g.derived()); tick(g, 1.2); });
      expect(g.projectiles.some((q) => q.wl && (q.wl as { ret?: boolean }).ret)).toBe(false);
      return lost(m);
    };
    const base = hit(false);
    const heavy = hit(true);
    expect(base).toBeGreaterThan(0);
    expect(heavy / base).toBeGreaterThan(1.3);
    expect(heavy / base).toBeLessThan(1.8);
  });
  it("a save with Return Strike points moves them to Heavy Skewer", () => {
    const g = wl();
    const s = JSON.parse(JSON.stringify(g.toSave()));
    s.player.skillMods = { wl_skewer: "wl_skewer_return" };
    s.player.modPts = { wl_skewer_return: 4 };
    const g2 = new Game(events, migrateSave(s)!);
    expect(g2.player.skillMods?.wl_skewer).toBe("wl_skewer_heavy");
    expect(g2.player.modPts?.wl_skewer_heavy).toBe(4);
    expect(g2.player.modPts?.wl_skewer_return).toBeUndefined();
    expect(g2.modLevel("wl_skewer")).toBe(4);
  });
});

describe("v1.61 Hilde's stock", () => {
  const slotsOf = (g: Game) => new Set(g.vendorStock.filter((q) => q.item.q !== "magic").map((q) => ITEM_BASES.find((b) => b.id === q.item.baseId)!.slot));
  for (const cls of ["barbarian", "amazon", "sorceress", "wizard", "berserker", "wildlance"] as const) {
    it(`${cls}: a plain base for every slot, the class's weapons, and a fresh magic roll each visit, within level + ${VENDOR_LEVEL_SLACK}`, () => {
      const g = new Game(events, null, 61, { cls, name: "T" });
      g.player.level = 12;
      const seen = new Set<string>();
      for (let visit = 0; visit < 4; visit++) {
        g.goTown(true);
        const plain = slotsOf(g);
        for (const s of ["armor", "helm", "shield", "gloves", "boots", "belt", "ring", "amulet", "weapon", "potion"]) expect(plain.has(s as never), `${cls} ${s}`).toBe(true);
        const bases = new Set(g.vendorStock.filter((q) => q.item.q !== "magic").map((q) => q.item.baseId));
        for (const w of CLASS_WEAPONS[cls]) expect(bases.has(w), `${cls} ${w}`).toBe(true);
        const magic = g.vendorStock.filter((q) => q.item.q === "magic");
        expect(magic.length).toBeGreaterThanOrEqual(2);
        for (const q of g.vendorStock) expect(q.item.ilvl ?? 0).toBeLessThanOrEqual(12 + VENDOR_LEVEL_SLACK);
        seen.add(magic.map((q) => q.item.baseId + q.item.uid).join(","));
        seen.add("sig:" + magic.map((q) => q.item.baseId + ":" + (q.item.aff ?? []).join("+")).join("|"));
      }
      expect(seen.size).toBeGreaterThanOrEqual(3);
    });
  }
  it("a new act rerolls the shop", () => {
    const g = new Game(events, null, 61, { cls: "barbarian", name: "T" });
    g.player.level = 12;
    g.goTown(true);
    g.goDungeon(5);
    const before = g.vendorStock;
    g.goDungeon(firstFloorOf(2));
    expect(g.vendorStock).not.toBe(before);
  });
});
