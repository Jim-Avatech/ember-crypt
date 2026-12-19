/**
 * Item affixes. v1.4: one flat pool: any affix can roll in any of an item's affix slots (no prefix/suffix split, no
 * "at most N prefixes" limits), and no stat can appear twice on one item (affixes that grant the same stat exclude
 * each other, e.g. +Attack Rating and Enhanced Damage + Attack Rating). Each tier needs a minimum item level; the tier
 * names only build magic item names ("Jagged Axe of the Fox") and never decide what rolls.
 */
import { BASE_BY_ID, SORC_ITEM_BASES, type Item, type Mod, type Quality, type StatKey, affixReqLevel, makeItem, rollBase } from "./items";
import { skillUnlockLevel, CLASS_NAME, CLASS_TABS, HERO_CLASSES, type HeroClass, SKILLS, SKILL_BY_ID, TAB_NAMES, type Tab, treeFitsBase, classUsesMana, FINDER_ONLY_CLASSES, rollClasses, LEGACY_CLASSES, SKILL_TIERS, TIER_NAME, TIER_OPEN, type SkillTier } from "./skills";

export type Cat = "weapon" | "armor" | "helm" | "shield" | "orb" | "gloves" | "boots" | "belt" | "ring" | "amulet";
type Range = [StatKey, number, number];
interface Tier {
  lvl: number;
  name: string;
  mods: Range[];
}
export interface AffixDef {
  id: string;
  cats: Cat[];
  tiers: Tier[];
  /** v1.6.1: on weapons, only these bases may roll it (Faster Cast Rate: staves and wands) */
  weapons?: Set<string>;
  /**
   * v1.37: "attack" affixes (damage, attack speed, attack rating) never roll on caster bases; "caster" affixes (faster cast
   * rate) never roll on attack bases. Which bases are which is ItemBase.role (data), so no class is hard-coded here.
   */
  trait?: "attack" | "caster";
  /** v1.6.1: these bases see it this many times as often (Faster Cast Rate leans to staves, wands and orbs) */
  lean?: { bases: Set<string>; mul: number };
  /**
   * v1.63 Season 2: no longer rolls (drops, Hilde, Brann). Items that already have it keep the line; a line aimed at a
   * Classic class (or mana leech, which no Season 2 class can use) shows greyed with "(no effect)" (modInert).
   */
  retired?: boolean;
  /** v1.63: this many shares per open tier instead of one */
  mul?: number;
  /** v1.71 Horadric Cube category: Offensive, Defensive or Utility (retired affixes have none) */
  cube?: CubeCat;
  /** v1.71: only the Horadric Cube's Temper rolls it (fills slots that had no line in a category); drops, Hilde and Brann never do */
  temper?: boolean;
}
/** v1.71 Horadric Cube affix categories */
export type CubeCat = "off" | "def" | "utl";
export const CUBE_CATS: CubeCat[] = ["off", "def", "utl"];

const ARMORS: Cat[] = ["armor", "helm", "shield", "gloves", "boots", "belt"];
const JEWEL: Cat[] = ["ring", "amulet"];

const T = (lvl: number, name: string, ...mods: Range[]): Tier => ({ lvl, name, mods });
const A = (id: string, cats: Cat[], ...tiers: Tier[]): AffixDef => ({ id, cats, tiers });

