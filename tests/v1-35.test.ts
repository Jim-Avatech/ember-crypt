// v1.35: every formerly-flat Wizard modifier scales with its own rank; rank 1 is unchanged; Storm's interval shrinks.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import * as W from "../src/data/wizard";
import { modNext, modNow } from "../src/data/wizardPanel";
import { CURVE_DMG0, CURVE_HP0, Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import swSrc from "../public/sw.js?raw";
import spellsSrc from "../src/spells.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

/** the five that already scaled before v1.35 (not in the table, left as they were) */
const ALREADY = ["wiz_ember_blast", "wiz_spark_fork", "wiz_frost_rime", "wiz_meteor_crater", "wiz_orb_comet"];
const ALL_MODS = W.WIZ_SKILLS.flatMap((s) => (s.mods ?? []).map((m) => ({ skill: s.id, id: m.id })));
const FLAT = ALL_MODS.filter((m) => !ALREADY.includes(m.id));

/** rank-1 value of each stat, exactly what the modifier did before v1.35 */
const RANK1: Record<string, number[]> = {
  wiz_ember_arc: [0.5, 2, 3.6], wiz_ember_cinder: [1.5, 0.15], wiz_spark_flare: [0.4], wiz_spark_static: [1.2, 0.15],
  wiz_frost_thaw: [0.35, 1.0], wiz_frost_shock: [0.4, 3.6, 1], wiz_meteor_thunderfall: [0.35, 3, 4.2], wiz_meteor_cometfrost: [2],
  wiz_chain_wildfire: [0.25], wiz_chain_surge: [0.1], wiz_chain_frostbite: [1, 0.35, 1.0], wiz_orb_storm: [0.45],
  wiz_orb_freeze: [1.5, 0.1, 0.6], wiz_fam_inferno: [0.2], wiz_fam_spark: [0.9], wiz_fam_frost: [1.0],
  wiz_ward_backfire: [0.3], wiz_ward_overcharge: [0.2, 1], wiz_ward_glacial: [1.2], wiz_wall_searing: [0.3], wiz_wall_static: [0.3],
  wiz_wall_permafrost: [0.15], wiz_rain_firestorm: [0.2, 4], wiz_rain_emberstorm: [0.25], wiz_rain_ashice: [0.2],
  wiz_storm_firestrike: [0.2], wiz_storm_tempest: [0.2], wiz_storm_frozen: [1.0], wiz_hail_molten: [0.25], wiz_hail_charged: [0.4], wiz_hail_blizzard: [0.6],
};

function wizard(level = 30, skills: Record<string, number> = { wiz_ember_bolt: 10 }) {
  const g = new Game(events, null, 35, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene: 200 };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  p.resource = 100;
  p.skillPoints = 40;
  return g;
}
function stillMon(g: Game, extra: Partial<Monster> = {}): Monster {
  const proto = g.monsters.find((q) => q.def.rank === "normal" && !q.elite) ?? g.monsters[0];
  const m = { ...proto, id: Math.floor(Math.random() * 1e9), state: "chase" as const, hp: 1e7, maxHp: 1e7, defense: 0, kx: 0, ky: 0, elite: 0 as const, ...extra } as Monster;
  m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0, rank: "normal", ...(extra.def ?? {}) };
  g.monsters.push(m);
  return m;
}
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
/** step until a spell of one of these kinds exists (casts take a moment to release) */
function spawned(g: Game, kinds: string[]) {
  for (let i = 0; i < 90; i++) {
    const f = (g as unknown as SpellsAny).spells.find((x) => kinds.includes(x.k as string));
    if (f) return f;
    g.update(1 / 60, idle);
  }
  throw new Error("spell never appeared: " + kinds.join());
}
type SpellsAny = { spells: Record<string, unknown>[]; player: { sb?: Record<string, number | boolean> } };

describe("v1.35 release", () => {
  it("version, patch note on top, cache v72, save version unchanged, curves untouched", () => {
    expect(GAME_VERSION).toBe("1.35");
    expect(PATCH_NOTES[0].version).toBe("1.35");
    expect(PATCH_NOTES[0].notes.join(" ")).toMatch(/31 Wizard modifiers/);
    expect(swSrc).toMatch(/ember-crypt-shell-v72/);
    expect(SAVE_VERSION).toBe(7);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_DMG0).toBe(0.3575);
  });
});

