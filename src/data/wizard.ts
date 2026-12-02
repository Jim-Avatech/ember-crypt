/**
 * v1.25 Wizard (Sorc v2) shell. Combat spenders landed in v1.27; v1.28 gives every Basic and
 * Combat skill three modifiers (fire, lightning, cold) and the player picks one. Utility and
 * Ultimates come in v1.29. Spell damage uses the shared base × skill-% rule. No class mastery.
 * Basics generate Arcane, Combat spenders consume it. Combat has no cooldown (resource only).
 */
import { SPELL_NORM, fireBoltK, iceBoltChill, iceBoltK } from "./sorc";
import type { SkillDef, SkillModDef } from "./skills";

/** a skill's multiple of the shared spell base: k at level 1, +g of that per level after (same curve as Sorceress spells) */
export const spellGrow = (k: number, g: number) => (l: number) => Math.max(0, (k / SPELL_NORM) * (1 + g * (Math.max(1, l) - 1)));

export const RES_NAME = "Arcane";
export const RES_MAX = 100;
export const RES_COLOR = "#d450ff";
/** resource each Basic bolt generates on a successful cast */
export const BASIC_GAIN = 20;
/** Combat spender cost (was Arcane Burst's cost in v1.25) */
export const COMBAT_COST = 50;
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