export const AFFIXES: AffixDef[] = [
  A("edmg", ["weapon"],
    T(1, "Jagged", ["edmg", 10, 20]), T(5, "Deadly", ["edmg", 21, 30]), T(9, "Vicious", ["edmg", 31, 40]),
    T(14, "Brutal", ["edmg", 41, 50]), T(20, "Massive", ["edmg", 51, 65]), T(27, "Savage", ["edmg", 66, 80])),
  A("edmg_ar", ["weapon"],
    T(3, "Sharp", ["edmg", 10, 20], ["ar", 10, 20]), T(7, "Fine", ["edmg", 21, 30], ["ar", 21, 40]),
    T(12, "Warrior's", ["edmg", 31, 40], ["ar", 41, 60]), T(18, "Soldier's", ["edmg", 41, 50], ["ar", 61, 80]),
    T(25, "Knight's", ["edmg", 51, 65], ["ar", 81, 100])),
  A("ar", ["weapon", "gloves", ...JEWEL],
    T(1, "Bronze", ["ar", 10, 20]), T(4, "Iron", ["ar", 21, 40]), T(8, "Steel", ["ar", 41, 60]),
    T(12, "Silver", ["ar", 61, 80]), T(16, "Gold", ["ar", 81, 100]), T(20, "Platinum", ["ar", 101, 120])),
  A("edef", ARMORS,
    T(1, "Sturdy", ["edef", 10, 20]), T(4, "Strong", ["edef", 21, 30]), T(9, "Glorious", ["edef", 31, 40]),
    T(14, "Blessed", ["edef", 41, 50]), T(20, "Saintly", ["edef", 51, 65]), T(27, "Holy", ["edef", 66, 80])),
  A("def", ARMORS,
    T(1, "Stout", ["def", 2, 6]), T(6, "Burly", ["def", 7, 15]), T(13, "Rugged", ["def", 16, 30])),
  A("mana", ["orb", "helm", "belt", "weapon", ...JEWEL],
    T(1, "Lizard's", ["mana", 1, 5]), T(5, "Snake's", ["mana", 6, 10]), T(12, "Serpent's", ["mana", 11, 15]),
    T(20, "Drake's", ["mana", 16, 20])),
  A("fres", ["orb", "armor", "helm", "shield", "boots", "belt", ...JEWEL],
    T(4, "Red", ["fres", 5, 10]), T(12, "Crimson", ["fres", 11, 20]), T(20, "Burgundy", ["fres", 21, 30])),
  A("cres", ["orb", "armor", "helm", "shield", "boots", "belt", ...JEWEL],
    T(4, "Azure", ["cres", 5, 10]), T(12, "Lapis", ["cres", 11, 20]), T(20, "Cobalt", ["cres", 21, 30])),
  A("lres", ["orb", "armor", "helm", "shield", "boots", "belt", ...JEWEL],
    T(4, "Ocher", ["lres", 5, 10]), T(12, "Tangerine", ["lres", 11, 20]), T(20, "Coral", ["lres", 21, 30])),
  A("pres", ["orb", "armor", "helm", "shield", "boots", "belt", ...JEWEL],
    T(4, "Beryl", ["pres", 5, 10]), T(12, "Jade", ["pres", 11, 20]), T(20, "Viridian", ["pres", 21, 30])),
  A("ares", ["orb", "shield", "armor", ...JEWEL],
    T(10, "Shimmering", ["ares", 5, 10]), T(20, "Rainbow", ["ares", 11, 15]), T(28, "Prismatic", ["ares", 16, 25])),
  A("skill", ["orb", "helm", "amulet", "weapon"],
    T(6, "Fervent", ["skill", 1, 1]), T(18, "Furious", ["skill", 2, 2])),
  // v1.4: one Magic Find affix (before, a magic-find prefix and a magic-find suffix could both roll: two MF rows)
  A("mf", ["helm", "boots", "gloves", "belt", ...JEWEL],
    T(4, "Felicitous", ["mf", 5, 10]), T(5, "of Chance", ["mf", 5, 15]), T(14, "Fortuitous", ["mf", 11, 20]), T(15, "of Fortune", ["mf", 16, 25])),
  A("str", ["weapon", "armor", "gloves", "belt", "boots", ...JEWEL],
    T(1, "of Strength", ["str", 1, 2]), T(7, "of Might", ["str", 3, 5]), T(16, "of the Ox", ["str", 6, 9]), T(26, "of the Giant", ["str", 10, 15])),
  A("dex", ["weapon", "armor", "gloves", "boots", ...JEWEL],
    T(1, "of Dexterity", ["dex", 1, 2]), T(7, "of Skill", ["dex", 3, 5]), T(16, "of Accuracy", ["dex", 6, 9]), T(26, "of Precision", ["dex", 10, 15])),
  A("vit", ["orb", "armor", "helm", "shield", "belt", ...JEWEL],
    T(1, "of Vitality", ["vit", 1, 2]), T(7, "of Vigor", ["vit", 3, 5]), T(16, "of Health", ["vit", 6, 9]), T(26, "of Life", ["vit", 10, 15])),
  A("ene", ["orb", "helm", "shield", ...JEWEL],
    T(1, "of Energy", ["ene", 1, 2]), T(7, "of the Mind", ["ene", 3, 5]), T(16, "of Brilliance", ["ene", 6, 9])),
  A("life", ["orb", "armor", "helm", "shield", "belt", "boots", ...JEWEL],
    T(1, "of the Jackal", ["life", 1, 5]), T(5, "of the Fox", ["life", 6, 10]), T(11, "of the Wolf", ["life", 11, 20]),
    T(18, "of the Tiger", ["life", 21, 30]), T(26, "of the Mammoth", ["life", 31, 40])),
  A("ll", ["weapon", "gloves", ...JEWEL],
    T(3, "of the Leech", ["ll", 3, 4]), T(10, "of the Locust", ["ll", 5, 7]), T(20, "of the Lamprey", ["ll", 8, 9])),
  A("ml", ["weapon", "gloves", ...JEWEL],
    T(3, "of the Bat", ["ml", 3, 4]), T(10, "of the Vampire", ["ml", 5, 7])),
  A("ias", ["weapon", "gloves"],
    T(3, "of Readiness", ["ias", 10, 10]), T(10, "of Alacrity", ["ias", 20, 20]), T(22, "of Swiftness", ["ias", 30, 30])),
  A("frw", ["boots"],
    T(1, "of Pacing", ["frw", 10, 10]), T(8, "of Haste", ["frw", 20, 20]), T(18, "of Speed", ["frw", 30, 30])),
  A("maxdmg", ["weapon"],
    T(1, "of Maiming", ["maxdmg", 1, 3]), T(7, "of Slaying", ["maxdmg", 4, 7]), T(14, "of Gore", ["maxdmg", 8, 12]), T(22, "of Carnage", ["maxdmg", 13, 20])),
  A("mindmg", ["weapon"],
    T(1, "of Worth", ["mindmg", 1, 2]), T(8, "of Measure", ["mindmg", 3, 5]), T(16, "of Excellence", ["mindmg", 6, 9])),
  A("gf", ["gloves", "boots", "belt", ...JEWEL],
    T(1, "of Greed", ["gf", 25, 40]), T(12, "of Wealth", ["gf", 41, 80])),
  // v1.6.1 Faster Cast Rate (shortens a Sorceress's 0.5 s cast): staves, wands and orbs (3× as likely there), also
  // amulets, rings and helms like D2
  { ...A("fcr", ["weapon", "orb", "helm", ...JEWEL],
    T(4, "of the Apprentice", ["fcr", 10, 10]), T(12, "of the Magus", ["fcr", 20, 20]), T(24, "of the Archmage", ["fcr", 30, 30])),
    weapons: new Set(["battle_staff", "wand"]), lean: { bases: SORC_ITEM_BASES, mul: 3 } },
  // v1.54: % spell damage on top of base spell damage (what every spell scales from, Sorceress and Wizard alike).
  // Caster bases only (staves, wands, orbs); never rolls on attack weapons.
  A("sdmg", ["weapon", "orb"],
    T(3, "Charged", ["sdmg", 4, 6]), T(10, "Runic", ["sdmg", 7, 10]), T(18, "Arcane", ["sdmg", 11, 15]),
    T(27, "Spellbound", ["sdmg", 16, 22]), T(38, "Eldritch", ["sdmg", 23, 30])),
  // v1.6.1: +N to all skills of the item's class, and +N to one of that class's trees (D2's class items). The class
  // follows the item like the single +skill rolls do (skillPoolFor): staves, wands, orbs → Sorceress or Wizard; bows, spears and
  // javelins → Amazon; other weapons → Barbarian; helms and amulets the finder's class mostly (v1.21: helms like amulets)
  A("clsk", ["weapon", "orb", "helm", "amulet"],
    T(10, "Exalted", ["clsk", 1, 1]), T(30, "Archon's", ["clsk", 2, 2])),
  A("tabsk", ["weapon", "orb", "helm", "amulet"],
    T(6, "Adept's", ["tabsk", 1, 1]), T(16, "Master's", ["tabsk", 2, 2]), T(28, "Grandmaster's", ["tabsk", 3, 3])),
  // v1.63 Season 2: "+N to <Tier> Skills" replaces the three +skill affixes above. It belongs to no class: Combat Skills raise
  // a Wizard's, a Berserker's or a Wildlance's Combat skills alike. Two shares per open tier, so +skills stay about as common
  // as the three old affixes together (7 shares then, 6 now).
  { ...A("tiersk", ["weapon", "orb", "helm", "amulet"],
    T(6, "Honed", ["tiersk", 1, 1]), T(16, "Tempered", ["tiersk", 2, 2]), T(28, "Ascendant", ["tiersk", 3, 3])), mul: 2 },
];
/** v1.63 Season 2: the old +skill affixes and mana leech no longer roll (see AffixDef.retired) */
for (const id of ["skill", "clsk", "tabsk", "ml"]) AFFIXES.find((x) => x.id === id)!.retired = true;
/** v1.37: affix ids by trait (the lists the tests and the patch note report) */
for (const id of ["edmg", "edmg_ar", "ar", "ias", "maxdmg", "mindmg"]) AFFIXES.find((x) => x.id === id)!.trait = "attack";
/**
 * v1.54: Strength and Dexterity are weapon-use stats (they only meet melee/ranged requirements): they no longer roll on caster
 * bases (staves, wands, orbs), so a caster base is never bricked by "+1 Strength on a wand". Armor, jewelry and attack weapons
 * are unchanged. Caster bases roll caster stats instead: Faster Cast Rate, +Arcane/Mana, % Spell Damage.
 */
