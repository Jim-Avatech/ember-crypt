// v1.77: Eviscerate, the 4th Wildlance Combat skill
import { describe, expect, it } from "vitest";
import * as WL from "../src/data/wildlance";
import { SKILL_BY_ID, SKILLS } from "../src/data/skills";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import swSrc from "../public/sw.js?raw";
import { Game, type GameEvents, type Monster } from "../src/game";
import { evisStops, onScreen } from "../src/wlGame";
import { makeWl, WL_EVIS, type WlBuild } from "./wlSim";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const cast = { ...idle, skills: [true, false, false] };
const HIDDEN = { x: 9.5, y: 21.3 }; // behind the dummy-yard palisade (see v1.75)
const NEAR = { x: 9.5, y: 17.5 };
const SIDE = { x: 12.5, y: 15.5 };
const FAR = { x: 7, y: 14 };

function hero(b: WlBuild = WL_EVIS, L = 30) {
  const g = new Game(events, null, 7, { cls: "wildlance", name: "" });
  g.goTown(true);
  makeWl(g, L, b);
  const p = g.player;
  p.x = 9.5; p.y = 16.6; p.fx = 0; p.fy = -1;
  return g;
}
function place(g: Game, spots: { x: number; y: number }[]): Monster[] {
  const ds = g.monsters.filter((m) => m.dummy);
  ds.forEach((m, i) => {
    const s = spots[i];
    if (s) { m.x = s.x; m.y = s.y; m.home = { x: s.x, y: s.y }; m.state = "idle" as Monster["state"]; }
    else { m.x = -50 - i; m.y = -50; m.home = { x: m.x, y: m.y }; }
  });
  return ds.slice(0, spots.length);
}
const host = (g: Game) => g as unknown as Parameters<typeof evisStops>[0];
const basic: WlBuild = { ...WL_EVIS, combatMod: "wl_evis_twin" };

describe("v1.77 Eviscerate skill", () => {
  it("is a 4th Wildlance Combat skill with 3 mods, costs 40 Surge, Bloodrush is the spend-all", () => {
    const s = SKILL_BY_ID.wl_evis;
    expect(s.name).toBe("Eviscerate");
    expect(s.tab).toBe("lcombat");
    expect(s.resCost?.(1)).toBe(40);
    expect(s.mods!.map((m) => m.id)).toEqual(["wl_evis_blood", "wl_evis_twin", "wl_evis_shadow"]);
    expect(s.mods!.find((m) => m.spendAll)!.id).toBe("wl_evis_blood");
    expect(SKILLS.filter((x) => x.cls === "wildlance" && x.tab === "lcombat").map((x) => x.id)).toEqual(expect.arrayContaining(["wl_fall", "wl_nova", "wl_lance", "wl_evis"]));
    expect(s.effect!(1)).toContain("never through walls");
  });
  it("damage numbers and cut counts", () => {
    expect(WL.evisDmg(1)).toBe(340);
    expect(WL.evisDmg(20)).toBe(340 + 63 * 19);
    expect(WL.EVIS_HITS).toBe(5);
    expect(WL.bloodrushCuts(1)).toBe(5);
    expect(WL.bloodrushCuts(3)).toBe(9);
    expect(WL.bloodrushCuts(3.75)).toBe(10);
    expect(WL.bloodrushCuts(99)).toBe(WL.EVIS_MAX_HITS);
    expect(WL.EVIS_MAX_HITS).toBe(10);
    expect(WL.evisVsElite()).toBeLessThan(1);
  });
});

