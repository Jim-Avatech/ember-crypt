/**
 * v1.25 Wizard (Sorc v2) shell. Combat spenders landed in v1.27; v1.28 gives every Basic and
 * Combat skill three modifiers (fire, lightning, cold) and the player picks one. Utility and
 * Ultimates come in v1.29. Spell damage uses the shared base × skill-% rule. No class mastery.
 * Basics generate Arcane, Combat spenders consume it. Combat has no cooldown (resource only).
 */
import { SPELL_NORM, fireBoltK, iceBoltChill, iceBoltK } from "./sorc";
import type { SkillDef, SkillModDef } from "./skills";
import { ARCANE, resourceHitGain } from "./resources";

/** a skill's multiple of the shared spell base: k at level 1, +g of that per level after (same curve as Sorceress spells) */
export const spellGrow = (k: number, g: number) => (l: number) => Math.max(0, (k / SPELL_NORM) * (1 + g * (Math.max(1, l) - 1)));

// v1.39: the Arcane numbers live in the shared class resource config (data/resources.ts), like the Berserker's Fury
export const RES_NAME = ARCANE.name;
export const RES_MAX = ARCANE.max;
export const RES_COLOR = ARCANE.color;
/** v1.38: Arcane comes from hits, not casts. The first enemy a Basic cast hits gives BASIC_GAIN; each further enemy that same cast hits gives BASIC_EXTRA; one cast gives at most BASIC_CAP. A miss gives nothing; burns, patches and other lingering effects give nothing. */
export const BASIC_GAIN = ARCANE.firstHit;
export const BASIC_EXTRA = ARCANE.extraHit;
export const BASIC_CAP = ARCANE.castCap;
/** the Arcane the n-th (1-based) distinct enemy hit of one Basic cast gives, with the per-cast cap applied */
export function basicHitGain(n: number): number {
  return resourceHitGain(ARCANE, n);
}
/** the ids of the Basic skills whose hits build Arcane (Combat, Utility, Ultimates and the Familiar never do) */
export const ARCANE_BASICS = new Set(["wiz_ember_bolt", "wiz_spark", "wiz_frost_bolt"]);
/** Combat spender cost (was Arcane Burst's cost in v1.25) */
export const COMBAT_COST = ARCANE.combatCost;
export const BURST_COST = COMBAT_COST;

/** Ember Bolt matches Sorceress Fire Bolt (same multiple, no Fire Mastery in this shell) */
export const emberBoltK = fireBoltK;
/** Spark: a single lightning bolt, a touch under Ember Bolt */
export const sparkK = spellGrow(1.0, 0.2);
/** Frost Bolt matches Sorceress Ice Bolt, including the shared chill */
export const frostBoltK = iceBoltK;
export const frostBoltChill = iceBoltChill;

/** Fast meteor: a bit under the Sorceress Meteor (no Fire Mastery), resource-gated, no cooldown */
export const wizMeteorK = spellGrow(2.4, 0.21);
export const wizMeteorBurnK = spellGrow(0.55, 0.16);
export const WIZ_METEOR_DELAY = 0.35;
export const WIZ_METEOR_R = 2.4;
/** Chain Lightning: later hits deal a flat 25% more than the first (capped, no stacking ramp) */
export const wizChainK = spellGrow(1.25, 0.2);
export const WIZ_CHAIN_NEXT = 1.25;
export const wizChainHits = (l: number) => Math.min(7, 3 + Math.floor(Math.max(1, l) / 4));
export const WIZ_CHAIN_RANGE = 5;
/** Frost Orb: a steered slow orb; ticks, chills, and cuts the damage enemies deal */
export const wizOrbK = spellGrow(0.7, 0.18);
export const WIZ_ORB_DUR = 3.6;
export const WIZ_ORB_R = 1.6;
export const WIZ_ORB_SPEED = 3.2;
export const wizOrbChill = (l: number) => 1.4 + 0.04 * Math.max(1, l);
export const wizOrbDamp = (l: number) => Math.min(40, 14 + l);
export const WIZ_ORB_TICK = 0.5;

const M = (d: SkillModDef): SkillModDef => d;

type Def = Omit<SkillDef, "cls" | "implemented" | "kind" | "prereq"> & Partial<Pick<SkillDef, "kind" | "prereq" | "implemented">>;
const D = (d: Def): SkillDef => ({ prereq: [], kind: "active", cls: "wizard", ...d, implemented: d.implemented ?? true });

