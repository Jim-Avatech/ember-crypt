// v1.69: Wildlance retune against moving enemies. Spearfield moves with her (up to 2, 4 tiles, 170%+3), Resonant Nova
// 220%+45, Sweeping Arc 90%+20, Flurry Jab 42%+1 (cap 55), Tempest 32%+5. Throwing (Skirmisher) numbers unchanged.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import * as WL from "../src/data/wildlance";
import { SKILL_BY_ID } from "../src/data/skills";
import { Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import { generateTown } from "../src/map";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const ALL = { wl_jab: 10, wl_sweep: 10, wl_skewer: 10, wl_fall: 10, wl_nova: 10, wl_lance: 10, wl_ward: 10, wl_tempo: 10, wl_mark: 10, wl_tempest: 10, wl_sky: 10, wl_conv: 10 };
type Fx = { k: string; x: number; y: number; pct: number; mult: number; r: number };
const fx = (g: Game) => (g as unknown as { wlFx: Fx[] }).wlFx;
function arena() {
  const g = new Game(events, null, 69, { cls: "wildlance", name: "Kaya" });
  const p = g.player;
  p.level = 40;
  p.base = { str: 90, dex: 90, vit: 60, ene: 10 };
  p.skills = { ...ALL };
  p.equip = { main: makeItem("spear", 24), chest: makeItem("armor", 10) };
  p.skillPoints = 80;
  g.goTown(true);
  g.goDungeon(1);
  g.monsters.length = 0;
  g.level = generateTown();
  const free = (x: number, y: number) => {
    for (let dx = -5; dx <= 5; dx += 0.5) for (let dy = -5; dy <= 5; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  outer: for (let y = 6; y < g.level.h - 6; y++) for (let x = 6; x < g.level.w - 6; x++) if (free(x + 0.5, y + 0.5)) { p.x = x + 0.5; p.y = y + 0.5; break outer; }
  return g;
}
const place = (g: Game, x: number, y: number) => { const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn("zombie", 10, x, y, 99); m.hp = m.maxHp = 1e7; m.dmgMin = m.dmgMax = 0; return m; };

describe("v1.69 release", () => {
  it("version 1.69, a dated plain patch note, cache v106, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.69);
    const n = PATCH_NOTES.find((x) => x.version === "1.69")!;
    expect(n.date).toBe("2026-12-09");
    const t = n.notes.join(" ");
    for (const w of [/Spearfield/, /Resonant Nova/, /Sweeping Arc/, /Jab.s Flurry/, /Tempest/, /saves are safe/i]) expect(t).toMatch(w);
    expect(n.notes.length).toBeLessThanOrEqual(7);
    expect(Number(swSrc.match(/ember-crypt-shell-v(\d+)/)![1])).toBeGreaterThanOrEqual(106);
    expect(SAVE_VERSION).toBe(8);
  });
  it("patch notes stay newest first", () => {
    const v = PATCH_NOTES.map((n) => Number(n.version));
    expect(v).toEqual([...v].sort((a, b) => b - a));
  });
});

describe("v1.69 numbers", () => {
  it("melee and Spearfield up, Flurry and Tempest down", () => {
    expect(WL.fieldPct(1)).toBe(170); expect(WL.fieldPct(11)).toBe(200);
    expect(WL.FIELD_R).toBe(4); expect(WL.FIELD_MAX).toBe(2);
    expect(WL.novaDmg(1)).toBe(220); expect(WL.novaDmg(11)).toBe(670);
    expect(WL.sweepDmg(1)).toBe(90); expect(WL.sweepDmg(11)).toBe(290);
    expect(WL.flurryPct(1)).toBe(42); expect(WL.flurryPct(11)).toBe(52); expect(WL.flurryPct(20)).toBe(55);
    expect(WL.tempestDmg(1)).toBe(32); expect(WL.tempestDmg(11)).toBe(82);
  });
  it("the Skirmisher's throwing numbers are unchanged", () => {
    expect(WL.skewerDmg(1)).toBe(80); expect(WL.skewerDmg(11)).toBe(170);
    expect(WL.splinterPct(1)).toBe(45);
    expect(WL.SPLINTER_N).toBe(3);
    expect(WL.fallDmg(11)).toBe(WL.fallDmg(1) + 10 * (WL.fallDmg(2) - WL.fallDmg(1)));
    expect(WL.JAV_THROW).toBe(1.1);
  });
  it("Spearfield's text says it moves with you, up to 2", () => {
    const m = SKILL_BY_ID.wl_nova.mods!.find((x) => x.id === "wl_nova_field")!;
    expect(m.effect!(1, 10)).toMatch(/170% weapon damage every 0.5s within 4 tiles for 4s · moves with you · up to 2 at once/);
  });
});

describe("v1.69 Spearfield moves with her", () => {
  it("the field follows her, and a third cast pushes out the oldest", () => {
    const g = arena();
    g.player.skillPoints = 20;
    expect(g.learnMod("wl_nova", "wl_nova_field")).toBe(true);
    const p = g.player;
    place(g, p.x + 1.5, p.y);
    const cast = () => { p.resource = 40; p.action = null; expect(g.castSkill("wl_nova", g.derived())).toBe(true); tick(g, 0.6); };
    cast();
    const f0 = fx(g).find((f) => f.k === "field")!;
    expect(f0.r).toBe(4);
    expect(f0.pct).toBe(0);
    expect(f0.mult).toBeCloseTo(WL.fieldPct(g.modLevel("wl_nova")) / 100, 6);
    p.x += 2; p.y += 1;
    tick(g, 0.1);
    expect(Math.hypot(f0.x - p.x, f0.y - p.y)).toBeLessThan(1e-6);
    cast();
    expect(fx(g).filter((f) => f.k === "field").length).toBe(2);
    cast();
    const fields = fx(g).filter((f) => f.k === "field");
    expect(fields.length).toBe(2);
    expect(fields).not.toContain(f0);
  });
});
