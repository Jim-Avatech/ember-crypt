/**
 * v1.25 Wizard (Sorc v2) shell: a new class, separate from the live Sorceress. Four skill tiers (Basic, Combat,
 * Utility, Ultimate), three skills each. v1.25 ships the Basic bolts and one simple Combat spender so the
 * build-and-spend bar has a use; the rest of Combat waits for v1.27, Utility and Ultimates for v1.28.
 *
 * Spell damage uses the shared base × skill-% rule (spellBaseParts × the skill's multiple). No class mastery
 * in this shell. The resource is not mana: basics generate it, spenders consume it, it does not regen, and
 * mana potions do not fill it.
 */
import { SPELL_NORM, fireBoltK, iceBoltChill, iceBoltK } from "./sorc";
import type { SkillDef } from "./skills";

/** a skill's multiple of the shared spell base: k at level 1, +g of that per level after (same curve as Sorceress spells) */
export const spellGrow = (k: number, g: number) => (l: number) => Math.max(0, (k / SPELL_NORM) * (1 + g * (Math.max(1, l) - 1)));

export const RES_NAME = "Arcane";
export const RES_MAX = 100;
export const RES_COLOR = "#d450ff";
/** resource each Basic bolt generates on a successful cast */
export const BASIC_GAIN = 20;
/** Arcane Burst cost */
export const BURST_COST = 50;
export const BURST_R = 2.2;

/** Ember Bolt matches Sorceress Fire Bolt (same multiple, no Fire Mastery in this shell) */
export const emberBoltK = fireBoltK;
/** Spark: a single lightning bolt, a touch under Ember Bolt */
export const sparkK = spellGrow(1.0, 0.2);
/** Frost Bolt matches Sorceress Ice Bolt, including the shared chill */
export const frostBoltK = iceBoltK;
export const frostBoltChill = iceBoltChill;
/** Arcane Burst: a short-range fire nova; stronger than a bolt, costs half a full bar */
export const burstK = spellGrow(1.8, 0.2);

type Def = Omit<SkillDef, "cls" | "implemented" | "kind" | "prereq"> & Partial<Pick<SkillDef, "kind" | "prereq" | "implemented">>;
const D = (d: Def): SkillDef => ({ prereq: [], kind: "active", cls: "wizard", ...d, implemented: d.implemented ?? true });

export const WIZ_SKILLS: SkillDef[] = [
  // ---- Basic: single-target bolts that build the bar ----
  D({ id: "wiz_ember_bolt", name: "Ember Bolt", tab: "wbasic", reqLvl: 1, row: 0, col: 0, glyph: "☄",
    resGain: () => BASIC_GAIN,
    blurb: "A fire bolt that builds Arcane. Single target.",
    effect: () => `Fire bolt · +${BASIC_GAIN} Arcane`,
  }),
  D({ id: "wiz_spark", name: "Spark", tab: "wbasic", reqLvl: 1, row: 0, col: 1, glyph: "⚡",
    resGain: () => BASIC_GAIN,
    blurb: "A lightning bolt that builds Arcane. Single target.",
    effect: () => `Lightning bolt · +${BASIC_GAIN} Arcane`,
  }),
  D({ id: "wiz_frost_bolt", name: "Frost Bolt", tab: "wbasic", reqLvl: 1, row: 0, col: 2, glyph: "❄",
    resGain: () => BASIC_GAIN,
    blurb: "An ice bolt that chills and builds Arcane. Single target.",
    effect: (l) => `Cold bolt, chills ${frostBoltChill(l).toFixed(1)}s · +${BASIC_GAIN} Arcane`,
  }),
  // ---- Combat: one simple spender in v1.25; the other two land in v1.27 ----
  D({ id: "wiz_burst", name: "Arcane Burst", tab: "wcombat", reqLvl: 1, row: 0, col: 0, glyph: "✴",
    resCost: () => BURST_COST,
    blurb: "Spend Arcane to ignite the air around you. A falling meteor is coming in v1.27.",
    effect: () => `Fire burst, radius ${BURST_R} · ${BURST_COST} Arcane`,
  }),
  D({ id: "wiz_chain", name: "Chain Lightning", tab: "wcombat", reqLvl: 1, row: 0, col: 1, glyph: "ϟ", implemented: false,
    blurb: "Lightning jumps between enemies. Later hits deal a flat 25% more, capped. Coming in v1.27.",
  }),
  D({ id: "wiz_frost_orb", name: "Frost Orb", tab: "wcombat", reqLvl: 1, row: 0, col: 2, glyph: "◉", implemented: false,
    blurb: "A controllable orb that slows and cuts damage. Coming in v1.27.",
  }),
  // ---- Utility (v1.28) ----
  D({ id: "wiz_familiar", name: "Familiar", tab: "wutility", reqLvl: 1, row: 0, col: 0, glyph: "◇", implemented: false,
    blurb: "An auto-firing familiar above your head. Coming in v1.28.",
  }),
  D({ id: "wiz_ward", name: "Energy Ward", tab: "wutility", reqLvl: 1, row: 0, col: 1, glyph: "✱", implemented: false,
    blurb: "A ward that absorbs hits or strikes back. Coming in v1.28.",
  }),
  D({ id: "wiz_ice_wall", name: "Ice Wall", tab: "wutility", reqLvl: 1, row: 0, col: 2, glyph: "▤", implemented: false,
    blurb: "A wall that raises defense and chills attackers. Coming in v1.28.",
  }),
  // ---- Ultimate (v1.28): short cooldown, every few seconds ----
  D({ id: "wiz_rain", name: "Rain of Fire", tab: "wultimate", reqLvl: 1, row: 0, col: 0, glyph: "♨", implemented: false,
    blurb: "A short-cooldown rain of fire. Coming in v1.28.",
  }),
  D({ id: "wiz_storm", name: "Thunderstorm", tab: "wultimate", reqLvl: 1, row: 0, col: 1, glyph: "⛈", implemented: false,
    blurb: "A short-cooldown thunderstorm. Coming in v1.28.",
  }),
  D({ id: "wiz_hail", name: "Hail", tab: "wultimate", reqLvl: 1, row: 0, col: 2, glyph: "❅", implemented: false,
    blurb: "A short-cooldown hailstorm. Coming in v1.28.",
  }),
];

export const WIZ_IDS = new Set(WIZ_SKILLS.map((s) => s.id));
export const WIZ_ELEM: Record<string, "fire" | "cold" | "light"> = {
  wiz_ember_bolt: "fire",
  wiz_spark: "light",
  wiz_frost_bolt: "cold",
  wiz_burst: "fire",
};