for (const id of ["str", "dex"]) AFFIXES.find((x) => x.id === id)!.trait = "attack";
for (const id of ["fcr", "mana", "sdmg"]) AFFIXES.find((x) => x.id === id)!.trait = "caster";
/**
 * v1.71 Horadric Cube: tempering-only lines. Before them, armor, shields, boots and belts had no Offensive line and weapons
 * only one Defensive line (leech), so a Temper there had nothing (or one sure thing) to roll. They grant stats that already
 * exist (attack rating, attack speed, spell damage, life, vitality, all resistances), a bit weaker than the plain lines, and
 * never roll on drops, at Hilde's or from Brann.
 */
const TEMPER_GAP: Cat[] = ["armor", "shield", "boots", "belt"];
AFFIXES.push(
  { ...A("t_ar", TEMPER_GAP, T(1, "Honed", ["ar", 10, 20]), T(4, "Keen", ["ar", 21, 40]), T(8, "Steeled", ["ar", 41, 60]), T(12, "Tempered", ["ar", 61, 80]), T(16, "Gilded", ["ar", 81, 100])), temper: true },
  { ...A("t_ias", TEMPER_GAP, T(3, "Quickened", ["ias", 5, 5]), T(10, "Hastened", ["ias", 10, 10]), T(22, "Fleet", ["ias", 15, 15])), temper: true },
  { ...A("t_sdmg", TEMPER_GAP, T(3, "Etched", ["sdmg", 3, 5]), T(10, "Inscribed", ["sdmg", 6, 9]), T(18, "Sigiled", ["sdmg", 10, 14]), T(27, "Spellwrought", ["sdmg", 15, 20])), temper: true },
  { ...A("t_life", ["weapon"], T(1, "of the Hearth", ["life", 1, 5]), T(5, "of Embers", ["life", 6, 10]), T(11, "of the Forge", ["life", 11, 20]), T(18, "of the Kiln", ["life", 21, 30]), T(26, "of the Pyre", ["life", 31, 40])), temper: true },
  { ...A("t_vit", ["weapon"], T(1, "of Grit", ["vit", 1, 2]), T(7, "of Mettle", ["vit", 3, 5]), T(16, "of Endurance", ["vit", 6, 9]), T(26, "of Fortitude", ["vit", 10, 15])), temper: true },
  { ...A("t_ares", ["weapon"], T(10, "of Warding", ["ares", 5, 8]), T(20, "of the Bulwark", ["ares", 9, 12]), T(28, "of the Aegis", ["ares", 13, 18])), temper: true },
);
/** v1.71: which Horadric Cube category each affix belongs to */
export const CUBE_CAT_OF: Record<string, CubeCat> = {
  edmg: "off", edmg_ar: "off", ar: "off", mindmg: "off", maxdmg: "off", ias: "off", fcr: "off", sdmg: "off", tiersk: "off", t_ar: "off", t_ias: "off", t_sdmg: "off",
  edef: "def", def: "def", life: "def", vit: "def", fres: "def", cres: "def", lres: "def", pres: "def", ares: "def", ll: "def", t_life: "def", t_vit: "def", t_ares: "def",
  str: "utl", dex: "utl", ene: "utl", mana: "utl", mf: "utl", gf: "utl", frw: "utl",
};
for (const a of AFFIXES) if (!a.retired && CUBE_CAT_OF[a.id]) a.cube = CUBE_CAT_OF[a.id];
/** v1.37: can this affix roll on this base (the attack / caster split)? */
export function traitAllows(a: AffixDef, baseId?: string): boolean {
  const role = baseId ? BASE_BY_ID[baseId]?.role : undefined;
  if (!a.trait || !role) return true;
  return a.trait === "attack" ? role !== "caster" : role !== "attack";
}
export const AFFIX_BY_ID: Record<string, AffixDef> = Object.fromEntries(AFFIXES.map((a) => [a.id, a]));
/** v1.4: an affix by id; items from before v1.4 store "p:edmg" / "s:life" style keys */
export const affixDef = (key: string): AffixDef | undefined => AFFIX_BY_ID[key.replace(/^[ps]:/, "")];
/** v1.4: the stats an affix grants (any tier); two affixes sharing a stat never go on one item */
export const statsOf = (a: AffixDef): Set<StatKey> => new Set(a.tiers.flatMap((t) => t.mods.map(([s]) => s)));
/** v1.4: the most affixes an item can have (rolled or crafted) */
export const MAX_AFFIXES = 4;

export const catOf = (baseId: string): Cat | null => {
  if (BASE_BY_ID[baseId]?.kind === "orb") return "orb";
  const s = BASE_BY_ID[baseId]?.slot;
  return !s || s === "potion" ? null : (s as Cat);
};

type Rng = () => number;
const ri = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));

/** +skill rolls: any class skill (v1.0: Amazon skills too, so the loot pool stays the same for every class) */
const SKILLABLE = (maxLvl = Infinity) => SKILLS.filter((s) => s.implemented && s.cls !== "any" && !FINDER_ONLY_CLASSES.has(s.cls) && skillUnlockLevel(s) <= maxLvl).map((s) => s.id);
/** v1.1: share of amulet +skill rolls that pick a skill of the finder's class (the rest pick any class). */
export const AMULET_OWN_CLASS = 0.7;
/** v1.9: does a skill tree fit this item base (the TREE_FIT rule every "+skill" roll follows)? */
const fits = (tab: Tab, baseId: string) => treeFitsBase(tab, baseId, BASE_BY_ID[baseId]?.slot);
/** v1.9: the classes that have at least one tree that fits this item base */
/** v1.39: `finder`: the hero class that found or crafts it (a finder-only class only counts for its own heroes) */
export const classesFor = (baseId: string, finder?: string): HeroClass[] => rollClasses(finder).filter((c) => CLASS_TABS[c].some((t) => fits(t, baseId)));
/**
 * v1.1, v1.9: which skills a single "+N to [Skill]" roll may pick: skills of trees that fit the item (TREE_FIT): bows
 * only Bow & Crossbow, javelins and spears only Javelin & Spear, Barbarian
 * weapons Barbarian trees, Sorceress staves, wands and orbs Sorceress spells, helms and amulets any class (mostly the
 * finder's class when known; helms since v1.21). Items no tree fits get the any-class pool (unused: they have no skill rolls).
 */
export function skillPoolFor(baseId: string, r: Rng = Math.random, cls?: string, maxLvl = Infinity): string[] {
  // v1.44: a +skill roll never picks a skill the item's wearer could not have unlocked yet (skillUnlockLevel(skill) <= maxLvl), for every class
  const ok = (f: (s: (typeof SKILLS)[number]) => boolean) => SKILLS.filter((s) => s.implemented && s.cls !== "any" && fits(s.tab, baseId) && skillUnlockLevel(s) <= maxLvl && f(s)).map((s) => s.id);
  const cs = classesFor(baseId, cls);
  if (!cs.length) return SKILLABLE(maxLvl);
  if (cs.length === 1) return ok((s) => s.cls === cs[0]);
  if (cls && r() < AMULET_OWN_CLASS) {
    const mine = ok((s) => s.cls === cls);
    if (mine.length) return mine;
  }
  return ok((s) => (cs as string[]).includes(s.cls));
}

