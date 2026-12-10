// v1.68: the shield update. One-hand javelin, Ward pays off with a shield, Steady on every shield (every class),
// quiet small hits (every class), Splinter makes 3 shards that build no Surge.
import { describe, expect, it } from "vitest";
import { BASE_BY_ID, CLASS_USE, makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import * as WL from "../src/data/wildlance";
import { SKILL_BY_ID } from "../src/data/skills";
import { BAL } from "../src/balance";
import { Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import { generateTown } from "../src/map";
import { wlDefense, wlState } from "../src/wlGame";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";

let shakes: number[] = [];
const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake(n: number) { shakes.push(n); } } as GameEvents;
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const ALL = { wl_jab: 10, wl_sweep: 10, wl_skewer: 10, wl_fall: 10, wl_nova: 10, wl_lance: 10, wl_ward: 10, wl_tempo: 10, wl_mark: 10, wl_tempest: 10, wl_sky: 10, wl_conv: 10 };
type Cls = "wildlance" | "wizard" | "berserker";

function hero(cls: Cls, shield: boolean, main = cls === "wildlance" ? "javelin" : cls === "wizard" ? "wand" : "sword") {
  const g = new Game(events, null, 68, { cls, name: "T" });
  const p = g.player;
  p.level = 40;
  p.base = { str: 120, dex: 90, vit: 60, ene: 10 };
  if (cls === "wildlance") p.skills = { ...ALL };
  p.equip = { main: makeItem(main, 24), chest: makeItem("armor", 10), ...(shield ? { off: makeItem("shield", 10) } : {}) };
  p.skillPoints = 80;
  g.goTown(true);
  g.goDungeon(1);
  g.monsters.length = 0;
  g.level = generateTown();
  const free = (x: number, y: number) => {
    for (let dx = -4; dx <= 4; dx += 0.5) for (let dy = -4; dy <= 4; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  outer: for (let y = 5; y < g.level.h - 5; y++) for (let x = 5; x < g.level.w - 5; x++) if (free(x + 0.5, y + 0.5)) { p.x = x + 0.5; p.y = y + 0.5; break outer; }
  return g;
}
const spawn = (g: Game, kind: string, x: number, y: number) => (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn(kind, 10, x, y, 99);
const hurt = (g: Game, dmg: number, elem: "phys" | "cold" = "phys") => g.hurtPlayer({ ar: 0, mlvl: 1, dmgMin: dmg, dmgMax: dmg, elem, big: false }, g.derived(), false, "area");

describe("v1.68 release", () => {
  it("version 1.68, a dated plain patch note, cache v105, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.68);
    const n = PATCH_NOTES.find((x) => x.version === "1.68")!;
    expect(n.date).toMatch(/^2026-12-\d\d$/);
    const t = n.notes.join(" ");
    for (const w of [/Javelin/i, /Ward/, /Steady/, /shake/i, /Splinter/, /saves are safe/i]) expect(t).toMatch(w);
    expect(n.notes.length).toBeLessThanOrEqual(7);
    expect(Number(swSrc.match(/ember-crypt-shell-v(\d+)/)![1])).toBeGreaterThanOrEqual(105);
    expect(SAVE_VERSION).toBe(8);
  });
  it("patch notes stay newest first", () => {
    const v = PATCH_NOTES.map((n) => Number(n.version));
    expect(v).toEqual([...v].sort((a, b) => b - a));
  });
});

describe("v1.68 one-hand javelin", () => {
  it("javelin: 0.45 s and ×1.25 damage (was 0.54 s, ×1.05); still one-handed", () => {
    const j = BASE_BY_ID.javelin;
    expect(j.speed).toBe(0.45);
    expect(j.dmgMul).toBe(1.25);
    expect(j.hands).toBe(1);
  });
  it("Wildlance throws hit ×1.1 with a javelin, not with a polearm", () => {
    const mult = (main: string) => {
      const g = hero("wildlance", false, main);
      const p = g.player;
      spawn(g, "zombie", p.x + 3, p.y);
      expect(g.castSkill("wl_skewer", g.derived())).toBe(true);
      for (let i = 0; i < 60; i++) {
        g.update(1 / 60, idle);
        const q = (g as unknown as { projectiles: { wl?: { mult: number } }[] }).projectiles.find((x) => x.wl);
        if (q) return q.wl!.mult;
      }
      return undefined;
    };
    expect(mult("javelin")).toBeCloseTo(WL.JAV_THROW, 6);
    expect(mult("glaive")).toBeCloseTo(1, 6);
  });
  it("Elemental Ward with a shield: defense ×1.5 and +5% attack speed", () => {
    const ward = (shield: boolean) => {
      const g = hero("wildlance", shield);
      const before = g.derived();
      wlState(g.player).ward = 30;
      const after = g.derived();
      return { def: after.def - before.def, ias: after.ias - before.ias, wd: wlDefense(g as never).def };
    };
    const a = ward(false);
    const b = ward(true);
    expect(b.ias - a.ias).toBeCloseTo(0.05, 4); // Derived.ias is a fraction
    expect(b.wd / a.wd).toBeCloseTo(WL.WARD_SHIELD_DEF, 6);
    expect(SKILL_BY_ID.wl_ward.effect!(1)).toMatch(/with a shield: defense ×1\.5 and \+5% attack speed/);
    expect(b.def).toBeGreaterThan(a.def);
  });
});

describe("v1.68 Steady (every shield, every class)", () => {
  for (const cls of ["wildlance", "wizard", "berserker"] as Cls[]) {
    it(`${cls}: a shield halves chill (1.5 s -> 0.75 s)`, () => {
      const a = hero(cls, false);
      hurt(a, 1, "cold");
      expect(a.player.chillT).toBeCloseTo(1.5, 6);
      const b = hero(cls, true);
      hurt(b, 1, "cold");
      expect(b.player.chillT).toBeCloseTo(1.5 * BAL.steadyChill, 6);
      expect(b.player.chillT).toBeCloseTo(0.75, 6);
    });
    it(`${cls}: a shield stops a charger's shove (the hit still lands)`, () => {
      const moved = (shield: boolean) => {
        const g = hero(cls, shield);
        const p = g.player;
        p.hp = 1e6;
        const m = spawn(g, "knight", p.x + 0.9, p.y);
        m.charging = 0.5; m.cdx = -1; m.cdy = 0; m.state = "chase";
        const x0 = p.x, y0 = p.y, hp0 = p.hp;
        g.update(1 / 60, idle);
        return { d: Math.hypot(p.x - x0, p.y - y0), hit: p.hp < hp0, done: m.charging <= 0 };
      };
      const a = moved(false);
      const b = moved(true);
      expect(a.done && b.done).toBe(true);
      expect(a.d).toBeGreaterThan(0.4);
      expect(b.d).toBeLessThan(0.05);
      expect(b.hit).toBe(true);
    });
  }
  it("the shield card and the Item Guide say Steady", () => {
    expect(uiSrc).toMatch(/Steady:<\/b> charging monsters can't shove you · chill lasts half as long/);
    expect(CLASS_USE.shield).toMatch(/Steady/);
  });
});

describe("v1.68 quiet small hits (every class)", () => {
  for (const cls of ["wildlance", "wizard", "berserker"] as Cls[]) {
    it(`${cls}: under 10% of max life: no shake, no red flash; 10% or more: both`, () => {
      const g = hero(cls, false);
      const p = g.player;
      const max = g.derived().maxHp;
      shakes = []; p.flash = 0; p.hp = max;
      hurt(g, Math.max(1, Math.floor(max * 0.05)));
      expect(shakes.length).toBe(0);
      expect(p.flash).toBe(0);
      p.hp = max;
      hurt(g, Math.ceil(max * 0.2));
      expect(shakes.length).toBe(1);
      expect(p.flash).toBe(1);
    });
  }
});

describe("v1.68 Splinter", () => {
  it("3 shards, and the shards build no Surge", () => {
    const g = hero("wildlance", false, "glaive");
    g.player.skillPoints = 20;
    expect(g.learnMod("wl_skewer", "wl_skewer_splinter")).toBe(true);
    const p = g.player;
    const ms = [spawn(g, "zombie", p.x + 3, p.y), spawn(g, "zombie", p.x + 3.6, p.y + 0.6), spawn(g, "zombie", p.x + 3.6, p.y - 0.6), spawn(g, "zombie", p.x + 4.2, p.y)];
    for (const m of ms) { m.hp = m.maxHp = 1e7; m.defense = 0; m.dmgMin = m.dmgMax = 0; }
    p.resource = 0;
    const r = Math.random; Math.random = () => 0.01;
    try { expect(g.castSkill("wl_skewer", g.derived())).toBe(true); tick(g, 1); } finally { Math.random = r; }
    expect(ms.filter((m) => m.hp < m.maxHp).length).toBe(4);
    expect(p.resource).toBe(20); // first hit only (20); shards add nothing
    expect(SKILL_BY_ID.wl_skewer.mods!.find((m) => m.id === "wl_skewer_splinter")!.effect!(1, 10)).toMatch(/3 shards .* build no Surge/);
  });
});