export const CINDER_CHILL = 1.5;
export const CINDER_FIRE_TAKEN = 0.15;
export const ARC_TARGETS = 2;
export const ARC_PCT = 0.5;
export const FLARE_BURN_PCT = 0.4;
export const FLARE_BURN_T = 3;
export const STATIC_CHILL = 1.2;
export const STATIC_LIGHT_TAKEN = 0.15;
export const THAW_R = 1.0;
export const THAW_PCT = 0.35;
export const SHOCK_CHAIN_PCT = 0.4;
export const THUNDERFALL_N = 3;
export const THUNDERFALL_PCT = 0.35;
export const WILDFIRE_BURN_PCT = 0.25;
export const FROSTBITE_CHILL = 1;
export const COMET_FROST_CHILL = 2;
export const DEEP_FREEZE_DAMP = 10;
export const DEEP_FREEZE_CHILL_MUL = 1.5;
export const DEEP_FREEZE_BURST = 0.6;
export const BACKFIRE_PCT = 0.3;
export const OVERCHARGE_ABSORB = 20;
export const PERMAFROST_DEF = 15;
export const EMBER_STORM_CHAIN = 0.25;
export const ASH_SLOW = 0.2;

/** v1.30: old modifier ids from v1.28/v1.29 map onto the approved names. Points and picks move over. */
export const WIZ_MOD_REMAP: Record<string, string> = {
  wiz_ember_flash: "wiz_ember_arc",
  wiz_meteor_aftershock: "wiz_meteor_thunderfall",
  wiz_meteor_whiteout: "wiz_meteor_cometfrost",
  wiz_chain_kindling: "wiz_chain_wildfire",
  wiz_chain_glaze: "wiz_chain_frostbite",
  wiz_fam_cinder: "wiz_fam_inferno",
  wiz_fam_arc: "wiz_fam_spark",
  wiz_fam_rime: "wiz_fam_frost",
  wiz_ward_ember: "wiz_ward_backfire",
  wiz_ward_spark: "wiz_ward_overcharge",
  wiz_ward_frost: "wiz_ward_glacial",
  wiz_wall_magma: "wiz_wall_searing",
  wiz_wall_storm: "wiz_wall_static",
  wiz_wall_glacier: "wiz_wall_permafrost",
  wiz_rain_hell: "wiz_rain_firestorm",
  wiz_rain_tempest: "wiz_rain_emberstorm",
  wiz_rain_sleet: "wiz_rain_ashice",
  wiz_storm_wildfire: "wiz_storm_firestrike",
  wiz_storm_over: "wiz_storm_tempest",
  wiz_storm_hail: "wiz_storm_frozen",
  wiz_hail_cinder: "wiz_hail_molten",
  wiz_hail_storm: "wiz_hail_charged",
  wiz_hail_ice: "wiz_hail_blizzard",
};

/** v1.29 ultimates: a few seconds, no cooldown reduction. v1.44: ONE cooldown shared by all three (ARCANE.ultShared), 6.5 s, instead of 5 s each. */
export const WIZ_ULT_CD = ARCANE.ultCooldown;
/** v1.44: the shared cooldown group the three Wizard Ultimates sit in (none when the class config says each keeps its own) */
export const WIZ_ULT_GROUP = ARCANE.ultShared ? "wiz_ult" : undefined;
/** v1.44: damage multiplier on every Ultimate hit (and the Thunderstorm boost), paying for the longer shared cooldown. See docs/v1.44-ultimates.md. */
export const WIZ_ULT_DMG_MUL = 1.4;
export const famK = (l: number) => emberBoltK(l) * 0.55;
/** v1.34: Utility durations ×3 (kept for the shared Fury config; the Wizard's own durations moved to base + per rank in v1.44) */
export const WIZ_UTIL_DUR_MUL = ARCANE.utilDurMul;
/** v1.44: every Wizard Utility lasts 30 s at rank 1 and 1.5 s longer per rank after (rank 20 = 58.5 s) */
export const WIZ_UTIL_BASE = 30;
export const WIZ_UTIL_PER_RANK = 1.5;
export const utilDur = (l: number) => WIZ_UTIL_BASE + WIZ_UTIL_PER_RANK * (Math.max(1, l) - 1);
export const famDur = utilDur;
export const FAM_RATE = 0.9;
export const wardAbsorb = (l: number) => Math.min(45, 22 + Math.max(1, l));
export const wardDur = utilDur;
export const wallDefPct = (l: number) => Math.min(35, 12 + Math.max(1, l));
export const wallDur = utilDur;
export const rainK = (l: number) => wizMeteorK(l) * 0.55 * WIZ_ULT_DMG_MUL;
export const RAIN_DUR = 2.4;
export const RAIN_R = 3.2;
export const RAIN_TICK = 0.4;
/** v1.44: Thunderstorm was 0.7x Spark per strike, 6 strikes over 3 s (4.2 Spark per cast); now 1.0x Spark (still a hair under an Ember Bolt hit) and a strike every 0.3 s, 10 strikes over 3 s (10 Spark per cast, 2.4x) */
export const STORM_K_MUL = 1.0;
export const stormK = (l: number) => sparkK(l) * STORM_K_MUL;
export const STORM_DUR = 3.0;
export const STORM_RATE = 0.3;
export const STORM_R = 4.5;
export const hailK = (l: number) => frostBoltK(l) * 0.5 * WIZ_ULT_DMG_MUL;
export const HAIL_DUR = 2.4;
export const HAIL_R = 3.2;
export const HAIL_TICK = 0.4;