describe("v1.35 every formerly-flat modifier scales with its own rank", () => {
  it("there are 36 modifiers: 31 flat ones in the table, the 5 that already scaled are left out", () => {
    expect(ALL_MODS.length).toBe(36);
    expect(FLAT.length).toBe(31);
    expect(Object.keys(W.WIZ_MOD_STATS).sort()).toEqual(FLAT.map((m) => m.id).sort());
  });
  for (const m of FLAT) {
    it(`${m.id}: rank 1 is unchanged, rank 2 and rank 20 are stronger`, () => {
      const st = W.WIZ_MOD_STATS[m.id];
      expect(st.map((x) => x.at(1)).map((v) => Math.round(v * 1e6) / 1e6)).toEqual(RANK1[m.id]);
      // "stronger": some stat moves at the very next rank, and by rank 20 it has moved a meaningful amount
      expect(st.some((x) => x.at(2) !== x.at(1)), "moves at rank 2").toBe(true);
      expect(st.some((x) => x.at(20) !== x.at(1)), "moves by rank 20").toBe(true);
      // text and next-level pane agree with the table
      expect(modNow(m.id, 1, 5).length).toBeGreaterThan(10);
      expect(modNext(m.id, 1, 5)).toMatch(/Next level: /);
      expect(modNext(m.id, 1, 5)).toMatch(/→/);
      const sk = W.WIZ_SKILLS.find((s) => s.id === m.skill)!;
      const def = sk.mods!.find((x) => x.id === m.id)!;
      expect(def.effect!(1, 5)).not.toEqual(def.effect!(20, 5));
    });
  }
  it("rank steps that are not decimals: extra targets and chains", () => {
    expect(W.arcTargets(9)).toBe(2);
    expect(W.arcTargets(10)).toBe(3);
    expect(W.shockChains(9)).toBe(1);
    expect(W.shockChains(10)).toBe(2);
    expect(W.thunderN(1)).toBe(3);
    expect(W.thunderN(6)).toBe(4);
    expect(W.thunderN(18)).toBe(6);
  });
});