/** v1.44: can a single "+N to <skill>" roll on this base at this required level for this finder? (memoised: it is asked on every roll) */
const anySkillCache = new Map<string, boolean>();
function anySkillFor(baseId: string, finder: string | undefined, reqLvl: number): boolean {
  const k = `${baseId}|${finder ?? ""}|${reqLvl}`;
  let v = anySkillCache.get(k);
  if (v === undefined) anySkillCache.set(k, (v = skillPoolFor(baseId, () => 1, finder, reqLvl).length > 0));
  return v;
}

/**
 * v1.6.1, v1.9: whose class an item's "+N to <Class> Skills" / "+N to <Tree>" rolls belong to: the one class whose trees
 * fit the item (staves, wands and orbs a caster class; bows, spears and javelins the Amazon; other weapons the
 * Barbarian); on items that fit several (helms since v1.21, amulets) mostly the finder's class (AMULET_OWN_CLASS), else any of them.
 */
export function itemClassFor(baseId: string, r: Rng = Math.random, cls?: string): HeroClass {
  const cs = classesFor(baseId, cls);
  if (!cs.length) {
    const all = rollClasses(cls);
    return all[Math.floor(r() * all.length)];
  }
  if (cs.length === 1) return cs[0];
  if (cls && cs.includes(cls as HeroClass) && r() < AMULET_OWN_CLASS) return cls as HeroClass;
  return cs[Math.floor(r() * cs.length)];
}
/** v1.9: can this saved/rolled skill mod sit on this item base under the rule? (single skill: its tree; tree; class: any of its trees) */
export function modFitsBase(m: Mod, baseId: string): boolean {
  if (m.s === "skill") { const sd = m.sk ? SKILL_BY_ID[m.sk] : undefined; return !sd || fits(sd.tab, baseId); }
  if (m.s === "tabsk") return !m.sk || !(m.sk in TAB_NAMES) || fits(m.sk as Tab, baseId);
  if (m.s === "clsk") return !m.sk || !(HERO_CLASSES as string[]).includes(m.sk) || CLASS_TABS[m.sk as HeroClass].some((t) => fits(t, baseId));
  return true;
}
/** v1.44: has at least one implemented skill of this tree unlocked by character level `lvl`? */
export const treeOpenAt = (t: Tab, lvl: number) => SKILLS.some((s) => s.implemented && s.tab === t && skillUnlockLevel(s) <= lvl);
/** v1.6.1: the skill trees of a class (not the shared Basic tab) */
export const classTrees = (c: HeroClass): Tab[] => CLASS_TABS[c].filter((t) => t !== "basic");

/** v1.6.1: what a roll needs to know about the item: its base (Faster Cast Rate) and whose class its +skills are */
export interface RollCtx {
  baseId?: string;
  cls?: () => HeroClass;
  /** v1.31: stats this class cannot use (mana leech for a class that doesn't spend mana; v1.34: +mana stays: it is +max Arcane) */
  skipStats?: Set<StatKey>;
  /** v1.37: crafting: +class-skill affixes roll only for this class (and are left out when no tree of it fits the item) */
  lock?: HeroClass;
  /** v1.44: the hero class that found the item (decides whether a finder-only class's skills can roll), for the +skill pool check */
  finder?: string;
}

function skipStatsFor(cls?: string): Set<StatKey> | undefined {
  if (cls && (HERO_CLASSES as string[]).includes(cls) && !classUsesMana(cls as HeroClass)) return new Set<StatKey>(["ml"]);
}

/** v1.37: with a class lock, +skill affixes need a skill, tree or class of that class that fits the item */
function lockAllows(a: AffixDef, baseId: string, cls: HeroClass, maxLvl = Infinity): boolean {
  const sts = statsOf(a);
  if (!sts.has("skill") && !sts.has("clsk") && !sts.has("tabsk")) return true;
  return lockedSkills(baseId, cls, sts.has("skill") ? maxLvl : Infinity).length > 0;
}
/** v1.37: the implemented skills of one class that fit an item base */
const lockedSkills = (baseId: string, cls: HeroClass, maxLvl = Infinity): string[] => SKILLS.filter((s) => s.implemented && s.cls === cls && fits(s.tab, baseId) && skillUnlockLevel(s) <= maxLvl).map((s) => s.id);

interface Pick {
  def: AffixDef;
  tier: Tier;
  /** v1.54: how likely this tier is among the picks (1 = one full share; fading tiers count less) */
  w: number;
}

/**
 * v1.54: tiers fade out as the item level climbs past them, so a high-level item stops rolling tiny numbers
 * (+1 Strength on an item level 112 piece). A tier keeps its full chance while the item is at most FADE_FROM levels above the
 * tier's level, its chance then falls in a straight line, and it is gone at FADE_TO levels above. The best tier the item level has
 * opened never fades, so an affix always has at least one tier to roll. Only the flat numbers fade (FADE_AFFIXES): +skills (v1.44
 * unlock rule), leech, and the percent stats are unchanged. Each affix keeps the same overall chance of being picked as before;
 * fading only moves its rolls toward its stronger tiers.
 */
export const FADE_FROM = 10;
export const FADE_TO = 25;
export const FADE_AFFIXES = new Set(["str", "dex", "vit", "ene", "life", "mana", "def", "ar", "mindmg", "maxdmg"]);
/** v1.71: the Horadric Cube's tempering-only flat lines fade the same way */
const TEMPER_FADE = new Set(["t_ar", "t_life", "t_vit"]);
/** the share (0..1) of its full chance a tier keeps when the item is `gap` levels above the tier's level */
export const tierFade = (gap: number): number => (gap <= FADE_FROM ? 1 : gap >= FADE_TO ? 0 : (FADE_TO - gap) / (FADE_TO - FADE_FROM));

/**
 * v1.4: every (affix, tier) that can still roll on an item: right item type, tier level ≤ item level, and none of its
 * stats already on the item. One flat pool, uniform over affix tiers (as before v1.4, minus the side split).
 */