// ---------------------------------------------------------------------------------------------------
// v1.35: every Wizard modifier scales with its OWN rank (the five that already did are unchanged: Blast, Fork,
// Rime, Crater, Comet). Rank 1 is exactly the value each modifier had before; each later rank adds a small step.
// These are the single source of truth for combat (spells.ts), the skill text and the v1.33 detail pane.
const rk = (m: number) => Math.max(1, Math.floor(m || 1)) - 1;
/** Ember Bolt Arc: damage share, reach, and a third target at rank 10 */
export const arcPct = (m: number) => ARC_PCT + 0.01 * rk(m);
export const arcTargets = (m: number) => ARC_TARGETS + (m >= 10 ? 1 : 0);
export const arcReach = (m: number) => 3.6 + 0.1 * rk(m);
export const cinderChill = (m: number) => CINDER_CHILL + 0.1 * rk(m);
export const cinderTaken = (m: number) => CINDER_FIRE_TAKEN + 0.005 * rk(m);
export const flarePct = (m: number) => FLARE_BURN_PCT + 0.015 * rk(m);
export const staticChill = (m: number) => STATIC_CHILL + 0.1 * rk(m);
export const staticTaken = (m: number) => STATIC_LIGHT_TAKEN + 0.005 * rk(m);
export const thawPct = (m: number) => THAW_PCT + 0.015 * rk(m);
export const thawRadius = (m: number) => THAW_R + 0.04 * rk(m);
export const shockPct = (m: number) => SHOCK_CHAIN_PCT + 0.015 * rk(m);
export const shockReach = (m: number) => 3.6 + 0.1 * rk(m);
export const shockChains = (m: number) => 1 + (m >= 10 ? 1 : 0);
export const thunderPct = (m: number) => THUNDERFALL_PCT + 0.01 * rk(m);
export const thunderN = (m: number) => THUNDERFALL_N + Math.floor(Math.max(1, m) / 6);
export const thunderReach = (m: number) => 4.2 + 0.1 * rk(m);
export const cometChill = (m: number) => COMET_FROST_CHILL + 0.1 * rk(m);
export const wildfirePct = (m: number) => WILDFIRE_BURN_PCT + 0.01 * rk(m);
export const surgeMul = (m: number) => 1.1 + 0.01 * rk(m);
export const frostbiteChill = (m: number) => FROSTBITE_CHILL + 0.05 * rk(m);
export const frostbiteBurst = (m: number) => 0.35 + 0.015 * rk(m);
export const frostbiteRadius = (m: number) => 1.0 + 0.04 * rk(m);
/** Frost Orb Storm: 0.45s at rank 1, 0.01s faster per rank, floor 0.30s (rank 16) */
export const ORB_STORM_BASE = 0.45;
export const orbStormEvery = (m: number) => Math.max(0.3, ORB_STORM_BASE - 0.01 * rk(m));
export const deepChillMul = (m: number) => DEEP_FREEZE_CHILL_MUL + 0.02 * rk(m);
export const deepDamp = (m: number) => DEEP_FREEZE_DAMP + 0.4 * rk(m);
export const deepBurst = (m: number) => DEEP_FREEZE_BURST + 0.02 * rk(m);
export const infernoPct = (m: number) => 0.2 + 0.01 * rk(m);
export const FAM_RATE_BASE = 0.9;
/** Spark Familiar shoots faster: 0.9s at rank 1, -0.015s per rank, floor 0.6s */
export const famSparkRate = (m: number) => Math.max(0.6, FAM_RATE_BASE - 0.015 * rk(m));
export const famFrostChill = (m: number) => 1.0 + 0.05 * rk(m);
export const backfirePct = (m: number) => BACKFIRE_PCT + 0.01 * rk(m);
export const overchargeAbsorb = (m: number) => OVERCHARGE_ABSORB + 0.5 * rk(m);
export const overchargeNova = (m: number) => 1 + 0.03 * rk(m);
export const glacialChill = (m: number) => 1.2 + 0.05 * rk(m);
export const wallSting = (m: number) => 0.3 + 0.01 * rk(m);
export const permafrostDef = (m: number) => PERMAFROST_DEF + 0.3 * rk(m);
export const firestormMul = (m: number) => 1.2 + 0.01 * rk(m);
export const firestormBurnT = (m: number) => 4 + 0.1 * rk(m);
export const emberstormChain = (m: number) => EMBER_STORM_CHAIN + 0.01 * rk(m);
export const ashSlow = (m: number) => ASH_SLOW + 0.0075 * rk(m);
export const stormFireBurn = (m: number) => 0.2 + 0.01 * rk(m);
export const tempestMul = (m: number) => 1.2 + 0.01 * rk(m);
export const stormFrozenChill = (m: number) => 1.0 + 0.05 * rk(m);
export const moltenPct = (m: number) => 0.25 + 0.01 * rk(m);
export const chargedPct = (m: number) => 0.4 + 0.015 * rk(m);
export const blizzardFreeze = (m: number) => 0.6 + 0.03 * rk(m);