export const WIZ_SKILLS: SkillDef[] = [
  // ---- Basic: single-target bolts that build the bar ----
  D({ id: "wiz_ember_bolt", name: "Ember Bolt", tab: "wbasic", reqLvl: 1, row: 0, col: 0, glyph: "☄",
    resGain: () => BASIC_GAIN,
    blurb: "A fire bolt that builds Arcane. Single target.",
    effect: () => `Fire bolt · +${BASIC_GAIN} Arcane`,
    mods: [
      M({ id: "wiz_ember_blast", name: "Blast", blurb: "The bolt explodes and leaves enemies burning.",
        effect: (m) => `Explodes (radius ${(1.1 + 0.04 * m).toFixed(1)}) and applies a short burn` }),
      M({ id: "wiz_ember_flash", name: "Flash", blurb: "The bolt also cracks with lightning.",
        effect: () => "A lightning pop for 45% of the bolt" }),
      M({ id: "wiz_ember_cinder", name: "Cinder Frost", blurb: "Chills the target. Chilled enemies take more fire damage.",
        effect: () => `Chill ${CINDER_CHILL}s, +${Math.round(CINDER_FIRE_TAKEN * 100)}% fire damage taken` }),
    ],
  }),
  D({ id: "wiz_spark", name: "Spark", tab: "wbasic", reqLvl: 1, row: 0, col: 1, glyph: "⚡",
    resGain: () => BASIC_GAIN,
    blurb: "A lightning bolt that builds Arcane. Single target.",
    effect: () => `Lightning bolt · +${BASIC_GAIN} Arcane`,
    mods: [
      M({ id: "wiz_spark_flare", name: "Flare", blurb: "The spark leaves the target burning.",
        effect: () => "A short burn follows the hit" }),
      M({ id: "wiz_spark_fork", name: "Fork", blurb: "After a hit, a second bolt jumps to a nearby enemy.",
        effect: (m) => `+15% jumped damage · ${m >= 10 ? "two jumps" : `one jump (${(3.6 + 0.1 * m).toFixed(1)} tiles); +1 jump at modifier 10`}` }),
      M({ id: "wiz_spark_static", name: "Static Frost", blurb: "The spark chills whatever it hits.",
        effect: () => "Chills 1.2s" }),
    ],
  }),
  D({ id: "wiz_frost_bolt", name: "Frost Bolt", tab: "wbasic", reqLvl: 1, row: 0, col: 2, glyph: "❄",
    resGain: () => BASIC_GAIN,
    blurb: "An ice bolt that chills and builds Arcane. Single target.",
    effect: (l) => `Cold bolt, chills ${frostBoltChill(l).toFixed(1)}s · +${BASIC_GAIN} Arcane`,
    mods: [
      M({ id: "wiz_frost_thaw", name: "Thaw", blurb: "The ice melts into a burst of fire and a short burn.",
        effect: () => "Fire hit for 35% of the bolt, plus a short burn" }),
      M({ id: "wiz_frost_shock", name: "Shock Shard", blurb: "A lightning shard strikes the target and can jump once.",
        effect: () => "Lightning for 40% of the bolt, plus a nearby zap" }),
      M({ id: "wiz_frost_rime", name: "Rime", blurb: "A small frost burst around the target, chilling nearby enemies.",
        effect: (m) => `Frost burst, radius ${(1.0 + 0.05 * m).toFixed(1)}` }),
    ],
  }),
  // ---- Combat: three Arcane spenders (v1.27). Meteor replaces the v1.25 Arcane Burst placeholder. ----
  D({ id: "wiz_meteor", name: "Meteor", tab: "wcombat", reqLvl: 1, row: 0, col: 0, glyph: "☀",
    resCost: () => COMBAT_COST,
    blurb: "A fast meteor that explodes and leaves enemies burning. Spends Arcane.",
    effect: () => `Impact, then burn, radius ${WIZ_METEOR_R} · ${COMBAT_COST} Arcane`,
    mods: [
      M({ id: "wiz_meteor_crater", name: "Crater", blurb: "A wider blast and longer burning ground.",
        effect: (m) => `Radius ${(WIZ_METEOR_R * (1.15 + 0.02 * m)).toFixed(1)}, burn lasts ${(3 + 0.15 * m).toFixed(1)}s` }),
      M({ id: "wiz_meteor_aftershock", name: "Aftershock", blurb: "The impact throws lightning at nearby enemies.",
        effect: () => "Up to 3 lightning zaps for 45% of the impact" }),
      M({ id: "wiz_meteor_whiteout", name: "Whiteout", blurb: "The blast chills everyone it hits.",
        effect: (m) => `Chill ${(1.6 + 0.04 * m).toFixed(1)}s in the blast` }),
    ],
  }),
  D({ id: "wiz_chain", name: "Chain Lightning", tab: "wcombat", reqLvl: 1, row: 0, col: 1, glyph: "ϟ",
    resCost: () => COMBAT_COST,
    blurb: "Lightning jumps between enemies. Later hits deal a flat 25% more than the first, capped. Spends Arcane.",
    effect: (l) => `Hits ${wizChainHits(l)}, later hits ×${WIZ_CHAIN_NEXT} · ${COMBAT_COST} Arcane`,
    mods: [
      M({ id: "wiz_chain_kindling", name: "Kindling", blurb: "Each jump leaves the target burning.",
        effect: () => "A short burn on every hit" }),
      M({ id: "wiz_chain_surge", name: "Surge", blurb: "The chain hits harder and jumps to one extra enemy. The 25% later-hit cap is unchanged.",
        effect: () => "+10% damage and +1 jump" }),
      M({ id: "wiz_chain_glaze", name: "Glaze", blurb: "Each jump chills the target.",
        effect: () => "Chill 1.2s on every hit" }),
    ],
  }),
  D({ id: "wiz_frost_orb", name: "Frost Orb", tab: "wcombat", reqLvl: 1, row: 0, col: 2, glyph: "◉",
    resCost: () => COMBAT_COST,
    blurb: "A steered orb that chills enemies and cuts the damage they deal. Spends Arcane.",
    effect: (l) => `${WIZ_ORB_DUR}s orb, chills, enemies deal ${wizOrbDamp(l)}% less · ${COMBAT_COST} Arcane`,
    mods: [
      M({ id: "wiz_orb_comet", name: "Comet", blurb: "When the orb ends it explodes and leaves enemies burning.",
        effect: (m) => `Fire explosion, radius ${(WIZ_ORB_R + 0.4 + 0.05 * m).toFixed(1)}` }),
      M({ id: "wiz_orb_storm", name: "Storm", blurb: "Lightning tentacles zap nearby enemies while the orb flies.",
        effect: (m) => `A lightning zap every ${(0.45 - Math.min(0.15, 0.01 * m)).toFixed(2)}s` }),
      M({ id: "wiz_orb_freeze", name: "Deep Freeze", blurb: "The orb can freeze. Bosses and elites resist a full freeze.",
        effect: () => "Ticks can freeze; bosses and elites resist" }),
    ],
  }),
  // ---- Utility (v1.29) ----
  D({ id: "wiz_familiar", name: "Familiar", tab: "wutility", reqLvl: 1, row: 0, col: 0, glyph: "◇", implemented: false,
    blurb: "An auto-firing familiar above your head. Coming in v1.29.",
  }),
  D({ id: "wiz_ward", name: "Energy Ward", tab: "wutility", reqLvl: 1, row: 0, col: 1, glyph: "✱", implemented: false,
    blurb: "A ward that absorbs hits or strikes back. Coming in v1.29.",
  }),
  D({ id: "wiz_ice_wall", name: "Ice Wall", tab: "wutility", reqLvl: 1, row: 0, col: 2, glyph: "▤", implemented: false,
    blurb: "A wall that raises defense and chills attackers. Coming in v1.29.",
  }),
  // ---- Ultimate (v1.29): short cooldown, every few seconds ----
  D({ id: "wiz_rain", name: "Rain of Fire", tab: "wultimate", reqLvl: 1, row: 0, col: 0, glyph: "♨", implemented: false,
    blurb: "A short-cooldown rain of fire. Coming in v1.29.",
  }),
  D({ id: "wiz_storm", name: "Thunderstorm", tab: "wultimate", reqLvl: 1, row: 0, col: 1, glyph: "⛈", implemented: false,
    blurb: "A short-cooldown thunderstorm. Coming in v1.29.",
  }),
  D({ id: "wiz_hail", name: "Hail", tab: "wultimate", reqLvl: 1, row: 0, col: 2, glyph: "❅", implemented: false,
    blurb: "A short-cooldown hailstorm. Coming in v1.29.",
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
};