describe("v1.77 Eviscerate targets", () => {
  it("never picks an enemy behind a wall", () => {
    const g = hero();
    const [hid, near] = place(g, [HIDDEN, NEAR]);
    const st = evisStops(host(g), 5, WL.EVIS_RANGE, 1);
    expect(st.map((s) => s.m)).not.toContain(hid);
    expect(st[0].m).toBe(near);
  });
  it("visits every visible enemy once before any repeat, nearest first; spare cuts repeat at the lower share", () => {
    const g = hero();
    const [near, side, far] = place(g, [NEAR, SIDE, FAR]);
    const st = evisStops(host(g), 5, WL.EVIS_RANGE, 2);
    expect(st.length).toBe(5);
    expect(st[0].m).toBe(near);
    expect(new Set(st.slice(0, 3).map((s) => s.m))).toEqual(new Set([near, side, far]));
    expect(st.slice(0, 3).every((s) => s.k === 2)).toBe(true);
    expect(st[3].k).toBeCloseTo(2 * WL.EVIS_REPEAT, 6);
  });
  it("caps the hits and ignores enemies out of range or off screen", () => {
    const g = hero();
    place(g, [NEAR, SIDE, FAR]);
    expect(evisStops(host(g), 2, WL.EVIS_RANGE, 1).length).toBe(2);
    const off = { x: g.player.x + 14, y: g.player.y - 14 };
    expect(onScreen(g.player.x, g.player.y, off)).toBe(false);
  });
});

describe("v1.77 Eviscerate cast", () => {
  it("no enemy in sight: no cast, no Surge spent", () => {
    const g = hero(basic);
    place(g, [HIDDEN]);
    g.player.resource = 100;
    g.update(1 / 60, cast);
    expect(g.player.action?.type).not.toBe("zip");
    expect(g.player.resource).toBeGreaterThanOrEqual(99);
    expect(g.camLock).toBeNull();
  });
  it("spends 40 Surge, locks the camera, zips, can't be hurt, cuts, then comes home and frees the camera", () => {
    const g = hero(basic);
    const ms = place(g, [NEAR, SIDE, FAR]);
    const hp0 = ms.map((m) => m.hp);
    g.player.resource = 100;
    const start = { x: g.player.x, y: g.player.y };
    g.update(1 / 60, cast);
    expect(g.player.action?.type).toBe("zip");
    const stops = (g.player.action as unknown as { stops: { m: Monster }[] }).stops;
    expect(stops.length).toBe(5);
    expect(new Set(stops.map((s) => s.m))).toEqual(new Set(ms));
    const slashes = new Set<unknown>();
    expect(g.player.resource).toBeCloseTo(60, 0);
    expect(g.camLock).toEqual(start);
    let life = g.player.hp;
    let moved = 0;
    let t = 0;
    const big = { ar: 9999, mlvl: 60, dmgMin: 50, dmgMax: 50, elem: "phys" as never, big: true };
    while (g.player.action?.type === "zip" && t < 3) {
      g.update(1 / 60, idle);
      t += 1 / 60;
      for (const f of g.wlFx) if (f.k === "slash") slashes.add(f);
      moved = Math.max(moved, Math.hypot(g.player.x - start.x, g.player.y - start.y));
      if (g.player.action?.type === "zip") expect(g.camLock).toEqual(start);
      if (g.player.action?.type === "zip") g.hurtPlayer(big, g.derived(), false, "melee");
      expect(g.player.hp).toBeGreaterThanOrEqual(life); // life regen only, never a hit
      life = g.player.hp;
    }
    expect(t).toBeGreaterThan(0.5);
    expect(t).toBeLessThan(1.25);
    expect(moved).toBeGreaterThan(1.5);
    expect(g.player.x).toBeCloseTo(start.x, 3);
    expect(g.player.y).toBeCloseTo(start.y, 3);
    g.update(1 / 60, idle);
    expect(g.camLock).toBeNull();
    expect(slashes.size, "one slash per cut").toBe(5);
    expect(ms.some((m, i) => m.hp < hp0[i] || m.hp === m.maxHp)).toBe(true);
  });
  it("Bloodrush pours the whole bar in for more cuts", () => {
    const g = hero();
    place(g, [NEAR, SIDE, FAR]);
    g.player.resource = 120;
    g.update(1 / 60, cast);
    const a = g.player.action as { type: string; stops: unknown[] };
    expect(a.type).toBe("zip");
    expect(a.stops.length).toBe(WL.bloodrushCuts(3));
    expect(g.player.resource).toBeLessThan(1);
  });
});

describe("v1.77 release", () => {
  it("version, patch note and cache", () => {
    expect(GAME_VERSION).toMatch(/^1\.\d+$/);
    const n = PATCH_NOTES.findIndex((x) => x.version === "1.77");
    expect(n).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[n].date).toBe("2026-12-31");
    expect(swSrc).toMatch(/ember-crypt-shell-v1\d\d/);
  });
});