/**
 * One row per formerly-flat modifier: what scales (label, how to show it) and by how much. Drives the
 * "Next level" line in the detail pane and the tests. `more` = true when a bigger number is better for the player.
 */
export interface ModStat { label: string; at: (m: number) => number; fmt: (v: number) => string }
const P = (v: number) => `${Math.round(v * 100)}%`;
const S = (v: number) => `${v.toFixed(2).replace(/0$/, "")}s`;
const T = (v: number) => `${v.toFixed(1)} tiles`;
const N = (v: number) => `${v}`;
const R = (v: number) => v.toFixed(2).replace(/0$/, "");
export const WIZ_MOD_STATS: Record<string, ModStat[]> = {
  wiz_ember_arc: [{ label: "arc damage", at: arcPct, fmt: P }, { label: "targets", at: arcTargets, fmt: N }, { label: "arc reach", at: arcReach, fmt: T }],
  wiz_ember_cinder: [{ label: "chill", at: cinderChill, fmt: S }, { label: "fire damage taken", at: cinderTaken, fmt: P }],
  wiz_spark_flare: [{ label: "burn", at: flarePct, fmt: P }],
  wiz_spark_static: [{ label: "chill", at: staticChill, fmt: S }, { label: "lightning damage taken", at: staticTaken, fmt: P }],
  wiz_frost_thaw: [{ label: "splash", at: thawPct, fmt: P }, { label: "radius", at: thawRadius, fmt: R }],
  wiz_frost_shock: [{ label: "chain damage", at: shockPct, fmt: P }, { label: "chain reach", at: shockReach, fmt: T }, { label: "chains", at: shockChains, fmt: N }],
  wiz_meteor_thunderfall: [{ label: "chain damage", at: thunderPct, fmt: P }, { label: "enemies", at: thunderN, fmt: N }, { label: "reach", at: thunderReach, fmt: T }],
  wiz_meteor_cometfrost: [{ label: "chill", at: cometChill, fmt: S }],
  wiz_chain_wildfire: [{ label: "burn", at: wildfirePct, fmt: P }],
  wiz_chain_surge: [{ label: "damage", at: (m) => surgeMul(m) - 1, fmt: (v) => `+${P(v)}` }],
  wiz_chain_frostbite: [{ label: "chill per jump", at: frostbiteChill, fmt: S }, { label: "frost burst", at: frostbiteBurst, fmt: P }, { label: "burst radius", at: frostbiteRadius, fmt: R }],
  wiz_orb_storm: [{ label: "zap interval", at: orbStormEvery, fmt: S }],
  wiz_orb_freeze: [{ label: "chill multiplier", at: deepChillMul, fmt: (v) => `×${v.toFixed(2).replace(/0$/, "")}` }, { label: "extra damage reduction", at: (m) => deepDamp(m) / 100, fmt: P }, { label: "end freeze", at: deepBurst, fmt: S }],
  wiz_fam_inferno: [{ label: "burn", at: infernoPct, fmt: P }],
  wiz_fam_spark: [{ label: "shot interval", at: famSparkRate, fmt: S }],
  wiz_fam_frost: [{ label: "chill", at: famFrostChill, fmt: S }],
  wiz_ward_backfire: [{ label: "returned as fire", at: backfirePct, fmt: P }],
  wiz_ward_overcharge: [{ label: "extra absorb", at: (m) => overchargeAbsorb(m) / 100, fmt: P }, { label: "break nova", at: overchargeNova, fmt: (v) => `×${v.toFixed(2).replace(/0$/, "")}` }],
  wiz_ward_glacial: [{ label: "chill", at: glacialChill, fmt: S }],
  wiz_wall_searing: [{ label: "sting", at: wallSting, fmt: P }],
  wiz_wall_static: [{ label: "sting", at: wallSting, fmt: P }],
  wiz_wall_permafrost: [{ label: "defense", at: (m) => permafrostDef(m) / 100, fmt: (v) => `+${(v * 100).toFixed(1).replace(/\.0$/, "")}%` }],
  wiz_rain_firestorm: [{ label: "tick damage", at: (m) => firestormMul(m) - 1, fmt: (v) => `+${P(v)}` }, { label: "burn", at: firestormBurnT, fmt: (v) => `${v.toFixed(1)}s` }],
  wiz_rain_emberstorm: [{ label: "chain damage", at: emberstormChain, fmt: P }],
  wiz_rain_ashice: [{ label: "slow", at: ashSlow, fmt: (v) => `${(v * 100).toFixed(1).replace(/\.0$/, "")}%` }],
  wiz_storm_firestrike: [{ label: "burn", at: stormFireBurn, fmt: P }],
  wiz_storm_tempest: [{ label: "strike damage", at: (m) => tempestMul(m) - 1, fmt: (v) => `+${P(v)}` }],
  wiz_storm_frozen: [{ label: "chill", at: stormFrozenChill, fmt: S }],
  wiz_hail_molten: [{ label: "burn", at: moltenPct, fmt: P }],
  wiz_hail_charged: [{ label: "zap", at: chargedPct, fmt: P }],
  wiz_hail_blizzard: [{ label: "freeze", at: blizzardFreeze, fmt: S }],
};