/** v1.71: Horadric Cube filters: one category, the tempering-only lines too, and affix ids to leave out */
export interface CubeFilter {
  cube?: CubeCat;
  temper?: boolean;
  noIds?: Set<string>;
}
function pool(cat: Cat, ilvl: number, taken: Set<StatKey>, baseId?: string, skipStats?: Set<StatKey>, lock?: HeroClass, finder?: string, cf?: CubeFilter): Pick[] {
  const out: Pick[] = [];
  const reqLvl = affixReqLevel(ilvl);
  for (const a of AFFIXES) {
    if (a.retired) continue;
    if (a.temper && !cf?.temper) continue;
    if (cf?.cube && a.cube !== cf.cube) continue;
    if (cf?.noIds?.has(a.id)) continue;
    if (!a.cats.includes(cat)) continue;
    if (!traitAllows(a, baseId)) continue;
    if (lock && baseId && !lockAllows(a, baseId, lock, reqLvl)) continue;
    // v1.44: a single "+N to <skill>" needs at least one skill the item's requirement level has unlocked
    if (!lock && baseId && statsOf(a).has("skill") && !anySkillFor(baseId, finder, reqLvl)) continue;
    if (a.weapons && cat === "weapon" && !(baseId && a.weapons.has(baseId))) continue;
    const sts = [...statsOf(a)];
    if (sts.some((st) => taken.has(st))) continue;
    if (skipStats && sts.some((st) => skipStats.has(st))) continue;
    const times = (a.lean && baseId && a.lean.bases.has(baseId) ? a.lean.mul : 1) * (a.mul ?? 1);
    const open = a.tiers.filter((t) => t.lvl <= ilvl);
    if (!open.length) continue;
    // v1.54: fade the low tiers of the flat-number affixes; the affix's total share stays what it was (one share per open tier)
    const w = open.map(() => 1);
    if ((FADE_AFFIXES.has(a.id) || TEMPER_FADE.has(a.id)) && open.length > 1) {
      const top = open.reduce((b, t) => (t.lvl > b.lvl ? t : b), open[0]);
      const f = open.map((t) => (t === top ? 1 : tierFade(ilvl - t.lvl)));
      const sum = f.reduce((x, y) => x + y, 0);
      for (let i = 0; i < w.length; i++) w[i] = (f[i] * open.length) / sum;
    }
    open.forEach((tier, i) => out.push({ def: a, tier, w: w[i] * times }));
  }
  return out;
}

/** v1.54: one weighted pick. With every weight equal this lands on the same entry as the old uniform pick (one draw). */
function pickWeighted(pl: Pick[], r: Rng): Pick {
  const total = pl.reduce((a, p) => a + p.w, 0);
  let x = r() * total;
  for (const p of pl) {
    if (x < p.w) return p;
    x -= p.w;
  }
  return pl[pl.length - 1];
}

export interface Rolled {
  mods: Mod[];
  /** affix ids, one per affix */
  aff: string[];
  /** the rolled tiers' names, for the item name only */
  names: string[];
}

/** How many affixes a rare gets (picked uniformly from this list). */
/** v0.8: rares roll 3–4 affixes (was 3–6). Rares found before keep theirs. */
export const RARE_COUNTS = [3, 3, 3, 4, 4];
/** v1.4: a magic item rolls 2 affixes this often, else 1 (same mix as the old prefix-only / suffix-only / both split) */
export const MAGIC_TWO = 0.5;

/**
 * Roll `n` more affixes onto an item that already has `existing` mods (v1.4: none of them may share a stat with an
 * existing mod or with each other). Returns fewer when the pool runs dry.
 */
export function rollMore(cat: Cat, ilvl: number, n: number, existing: Mod[], r: Rng = Math.random, skillPool?: () => string[], ctx: RollCtx = {}): Rolled {
  const res: Rolled = { mods: [], aff: [], names: [] };
  const taken = new Set<StatKey>(existing.map((m) => m.s));
  for (let i = 0; i < n; i++) {
    const pl = pool(cat, ilvl, taken, ctx.baseId, ctx.skipStats, ctx.lock, ctx.finder);
    if (!pl.length) break;
    const pk = pickWeighted(pl, r);
    for (const st of statsOf(pk.def)) taken.add(st);
    res.aff.push(pk.def.id);
    res.names.push(pk.tier.name);
    res.mods.push(...pickMods(pk, ilvl, r, skillPool, ctx));
  }
  return res;
}

/** v1.71: the rows one picked (affix, tier) rolls (split out of rollMore so the Horadric Cube rolls exactly the same way) */
function pickMods(pk: Pick, ilvl: number, r: Rng, skillPool: (() => string[]) | undefined, ctx: RollCtx): Mod[] {
  const out: Mod[] = [];
  {
    for (const [s, a, b] of pk.tier.mods) {
      const m: Mod = { s, v: ri(r, a, b) };
      if (s === "skill") {
        // v1.44: whatever pool the caller gives, only skills unlocked at the item's requirement level may roll
        const reqLvl = affixReqLevel(ilvl);
        const all = skillPool ? skillPool() : SKILLABLE();
        const ids = all.filter((id) => { const sd = SKILL_BY_ID[id]; return !sd || skillUnlockLevel(sd) <= reqLvl; });
        const use = ids.length ? ids : SKILLABLE(reqLvl);
        m.sk = use[Math.floor(r() * use.length)];
      } else if (s === "tiersk") {
        // v1.63: a tier the item's requirement level has opened (a req-9 helm never rolls +Ultimate Skills)
        const req = affixReqLevel(ilvl);
        const open = SKILL_TIERS.filter((t) => TIER_OPEN[t] <= req);
        const use = open.length ? open : SKILL_TIERS.slice(0, 1);
        m.sk = use[Math.floor(r() * use.length)];
      } else if (s === "clsk" || s === "tabsk") {
        const rc = rollClasses();
        const c = ctx.cls ? ctx.cls() : rc[Math.floor(r() * rc.length)];
        if (s === "clsk") m.sk = c;
        else {
          // v1.9: only a tree that fits the item (a javelin never rolls +Bow & Crossbow)
          const all = classTrees(c);
          const fit = ctx.baseId ? all.filter((t) => fits(t, ctx.baseId!)) : all;
          // v1.44: and a tree the item's requirement level has opened (a req-9 staff never rolls +Ultimates)
          const open = fit.filter((t) => treeOpenAt(t, affixReqLevel(ilvl)));
          const trees = open.length ? open : fit.length ? fit : all;
          m.sk = trees[Math.floor(r() * trees.length)];
        }
      }
      out.push(m);
    }
  }
  return out;
}

export interface CubeRollOpts {
  /** tempering-only lines are in */
  temper?: boolean;
  /** rows to treat as gone (an enchant replaces that line) */
  ignore?: Mod[];
  /** affix ids to leave out */
  noIds?: Set<string>;
  /** the hero class working the item */
  cls?: string;
}
/** v1.72: cube = null means every category (Enchant rolls any affix that fits the item) */
function cubePool(it: Item, cube: CubeCat | null, opts: CubeRollOpts): Pick[] {
  const cat = catOf(it.baseId);
  if (!cat) return [];
  const gone = new Set(opts.ignore ?? []);
  const taken = new Set<StatKey>((it.mods ?? []).filter((m) => !gone.has(m)).map((m) => m.s));
  // cube null = Enchant across every category; the tempering-only gap fillers count then too (they are armor's only Offensive lines, a weapon's only Defensive ones)
  return pool(cat, it.ilvl ?? 1, taken, it.baseId, skipStatsFor(opts.cls), undefined, opts.cls, { cube: cube ?? undefined, temper: cube === null ? true : opts.temper, noIds: opts.noIds });
}
/**
 * v1.71 Horadric Cube: every affix one roll in a category could pick on this item (the same pool() as drops and Brann: item
 * type, item level, the attack/caster split, never a stat the item already has). Deduplicated by affix id.
 */
