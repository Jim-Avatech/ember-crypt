// v1.30: every Wizard modifier name and effect matches the approved table.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { skillForMod, modOnSkill } from "../src/data/skills";
import {
  ARC_PCT, ARC_TARGETS, ASH_SLOW, BACKFIRE_PCT, CINDER_CHILL, CINDER_FIRE_TAKEN, COMET_FROST_CHILL,
  DEEP_FREEZE_BURST, DEEP_FREEZE_CHILL_MUL, DEEP_FREEZE_DAMP, FLARE_BURN_PCT, FLARE_BURN_T,
  OVERCHARGE_ABSORB, PERMAFROST_DEF, SHOCK_CHAIN_PCT, STATIC_CHILL, STATIC_LIGHT_TAKEN,
  THAW_R, THUNDERFALL_N, THUNDERFALL_PCT, WILDFIRE_BURN_PCT, WIZ_MOD_REMAP, WIZ_ORB_DUR,
  WIZ_SKILLS, deepDamp, staticTaken, emberBoltK, sparkK, wallDefPct, wardAbsorb, wizOrbChill, wizOrbDamp, wizMeteorK,
} from "../src/data/wizard";
import {
  BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_HP0, CURVE_HP_POW, Game, SAVE_VERSION, TOWER_HP_GROWTH,
  type GameEvents, type Monster, migrateSave,
} from "../src/game";
import { spellHit } from "../src/spells";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";
import spellsSrc from "../src/spells.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function wizard(level = 20, skills: Record<string, number> = { wiz_ember_bolt: 5 }, ene = 200) {
  const g = new Game(events, null, 27, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  p.resource = 100;
  p.skillPoints = 40;
  return g;
}

function stillMon(g: Game, extra: Partial<Monster> = {}): Monster {
  const proto = g.monsters.find((q) => q.def.rank === "normal" && !q.elite) ?? g.monsters[0];
  const m = { ...proto, id: Math.floor(Math.random() * 1e9), x: proto.x, y: proto.y, state: "chase" as const, hp: 1e7, maxHp: 1e7, defense: 0, kx: 0, ky: 0, elite: 0 as const, ...extra } as Monster;
  m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0, rank: extra.def?.rank ?? "normal", ...(extra.def ?? {}) };
  g.monsters.push(m);
  return m;
}

function tick(g: Game, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) g.update(1 / 60, idle);
}

const APPROVED: Record<string, [string, string, string]> = {
  wiz_ember_bolt: ["Blast", "Arc", "Cinder Frost"],
  wiz_spark: ["Flare", "Fork", "Static Frost"],
  wiz_frost_bolt: ["Thaw", "Shock Shard", "Rime"],
  wiz_meteor: ["Crater", "Thunderfall", "Comet Frost"],
  wiz_chain: ["Wildfire", "Surge", "Frostbite Chain"],
  wiz_frost_orb: ["Comet", "Storm", "Deep Freeze"],
  wiz_familiar: ["Inferno", "Spark Familiar", "Frost Familiar"],
  wiz_ward: ["Backfire", "Overcharge", "Glacial Ward"],
  wiz_ice_wall: ["Searing Wall", "Static Wall", "Permafrost"],
  wiz_rain: ["Firestorm", "Ember Storm", "Ash and Ice"],
  wiz_storm: ["Fire Strike", "Tempest", "Frozen Storm"],
  wiz_hail: ["Molten Hail", "Charged Hail", "Blizzard"],
};