export const WIZ_SKILLS: SkillDef[] = [
  // ---- Basic: single-target bolts that build the bar ----
  D({ id: "wiz_ember_bolt", elem: "fire", name: "Ember Bolt", tab: "wbasic", reqLvl: 1, row: 0, col: 0, glyph: "☄",
    resGain: () => BASIC_GAIN,
    blurb: "A fire bolt that builds Arcane when it hits.",
    effect: () => `Fire bolt · +${BASIC_GAIN} Arcane on hit`,
    mods: [
      M({ id: "wiz_ember_blast", elem: "fire", name: "Blast", blurb: "The bolt explodes and leaves enemies burning.",
        effect: (m) => `Explodes (radius ${(1.1 + 0.04 * m).toFixed(1)}) and applies a short burn` }),
      M({ id: "wiz_ember_arc", elem: "light", name: "Arc", blurb: "The bolt arcs to two more enemies.",
        effect: (m) => `Arcs to ${arcTargets(m)} more enemies at ${P(arcPct(m))}${m >= 10 ? "" : "; +1 enemy at modifier 10"}` }),
      M({ id: "wiz_ember_cinder", elem: "cold", name: "Cinder Frost", blurb: "Chills the target. Chilled enemies take more fire damage.",
        effect: (m) => `Chill ${S(cinderChill(m))}, +${P(cinderTaken(m))} fire damage taken` }),
    ],
  }),
  D({ id: "wiz_spark", elem: "light", name: "Spark", tab: "wbasic", reqLvl: 1, row: 0, col: 1, glyph: "⚡",
    resGain: () => BASIC_GAIN,
    blurb: "A lightning bolt that builds Arcane when it hits.",
    effect: () => `Lightning bolt · +${BASIC_GAIN} Arcane on hit`,
    mods: [
      M({ id: "wiz_spark_flare", elem: "fire", name: "Flare", blurb: "The spark leaves the target burning.",
        effect: (m) => `${P(flarePct(m))} of the bolt as a ${FLARE_BURN_T}s burn` }),
      M({ id: "wiz_spark_fork", elem: "light", name: "Fork", blurb: "After a hit, a second bolt jumps to a nearby enemy.",
        effect: (m) => `+15% jumped damage · ${m >= 10 ? "two jumps" : `one jump (${(3.6 + 0.1 * m).toFixed(1)} tiles); +1 jump at modifier 10`}` }),
      M({ id: "wiz_spark_static", elem: "cold", name: "Static Frost", blurb: "Chills the target. Chilled enemies take more lightning damage.",
        effect: (m) => `Chill ${S(staticChill(m))}, +${P(staticTaken(m))} lightning damage taken` }),
    ],
  }),
  D({ id: "wiz_frost_bolt", elem: "cold", name: "Frost Bolt", tab: "wbasic", reqLvl: 1, row: 0, col: 2, glyph: "❄",
    resGain: () => BASIC_GAIN,
    blurb: "An ice bolt that chills and builds Arcane when it hits.",
    effect: (l) => `Cold bolt, chills ${frostBoltChill(l).toFixed(1)}s · +${BASIC_GAIN} Arcane on hit`,
    mods: [
      M({ id: "wiz_frost_thaw", elem: "fire", name: "Thaw", blurb: "The ice bursts into a splash of fire.",
        effect: (m) => `Fire splash ${P(thawPct(m))}, radius ${thawRadius(m).toFixed(1)}` }),
      M({ id: "wiz_frost_shock", elem: "light", name: "Shock Shard", blurb: "The shard pierces one enemy and chains once.",
        effect: (m) => `Pierces 1, then chains ${shockChains(m) === 1 ? "once" : "twice"} at ${P(shockPct(m))}${m >= 10 ? "" : "; a second chain at modifier 10"}` }),
      M({ id: "wiz_frost_rime", elem: "cold", name: "Rime", blurb: "A small frost burst around the target, chilling nearby enemies.",
        effect: (m) => `Frost burst, radius ${(1.0 + 0.05 * m).toFixed(1)}` }),
    ],
  }),
  // ---- Combat: three Arcane spenders (v1.27). Meteor replaces the v1.25 Arcane Burst placeholder. ----
  D({ id: "wiz_meteor", elem: "fire", name: "Meteor", tab: "wcombat", reqLvl: 6, row: 0, col: 0, glyph: "☀",
    resCost: () => COMBAT_COST,
    blurb: "A fast meteor that explodes and leaves enemies burning. Spends Arcane.",
    effect: () => `Impact, then burn, radius ${WIZ_METEOR_R} · ${COMBAT_COST} Arcane`,
    mods: [
      M({ id: "wiz_meteor_crater", elem: "fire", name: "Crater", blurb: "A wider blast and longer burning ground.",
        effect: (m) => `Radius ${(WIZ_METEOR_R * (1.15 + 0.02 * m)).toFixed(1)}, burn lasts ${(3 + 0.15 * m).toFixed(1)}s` }),
      M({ id: "wiz_meteor_thunderfall", elem: "light", name: "Thunderfall", blurb: "The impact chains lightning forward.",
        effect: (m) => `Chains to ${thunderN(m)} enemies at ${P(thunderPct(m))}` }),
      M({ id: "wiz_meteor_cometfrost", elem: "cold", name: "Comet Frost", blurb: "The blast chills and leaves icy slowing ground.",
        effect: (m) => `${S(cometChill(m))} chill and icy ground` }),
    ],
  }),
  D({ id: "wiz_chain", elem: "light", name: "Chain Lightning", tab: "wcombat", reqLvl: 6, row: 0, col: 1, glyph: "ϟ",
    resCost: () => COMBAT_COST,
    blurb: "Lightning jumps between enemies. Later hits deal a flat 25% more than the first, capped. Spends Arcane.",
    effect: (l) => `Hits ${wizChainHits(l)}, later hits ×${WIZ_CHAIN_NEXT} · ${COMBAT_COST} Arcane`,
    mods: [
      M({ id: "wiz_chain_wildfire", elem: "fire", name: "Wildfire", blurb: "Each jump leaves the target burning.",
        effect: (m) => `${P(wildfirePct(m))} of the hit as a burn` }),
      M({ id: "wiz_chain_surge", elem: "light", name: "Surge", blurb: "The chain hits harder. The 25% later-hit cap is unchanged.",
        effect: (m) => `+${P(surgeMul(m) - 1)} damage` }),
      M({ id: "wiz_chain_frostbite", elem: "cold", name: "Frostbite Chain", blurb: "Each jump chills, and the last hit bursts with frost.",
        effect: (m) => `${S(frostbiteChill(m))} chill per jump, then a ${P(frostbiteBurst(m))} frost burst` }),
    ],
  }),
  D({ id: "wiz_frost_orb", elem: "cold", name: "Frost Orb", tab: "wcombat", reqLvl: 6, row: 0, col: 2, glyph: "◉",
    resCost: () => COMBAT_COST,
    blurb: "A steered orb that chills enemies and cuts the damage they deal. Spends Arcane.",
    effect: (l) => `${WIZ_ORB_DUR}s orb, chills, enemies deal ${wizOrbDamp(l)}% less · ${COMBAT_COST} Arcane`,
    mods: [
      M({ id: "wiz_orb_comet", elem: "fire", name: "Comet", blurb: "When the orb ends it explodes and leaves enemies burning.",
        effect: (m) => `Fire explosion, radius ${(WIZ_ORB_R + 0.4 + 0.05 * m).toFixed(1)}` }),
      M({ id: "wiz_orb_storm", elem: "light", name: "Storm", blurb: "Lightning tentacles zap nearby enemies while the orb flies.",
        effect: (m) => `A lightning zap every ${S(orbStormEvery(m))}` }),
      M({ id: "wiz_orb_freeze", elem: "cold", name: "Deep Freeze", blurb: "A stronger chill, enemies deal less damage, and a weak freeze burst at the end. Bosses and elites resist a full freeze.",
        effect: (m) => `Chill ×${deepChillMul(m).toFixed(2)}, ${deepDamp(m).toFixed(1).replace(/\.0$/, "")}% less damage dealt, ${S(deepBurst(m))} freeze-weak burst` }),
    ],
  }),
  // ---- Utility (v1.29): no Arcane cost ----
  D({ id: "wiz_familiar", elem: "fire", name: "Familiar", tab: "wutility", reqLvl: 12, row: 0, col: 0, glyph: "◇",
    blurb: "An auto-firing familiar that floats at your shoulder. No Arcane cost.",
    effect: (l) => `${famDur(l).toFixed(1)}s, a bolt every ${FAM_RATE}s`,
    mods: [
      M({ id: "wiz_fam_inferno", elem: "fire", name: "Inferno", blurb: "The familiar's shots leave enemies burning.",
        effect: (m) => `Fire bolts that burn for ${P(infernoPct(m))} of the hit` }),
      M({ id: "wiz_fam_spark", elem: "light", name: "Spark Familiar", blurb: "The familiar hurls lightning instead of fire.",
        effect: (m) => `Lightning bolts, one every ${S(famSparkRate(m))}` }),
      M({ id: "wiz_fam_frost", elem: "cold", name: "Frost Familiar", blurb: "The familiar's shots are cold and only chill.",
        effect: (m) => `Cold bolts, chill ${S(famFrostChill(m))} (no freeze)` }),
    ],
  }),
  D({ id: "wiz_ward", elem: "light", name: "Energy Ward", tab: "wutility", reqLvl: 12, row: 0, col: 1, glyph: "✱",
    blurb: "A ward that absorbs a share of incoming hits. No Arcane cost.",
    effect: (l) => `Absorbs ${wardAbsorb(l)}% of hits for ${wardDur(l).toFixed(1)}s`,
    mods: [
      M({ id: "wiz_ward_backfire", elem: "fire", name: "Backfire", blurb: "A share of the damage absorbed is thrown back as fire.",
        effect: (m) => `${P(backfirePct(m))} of absorbed damage returned as fire` }),
      M({ id: "wiz_ward_overcharge", elem: "light", name: "Overcharge", blurb: "The ward absorbs more, and bursts in a nova when it breaks.",
        effect: (m) => `+${overchargeAbsorb(m).toFixed(1).replace(/\.0$/, "")}% absorb, lightning nova on break` }),
      M({ id: "wiz_ward_glacial", elem: "cold", name: "Glacial Ward", blurb: "Attackers are chilled.",
        effect: (m) => `Chill ${S(glacialChill(m))}` }),
    ],
  }),
  D({ id: "wiz_ice_wall", elem: "cold", name: "Ice Wall", tab: "wutility", reqLvl: 12, row: 0, col: 2, glyph: "▤",
    blurb: "A shell of ice that raises defense and chills attackers; normal monsters can freeze. No Arcane cost.",
    effect: (l) => `+${wallDefPct(l)}% defense for ${wallDur(l).toFixed(1)}s; attackers are chilled 1.0s and normal monsters can freeze 0.6s`,
    mods: [
      M({ id: "wiz_wall_searing", elem: "fire", name: "Searing Wall", blurb: "Attackers also take fire damage and a short burn.",
        effect: (m) => `Fire sting ${P(wallSting(m))} and burn` }),
      M({ id: "wiz_wall_static", elem: "light", name: "Static Wall", blurb: "Attackers also take a lightning sting.",
        effect: (m) => `Lightning sting ${P(wallSting(m))}` }),
      M({ id: "wiz_wall_permafrost", elem: "cold", name: "Permafrost", blurb: "The ice is thicker and raises your defense further.",
        effect: (m) => `+${permafrostDef(m).toFixed(1).replace(/\.0$/, "")}% defense` }),
    ],
  }),
  // ---- Ultimate (v1.29): short cooldown, every few seconds, no Arcane cost ----
  D({ id: "wiz_rain", elem: "fire", name: "Rain of Fire", tab: "wultimate", reqLvl: 18, row: 0, col: 0, glyph: "♨", cool: WIZ_ULT_CD, cdGroup: WIZ_ULT_GROUP,
    blurb: "A rain of fire that leaves enemies burning.",
    effect: () => `${RAIN_DUR}s rain, radius ${RAIN_R} · ${WIZ_ULT_CD}s shared Ultimate cooldown`,
    mods: [
      M({ id: "wiz_rain_firestorm", elem: "fire", name: "Firestorm", blurb: "Heavier rain and longer burning ground.",
        effect: (m) => `+${P(firestormMul(m) - 1)} tick damage, ${firestormBurnT(m).toFixed(1)}s burn` }),
      M({ id: "wiz_rain_emberstorm", elem: "light", name: "Ember Storm", blurb: "Each wave chains to a nearby enemy.",
        effect: (m) => `Chains at ${P(emberstormChain(m))}` }),
      M({ id: "wiz_rain_ashice", elem: "cold", name: "Ash and Ice", blurb: "The rain slows whatever it hits.",
        effect: (m) => `${(ashSlow(m) * 100).toFixed(1).replace(/\.0$/, "")}% slow` }),
    ],
  }),
  D({ id: "wiz_storm", elem: "light", name: "Thunderstorm", tab: "wultimate", reqLvl: 18, row: 0, col: 1, glyph: "⛈", cool: WIZ_ULT_CD, cdGroup: WIZ_ULT_GROUP,
    blurb: "A short-cooldown storm that strikes nearby enemies with lightning.",
    effect: () => `${STORM_DUR}s storm, a strike every ${STORM_RATE}s · ${WIZ_ULT_CD}s shared Ultimate cooldown`,
    mods: [
      M({ id: "wiz_storm_firestrike", elem: "fire", name: "Fire Strike", blurb: "The storm's strikes are fire and leave a short burn.",
        effect: (m) => `Fire strikes, burn ${P(stormFireBurn(m))} of the hit` }),
      M({ id: "wiz_storm_tempest", elem: "light", name: "Tempest", blurb: "The storm hits harder.",
        effect: (m) => `+${P(tempestMul(m) - 1)} strike damage` }),
      M({ id: "wiz_storm_frozen", elem: "cold", name: "Frozen Storm", blurb: "Strikes also chill.",
        effect: (m) => `Chill ${S(stormFrozenChill(m))}` }),
    ],
  }),
  D({ id: "wiz_hail", elem: "cold", name: "Hail", tab: "wultimate", reqLvl: 18, row: 0, col: 2, glyph: "❅", cool: WIZ_ULT_CD, cdGroup: WIZ_ULT_GROUP,
    blurb: "A hailstorm that chills a wide area.",
    effect: () => `${HAIL_DUR}s hail, radius ${HAIL_R} · ${WIZ_ULT_CD}s shared Ultimate cooldown`,
    mods: [
      M({ id: "wiz_hail_molten", elem: "fire", name: "Molten Hail", blurb: "The hail also leaves a short burn.",
        effect: (m) => `Burn ${P(moltenPct(m))} of the tick` }),
      M({ id: "wiz_hail_charged", elem: "light", name: "Charged Hail", blurb: "Each wave also throws a lightning zap.",
        effect: (m) => `A lightning zap for ${P(chargedPct(m))} of the tick` }),
      M({ id: "wiz_hail_blizzard", elem: "cold", name: "Blizzard", blurb: "The hail can freeze normal monsters. Bosses and elites resist a full freeze.",
        effect: (m) => `Can freeze normals ${S(blizzardFreeze(m))}` }),
    ],
  }),
];

export const WIZ_IDS = new Set(WIZ_SKILLS.map((s) => s.id));
export const WIZ_ELEM: Record<string, "fire" | "cold" | "light"> = {
  wiz_ember_bolt: "fire",
  wiz_spark: "light",
  wiz_frost_bolt: "cold",
  wiz_meteor: "fire",
  wiz_chain: "light",
  wiz_frost_orb: "cold",
  wiz_familiar: "fire",
  wiz_ward: "light",
  wiz_ice_wall: "cold",
  wiz_rain: "fire",
  wiz_storm: "light",
  wiz_hail: "cold",
};