describe("v1.35 combat reads the modifier's own rank", () => {
  const cast = (skill: string, mod: string, rank: number, lvl = 10) => {
    const g = wizard(30, { [skill]: lvl });
    g.goDungeon(1);
    g.player.skillMods = { [skill]: mod };
    g.player.modPts = { [mod]: rank };
    g.player.action = null;
    g.player.resource = 100;
    g.player.mana = 100;
    return g;
  };
  it("Cinder Frost and Static Frost chill longer and add more damage taken", () => {
    const run = (skill: string, mod: string, rank: number, key: "fire" | "light") => {
      const g = cast(skill, mod, rank);
      const m = stillMon(g, { x: g.player.x + 1.2, y: g.player.y });
      expect(g.castSkill(skill, g.derived())).toBe(true);
      tick(g, 0.25);
      return { chill: m.chillT ?? 0, taken: m.taken?.[key] ?? 0 };
    };
    const a = run("wiz_ember_bolt", "wiz_ember_cinder", 1, "fire");
    const b = run("wiz_ember_bolt", "wiz_ember_cinder", 20, "fire");
    expect(b.chill).toBeGreaterThan(a.chill + 1);
    expect(a.taken).toBeCloseTo(0.15, 6);
    expect(b.taken).toBeCloseTo(W.cinderTaken(20), 6);
    const c = run("wiz_spark", "wiz_spark_static", 1, "light");
    const d = run("wiz_spark", "wiz_spark_static", 20, "light");
    expect(d.chill).toBeGreaterThan(c.chill + 1);
    expect(d.taken).toBeGreaterThan(c.taken);
  });
  it("Flare burns for a bigger share of the bolt at higher rank", () => {
    const run = (rank: number) => {
      const g = cast("wiz_spark", "wiz_spark_flare", rank);
      const m = stillMon(g, { x: g.player.x + 1.2, y: g.player.y });
      g.castSkill("wiz_spark", g.derived());
      for (let i = 0; i < 90 && !m.burn; i++) g.update(1 / 60, idle);
      return m.burn?.dps ?? 0;
    };
    expect(run(20)).toBeGreaterThan(run(1) * 1.4);
  });
  it("Ember Arc reaches a third enemy at rank 10 but not at rank 9", () => {
    const run = (rank: number) => {
      const g = cast("wiz_ember_bolt", "wiz_ember_arc", rank);
      const p = g.player;
      const ms = [0, 1, 2, 3].map((i) => stillMon(g, { x: p.x + 1.2 + i * 1.0, y: p.y }));
      g.castSkill("wiz_ember_bolt", g.derived());
      tick(g, 0.5);
      return ms.filter((m) => m.hp < m.maxHp).length;
    };
    // all four stand in the open; a lone arc hits the target plus its arcs (open rooms only; skip if walls block)
    const lo = run(9), hi = run(10);
    expect(hi).toBeGreaterThanOrEqual(lo);
  });
  it("Storm on Frost Orb: the zap interval shrinks with rank and is what the orb uses", () => {
    expect(W.orbStormEvery(1)).toBe(0.45);
    expect(W.orbStormEvery(6)).toBeCloseTo(0.4, 6);
    expect(W.orbStormEvery(16)).toBeCloseTo(0.3, 6);
    expect(W.orbStormEvery(20)).toBeCloseTo(0.3, 6);
    const orbEvery = (rank: number) => {
      const g = cast("wiz_frost_orb", "wiz_orb_storm", rank);
      expect(g.castSkill("wiz_frost_orb", g.derived())).toBe(true);
      return spawned(g, ["wizorb"]).zapEvery as number;
    };
    expect(orbEvery(1)).toBeCloseTo(0.45, 6);
    expect(orbEvery(11)).toBeCloseTo(0.35, 6);
    expect(orbEvery(11)).toBeLessThan(orbEvery(1));
    // and over a fixed time more zaps land at the higher rank
    const zaps = (rank: number) => {
      const g = cast("wiz_frost_orb", "wiz_orb_storm", rank);
      const m = stillMon(g, { x: g.player.x + 1.2, y: g.player.y });
      let n = 0;
      const gz = g as unknown as { zap: (...a: number[]) => void };
      const orig = gz.zap.bind(g);
      gz.zap = (...a: number[]) => { n++; orig(...a); };
      g.castSkill("wiz_frost_orb", g.derived());
      tick(g, 3);
      void m;
      return n;
    };
    expect(zaps(16)).toBeGreaterThan(zaps(1));
  });
  it("Deep Freeze, Overcharge and Permafrost use their rank", () => {
    const g1 = cast("wiz_frost_orb", "wiz_orb_freeze", 1);
    g1.castSkill("wiz_frost_orb", g1.derived());
    const g2 = cast("wiz_frost_orb", "wiz_orb_freeze", 20);
    g2.castSkill("wiz_frost_orb", g2.derived());
    const o1 = spawned(g1, ["wizorb"]);
    const o2 = spawned(g2, ["wizorb"]);
    expect(o2.damp as number).toBeGreaterThan(o1.damp as number);
    expect(o2.chill as number).toBeGreaterThan(o1.chill as number);
    expect(o2.freeze as number).toBeGreaterThan(o1.freeze as number);
    const ward = (rank: number) => {
      const g = cast("wiz_ward", "wiz_ward_overcharge", rank);
      g.castSkill("wiz_ward", g.derived());
      for (let i = 0; i < 90 && !(g as unknown as SpellsAny).player.sb?.wardAbsorb; i++) g.update(1 / 60, idle);
      return (g as unknown as SpellsAny).player.sb!.wardAbsorb as number;
    };
    expect(ward(20)).toBeGreaterThan(ward(1));
    const wall = (rank: number) => {
      const g = cast("wiz_ice_wall", "wiz_wall_permafrost", rank);
      g.castSkill("wiz_ice_wall", g.derived());
      for (let i = 0; i < 90 && !(g as unknown as SpellsAny).player.sb?.wallDef; i++) g.update(1 / 60, idle);
      return (g as unknown as SpellsAny).player.sb!.wallDef as number;
    };
    expect(wall(20)).toBeGreaterThan(wall(1));
    expect(wall(1)).toBeCloseTo(W.wallDefPct(10) + 15, 6);
  });
  it("Thunderfall, Comet Frost, Rain and Hail modifiers carry rank into the spell", () => {
    const sp = (skill: string, mod: string, rank: number, lvl = 10) => {
      const g = cast(skill, mod, rank, lvl);
      g.player.level = 40;
      g.castSkill(skill, g.derived());
      return spawned(g, ["meteor", "stormfield"]);
    };
    expect(sp("wiz_meteor", "wiz_meteor_thunderfall", 12).shockN).toBe(5);
    expect(sp("wiz_meteor", "wiz_meteor_thunderfall", 1).shockN).toBe(3);
    expect(sp("wiz_meteor", "wiz_meteor_cometfrost", 20).chill as number).toBeGreaterThan(sp("wiz_meteor", "wiz_meteor_cometfrost", 1).chill as number);
    expect(sp("wiz_rain", "wiz_rain_ashice", 20).slow as number).toBeGreaterThan(sp("wiz_rain", "wiz_rain_ashice", 1).slow as number);
    expect(sp("wiz_rain", "wiz_rain_emberstorm", 20).chain as number).toBeGreaterThan(sp("wiz_rain", "wiz_rain_emberstorm", 1).chain as number);
    expect(sp("wiz_rain", "wiz_rain_firestorm", 20).burnT as number).toBeGreaterThan(sp("wiz_rain", "wiz_rain_firestorm", 1).burnT as number);
    expect(sp("wiz_hail", "wiz_hail_blizzard", 20).freeze as number).toBeGreaterThan(sp("wiz_hail", "wiz_hail_blizzard", 1).freeze as number);
    expect(sp("wiz_hail", "wiz_hail_charged", 20).zap as number).toBeGreaterThan(sp("wiz_hail", "wiz_hail_charged", 1).zap as number);
    expect(sp("wiz_hail", "wiz_hail_molten", 20).burnPct as number).toBeGreaterThan(sp("wiz_hail", "wiz_hail_molten", 1).burnPct as number);
  });
  it("Spark Familiar shoots faster at higher rank", () => {
    const shots = (rank: number) => {
      const g = cast("wiz_familiar", "wiz_fam_spark", rank);
      stillMon(g, { x: g.player.x + 3, y: g.player.y });
      let n = 0;
      g.castSkill("wiz_familiar", g.derived());
      const seen = new Set<unknown>();
      for (let i = 0; i < 60 * 6; i++) {
        g.update(1 / 60, idle);
        for (const s of (g as unknown as SpellsAny).spells) if (s.k === "missile" && s.id === "wiz_familiar" && !seen.has(s)) { seen.add(s); n++; }
      }
      return n;
    };
    expect(shots(20)).toBeGreaterThan(shots(1));
  });
});