describe("v1.30 release", () => {
  it("version, patch note on top, cache v67, save version unchanged, curves untouched, no v1.24", () => {
    expect(GAME_VERSION).toMatch(/^1\.(30|[3-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.30")!;
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/Arc/i);
    expect(txt).toMatch(/Static Frost/i);
    expect(txt).toMatch(/Deep Freeze/i);
    expect(txt).not.toMatch(/1\.24/);
    expect(PATCH_NOTES.some((n) => n.version === "1.24")).toBe(false);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(?:6[7-9]|[7-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
  });
});

describe("v1.30 approved names and remaps", () => {
  it("every Wizard skill has the three approved modifier names, fire then lightning then cold", () => {
    for (const s of WIZ_SKILLS) {
      const want = APPROVED[s.id];
      expect(want, s.id).toBeTruthy();
      const names = (s.mods ?? []).map((m) => m.name);
      expect(names, s.id).toEqual(want);
    }
  });

  it("saved v7 picks of the old ids remap to the new ones and keep their points", () => {
    const g = wizard(24, { wiz_ember_bolt: 10, wiz_familiar: 10, wiz_hail: 10, wiz_meteor: 10 });
    g.player.skillMods = {
      wiz_ember_bolt: "wiz_ember_flash",
      wiz_familiar: "wiz_fam_cinder",
      wiz_hail: "wiz_hail_ice",
      wiz_meteor: "wiz_meteor_aftershock",
    };
    g.player.modPts = { wiz_ember_flash: 4, wiz_fam_cinder: 3, wiz_hail_ice: 2, wiz_meteor_aftershock: 5 };
    const raw = g.toSave();
    expect(raw.v).toBe(8);
    const g2 = new Game(events, migrateSave(raw)!, 27);
    expect(g2.modOn("wiz_ember_bolt", "wiz_ember_arc")).toBe(true);
    expect(g2.modLevel("wiz_ember_bolt")).toBe(4);
    expect(g2.modOn("wiz_familiar", "wiz_fam_inferno")).toBe(true);
    expect(g2.modLevel("wiz_familiar")).toBe(3);
    expect(g2.modOn("wiz_hail", "wiz_hail_blizzard")).toBe(true);
    expect(g2.modOn("wiz_meteor", "wiz_meteor_thunderfall")).toBe(true);
    expect(g2.player.modPts?.wiz_ember_flash).toBeFalsy();
    expect(g2.player.modPts?.wiz_fam_cinder).toBeFalsy();
    expect(WIZ_MOD_REMAP.wiz_ember_flash).toBe("wiz_ember_arc");
    expect(skillForMod("wiz_ember_flash")).toBeUndefined();
    expect(modOnSkill("wiz_ember_bolt", "wiz_ember_arc")?.name).toBe("Arc");
  });
});

describe("v1.30 flagged effect fixes", () => {
  it("Arc jumps to two more enemies at 50%, and is not a same-target pop", () => {
    expect(ARC_TARGETS).toBe(2);
    expect(ARC_PCT).toBe(0.5);
    const g = wizard(24, { wiz_ember_bolt: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_ember_bolt: "wiz_ember_arc" };
    g.player.modPts = { wiz_ember_arc: 5 };
    const a = stillMon(g, { x: g.player.x + 1.1, y: g.player.y });
    const b = stillMon(g, { x: g.player.x + 2.0, y: g.player.y });
    const c = stillMon(g, { x: g.player.x + 2.9, y: g.player.y });
    const ha = a.hp, hb = b.hp, hc = c.hp;
    g.player.action = null;
    expect(g.castSkill("wiz_ember_bolt", g.derived())).toBe(true);
    tick(g, 0.5);
    const da = ha - a.hp, db = hb - b.hp, dc = hc - c.hp;
    const hits = [da, db, dc].filter((d) => d > 0).length;
    expect(hits).toBe(3);
    const bolt = Math.max(da, db, dc);
    const jumps = [da, db, dc].filter((d) => d > 0 && d < bolt * 0.8);
    expect(jumps.length).toBe(2);
    for (const d of jumps) expect(d / bolt).toBeGreaterThan(0.35);
    for (const d of jumps) expect(d / bolt).toBeLessThan(0.7);
  });

  it("Static Frost chills 1.2s and adds +15% lightning taken", () => {
    expect(STATIC_CHILL).toBe(1.2);
    expect(STATIC_LIGHT_TAKEN).toBe(0.15);
    const g = wizard(24, { wiz_spark: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_spark: "wiz_spark_static" };
    g.player.modPts = { wiz_spark_static: 5 };
    const m = stillMon(g, { x: g.player.x + 1.2, y: g.player.y });
    g.player.action = null;
    expect(g.castSkill("wiz_spark", g.derived())).toBe(true);
    tick(g, 0.25);
    expect(m.chillT ?? 0).toBeGreaterThan(0.7);
    expect(m.taken?.light).toBeCloseTo(staticTaken(5), 6); // v1.35: scales with Static Frost rank (0.15 at rank 1)
    expect(g.takenMul(m, "light")).toBeCloseTo(1 + staticTaken(5), 5);
    const light = 200;
    const hp = m.hp;
    g.elemHit(m, light, "light", { quiet: true, noLeech: true });
    expect(hp - m.hp).toBe(Math.max(1, Math.round(light * (1 + staticTaken(5)))));
  });

  it("Deep Freeze is a stronger chill, about 10% less damage dealt, and a freeze-weak burst that bosses resist", () => {
    expect(DEEP_FREEZE_DAMP).toBe(10);
    expect(DEEP_FREEZE_CHILL_MUL).toBe(1.5);
    expect(DEEP_FREEZE_BURST).toBe(0.6);
    const g = wizard(24, { wiz_frost_orb: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_frost_orb: "wiz_orb_freeze" };
    g.player.modPts = { wiz_orb_freeze: 5 };
    const n = stillMon(g, { x: g.player.x + 1.1, y: g.player.y });
    const boss = stillMon(g, { x: g.player.x + 1.1, y: g.player.y + 0.4 });
    boss.def = { ...boss.def, rank: "final", speed: 0 };
    g.player.action = null;
    g.player.resource = 100;
    expect(g.castSkill("wiz_frost_orb", g.derived())).toBe(true);
    tick(g, 0.7);
    expect(n.chillT ?? 0).toBeGreaterThan(wizOrbChill(20) * 0.9);
    expect(n.damp?.dmg).toBeCloseTo(wizOrbDamp(20) + deepDamp(5), 6); // v1.35: +0.4 per rank after 1
    expect(g.weaken(n)).toBeCloseTo(1 - (wizOrbDamp(20) + deepDamp(5)) / 100, 5);
    expect(n.frozenT ?? 0).toBe(0);
    tick(g, WIZ_ORB_DUR);
    expect(n.frozenT ?? 0).toBeGreaterThan(0);
    expect(boss.frozenT ?? 0).toBeLessThanOrEqual(0);
    expect(boss.chillT ?? 0).toBeGreaterThan(0);
  });

  it("Flare is a 40% burn over 3s; Thaw is a fire splash of radius 1.0", () => {
    expect(FLARE_BURN_PCT).toBe(0.4);
    expect(FLARE_BURN_T).toBe(3);
    expect(THAW_R).toBe(1.0);
    const g = wizard(24, { wiz_spark: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_spark: "wiz_spark_flare" };
    g.player.modPts = { wiz_spark_flare: 5 };
    const m = stillMon(g, { x: g.player.x + 1.2, y: g.player.y });
    g.player.action = null;
    expect(g.castSkill("wiz_spark", g.derived())).toBe(true);
    tick(g, 0.3);
    expect(m.burn && m.burn.t > 2).toBeTruthy();
  });

  it("Shock Shard pierces one enemy and chains once at 40%", () => {
    expect(SHOCK_CHAIN_PCT).toBe(0.4);
    const g = wizard(24, { wiz_frost_bolt: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_frost_bolt: "wiz_frost_shock" };
    g.player.modPts = { wiz_frost_shock: 5 };
    const a = stillMon(g, { x: g.player.x + 1.1, y: g.player.y });
    const b = stillMon(g, { x: g.player.x + 2.2, y: g.player.y });
    const c = stillMon(g, { x: g.player.x + 3.2, y: g.player.y + 0.4 });
    const ha = a.hp, hb = b.hp, hc = c.hp;
    g.player.action = null;
    expect(g.castSkill("wiz_frost_bolt", g.derived())).toBe(true);
    tick(g, 0.5);
    const hits = [ha - a.hp, hb - b.hp, hc - c.hp].filter((d) => d > 0).length;
    expect(hits).toBeGreaterThanOrEqual(2);
  });

  it("Comet Frost chills for 2s; Wildfire is a 25% burn; Thunderfall numbers are as approved", () => {
    expect(COMET_FROST_CHILL).toBe(2);
    expect(WILDFIRE_BURN_PCT).toBe(0.25);
    expect(THUNDERFALL_N).toBe(3);
    expect(THUNDERFALL_PCT).toBe(0.35);
    const g = wizard(24, { wiz_meteor: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_meteor: "wiz_meteor_cometfrost" };
    g.player.modPts = { wiz_meteor_cometfrost: 5 };
    const m = stillMon(g, { x: g.player.x + 2.0, y: g.player.y });
    g.player.action = null;
    g.player.resource = 100;
    expect(g.castSkill("wiz_meteor", g.derived())).toBe(true);
    tick(g, 1.0);
    expect(m.chillT ?? 0).toBeGreaterThan(1.2);
    expect(g.patches.some((pa) => pa.elem === "cold" && (pa.chill ?? 0) > 0)).toBe(true);
  });

  it("Overcharge adds 20% absorb; Backfire returns 30% of absorbed damage; Permafrost adds 15% defense; Ash and Ice slows 20%", () => {
    expect(OVERCHARGE_ABSORB).toBe(20);
    expect(BACKFIRE_PCT).toBe(0.3);
    expect(PERMAFROST_DEF).toBe(15);
    expect(ASH_SLOW).toBe(0.2);
    const g = wizard(24, { wiz_ward: 10, wiz_ice_wall: 10, wiz_rain: 10 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_ward: "wiz_ward_overcharge", wiz_ice_wall: "wiz_wall_permafrost", wiz_rain: "wiz_rain_ashice" };
    g.player.modPts = { wiz_ward_overcharge: 1, wiz_wall_permafrost: 1, wiz_rain_ashice: 1 };
    g.player.action = null;
    expect(g.castSkill("wiz_ward", g.derived())).toBe(true);
    tick(g, 0.4);
    expect(g.player.sb?.wardAbsorb).toBe(Math.min(65, wardAbsorb(10) + 20));
    const d0 = g.derived().def;
    expect(g.castSkill("wiz_ice_wall", g.derived())).toBe(true);
    tick(g, 0.4);
    expect(g.player.sb?.wallDef).toBe(wallDefPct(10) + 15);
    expect(g.derived().def).toBeGreaterThan(d0);

    const g2 = wizard(24, { wiz_ward: 10 });
    g2.goDungeon(1);
    g2.player.skillMods = { wiz_ward: "wiz_ward_backfire" };
    g2.player.modPts = { wiz_ward_backfire: 1 };
    g2.player.action = null;
    expect(g2.castSkill("wiz_ward", g2.derived())).toBe(true);
    tick(g2, 0.4);
    const atk = stillMon(g2, { x: g2.player.x + 0.8, y: g2.player.y });
    const hp = atk.hp;
    g2.hurtPlayer({ ar: 10_000, mlvl: 20, dmgMin: 80, dmgMax: 80, elem: "phys", big: false }, g2.derived(), false, "melee", atk);
    expect(atk.hp).toBeLessThan(hp);

    const g3 = wizard(24, { wiz_rain: 10 });
    g3.goDungeon(1);
    g3.player.skillMods = { wiz_rain: "wiz_rain_ashice" };
    g3.player.modPts = { wiz_rain_ashice: 1 };
    const m = stillMon(g3, { x: g3.player.x + 1.2, y: g3.player.y });
    g3.player.action = null;
    expect(g3.castSkill("wiz_rain", g3.derived())).toBe(true);
    tick(g3, 0.5);
    expect(m.slow?.pct).toBe(0.2);
  });

  it("shared systems have no Wizard-only hard-coding of burn, chill, taken, damp, or slow", () => {
    expect(gameSrc).toMatch(/applySlow\(/);
    expect(gameSrc).not.toMatch(/applySlow\([^\n]*cls === ["']wizard["']/);
    expect(gameSrc).not.toMatch(/applyTaken\([^\n]*cls === ["']wizard["']/);
    expect(gameSrc).not.toMatch(/applyDamp\([^\n]*cls === ["']wizard["']/);
    expect(spellsSrc).toMatch(/applySlow\(/);
    expect(CINDER_CHILL).toBe(1.5);
    expect(CINDER_FIRE_TAKEN).toBe(0.15);
  });
});

describe("v1.30 numbers", () => {
  it("Arc's two 50% jumps and Flare's 40% burn stay in a sensible band versus an unmodded bolt", () => {
    const L = 24;
    const wz = wizard(L, { wiz_ember_bolt: 20, wiz_spark: 20 });
    const bolt = spellHit(wz, "fire", emberBoltK(20));
    const spark = spellHit(wz, "light", sparkK(20));
    const arcExtra = bolt * ARC_PCT * ARC_TARGETS;
    const flare = spark * FLARE_BURN_PCT;
    expect(arcExtra / bolt).toBeCloseTo(1, 5);
    expect(flare / spark).toBeCloseTo(0.4, 5);
    const meteor = spellHit(wz, "fire", wizMeteorK(20));
    expect(meteor * THUNDERFALL_PCT * THUNDERFALL_N / meteor).toBeCloseTo(1.05, 5);
    const report = { bolt, spark, arcExtra, flare, thunderfall: meteor * THUNDERFALL_PCT * THUNDERFALL_N };
    console.log("v1.30 TTK report", report);
    expect(arcExtra).toBeGreaterThan(bolt * 0.8);
    expect(arcExtra).toBeLessThan(bolt * 1.3);
  });
});