export function cubeChoices(it: Item, cube: CubeCat, opts: CubeRollOpts = {}): AffixDef[] {
  const seen = new Map<string, AffixDef>();
  for (const p of cubePool(it, cube, opts)) seen.set(p.def.id, p.def);
  return [...seen.values()];
}
/**
 * v1.71 Horadric Cube: roll one line in a category. Fair randomness: every affix that can roll gets an equal share (a
 * category with five options is a one-in-five pick, whatever their tier counts), then its tier and value roll the normal
 * way (weighted tiers with the v1.54 fade). Returns null when nothing can roll.
 */
export function cubeRoll(it: Item, cube: CubeCat, r: Rng, opts: CubeRollOpts = {}): { id: string; mods: Mod[] } | null {
  return rollFrom(cubePool(it, cube, opts), it, r, opts);
}

/**
 * v1.72 Horadric Cube Enchant: every affix one Enchant could pick on this item, across all categories (Offensive, Defensive,
 * Utility), through the same pool() as drops: item type, item level, the attack/caster split, never a stat the item already
 * has. Tempering-only lines are in: on armor, shields, boots and belts they are the only Offensive affixes, and on weapons
 * the only Defensive ones besides leech. Deduplicated by affix id.
 */
export function cubeAnyChoices(it: Item, opts: CubeRollOpts = {}): AffixDef[] {
  const seen = new Map<string, AffixDef>();
  for (const p of cubePool(it, null, opts)) seen.set(p.def.id, p.def);
  return [...seen.values()];
}
/** v1.72: roll one line across all categories, the same fair way as cubeRoll (every affix an equal share, then its tier). */
export function cubeAnyRoll(it: Item, r: Rng, opts: CubeRollOpts = {}): { id: string; mods: Mod[] } | null {
  return rollFrom(cubePool(it, null, opts), it, r, opts);
}

/** v1.73: all (affix, tier, weight) picks that fit an item for Temper / Enchant / Brann Add Affix.
 *  When `ignoreTaken` is true, returns the full universe for this item (slot/base/ilvl/class) so the UI can split Can roll vs Won't roll. */
export type RollMode = "temper" | "enchant" | "add";
export interface RollPoolEntry {
  def: AffixDef;
  min: number[];
  max: number[];
}
export function rollPoolEntries(
  it: Item,
  mode: RollMode,
  opts: { cat?: CubeCat; cls?: string; ignore?: Mod[]; noIds?: Set<string>; ignoreTaken?: boolean } = {},
): RollPoolEntry[] {
  const cat = catOf(it.baseId);
  if (!cat) return [];
  const ilvl = it.ilvl ?? 1;
  const gone = new Set(opts.ignore ?? []);
  const taken = opts.ignoreTaken ? new Set<StatKey>() : new Set<StatKey>((it.mods ?? []).filter((m) => !gone.has(m)).map((m) => m.s));
  const noIds = opts.ignoreTaken ? undefined : opts.noIds;
  let pl: Pick[];
  if (mode === "temper") {
    pl = pool(cat, ilvl, taken, it.baseId, skipStatsFor(opts.cls), undefined, opts.cls, { cube: opts.cat, temper: true, noIds });
  } else if (mode === "enchant") {
    pl = pool(cat, ilvl, taken, it.baseId, skipStatsFor(opts.cls), undefined, opts.cls, { temper: true, noIds });
  } else {
    const lock = opts.cls && (HERO_CLASSES as string[]).includes(opts.cls) ? (opts.cls as HeroClass) : undefined;
    pl = pool(cat, ilvl, taken, it.baseId, skipStatsFor(opts.cls), lock, opts.cls);
  }
  const byId = new Map<string, RollPoolEntry>();
  for (const p of pl) {
    if (p.w <= 0) continue;
    let e = byId.get(p.def.id);
    if (!e) {
      e = { def: p.def, min: p.tier.mods.map((m) => m[1]), max: p.tier.mods.map((m) => m[2]) };
      byId.set(p.def.id, e);
    } else {
      p.tier.mods.forEach((m, i) => {
        if (m[1] < e!.min[i]) e!.min[i] = m[1];
        if (m[2] > e!.max[i]) e!.max[i] = m[2];
      });
    }
  }
  return [...byId.values()];
}
function rollFrom(pl: Pick[], it: Item, r: Rng, opts: CubeRollOpts): { id: string; mods: Mod[] } | null {
  if (!pl.length) return null;
  const ilvl = it.ilvl ?? 1;
  const ids = [...new Set(pl.map((p) => p.def.id))];
  const id = ids[Math.min(ids.length - 1, Math.floor(r() * ids.length))];
  const pk = pickWeighted(pl.filter((p) => p.def.id === id), r);
  const mods = pickMods(pk, ilvl, r, () => skillPoolFor(it.baseId, r, opts.cls, affixReqLevel(ilvl)), { finder: opts.cls, baseId: it.baseId, cls: () => itemClassFor(it.baseId, r, opts.cls), skipStats: skipStatsFor(opts.cls) });
  return { id, mods };
}

/** Roll a set of affixes from the one pool. Magic: 1–2. Rare: 3–4. Never the same stat twice. */
export function rollAffixes(cat: Cat, ilvl: number, q: Quality, r: Rng = Math.random, skillPool?: () => string[], ctx: RollCtx = {}): Rolled {
  if (q === "normal") return { mods: [], aff: [], names: [] };
  const n = q === "magic" ? (r() < MAGIC_TWO ? 2 : 1) : RARE_COUNTS[Math.floor(r() * RARE_COUNTS.length)];
  return rollMore(cat, ilvl, n, [], r, skillPool, ctx);
}

/** v1.4: a magic item's name from its affixes' tier names: an "of …" name goes after the class name, any other before */
export function magicName(baseName: string, names: string[]): string {
  const pre = names.find((n) => !n.startsWith("of "));
  const suf = names.find((n) => n.startsWith("of "));
  return [pre, baseName, suf].filter(Boolean).join(" ");
}

/** v1.4: the tier name an affix on an item has (from its value), for renaming crafted magic items */
export function tierNameOn(it: Item, key: string): string | null {
  const a = affixDef(key);
  if (!a) return null;
  const [s0] = a.tiers[0].mods[0];
  const v = (it.mods ?? []).find((m) => m.s === s0)?.v;
  if (v === undefined) return a.tiers[0].name;
  let best = a.tiers[0];
  for (const t of a.tiers) if (t.mods[0][1] <= v) best = t;
  return best.name;
}