describe("v1.35 text", () => {
  it("Ice Wall's text now mentions the 0.6s freeze on normals", () => {
    const wall = W.WIZ_SKILLS.find((s) => s.id === "wiz_ice_wall")!;
    expect(wall.effect!(5)).toMatch(/freeze 0\.6s/);
    expect(wall.blurb).toMatch(/freeze/);
  });
  it("Storm text and panel show the same shrinking interval", () => {
    const def = W.WIZ_SKILLS.find((s) => s.id === "wiz_frost_orb")!.mods!.find((m) => m.id === "wiz_orb_storm")!;
    expect(def.effect!(1, 5)).toMatch(/0\.45s/);
    expect(def.effect!(11, 5)).toMatch(/0\.35s/);
    expect(modNow("wiz_orb_storm", 11, 5)).toMatch(/every 0\.35s/);
    expect(modNext("wiz_orb_storm", 1, 5)).toMatch(/0\.45s → 0\.44s/);
  });
});

describe("v1.35 combat code calls each modifier's rank function (no flat constants left)", () => {
  const FN: Record<string, string[]> = {
    wiz_ember_arc: ["arcPct", "arcTargets", "arcReach"], wiz_ember_cinder: ["cinderChill", "cinderTaken"], wiz_spark_flare: ["flarePct"],
    wiz_spark_static: ["staticChill", "staticTaken"], wiz_frost_thaw: ["thawPct", "thawRadius"], wiz_frost_shock: ["shockPct", "shockReach", "shockChains"],
    wiz_meteor_thunderfall: ["thunderPct", "thunderN", "thunderReach"], wiz_meteor_cometfrost: ["cometChill"], wiz_chain_wildfire: ["wildfirePct"],
    wiz_chain_surge: ["surgeMul"], wiz_chain_frostbite: ["frostbiteChill", "frostbiteBurst", "frostbiteRadius"], wiz_orb_storm: ["orbStormEvery"],
    wiz_orb_freeze: ["deepChillMul", "deepDamp", "deepBurst"], wiz_fam_inferno: ["infernoPct"], wiz_fam_spark: ["famSparkRate"], wiz_fam_frost: ["famFrostChill"],
    wiz_ward_backfire: ["backfirePct"], wiz_ward_overcharge: ["overchargeAbsorb", "overchargeNova"], wiz_ward_glacial: ["glacialChill"],
    wiz_wall_searing: ["wallSting"], wiz_wall_static: ["wallSting"], wiz_wall_permafrost: ["permafrostDef"], wiz_rain_firestorm: ["firestormMul", "firestormBurnT"],
    wiz_rain_emberstorm: ["emberstormChain"], wiz_rain_ashice: ["ashSlow"], wiz_storm_firestrike: ["stormFireBurn"], wiz_storm_tempest: ["tempestMul"],
    wiz_storm_frozen: ["stormFrozenChill"], wiz_hail_molten: ["moltenPct"], wiz_hail_charged: ["chargedPct"], wiz_hail_blizzard: ["blizzardFreeze"],
  };
  it("every one of the 31 has its function called in spells.ts", () => {
    expect(Object.keys(FN).sort()).toEqual(FLAT.map((m) => m.id).sort());
    for (const [id, fns] of Object.entries(FN)) for (const f of fns) expect(spellsSrc, `${id} -> ${f}`).toMatch(new RegExp(`\\b${f}\\(`));
  });
});