/**
 * v1.4: how many affixes an item has: one per affix id it lists, plus one per stat not covered by those (hand-made or
 * very old items without ids).
 */
export function affixCount(it: Item): number {
  const left = new Set((it.mods ?? []).map((m) => m.s));
  // v1.71: Horadric Cube tempered lines sit outside the 4-affix cap
  for (const k of it.cube?.t ?? []) { const a = affixDef(k); if (a) for (const st of statsOf(a)) left.delete(st); }
  let n = 0;
  for (const k of new Set((it.aff ?? []).map((x) => x.replace(/^[ps]:/, "")))) {
    const a = affixDef(k);
    if (!a) continue;
    n++;
    for (const st of statsOf(a)) left.delete(st);
  }
  return n + left.size;
}

/**
 * v1.4: old items could have the same stat twice (a magic-find prefix and suffix; +AR and Enhanced Damage + AR).
 * Merge each stat into one row keeping the higher value (+skills: per skill), and turn old "p:"/"s:" affix keys
 * into plain ids. Returns how many rows were merged away (0 = unchanged). Never removes the item.
 */
export function mergeDuplicateMods(it: Item): number {
  let merged = 0;
  if (it.mods?.length) {
    const out: Mod[] = [];
    for (const m of it.mods) {
      const same = out.find((o) => o.s === m.s && (m.s !== "skill" || o.sk === m.sk));
      if (same) {
        if (m.v > same.v) same.v = m.v;
        merged++;
      } else out.push({ ...m });
    }
    if (merged) it.mods = out;
  }
  if (it.aff?.length) {
    const ids = [...new Set(it.aff.map((k) => k.replace(/^[ps]:/, "")))];
    if (ids.length !== it.aff.length || ids.some((k, i) => k !== it.aff![i])) it.aff = ids;
  }
  return merged;
}

const RARE_A = ["Beast", "Eagle", "Raven", "Viper", "Ghoul", "Bone", "Doom", "Grim", "Blood", "Bramble", "Death", "Dread", "Gloom", "Havoc", "Pain", "Rune", "Shadow", "Skull", "Spirit", "Storm", "Wraith", "Stone", "Brimstone", "Plague", "Rift", "Ember", "Ash", "Hailstone", "Corpse", "Empyrian"];
const RARE_B: Record<Cat, string[]> = {
  weapon: ["Bite", "Scratch", "Thirst", "Edge", "Cleaver", "Mangler", "Gnash", "Song", "Spike", "Fang", "Razor", "Break", "Wrack"],
  armor: ["Shell", "Coat", "Carapace", "Hide", "Pelt", "Jack", "Wrap", "Suit", "Cloak", "Mantle"],
  helm: ["Brow", "Visage", "Crown", "Hood", "Mask", "Horn", "Veil", "Cowl"],
  orb: ["Eye", "Sphere", "Star", "Moon", "Globe", "Heart", "Glow", "Gaze"],
  shield: ["Ward", "Wing", "Badge", "Emblem", "Guard", "Mark", "Tower", "Rock", "Aegis"],
  gloves: ["Hand", "Fist", "Grip", "Clutch", "Claw", "Knuckle", "Hold", "Touch"],
  boots: ["Track", "Road", "Trample", "Spur", "Stalker", "Blazer", "Nails", "Slippers"],
  belt: ["Lock", "Strap", "Buckle", "Clasp", "Harness", "Chain", "Fringe", "Winding"],
  ring: ["Band", "Circle", "Coil", "Eye", "Grasp", "Loop", "Knot", "Whorl", "Spiral", "Finger"],
  amulet: ["Beads", "Collar", "Gorget", "Heart", "Noose", "Talisman", "Torc", "Scarab", "Necklace"],
};

export function rareName(cat: Cat, r: Rng = Math.random) {
  const b = RARE_B[cat];
  return `${RARE_A[Math.floor(r() * RARE_A.length)]} ${b[Math.floor(r() * b.length)]}`;
}

/** Turn an item into a magic or rare one (rolls its affixes and name). */
export function enchant(it: Item, q: Quality, r: Rng = Math.random, cls?: string): Item {
  const cat = catOf(it.baseId);
  if (!cat || q === "normal") return it;
  const rolled = rollAffixes(cat, it.ilvl ?? 1, q, r, () => skillPoolFor(it.baseId, r, cls, affixReqLevel(it.ilvl ?? 1)), { finder: cls, baseId: it.baseId, cls: () => itemClassFor(it.baseId, r, cls), skipStats: skipStatsFor(cls) });
  if (!rolled.mods.length) return it;
  it.q = q;
  it.mods = rolled.mods;
  it.aff = rolled.aff;
  it.name = q === "magic" ? magicName(BASE_BY_ID[it.baseId].name, rolled.names) : rareName(cat, r);
  return it;
}

/** Drop quality. Magic find raises the odds (rare odds with D2-style diminishing returns). */
/** Chance that a dropped item is rare / magic (before rings and amulets are bumped to magic). */
export function qualityOdds(mlvl: number, mf: number, boss: boolean): { rare: number; magic: number } {
  const rareMf = (mf * 600) / (mf + 600);
  const rare = Math.min(1, (boss ? 0.3 : 0.035 + 0.004 * mlvl) * (1 + rareMf / 100));
  const magic = Math.min(1 - rare, (boss ? 1 : Math.min(0.42, 0.2 + 0.012 * mlvl)) * (1 + mf / 100));
  return { rare, magic };
}

export function rollQuality(mlvl: number, mf: number, boss: boolean, r: Rng = Math.random): Quality {
  const { rare, magic } = qualityOdds(mlvl, mf, boss);
  const x = r();
  if (x < rare) return "rare";
  if (x < rare + magic) return "magic";
  return "normal";
}

/** A random dropped item for a monster level. Rings and amulets are never plain. */
export function rollDrop(mlvl: number, mf: number, boss: boolean, r: Rng = Math.random, cls?: string): Item {
  let b = rollBase(r, cls);
  const ilvl = Math.max(1, mlvl + (boss ? 2 : 0));
  let q = rollQuality(mlvl, mf, boss, r);
  // v1.0: arrows are never magic; a magic/rare roll that lands on them picks another class, so the quality mix is unchanged
  for (let i = 0; i < 20 && q !== "normal" && !catHasAffixes(b.slot); i++) b = rollBase(r, cls);
  const it = makeItem(b.id, ilvl);
  if (q === "normal" && (b.slot === "ring" || b.slot === "amulet")) q = "magic";
  return enchant(it, q, r, cls);
}
export const catHasAffixes = (slot: string) => AFFIXES.some((a) => (a.cats as string[]).includes(slot));

/** Tooltip text for one mod. */
/** `res`: v1.34 the name of the class resource +mana feeds (Wizard: "Arcane"), shown instead of "Mana" */
export function modText(m: Mod, res?: string): string {
  switch (m.s) {
    case "edmg": return `+${m.v}% Enhanced Damage`;
    case "mindmg": return `+${m.v} to Minimum Damage`;
    case "maxdmg": return `+${m.v} to Maximum Damage`;
    case "ar": return `+${m.v} to Attack Rating`;
    case "str": return `+${m.v} to Strength`;
    case "dex": return `+${m.v} to Dexterity`;
    case "vit": return `+${m.v} to Vitality`;
    case "ene": return `+${m.v} to Energy`;
    case "life": return `+${m.v} to Life`;
    case "mana": return `+${m.v} to ${res ?? "Mana"}`;
    case "ll": return `${m.v}% Life Stolen per Hit`;
    case "ml": return `${m.v}% Mana Stolen per Hit`;
    case "frw": return `+${m.v}% Faster Run/Walk`;
    case "ias": return `+${m.v}% Increased Attack Speed`;
    case "fres": return `Fire Resist +${m.v}%`;
    case "cres": return `Cold Resist +${m.v}%`;
    case "lres": return `Lightning Resist +${m.v}%`;
    case "pres": return `Poison Resist +${m.v}%`;
    case "ares": return `All Resistances +${m.v}`;
    case "edef": return `+${m.v}% Enhanced Defense`;
    case "def": return `+${m.v} Defense`;
    case "gf": return `${m.v}% Extra Gold from Monsters`;
    case "mf": return `${m.v}% Better Chance of Getting Magic Items`;
    case "fcr": return `+${m.v}% Faster Cast Rate`;
    case "sdmg": return `+${m.v}% Spell Damage`;
    case "tiersk": return `+${m.v} to ${TIER_NAME[m.sk as SkillTier] ?? "Tier"} Skills`;
    case "clsk": return `+${m.v} to ${CLASS_NAME[m.sk as HeroClass] ?? "Class"} Skill Levels`;
    case "tabsk": {
      const owner = HERO_CLASSES.find((c) => CLASS_TABS[c].includes(m.sk as Tab));
      return `+${m.v} to ${TAB_NAMES[m.sk as Tab] ?? "a skill tree"}${owner ? ` (${CLASS_NAME[owner]} Only)` : ""}`;
    }
    case "skill": {
      const sd = SKILL_BY_ID[m.sk ?? ""];
      return sd && sd.cls !== "any" ? `+${m.v} to ${sd.name} (${CLASS_NAME[sd.cls]} Only)` : `+${m.v} to ${sd?.name ?? "a skill"}`;
    }
  }
}

/**
 * v1.63 Season 2: a line that does nothing in this season. Old +skill lines aimed at the Barbarian, Amazon or Sorceress
 * (their skills, their trees, all their skills) and mana leech (no Season 2 class spends mana). The line stays on the item,
 * greyed, with "(no effect)". +skill lines for the Wizard, Berserker or Wildlance keep working exactly as before.
 */
export function modInert(m: Mod): boolean {
  if (m.s === "ml") return true;
  if (m.s === "skill") {
    const sd = SKILL_BY_ID[m.sk ?? ""];
    return !sd || (sd.cls !== "any" && LEGACY_CLASSES.has(sd.cls));
  }
  if (m.s === "clsk") return !m.sk || LEGACY_CLASSES.has(m.sk as HeroClass);
  if (m.s === "tabsk") {
    const owner = HERO_CLASSES.find((c) => CLASS_TABS[c].includes(m.sk as Tab));
    return !owner || LEGACY_CLASSES.has(owner);
  }
  return false;
}

// ------------------------------------------------------------------ v1.4 crafting (Brann the Runesmith)
/** v1.4: craft cost per affix count (0 → 1, 1 → 2, 2 → 3, 3 → 4): a base by item level times a steep step */
export const CRAFT_STEP = [1, 3, 8, 20];
export const craftCost = (ilvl: number, count: number) => Math.round(((50 + 20 * Math.max(1, ilvl)) * (CRAFT_STEP[count] ?? CRAFT_STEP[CRAFT_STEP.length - 1])) / 10) * 10;
/** v1.4: why an item can't take one more affix (null = it can) */
export function craftBlock(it: Item, crafter?: HeroClass): string | null {
  const b = BASE_BY_ID[it.baseId];
  const cat = catOf(it.baseId);
  if (!b || b.potion) return "Potions can't be enchanted";
  if (!cat || !catHasAffixes(cat)) return `${b.name}s can't be enchanted`;
  const q = it.q ?? "normal";
  if (q !== "normal" && q !== "magic" && q !== "rare") return "Only normal, magic and rare items can be enchanted";
  if (affixCount(it) >= MAX_AFFIXES) return `This item already has ${MAX_AFFIXES} affixes, the most an item can hold`;
  if (!pool(cat, it.ilvl ?? 1, new Set((it.mods ?? []).map((m) => m.s)), it.baseId, undefined, crafter, crafter).length) return "No affix is left that can roll on this item at its level";
  return null;
}
/**
 * v1.4: add ONE random affix (same pool and rules as drops: item type, item level, no stat twice, +skill locks by item).
 * 1–2 affixes: magic (renamed from its affixes); 3–4: rare (a new rare name when it turns rare). Returns the new rows.
 */
export function craftAffix(it: Item, r: Rng = Math.random, cls?: string): { ok: boolean; why?: string; added: Mod[] } {
  const crafter = cls && (HERO_CLASSES as string[]).includes(cls) ? (cls as HeroClass) : undefined;
  const why = craftBlock(it, crafter);
  if (why) return { ok: false, why, added: [] };
  mergeDuplicateMods(it);
  const cat = catOf(it.baseId)!;
  const before = affixCount(it);
  // v1.37: crafting is strict: every +skill belongs to the crafter's own class (drops keep the 70% own-class rule)
  const lock = cls && (HERO_CLASSES as string[]).includes(cls) ? (cls as HeroClass) : undefined;
  const rolled = rollMore(cat, it.ilvl ?? 1, 1, it.mods ?? [], r, lock ? () => lockedSkills(it.baseId, lock, affixReqLevel(it.ilvl ?? 1)) : () => skillPoolFor(it.baseId, r, cls, affixReqLevel(it.ilvl ?? 1)), { finder: cls, baseId: it.baseId, cls: () => (lock ?? itemClassFor(it.baseId, r, cls)), skipStats: skipStatsFor(cls), lock });
  if (!rolled.mods.length) return { ok: false, why: "No affix is left that can roll on this item at its level", added: [] };
  it.mods = [...(it.mods ?? []), ...rolled.mods];
  it.aff = [...(it.aff ?? []), ...rolled.aff];
  const n = before + 1;
  const wasRare = it.q === "rare";
  it.q = n >= 3 ? "rare" : "magic";
  if (it.q === "magic") it.name = magicName(BASE_BY_ID[it.baseId].name, it.aff.map((k) => tierNameOn(it, k) ?? "").filter(Boolean));
  else if (!wasRare || !it.name) it.name = rareName(cat, r);
  return { ok: true, added: rolled.mods };
}
