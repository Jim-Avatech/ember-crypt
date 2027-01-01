import { MAX_AFFIXES, affixCount, craftAffix, craftBlock, craftCost, enchant, mergeDuplicateMods, modInert, rollDrop, type CubeCat } from "./data/affixes";
import * as CUBE from "./data/cube";
import {
  BASE_BY_ID, type EquipSlot, ITEM_BASES, type Item, type Kind, type StatKey, beltSlotsOf, isTwoHanded, itemDamage, isBow, isQuiver, isSpearLike, offBlocked,
  isThrowing, itemDefense, itemName, itemPrice, itemReqs, makeItem, migrateItem, meleeHitDist, modTotal, QUALITY_COLOR, qtyMax, qualityOf, sellPrice, weaponReachOf,
  type Mod, type Quality, ilvlOf, SEASON_NO_DROP,
} from "./data/items";
import {
  ELEM_COLOR, ELITE_MODS, type Elem, type EliteMod, MONSTERS, type MonsterDef, type MonsterKind, type Shot, scaleAR, scaleDef, scaleDmg, scaleHp, scaleXp, uniqueName,
} from "./data/monsters";
import {
  ACTS, ARTIFACTS, ARTIFACT_BY_ID, ARTIFACT_COLOR, LEVELS_PER_ACT, hasWaypoint, MAX_FLOOR, actDef, actOf, firstFloorOf, floorName, SANCTUM_FLOOR, isSanctum, isTower, towerLevel, towerFloor, isFinalLevel, levelInAct, mlvlOf, xpPenalty, XP_RATE, bossName, pitStage, isPitFinalStage,
  type ActDef,
} from "./data/acts";
import * as DIFF from "./data/difficulty";
import * as GEMS from "./data/gems";
import { PIT_STAGES as DIFF_PIT_STAGES } from "./data/difficulty";
import {
  FRENZY_HOLD, FRENZY_MAX_STACKS, MAX_SKILL_LVL, SKILLS, SKILL_BY_ID, bashAR, bashDmg, boDur, boPct, doubleSwingAR, doubleThrowAR,
  findPotionChance, frenzyAR, frenzyDmg, frenzyIas, frenzyMove, howlDur,
  incSpeed, ironSkinDef, leapAttackDmg, leapRange, masteryAR, masteryCrit, masteryDmg, shoutDef, shoutDur,
  stunAR, stunDur, skillCap,
  BC_DMG, BERSERK_DEF_T, SKILL_SLOTS, WW_DUR, WW_TICK, bcDef, bcDur, bcmdBonus, bcmdDur, berserkAR, berserkDmg, concAR, concDef, concDmg,
  findItemChance, grimDur, grimRadius, natRes, stamLife, stamRegen, tauntDmg, tauntDur, warCryDmg, warCryStun, wwAR, wwDmg,
  type BasicId, type HeroClass, type Tab, CLASS_NAME, HERO_CLASSES, TAB_NAMES, isBasic, avoidChance, chargedStrikeBolts, chargedStrikeDmg, coldArrowChill, coldArrowDmg, critStrike, decoyDur,
  dodgeChance, evadeChance, explodingDmg, fendAR, fendDmg, fireArrowDmg, freezingDmg, freezingFreeze, FURY_JAV_HIT, furyBolts, furyDmg, guidedDmg, iceArrowDmg,
  iceArrowFreeze, immolationDmg, immolationDps, immolationDur, impaleAR, impaleDmg, innerSightDef, innerSightDur, jabAR, jabDmg, lightningBoltDmg,
  lightningStrikeDmg, lightningStrikeHits, magicArrowDmg, multiShotArrows, multiShotPer, strafeDur, penetrateAR, pierceChance, plagueDps, poisonJavDps,
  powerStrikeLight, slowMissilesDur, strafeArrows, strafeDmg, valkDmg, valkLife,
  modOnSkill, skillForMod, classUsesMana, skillUnlockLevel, modUnlockLevel, type SkillDef, tierOfTab, TIER_NAME, type SkillTier, isSeasonClass,
} from "./data/skills";
import { type BagEntry, GRID_H, GRID_W, STASH_H, STASH_TABS, STASH_W, addItem, addPotions, findSpot, fits, moveItem, normalizeStashTabs, potQty, POT_STACK, sizeOf, sortGrid, stackPotions, STASH_TABS_START, stashTabUnlockLevel, stashTabsUnlocked, takeOnePotion } from "./inventory";
import { type Level, type Room, bfs, entranceStairs, exitStairs, generateLevel, generateTown, idx, isFloor, lineOfSight, TOWN_DUMMY, TOWN_DUMMY_PACK } from "./map";
import { Rng, chance, rand, randInt } from "./rng";
import { type GroundFx, quakeBurst, spawnQuake, spawnStomp, updateGroundFx } from "./vfx";
import { type ChainBite, spawnBite, updateBites } from "./vfxChain";
import type { MetricCtx } from "./telemetry";
import { FCR_CAP, SORC_IDS, type SpellBaseParts, castTimeFor, spellBaseParts, warmthRegen } from "./data/sorc";
import { WIZ_IDS, WIZ_MOD_REMAP } from "./data/wizard";
import { ARCANE, FURY, SURGE, type ClassResourceDef, resourceHitGain } from "./data/resources";
import { WL_IDS, WL_MOD_REMAP } from "./data/wildlance";
import * as WLG from "./wlGame";
import * as BZ from "./data/berserker";
import { BAL, armorReduction, bossDmgMul, bossHpMul, dmgBend, matchedMlvl } from "./balance";
import { DAMAGE_SPELLS, TIMED_SB_BUFFS, type SorcBuffs, type SorcHost, type Spell, castSorc, startCooldown, spellDps, enchantBonus, sorcBlock, sorcDefPct, sorcOnHurt, updateSorc } from "./spells";

/** v0.9.1 drop rates: a normal monster drops an item 8.5% of the time (was 17%); a champion has a 50% chance of one item (was always 1). */
/** v0.9.2: every monster (elites and bosses build on these) has +30% life and +25% damage. */
export const MON_HP = 1.69; // v0.9.3: +30% on v0.9.2's 1.3
export const MON_DMG = 1.875; // v0.9.3: +50% on v0.9.2's 1.25
/**
 * v1.1 difficulty curve: monster life and damage start lower and rise in a straight line to exactly today's values
 * at floor CURVE_END (end of Act III); floors CURVE_END..80 are unchanged. v1.12: floor 1 = life x0.40, damage x0.325 (half of v1.7.3), both convex.
 * Boss life follows the curve; boss damage is set per floor from the on-level hero's life (bossUp), not from this.
 */
/** v1.1: weapons that lean toward each class (drops, and Hilde's guaranteed magic weapon). */
export const CLASS_WEAPONS: Record<HeroClass, string[]> = {
  barbarian: ["sword", "axe", "mace", "great_sword"],
  amazon: ["javelin", "spear", "short_bow", "long_bow"],
  sorceress: ["battle_staff", "wand"],
  wizard: ["battle_staff", "wand"],
  berserker: ["sword", "axe", "mace", "great_sword"],
  wildlance: ["spear", "glaive", "halberd", "javelin"],
};
/** v1.1: every equipment slot, in a fixed order (for the usable-gear cache) */
const EQUIP_ORDER: EquipSlot[] = ["main", "off", "head", "chest", "gloves", "boots", "belt", "ring1", "ring2", "amulet"];
/** v1.1: how many sold items Hilde keeps for buy-back */
export const BUYBACK_MAX = 8;
/**
 * v1.4: each act's level holds this many times the monsters its own pack rolls give (Act I: 1, untouched). Tuned so
 * the average monsters per level is Act I's × 1.25^(act-1): the acts' own rolls average 44.2 / 38.7 / 40.2 / 39.0
 * (Act II-IV packs are smaller), so the targets 55.2 / 69.0 / 86.3 need these factors (tests/v14density.test.ts).
 */
export const ACT_MONSTER_MULT = [1, 1.427, 1.719, 2.211, 3.2];
/** v1.4: the added packs never fill a room past this many monsters per open tile. */
export const ROOM_CROWD = 0.6;
export const CURVE_END = 60;
/** v1.12: life starts at half of v1.7.3's 0.8 and climbs along a mild convex curve (exponent CURVE_HP_POW) to parity at CURVE_END. */
export const CURVE_HP0 = 0.44; // v1.14: 1.1x v1.12's 0.4
export const CURVE_HP_POW = 1.3;
/** v1.12: damage starts at half of v1.7.3's 0.65 (was 0.9 before that) and climbs along a convex curve (exponent CURVE_DMG_POW) to parity at CURVE_END. */
export const CURVE_DMG0 = 0.3575; // v1.14: 1.1x v1.12's 0.325
export const CURVE_DMG_POW = 1.6;
const curveAt = (f: number, start: number, pow = 1) =>
  f >= CURVE_END ? 1 : start + (1 - start) * Math.pow((Math.max(1, f) - 1) / (CURVE_END - 1), pow);
/**
 * v1.8: past parity. Floors 1-80 (Acts I-IV) are unchanged; Act V (floors 81-100) adds a step on top of its higher
 * monster level: life x1.15 on its first level rising to x1.35 on its last, damage x1.10 to x1.25 (boss hits too).
 */
export const PARITY_ACTS_END = LEVELS_PER_ACT * 4;
export const ACT5_HP: [number, number] = [1.15, 1.35];
/** v1.55: Act V no longer adds a damage step (its higher monster level is enough); life keeps its step. */
export const ACT5_DMG: [number, number] = [1, 1];
const postAt = (f: number, [a, b]: [number, number]) => (f <= PARITY_ACTS_END ? 1 : a + (b - a) * Math.min(1, (f - PARITY_ACTS_END - 1) / (LEVELS_PER_ACT - 1)));
/**
 * v1.8.1: the Endless Tower keeps climbing: on top of +1 monster level a floor, life x TOWER_HP_GROWTH and damage
 * x TOWER_DMG_GROWTH per tower floor (compounding, no cap), boss hits included.
 */
export const TOWER_HP_GROWTH = DIFF.PIT_HP_GROWTH; // v1.74: the Pit, x1.055 per pit level (was x1.04 per tower floor)
/** v1.55: tower damage stayed flat per floor. v1.74: pit damage grows x1.008 per pit level, so deep pit monsters are dangerous */
export const TOWER_DMG_GROWTH = DIFF.PIT_DMG_GROWTH;
export const postHp = (floor: number) => postAt(floor, ACT5_HP) * TOWER_HP_GROWTH ** towerLevel(floor);
export const postDmg = (floor: number) => postAt(floor, ACT5_DMG) * TOWER_DMG_GROWTH ** towerLevel(floor);
export const curveHp = (floor: number) => curveAt(floor, CURVE_HP0, CURVE_HP_POW) * postHp(floor);
export const curveDmg = (floor: number) => curveAt(floor, CURVE_DMG0, CURVE_DMG_POW) * postDmg(floor);
/** v1.7.3: 0 at floor `from`, 1 at floor `to`, straight line between (used to ease the early game off toward parity) */
export const floorTaper = (floor: number, from: number, to: number) => Math.max(0, Math.min(1, (floor - from) / (to - from)));
/**
 * v0.9.4 bosses. Accuracy: a boss rolls 3x its attack rating and ignores the hero being above its level, so an
 * on-level hero standing still is hit about 80% of the time (defense still helps). Damage: an average hit is a set
 * share of an on-level hero's life (≈ 55 + 10.6 × the level a full clear gives, about 1.1 × monster level + 1.5):
 * level bosses 30% on an act's first level up to 35% on its last, act bosses 38% (their bolts do 0.9x). Big telegraphed slams hit ~1.5x.
 */
export const BOSS_AR = 3;
/** the old (v0.9.4) reference: an on-level hero's life, 55 + 10.6 per level of a full clear. Real heroes fall short of it early on. */
export const heroLifeOld = (floor: number) => 55 + 10.6 * (1.1 * Math.min(mlvlOf(floor), BAL.dmgMlCap) + 1.5);
/**
 * v1.7.3: what a typical hero's life really is at the level a full clear gives (the mean of a Barbarian's and an Amazon's
 * life with their points spent as classSim does: about 52 + 5 per level past the first, no gear), so early boss hits
 * are sized to real life, not to the optimistic old reference.
 */
export const heroLifeTyp = (floor: number) => 52 + 5 * (Math.max(1, Math.round(1.1 * mlvlOf(floor) + 1.5)) - 1);
/** v1.7.3: the reference is the real thing through Act I, then eases to the old one by floor CURVE_END. */
export const BOSS_REAL_ACTS = LEVELS_PER_ACT;
export const heroLifeRef = (floor: number) => {
  const t = floorTaper(floor, BOSS_REAL_ACTS, CURVE_END);
  return heroLifeTyp(floor) + (heroLifeOld(floor) - heroLifeTyp(floor)) * t;
};
/** v1.7.3: boss hits are this share of what they were, flat through Act I, then rising to 1 at floor CURVE_END (parity). v1.12: Act I's share is half of v1.7.3's 0.45. */
/**
 * v1.15: poison is a real damage over time on the monster (it follows it, as in D2) instead of only a patch of gas on the
 * floor. Poison Javelin poisons everything it hits for POISON_JAV_DUR s; standing in any poison cloud poisons a monster for
 * POISON_LINGER s more (so a pack that walks out of Plague Javelin's cloud keeps burning); every cast stacks (up to
 * POISON_STACKS at once), a cloud refreshes its own poison. Poison ticks every POISON_TICK s.
 */
export const POISON_JAV_DUR = 4;
export const POISON_LINGER = 1.5;
export const POISON_TICK = 0.5;
export const POISON_STACKS = 12;
/** Poison Javelin: its trail of gas along the flight and its puff where it lands, as a share of the poison rate */
export const PJ_TRAIL_MUL = 0.5;
export const PJ_BURST_MUL = 0.5;
/**
 * v1.26: burning is a shared fire damage-over-time that follows the monster (not class-specific).
 * Fire on the ground (Meteor's burning ground, Fire Wall, Blaze, Immolation Arrow) applies it, and
 * Meteor's impact does too. One burn at a time: a stronger rate wins, a new apply refreshes the timer.
 * Bosses and elites take it. Ticks every BURN_TICK s for BURN_DUR s after the last apply.
 */
export const BURN_DUR = 3;
export const BURN_TICK = 0.5;
export const BOSS_EASE0 = 0.35; // v1.14: bosses must be worth watching (v1.12: 0.225, v1.7.3: 0.45)
export const bossEase = (floor: number) => BOSS_EASE0 + (1 - BOSS_EASE0) * floorTaper(floor, BOSS_REAL_ACTS, CURVE_END);
export const bossHitShare = (floor: number) =>
  (isFinalLevel(floor) ? 0.38 : 0.3 + (0.05 * (levelInAct(floor) - 1)) / Math.max(1, LEVELS_PER_ACT - 2)) * bossEase(floor) * postDmg(floor) * bossDmgMul(mlvlOf(floor)) * (isSanctum(floor) ? BIG_BOSS_HIT : 1);
/** v1.8.1: Kharos (the Sanctum's big boss) hits 15% harder than an act boss would there, with 2.5x an act boss's life */
export const BIG_BOSS_HIT = 1.15;
export const BIG_BOSS_HP = 2.5;
/** v1.8.1: seconds the altar burns before Kharos rises (stand back) */
export const ALTAR_RISE = 2.5;
/** v1.8.1: magic find per tower floor, on top of Act V's. v1.74: per pit level */
export const TOWER_MF_PER_FLOOR = DIFF.PIT_MF_PER_LEVEL;
/**
 * v1.8.1: a camp portal opened from the tower stays open this long (the same 5 minutes a level you leave is kept,
 * FLOOR_KEEP_MS). Portals from other levels never close. If a tower portal closes while you're away, the run is over.
 */
export const TOWER_PORTAL_MS = 5 * 60 * 1000;
/** v1.8.1: where the Endless Tower's portal stands in camp (open ground east of the campfire, clear of the dummy, tents and NPCs) */
export const TOWER_PORTAL_AT = { x: 27.5, y: 15.5 };
/** highest floor number the game handles (tower floor 100000) */
export const TOP_FLOOR = SANCTUM_FLOOR + 100000;
/** v1.7.3: a ground slam's warning ring (s): 1.5 on floor 1 shortening to 0.8 by floor CURVE_END, for every boss. */
export const slamWarn = (floor: number) => 1.5 - 0.7 * floorTaper(floor, 1, CURVE_END);
/** v1.7.3: boss melee wind-up is longer early (+40% on floor 1, back to normal at CURVE_END) so a swing can be seen and stepped out of. */
export const bossWindupMul = (floor: number) => 1 + 0.4 * (1 - floorTaper(floor, 1, CURVE_END));
/** v1.7.3: each bolt of an act boss's fan (point blank, several can land at once) did 0.9x a hit; now 0.5x on floor 1 rising to 0.9x at CURVE_END. */
export const finalBoltMul = (floor: number) => (0.5 + 0.4 * floorTaper(floor, 1, CURVE_END)) * BAL.fan;
/** Elite-style boss modifiers: none early in an act, one from level 7, two from level 14; act bosses get both. */
export const bossMods = (floor: number): EliteMod[] =>
  isFinalLevel(floor) ? ["fast", "stone"] : levelInAct(floor) >= 14 ? ["fast", "stone"] : levelInAct(floor) >= 7 ? [levelInAct(floor) % 2 ? "fast" : "stone"] : [];
/** Seconds between a level boss's ground slams (7 s on an act's first level down to 4.3 s on its last). */
export const slamEvery = (floor: number) => 7 - (2.7 * (levelInAct(floor) - 1)) / Math.max(1, LEVELS_PER_ACT - 2);
/** v0.9.3: level and act bosses end up with 1.9x their v0.9.2 life (the general +30% is not stacked on top). */
export const BOSS_HP_EXTRA = 1.9 / 1.3;
export const ITEM_DROP = 0.0425; // v0.9.2: halved again (was 0.085, originally 0.17)
/**
 * v1.7.3: elite damage multipliers start lower (a strong unique hit 2.25x a normal monster) and climb to the old
 * 1.5 / 1.3 / 1.5 at floor CURVE_END, like the monster curve.
 */
export const ELITE_DMG_EARLY = BAL.eliteDmg.early;
export const ELITE_DMG_OLD = BAL.eliteDmg.late;
export const eliteDmgMul = (tier: 1 | 2, strong: boolean, floor: number) => {
  const t = floorTaper(floor, 1, CURVE_END);
  const mix = (a: number, b: number) => a + (b - a) * t;
  const base = tier === 2 ? mix(ELITE_DMG_EARLY.unique, ELITE_DMG_OLD.unique) : mix(ELITE_DMG_EARLY.champion, ELITE_DMG_OLD.champion);
  return strong ? base * mix(ELITE_DMG_EARLY.strong, ELITE_DMG_OLD.strong) : base;
};
export const ELITE_ITEM_CHANCE = BAL.champDrop; // champions (was 0.5, originally always 1)
export const UNIQUE_ITEM_CHANCE = BAL.uniqueDrop; // uniques: one item half the time (was always 1, originally 2); always magic or better

export interface Stats {
  str: number;
  dex: number;
  vit: number;
  ene: number;
}

export type Action =
  /** v1.39 `bz`: the distinct enemies this Berserker Basic cast has hit (for Fury on hit; shared by all of its swings) */
  | { type: "swing"; skill: string | null; t: number; dur: number; hitAt: number[]; hands: number[]; hitsDone: number; target: Monster | null; bz?: number[] }
  /** v1.39 `free`: a Berserker Second Leap (it can't give another) */
  | { type: "leap"; skill: string; t: number; dur: number; fx: number; fy: number; tx: number; ty: number; target: Monster | null; free?: boolean }
  | { type: "cry"; t: number; dur: number }
  /** v1.39 `skill`: the Berserker's Whirlwind (the classic Barbarian's has none) */
  | { type: "whirl"; t: number; dur: number; dx: number; dy: number; tick: number; hand: number; spin: number; skill?: string }
  | { type: "throw"; skill: string | null; t: number; dur: number; releaseAt: number[]; hands: number[]; done: number; target: Monster | null }
  /** v1.6: a Sorceress spell (it goes off partway through the cast) */
  | { type: "spell"; skill: string; t: number; dur: number; done: boolean }
  /** v1.0: a bow shot (Strafe: one release per target) */
  | { type: "shoot"; skill: string | null; t: number; dur: number; releaseAt: number[]; done: number; target: Monster | null; targets: Monster[] }
  /** v1.43: walk in to land a melee swing; mana / resource / cooldown are spent when the swing starts, not here */
  | { type: "approach"; skill: string | null; t: number; dur: number; target: Monster; melee: boolean; mana: number; resource: number }
  /**
   * v1.77 a zip (Wildlance Eviscerate, shared: any skill can start one): dash to each stop in turn (`step` s each, the
   * cut lands 55% in), then dash home to (ox, oy) over `back` s. The hero can't be hit meanwhile and the camera stays
   * locked on (ox, oy) (Game.camLock). `k` = that cut's damage multiplier, `seg`/`lx`/`ly` = where the current dash began.
   */
  | { type: "zip"; skill: string; t: number; dur: number; ox: number; oy: number; stops: { m: Monster; k: number }[]; step: number; back: number; cut: number; seg: number; lx: number; ly: number };

/** A thrown weapon in flight. */
export interface Projectile {
  /** v1.16: every cloud one Plague Javelin throw makes shares this id, so a monster in several of them is poisoned once by the throw */
  cloud?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dist: number;
  range: number;
  hand: Hand;
  handIdx: number;
  skill: string | null;
  /** item class, for the sprite */
  cls: string;
  /** v1.39 Throwing Frenzy: the cast's hit list (Fury on hit) and its damage share */
  bz?: number[];
  bzMul?: number;
  /** v1.58 Wildlance thrown spears (Skewer Throw, Splitting Lance): damage, spend-all scaling, pierces left, element */
  wl?: { pct: number; mult: number; status: number; pierce: number; elem: string; heavy?: boolean; wide?: boolean; bolts?: number };
  t: number;
  /** v1.0: what flies (thrown weapon by default), its element color, monsters already hit (piercing) */
  kind?: "weapon" | "arrow" | "bolt" | "cbolt";
  elem?: Elem;
  hits?: number[];
  /** Guided Arrow: the monster it steers toward */
  homing?: Monster | null;
  /** v1.2.2: Guided Arrow seeks a target in flight (and re-acquires one when its target dies) */
  seek?: boolean;
  /** v1.2.2: walking-distance field to the target, to curve around corners; when it was made and for whom */
  seekFlow?: Uint16Array;
  seekFlowT?: number;
  seekFlowFor?: number;
  /** v1.2.2: the furthest a seeking arrow may fly */
  maxRange?: number;
  /** v1.3: how many monsters it has pierced (drawn with a glowing streak) */
  pierced?: number;
  /** Poison Javelin: distance since the last poison puff */
  trail?: number;
}

/** v1.0: burning or poisoned ground (Immolation Arrow, Poison/Plague Javelin) that hurts monsters standing in it. */
export interface Patch {
  x: number;
  y: number;
  r: number;
  t: number;
  life: number;
  /** damage per second */
  dps: number;
  elem: Elem;
  tick: number;
  /** v1.15: poison clouds mark monsters by this id, so each cloud refreshes its own poison and several clouds stack */
  id?: number;
  /** v1.30: cold ground can keep a chill refreshed */
  chill?: number;
  /** v1.30: movement/action slow as a fraction (0.2 = 20%) */
  slow?: number;
}

/** v1.0: a lightning arc drawn for a moment (Lightning Strike, Lightning Fury). */
export interface Zap {
  /** v1.39: Berserker chains and dust devils draw in blood red / dust instead of lightning blue */
  tint?: "blood" | "dust";
  /** v1.36: Frost Orb Storm zaps draw wider, icy-white bolts with an impact flash. */
  bold?: boolean;
  pts: { x: number; y: number }[];
  t: number;
  life: number;
}

/** v1.0: Amazon Decoy and Valkyrie. */
export interface Ally {
  kind: "decoy" | "valkyrie";
  x: number;
  y: number;
  fx: number;
  fy: number;
  hp: number;
  maxHp: number;
  t: number;
  life: number;
  atkT: number;
  /** current swing (seconds left), for the animation */
  swingT: number;
  walkPhase: number;
  moving: boolean;
  /** v1.23: seconds of no progress toward a walk target; used to unstick the Valkyrie */
  stuckT?: number;
}

export interface Player {
  /** v1.0: hero class and name (old saves are Barbarians) */
  cls: HeroClass;
  name: string;
  /** v1.0: the basic attack the main ⚔ button uses (null = automatic: shoot with a bow, throw a throwing weapon, else attack) */
  /** what the main ⚔ button does: null = automatic basic attack, a basic attack id, or (v1.2) any active skill */
  mainAtk: string | null;
  x: number;
  y: number;
  r: number;
  fx: number;
  fy: number;
  hp: number;
  mana: number;
  /** v1.25: build-and-spend resource (not mana); 0 when the class has no such bar */
  resource: number;
  level: number;
  xp: number;
  base: Stats;
  statPoints: number;
  skillPoints: number;
  skills: Record<string, number>;
  slots: (string | null)[];
  /** v1.27: the chosen modifier id for a skill (one per skill) */
  skillMods?: Record<string, string>;
  /** v1.27: hard points spent on a modifier */
  modPts?: Record<string, number>;
  bag: BagEntry[];
  /** camp stash (10×10), usable only in town */
  stash: BagEntry[];
  /**
   * v1.3.2: items taken off an Amazon's off-hand by the no-dual-wield rule that fit in neither the bag nor the stash.
   * They lie on the ground in camp (put back every time she is in camp) and stay listed here, in the save, until she
   * picks them up, so they are never lost.
   */
  unclaimed?: Item[];
  equip: Partial<Record<EquipSlot, Item>>;
  /** v1.9 weapon swap: the OTHER weapon set (main hand and off-hand); `equip.main`/`equip.off` is always the active one */
  altSet?: { main?: Item; off?: Item };
  /** v1.9: which set is active: 0 = I, 1 = II (swapping exchanges the hands with `altSet`) */
  weaponSet?: 0 | 1;
  nextHand: number;
  frenzy: { stacks: number; t: number; decay: number };
  gold: number;
  /** v1.1: gold kept in the camp stash (this hero only); it is never lost when you die */
  stashGold: number;
  hpPots: number;
  mpPots: number;
  action: Action | null;
  walkPhase: number;
  moving: boolean;
  /** seconds left: shout, battle orders, concentrate (defense while swinging), berserk (defense 0), battle command */
  buffs: { shout: number; bo: number; conc: number; bers: number; bcmd: number; slowm?: number };
  /** v1.6 Sorceress buffs (cold armor, Energy Shield, Enchant, Thunder Storm, Blaze) */
  sb?: SorcBuffs;
  /** v1.39 Berserker timers (seconds left): War Shout, Iron Skin, Unbridled Wrath, the Second Leap window */
  bz?: BzBuffs;
  /** v1.58 Wildlance: stance element, Jab beat, buff timers (seconds left), the mark */
  wl?: WLG.WlState;
  flash: number;
  z: number;
  moveTarget: GroundItem | null;
  dead: boolean;
  healLeft: number;
  manaLeft: number;
  kills: number;
  /** artifacts collected from act bosses (not in the bag) */
  artifacts: FoundArtifact[];
  /** v1.8.1: Kharos beaten, so the Endless Tower's portal stands in camp */
  towerOpen?: boolean;
  /** v1.8.1: highest tower floor reached */
  towerBest?: number;
  /** v1.71: deepest Endless Tower floor whose boss this hero beat since the Cube (a deeper one guarantees a Pyre Core) */
  pyreBest?: number;
  /** v1.74: highest pit level cleared (clearing level N unlocks N+1). Absent on older saves: migrated from towerBest */
  pitCleared?: number;
  /** v1.74: chosen torment difficulty (0 = Normal) for everything outside the Pit */
  torment?: number;
  /** v1.9.2: this hero's stable id (survives slot reuse, moves with exports and cloud copies) */
  hid?: string;
  /** v1.9.2: lifetime counters kept with the hero, so a future upload can start from true totals */
  life?: HeroLife;
  /** cold: seconds of chill left (slower movement) */
  chillT: number;
  /** poison damage over time */
  poison: { t: number; dps: number };
}

export interface Monster {
  id: number;
  def: MonsterDef;
  mlvl: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dmgMin: number;
  dmgMax: number;
  ar: number;
  defense: number;
  xp: number;
  state: "idle" | "chase" | "attack" | "dead";
  atkT: number;
  windT: number;
  stunT: number;
  fearT: number;
  kx: number;
  ky: number;
  flash: number;
  fx: number;
  fy: number;
  walkPhase: number;
  pack: number;
  homeX: number;
  homeY: number;
  wanderT: number;
  wx: number;
  wy: number;
  deadT: number;
  searched: boolean;
  lastHurt: number;
  /** charge / special cooldown */
  cd: number;
  /** seconds of charge left, and its direction */
  charging: number;
  cdx: number;
  cdy: number;
  /** next special (final bosses) */
  spIdx: number;
  /** exploder fuse (-1 = not lit) */
  fuse: number;
  /** summoned by a boss */
  minion: boolean;
  /** corpse used up by Grim Ward (not drawn) */
  hidden?: boolean;
  /** 0 normal, 1 champion (blue), 2 unique (gold) */
  elite: 0 | 1 | 2;
  /** v0.9 warcry effects: where fear runs from (Grim Ward; null = from the hero), Taunt and Battle Cry debuffs */
  flee: { x: number; y: number } | null;
  taunt: { t: number; pct: number };
  bcry: { t: number; def: number; dmg: number };
  mods: EliteMod[];
  /** v0.9.4: seconds left in a boss's ground-slam windup (it stands still) */
  slamT?: number;
  /** v1.0.1: a boss walking back to its room after you got too far away (and its path home) */
  leashed?: boolean;
  homeFlow?: Uint16Array;
  /** v1.1: seconds the hunted hero has been out of reach and out of sight */
  lostT?: number;
  /** v1.0 Amazon effects: slowed (Cold Arrow), frozen (Ice/Freezing Arrow, drawn blue), Inner Sight defense cut */
  chillT?: number;
  frozenT?: number;
  /** v1.15: poison on this monster: each source deals dps for t more seconds (a cast stacks with other casts; a cloud refreshes its own) */
  poisons?: { key: number; t: number; dps: number }[];
  poisonTick?: number;
  /** v1.26: a single fire burn that follows the monster */
  burn?: { t: number; dps: number };
  burnTick?: number;
  /** v1.27: shared damage-dealt cut (Frost Orb and anything else that calls applyDamp) */
  damp?: { t: number; dmg: number };
  /** v1.28: shared damage-taken debuff (e.g. Cinder Frost's +fire taken). Stronger of each channel wins. */
  taken?: { t: number; fire?: number; cold?: number; light?: number; all?: number };
  /** v1.30: shared movement/action slow (fraction, e.g. 0.2 = 20% slower). Stronger rate wins. */
  slow?: { t: number; pct: number };
  /** v1.3: game time until which a thawed champion/unique/boss can't be frozen again */
  freezeImmuneUntil?: number;
  /** v1.3: the camp's training dummy (never dies, never fights, gives nothing) */
  dummy?: boolean;
  /** v1.31: where a dummy stands (pack dummies have their own home) */
  home?: { x: number; y: number };
  /** v1.31: leftover burn damage under 1, carried to the next tick so low-rate burns still land */
  burnCarry?: number;
  sight?: { t: number; def: number };
  /** v1.39: shared bleed (physical damage over time; any skill or class can call applyBleed) */
  bleed?: { t: number; dps: number };
  bleedTick?: number;
  bleedCarry?: number;
  /** v1.39: game time until which a stunned champion/unique/boss can't be stunned again (same windows as freeze) */
  stunImmuneUntil?: number;
}

/** v1.39 Berserker buff timers (seconds left) */
export interface BzBuffs { shout: number; iron: number; wrath: number; leap2: number; demorT?: number }
/** v1.39 Berserker ground effects: Earthquake (stays where cast) and Chain Blades (follows the hero) */
/**
 * v1.40: the one attack-speed rule. Every attack (a weapon swing, throw or bow shot, a Whirlwind spin's hits, an attack
 * leap, and weapon-damage pulses such as Ground Stomp and Earthquake, plus the spin of Chain Blades) runs at the hero's CURRENT attack
 * speed: gear IAS + Frenzy stacks + Unbridled Wrath, all summed in Derived.ias. No class or skill is special-cased.
 * Spells keep using cast speed (castTime / FCR).
 */
export function atkTime(base: number, ias: number): number {
  return base / (1 + Math.max(0, ias));
}
/** how far the blades have spun out (and later pulled back) along a 0..R radius */
function chainRadius(t: number, life: number, R: number): number {
  const out = 0.28;
  const back = 0.22;
  if (t <= out) return R * (1 - Math.pow(1 - t / out, 3));
  if (t >= life - back) return R * Math.max(0.12, (life - t) / back);
  return R;
}
/** distance from a point to a line segment */
function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return Math.hypot(px - ax, py - ay);
  const k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + k * dx), py - (ay + k * dy));
}

export interface ChainBlade { a: number; r: number }
export interface BzZone {
  k: "quake" | "chains";
  x: number; y: number; t: number; life: number; tick: number; lvl: number; pulses: number;
  /** v1.46: the spinning blades (Chain Blades only); angles in world radians, radius in tiles */
  blades?: ChainBlade[];
  /** v1.46: last time each monster was hit by this zone (monster id → game time) */
  hitAt?: Record<number, number>;
}

/** Seconds between two potions of the same kind (v0.8). */
export const POTION_CD = 1.5;

export interface GroundItem {
  id: number;
  x: number;
  y: number;
  item?: Item;
  gold?: number;
  /** artifact id (orange, auto-collected) */
  artifact?: string;
  t: number;
}

export interface FoundArtifact {
  id: string;
  /** ms since epoch */
  at: number;
  /** player level when found */
  level: number;
}

/** A monster arrow / bolt / spit in flight. */
export interface MonsterShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dist: number;
  range: number;
  dmgMin: number;
  dmgMax: number;
  ar: number;
  mlvl: number;
  elem: Elem;
  look: Shot["look"];
  color: string;
  t: number;
  big: boolean;
}

/** A telegraphed area attack (boss nova, exploder burst). */
/** Grim Ward totem: frightens monsters away. */
export interface Ward {
  x: number;
  y: number;
  t: number;
  life: number;
  radius: number;
}

export interface Nova {
  x: number;
  y: number;
  t: number;
  /** seconds of warning before it goes off */
  warn: number;
  radius: number;
  elem: Elem;
  /** v1.55: monster level of whoever made it (armor absorbs physical bursts by it) */
  ml?: number;
  dmgMin: number;
  dmgMax: number;
  done: boolean;
}

export interface HitLog {
  hand: number;
  skill: string | null;
  t: number;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  t: number;
  life: number;
  size: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  life: number;
  color: string;
  size: number;
}

/** v1.40–v1.42: Hammer of the Ancients' spirit hammer. An overhead chop pivoting at the caster's hands; the head slams just in front and lands on the hit. */
export interface SpiritHammer {
  x: number;
  y: number;
  /** the caster's position at the moment of the cast (the handle pivots at the hands here) */
  px: number;
  py: number;
  /** seconds since the cast */
  t: number;
  /** when it should land (the swing's hit moment, so it speeds up with attack speed) */
  fall: number;
  /** the moment it actually landed (t), or -1 while it is still coming down */
  hitT: number;
  /** impact radius (tiles) */
  r: number;
  seed: number;
}
export const HAMMER_IMPACT_LIFE = 0.75;

export interface Ring {
  x: number;
  y: number;
  t: number;
  life: number;
  radius: number;
  color: string;
  /** v1.6.1: drawn at its full radius from the start (fading), so its reach shows (Static Field) */
  full?: boolean;
}

export interface FrameInput {
  /** joystick in screen space, normalized; mag 0..1 */
  mx: number;
  my: number;
  mag: number;
  attack: boolean;
  skills: boolean[];
}

export interface GameEvents {
  sound(name: string): void;
  toast(text: string): void;
  changed(): void;
  died(): void;
  levelUp(level: number): void;
  shake(amount: number): void;
  /** a level boss or act boss died (v0.8.3: backup reminder) */
  bossKilled?(): void;
  /** v1.9.2: a play statistic (opt-in; see telemetry.ts). Absent in tests and simulations. */
  metric?(type: string, ctx: MetricCtx, data: Record<string, unknown>): void;
}

export interface Hand {
  /** v1.0: a bow shot or a throw (Penetrate, Pierce, Dexterity damage) */
  missile?: boolean;
  slot: EquipSlot | null;
  min: number;
  max: number;
  dmgPct: number;
  ar: number;
  crit: number;
  speed: number;
  kind: Kind | "fist";
  twoHanded: boolean;
}

export interface Derived {
  maxHp: number;
  maxMana: number;
  /** v1.34: the class resource bar's max (Wizard Arcane: base + gear +mana) and its passive regen per second (0 without a bar) */
  resMax: number;
  resRegen: number;
  /** weapons in use: [main] or [main, off] when dual wielding */
  hands: Hand[];
  dual: boolean;
  def: number;
  /** v1.55: % of a physical hit from a monster of your own level that armor absorbs (never more than BAL.armorMax) */
  armorPct: number;
  speed: number;
  ias: number;
  /** main-hand shortcuts */
  dmgMin: number;
  dmgMax: number;
  dmgPct: number;
  ar: number;
  crit: number;
  swing: number;
  /** v1.3: the ⚔ normal attack's damage per second (average hit with crits, over its real attack time; before misses) */
  dps: number;
  /** v1.3: and its attacks per second */
  aps: number;
  weaponKind: Kind | "fist";
  /** resistances in % (capped at 75) against elemental monster attacks */
  res: { fire: number; cold: number; light: number; poison: number };
  /** % of damage dealt returned as life / mana */
  ll: number;
  ml: number;
  /** % faster run/walk and increased attack speed from gear */
  frw: number;
  gearIas: number;
  /** v1.6.1: % faster cast rate from gear (capped at FCR_CAP) */
  fcr: number;
  /** v1.7: base spell damage (character level + Energy + caster items) */
  sbase: number;
  gf: number;
  mf: number;
  /** total attributes, gear included */
  stats: Stats;
}

export interface CompareRow {
  id: string;
  label: string;
  diff: number;
  digits: number;
  unit: string;
  good: boolean;
}

const avgHit = (h: Hand | undefined) => (h ? ((h.min + h.max) / 2) * (1 + h.dmgPct / 100) : 0);

/**
 * v1.3 camp training dummy: where it stands (open grass west of the campfire, off the paths), the rolling DPS window
 * (s) and how long without a hit before a session ends (its numbers stay up as "last" until the next hit).
 */
export const DUMMY_POS = TOWN_DUMMY;
export const DUMMY_PACK_POS = TOWN_DUMMY_PACK;
export const DUMMY_WINDOW = 5;
export const DUMMY_IDLE_RESET = 4;
/** v1.34: which dummy zone a hit counts for: the single dummy, or the four-dummy group behind the palisade */
export type DummyZone = "main" | "group";
export const DUMMY_ZONES: DummyZone[] = ["main", "group"];
export const dummyZoneOf = (m: { home?: { x: number; y: number } | null; x: number; y: number }): DummyZone => {
  const h = m.home ?? m;
  return Math.hypot(h.x - DUMMY_POS.x, h.y - DUMMY_POS.y) < 1 ? "main" : "group";
};
export interface DummyMeter {
  /** rolling DPS over the last DUMMY_WINDOW seconds (or since the first hit, at least 1 s) */
  dps: number;
  total: number;
  hits: number;
  /** seconds from the first hit to now (or to the last hit once the session ended) */
  secs: number;
  /** total / secs */
  avg: number;
  /** the session ended (idle); these are its final numbers */
  done: boolean;
}

/** v1.3: one entry of the buff bar */
export interface TimedBuff {
  id: string;
  label: string;
  glyph: string;
  /** seconds left and the full length */
  left: number;
  full: number;
  kind: "buff" | "debuff" | "ailment";
  stacks?: number;
  /** v1.9.1: the skill level this lasting effect was cast at (D2 stat-stick) */
  lvl?: number;
}

/** v1.3: DPS shown with one decimal under 100, whole numbers above, thousands separated */
export const fmtDps = (v: number) => (v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString("en-US"));

/** v1.5: compare rows read with reqMetPreview (a weapon's output as if its missing requirements were just met). */
export const DPS_METRICS = new Set(["dps", "dmg", "dmg2", "aps"]);
/** The stats the compare tooltip diffs, all read from derived(). */
export const COMPARE_METRICS: { id: string; label: string; get: (d: Derived) => number; digits?: number; unit?: string; lowerBetter?: boolean }[] = [
  { id: "dps", label: "DPS", get: (d) => d.dps, digits: 1 },
  { id: "dmg", label: "damage", get: (d) => avgHit(d.hands[0]), digits: 1 },
  { id: "dmg2", label: "off-hand damage", get: (d) => (d.dual ? avgHit(d.hands[1]) : 0), digits: 1 },
  { id: "aps", label: "attacks/s", get: (d) => 1 / d.swing, digits: 2 },
  { id: "ar", label: "attack rating", get: (d) => d.ar },
  { id: "crit", label: "critical strike", get: (d) => d.crit, unit: "%" },
  { id: "def", label: "defense", get: (d) => d.def },
  { id: "armorpct", label: "physical damage absorbed", get: (d) => d.armorPct, unit: "%" },
  { id: "life", label: "life", get: (d) => d.maxHp },
  { id: "mana", label: "mana", get: (d) => d.maxMana },
  { id: "arcane", label: "Arcane", get: (d) => d.resMax },
  { id: "arcane_regen", label: "Arcane regen", get: (d) => d.resRegen, digits: 2, unit: "/s" },
  { id: "str", label: "Strength", get: (d) => d.stats.str },
  { id: "dex", label: "Dexterity", get: (d) => d.stats.dex },
  { id: "vit", label: "Vitality", get: (d) => d.stats.vit },
  { id: "ene", label: "Energy", get: (d) => d.stats.ene },
  { id: "ll", label: "life leech", get: (d) => d.ll, unit: "%" },
  { id: "ml", label: "mana leech", get: (d) => d.ml, unit: "%" },
  { id: "frw", label: "run speed", get: (d) => d.frw, unit: "%" },
  { id: "ias", label: "attack speed", get: (d) => d.gearIas, unit: "%" },
  { id: "fcr", label: "cast speed", get: (d) => d.fcr, unit: "%" },
  { id: "sbase", label: "base spell damage", get: (d) => Math.round(d.sbase) },
  { id: "fres", label: "fire resist", get: (d) => d.res.fire, unit: "%" },
  { id: "cres", label: "cold resist", get: (d) => d.res.cold, unit: "%" },
  { id: "lres", label: "lightning resist", get: (d) => d.res.light, unit: "%" },
  { id: "pres", label: "poison resist", get: (d) => d.res.poison, unit: "%" },
  { id: "gf", label: "gold find", get: (d) => d.gf, unit: "%" },
  { id: "mf", label: "magic find", get: (d) => d.mf, unit: "%" },
];

/**
 * Which compare rows each affix stat shows up in. A Record over every StatKey, so adding a new
 * affix stat won't compile until it's mapped here (and the unit test checks each one really changes).
 */
export const STAT_COMPARE: Record<StatKey, string[]> = {
  edmg: ["dmg"], mindmg: ["dmg"], maxdmg: ["dmg"], ar: ["ar"], str: ["str"], dex: ["dex"], vit: ["vit", "life"], ene: ["ene", "mana", "sbase"],
  life: ["life"], mana: ["mana"], ll: ["ll"], ml: ["ml"], frw: ["frw"], ias: ["ias", "aps"], fres: ["fres"], cres: ["cres"], lres: ["lres"],
  pres: ["pres"], ares: ["fres", "cres", "lres", "pres"], edef: ["def"], def: ["def"], gf: ["gf"], mf: ["mf"], skill: ["skill:*"],
  fcr: ["fcr"], clsk: ["skill:*"], tabsk: ["skill:*"], tiersk: ["skill:*"], sdmg: ["sbase"],
};

/** Base walking speed in tiles per second (v0.3: raised from 3.5 to keep the v0.1 on-screen speed after the pixel-art rescale). */
export const BASE_RUN = 4.6;

export const BASE_POTS = 4;
/**
 * Leech by damage source, the same for every class (v1.7.1 audit, v1.7.2 D2-style):
 * - weapon hits (playerHit: melee, thrown, arrows, incl. the skills that swing or throw the weapon) leech in full;
 * - skill effects (elemHit and directHit: spells, bursts, bolts, chains, clouds, War Cry) leech at SPELL_LEECH_PCT
 *   of gear leech, with no per-second cap;
 * - minions (Valkyrie) never leech for the hero;
 * - then every source is multiplied by leechDrainFor (monster tier × act), like D2 drain effectiveness × difficulty.
 */
export const SPELL_LEECH_PCT = BAL.leechSpellPct; // v1.63: the number lives in src/balance.ts
export const VENDOR_W = 10;
export const VENDOR_H = 10; // v1.0: room for bows, a spear and arrows
/** v1.49: generated merchant items are never more than this many levels above the hero. */
export const VENDOR_LEVEL_SLACK = 5;
/** Highest item level a merchant may generate for this character. Affixes and the v1.44 +skill unlock gate use this ilvl. */
export const vendorMaxIlvl = (charLevel: number) => Math.max(1, Math.floor(charLevel)) + VENDOR_LEVEL_SLACK;
/** Highest required level a generated merchant item may have (the same cap as vendorMaxIlvl). */
export const vendorMaxReq = (charLevel: number) => vendorMaxIlvl(charLevel);
export const BASE_STATS: Stats = { str: 30, dex: 20, vit: 25, ene: 10 };
/** v1.0: per-class starting attributes and life/mana growth (D2 numbers) */
/** mana (and, v1.34, the +mana part of a class resource) fills in this many seconds at 1× regen */
export const MANA_REGEN_SECS = 45;
/** v1.34: passive resource regen per second for `gearMana` points of +mana (0 with no gear: no base regen) */
export const resourceRegenPerSec = (gearMana: number, mult = 1): number => (gearMana / MANA_REGEN_SECS) * mult;

export const CLASS_DEF: Record<HeroClass, { stats: Stats; life: number; lifePerVit: number; mana: number; manaPerEne: number; lifePerLvl?: number; manaPerLvl?: number; manaRegen?: number; resource?: ClassResourceDef }> = {
  barbarian: { stats: BASE_STATS, life: 55, lifePerVit: 4, mana: 10, manaPerEne: 1.5 },
  amazon: { stats: { str: 20, dex: 25, vit: 20, ene: 15 }, life: 50, lifePerVit: 3, mana: 15, manaPerEne: 1.5 },
  // v1.6: D2 Sorceress: 10 Str, 25 Dex, 10 Vit, 35 Energy; 40 life (+1 a level, +2 per Vitality), 35 mana (+2 a level,
  // +2 per Energy). Her mana also comes back 2× as fast as the others' (more with Warmth).
  sorceress: { stats: { str: 10, dex: 25, vit: 10, ene: 35 }, life: 40, lifePerVit: 2, mana: 35, manaPerEne: 2, lifePerLvl: 1, manaPerLvl: 2, manaRegen: 2 },
  // v1.25: Wizard is a frail caster like the Sorceress (same starting stats and life). Skills use a build-and-spend
  // Arcane bar, not mana, so Energy still feeds spell damage but not a mana pool.
  wizard: { stats: { str: 10, dex: 25, vit: 10, ene: 35 }, life: 40, lifePerVit: 2, mana: 10, manaPerEne: 0, lifePerLvl: 1, manaPerLvl: 0, resource: ARCANE },
  // v1.39: the Berserker starts like the Barbarian (same stats and life growth) but fights with Fury, not mana
  berserker: { stats: BASE_STATS, life: 55, lifePerVit: 4, mana: 10, manaPerEne: 0, manaPerLvl: 0, resource: FURY },
  // v1.58: the Wildlance is a nimble reach fighter: Amazon-like Dex, a bit more Strength and life; Surge, not mana
  wildlance: { stats: { str: 25, dex: 25, vit: 20, ene: 10 }, life: 52, lifePerVit: 3, mana: 10, manaPerEne: 0, manaPerLvl: 0, resource: SURGE },
};
export const isHeroClass = (c: unknown): c is HeroClass => (HERO_CLASSES as string[]).includes(c as string);

/** Total XP needed to reach level L+1 from level L. */
export const xpForLevel = (L: number) => (L <= 1 ? 0 : Math.round(100 * Math.pow(L - 1, 1.9)));

/** Current save schema. Bump it (and add a migration step) whenever the save shape changes. */
/** v1.9.2: counters that live with the hero (additive save fields; the save version stays 7) */
export interface HeroLife { deaths: number; crafts: number; goldSpent: number; bossKills: number }
/** v1.9.2: a hero's stable id: made once from its (random, never changing) seed, then saved with it. */
export const heroIdFor = (seed: number) => `h${(Math.abs(Math.floor(Number(seed) || 0)) % 2147483647).toString(36)}`;
export const SAVE_VERSION = 8; // v1.52: shared town stash tabs (v7 saves: the one stash grid becomes tab 1)

export interface SaveData {
  /** schema version (SAVE_VERSION when written) */
  v: number;
  /** ms since epoch, set by saveGame */
  savedAt?: number;
  /** copy of the player's settings, so exports carry them */
  settings?: Record<string, unknown>;
  seed: number;
  floor: number;
  maxFloor: number;
  player: Pick<Player, "level" | "xp" | "base" | "statPoints" | "skillPoints" | "skills" | "slots" | "bag" | "equip" | "gold" | "hpPots" | "mpPots" | "kills"> & {
    /** v1.58 Wildlance stance element (absent = fire) */
    stance?: string;
    stashGold?: number; stash?: BagEntry[]; unclaimed?: Item[]; artifacts?: FoundArtifact[]; towerOpen?: boolean; towerBest?: number; pyreBest?: number; pitCleared?: number; torment?: number; hid?: string; life?: HeroLife; altSet?: { main?: Item; off?: Item }; weaponSet?: 0 | 1; cls?: HeroClass; name?: string; mainAtk?: string | null; resource?: number; skillMods?: Record<string, string>; modPts?: Record<string, number>;
  };
  /** v1.0: when the (shared) stash last changed; the newest copy of the stash wins across heroes */
  stashAt?: number;
  /** v8: the shared town stash, 10 tabs (a v7 save's single stash grid becomes tab 1). player.stash is not saved in v8. */
  stashTabs?: BagEntry[][];
  /** v8: the tab this hero last had open (0-based) */
  stashTab?: number;
  /** v8: how many tabs have been opened on this device (never goes down, even if the highest hero is deleted) */
  stashOpen?: number;
  /** v1.71 Horadric Cube materials (a copy of the shared stash's counters; the newest copy wins like the tabs) */
  mats?: { c: number; s: number; p: number };
  /** v1.74 gems in Brann's stores (a copy of the shared stash's counters, like mats) */
  gems?: GEMS.GemBag;
  /** items that didn't fit when an old save was converted */
  migratedSold?: number;
  migratedFrom?: number;
  /** v4: skills whose points were refunded because the tree changed (names) */
  refundedSkills?: string[];
  refundedPoints?: number;
  /** v6: skill points refunded by the D2 per-level skill cap */
  cappedSkills?: string[];
  cappedPoints?: number;
  /** v6: deepest level of the old endless crypt (set when a pre-acts save is converted) */
  actsFrom?: number;
}


/** Skill points granted by character level. Every class starts with 1 at level 1 and gains 1 more on each level-up. */
export function skillPointsEarned(level: number): number {
  const lvl = Math.max(1, Math.min(99, Math.floor(Number(level) || 1)));
  return lvl;
}

/** Hard points spent in skills plus modifiers (gear +skills do not count). */
export function skillPointsAllocated(p: { skills?: Record<string, number>; modPts?: Record<string, number> }): number {
  let n = 0;
  for (const v of Object.values(p.skills ?? {})) n += Math.max(0, Math.floor(Number(v) || 0));
  for (const v of Object.values(p.modPts ?? {})) n += Math.max(0, Math.floor(Number(v) || 0));
  return n;
}

/**
 * Return unspent skill points to (points earned for the level) minus (points in skills and modifiers).
 * Only raises the pool, so a higher value is left alone. Safe to run on every load, every class.
 */
export function repairSkillPoints(p: { level: number; skillPoints: number; skills?: Record<string, number>; modPts?: Record<string, number> }): number {
  const cur = Math.max(0, Math.floor(Number(p.skillPoints) || 0));
  const expected = Math.max(0, skillPointsEarned(p.level) - skillPointsAllocated(p));
  if (cur < expected) {
    p.skillPoints = expected;
    return expected - cur;
  }
  p.skillPoints = cur;
  return 0;
}

/** Refund modifier points that no longer belong to a learned skill of this class (unknown id, other class, or the skill was removed). */
export function refundOrphanMods(p: { cls?: HeroClass; skills?: Record<string, number>; skillPoints: number; skillMods?: Record<string, string>; modPts?: Record<string, number> }): number {
  if (!p.modPts) return 0;
  let back = 0;
  for (const [mid, n] of Object.entries({ ...p.modPts })) {
    const pts = Math.max(0, Math.floor(Number(n) || 0));
    const s = skillForMod(mid);
    const ok = !!s && s.cls !== "any" && (!p.cls || s.cls === p.cls) && (p.skills?.[s.id] ?? 0) > 0 && pts > 0;
    if (ok) continue;
    back += pts;
    delete p.modPts[mid];
  }
  if (back) p.skillPoints = (Number(p.skillPoints) || 0) + back;
  return back;
}

/**
 * Refund points from any skill the hero can't legally have under the current tree
 * (level too low, a prerequisite with no points, or a skill that no longer exists).
 * Repeats until stable, since refunding one skill can break a later one. Also clears hotbar slots.
 */
export function refundSkills(p: Pick<Player, "level" | "skills" | "slots" | "skillPoints"> & { cls?: HeroClass; modPts?: Record<string, number>; skillMods?: Record<string, string> }): { names: string[]; points: number } {
  const names: string[] = [];
  let points = 0;
  for (let changed = true; changed; ) {
    changed = false;
    for (const [id, pts] of Object.entries(p.skills)) {
      if (!pts) continue;
      const def = SKILL_BY_ID[id];
      const ok = def && def.cls !== "any" && (def.cls === (p.cls ?? "barbarian")) && p.level >= def.reqLvl && (def.prereq ?? []).every((q) => (p.skills[q] ?? 0) > 0);
      if (ok) continue;
      points += pts;
      names.push(def ? def.name : id);
      delete p.skills[id];
      for (const m of def?.mods ?? []) {
        const mp = Math.max(0, Math.floor(Number(p.modPts?.[m.id]) || 0));
        if (mp) {
          points += mp;
          if (p.modPts) delete p.modPts[m.id];
        }
      }
      if (p.skillMods) delete p.skillMods[id];
      changed = true;
    }
  }
  if (points) {
    p.skillPoints += points;
    p.slots = p.slots.map((s) => (s && (p.skills[s] || isBasic(s)) ? s : null));
  }
  return { names, points };
}

/**
 * v0.8 (D2 rule): trim hard points above 1 + (character level − required level) and refund them.
 * Returns how many points came back and from which skills.
 */
export function capSkills(p: Pick<Player, "level" | "skills" | "skillPoints">): { names: string[]; points: number } {
  const names: string[] = [];
  let points = 0;
  for (const [id, pts] of Object.entries(p.skills)) {
    const def = SKILL_BY_ID[id];
    if (!def || !pts) continue;
    const cap = skillCap(p.level, def.reqLvl);
    if (pts > cap) {
      points += pts - cap;
      names.push(def.name);
      p.skills[id] = cap;
    }
  }
  p.skillPoints += points;
  return { names, points };
}

/** Which mastery boosts each weapon kind in melee (D2: Pole Arm for staves is our call; spears = javelins). */
const MASTERY_OF: Partial<Record<Kind | "fist", string>> = {
  sword: "sword_mastery", axe: "axe_mastery", mace: "mace_mastery", spear: "spear_mastery", staff: "polearm_mastery",
};

const MELEE_SKILLS = new Set(["bash", "double_swing", "stun", "frenzy", "concentrate", "berserk", "jab", "power_strike", "impale", "charged_strike", "fend", "lightning_strike"]);
/**
 * v1.43: how far past melee hit range (tiles) the hero will walk to land a Basic or melee skill. Shared, every class.
 * About one close-the-gap (a typical "just outside" on a phone is 1–3 tiles short); not a full-screen chase, so a tap
 * with a distant pack doesn't send you walking across the room. Leap's range is 6 tiles; this is 4 past hit reach.
 */
export const MELEE_CHASE = 4;
/** v1.43: a walk-in that has taken this long is cancelled (stuck or kiting); a 4-tile close is well under 2 s */
const MELEE_CHASE_T = 2.5;
/** stick magnitude that counts as "I want to move" (same bar as cancelling Return to Town) */
const APPROACH_STICK = 0.35;
/** v1.0 Amazon skill groups */
const SPEAR_MELEE = new Set(["jab", "power_strike", "impale", "charged_strike", "fend", "lightning_strike"]);
const JAV_THROWS = new Set(["poison_javelin", "lightning_bolt", "plague_javelin", "lightning_fury"]);
/** v1.3.2: like Diablo II, only the Barbarian dual wields; the Amazon's off-hand takes a shield (or a quiver with a bow) */
export const AMAZON_OFFHAND_MSG = "Amazons can't dual wield";
/** v1.6: the Sorceress doesn't dual wield either (a shield or an orb goes in her off-hand) */
export const NO_DUAL_MSG: Partial<Record<HeroClass, string>> = { amazon: AMAZON_OFFHAND_MSG, sorceress: "Sorceresses can't dual wield (shield or orb)", wizard: "Wizards can't dual wield (shield or orb)" };
/** v1.3.2: a weapon (not a shield or quiver) */
export const isWeaponItem = (it: Item | undefined | null) => !!it && BASE_BY_ID[it.baseId]?.slot === "weapon";
/** v1.3.1: the colour of a pierce (tag, sparks, arrow streak): used by no element, crit or magic, so it shows on any arrow */
export const PIERCE_COLOR = "#ff5ce1";
/**
 * v1.3.1: which arrow and throw skills can pierce (roll the Pierce passive on each monster they hit). Exploding,
 * Immolation and Freezing Arrow burst and stop, Guided Arrow stops on its target; Plague Javelin and Lightning Fury
 * burst; Lightning Bolt always passes through (no roll). null = a normal shot or throw.
 */
export const PIERCING_SKILLS = new Set<string | null>([null, "magic_arrow", "fire_arrow", "cold_arrow", "ice_arrow", "multiple_shot", "strafe", "poison_javelin", "plague_javelin", "double_throw"]);
const BOW_SKILLS = new Set(["magic_arrow", "fire_arrow", "cold_arrow", "multiple_shot", "exploding_arrow", "guided_arrow", "ice_arrow", "strafe", "immolation_arrow", "freezing_arrow"]);
const TWO_HIT = new Set(["double_swing", "frenzy"]);
/** v1.2: the main ⚔ button can hold a basic attack or any active skill of the hero's class */
export function mainAtkOk(id: unknown, cls: HeroClass): id is string {
  if (typeof id !== "string") return false;
  if (isBasic(id)) return true;
  const s = SKILL_BY_ID[id];
  return !!s && s.kind === "active" && s.implemented && s.cls === cls;
}
/**
 * v1.2: skills that don't attack (warcries, Leap, Amazon helpers). On ⚔ they fire once per press; holding ⚔ after
 * that keeps attacking normally, so a held button never burns mana re-casting a buff.
 */
export const ONCE_PER_PRESS = new Set(["leap", "howl", "find_potion", "taunt", "shout", "find_item", "battle_cry", "battle_orders", "grim_ward", "war_cry", "battle_command", "inner_sight", "slow_missiles", "decoy", "valkyrie",
  "blaze", "enchant", "frozen_armor", "shiver_armor", "chilling_armor", "thunder_storm", "energy_shield", "teleport",
  // v1.39 Berserker: free buffs and the leap fire once per press
  "bzk_war_shout", "bzk_iron_skin", "bzk_leap",
  // v1.58 Wildlance: the free Utility buffs fire once per press
  "wl_ward", "wl_tempo", "wl_mark"]);
/**
 * v1.3 freeze resistance by monster tier: base share of a freeze (and half of it for chill) shaved off, plus
 * FREEZE_RES_PER_FLOOR per floor past the first for everything but normal monsters, capped at FREEZE_RES_CAP; and how
 * long (s) after a freeze wears off before that monster can be frozen again. Act bosses ("final") are never frozen.
 */
export type FreezeTier = "normal" | "champion" | "unique" | "boss" | "final";
export const FREEZE_RES_BASE: Record<FreezeTier, number> = { normal: 0, champion: 0.2, unique: 0.35, boss: 0.55, final: 0.6 };
export const FREEZE_IMMUNE: Record<FreezeTier, number> = { normal: 0, champion: 0.75, unique: 1.5, boss: 3, final: 0 };
/** chilled monsters move and act at this share of their speed (cold resistance makes bosses shake it off sooner) */
export const CHILL_SPEED: Record<FreezeTier, number> = { normal: 0.5, champion: 0.5, unique: 0.55, boss: 0.65, final: 0.7 };
export const FREEZE_RES_PER_FLOOR = 0.004;
export const FREEZE_RES_CAP = 0.8;
export function freezeTier(rank: string, elite: number): FreezeTier {
  return rank === "final" ? "final" : rank === "boss" ? "boss" : elite === 2 ? "unique" : elite === 1 ? "champion" : "normal";
}
export function freezeResFor(rank: string, elite: number, floor: number): number {
  const t = freezeTier(rank, elite);
  if (t === "normal") return 0;
  return Math.min(FREEZE_RES_CAP, FREEZE_RES_BASE[t] + FREEZE_RES_PER_FLOOR * Math.max(0, floor - 1));
}
/** v1.7.2: share of leech that actually returns, by monster tier (champions / uniques / level bosses / act bosses). v1.63: in src/balance.ts (BAL.leechTierDrain). */
export const LEECH_TIER_DRAIN: Record<FreezeTier, number> = BAL.leechTierDrain;
/** v1.7.2: Act I keeps all leech, Act II 75%, Act III 50% (D2 Nightmare), Act IV 33% (D2 Hell), Act V 25%. v1.63: BAL.leechActDrain. */
export const LEECH_ACT_DRAIN: readonly number[] = BAL.leechActDrain;
export function leechDrainFor(rank: string, elite: number, floor: number): number {
  const acts = BAL.leechActDrain;
  const act = Math.max(1, Math.min(acts.length, actOf(floor) || 1));
  return BAL.leechTierDrain[freezeTier(rank, elite)] * acts[act - 1];
}

/** v1.2.2: Guided Arrow homing: lock-on radius in flight (tiles), turn rate (rad/s), aim cone at release (rad), and how much
 * further than the bow's range it may fly while chasing */
export const GUIDED_SEEK_R = 9;
export const GUIDED_TURN = 9;
export const GUIDED_AIM_CONE = 0.61;
export const GUIDED_RANGE_MUL = 2.5;
/** v1.2: removing one skill or stat point costs this much gold per character level (level 20: 1,000 gold) */
export const RESPEC_GOLD_PER_LEVEL = 50;
export const respecCost = (level: number) => RESPEC_GOLD_PER_LEVEL * Math.max(1, level);
/** v1.7.2: temporarily free for testing. Set false to restore gold costs; respecCost is unchanged. */
/** v1.22: how long a held skill / ⚔ must stay short of mana before the auto mana potion is drunk (seconds) */
export const AUTO_MP_HOLD_S = 0.3;
export const RESPEC_FREE = true;
export const respecCharge = (level: number) => (RESPEC_FREE ? 0 : respecCost(level));

/** Drop anything that would crash the game (unknown item classes, broken bag entries). */
function sanitizeV3(d: SaveData): SaveData {
  const p = d.player;
  if (!p || typeof p !== "object") return d;
  const okEntry = (e: BagEntry) => e && e.item && BASE_BY_ID[e.item.baseId] && Number.isFinite(e.x) && Number.isFinite(e.y);
  if (Array.isArray(p.bag)) p.bag = p.bag.filter(okEntry);
  p.stash = Array.isArray(p.stash) ? p.stash.filter(okEntry) : [];
  if (p.unclaimed !== undefined) p.unclaimed = Array.isArray(p.unclaimed) ? p.unclaimed.filter((it) => it && BASE_BY_ID[it.baseId]) : [];
  if (p.equip && typeof p.equip === "object") for (const k of Object.keys(p.equip) as EquipSlot[]) if (!p.equip[k] || !BASE_BY_ID[p.equip[k]!.baseId]) delete p.equip[k];
  // v1.9: the other weapon set: known items only, nothing else
  if (p.altSet !== undefined) {
    const a = p.altSet && typeof p.altSet === "object" ? p.altSet : {};
    const out: { main?: Item; off?: Item } = {};
    for (const k of ["main", "off"] as const) if (a[k] && BASE_BY_ID[a[k]!.baseId]) out[k] = a[k];
    if (out.main || out.off) p.altSet = out;
    else delete p.altSet;
  }
  if (p.weaponSet !== undefined && p.weaponSet !== 1) delete p.weaponSet;
  // v1.9.2: the hero's id and lifetime counters (both optional; heroes without them get an id from their seed)
  if (p.hid !== undefined && !(typeof p.hid === "string" && /^[A-Za-z0-9_-]{2,40}$/.test(p.hid))) delete p.hid;
  if (p.life !== undefined) {
    const l = p.life && typeof p.life === "object" ? (p.life as Partial<HeroLife>) : {};
    const n = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
    p.life = { deaths: n(l.deaths), crafts: n(l.crafts), goldSpent: n(l.goldSpent), bossKills: n(l.bossKills) };
  }
  if (!p.skills || typeof p.skills !== "object") p.skills = {};
  if (!Array.isArray(p.slots)) p.slots = [null, null, null];
  for (const k of ["hpPots", "mpPots", "kills", "statPoints", "skillPoints"] as const) if (!Number.isFinite(p[k])) p[k] = 0;
  return d;
}

/**
 * Bring any older save up to the current version, one step at a time:
 * v1 (20-slot list) → v2 (grid bag, D2 slots) → v3 (item classes) → v4 (D2 1.10 skill tree: refund skills that no longer qualify).
 * Never wipe: every step keeps the hero, and anything that can't be kept is turned into gold or points.
 */
export function migrateSave(raw: unknown): SaveData | null {
  const d = migrateSaveSteps(raw);
  // v0.9.3: three skill buttons; a value on a 4th (from v0.9-v0.9.2) is dropped, the skill stays learned
  if (d?.player && Array.isArray(d.player.slots)) {
    d.player.slots = d.player.slots.slice(0, SKILL_SLOTS);
    while (d.player.slots.length < SKILL_SLOTS) d.player.slots.push(null);
  }
  return d;
}
function migrateSaveSteps(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as { v: number };
  if (d.v === 8) return sanitizeV8(sanitizeV7(sanitizeV6(sanitizeV3(d as SaveData))));
  if (d.v === 7) return toV8(sanitizeV7(sanitizeV6(sanitizeV3(d as SaveData))));
  if (d.v === 6) return toV8(toV7(sanitizeV6(sanitizeV3(d as SaveData))));
  if (d.v === 5) return toV8(toV7(toV6(sanitizeV3(d as SaveData))));
  if (d.v === 4) return toV8(toV7(toV6(toV5(sanitizeV3(d as SaveData)))));
  const v3 = d.v === 3 ? sanitizeV3(d as SaveData) : migrateToV3(raw);
  if (!v3) return null;
  return toV8(toV7(toV6(toV5(toV4(v3)))));
}

/** v8 (v1.52): the shared town stash gets tabs. The one stash grid every older save carries becomes tab 1, items untouched. */
function toV8(d: SaveData): SaveData {
  d.v = 8;
  d.stashTabs = [Array.isArray(d.player.stash) ? d.player.stash : []];
  d.stashTab = 0;
  return sanitizeV8(d);
}

/** v8: always exactly 10 clean tabs; player.stash is the open one (in memory only, not written to a v8 save). */
function sanitizeV8(d: SaveData): SaveData {
  const okEntry = (e: BagEntry) => e && e.item && BASE_BY_ID[e.item.baseId] && Number.isFinite(e.x) && Number.isFinite(e.y);
  // a v8 save that somehow lost its tabs but still carries a stash grid keeps that grid as tab 1 (nothing is dropped)
  const tabs = normalizeStashTabs(Array.isArray(d.stashTabs) ? d.stashTabs : [Array.isArray(d.player.stash) ? d.player.stash : []]);
  for (const tab of tabs) {
    const kept = tab.filter(okEntry);
    tab.length = 0;
    tab.push(...kept);
    stackPotions(tab);
  }
  d.stashTabs = tabs;
  const n = Math.floor(Number(d.stashTab) || 0);
  d.stashTab = n >= 0 && n < STASH_TABS ? n : 0;
  const open = Math.floor(Number(d.stashOpen) || 0);
  d.stashOpen = Math.max(STASH_TABS_START, Math.min(STASH_TABS, open));
  d.player.stash = tabs[d.stashTab];
  return d;
}

/** v7 (v1.0): every hero before multiple heroes was a Barbarian. Nothing else changes. */
function toV7(d: SaveData): SaveData {
  d.v = 7;
  d.player.cls = "barbarian";
  if (typeof d.player.name !== "string" || !d.player.name.trim()) d.player.name = "Barbarian";
  return sanitizeV7(d);
}

/** v1.27: Arcane Burst was a v1.25 placeholder; its points and buttons move to Meteor. No SAVE_VERSION bump. */
function remapWizardBurst(p: SaveData["player"]) {
  const n = Number(p.skills?.wiz_burst) || 0;
  if (n) {
    p.skills = p.skills ?? {};
    p.skills.wiz_meteor = (Number(p.skills.wiz_meteor) || 0) + n;
    delete p.skills.wiz_burst;
  }
  if (Array.isArray(p.slots)) p.slots = p.slots.map((s) => (s === "wiz_burst" ? "wiz_meteor" : s));
  if (p.mainAtk === "wiz_burst") p.mainAtk = "wiz_meteor";
}

/** v1.30 / v1.42: renamed modifier ids keep their saved picks and points. No SAVE_VERSION bump. */
function remapNamedMods(p: SaveData["player"], map: Record<string, string>) {
  if (p.skillMods && typeof p.skillMods === "object") {
    for (const [skill, mid] of Object.entries(p.skillMods)) {
      const next = map[mid];
      if (next) p.skillMods[skill] = next;
    }
  }
  if (p.modPts && typeof p.modPts === "object") {
    for (const [mid, n] of Object.entries({ ...p.modPts })) {
      const next = map[mid];
      if (!next || !n) continue;
      p.modPts[next] = (Number(p.modPts[next]) || 0) + (Number(n) || 0);
      delete p.modPts[mid];
    }
  }
}
function remapWizardMods(p: SaveData["player"]) {
  remapNamedMods(p, WIZ_MOD_REMAP);
}

function sanitizeV7(d: SaveData): SaveData {
  const p = d.player;
  remapWizardBurst(p);
  remapWizardMods(p);
  remapNamedMods(p, BZ.BZK_MOD_REMAP);
  remapNamedMods(p, WL_MOD_REMAP);
  if (!isHeroClass(p.cls)) p.cls = "barbarian";
  if (typeof p.name !== "string" || !p.name.trim()) p.name = CLASS_NAME[p.cls];
  p.name = p.name.slice(0, 16);
  if (p.mainAtk !== null && p.mainAtk !== undefined && !mainAtkOk(p.mainAtk, p.cls)) p.mainAtk = null;
  // points in another class's skills (hand-edited or mixed-up save) go back to the pool, never lost
  if (p.skills && typeof p.skills === "object")
    for (const [id, n] of Object.entries(p.skills)) {
      const def = SKILL_BY_ID[id];
      if (def && def.cls !== p.cls && def.cls !== "any") {
        p.skillPoints = (Number(p.skillPoints) || 0) + (Number(n) || 0);
        delete p.skills[id];
      }
    }
  refundOrphanMods(p);
  repairSkillPoints(p);
  // v1.6.3: loose potions in the backpack and stash merge into stacks (same count, fewer cells; nothing is lost)
  if (Array.isArray(p.bag)) stackPotions(p.bag);
  if (Array.isArray(p.stash)) stackPotions(p.stash);
  // a slot holding a skill of another class (hand-edited save) is cleared; basic attacks are fine
  if (Array.isArray(p.slots)) p.slots = p.slots.map((s) => (s && (isBasic(s) || SKILL_BY_ID[s]?.cls === p.cls) ? s : null));
  return d;
}

/** Keep only known, unique artifacts and floors inside the game. */
function sanitizeV6(d: SaveData): SaveData {
  const seen = new Set<string>();
  const list = Array.isArray(d.player.artifacts) ? d.player.artifacts : [];
  d.player.artifacts = list.filter((a) => a && ARTIFACT_BY_ID[a.id] && !seen.has(a.id) && seen.add(a.id));
  // v1.8.1: the Sanctum of the Four (floor 101) can be the deepest level; tower floors are never saved
  d.floor = Math.max(1, Math.min(SANCTUM_FLOOR, Number(d.floor) || 1));
  d.maxFloor = Math.max(d.floor, Math.min(SANCTUM_FLOOR, Number(d.maxFloor) || 1));
  if (d.player.towerOpen !== undefined) d.player.towerOpen = d.player.towerOpen === true;
  if (d.player.towerBest !== undefined) d.player.towerBest = Math.max(0, Math.floor(Number(d.player.towerBest) || 0));
  // v1.71: the deepest tower boss beaten since the Cube (its guaranteed Pyre Core); a hero from before starts at their tower best
  d.player.pyreBest = Math.max(0, Math.floor(Number(d.player.pyreBest ?? d.player.towerBest) || 0)) || undefined;
  if (d.player.pyreBest === undefined) delete d.player.pyreBest;
  if (d.mats !== undefined) d.mats = CUBE.cleanMats(d.mats);
  if (d.gems !== undefined) d.gems = GEMS.cleanGems(d.gems);
  {
    // v1.74: the Endless Tower became the Pit. The old towerBest was the highest tower floor reached; reaching floor N
    // meant floor N-1 was cleared, so pit levels 1..towerBest are open and 1..towerBest-1 count as cleared.
    const tb = Math.max(0, Math.floor(Number(d.player.towerBest) || 0));
    // (once saved by v1.74, pitCleared is always written, even as 0, so this runs once per old save)
    if (d.player.pitCleared === undefined) d.player.pitCleared = Math.max(0, tb - 1);
    else d.player.pitCleared = Math.max(0, Math.floor(Number(d.player.pitCleared) || 0));
    d.player.torment = Math.max(0, Math.min(DIFF.TORMENT_MAX, Math.floor(Number(d.player.torment) || 0))) || undefined;
    if (d.player.torment === undefined) delete d.player.torment;
    // sockets and gems on items: clean nonsense, keep everything else
    const pl = d.player as unknown as { bag?: { item?: Item }[]; equip?: Record<string, Item>; altSet?: Record<string, Item>; unclaimed?: Item[]; stash?: { item?: Item }[] };
    const lists: unknown[] = [pl.bag, pl.stash, d.stashTabs, pl.unclaimed];
    const fix = (x: unknown) => { if (x && typeof x === "object" && typeof (x as Item).baseId === "string") GEMS.cleanSockets(x as Item); };
    for (const L of lists) if (Array.isArray(L)) for (const e of L) { if (Array.isArray(e)) e.forEach(fix); else if (e && typeof e === "object" && "item" in e) fix((e as { item?: unknown }).item); else fix(e); }
    for (const rec of [pl.equip, pl.altSet]) if (rec && typeof rec === "object") Object.values(rec).forEach(fix);
  }
  // v1.8: Act IV used to be the end. A hero holding the Cinder Crown (Malakar beaten) gets Act V's first waypoint.
  const fifth = firstFloorOf(5);
  if (d.player.artifacts.some((a) => a.id === "cinder_crown") && d.maxFloor < fifth) d.maxFloor = fifth;
  return d;
}

/**
 * v6: the dungeon became four acts of five levels. Old saves had one endless crypt, so the hero
 * keeps their Act I progress: floors past level 5 clamp to Act I level 5 (the Ember Lich), and
 * the artifact collection starts empty.
 */
function toV6(d: SaveData): SaveData {
  d.v = 6;
  d.player.artifacts = [];
  const f = Number(d.floor) || 1;
  const mf = Math.max(f, Number(d.maxFloor) || 1);
  d.actsFrom = mf;
  if (Number.isFinite(d.player.level) && d.player.skills) {
    const c = capSkills(d.player);
    if (c.points) {
      d.cappedSkills = c.names;
      d.cappedPoints = c.points;
    }
  }
  d.floor = Math.max(1, Math.min(LEVELS_PER_ACT, f));
  d.maxFloor = Math.max(1, Math.min(LEVELS_PER_ACT, mf));
  return d;
}

/** v5: backpack grew from 10×4 to 10×8 (positions unchanged) and the camp stash was added (empty). */
function toV5(d: SaveData): SaveData {
  d.v = 5;
  if (!Array.isArray(d.player.stash)) d.player.stash = [];
  return d;
}

function toV4(d: SaveData): SaveData {
  const p = d.player;
  if (!Number.isFinite(p.level)) p.level = 1;
  const r = refundSkills(p);
  d.v = 4;
  if (r.points) {
    d.refundedSkills = r.names;
    d.refundedPoints = r.points;
  }
  return d;
}

function migrateToV3(raw: unknown): SaveData | null {
  const d = raw as Record<string, unknown> & { v: number };
  if (d.v !== 1 && d.v !== 2) return null;
  const op = d.player as Record<string, unknown>;
  const equip: Partial<Record<EquipSlot, Item>> = {};
  let loose: Item[] = [];
  if (d.v === 1) {
    const oldEq = (op.equip ?? {}) as Record<string, Item>;
    const map: Record<string, EquipSlot> = { weapon: "main", shield: "off", armor: "chest", helm: "head", gloves: "gloves", boots: "boots" };
    for (const [k, v] of Object.entries(oldEq)) if (v && map[k]) equip[map[k]] = v;
    loose = ((op.inventory as (Item | null)[]) ?? []).filter((it): it is Item => !!it);
  } else {
    Object.assign(equip, op.equip ?? {});
    loose = ((op.bag as BagEntry[]) ?? []).map((e) => e.item);
  }
  // convert items to the class system
  for (const k of Object.keys(equip) as EquipSlot[]) {
    const it = migrateItem(equip[k]!);
    if (it) equip[k] = it;
    else delete equip[k];
  }
  if (isTwoHanded(equip.main) && equip.off) {
    loose.push(equip.off);
    delete equip.off;
  }
  // repack the bag (sizes changed); small items first so as many as possible survive
  const items = loose.map(migrateItem).filter((it): it is Item => !!it);
  const area = (it: Item) => BASE_BY_ID[it.baseId].w * BASE_BY_ID[it.baseId].h;
  items.sort((a, b) => area(a) - area(b));
  const bag: BagEntry[] = [];
  let gold = Number(op.gold ?? 0);
  let sold = 0;
  for (const it of items) {
    if (!addItem(bag, it)) {
      gold += sellPrice(it);
      sold++;
    }
  }
  const floor = Number(d.floor ?? 1);
  return {
    v: 3, seed: Number(d.seed), floor, maxFloor: Number(d.maxFloor ?? floor), migratedSold: sold, migratedFrom: d.v,
    player: {
      level: op.level as number, xp: op.xp as number, base: op.base as Stats, statPoints: op.statPoints as number,
      skillPoints: op.skillPoints as number, skills: (op.skills ?? {}) as Record<string, number>,
      slots: (op.slots ?? [null, null, null]) as (string | null)[], bag, equip, gold,
      hpPots: Number(op.hpPots ?? 0), mpPots: Number(op.mpPots ?? 0), kills: Number(op.kills ?? 0),
    },
  };
}

interface DungeonSnap {
  level: Level;
  monsters: Monster[];
  ground: GroundItem[];
  stairs: { x: number; y: number } | null;
  boss: Monster | null;
  px: number;
  py: number;
}

export const RECALL_TIME = 1.2;
/**
 * v1.0.1: a level you leave keeps its state (killed monsters, loot on the ground, dead boss, explored map) for this
 * long; come back within it (waypoint, stairs or town) and it's as you left it, after that it's a fresh level.
 */
export const FLOOR_KEEP_MS = 5 * 60 * 1000;
/** v1.0.1: at most this many kept levels (oldest dropped first). */
export const FLOOR_KEEP_MAX = 8;
/** v1.0.1: a boss gives up the chase when you are this many steps (walking distance) from its room's centre. */
export const BOSS_LEASH = 45;
/** v1.1: a boss beyond its leash gives up only after this many seconds without being hit or seeing you. */
export const BOSS_GIVE_UP = 8;
/** v1.1: normal monsters give up the chase after this long out of sight while more than CHASE_LOST_DIST tiles away. */
export const CHASE_LOST_S = 5;
export const CHASE_LOST_DIST = 12;
/** v1.1: Amazons shoot bows and throw javelins this much faster (1.15 = 15%) */
export const AMAZON_SPEED = 1.15;
/** v1.1: share of a bow shot's animation before the arrow leaves (was 0.62, which felt late) */
export const BOW_RELEASE = 0.5;
/** v1.1: when a Fallen dies, its packmates within this many tiles run from the body for this long */
export const FALLEN_SCATTER_R = 9;
export const FALLEN_SCATTER_S = 1.5;
/** v1.0.1: share of max life per second a leashed boss healed while walking home. v1.1: 0, it heals only once home. */
export const BOSS_RETURN_HEAL = 0;
/**
 * v1.0.1: wall-collision radius for monsters. Bosses are drawn with a 0.5 body, which exactly filled a tile and left
 * them unable to steer through 2-wide corridors and doorways (stuck in their room). Walls now use at most 0.4.
 */
export const wallR = (m: { def: { radius: number } }) => Math.min(m.def.radius, 0.4);

export class Game {
  level!: Level;
  floor = 1;
  seed: number;
  player: Player;
  monsters: Monster[] = [];
  ground: GroundItem[] = [];
  floaters: Floater[] = [];
  particles: Particle[] = [];
  rings: Ring[] = [];
  /** v1.40: Hammer of the Ancients' spirit hammers (visual only) */
  hammers: SpiritHammer[] = [];
  /** v1.45: Earthquake rifts, Ground Stomp splash; v1.46: Chain Blades bite flashes (visual only) */
  gfx: GroundFx[] = [];
  lashes: ChainBite[] = [];
  stairs: { x: number; y: number } | null = null;
  boss: Monster | null = null;
  time = 0;
  /** v1.55: nothing starts a charge before this time (BAL.graceS after you enter a floor) */
  graceUntil = 0;
  inTown = true;
  maxFloor = 1;
  vendorStock: BagEntry[] = [];
  /** character level the current vendorStock was rolled for (v1.49: restock when you level up) */
  vendorStockLevel = 0;
  /** v1.61: counts restocks so each town visit rerolls the magic pieces */
  private restockSeq = 0;
  private prevAttack = false;
  /** v1.2: ⚔ was pressed and hasn't started an action yet (a press during another action still counts) */
  private atkPressPending = false;
  /** v1.1: the last items you sold (newest first), kept apart from Hilde's wares for this play session */
  buyback: Item[] = [];
  hitLog: HitLog[] = [];
  projectiles: Projectile[] = [];
  /** v1.3: the longest each timed effect has had since it started (the buff bar's full length) */
  private buffFull = new Map<string, number>();
  /** v1.3 / v1.34: the training dummies' hits this session, kept per zone (the single dummy and the 4-dummy group) */
  private dummyHits: Record<DummyZone, { t: number; dmg: number }[]> = { main: [], group: [] };
  private dummySess: Record<DummyZone, { start: number; last: number; total: number; hits: number } | null> = { main: null, group: null };
  /** v1.3: pierces this session (tests and the dummy) */
  pierces = 0;
  shots: MonsterShot[] = [];
  novas: Nova[] = [];
  /** set when Malakar falls */
  victory = false;
  potCd = { hp: 0, mp: 0 };
  wards: Ward[] = [];
  /** v1.0 Amazon effects */
  patches: Patch[] = [];
  zaps: Zap[] = [];
  /** v1.6 Sorceress spell entities and cooldowns (game time each is ready again) */
  spells: Spell[] = [];
  sorcCd: Record<string, number> = {};
  sorcCdLen: Record<string, number> = {};
  /** sfx v2 prototype: what a sound belongs to (the skill being cast, the monster species, the item quality...).
   *  Read by main.ts for the ?sfx=v2 sound set only; it never changes gameplay. */
  sfxCtx = "";
  /** play a sound with a context for the ?sfx=v2 prototype (same sound name as before for the current set) */
  snd(name: string, ctx: string) {
    const o = this.sfxCtx;
    this.sfxCtx = ctx;
    this.events.sound(name);
    this.sfxCtx = o;
  }
  allies: Ally[] = [];
  /** v1.0: when the stash last changed (ms), so the newest copy of the shared stash wins */
  stashAt = 0;
  /** v1.71 Horadric Cube materials: account-wide, saved with the shared stash (a pickup counts as a stash change) */
  mats: CUBE.Mats = CUBE.noMats();
  /** v1.71: what this trip out of camp picked up (the Cube screen's "+N last run") */
  matsRun: CUBE.Mats = CUBE.noMats();
  /** v1.74: gems in Brann's stores, account-wide like the materials (key "ruby:2" = Flawless Ruby) */
  gems: GEMS.GemBag = {};
  /** v1.74: gem motes on the ground (auto-pickup like material motes) */
  gemMotes: { id: number; x: number; y: number; g: string; t: number; fly: boolean; vx: number; vy: number }[] = [];
  private gemToast: Record<string, number> = {};
  private gemToastT = 0;
  /** v1.71: material motes on the ground; they fly to you within CUBE.MOTE_PICKUP_R tiles */
  motes: { id: number; x: number; y: number; k: CUBE.MatKey; n: number; t: number; fly: boolean; vx: number; vy: number }[] = [];
  private moteToast: CUBE.Mats = CUBE.noMats();
  private moteToastT = 0;
  /** v1.74: gems roll on their own generator too (loot sequences in the seeded sims stay as they were) */
  private gemSeed = (Date.now() ^ 0x51ed270b) >>> 0;
  gemRng = () => {
    let t = (this.gemSeed = (this.gemSeed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** v1.71: materials roll on their own generator so the seeded sims (Math.random pinned) see the same loot as before */
  private matSeed = (Date.now() ^ 0x9e3779b9) >>> 0;
  matRng = () => {
    let t = (this.matSeed = (this.matSeed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** v8: every town-stash tab; player.stash is always the open one */
  stashTabs = normalizeStashTabs(null);
  stashTab = 0;
  /** v8: tabs opened so far on this device (a high-water mark, never lowered) */
  stashOpen = STASH_TABS_START;
  /** Highest hero level on this device, used to unlock town-stash tabs. main.ts keeps this up to date. */
  stashUnlockLevel = 1;
  private flow = new Uint16Array(60 * 60);
  private flowFrom = -1;
  private nextId = 1;
  private exploreT = 0;
  private skillCd = 0;
  events: GameEvents;
  /** Auto-potion settings (copied from Settings by main.ts). */
  auto = { hp: true, hpAt: 10, mp: true };
  private pressSeq = Array(SKILL_SLOTS).fill(0) as number[];
  private prevSkills = Array(SKILL_SLOTS).fill(false) as boolean[];
  private castSlot = -1;
  private noMana = { key: "", t: -99 };
  /** v1.22: holding a skill / ⚔ while short of mana: when this shortage began, the last warning, the cost, drunk yet? */
  private shortFirst = -1;
  private shortAt = -99;
  private shortCost = 0;
  private shortDrank = false;
  private autoHpT = -99;
  /** Return to Town channel in progress (seconds done / total). Monster hits don't stop it; walking does. */
  recall: { t: number; dur: number } | null = null;
  /** v1.0.1: levels you left recently, by floor (memory only; see FLOOR_KEEP_MS). */
  floorCache = new Map<number, { snap: DungeonSnap; left: number }>();
  /** wall clock for the level-keep timer (tests replace it) */
  now = () => Date.now();
  /** Blue portal in camp that leads back to the exact spot you recalled from (kept in memory only). */
  portal: { x: number; y: number; floor: number; snap: DungeonSnap; expires?: number } | null = null;
  /** v1.8.1: the tower run in progress (lost when its camp portal closes, you die, or you start a new run); never saved */
  towerRun: { started: number } | null = null;
  /** v1.8.1: the Sanctum's altar (on floor SANCTUM_FLOOR): where it stands, whether Kharos was called, and the rise timer */
  altar: { x: number; y: number; used: boolean; riseT: number } | null = null;
  /** world-space joystick direction from last frame (used by Leap) */
  moveDir = { x: 0, y: 0, active: false };

  constructor(events: GameEvents, save?: SaveData | null, seed?: number, hero?: { cls: HeroClass; name?: string }) {
    this.events = events;
    this.seed = save?.seed ?? seed ?? (Math.random() * 1e9) | 0;
    const cls: HeroClass = hero?.cls ?? "barbarian";
    this.player = {
      cls, name: (hero?.name ?? "").trim().slice(0, 16) || CLASS_NAME[cls], mainAtk: null,
      x: 0, y: 0, r: 0.28, fx: 1, fy: 1, hp: 1, mana: 1, resource: 0, level: 1, xp: 0,
      base: { ...CLASS_DEF[cls].stats }, statPoints: 0, skillPoints: 1, skills: {}, slots: Array(SKILL_SLOTS).fill(null),
      bag: [], stash: [], equip: {}, nextHand: 0, frenzy: { stacks: 0, t: 0, decay: 0 }, gold: 0, stashGold: 0, hpPots: 3, mpPots: 1,
      action: null, walkPhase: 0, moving: false, buffs: { shout: 0, bo: 0, conc: 0, bers: 0, bcmd: 0 }, flash: 0, z: 0,
      moveTarget: null, dead: false, healLeft: 0, manaLeft: 0, kills: 0, artifacts: [], chillT: 0, poison: { t: 0, dps: 0 },
    };
    if (save) {
      Object.assign(this.player, JSON.parse(JSON.stringify(save.player)));
      // v1.58: the Wildlance's stance is saved as a plain field (additive; the save version stays the same)
      {
        const pl = this.player as Player & { stance?: unknown };
        const st = pl.stance;
        delete pl.stance;
        if (pl.cls === "wildlance") pl.wl = { elem: st === "light" || st === "cold" || st === "poison" ? st : "fire", beat: 0, ward: 0, tempo: 0, mark: 0, markId: -1, conv: 0, convMul: 1 };
      }
      this.player.bag = this.player.bag ?? [];
      this.player.stash = this.player.stash ?? [];
      this.player.artifacts = this.player.artifacts ?? [];
      // v1.1: stash gold (saves from before v1.1 start with none)
      const sg = Number(this.player.stashGold);
      this.player.stashGold = Number.isFinite(sg) && sg > 0 ? Math.floor(sg) : 0;
      // v0.9.2: 3 skill buttons (a skill on the v0.9 4th button is dropped; it stays learned)
      this.player.slots = Array.isArray(this.player.slots) ? this.player.slots.slice(0, SKILL_SLOTS) : [];
      while (this.player.slots.length < SKILL_SLOTS) this.player.slots.push(null);
      this.player.chillT = 0;
      this.player.poison = { t: 0, dps: 0 };
      if (!isHeroClass(this.player.cls)) this.player.cls = "barbarian";
      if (!this.player.name) this.player.name = CLASS_NAME[this.player.cls];
      const res = Number(this.player.resource);
      this.player.resource = Number.isFinite(res) && res > 0 ? res : 0;
      if (!mainAtkOk(this.player.mainAtk, this.player.cls)) this.player.mainAtk = null;
      remapWizardBurst(this.player);
      this.player.skillMods = this.player.skillMods && typeof this.player.skillMods === "object" ? this.player.skillMods : {};
      this.player.modPts = this.player.modPts && typeof this.player.modPts === "object" ? this.player.modPts : {};
      remapWizardMods(this.player);
      refundOrphanMods(this.player);
      repairSkillPoints(this.player);
      this.player.unclaimed = this.player.unclaimed ?? [];
      this.clearAmazonOffhand();
      this.fixHands();
      if (this.hasAltSet()) this.withAlt(() => { this.clearAmazonOffhand(); this.fixHands(); });
      // v8 saves carry every tab; an unmigrated save (tests) has the one grid, which is tab 1
      this.stashTabs = normalizeStashTabs(Array.isArray(save.stashTabs) ? JSON.parse(JSON.stringify(save.stashTabs)) : [this.player.stash]);
      const tab = Math.floor(Number(save.stashTab) || 0);
      this.stashTab = tab >= 0 && tab < STASH_TABS ? tab : 0;
      this.player.stash = this.stashTabs[this.stashTab];
      this.stashOpen = Math.max(STASH_TABS_START, Math.min(STASH_TABS, Math.floor(Number(save.stashOpen) || 0)));
      this.mergedItems = this.mergeDuplicates();
      this.stashAt = save.stashAt ?? 0;
      this.mats = CUBE.cleanMats(save.mats);
      this.gems = GEMS.cleanGems(save.gems);
      this.stashUnlockLevel = Math.max(1, this.player.level || 1);
      this.floor = save.floor;
      this.maxFloor = Math.max(save.maxFloor ?? save.floor, save.floor);
    } else if (cls === "sorceress") {
      // v1.6 D2 Sorceress: a staff and light armor; a wand waits in the bag
      this.player.equip.main = makeItem("battle_staff", 1);
      this.player.equip.chest = makeItem("armor", 1);
      this.player.equip.belt = makeItem("belt", 1);
      addItem(this.player.bag, makeItem("wand", 1));
      this.player.mpPots = 3;
    } else if (cls === "wizard") {
      // v1.25: same weapons as the Sorceress (staff, wand in the bag); no mana potions (the bar is not mana)
      this.player.equip.main = makeItem("battle_staff", 1);
      this.player.equip.chest = makeItem("armor", 1);
      this.player.equip.belt = makeItem("belt", 1);
      addItem(this.player.bag, makeItem("wand", 1));
      this.player.mpPots = 0;
    } else if (cls === "berserker") {
      // v1.39: the Barbarian's starting gear; no mana potions (Fury is not mana)
      this.player.equip.main = makeItem("axe", 1);
      this.player.equip.chest = makeItem("armor", 1);
      this.player.equip.belt = makeItem("belt", 1);
      this.player.mpPots = 0;
    } else if (cls === "wildlance") {
      // v1.58: a spear and light armor; no mana potions (Surge is not mana)
      this.player.equip.main = makeItem("spear", 1);
      this.player.equip.chest = makeItem("armor", 1);
      this.player.equip.belt = makeItem("belt", 1);
      this.player.mpPots = 0;
    } else if (cls === "amazon") {
      // D2 Amazon: javelins and a buckler; a short bow and a quiver wait in the bag
      this.player.equip.main = makeItem("javelin", 1);
      this.player.equip.off = makeItem("shield", 1);
      this.player.equip.chest = makeItem("armor", 1);
      this.player.equip.belt = makeItem("belt", 1);
      addItem(this.player.bag, makeItem("short_bow", 1));
      addItem(this.player.bag, makeItem("arrows", 1));
    } else {
      this.player.equip.main = makeItem("axe", 1);
      this.player.equip.chest = makeItem("armor", 1);
      this.player.equip.belt = makeItem("belt", 1);
    }
    if (!save) {
      this.stashTabs = normalizeStashTabs(null);
      this.stashTab = 0;
      this.player.stash = this.stashTabs[0];
      this.stashUnlockLevel = 1;
    }
    // v1.9.2: every hero has a stable id from now on (a hero saved before this gets one made from its seed)
    this.player.hid = this.player.hid || heroIdFor(this.seed);
    this.player.life = this.player.life ?? { deaths: 0, crafts: 0, goldSpent: 0, bossKills: 0 };
    // like Diablo II, a loaded game starts in town
    this.goTown(true);
    if (!save) this.m("hero_create", { class: this.player.cls });
    const d = this.derived();
    this.player.hp = d.maxHp;
    this.player.mana = d.maxMana;
    if (this.hasResourceBar()) this.player.resource = Math.min(this.resourceMax(), Math.max(0, this.player.resource ?? 0));
    else this.player.resource = 0;
  }

  toSave(): SaveData {
    // v1.9: while the bag shows the other weapon set the hands are exchanged; the save always holds the real ones
    if (this.viewing) {
      this.rawSwap();
      this.viewing = false;
      try { return JSON.parse(JSON.stringify(this.toSave())) as SaveData; } finally { this.viewing = true; this.rawSwap(); }
    }
    const p = this.player;
    this.stashTabs[this.stashTab] = p.stash; // keep the open tab in step if something replaced the list
    return {
      v: SAVE_VERSION, seed: this.seed, floor: isTower(this.floor) ? Math.min(this.maxFloor, SANCTUM_FLOOR) : this.floor, maxFloor: this.maxFloor, stashAt: this.stashAt, stashTabs: this.stashTabs, stashTab: this.stashTab, stashOpen: this.stashUnlocked(),
      mats: { ...this.mats },
      gems: { ...this.gems },
      player: {
        cls: p.cls, name: p.name, mainAtk: p.mainAtk,
        level: p.level, xp: p.xp, base: p.base, statPoints: p.statPoints, skillPoints: p.skillPoints,
        skills: p.skills, slots: p.slots.slice(0, SKILL_SLOTS), bag: p.bag, equip: p.equip, gold: p.gold, stashGold: p.stashGold,
        hpPots: p.hpPots, mpPots: p.mpPots, kills: p.kills, artifacts: p.artifacts,
        ...(p.towerOpen ? { towerOpen: true } : {}), ...(p.towerBest ? { towerBest: p.towerBest } : {}), ...(p.pyreBest ? { pyreBest: p.pyreBest } : {}),
        pitCleared: p.pitCleared ?? 0, ...(p.torment ? { torment: p.torment } : {}),
        ...(p.hid ? { hid: p.hid } : {}), ...(p.life ? { life: p.life } : {}),
        ...(this.hasAltSet() ? { altSet: this.savedAlt() } : {}), ...(p.weaponSet === 1 ? { weaponSet: 1 as const } : {}),
        ...(p.unclaimed?.length ? { unclaimed: p.unclaimed } : {}),
        ...(this.hasResourceBar() ? { resource: Math.round(p.resource ?? 0) } : {}),
        ...(p.wl && p.wl.elem !== "fire" ? { stance: p.wl.elem } : {}),
        ...(p.skillMods && Object.keys(p.skillMods).length ? { skillMods: p.skillMods } : {}),
        ...(p.modPts && Object.keys(p.modPts).length ? { modPts: p.modPts } : {}),
      },
    };
  }


  // ------------------------------------------------------------------ v1.9.2: play statistics (opt-in, see telemetry.ts)
  // The game only reports what happened through events.metric; it never touches the network or storage itself.
  /** the floor visit in progress (dungeon only): time on it counts only while the game runs */
  private fs: {
    floor: number; t: number; kills: number; dmg: number; pots: number; goldIn: number; drops: Record<string, number>;
    cleared: boolean; from: string; resumed: boolean; attempt: number; boss0?: number; boss0Dmg?: number;
  } | null = null;
  /** kills since the last "kills" event (cut every 30 s of floor time and when the floor is left) */
  private kb: { n: number; elites: number; byKind: Record<string, number>; t0: number } | null = null;
  private floorEntries = new Map<number, number>();
  /** v1.55: the last hit that landed, as a share of max life (for the death event only) */
  private lastHitPct = 0;
  private lastHit: { kind: string; name: string; elem: string; boss: boolean; dot?: boolean } | null = null;

  private mctx(): MetricCtx {
    const p = this.player;
    return { hid: p.hid, cls: p.cls, lvl: p.level, floor: this.inTown ? 0 : this.floor };
  }
  private m(type: string, d: Record<string, unknown> = {}) {
    this.events.metric?.(type, this.mctx(), d);
  }
  private life(): HeroLife {
    return (this.player.life ??= { deaths: 0, crafts: 0, goldSpent: 0, bossKills: 0 });
  }
  private mWhere(floor: number): Record<string, number> {
    return isTower(floor) ? { tower: towerLevel(floor) } : { act: actDef(floor).n, lvl: levelInAct(floor) };
  }

  /** A dungeon floor was entered. */
  private mEnter(floor: number, resumed: boolean, from: string) {
    const n = (this.floorEntries.get(floor) ?? 0) + 1;
    this.floorEntries.set(floor, n);
    this.fs = { floor, t: 0, kills: 0, dmg: 0, pots: 0, goldIn: 0, drops: {}, cleared: false, from, resumed, attempt: n };
    this.kb = null;
    if (!this.events.metric) return;
    const d = this.derived();
    this.m("floor_enter", { ...this.mWhere(floor), from, resumed, attempt: n, hp: d.maxHp, dps: Math.round(d.dps), def: d.def });
  }
  /** The floor visit ended (left for camp or another floor, died, or the hero was swapped out). */
  private mLeave(result: "left" | "died" | "switch") {
    const f = this.fs;
    if (!f) return;
    this.mFlushKills();
    this.fs = null;
    if (!this.events.metric) return;
    const dur = Math.round(f.t * 10) / 10;
    const res = result === "left" && f.cleared ? "cleared" : result;
    const c = { ...this.mctx(), floor: f.floor };
    this.events.metric("floor_leave", c, {
      ...this.mWhere(f.floor), dur_s: dur, kills: f.kills, dmg_taken: Math.round(f.dmg), potions: f.pots, gold_in: f.goldIn,
      drops: f.drops, result: res, attempt: f.attempt,
    });
    if (isTower(f.floor)) this.events.metric("tower_floor", c, { tower_floor: towerLevel(f.floor), dur_s: dur, kills: f.kills, cleared: f.cleared, died: result === "died" });
  }
  private mFlushKills() {
    const k = this.kb;
    this.kb = null;
    if (!k || !k.n || !this.fs) return;
    this.m("kills", { n: k.n, elites: k.elites, window_s: Math.round((this.fs.t - k.t0) * 10) / 10, by: k.byKind });
  }
  /** per frame: floor time, the 30 s kill batch, and when a boss fight began */
  private mTick(dt: number) {
    const f = this.fs;
    if (!f || this.player.dead) return;
    f.t += dt;
    if (this.kb && f.t - this.kb.t0 >= 30) this.mFlushKills();
    if (this.boss && f.boss0 === undefined && this.boss.state !== "idle" && this.boss.state !== "dead") {
      f.boss0 = f.t;
      f.boss0Dmg = f.dmg;
    }
  }
  private mKill(m: Monster) {
    const f = this.fs;
    if (!f) return;
    f.kills++;
    const k = (this.kb ??= { n: 0, elites: 0, byKind: {}, t0: f.t });
    k.n++;
    if (m.elite > 0 || m.def.rank !== "normal") k.elites++;
    k.byKind[m.def.kind] = (k.byKind[m.def.kind] ?? 0) + 1;
    if (!f.cleared && this.monsters.length > 0 && this.monsters.every((o) => o.state === "dead" || o.dummy)) {
      f.cleared = true;
      this.m("floor_clear", { ...this.mWhere(f.floor), dur_s: Math.round(f.t * 10) / 10, kills: f.kills, attempt: f.attempt });
    }
  }
  private mBoss(m: Monster) {
    const f = this.fs;
    this.life().bossKills++;
    this.m("boss_kill", {
      boss: m.def.kind, final: m.def.rank === "final", ...(f ? { ...this.mWhere(f.floor), attempt: f.attempt, dur_s: Math.round(f.t * 10) / 10 } : {}),
      ...(f?.boss0 !== undefined ? { ttk_s: Math.round((f.t - f.boss0) * 10) / 10, dmg_taken: Math.round(f.dmg - (f.boss0Dmg ?? 0)) } : {}),
    });
  }
  private mHurt(dmg: number, src: { elem: Elem }, from?: Monster) {
    if (this.fs) this.fs.dmg += dmg;
    this.lastHit = from
      ? { kind: from.def.kind, name: from.def.name, elem: src.elem, boss: from.def.rank !== "normal" }
      : { kind: this.lastHit?.kind ?? "unknown", name: this.lastHit?.name ?? "", elem: src.elem, boss: this.lastHit?.boss ?? false };
  }
  private mDeath() {
    const p = this.player;
    const f = this.fs;
    const h = this.lastHit;
    this.life().deaths++;
    this.m("death", {
      cause: h?.kind ?? "unknown", cause_name: h?.name ?? "", elem: h?.elem ?? "phys", boss: h?.boss ?? false, dot: !!h?.dot, hit_pct: Math.round(this.lastHitPct * 100),
      ...(f ? { ...this.mWhere(f.floor), on_floor_s: Math.round(f.t * 10) / 10, attempt: f.attempt } : {}),
      gold_lost: Math.floor(p.gold * 0.1), hp_pots: p.hpPots, deaths: this.life().deaths,
    });
    this.mLeave("died");
  }
  /** gold left the hero for good (shop, craft, respec) */
  private spent(sink: string, amount: number) {
    amount = Math.max(0, Math.floor(amount));
    if (!amount) return;
    this.life().goldSpent += amount;
    this.m("gold_spend", { sink, amount });
  }
  /** A hero's current state, for the dashboard's inspect view (items compact, no bag or stash). */
  metricSnapshot(reason: string) {
    if (!this.events.metric) return;
    const sv = this.toSave().player; // the real hands, even while the bag shows the other weapon set
    const p = this.player;
    const d = this.derived();
    const it = (i?: Item) => i && { b: i.baseId, ...(i.name ? { n: i.name } : {}), ...(i.q ? { q: i.q } : {}), ...(i.ilvl ? { l: i.ilvl } : {}), ...(i.mods?.length ? { m: i.mods.map((x) => (x.sk ? [x.s, x.v, x.sk] : [x.s, x.v])) } : {}) };
    const set = (e: Partial<Record<EquipSlot, Item>>) => Object.fromEntries(Object.entries(e).filter(([, v]) => v).map(([k, v]) => [k, it(v)]));
    this.m("snapshot", {
      reason, name: p.name, xp: p.xp, max_floor: this.maxFloor, tower_best: p.towerBest ?? 0, kills: p.kills, gold: p.gold, stash_gold: p.stashGold,
      base: p.base, stats: d.stats, stat_points: p.statPoints, skill_points: p.skillPoints,
      hp: d.maxHp, mana: d.maxMana, def: d.def, ar: d.ar, dmg: [d.dmgMin, d.dmgMax], dps: Math.round(d.dps), res: d.res,
      mf: d.mf, gf: d.gf, ias: d.ias, frw: d.frw, fcr: d.fcr, ll: d.ll, ml: d.ml,
      skills: p.skills, slots: p.slots, weapon_set: sv.weaponSet === 1 ? 1 : 0,
      equip: set(sv.equip), ...(sv.altSet ? { alt: set(sv.altSet as Partial<Record<EquipSlot, Item>>) } : {}), artifacts: p.artifacts.map((a) => a.id),
      life: this.life(), tower_open: !!p.towerOpen,
    });
  }
  /** The hero is leaving this Game (hero swap, restart, restore): close the floor visit and send a last snapshot. */
  metricEnd(reason = "switch") {
    this.mLeave("switch");
    this.metricSnapshot(reason);
  }
  /** The app was hidden: flush what is batched (the floor visit continues when it comes back). */
  metricHide() {
    this.mFlushKills();
    this.metricSnapshot("periodic");
  }

  // ------------------------------------------------------------------ level setup
  /** Travel to the town hub. */
  /** v1.0.1: remember the level you're leaving (see FLOOR_KEEP_MS). */
  private keepFloor() {
    if (this.inTown || !this.level || this.level.kind !== "dungeon") return;
    const p = this.player;
    const snap: DungeonSnap = { level: this.level, monsters: this.monsters, ground: this.ground, stairs: this.stairs, boss: this.boss, px: p.x, py: p.y };
    this.floorCache.delete(this.floor);
    this.floorCache.set(this.floor, { snap, left: this.now() });
    while (this.floorCache.size > FLOOR_KEEP_MAX) this.floorCache.delete(this.floorCache.keys().next().value!);
    // a camp portal to this level leads back to it as it is now
    if (this.portal && this.portal.floor === this.floor) this.portal.snap = { ...snap, px: this.portal.snap.px, py: this.portal.snap.py };
  }

  /** v1.0.1: the kept state of a level if you left it less than FLOOR_KEEP_MS ago (and forget expired ones). */
  private takeKeptFloor(floor: number): DungeonSnap | null {
    const t = this.now();
    for (const [f, e] of this.floorCache) if (t - e.left >= FLOOR_KEEP_MS) this.floorCache.delete(f);
    const e = this.floorCache.get(floor);
    if (!e) return null;
    this.floorCache.delete(floor);
    return e.snap;
  }

  goTown(silent = false) {
    this.mLeave("left");
    this.keepFloor();
    this.inTown = true;
    this.level = generateTown();
    this.monsters = [];
    this.ground = [];
    this.motes = [];
    this.gemMotes = [];
    this.floaters = [];
    this.particles = [];
    this.rings = [];
    this.hammers = [];
    this.gfx = [];
    this.lashes = [];
    this.stairs = null;
    this.boss = null;
    this.flowFrom = -1;
    const p = this.player;
    p.x = this.level.spawn.x;
    p.y = this.level.spawn.y;
    p.fx = 1;
    p.fy = 1;
    p.action = null;
    p.moveTarget = null;
    p.dead = false;
    p.buffs = { shout: 0, bo: 0, conc: 0, bers: 0, bcmd: 0, slowm: 0 };
    this.castLvl.clear();
    p.sb = {};
    if (p.bz) p.bz = { shout: 0, iron: 0, wrath: 0, leap2: 0 };
    if (p.wl) p.wl = { ...p.wl, beat: 0, ward: 0, tempo: 0, mark: 0, markId: -1, conv: 0, convMul: 1, pin: false };
    this.bzZones = [];
    this.wlFx = [];
    this.spells = [];
    p.frenzy = { stacks: 0, t: 0, decay: 0 };
    this.patches = [];
    this.zaps = [];
    this.allies = [];
    p.chillT = 0;
    p.poison = { t: 0, dps: 0 };
    const d = this.derived();
    p.hp = d.maxHp;
    p.mana = d.maxMana;
    this.projectiles = [];
    this.shots = [];
    this.novas = [];
    this.wards = [];
    this.addDummy();
    this.dropUnclaimed();
    this.restock();
    // throwing weapons (v1.0: and quivers) refill for free in camp
    let refilled = 0;
    for (const it of [...Object.values(p.equip), ...Object.values(p.altSet ?? {}), ...p.bag.map((e) => e.item)]) {
      if (it && qtyMax(it) > 0 && (it.qty ?? 0) < qtyMax(it)) {
        it.qty = qtyMax(it);
        refilled++;
      }
    }
    if (refilled) setTimeout(() => this.events.toast(p.cls === "amazon" ? "Hilde restocked your javelins and arrows" : "Hilde restocked your throwing weapons"), silent ? 900 : 1600);
    if (!silent) {
      this.snd("stairs", "town");
      this.events.toast("Ember Camp — you're safe here");
      this.events.changed();
    }
  }

  /** Travel to a dungeon level (by waypoint or stairs). */
  goDungeon(floor: number, arrive: "entrance" | "exit" = "entrance") {
    this.startFloor(floor, arrive);
    this.snd("stairs", "dungeon");
    const a = actDef(this.floor);
    const l = levelInAct(this.floor);
    this.events.toast(
      isSanctum(this.floor) ? "The Sanctum of the Four — an altar waits for the four artifacts"
      : isTower(this.floor) ? `The Pit — Level ${towerLevel(this.floor)}, floor ${pitStage(this.floor)} of ${DIFF_PIT_STAGES}`
      : l === 1 ? `Act ${a.roman}: ${a.area} — ${a.tagline}` : isFinalLevel(this.floor) ? `${floorName(this.floor)} — the lair of ${MONSTERS[a.finalBoss].name}` : `${floorName(this.floor)}/${LEVELS_PER_ACT}`,
    );
    // v0.9.2: the top-left text is gone, so the first trip down says where the way home is
    if (this.floor === 1 && this.player.kills === 0) setTimeout(() => this.events.toast("Tip: ⌂ Town (top right) takes you back to camp at any time"), 3200);
    this.events.changed();
  }

  /**
   * Vendor goods: basics plus a few magic pieces near your character level (v1.49).
   * Item level and required level are both capped at character level + VENDOR_LEVEL_SLACK, so affixes
   * (including the v1.44 +skill unlock gate) stay in that range. Buy-back is your own sold items, unchanged.
   */
  restock() {
    const stock: BagEntry[] = [];
    const level = Math.max(1, this.player.level);
    const cap = vendorMaxIlvl(level);
    // v1.61: every restock mixes in a counter, so each town visit (and act change) is a fresh roll even at the same clock time
    this.restockSeq++;
    const rng = new Rng(this.seed + this.maxFloor * 31 + level * 101 + Math.floor(this.time * 7) + this.restockSeq * 977);
    const r = () => rng.next();
    const ilvl = (lo: number, span: number) => Math.max(1, Math.min(cap, lo + Math.floor(r() * span)));
    const add = (it: Item) => addItem(stock, it, VENDOR_W, VENDOR_H);
    add(makeItem("hp_potion"));
    if (this.usesMana()) add(makeItem("mp_potion"));
    // v1.61: at least one plain base for every equipment slot (weapon: your class's own bases; ring and amulet were missing), always, before anything else
    // v1.63 Season 2: no bows or arrows for the Wizard, Berserker or Wildlance (they were the Amazon's alone)
    const noSell = new Set(isSeasonClass(this.player.cls) ? SEASON_NO_DROP : []);
    const sure = [...(CLASS_WEAPONS[this.player.cls] ?? []), "armor", "helm", "shield", "gloves", "boots", "belt", "ring", "amulet", "arrows", ...(this.player.cls === "sorceress" || this.player.cls === "wizard" ? ["orb"] : [])].filter((id) => !noSell.has(id));
    for (const id of sure) add(makeItem(id, ilvl(level - 1, 3)));
    // plain gear of the other classes fills whatever room is left on the Gear tab (never the Magic tab)
    for (const id of ["sword", "axe", "mace", "great_sword", "quarterstaff", "throwing_knife", "throwing_axe", "javelin", "spear", "short_bow", "long_bow", "battle_staff", "wand"]) {
      if (!sure.includes(id) && !noSell.has(id)) add(makeItem(id, ilvl(level - 1, 3)));
    }
    for (const e of stock) e.shopTab = 0;
    // v1.62: the Magic tab is its own 10x10 grid, so Hilde carries more magic pieces (5-8, was 2-4). Hilde never sells rares.
    const magic: BagEntry[] = [];
    const n = 5 + Math.floor(r() * 4);
    const pool = ITEM_BASES.filter((b) => b.weight > 0 && b.slot !== "quiver" && !noSell.has(b.id)); // arrows are never magic
    // v1.1: the first one is always a weapon for your class
    const mine = new Set(CLASS_WEAPONS[this.player.cls] ?? []);
    const classPool = pool.filter((b) => mine.has(b.id));
    for (let i = 0, got = 0; i < n * 4 && got < n; i++) {
      const from = got === 0 && classPool.length ? classPool : pool;
      const b = from[Math.floor(r() * from.length)];
      const it = enchant(makeItem(b.id, ilvl(level, 3)), "magic", r, this.player.cls);
      if (it.q === "magic" && addItem(magic, it, VENDOR_W, VENDOR_H)) got++;
    }
    for (const e of magic) e.shopTab = 1;
    stock.push(...magic);
    this.vendorStock = stock;
    this.vendorStockLevel = level;
  }
  /** v1.49: if the hero has leveled since the last restock, roll a new shop. */
  ensureVendorStock() {
    if (this.vendorStockLevel !== Math.max(1, this.player.level) || this.vendorStock.length === 0) this.restock();
  }

  /** `arrive: "exit"` (v1.13, coming up a return staircase) puts you on the level's down stairs instead of its entrance. */
  startFloor(floor: number, arrive: "entrance" | "exit" = "entrance") {
    floor = Math.max(1, Math.min(TOP_FLOOR, Math.floor(floor)));
    this.graceUntil = this.time + BAL.graceS;
    const prev = this.inTown ? 0 : this.floor;
    this.mLeave("left");
    this.keepFloor();
    const kept = this.takeKeptFloor(floor);
    this.inTown = false;
    this.floor = floor;
    // v1.61: a new act, a new shop
    if (prev > 0 && actOf(prev) !== actOf(floor)) this.restock();
    if (prev === 0) this.matsRun = CUBE.noMats(); // v1.71: a new trip out of camp
    // v1.8.1: tower floors never count as the deepest level (the waypoint stops at the Sanctum); they set the tower best
    if (floor <= SANCTUM_FLOOR) this.maxFloor = Math.max(this.maxFloor, floor);
    else this.player.towerBest = Math.max(this.player.towerBest ?? 0, towerLevel(floor));
    if (!kept || !isSanctum(floor)) this.altar = null;
    this.mEnter(floor, !!kept, prev === 0 ? "town" : Math.abs(prev - floor) === 1 ? "stairs" : "other");
    this.level = kept ? kept.level : generateLevel(this.seed + floor * 7919, floor);
    this.monsters = [];
    this.ground = [];
    this.motes = [];
    this.gemMotes = [];
    this.floaters = [];
    this.particles = [];
    this.rings = [];
    this.hammers = [];
    this.gfx = [];
    this.lashes = [];
    this.projectiles = [];
    this.spells = [];
    this.shots = [];
    this.novas = [];
    this.wards = [];
    this.patches = [];
    this.zaps = [];
    this.bzZones = [];
    this.allies = [];
    this.stairs = null;
    this.flowFrom = -1;
    const rng = new Rng(this.seed + floor * 104729);
    const p = this.player;
    const at = arrive === "exit" ? exitStairs(this.level) : this.level.spawn;
    p.x = at.x;
    p.y = at.y;
    p.action = null;
    p.moveTarget = null;
    this.boss = null;
    if (kept) {
      // v1.0.1: the level as you left it. Living monsters forget you and are back to full life.
      if (isSanctum(floor) && !this.altar) this.altar = { x: this.level.bossRoom.cx + 0.5, y: this.level.bossRoom.cy + 0.5, used: !!kept.boss, riseT: 0 };
      this.monsters = kept.monsters;
      this.ground = kept.ground;
      this.stairs = kept.stairs;
      this.boss = kept.boss;
      for (const m of this.monsters) {
        if (m.state === "dead") continue;
        m.state = "idle";
        m.hp = m.maxHp;
        m.leashed = false;
        m.homeFlow = undefined;
        m.x = m.homeX;
        m.y = m.homeY;
      }
      this.exploreAround(true);
      return;
    }
    let pack = 0;
    const act = actDef(floor);
    const ml = mlvlOf(floor);
    const lvl = levelInAct(floor);
    // unique monsters: from Act I level 3 on, one per level (two from level 10 on)
    let uniques = act.n === 1 && lvl < 3 ? 0 : lvl >= 10 ? 2 : 1;
    // v1.8.1: the Sanctum holds only the altar of the four; Kharos rises when the artifacts are placed (useAltar)
    if (isSanctum(floor)) {
      this.altar = { x: this.level.bossRoom.cx + 0.5, y: this.level.bossRoom.cy + 0.5, used: false, riseT: 0 };
      this.exploreAround(true);
      return;
    }
    for (const room of this.level.rooms) {
      if (room === this.level.start) continue;
      const isBoss = room === this.level.bossRoom;
      // v0.8 difficulty: density climbs through each act and from act to act
      const extra = 0.12 + 0.02 * (lvl - 1) + 0.08 * (act.n - 1);
      const packs = isBoss ? 1 : rng.int(1, 2) + (rng.chance(extra) ? 1 : 0);
      for (let k = 0; k < packs; k++) {
        pack++;
        const kind: MonsterKind = act.monsters[rng.int(0, act.monsters.length - 1)];
        const [lo, hi] = MONSTERS[kind].pack;
        // elite packs: a unique leader with a normal pack, or a small pack of champions
        let tier: 0 | 1 | 2 = 0;
        if (!isBoss && uniques > 0 && rng.chance(0.3)) {
          tier = 2;
          uniques--;
        } else if (!isBoss && rng.chance(0.06 + BAL.champPackAdd + 0.004 * lvl + 0.02 * (act.n - 1))) tier = 1;
        const nMods = tier === 2 ? Math.min(3, act.n === 1 ? 1 : act.n <= 3 ? 2 : 3) : tier === 1 ? 1 : 0;
        const mods = rng.shuffle(Object.keys(ELITE_MODS) as EliteMod[]).slice(0, nMods);
        const name = tier === 2 ? uniqueName(() => rng.next()) : "";
        const n = tier === 1 ? rng.int(2, Math.max(2, Math.min(4, hi))) : rng.int(lo, hi);
        for (let i = 0; i < n; i++) {
          const x = rng.int(room.x + 1, room.x + room.w - 2) + 0.5;
          const y = rng.int(room.y + 1, room.y + room.h - 2) + 0.5;
          const m = this.spawn(kind, ml, x, y, pack);
          if (tier === 1 || (tier === 2 && i === 0)) this.makeElite(m, tier, mods, name);
        }
      }
      if (isBoss) {
        pack++;
        this.boss = this.spawnBoss(floor, room.cx + 0.5, room.cy + 0.5, pack);
      }
    }
    this.addActPacks(rng, act, ml, pack);
    this.exploreAround(true);
  }

  /**
   * v1.4: more monsters act by act. Act I is untouched (the rolls above are the same as before); every later act adds
   * normal packs of its own monsters until the level holds ACT_MONSTER_MULT[act] × what the rolls above gave, which
   * makes each act's average 25% more than the act before (Act II 1.25×, III 1.5625×, IV 1.953× Act I's average).
   * The added packs go to the least crowded rooms (never the start room or the boss room), each monster on a free
   * room tile (not a wall or doorway edge, so corridors stay clear) and no room past ROOM_CROWD monsters per tile.
   */
  private addActPacks(rng: Rng, act: ActDef, ml: number, pack: number) {
    const mult = ACT_MONSTER_MULT[act.n - 1] ?? 1;
    if (mult <= 1) return;
    const base = this.monsters.filter((m) => m.def.rank === "normal" && !m.dummy).length;
    const want = Math.floor(base * (mult - 1) + rng.next());
    const rooms = this.level.rooms.filter((r) => r !== this.level.start && r !== this.level.bossRoom);
    const area = (r: Room) => Math.max(1, (r.w - 2) * (r.h - 2));
    const inRoom = (r: Room) => this.monsters.filter((m) => m.x >= r.x && m.x < r.x + r.w && m.y >= r.y && m.y < r.y + r.h).length;
    let added = 0;
    while (added < want) {
      const room = rooms.map((r) => ({ r, d: inRoom(r) / area(r) })).filter((o) => o.d < ROOM_CROWD).sort((a, b) => a.d - b.d)[0]?.r;
      if (!room) break;
      pack++;
      const kind: MonsterKind = act.monsters[rng.int(0, act.monsters.length - 1)];
      const [lo, hi] = MONSTERS[kind].pack;
      const room_cap = Math.floor(area(room) * ROOM_CROWD) - inRoom(room);
      const n = Math.max(1, Math.min(rng.int(lo, hi), want - added, room_cap));
      for (let i = 0; i < n; i++) {
        let x = 0;
        let y = 0;
        for (let t = 0; t < 12; t++) {
          x = rng.int(room.x + 1, room.x + room.w - 2) + 0.5;
          y = rng.int(room.y + 1, room.y + room.h - 2) + 0.5;
          if (!this.monsters.some((m) => Math.hypot(m.x - x, m.y - y) < 0.9)) break;
        }
        this.spawn(kind, ml, x, y, pack);
        added++;
      }
    }
  }

  /**
   * The boss guarding the stairs. Levels 1-4 of an act have a named level boss that gets tougher
   * each level (higher monster level, more life and damage); level 5 has the act's final boss.
   */
  spawnBoss(floor: number, x: number, y: number, pack: number): Monster {
    const act = actDef(floor);
    const lvl = levelInAct(floor);
    const ml = mlvlOf(floor);
    if (isFinalLevel(floor)) {
      const m = this.spawn(act.finalBoss, ml + 2, x, y, pack);
      m.cd = 3;
      // v0.8: tougher final bosses; v0.9.3: 1.9x v0.9.2; v1.8.1: Kharos BIG_BOSS_HP x that
      m.maxHp = m.hp = Math.round(m.hp * 1.2 * BOSS_HP_EXTRA * (isSanctum(floor) ? BIG_BOSS_HP : 1) * bossHpMul(mlvlOf(floor)));
      this.bossUp(m, floor);
      if (!m.def.specials?.includes("slam")) m.def = { ...m.def, specials: [...(m.def.specials ?? []), "slam"] };
      return m;
    }
    const pitFinal = isPitFinalStage(floor);
    const m = this.spawn(act.levelBoss, ml + 1, x, y, pack, { ...MONSTERS[act.levelBoss], name: pitFinal ? bossName(act, lvl) + ", Pit Warden" : bossName(act, lvl) });
    // on top of the climbing monster level, each level's boss gets +4% life and +2% damage
    const k = 1 + 0.04 * (lvl - 1);
    m.maxHp = m.hp = Math.round(m.hp * k * 1.25 * BOSS_HP_EXTRA * bossHpMul(mlvlOf(floor))); // v0.8: +25% life on every level boss; v0.9.3: 1.9x v0.9.2
    // v1.74: the boss at the bottom of a pit run is its final boss: more life, and it hits harder
    if (pitFinal) m.maxHp = m.hp = Math.round(m.hp * DIFF.pitBossHpMul(towerLevel(floor)));
    this.bossUp(m, floor);
    m.cd = slamEvery(floor) * 0.6;
    if (pitFinal && !m.def.specials?.includes("slam")) m.def = { ...m.def, specials: [...(m.def.specials ?? []), "slam"] };
    return m;
  }

  /** v0.9.4: boss damage set from the on-level hero's life, plus elite-style modifiers (shown on the boss bar). */
  private bossUp(m: Monster, floor: number) {
    // v1.1: from the monster's damage before the difficulty curve, so boss hits stay exactly as in v1.0.1
    const raw = (v: number) => Math.max(1, Math.round(scaleDmg(v, Math.min(m.mlvl, BAL.dmgMlCap)) * MON_DMG));
    const lo = raw(m.def.dmgMin);
    const hi = raw(m.def.dmgMax);
    const avg = (lo + hi) / 2 || 1;
    const pitFinal = isPitFinalStage(floor) ? DIFF.pitBossDmgMul(towerLevel(floor)) : 1;
    const k = (bossHitShare(floor) * heroLifeRef(floor) * this.tormentHere().dmg * pitFinal) / avg;
    m.dmgMin = Math.max(1, Math.round(lo * k));
    m.dmgMax = Math.max(m.dmgMin, Math.round(hi * k));
    const mods = bossMods(floor);
    const d: MonsterDef = { ...m.def, atkInterval: m.def.atkInterval * 0.9, windup: m.def.windup * bossWindupMul(floor) }; // a little quicker than before
    if (mods.includes("fast")) {
      d.speed *= 1.2;
      d.atkInterval *= 0.8;
      d.windup *= 0.85;
    }
    if (mods.includes("stone")) m.defense = Math.round(m.defense * 2);
    m.def = d;
    m.mods = mods;
  }

  /** Turn a monster into a champion (tier 1, blue) or a unique (tier 2, gold) with modifiers. */
  makeElite(m: Monster, tier: 1 | 2, mods: EliteMod[], name: string) {
    const d: MonsterDef = { ...m.def, name: tier === 2 ? name : `Champion ${m.def.name}` };
    let hp = tier === 2 ? BAL.uniqueHp : BAL.champHp;
    // v1.7.3: eliteDmgMul (was a flat unique 1.5x / champion 1.3x / Extra Strong 1.5x)
    const dmg = eliteDmgMul(tier, mods.includes("strong"), this.floor);
    if (mods.includes("fast")) {
      d.speed *= 1.35;
      d.atkInterval *= 0.75;
      d.windup *= 0.8;
    }
    if (mods.includes("stone")) {
      hp *= 1.25;
      m.defense *= 3;
    }
    if (mods.includes("fire")) d.elem = "fire";
    if (mods.includes("cold")) d.elem = "cold";
    d.aggro += 2;
    m.def = d;
    m.elite = tier;
    m.mods = mods;
    m.mlvl += tier;
    m.maxHp = m.hp = Math.round(m.hp * hp);
    m.dmgMin = Math.round(m.dmgMin * dmg);
    m.dmgMax = Math.round(m.dmgMax * dmg);
    m.ar = Math.round(m.ar * 1.2);
    m.xp = Math.round(m.xp * (tier === 2 ? BAL.uniqueXp : BAL.champXp));
  }

  private spawn(kind: MonsterKind, mlvl: number, x: number, y: number, pack: number, defOverride?: MonsterDef): Monster {
    const def = defOverride ?? MONSTERS[kind];
    const tor = this.tormentHere();
    const ch = curveHp(this.floor) * tor.hp;
    const cd = curveDmg(this.floor) * dmgBend(this.floor) * tor.dmg;
    const dml = Math.min(mlvl, BAL.dmgMlCap);
    const hp = Math.round(scaleHp(def.hp, mlvl) * MON_HP * ch);
    const m: Monster = {
      id: this.nextId++, def, mlvl, x, y, hp, maxHp: hp,
      dmgMin: Math.max(1, Math.round(scaleDmg(def.dmgMin, dml) * MON_DMG * cd)), dmgMax: Math.max(1, Math.round(scaleDmg(def.dmgMax, dml) * MON_DMG * cd)),
      ar: scaleAR(def.ar, mlvl), defense: scaleDef(def.def, mlvl), xp: Math.max(1, Math.round(scaleXp(def.xp, mlvl) * actDef(Math.max(1, this.floor)).reward * XP_RATE * tor.xp)),
      state: "idle", atkT: 0, windT: 0, stunT: 0, fearT: 0, kx: 0, ky: 0, flash: 0, fx: 0, fy: 1,
      walkPhase: Math.random() * 6, pack, homeX: x, homeY: y, wanderT: Math.random() * 3, wx: x, wy: y,
      deadT: 0, searched: false, lastHurt: -99, cd: rand(0.5, 2), charging: 0, cdx: 0, cdy: 0, spIdx: 0, fuse: -1, minion: false, elite: 0, mods: [],
      flee: null, taunt: { t: 0, pct: 0 }, bcry: { t: 0, def: 0, dmg: 0 },
    };
    this.monsters.push(m);
    return m;
  }

  // ------------------------------------------------------------------ v1.74 torment difficulty
  /** the chosen torment (0 = Normal) */
  tormentSel(): number {
    return Math.max(0, Math.min(DIFF.TORMENT_MAX, Math.floor(this.player.torment ?? 0)));
  }
  /** the torment that applies where you are now: the chosen one outside the Pit; the Pit has its own curve */
  tormentHere(): DIFF.TormentDef {
    return DIFF.tormentDef(isTower(this.floor) && !this.inTown ? 0 : this.tormentSel());
  }
  pitOpen(): boolean {
    return !!this.player.towerOpen;
  }
  pitCleared(): number {
    return Math.max(0, Math.floor(this.player.pitCleared ?? 0));
  }
  /** highest pit level you may start (clearing N opens N+1) */
  pitUnlocked(): number {
    return this.pitCleared() + 1;
  }
  tormentUnlockedMax(): number {
    let t = 0;
    for (let k = 1; k <= DIFF.TORMENT_MAX; k++) if (DIFF.tormentUnlocked(k, this.pitOpen(), this.pitCleared())) t = k;
    return t;
  }
  /** pick a torment in camp (only an unlocked one) */
  setTorment(t: number): boolean {
    t = Math.floor(t);
    if (!this.inTown || t < 0 || t > DIFF.TORMENT_MAX || t > this.tormentUnlockedMax()) return false;
    this.player.torment = t || undefined;
    this.events.toast(t ? DIFF.tormentName(t) + ": monsters are tougher and rewards are better." : "Normal difficulty.");
    this.events.changed();
    return true;
  }

  // ------------------------------------------------------------------ derived stats
  /** Sum of one stat over all equipped items. */
  gear(k: StatKey): number {
    let t = 0;
    for (const it of this.worn()) t += modTotal(it, k) + GEMS.gemTotal(it, k);
    return t;
  }

  private inactiveRefs: (Item | undefined)[] = [];
  private inactiveNums = [-1, -1, -1];
  private inactiveSet = new Set<EquipSlot>();
  private wornList: Item[] = [];
  /**
   * v1.1: worn items whose requirements you no longer meet (say a Dexterity ring came off) stop working until you
   * meet them again, like Diablo II's red items: no stats, defense, +skills or damage. An item's own bonuses never
   * count toward its own requirements. Cached until the gear, level or base Strength/Dexterity change.
   */
  inactiveSlots(): Set<EquipSlot> {
    const p = this.player;
    const eq = p.equip;
    const refs = this.inactiveRefs;
    const nums = this.inactiveNums;
    let same = nums[0] === p.level && nums[1] === p.base.str && nums[2] === p.base.dex;
    for (let i = 0; same && i < EQUIP_ORDER.length; i++) if (refs[i] !== eq[EQUIP_ORDER[i]]) same = false;
    if (same) return this.inactiveSet;
    const off = new Set<EquipSlot>();
    for (let pass = 0; pass < 12; pass++) {
      let str = p.base.str;
      let dex = p.base.dex;
      for (const sl of EQUIP_ORDER) if (eq[sl] && !off.has(sl)) { str += modTotal(eq[sl], "str") + GEMS.gemTotal(eq[sl], "str"); dex += modTotal(eq[sl], "dex") + GEMS.gemTotal(eq[sl], "dex"); }
      let changed = false;
      for (const sl of EQUIP_ORDER) {
        const it = eq[sl];
        if (!it || off.has(sl)) continue;
        const r = itemReqs(it);
        if (str - modTotal(it, "str") - GEMS.gemTotal(it, "str") < r.str || dex - modTotal(it, "dex") - GEMS.gemTotal(it, "dex") < r.dex || p.level < r.lvl) {
          off.add(sl);
          changed = true;
        }
      }
      if (!changed) break;
    }
    for (let i = 0; i < EQUIP_ORDER.length; i++) refs[i] = eq[EQUIP_ORDER[i]];
    nums[0] = p.level;
    nums[1] = p.base.str;
    nums[2] = p.base.dex;
    this.inactiveSet = off;
    this.wornList = [];
    for (const sl of EQUIP_ORDER) if (eq[sl] && !off.has(sl)) this.wornList.push(eq[sl]!);
    return off;
  }
  /** v1.1: is the item in this slot working (worn and its requirements met)? */
  /** v1.68 Steady: a usable shield in the off-hand (any class) blocks charger shoves and halves chill */
  steady(): boolean {
    return this.player.equip.off?.baseId === "shield" && this.usable("off");
  }

  usable(sl: EquipSlot): boolean {
    return !!this.player.equip[sl] && !this.inactiveSlots().has(sl);
  }
  /** v1.1: the worn items that are working. */
  worn(): Item[] {
    this.inactiveSlots();
    return this.wornList;
  }

  /** Attributes with gear bonuses. */
  stats(): Stats {
    const b = this.player.base;
    return { str: b.str + this.gear("str"), dex: b.dex + this.gear("dex"), vit: b.vit + this.gear("vit"), ene: b.ene + this.gear("ene") };
  }

  /** Stats for one hand. `thrown`: the weapon is being thrown (Throwing Mastery instead of its melee mastery). */
  handFor(slot: EquipSlot | null, thrown = false): Hand {
    const p = this.player;
    const s = this.stats();
    const it = slot ? p.equip[slot] : undefined;
    const b = it ? BASE_BY_ID[it.baseId] : null;
    const kind: Kind | "fist" = b ? b.kind : "fist";
    const bow = kind === "bow";
    const missile = thrown || bow;
    const mastery = thrown ? "throwing_mastery" : MASTERY_OF[kind] ?? null;
    const ml = mastery ? this.skillLevel(mastery) : 0;
    // v1.0 Amazon: Penetrate raises missile attack rating; Critical Strike stacks with mastery crits
    const arPct = (ml ? masteryAR(ml) : 0) + (missile ? (this.skillLevel("penetrate") ? penetrateAR(this.skillLevel("penetrate")) : 0) : 0);
    const arFlat = this.gear("ar");
    const [min, max] = it && b ? itemDamage(it) : [1, 2];
    const cs = critStrike(this.skillLevel("critical_strike"));
    const mc = masteryCrit(ml);
    // D2: bows get their damage bonus from Dexterity, thrown weapons from both, melee from Strength
    const statPct = bow ? s.dex : thrown ? Math.round(0.75 * (s.str + s.dex)) : s.str;
    return {
      slot,
      missile,
      min,
      max,
      dmgPct: statPct + (ml ? masteryDmg(ml) : 0),
      ar: Math.round((s.dex * 5 + 20 + p.level * 5 + arFlat) * (1 + arPct / 100)),
      crit: cs ? Math.round(100 * (1 - (1 - mc / 100) * (1 - cs / 100))) : mc,
      speed: b ? b.speed! : 0.42,
      kind,
      twoHanded: !!b && b.hands === 2,
    };
  }

  derived(): Derived {
    const p = this.player;
    const s = this.stats();
    const isWeapon = (sl: EquipSlot) => this.usable(sl) && BASE_BY_ID[p.equip[sl]!.baseId].slot === "weapon";
    const hands: Hand[] = [];
    if (isWeapon("main")) hands.push(this.handFor("main"));
    // v1.3.2: only the Barbarian dual wields (an Amazon never has an off-hand weapon; see clearAmazonOffhand)
    if (isWeapon("off") && this.canDualWield()) hands.push(this.handFor("off"));
    if (!hands.length) hands.push(this.handFor(null));
    let armor = 0;
    for (const it of this.worn()) armor += itemDefense(it);
    const g = (k: StatKey) => this.gear(k);
    let defPct = 0;
    const isl = this.skillLevel("iron_skin");
    if (isl) defPct += ironSkinDef(isl);
    if (p.buffs.shout > 0) defPct += shoutDef(this.buffLevel("shout") || 1);
    if (p.buffs.conc > 0) defPct += concDef(this.buffLevel("concentrate") || 1);
    if (p.sb) defPct += sorcDefPct(this as unknown as SorcHost);
    const bzd = this.bzDefense();
    defPct += bzd.def;
    // v1.58 Wildlance: Elemental Ward (defense, resists) and Wild Tempo / Fleet (speed); zeros for everyone else
    const wld = p.wl ? WLG.wlDefense(this as unknown as WLG.WlHost) : { def: 0, res: 0 };
    const wls = p.wl ? WLG.wlSpeed(this as unknown as WLG.WlHost) : { ias: 0, move: 0 };
    defPct += wld.def;
    const stam = stamLife(this.skillLevel("increased_stamina"));
    const boMul = p.buffs.bo > 0 ? 1 + boPct(this.buffLevel("battle_orders") || 1) / 100 : 1;
    const cd = CLASS_DEF[p.cls] ?? CLASS_DEF.barbarian;
    const maxHp = Math.round((cd.life + (s.vit - cd.stats.vit) * cd.lifePerVit + (p.level - 1) * (cd.lifePerLvl ?? 2) + g("life")) * boMul * (1 + stam / 100));
    const maxMana = Math.round((cd.mana + (s.ene - cd.stats.ene) * cd.manaPerEne + (p.level - 1) * (cd.manaPerLvl ?? 1.5) + (this.usesMana() && !this.hasResourceBar() ? g("mana") : 0)) * boMul);
    // v1.34: a class with a resource bar (Wizard) spends gear +mana on the bar: it adds to max Arcane and (as mana does) regenerates
    const resMax = cd.resource ? cd.resource.max + g("mana") : 0;
    const resRegen = cd.resource ? resourceRegenPerSec(g("mana"), cd.manaRegen ?? 1) : 0;
    const fl = this.skillLevel("frenzy");
    // v1.39: the Berserker's Frenzy stacks the same way (its own per-stack speed); Unbridled Wrath adds attack speed
    const bfl = fl ? 0 : this.skillLevel("bzk_frenzy");
    const perStack = fl ? frenzyIas(fl) : bfl ? BZ.bzFrenzyIas(bfl) : 0;
    const perMove = fl ? frenzyMove(fl) : bfl ? BZ.bzFrenzyIas(bfl) : 0;
    const gearIas = Math.min(60, g("ias"));
    const ias = (p.frenzy.stacks * perStack) / 100 + gearIas / 100 + (p.bz && p.bz.wrath > 0 ? BZ.WRATH_IAS / 100 : 0) + wls.ias;
    const move = (p.frenzy.stacks * perMove) / 100 + wls.move;
    const frw = g("frw");
    const m = hands[0];
    const all = g("ares") + natRes(this.skillLevel("natural_resistance")) + bzd.res + wld.res;
    const cap = (v: number) => Math.min(75, v);
    const bd = this.basicDps(hands, ias);
    const def = p.buffs.bers > 0 ? 0 : Math.round((armor + s.dex / 4) * (1 + defPct / 100));
    return {
      dps: bd.dps, aps: bd.aps,
      maxHp, maxMana, resMax, resRegen, hands, dual: hands.length === 2,
      def,
      armorPct: Math.round(100 * armorReduction(def, matchedMlvl(p.level))),
      speed: BASE_RUN * (1 + incSpeed(this.skillLevel("increased_speed")) / 100 + move + frw / 100) * (p.chillT > 0 ? 0.65 : 1),
      ias,
      dmgMin: m.min, dmgMax: m.max, dmgPct: m.dmgPct, ar: m.ar, crit: m.crit, swing: m.speed / (1 + ias), weaponKind: m.kind,
      res: { fire: cap(g("fres") + all), cold: cap(g("cres") + all), light: cap(g("lres") + all), poison: cap(g("pres") + all) },
      ll: g("ll"), ml: this.usesMana() ? g("ml") : 0, frw, gearIas, fcr: Math.min(FCR_CAP, g("fcr")), gf: g("gf"), mf: g("mf"), stats: s,
      sbase: spellBaseParts(p.level, s.ene, this.worn().map((it) => ({ baseId: it.baseId, ilvl: ilvlOf(it) })), g("sdmg")).total,
    };
  }

  /**
   * v1.3: DPS of the ⚔ normal attack with these hands, from the same numbers the game plays with: the average hit
   * (weapon damage × (1 + damage%)), crits doubling it (× (1 + crit%)), over the attack's time: a bow shot is
   * speed / (1 + IAS) / Amazon bow speed, a swing or throw speed / (1 + IAS) (an Amazon throws spears and javelins
   * faster); dual wielding alternates hands. Not counted: misses (they depend on the monster) and skills.
   */
  basicDps(hands: Hand[], ias: number): { dps: number; aps: number } {
    const p = this.player;
    const hit = (h: Hand) => avgHit(h) * (1 + Math.min(100, h.crit) / 100);
    const main = this.usable("main") ? p.equip.main : undefined;
    const amz = p.cls === "amazon" ? AMAZON_SPEED : 1;
    const durOf = (h: Hand) => {
      const it = h.slot ? p.equip[h.slot] : undefined;
      let t = h.speed / (1 + ias);
      if (isBow(it)) t /= amz;
      else if (isSpearLike(it) && BASE_BY_ID[it!.baseId].thrown && (it!.qty ?? 0) > 0 && p.mainAtk !== "basic_attack") t /= amz;
      return t;
    };
    if (isBow(main)) {
      const t = durOf(hands[0]);
      return { dps: hit(hands[0]) / t, aps: 1 / t };
    }
    const hs = hands.length === 2 ? hands : [hands[0]];
    const tot = hs.reduce((a, h) => a + durOf(h), 0);
    return { dps: hs.reduce((a, h) => a + hit(h), 0) / tot, aps: hs.length / tot };
  }

  /**
   * v1.3: every timed effect running now, for the buff bar along the top: your buffs (warcries, Frenzy, Concentrate,
   * Berserk, Slow Missiles), your timed helpers (Decoy, Grim Ward), the timed debuffs you put on monsters (Inner Sight,
   * Battle Cry, Taunt: the longest still running) and what's ailing you (chill, poison). Seconds left and the full
   * length (the longest it has had since it started, so a recast refills the bar).
   */
  timedBuffs(): TimedBuff[] {
    const p = this.player;
    const out: TimedBuff[] = [];
    const add = (id: string, label: string, left: number, kind: TimedBuff["kind"], extra: Partial<TimedBuff> = {}) => {
      if (!(left > 0) || !isFinite(left)) {
        this.buffFull.delete(id);
        // v1.9.1: drop the stored cast level once the effect is gone (frenzy keeps it while stacks remain)
        if (id !== "frenzy" || !(p.frenzy.stacks > 0)) this.castLvl.delete(id);
        return;
      }
      const full = Math.max(this.buffFull.get(id) ?? 0, left);
      this.buffFull.set(id, full);
      const lvl = this.buffLevel(id);
      const shown = lvl ? `${label} (slvl ${lvl})` : label;
      out.push({ id, label: shown, glyph: SKILL_BY_ID[id]?.glyph ?? "•", left, full, kind, ...(lvl ? { lvl } : {}), ...extra });
    };
    const most = (f: (m: Monster) => number) => this.monsters.reduce((a, m) => (m.state === "dead" || m.dummy ? a : Math.max(a, f(m))), 0);
    add("battle_orders", "Battle Orders", p.buffs.bo, "buff");
    add("shout", "Shout", p.buffs.shout, "buff");
    add("battle_command", "Battle Command", p.buffs.bcmd, "buff");
    add("frenzy", "Frenzy", p.frenzy.stacks > 0 ? p.frenzy.t : 0, "buff", { stacks: p.frenzy.stacks });
    // Frenzy past its hold time: the stacks wear off one by one (no timer, just the count)
    if (p.frenzy.stacks > 0 && !(p.frenzy.t > 0)) out.push({ id: "frenzy", label: "Frenzy", glyph: SKILL_BY_ID.frenzy.glyph, left: 0, full: 0, kind: "buff", stacks: p.frenzy.stacks });
    add("concentrate", "Concentrate", p.buffs.conc, "buff");
    add("berserk", "Berserk: no defense", p.buffs.bers, "buff");
    add("slow_missiles", "Slow Missiles", p.buffs.slowm ?? 0, "buff");
    // v1.39 Berserker
    if (p.bz) {
      add("bzk_war_shout", "War Shout", p.bz.shout, "buff");
      add("bzk_iron_skin", "Iron Skin", p.bz.iron, "buff");
      add("bzk_wrath", "Unbridled Wrath", p.bz.wrath, "buff");
      add("bzk_leap", "Second Leap", p.bz.leap2, "buff");
    }
    // v1.58 Wildlance
    if (p.wl) for (const b of WLG.wlBuffs(this as unknown as WLG.WlHost)) add(b.id, b.name, b.t, b.id === "wl_mark" ? "debuff" : "buff");
    add("decoy", "Decoy", this.allies.reduce((a, al) => (al.kind === "decoy" ? Math.max(a, al.life - al.t) : a), 0), "buff");
    add("grim_ward", "Grim Ward", this.wards.reduce((a, w) => Math.max(a, w.life - w.t), 0), "buff");
    add("inner_sight", "Inner Sight", most((m) => m.sight?.t ?? 0), "debuff");
    add("battle_cry", "Battle Cry", most((m) => m.bcry.t), "debuff");
    add("taunt", "Taunt", most((m) => m.taunt.t), "debuff");
    // v1.6 Sorceress
    const sbf = p.sb;
    if (sbf) {
      if (sbf.armorId) add(sbf.armorId, SKILL_BY_ID[sbf.armorId]?.name ?? "Armor", sbf.armor ?? 0, "buff");
      // v1.34: one table for every timed self-buff (Sorceress and Wizard), so a new one shows up here by itself
      for (const tb of TIMED_SB_BUFFS) add(tb.id, SKILL_BY_ID[tb.id]?.name ?? tb.id, sbf[tb.key] ?? 0, "buff");
      add("hydra", "Hydra", this.spells.reduce((a, sp) => (sp.k === "hydra" ? Math.max(a, sp.life - sp.t) : a), 0), "buff", { stacks: this.spells.filter((sp) => sp.k === "hydra").length });
    }
    add("chill", "Chilled", p.chillT, "ailment", { glyph: "❄" });
    add("poison", "Poisoned", p.poison.t, "ailment", { glyph: "☠" });
    return out;
  }

  /** v1.3: the camp's training dummy: a monster that never moves, attacks, dies or gives anything; hits always land 95%. */
  private addDummy() {
    if (this.monsters.some((m) => m.dummy)) return;
    const base = MONSTERS.zombie;
    const def: MonsterDef = { ...base, name: "Training Dummy", blurb: "", speed: 0, dmgMin: 0, dmgMax: 0, def: 0, xp: 0, aggro: 0, radius: 0.36, pack: [1, 1], blood: "#c8a060", behavior: "melee", shot: undefined, specials: undefined };
    const homes = [DUMMY_POS, ...DUMMY_PACK_POS];
    for (const home of homes) {
      const m = this.spawn("zombie", 1, home.x, home.y, -1, def); // level 1, defense 0: every attack lands 95% of the time
      m.dummy = true;
      m.home = { x: home.x, y: home.y };
      m.hp = m.maxHp = 1_000_000;
      m.defense = 0;
      m.xp = 0;
      m.dmgMin = m.dmgMax = 0;
    }
    this.dummyHits = { main: [], group: [] };
    this.dummySess = { main: null, group: null };
  }
  /** v1.3: the dummy took a hit: log it for its zone's meter and heal it back to full (it never dies). */
  private dummyHit(m: Monster, dmg: number) {
    m.hp = m.maxHp;
    if (dmg <= 0) return;
    const z = dummyZoneOf(m);
    const t = this.time;
    let s = this.dummySess[z];
    if (!s || t - s.last > DUMMY_IDLE_RESET) {
      s = this.dummySess[z] = { start: t, last: t, total: 0, hits: 0 };
      this.dummyHits[z] = [];
    }
    s.last = t;
    s.total += dmg;
    s.hits++;
    const hs = this.dummyHits[z];
    hs.push({ t, dmg });
    while (hs.length && hs[0].t < t - DUMMY_WINDOW) hs.shift();
  }
  private zoneMeter(z: DummyZone): DummyMeter | null {
    const s = this.dummySess[z];
    if (!s) return null;
    const t = this.time;
    const done = t - s.last > DUMMY_IDLE_RESET;
    const end = done ? s.last : t;
    const secs = Math.max(0, end - s.start);
    const from = Math.max(s.start, end - DUMMY_WINDOW);
    const recent = this.dummyHits[z].filter((h) => h.t >= from && h.t <= end).reduce((a, h) => a + h.dmg, 0);
    const span = Math.max(1, Math.min(DUMMY_WINDOW, end - s.start));
    return { dps: recent / span, total: s.total, hits: s.hits, secs, avg: s.total / Math.max(1, secs), done };
  }
  /**
   * v1.3 / v1.34: the DPS meter (null before the first hit). With a zone it is that zone's own meter (the single dummy or
   * the group); with none it is the two zones combined (older callers and tests).
   */
  dummyMeter(zone?: DummyZone): DummyMeter | null {
    if (zone) return this.zoneMeter(zone);
    const ms = DUMMY_ZONES.map((z) => this.zoneMeter(z)).filter((x): x is DummyMeter => !!x);
    if (!ms.length) return null;
    if (ms.length === 1) return ms[0];
    const total = ms.reduce((a, x) => a + x.total, 0);
    const secs = Math.max(...ms.map((x) => x.secs));
    return { dps: ms.reduce((a, x) => a + x.dps, 0), total, hits: ms.reduce((a, x) => a + x.hits, 0), secs, avg: total / Math.max(1, secs), done: ms.every((x) => x.done) };
  }

  /**
   * v1.6: the hero's main spell for the character screen: the damaging spell on ⚔, else the first on a skill button,
   * else the strongest learned one; with its single-target DPS (spellDps). null with none learned (v1.7.1: no class
   * check; only Sorceress skills are spells today).
   */
  mainSpell(): { id: string; lvl: number; dps: number } | null {
    const p = this.player;
    const host = this as unknown as SorcHost;
    const ok = (id: string | null | undefined): id is string => !!id && DAMAGE_SPELLS.includes(id) && this.skillLevel(id) > 0;
    const pick = ok(p.mainAtk) ? p.mainAtk : p.slots.find(ok) ?? DAMAGE_SPELLS.filter(ok).sort((a, b) => spellDps(host, b) - spellDps(host, a))[0];
    if (!pick) return null;
    return { id: pick, lvl: this.skillLevel(pick), dps: spellDps(host, pick) };
  }

  /** v1.3: the ⚔ normal attack's DPS with this weapon (worn: as now; otherwise as if it replaced your main hand). */
  weaponDps(it: Item): { dps: number; aps: number } | null {
    const b = BASE_BY_ID[it.baseId];
    if (!b || b.slot !== "weapon") return null;
    const p = this.player;
    const sl: EquipSlot = p.equip.off === it ? "off" : "main";
    // v1.5: a weapon you lack the Strength / Dexterity / level for: its DPS as if you had just enough (reqMetPreview)
    const d = this.reqMetPreview(it, sl);
    return { dps: d.dps, aps: d.aps };
  }

  /**
   * v1.5: derived stats with `it` in `slot`, as if the hero had exactly the required amount of each requirement it
   * misses (80 Dexterity with 90 required counts as 90). Only what's short is raised; a stat at or above its
   * requirement keeps its real value. Used for DPS everywhere it shows (item cards, compare, shop). The item still
   * reads as unusable (meetsReq / usable are not touched).
   */
  reqMetPreview(it: Item, slot: EquipSlot): Derived {
    const p = this.player;
    const saved = { ...p.equip };
    const base = { str: p.base.str, dex: p.base.dex, lvl: p.level };
    if (p.equip[slot] !== it) {
      p.equip[slot] = it;
      if (slot === "main" && offBlocked(it, p.equip.off)) delete p.equip.off;
    }
    try {
      const r = itemReqs(it);
      for (let pass = 0; pass < 4 && this.inactiveSlots().has(slot); pass++) {
        // the item's own requirement counts the other working gear, never its own +Str / +Dex
        const off = this.inactiveSlots();
        let str = p.base.str;
        let dex = p.base.dex;
        for (const sl of EQUIP_ORDER) if (sl !== slot && p.equip[sl] && !off.has(sl)) { str += modTotal(p.equip[sl], "str") + GEMS.gemTotal(p.equip[sl], "str"); dex += modTotal(p.equip[sl], "dex") + GEMS.gemTotal(p.equip[sl], "dex"); }
        if (str < r.str) p.base.str += r.str - str;
        if (dex < r.dex) p.base.dex += r.dex - dex;
        if (p.level < r.lvl) p.level = r.lvl;
      }
      return this.derived();
    } finally {
      p.equip = saved;
      p.base.str = base.str;
      p.base.dex = base.dex;
      p.level = base.lvl;
    }
  }

  /** What derived stats would be with an item put in a slot (for tooltips). */
  /**
   * Which equipment slots to compare a bag item against: both hands for a one-hand weapon
   * (main, and off-hand = dual wield / replacing a shield), both rings when both are worn.
   */
  compareSlots(it: Item): EquipSlot[] {
    const b = BASE_BY_ID[it.baseId];
    const opts = this.slotsFor(it);
    if (!opts.length) return [];
    // v0.8 compare sheet: a one-hander is shown against both hands, a ring against both rings
    if (b.slot === "weapon" && b.hands === 1) return this.canDualWield() ? ["main", "off"] : ["main"];
    if (b.slot === "ring") return ["ring1", "ring2"];
    return [opts[0]];
  }

  /**
   * Every stat difference from equipping `it` in `slot`, from the full stat model (derived()) plus
   * per-skill bonuses and requirements. Stats the new item lacks show up as losses.
   */
  compare(it: Item, slot: EquipSlot): CompareRow[] {
    const now = this.derived();
    const then = this.previewEquip(it, slot);
    // v1.5: the weapon-output rows use just-enough stats for what the item's requirements are short of
    const thenDps = BASE_BY_ID[it.baseId]?.slot === "weapon" ? this.reqMetPreview(it, slot) : then;
    const rows: CompareRow[] = [];
    for (const m of COMPARE_METRICS) {
      const a = m.get(now);
      const b = m.get(DPS_METRICS.has(m.id) ? thenDps : then);
      const diff = b - a;
      if (Math.abs(diff) < (m.digits ? 0.5 * 10 ** -m.digits : 0.5)) continue;
      rows.push({ id: m.id, label: m.label, diff, digits: m.digits ?? 0, unit: m.unit ?? "", good: m.lowerBetter ? diff < 0 : diff > 0 });
    }
    // +skills (whether or not the skill is learned yet)
    const skillsOf = (x: Item | undefined) => {
      const out: Record<string, number> = {};
      for (const md of x?.mods ?? []) {
        // v1.6.1: whole-class and whole-tree +skills get their own rows
        // v1.63: a line that does nothing this season (an old Classic-class +skill) is left out
        if (isSeasonClass(this.player.cls) && modInert(md)) continue;
        const k = md.s === "skill" ? md.sk : md.s === "clsk" ? `cls:${md.sk}` : md.s === "tabsk" ? `tab:${md.sk}` : md.s === "tiersk" ? `tier:${md.sk}` : null;
        if (k && md.sk) out[k] = (out[k] ?? 0) + md.v;
      }
      return out;
    };
    const p = this.player;
    const gone = [p.equip[slot], slot === "main" && offBlocked(it, p.equip.off) ? p.equip.off : undefined];
    const before: Record<string, number> = {};
    for (const x of gone) for (const [k, v] of Object.entries(skillsOf(x))) before[k] = (before[k] ?? 0) + v;
    const after = skillsOf(it);
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const diff = (after[k] ?? 0) - (before[k] ?? 0);
      const label = k.startsWith("tier:") ? `to ${TIER_NAME[k.slice(5) as SkillTier] ?? k} Skills` : k.startsWith("cls:") ? `to ${CLASS_NAME[k.slice(4) as HeroClass] ?? k} skills` : k.startsWith("tab:") ? `to ${TAB_NAMES[k.slice(4) as Tab] ?? k}` : `to ${SKILL_BY_ID[k]?.name ?? k}`;
      if (diff) rows.push({ id: `skill:${k}`, label, diff, digits: 0, unit: "", good: diff > 0 });
    }
    // requirements: lower is better
    const cur = p.equip[slot];
    const rn = itemReqs(it);
    const rc = cur ? itemReqs(cur) : { str: 0, dex: 0, lvl: 0 };
    for (const [k, label] of [["str", "Strength needed"], ["dex", "Dexterity needed"], ["lvl", "level needed"]] as const) {
      const diff = rn[k] - rc[k];
      if (diff) rows.push({ id: `req:${k}`, label, diff, digits: 0, unit: "", good: diff < 0 });
    }
    return rows;
  }

  previewEquip(it: Item, slot: EquipSlot): Derived {
    const p = this.player;
    const saved = { ...p.equip };
    p.equip[slot] = it;
    if (slot === "main" && offBlocked(it, p.equip.off)) delete p.equip.off;
    const d = this.derived();
    p.equip = saved;
    return d;
  }

  meetsReq(it: Item): boolean {
    const r = itemReqs(it);
    const s = this.stats();
    return s.str >= r.str && s.dex >= r.dex && this.player.level >= r.lvl;
  }


  // ------------------------------------------------------------------ main update
  update(dt: number, input: FrameInput) {
    this.time += dt;
    this.mTick(dt);
    const p = this.player;
    const d = this.derived();
    this.updateTower();
    this.updateAltar(dt);

    // world-space move direction from screen-space joystick
    if (input.mag > 0) {
      const a = input.mx / 32;
      const b = input.my / 16;
      let wx = (a + b) / 2;
      let wy = (b - a) / 2;
      const l = Math.hypot(wx, wy) || 1;
      wx /= l;
      wy /= l;
      this.moveDir = { x: wx, y: wy, active: true };
    } else this.moveDir.active = false;

    if (this.recall && !p.dead) {
      // channeling Return to Town: moving cancels it, monster hits don't
      if (input.mag > 0.35) {
        this.recall = null;
        this.events.toast("Return to Town cancelled");
      } else {
        this.recall.t += dt;
        if (this.recall.t >= this.recall.dur) {
          this.recall = null;
          this.finishRecall();
          return;
        }
        input = { ...input, mx: 0, my: 0, mag: 0, attack: false, skills: input.skills.map(() => false) };
      }
    } else if (p.dead) this.recall = null;
    if (!p.dead) this.updateAilments(dt);
    if (!p.dead) this.updatePlayer(dt, input, d);
    this.updateMonsters(dt, d);
    this.updateFx(dt);
    this.updateProjectiles(dt);
    this.sfxCtx = "";
    if (this.spells.length || this.player.sb) updateSorc(this as unknown as SorcHost, dt);
    this.sfxCtx = "";
    this.updatePatches(dt);
    this.updatePoison(dt);
    this.updateBurn(dt);
    this.updateBleed(dt);
    if (this.player.bz || this.bzZones.length) this.updateBerserker(dt, d);
    if (this.player.wl || this.wlFx.length) WLG.updateWildlance(this as unknown as WLG.WlHost, dt, d);
    if (this.allies.length) this.updateAllies(dt);
    this.updateShots(dt, d);
    this.updateNovas(dt, d);
    for (const w of this.wards) w.t += dt;
    if (this.wards.length) this.wards = this.wards.filter((w) => w.t < w.life);
    if (!p.dead) {
      // artifacts are collected just by walking over them
      for (const g of this.ground) if (g.artifact && Math.hypot(g.x - p.x, g.y - p.y) < 0.75) {
        this.pickUp(g);
        break;
      }
    }
    if (this.motes.length || this.moteToastT > 0) this.updateMotes(dt);
    if (this.gemMotes.length || this.gemToastT > 0) this.updateGemMotes(dt);
    this.exploreT -= dt;
    if (this.exploreT <= 0) {
      this.exploreT = 0.2;
      this.exploreAround(false);
    }
  }

  private updatePlayer(dt: number, input: FrameInput, d: Derived) {
    // v1.6.4 / v1.7.2: cache leech stats so a 40-monster tick doesn't rebuild Derived
    this.slD = { ll: d.ll, ml: d.ml, maxHp: d.maxHp, maxMana: d.maxMana };
    // v1.6.3: a skill gear granted is gone (item off, broken requirement): off the buttons
    if (this.dropLostSkills()) this.events.changed();
    // v1.6.3: potions move from the backpack into the belt whenever it has room
    if (this.beltFromBag()) this.events.changed();
    const p = this.player;
    // regen + potions
    // v0.8: slower natural regen (was full mana in 22 s, full life in 160 s)
    // v1.6: the per-class manaRegen multiplier (Sorceress 2×, class data), and Warmth adds to it
    const regen = (CLASS_DEF[p.cls]?.manaRegen ?? 1) * (1 + warmthRegen(this.skillLevel("warmth")) / 100);
    p.mana = Math.min(d.maxMana, p.mana + (d.maxMana / MANA_REGEN_SECS) * regen * dt);
    // v1.34: the class resource (Arcane) regenerates only from gear (+mana), and shrinks to a lower max when gear comes off
    if (d.resMax > 0) p.resource = Math.min(d.resMax, Math.max(0, (p.resource ?? 0) + d.resRegen * dt));
    p.hp = Math.min(d.maxHp, p.hp + (d.maxHp / 300) * (1 + stamRegen(this.skillLevel("increased_stamina")) / 100) * dt);
    if (p.healLeft > 0) {
      // potions heal over 1.5 s instead of half a second
      const amt = Math.min(p.healLeft, d.maxHp * 0.3 * dt);
      p.healLeft -= amt;
      p.hp = Math.min(d.maxHp, p.hp + amt);
    }
    if (p.manaLeft > 0) {
      const amt = Math.min(p.manaLeft, d.maxMana * 0.5 * dt);
      p.manaLeft -= amt;
      p.mana = Math.min(d.maxMana, p.mana + amt);
    }
    if (p.buffs.shout > 0) p.buffs.shout = Math.max(0, p.buffs.shout - dt);
    p.buffs.conc = Math.max(0, p.buffs.conc - dt);
    if (p.buffs.slowm) {
      p.buffs.slowm = Math.max(0, p.buffs.slowm - dt);
      if (p.buffs.slowm === 0) this.events.changed();
    }
    p.buffs.bers = Math.max(0, p.buffs.bers - dt);
    if (p.buffs.bcmd > 0) {
      p.buffs.bcmd = Math.max(0, p.buffs.bcmd - dt);
      if (p.buffs.bcmd === 0) this.events.changed();
    }
    if (p.buffs.bo > 0) {
      p.buffs.bo = Math.max(0, p.buffs.bo - dt);
      if (p.buffs.bo === 0) {
        const nd = this.derived();
        p.hp = Math.min(p.hp, nd.maxHp);
        p.mana = Math.min(p.mana, nd.maxMana);
      }
    }
    p.flash = Math.max(0, p.flash - dt * 4);
    if (p.frenzy.t > 0) p.frenzy.t = Math.max(0, p.frenzy.t - dt);
    else if (p.frenzy.stacks > 0) {
      p.frenzy.decay += dt;
      if (p.frenzy.decay >= 0.5) {
        p.frenzy.decay = 0;
        p.frenzy.stacks--;
      }
    }

    // auto health potion at low life (short cooldown so it never double-drinks)
    if (this.auto.hp && p.hp > 0 && p.hp <= (d.maxHp * this.auto.hpAt) / 100 && p.healLeft <= 0 && this.time - this.autoHpT > 2.5) {
      if (p.hpPots > 0 || p.bag.some((q) => BASE_BY_ID[q.item.baseId].potion === "hp")) {
        this.autoHpT = this.time;
        this.usePotion("hp");
        this.floatAt(p.x, p.y, "Auto potion", "#ff8a7a", 12);
      }
    }

    // v1.22 auto mana potion for a HELD skill or ⚔: still short of mana 0.3 s after the first "Not enough mana" drinks one
    // potion (once per shortage, never while a mana potion is still restoring). Taps keep the second-press rule below.
    if (this.shortFirst >= 0) {
      const holding = input.attack || input.skills.some(Boolean);
      if (!holding || p.dead || p.mana >= this.shortCost || this.time - this.shortAt > 1) this.shortFirst = -1;
      else if (this.auto.mp && !this.shortDrank && this.time - this.shortFirst >= AUTO_MP_HOLD_S && p.manaLeft <= 0 && this.hasMpPotion()) {
        this.shortDrank = true;
        this.usePotion("mp");
        this.floatAt(p.x, p.y - 0.4, "Auto mana potion", "#8ab8ff", 12);
      }
    }

    // start actions
    const freshSkills = input.skills.map((s, i) => !!(s && !this.prevSkills[i]));
    for (let i = 0; i < input.skills.length; i++) {
      if (freshSkills[i]) {
        this.pressSeq[i]++;
        this.skillCd = 0; // a fresh press always gets a try (the 0.5 s retry delay is for holding)
      }
      this.prevSkills[i] = input.skills[i];
    }
    this.skillCd = Math.max(0, this.skillCd - dt);
    // v1.2: a fresh press of ⚔ (for once-per-press skills on it)
    const freshAtk = input.attack && !this.prevAttack;
    if (freshAtk) this.atkPressPending = true;
    if (!input.attack) this.atkPressPending = false;
    this.prevAttack = input.attack;
    // v1.43: a walk-in yields to the stick (unless it's aimed at the target) or a different command
    if (p.action?.type === "approach" && this.approachCancel(p.action, input, freshAtk, freshSkills)) p.action = null;
    if (!p.action && this.skillCd <= 0) {
      for (let i = 0; i < input.skills.length; i++) {
        const id = p.slots[i];
        if (input.skills[i] && id) {
          this.castSlot = i;
          if (this.castSkill(id, d)) break;
          this.skillCd = 0.5;
        }
      }
    }
    if (!p.action && input.attack) {
      const fresh = this.atkPressPending;
      this.atkPressPending = false;
      this.mainAttack(d, fresh);
    }

    // run current action
    p.moving = false;
    if (this.camLock && p.action?.type !== "zip") this.camLock = null; // v1.77: a zip that was cut short never leaves the camera stuck
    if (p.action) {
      this.runAction(dt, d);
      return;
    }

    // movement
    if (this.moveDir.active) {
      p.moveTarget = null;
      const spd = d.speed * (0.45 + 0.55 * Math.min(1, input.mag));
      this.moveEntity(p, this.moveDir.x * spd * dt, this.moveDir.y * spd * dt, p.r);
      p.fx = this.moveDir.x;
      p.fy = this.moveDir.y;
      p.moving = true;
      p.walkPhase += dt * spd * 3.2;
    } else if (p.moveTarget) {
      const g = p.moveTarget;
      if (!this.ground.includes(g)) p.moveTarget = null;
      else {
        const dx = g.x - p.x;
        const dy = g.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.8) {
          this.pickUp(g);
          p.moveTarget = null;
        } else {
          const ox = p.x;
          const oy = p.y;
          this.moveEntity(p, (dx / dist) * d.speed * dt, (dy / dist) * d.speed * dt, p.r);
          p.fx = dx / dist;
          p.fy = dy / dist;
          p.moving = true;
          p.walkPhase += dt * d.speed * 3.2;
          if (Math.hypot(p.x - ox, p.y - oy) < 0.002) p.moveTarget = null; // stuck on a wall
        }
      }
    }

    // auto-pickup gold, and potions while the belt has room
    for (const g of this.ground) {
      if (g.t < 0.35) continue;
      if (g.item) {
        const pk = BASE_BY_ID[g.item.baseId].potion;
        // v1.6.3: also when a backpack stack of that potion has room (it takes no new cell)
        if (!pk || ((pk === "hp" ? p.hpPots : p.mpPots) >= this.beltCap() && !p.bag.some((e) => e.item.baseId === g.item!.baseId && potQty(e.item) < POT_STACK))) continue;
      }
      if (Math.hypot(g.x - p.x, g.y - p.y) < 0.75) {
        this.pickUp(g);
        break;
      }
    }
  }

  // ------------------------------------------------------------------ skills & attacks
  /**
   * Skill level including +skill gear. v1.6.3 (D2): "+N to <skill>" on worn gear GRANTS that skill with no points in
   * it, if it's the hero's own class and she meets its level requirement (grantedLevel). "+N to <Tree>" and "+N to
   * <Class> Skill Levels" only add to skills she already has: a hard point, or granted by a "+N to <skill>".
   */
  skillLevel(id: string) {
    const hard = this.player.skills[id] ?? 0;
    if (!hard && !this.grantedLevel(id)) return 0;
    let bonus = this.gearSkillBonus(id);
    if (this.player.buffs.bcmd > 0) bonus += bcmdBonus(this.buffLevel("battle_command") || this.gearLevel("battle_command"));
    return hard + bonus;
  }

  /**
   * v1.9.1: lasting effects (warcries, Frozen Armor, Inner Sight, Enchant, Valkyrie, …) keep the skill level,
   * duration and strength they had at the moment of the cast, even after a weapon swap (D2 "stat stick"). A later
   * cast uses the gear in your hands then. One rule for every class.
   */
  castLvl = new Map<string, number>();
  /** Remember the skill level of a lasting effect at the moment of the cast; returns that level. */
  noteCast(id: string, lvl = this.skillLevel(id)): number {
    const n = Math.max(1, lvl);
    this.castLvl.set(id, n);
    return n;
  }
  /** The skill level a running lasting effect was cast at (0 if none). */
  buffLevel(id: string): number {
    return this.castLvl.get(id) ?? 0;
  }

  /** v1.6.1: seconds a spell cast takes with the faster cast rate on worn gear (capped, see FCR_CAP) */
  /** v1.7: base spell damage (any class): character level + Energy (with gear) + caster items worn and usable */
  spellBaseParts(): SpellBaseParts {
    return spellBaseParts(this.player.level, this.stats().ene, this.worn().map((it) => ({ baseId: it.baseId, ilvl: ilvlOf(it) })), this.gear("sdmg"));
  }

  castTime(): number {
    return castTimeFor(this.gear("fcr"));
  }
  /**
   * +skill levels from worn gear for one skill: "+N to <skill>", v1.6.1 "+N to <Class> Skill Levels" (the hero's own
   * class only) and "+N to <Tree>" (that tree's skills).
   */
  private gearSkillBonus(id: string): number {
    const sd = SKILL_BY_ID[id];
    let bonus = 0;
    for (const it of this.worn())
      for (const m of it.mods ?? []) {
        if (m.s === "skill" && m.sk === id) bonus += m.v;
        else if (m.s === "clsk" && sd && m.sk === sd.cls && sd.cls === this.player.cls) bonus += m.v;
        else if (m.s === "tabsk" && sd && m.sk === sd.tab && sd.cls === this.player.cls) bonus += m.v;
        // v1.63 Season 2: "+N to <Tier> Skills" raises the wearer's own skills of that tier, whichever Season 2 class she is
        else if (m.s === "tiersk" && sd && sd.cls === this.player.cls && tierOfTab(sd.tab) === m.sk) bonus += m.v;
      }
    return bonus;
  }

  /**
   * v1.6.3: levels of a skill that "+N to <skill>" gear gives a hero with no points in it (0 if none, another
   * class's skill, or below its required level).
   */
  grantedLevel(id: string): number {
    const sd = SKILL_BY_ID[id];
    const p = this.player;
    if (!sd || sd.cls !== p.cls || !sd.implemented || p.level < sd.reqLvl) return 0;
    let n = 0;
    for (const it of this.worn()) for (const m of it.mods ?? []) if (m.s === "skill" && m.sk === id) n += m.v;
    return n;
  }
  /** v1.6.3: skills gear granted at the last check (a newly granted active skill goes on an empty button once) */
  private grantedSeen = new Set<string>();
  /** v1.6.4: this frame's leech stats (set in updatePlayer, so a 40-monster Blizzard tick doesn't rebuild Derived) */
  private slD = { ll: 0, ml: 0, maxHp: 1, maxMana: 1 };
  /** v1.6.4: life / mana returned by spell leech and by weapon-hit leech so far (for the balance tests) */
  spellLeechGot = { hp: 0, mp: 0 };
  atkLeechGot = { hp: 0, mp: 0 };
  /** v1.6.4 / v1.7.2: reduced, uncapped leech from skill-effect damage actually dealt, times the target's drain. */
  private spellLeech(dmg: number, m: Monster) {
    const L = this.slD;
    const p = this.player;
    if (p.dead || dmg <= 0) return;
    const drain = leechDrainFor(m.def.rank, m.elite, this.floor);
    if (drain <= 0) return;
    if (L.ll > 0) {
      const g = Math.min((dmg * L.ll * BAL.leechSpellPct * drain) / 10000, L.maxHp - p.hp);
      if (g > 0) {
        p.hp += g;
        this.spellLeechGot.hp += g;
      }
    }
    if (L.ml > 0) {
      const g = Math.min((dmg * L.ml * BAL.leechSpellPct * drain) / 10000, L.maxMana - p.mana);
      if (g > 0) {
        p.mana += g;
        this.spellLeechGot.mp += g;
      }
    }
  }
  /** v1.6.3: take skills the hero no longer has (a granting item came off) off the buttons and ⚔; put a newly
   * granted active skill on the first empty button */
  dropLostSkills(assignNew = false) {
    const p = this.player;
    let changed = false;
    const now = new Set<string>();
    for (const it of this.worn()) for (const m of it.mods ?? []) if (m.s === "skill" && m.sk && !(p.skills[m.sk] ?? 0) && this.grantedLevel(m.sk) > 0) now.add(m.sk);
    for (const id of now) {
      if (!assignNew || this.grantedSeen.has(id) || SKILL_BY_ID[id]?.kind !== "active" || p.slots.includes(id) || p.mainAtk === id) continue;
      const empty = p.slots.indexOf(null);
      if (empty >= 0) {
        p.slots[empty] = id;
        changed = true;
      }
    }
    this.grantedSeen = now;
    p.slots = p.slots.map((s) => {
      if (s && !isBasic(s) && this.skillLevel(s) <= 0) {
        changed = true;
        return null;
      }
      return s;
    });
    if (p.mainAtk && !isBasic(p.mainAtk) && this.skillLevel(p.mainAtk) <= 0) {
      p.mainAtk = null;
      changed = true;
    }
    return changed;
  }

  /** Hard points + gear (no Battle Command), so Battle Command doesn't feed itself. */
  private gearLevel(id: string) {
    const hard = this.player.skills[id] ?? 0;
    if (!hard && !this.grantedLevel(id)) return 0;
    let bonus = this.gearSkillBonus(id);
    return hard + bonus;
  }

  /** Points spent in a skill (no gear). */
  hardLevel(id: string) {
    return this.player.skills[id] ?? 0;
  }

  canLearn(id: string): { ok: boolean; why?: string } {
    const s = SKILL_BY_ID[id];
    const p = this.player;
    if (!s) return { ok: false, why: "Unknown skill" };
    if (s.cls === "any") return { ok: false, why: "Always available" };
    if (s.cls !== p.cls) return { ok: false, why: `${CLASS_NAME[s.cls]} only` };
    const lvl = this.hardLevel(id);
    if (!s.implemented) return { ok: false, why: "Coming soon" };
    if (lvl >= MAX_SKILL_LVL) return { ok: false, why: "Maxed" };
    const need = skillUnlockLevel(s);
    if (p.level < need) return { ok: false, why: `Requires level ${need}` };
    if (lvl >= skillCap(p.level, s.reqLvl)) return { ok: false, why: `Next point at character level ${s.reqLvl + lvl}` };
    // v1.6.3: prerequisites need points (a skill only granted by gear doesn't open the tree, like D2)
    const missing = s.prereq.filter((q) => !this.hardLevel(q));
    if (missing.length) return { ok: false, why: `Requires ${missing.map((m) => SKILL_BY_ID[m].name).join(" and ")}` };
    if (p.skillPoints <= 0) return { ok: false, why: "No skill points" };
    return { ok: true };
  }

  learn(id: string): boolean {
    if (!this.canLearn(id).ok) return false;
    const p = this.player;
    p.skillPoints--;
    const first = !p.skills[id];
    p.skills[id] = (p.skills[id] ?? 0) + 1;
    // auto-assign a newly learned active skill to the first empty slot
    if (first && SKILL_BY_ID[id].kind === "active" && !p.slots.includes(id)) {
      const empty = p.slots.indexOf(null);
      if (empty >= 0) p.slots[empty] = id;
    }
    this.snd("learn", "learn");
    this.events.changed();
    return true;
  }

  /** The chosen modifier id for a skill, if any. Shared (not class-specific). */
  chosenMod(skillId: string): string | undefined {
    const id = this.player.skillMods?.[skillId];
    return id && modOnSkill(skillId, id) ? id : undefined;
  }
  /** Hard points in a modifier, or in the skill's chosen modifier when only the skill id is given. */
  modLevel(skillId: string, modId?: string): number {
    const id = modId ?? this.chosenMod(skillId);
    if (!id) return 0;
    return Math.max(0, this.player.modPts?.[id] ?? 0);
  }
  /** True when this skill's chosen, trained modifier is `modId`. */
  modOn(skillId: string, modId: string): boolean {
    return this.chosenMod(skillId) === modId && this.modLevel(skillId, modId) > 0;
  }
  /**
   * v1.47: tile range if this skill is delivered at range on this cast. A picked modifier can turn a
   * melee skill ranged (declared on the modifier as delivery: "ranged"); otherwise null, and a melee
   * skill may walk in. Shared — not hard-coded to any one skill.
   */
  rangedDeliveryRange(skill: string | null): number | null {
    if (!skill) return null;
    const mid = this.chosenMod(skill);
    if (!mid || !this.modOn(skill, mid)) return null;
    const def = modOnSkill(skill, mid);
    return def?.delivery === "ranged" && def.range != null ? def.range : null;
  }
  pickMod(skillId: string, modId: string): boolean {
    const s = SKILL_BY_ID[skillId];
    if (!s || s.cls !== this.player.cls || !modOnSkill(skillId, modId)) return false;
    const cur = this.chosenMod(skillId);
    if (cur && cur !== modId && (this.player.modPts?.[cur] ?? 0) > 0) return false;
    this.player.skillMods = this.player.skillMods ?? {};
    this.player.skillMods[skillId] = modId;
    this.events.changed();
    return true;
  }
  canLearnMod(skillId: string, modId: string): { ok: boolean; why?: string } {
    const s = SKILL_BY_ID[skillId];
    const p = this.player;
    if (!s || !modOnSkill(skillId, modId)) return { ok: false, why: "Unknown modifier" };
    if (s.cls === "any") return { ok: false, why: "Always available" };
    if (s.cls !== p.cls) return { ok: false, why: `${CLASS_NAME[s.cls]} only` };
    if ((p.skills[skillId] ?? 0) <= 0) return { ok: false, why: "Learn the skill first" };
    const cur = this.chosenMod(skillId);
    if (cur && cur !== modId && (p.modPts?.[cur] ?? 0) > 0) return { ok: false, why: "Respec the other modifier first" };
    const lvl = p.modPts?.[modId] ?? 0;
    if (lvl >= MAX_SKILL_LVL) return { ok: false, why: "Maxed" };
    const need = modUnlockLevel(s, modId);
    if (p.level < need) return { ok: false, why: `Requires level ${need}` };
    if (lvl >= skillCap(p.level, s.reqLvl)) return { ok: false, why: `Next point at character level ${s.reqLvl + lvl}` };
    if (p.skillPoints <= 0) return { ok: false, why: "No skill points" };
    return { ok: true };
  }
  learnMod(skillId: string, modId: string): boolean {
    if (!this.canLearnMod(skillId, modId).ok) return false;
    const p = this.player;
    p.skillPoints--;
    p.modPts = p.modPts ?? {};
    p.modPts[modId] = (p.modPts[modId] ?? 0) + 1;
    p.skillMods = p.skillMods ?? {};
    p.skillMods[skillId] = modId;
    this.snd("learn", "learn");
    this.events.changed();
    return true;
  }
  canUnlearnMod(modId: string): { ok: boolean; why?: string; cost: number } {
    const p = this.player;
    const cost = respecCharge(p.level);
    const hard = p.modPts?.[modId] ?? 0;
    const s = skillForMod(modId);
    if (!s || hard <= 0) return { ok: false, why: "No points to remove", cost };
    if (this.respecFunds() < cost) return { ok: false, why: `Needs ${cost.toLocaleString()} gold`, cost };
    return { ok: true, cost };
  }
  /** Take one point out of a modifier; the skill point comes back to spend again. */
  unlearnMod(modId: string): string | null {
    const c = this.canUnlearnMod(modId);
    if (!c.ok) return c.why ?? "Can't";
    const p = this.player;
    this.payRespec();
    p.modPts = p.modPts ?? {};
    p.modPts[modId]--;
    if (p.modPts[modId] <= 0) delete p.modPts[modId];
    p.skillPoints++;
    this.snd("gold", "respec");
    this.events.changed();
    return null;
  }
  private refundModsFor(skillId: string) {
    const p = this.player;
    const mods = SKILL_BY_ID[skillId]?.mods ?? [];
    let back = 0;
    for (const m of mods) {
      back += p.modPts?.[m.id] ?? 0;
      if (p.modPts) delete p.modPts[m.id];
    }
    if (p.skillMods) delete p.skillMods[skillId];
    if (back) p.skillPoints += back;
  }

  assignSlot(slot: number, id: string | null) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SKILL_SLOTS) return; // v0.9.3: buttons 1-3 only
    const p = this.player;
    if (id && !isBasic(id) && SKILL_BY_ID[id]?.cls !== p.cls) return; // v1.0: only your own class's skills
    if (id) {
      const prev = p.slots.indexOf(id);
      if (prev >= 0) p.slots[prev] = null;
    }
    p.slots[slot] = id;
    this.events.changed();
  }

  /** Which attack the main ⚔ button uses (null = automatic). v1.2: any learned active skill of your class too. */
  setMainAtk(id: string | null) {
    const p = this.player;
    p.mainAtk = id && mainAtkOk(id, p.cls) && (isBasic(id) || this.skillLevel(id) > 0) ? id : null;
    this.events.changed();
  }

  // ------------------------------------------------------------------ v1.2: respec one point at a time
  /** Gold you can pay a respec with: carried gold, plus the stash's gold while you are in camp (where the stash is). */
  respecFunds(): number {
    return this.player.gold + (this.inTown ? this.player.stashGold : 0);
  }
  private payRespec(): boolean {
    const cost = respecCharge(this.player.level);
    const ok = this.payGold(cost);
    if (ok) {
      this.spent("respec", cost);
      this.m("respec", { cost });
    }
    return ok;
  }
  /** Pay from carried gold first, then (in camp) the stash's gold. False (nothing paid) if that isn't enough. */
  private payGold(cost: number): boolean {
    const p = this.player;
    if (this.respecFunds() < cost) return false;
    const fromBag = Math.min(p.gold, cost);
    p.gold -= fromBag;
    p.stashGold -= cost - fromBag;
    return true;
  }
  /** Can one hard point come out of this skill? (Not if a skill you've learned needs it, like D2's tree.) */
  canUnlearn(id: string): { ok: boolean; why?: string; cost: number } {
    const p = this.player;
    const cost = respecCharge(p.level);
    const s = SKILL_BY_ID[id];
    const hard = p.skills[id] ?? 0;
    if (!s || s.cls !== p.cls || hard <= 0) return { ok: false, why: "No points to remove", cost };
    if (hard === 1) {
      const needs = SKILLS.filter((o) => (p.skills[o.id] ?? 0) > 0 && o.prereq.includes(id));
      if (needs.length) return { ok: false, why: `${needs.map((o) => o.name).join(" and ")} need${needs.length === 1 ? "s" : ""} it`, cost };
    }
    if (this.respecFunds() < cost) return { ok: false, why: `Needs ${cost.toLocaleString()} gold`, cost };
    return { ok: true, cost };
  }
  /** Take one point out of a skill for gold (free while RESPEC_FREE); the skill point comes back to spend again. */
  unlearn(id: string): string | null {
    const c = this.canUnlearn(id);
    if (!c.ok) return c.why ?? "Can't";
    const p = this.player;
    this.payRespec();
    p.skills[id]--;
    p.skillPoints++;
    if (p.skills[id] <= 0) {
      delete p.skills[id];
      this.refundModsFor(id);
      if (this.skillLevel(id) <= 0) {
        // fully unlearned (no +skill gear keeps it): off the buttons
        p.slots = p.slots.map((q) => (q === id ? null : q));
        if (p.mainAtk === id) p.mainAtk = null;
      }
    }
    this.clampVitals();
    this.snd("gold", "respec");
    this.events.changed();
    return null;
  }
  /** Can one point come out of this stat? Never below the class's starting value or below what worn gear needs. */
  canUnstat(k: keyof Stats): { ok: boolean; why?: string; cost: number } {
    const p = this.player;
    const cost = respecCharge(p.level);
    const min = (CLASS_DEF[p.cls] ?? CLASS_DEF.barbarian).stats[k];
    if (p.base[k] <= min) return { ok: false, why: `Starts at ${min}`, cost };
    if (k === "str" || k === "dex") {
      const before = new Set(this.inactiveSlots());
      p.base[k]--;
      const after = this.inactiveSlots();
      p.base[k]++;
      this.inactiveSlots();
      const lost = [...after].filter((sl) => !before.has(sl));
      if (lost.length) return { ok: false, why: `Your ${itemName(p.equip[lost[0]]!)} needs it`, cost };
    }
    if (this.respecFunds() < cost) return { ok: false, why: `Needs ${cost.toLocaleString()} gold`, cost };
    return { ok: true, cost };
  }
  /** Take one point out of a stat for gold (free while RESPEC_FREE); the stat point comes back to spend again. */
  unstat(k: keyof Stats): string | null {
    const c = this.canUnstat(k);
    if (!c.ok) return c.why ?? "Can't";
    const p = this.player;
    this.payRespec();
    p.base[k]--;
    p.statPoints++;
    this.clampVitals();
    this.snd("gold", "respec");
    this.events.changed();
    return null;
  }

  /** The closest unsearched corpse within reach (Find Potion, Find Item, Grim Ward). */
  private nearCorpse(): Monster | null {
    const p = this.player;
    let best: Monster | null = null;
    let bd = 2.6;
    for (const m of this.monsters) {
      if (m.state !== "dead" || m.searched || m.hidden) continue;
      const dd = Math.hypot(m.x - p.x, m.y - p.y);
      if (dd < bd) {
        bd = dd;
        best = m;
      }
    }
    return best;
  }

  /**
   * Non-weapon damage (War Cry): always hits. v1.7.1: it is skill-effect damage, so it leeches like every other skill
   * effect (SPELL_LEECH_PCT of gear leech, then the target's drain), the same rule for every class.
   */
  private directHit(m: Monster, dmg: number, color: string) {
    if (!m.dummy && m.state !== "dead") this.spellLeech(Math.min(dmg, Math.max(0, m.hp)), m);
    m.hp -= dmg;
    m.flash = 1;
    m.lastHurt = this.time;
    if (m.dummy) this.dummyHit(m, dmg);
    this.floatAt(m.x, m.y, `${dmg}`, color, 15);
    for (let i = 0; i < 5; i++) this.spark(m.x, m.y, m.def.blood, 3);
    if (m.hp <= 0) this.kill(m);
  }

  private nearestMonster(maxDist: number, requireLos = true): Monster | null {
    const p = this.player;
    let best: Monster | null = null;
    let bd = maxDist;
    for (const m of this.monsters) {
      if (m.state === "dead") continue;
      const dd = Math.hypot(m.x - p.x, m.y - p.y) - m.def.radius;
      if (dd < bd && (!requireLos || lineOfSight(this.level, p.x, p.y, m.x, m.y))) {
        bd = dd;
        best = m;
      }
    }
    return best;
  }

  /**
   * v1.75: can a shot from (x0, y0) reach (x1, y1) without hitting a wall? Walks the line and asks the same
   * wall check projectiles use, blocked(x, y, 0.05), so a shot that would clip a corner counts as blocked even
   * when the thin grid line of sight says clear. Stops short of the target's body (a monster hugging a wall is
   * still reachable). Results are cached for the current frame.
   */
  shotClear(x0: number, y0: number, x1: number, y1: number): boolean {
    if (this.shotCacheT !== this.time || this.shotCacheLevel !== this.level) {
      this.shotCache.clear();
      this.shotCacheT = this.time;
      this.shotCacheLevel = this.level;
    }
    const key = `${x0},${y0},${x1},${y1}`;
    const hit = this.shotCache.get(key);
    if (hit !== undefined) return hit;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const end = Math.max(0, len - 0.3);
    const steps = Math.ceil(end / 0.04);
    let ok = true;
    // A hero can stand closer to a wall than the 0.05 shot radius (or be placed inside one in tests), so the
    // shot leaves from 0.4 ahead. If the start itself is blocked, skip blocked samples until the line comes clear.
    let leaving = this.blocked(x0, y0, 0.05);
    for (let i = 0; i <= steps && ok; i++) {
      const t = steps ? (i / steps) * (end / (len || 1)) : 0;
      const b = this.blocked(x0 + dx * t, y0 + dy * t, 0.05);
      if (leaving && !b) leaving = false;
      else if (leaving && t * len > 0.45) ok = false; // still inside a wall past the muzzle: a real wall
      if (b && !leaving) ok = false;
    }
    if (this.shotCache.size > 4000) this.shotCache.clear();
    this.shotCache.set(key, ok);
    return ok;
  }
  private shotCache = new Map<string, boolean>();
  private shotCacheT = -1;
  private shotCacheLevel: Level | null = null;

  /**
   * v1.75: the nearest living monster within maxDist that a shot can actually reach (shotClear), else null.
   * Ranged attacks and projectile skills aim with this, so they no longer shoot at enemies around a corner.
   * Candidates are checked nearest first and it stops at the first reachable one.
   */
  nearestShotTarget(maxDist: number, from?: { x: number; y: number }): Monster | null {
    const p = from ?? this.player;
    const c: { m: Monster; d: number }[] = [];
    for (const m of this.monsters) {
      if (m.state === "dead") continue;
      const dd = Math.hypot(m.x - p.x, m.y - p.y) - m.def.radius;
      if (dd < maxDist) c.push({ m, d: dd });
    }
    c.sort((a, b) => a.d - b.d);
    for (const { m } of c) if (this.shotClear(p.x, p.y, m.x, m.y)) return m;
    return null;
  }

  /** Hand indexes that would throw for this attack, or null to melee. */
  private throwHands(skill: string | null, d: Derived): number[] | null {
    const p = this.player;
    const ok = (sl: EquipSlot) => isThrowing(p.equip[sl]) && this.usable(sl) && (p.equip[sl]!.qty ?? 0) > 0;
    if (skill === "double_throw") return d.dual && ok("main") && ok("off") ? [0, 1] : null;
    if (skill) return null;
    if (d.dual) {
      const h = p.nextHand % 2;
      if (ok(h ? "off" : "main")) return [h];
      if (ok(h ? "main" : "off")) return [1 - h];
      return null;
    }
    return ok("main") ? [0] : null;
  }

  private startThrow(skill: string | null, hands: number[], d: Derived) {
    const p = this.player;
    const sl = (h: number): EquipSlot => (h === 1 ? "off" : "main");
    const range = Math.max(...hands.map((h) => BASE_BY_ID[p.equip[sl(h)]!.baseId].thrown!.range));
    const target = this.nearestShotTarget(range); // v1.75: only enemies a throw can reach
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      p.fx = dx / l;
      p.fy = dy / l;
    } else if (this.moveDir.active) {
      p.fx = this.moveDir.x;
      p.fy = this.moveDir.y;
    }
    let dur = hands.reduce((a, h) => a + d.hands[Math.min(h, d.hands.length - 1)].speed, 0) / hands.length;
    if (hands.length === 2) dur *= 1.15;
    dur = atkTime(dur, d.ias);
    if (p.cls === "amazon" && hands.every((h) => isSpearLike(p.equip[sl(h)]))) dur /= AMAZON_SPEED;
    if (d.dual && !skill) p.nextHand = 1 - hands[0];
    p.action = { type: "throw", skill, t: 0, dur, releaseAt: hands.length === 2 ? [0.28, 0.78] : [0.55], hands, done: 0, target };
    p.moveTarget = null;
    this.snd("swing", `${this.sfxCtx}|throw`);
  }

  private release(a: Extract<Action, { type: "throw" }>, handIdx: number) {
    const p = this.player;
    const slot: EquipSlot = handIdx === 1 ? "off" : "main";
    const it = p.equip[slot];
    if (!it || !isThrowing(it) || (it.qty ?? 0) <= 0) return;
    it.qty = (it.qty ?? 0) - 1;
    const b = BASE_BY_ID[it.baseId];
    let ax = p.fx;
    let ay = p.fy;
    let t = a.target && a.target.state !== "dead" ? a.target : null;
    // v1.75: the target slipped behind a wall: aim at the nearest enemy a throw can reach, else keep facing
    if (t && !this.shotClear(p.x, p.y, t.x, t.y)) t = this.nearestShotTarget(b.thrown!.range);
    if (t) {
      const l = Math.hypot(t.x - p.x, t.y - p.y) || 1;
      ax = (t.x - p.x) / l;
      ay = (t.y - p.y) / l;
    }
    if (a.hands.length === 2) {
      // Double Throw: the two weapons fan out slightly
      const ang = (handIdx === 0 ? -1 : 1) * 0.09;
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      [ax, ay] = [ax * c - ay * sn, ax * sn + ay * c];
    }
    const speed = a.skill === "lightning_bolt" ? 20 : b.kind === "spear" ? 15 : 13;
    this.projectiles.push({
      x: p.x + ax * 0.4, y: p.y + ay * 0.4, vx: ax * speed, vy: ay * speed, dist: 0, range: b.thrown!.range + (a.skill === "lightning_bolt" ? 4 : 1),
      hand: this.handFor(slot, true), handIdx, skill: a.skill, cls: a.skill === "lightning_bolt" ? "lbolt" : it.baseId, t: 0,
      kind: a.skill === "lightning_bolt" ? "bolt" : "weapon", elem: a.skill === "lightning_bolt" ? "light" : a.skill === "poison_javelin" || a.skill === "plague_javelin" ? "poison" : undefined,
      hits: [], trail: 0,
    });
    if (a.skill === "lightning_bolt") this.events.sound("bolt");
    this.hitLog.push({ hand: handIdx, skill: a.skill ?? "throw", t: this.time });
    if (it.qty === 0) this.events.toast(`Out of ${b.name}s: they refill in camp (you can still fight with it)`);
    this.events.changed();
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const q = this.projectiles[i];
      this.sfxCtx = q.skill ?? q.kind ?? "";
      q.t += dt;
      // Guided Arrow seeks and steers toward a target (v1.2.2); charged bolts wander
      if (q.seek) this.steerGuided(q, dt);
      else if (q.kind === "cbolt" && Math.random() < dt * 8) {
        const an = Math.atan2(q.vy, q.vx) + rand(-0.9, 0.9);
        const sp = Math.hypot(q.vx, q.vy);
        q.vx = Math.cos(an) * sp;
        q.vy = Math.sin(an) * sp;
      }
      const steps = 3;
      let gone = false;
      for (let k = 0; k < steps && !gone; k++) {
        const stepLen = (Math.hypot(q.vx, q.vy) * dt) / steps;
        q.x += (q.vx * dt) / steps;
        q.y += (q.vy * dt) / steps;
        q.dist += stepLen;
        if (q.skill === "poison_javelin") {
          q.trail = (q.trail ?? 0) + stepLen;
          if (q.trail > 0.8) {
            q.trail = 0;
            const lvl = this.skillLevel("poison_javelin");
            this.addPatch(q.x, q.y, 0.9, 1.8, this.avgHit(q.hand) * (poisonJavDps(lvl) / 100) * PJ_TRAIL_MUL, "poison");
          }
        }
        if (this.blocked(q.x, q.y, 0.05) || q.dist > q.range) {
          gone = true;
          if (q.skill === "plague_javelin" && !q.hits?.length) this.plague(q.x - q.vx * 0.02, q.y - q.vy * 0.02, this.skillLevel("plague_javelin"), this.avgHit(q.hand), q); // v1.16: only a throw that touched nothing bursts where it lands; one that pierced already clouded every monster it hit
          if (q.kind === "arrow" && (q.skill === "exploding_arrow" || q.skill === "immolation_arrow" || q.skill === "freezing_arrow") && !this.blocked(q.x, q.y, 0.05)) {
            // arrows that run out of range still go off where they land
            const lvl = this.skillLevel(q.skill);
            const avg = this.avgHit(q.hand);
            if (q.skill === "freezing_arrow") this.burst(q.x, q.y, 2, avg * (freezingDmg(lvl) / 100), "cold", { freeze: freezingFreeze(lvl) });
            else this.burst(q.x, q.y, 1.6, avg * ((q.skill === "exploding_arrow" ? explodingDmg(lvl) : immolationDmg(lvl)) / 100), "fire");
            if (q.skill === "immolation_arrow") this.addPatch(q.x, q.y, 1.5, immolationDur(lvl), avg * (immolationDps(lvl) / 100), "fire");
          }
          break;
        }
        for (const m of this.monsters) {
          if (m.state === "dead" || q.hits?.includes(m.id)) continue;
          // v1.62 Piercing (Skewer Throw): a wider lane, +0.20 tiles on each side (about 0.52 -> 0.72 for a zombie)
          const pad = q.wl?.wide ? 0.42 : 0.22;
          if (Math.hypot(m.x - q.x, m.y - q.y) < m.def.radius + pad) {
            (q.hits ??= []).push(m.id);
            if (!this.projHit(q, m)) {
              gone = true;
              break;
            }
          }
        }
      }
      if (gone) this.projectiles.splice(i, 1);
    }
  }

  /**
   * v1.2.2: Guided Arrow homing, like D2. Before v1.2.2 it only followed a target picked when it was shot (the
   * nearest monster in the hero's sight) and turned instantly toward it; shot down a hall at monsters around the
   * corner it had no target, flew straight and hit the wall, and it stopped homing when its target died.
   * Now, in flight, it locks onto the nearest monster it can see within GUIDED_SEEK_R (preferring ones ahead),
   * re-acquires when its target dies, and turns at up to GUIDED_TURN rad/s toward it; when the target is around a
   * corner it follows the walking path to it, and it turns harder when a wall is just ahead.
   */
  private steerGuided(q: Projectile, dt: number) {
    if (q.homing && q.homing.state === "dead") q.homing = null;
    if (!q.homing) q.homing = this.guidedAcquire(q);
    const m = q.homing;
    if (!m) return;
    const sp = Math.hypot(q.vx, q.vy) || 1;
    let ax = m.x;
    let ay = m.y;
    if (!lineOfSight(this.level, q.x, q.y, m.x, m.y)) {
      // around a corner: follow the walking path toward the target, two tiles ahead
      if (!q.seekFlow || q.seekFlowFor !== m.id || this.time - (q.seekFlowT ?? 0) > 0.25) {
        q.seekFlow = bfs(this.level, Math.floor(m.x), Math.floor(m.y), q.seekFlow);
        q.seekFlowT = this.time;
        q.seekFlowFor = m.id;
      }
      const f = q.seekFlow;
      let tx = Math.floor(q.x);
      let ty = Math.floor(q.y);
      if (f[idx(tx, ty)] === 65535 || f[idx(tx, ty)] > GUIDED_SEEK_R * 3) {
        q.homing = null; // unreachable or too far by path: fly on and look again
        return;
      }
      for (let k = 0; k < 2; k++) {
        const st = this.flowStep({ x: tx + 0.5, y: ty + 0.5 }, f);
        if (!st) break;
        tx += Math.round(st.x);
        ty += Math.round(st.y);
      }
      ax = tx + 0.5;
      ay = ty + 0.5;
    }
    const want = Math.atan2(ay - q.y, ax - q.x);
    const cur = Math.atan2(q.vy, q.vx);
    let diff = want - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    // a wall just ahead: turn harder so it curves into the room instead of hitting the wall
    const wallAhead = this.blocked(q.x + (q.vx / sp) * 0.9, q.y + (q.vy / sp) * 0.9, 0.05);
    const maxTurn = GUIDED_TURN * (wallAhead ? 2.2 : 1) * dt;
    const an = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
    q.vx = Math.cos(an) * sp;
    q.vy = Math.sin(an) * sp;
    q.range = Math.min(q.maxRange ?? q.range, Math.max(q.range, q.dist + 2));
  }
  /** v1.2.2: the monster a Guided Arrow locks onto: in sight of the arrow, within GUIDED_SEEK_R, ahead preferred. */
  private guidedAcquire(q: { x: number; y: number; vx: number; vy: number }): Monster | null {
    const sp = Math.hypot(q.vx, q.vy) || 1;
    let best: Monster | null = null;
    let bs = Infinity;
    for (const m of this.monsters) {
      if (m.state === "dead" || m.hidden) continue;
      const dx = m.x - q.x;
      const dy = m.y - q.y;
      const d = Math.hypot(dx, dy);
      if (d > GUIDED_SEEK_R || !lineOfSight(this.level, q.x, q.y, m.x, m.y)) continue;
      const cos = (dx * q.vx + dy * q.vy) / (d * sp || 1);
      const score = d * (1 + 0.6 * (1 - cos)); // a monster behind counts as up to 2.2× further
      if (score < bs) {
        bs = score;
        best = m;
      }
    }
    return best;
  }
  /** v1.2.2: Guided Arrow at release: the monster nearest the aim line (within 35°, in bow range), seen or not. */
  private guidedAim(ang: number): Monster | null {
    const p = this.player;
    const R = this.bowRange();
    let best: Monster | null = null;
    let bs = Infinity;
    for (const m of this.monsters) {
      if (m.state === "dead" || m.hidden) continue;
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > R || d < 0.01) continue;
      let off = Math.atan2(dy, dx) - ang;
      while (off > Math.PI) off -= Math.PI * 2;
      while (off < -Math.PI) off += Math.PI * 2;
      if (Math.abs(off) > GUIDED_AIM_CONE) continue;
      const score = d * (1 + 2 * Math.abs(off));
      if (score < bs) {
        bs = score;
        best = m;
      }
    }
    return best;
  }

  /** v1.0: the main ⚔ button: the chosen basic attack, or automatic (shoot with a bow, throw a throwing weapon, else attack). */
  mainBasic(): BasicId {
    const p = this.player;
    if (p.mainAtk && isBasic(p.mainAtk)) return p.mainAtk;
    if (isBow(p.equip.main)) return "basic_shoot";
    return "basic_attack"; // "attack" still throws a throwing weapon automatically, like before v1.0
  }
  /** v1.2: the skill on ⚔ (null when ⚔ holds a basic attack or Auto) */
  mainSkill(): string | null {
    const id = this.player.mainAtk;
    return id && !isBasic(id) ? id : null;
  }
  private mainAttack(d: Derived, fresh: boolean) {
    const p = this.player;
    const sk = this.mainSkill();
    if (sk) {
      // v1.2: a skill on ⚔ works like on a skill button. Attack skills repeat while held and, out of mana, fall
      // back to a normal attack (as on the skill buttons); buffs, warcries and helpers fire once per press, and a
      // held ⚔ then keeps attacking. If the skill can't be used (no mana, wrong weapon), ⚔ attacks normally.
      if (this.skillLevel(sk) <= 0) {
        p.mainAtk = null; // unlearned (gear with the +skill came off): back to Auto
      } else if (!ONCE_PER_PRESS.has(sk) || fresh) {
        this.castSlot = -1;
        if (this.castSkill(sk, d)) return;
      }
      this.autoAttack(d);
      return;
    }
    const id = p.mainAtk as BasicId | null;
    if (!id) {
      this.autoAttack(d);
      return;
    }
    if (!this.castBasic(id, d) && id !== "basic_attack") this.requestMelee(null, d, { melee: true });
  }
  /** Auto: shoot with a bow, throw a throwing weapon with a stack, else melee. */
  private autoAttack(d: Derived) {
    const p = this.player;
    if (isBow(p.equip.main) && this.usable("main")) this.castBasic("basic_shoot", d);
    else if (isBow(p.equip.main)) {
      this.unusableHint("main");
      this.requestMelee(null, d, { melee: true });
    } else this.requestMelee(null, d); // throws a throwing weapon with a stack, else melee (walks in if just short)
  }
  /** v1.0: basic attacks (no mana, no points). Returns false when it can't be used right now. */
  castBasic(id: BasicId, d: Derived): boolean {
    const p = this.player;
    if (id === "basic_shoot" || (id === "basic_attack" && isBow(p.equip.main) && this.usable("main"))) {
      if (!isBow(p.equip.main)) {
        this.hint("Needs a bow");
        return false;
      }
      if (!this.usable("main")) {
        this.unusableHint("main");
        return false;
      }
      if (!this.hasArrows()) {
        this.hint("No arrows: equip a quiver (refills in camp)");
        return false;
      }
      this.startShoot(null, d);
      return true;
    }
    if (id === "basic_throw") {
      const th = this.throwHands(null, d);
      if (!th) {
        const w = p.equip.main ?? p.equip.off;
        this.hint(isThrowing(w) ? `Out of ${BASE_BY_ID[w!.baseId].name}s (refill in camp)` : "Needs a throwing weapon");
        return false;
      }
      this.startThrow(null, th, d);
      return true;
    }
    this.requestMelee(null, d, { melee: true });
    return true;
  }
  /** v1.1: "You can't use your Long Bow: needs 40 Dexterity". */
  unusableHint(sl: EquipSlot) {
    const it = this.player.equip[sl];
    if (!it) return;
    const r = itemReqs(it);
    const st = this.stats();
    const need = st.str < r.str ? `${r.str} Strength` : st.dex < r.dex ? `${r.dex} Dexterity` : `level ${r.lvl}`;
    this.hint(`You can't use your ${itemName(it)}: needs ${need}`);
  }
  hasArrows(): boolean {
    const q = this.player.equip.off;
    return isQuiver(q) && (q!.qty ?? 0) > 0;
  }

  /** v1.43: center-to-center distance at which this swing would connect */
  meleeHitRange(m: Monster, d?: Derived): number {
    const reach = d ? this.longestReach(d) : this.weaponReach();
    return meleeHitDist(reach, m.def.radius, this.player.r);
  }
  /** v1.43: already close enough to land a melee swing */
  inMeleeHit(m: Monster, d?: Derived): boolean {
    return Math.hypot(m.x - this.player.x, m.y - this.player.y) <= this.meleeHitRange(m, d);
  }
  /** v1.43: max center-to-center distance we'll walk to land a melee swing (hit range + MELEE_CHASE) */
  meleeAcquireRange(m: Monster, d?: Derived): number {
    return this.meleeHitRange(m, d) + MELEE_CHASE;
  }
  /** nearest living monster in the walk-in window, with line of sight */
  private meleeAcquireTarget(d?: Derived): Monster | null {
    const p = this.player;
    // nearestMonster measures edge distance (hypot − radius); compare against reach + self r + chase
    const reach = d ? this.longestReach(d) : this.weaponReach();
    return this.nearestMonster(reach + p.r + MELEE_CHASE);
  }
  /** v1.43: start a melee swing now, or walk in if the target is just outside reach. Costs are held until the swing. */
  private requestMelee(skill: string | null, d: Derived, opts: { melee?: boolean; mana?: number; resource?: number } = {}) {
    const p = this.player;
    const melee = opts.melee ?? false;
    const mana = opts.mana ?? 0;
    const resource = opts.resource ?? 0;
    const th = melee || (skill && SPEAR_MELEE.has(skill)) ? null : this.throwHands(skill, d);
    if (th) {
      this.startThrow(skill, th, d);
      return "throw";
    }
    // v1.47: walk-in is decided by the skill's actual delivery on this cast, not its base melee list
    if (this.rangedDeliveryRange(skill) != null) {
      this.commitMelee(skill, d, melee, mana, resource);
      return "ranged";
    }
    const target = this.meleeAcquireTarget(d);
    if (target && !this.inMeleeHit(target, d)) {
      p.action = { type: "approach", skill, t: 0, dur: MELEE_CHASE_T, target, melee, mana, resource };
      p.moveTarget = null;
      const dx = target.x - p.x, dy = target.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      p.fx = dx / l;
      p.fy = dy / l;
      return "approach";
    }
    this.commitMelee(skill, d, melee, mana, resource);
    return "swing";
  }
  /** v1.61 Lunge: she has landed. Start the Jab swing and land its first hit on the lunge target this instant. */
  lungeStrike(t: Monster, d: Derived): boolean {
    const p = this.player;
    const dx = t.x - p.x, dy = t.y - p.y, l = Math.hypot(dx, dy) || 1;
    p.fx = dx / l;
    p.fy = dy / l;
    this.commitMelee("wl_jab", d, true, 0, 0);
    const sw = p.action;
    if (!sw || sw.type !== "swing" || sw.hitsDone > 0) return false;
    sw.target = t;
    sw.hitsDone = 1;
    this.bzCast = sw.bz;
    this.bzHitIdx = 0;
    this.hitLog.push({ hand: 0, skill: "wl_jab", t: this.time });
    WLG.wlMelee(this as unknown as WLG.WlHost, "wl_jab", t, d, 0);
    this.bzCast = undefined;
    return true;
  }
  /** Pay and start the swing (already in range, or just arrived). Does not re-enter approach. */
  private commitMelee(skill: string | null, d: Derived, melee: boolean, mana: number, resource: number) {
    const p = this.player;
    if (mana > 0 && p.mana < mana) { this.hint("Not enough mana"); return; }
    if (resource > 0 && (p.resource ?? 0) < resource) { this.hint(`Not enough ${this.resourceName()}`); return; }
    if (mana > 0) p.mana -= mana;
    if (resource > 0) p.resource = (p.resource ?? 0) - resource;
    this.startSwing(skill, d, melee);
    this.afterMeleeSwing(skill, d);
  }
  /** Buffs and Berserker hooks that used to run right after startSwing — only once the swing actually starts. */
  private afterMeleeSwing(skill: string | null, _d: Derived) {
    const p = this.player;
    const sw = p.action;
    if (skill === "concentrate" && sw && sw.type === "swing") {
      this.noteCast(skill, this.skillLevel(skill));
      p.buffs.conc = sw.dur + 0.3;
    }
    if (skill === "berserk") {
      this.noteCast(skill, this.skillLevel(skill));
      p.buffs.bers = BERSERK_DEF_T;
    }
    if ((skill === "bzk_bash" || skill === "bzk_cleave" || skill === "bzk_frenzy" || skill === "wl_jab" || skill === "wl_sweep") && sw && sw.type === "swing") {
      sw.bz = [];
    }
    const ranged = skill ? this.rangedDeliveryRange(skill) : null;
    if (ranged != null && sw && sw.type === "swing") {
      const t = this.nearestShotTarget(ranged); // v1.75
      if (t) {
        sw.target = t;
        const l = Math.hypot(t.x - p.x, t.y - p.y) || 1;
        p.fx = (t.x - p.x) / l;
        p.fy = (t.y - p.y) / l;
      }
    }
  }
  /**
   * v1.43: drop a walk-in when the player takes over (stick not aimed at the target), the target is gone, or a
   * different command comes in. Releasing the attack button does not cancel — a tap commits, like a D2 click.
   */
  private approachCancel(a: Extract<Action, { type: "approach" }>, input: FrameInput, freshAtk: boolean, freshSkills: boolean[]): boolean {
    const p = this.player;
    const m = a.target;
    if (m.state === "dead" || !this.monsters.includes(m)) return true;
    const dist = Math.hypot(m.x - p.x, m.y - p.y);
    if (dist > this.meleeAcquireRange(m) || !lineOfSight(this.level, p.x, p.y, m.x, m.y)) return true;
    if (a.t > MELEE_CHASE_T) return true;
    if (this.moveDir.active && input.mag >= APPROACH_STICK) {
      const l = dist || 1;
      const tx = (m.x - p.x) / l, ty = (m.y - p.y) / l;
      // still closing if the stick is aimed at the target; cancel only when they steer away or sideways
      if (this.moveDir.x * tx + this.moveDir.y * ty < 0.25) return true;
    }
    for (let i = 0; i < freshSkills.length; i++) {
      if (freshSkills[i] && p.slots[i] && p.slots[i] !== a.skill) return true;
    }
    if (freshAtk) {
      const onAtk = this.mainSkill() ?? this.mainBasic();
      const approachingBasic = !a.skill || isBasic(a.skill);
      const atkIsBasic = isBasic(onAtk);
      if (!(approachingBasic && atkIsBasic) && onAtk !== a.skill) return true;
    }
    return false;
  }
  private startSwing(skill: string | null, d: Derived, melee = false) {
    const p = this.player;
    const th = melee || (skill && SPEAR_MELEE.has(skill)) ? null : this.throwHands(skill, d);
    if (th) return this.startThrow(skill, th, d);
    const target = this.nearestMonster(this.weaponReach() + 1.45);
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      p.fx = dx / l;
      p.fy = dy / l;
    } else if (this.moveDir.active) {
      p.fx = this.moveDir.x;
      p.fy = this.moveDir.y;
    }
    let hands: number[];
    let dur: number;
    let hitAt: number[] | null = null;
    if (skill === "jab") {
      // three quick stabs
      hands = [0, 0, 0];
      dur = d.hands[0].speed * 1.2;
      hitAt = [0.25, 0.52, 0.8];
    } else if (skill === "impale") {
      hands = [0];
      dur = d.hands[0].speed * 1.5;
      hitAt = [0.62];
    } else if (skill === "bzk_hammer") {
      // v1.39 Hammer of the Ancients: a slow, heavy slam
      hands = [0];
      dur = d.hands[0].speed * 1.35;
      hitAt = [0.6];
    } else if (skill === "wl_jab" && this.modOn(skill, "wl_jab_flurry")) {
      // v1.58 Wildlance Flurry: four quick stabs
      hands = [0, 0, 0, 0];
      dur = d.hands[0].speed * 1.3;
      hitAt = [0.18, 0.38, 0.58, 0.8];
    } else if (skill === "wl_jab") {
      // a quick thrust
      hands = [0];
      dur = d.hands[0].speed * 0.85;
      hitAt = [0.45];
    } else if (skill === "wl_sweep" && this.modOn(skill, "wl_sweep_double")) {
      hands = [0, 0];
      dur = d.hands[0].speed * 1.2;
      hitAt = [0.35, 0.75];
    } else if (skill && (TWO_HIT.has(skill) || skill === "bzk_frenzy" || (skill === "bzk_cleave" && this.modOn(skill, "bzk_cleave_double")))) {
      // one hit with each weapon when dual wielding, otherwise two with the main hand (two-handers included)
      hands = d.dual ? [0, 1] : [0, 0];
      dur = ((d.hands[hands[0]].speed + d.hands[hands[1]].speed) / 2) * (skill === "frenzy" || skill === "bzk_frenzy" ? 0.9 : 1.05);
    } else {
      const h = d.dual ? p.nextHand % 2 : 0;
      hands = [h];
      dur = d.hands[h].speed;
      if (d.dual) p.nextHand = 1 - h;
    }
    dur = atkTime(dur, d.ias);
    p.action = { type: "swing", skill, t: 0, dur, hitAt: hitAt ?? (hands.length === 2 ? [0.32, 0.72] : [0.5]), hands, hitsDone: 0, target };
    p.moveTarget = null;
    if (skill === "bzk_hammer") {
      // v1.40: the spirit hammer appears over the spot the slam will hit and lands exactly on the swing's hit
      const r = BZ.HAMMER_R + (this.modOn(skill, "bzk_hammer_earth") ? BZ.earthbreakerR(this.modLevel(skill)) : 0);
      this.hammers.push({ x: p.x + p.fx * BZ.HAMMER_AHEAD, y: p.y + p.fy * BZ.HAMMER_AHEAD, px: p.x, py: p.y, t: 0, fall: hitAt![0] * dur, hitT: -1, r, seed: Math.random() * 1000 });
    }
    this.snd("swing", this.hitSfxCtx());
  }

  // ------------------------------------------------------------------ v1.0 bows and Amazon effects
  /**
   * v1.9.1: melee reach of a hand's weapon (the weapon type's `reach`, or unarmed). Skills that swing (Bash,
   * Frenzy, Double Swing, Jab, Fend, Whirlwind, …) all read this; a two-hander uses the main hand.
   */
  weaponReach(slot: EquipSlot | null = "main"): number {
    const it = slot && this.usable(slot) ? this.player.equip[slot] : undefined;
    return weaponReachOf(it?.baseId);
  }
  /** v1.9.1: reach of the weapon swinging in this derived hand (dual wield: each hand its own). */
  handReach(d: Derived, hand = 0): number {
    const sl = (d.hands[hand] ?? d.hands[0])?.slot ?? null;
    return this.weaponReach(sl);
  }
  /** v1.9.1: the longest reach of the weapons in use (Fend and Whirlwind hit all around). */
  longestReach(d: Derived): number {
    return Math.max(...d.hands.map((_, i) => this.handReach(d, i)));
  }

  private bowRange(): number {
    const it = this.player.equip.main;
    return (it && BASE_BY_ID[it.baseId].range) || 11;
  }
  /** Strafe: the monsters in range and in sight, nearest first. */
  strafeTargets(lvl: number): Monster[] {
    const p = this.player;
    const R = this.bowRange();
    const list = this.monsters
      .filter((m) => m.state !== "dead" && Math.hypot(m.x - p.x, m.y - p.y) < R && this.shotClear(p.x, p.y, m.x, m.y))
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    return list.slice(0, strafeArrows(lvl));
  }
  /** Draw and shoot (Strafe: one arrow per target in quick succession). */
  startShoot(skill: string | null, d: Derived) {
    const p = this.player;
    const h = d.hands[0];
    const amz = p.cls === "amazon" ? AMAZON_SPEED : 1;
    let dur = atkTime(h.speed, d.ias) / amz;
    let releaseAt = [BOW_RELEASE];
    let targets: Monster[] = [];
    let target: Monster | null = null;
    if (skill === "strafe") {
      const lvl = this.skillLevel("strafe");
      targets = this.strafeTargets(lvl);
      const n = strafeArrows(lvl);
      dur = atkTime(h.speed * strafeDur(n), d.ias) / amz;
      releaseAt = Array.from({ length: n }, (_, i) => 0.15 + (0.78 * i) / (n - 1));
      target = targets[0] ?? null;
    } else target = this.nearestShotTarget(this.bowRange()); // v1.75: only enemies an arrow can reach
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      p.fx = dx / l;
      p.fy = dy / l;
    } else if (this.moveDir.active) {
      p.fx = this.moveDir.x;
      p.fy = this.moveDir.y;
    }
    p.action = { type: "shoot", skill, t: 0, dur, releaseAt, done: 0, target, targets };
    p.moveTarget = null;
  }
  /** Let an arrow (or a fan of them) fly. */
  private releaseArrow(a: Extract<Action, { type: "shoot" }>, i: number) {
    const p = this.player;
    const q = p.equip.off;
    const free = a.skill === "magic_arrow";
    if (!free) {
      if (!isQuiver(q) || (q!.qty ?? 0) <= 0) return;
      q!.qty = (q!.qty ?? 0) - 1;
    }
    let t: Monster | null = a.skill === "strafe" && a.targets.length ? a.targets[i % a.targets.length] : a.target;
    if (t && t.state === "dead") t = a.skill === "strafe" ? a.targets.find((m) => m.state !== "dead") ?? null : null;
    // v1.75: the target slipped behind a wall since the draw began: aim at the nearest enemy an arrow can reach, else keep facing
    if (t && a.skill !== "guided_arrow" && !this.shotClear(p.x, p.y, t.x, t.y)) t = this.nearestShotTarget(this.bowRange());
    let ang = Math.atan2(p.fy, p.fx);
    if (t) {
      ang = Math.atan2(t.y - p.y, t.x - p.x);
      p.fx = Math.cos(ang);
      p.fy = Math.sin(ang);
    }
    const hand = this.handFor("main");
    const lvl = a.skill ? this.skillLevel(a.skill) : 0;
    const n = a.skill === "multiple_shot" ? multiShotArrows(lvl) : 1;
    const spread = n > 1 ? Math.min(1.1, 0.11 * (n - 1)) : 0;
    const elem: Elem | undefined =
      a.skill === "fire_arrow" || a.skill === "exploding_arrow" || a.skill === "immolation_arrow" ? "fire"
      : a.skill === "cold_arrow" || a.skill === "ice_arrow" || a.skill === "freezing_arrow" ? "cold"
      : undefined;
    for (let k = 0; k < n; k++) {
      const an = ang + (n > 1 ? -spread / 2 + (spread * k) / (n - 1) : 0);
      const sp = 17;
      this.projectiles.push({
        x: p.x + Math.cos(an) * 0.4, y: p.y + Math.sin(an) * 0.4, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, dist: 0, range: this.bowRange() + 1,
        hand, handIdx: 0, skill: a.skill, cls: a.skill === "magic_arrow" ? "magic_arrow" : "arrow", t: 0, kind: "arrow", elem, hits: [],
        homing: a.skill === "guided_arrow" ? t ?? this.guidedAim(an) : null,
        seek: a.skill === "guided_arrow",
        maxRange: a.skill === "guided_arrow" ? this.bowRange() * GUIDED_RANGE_MUL : undefined,
      });
    }
    this.hitLog.push({ hand: 0, skill: a.skill ?? "shoot", t: this.time });
    if (this.hitLog.length > 40) this.hitLog.shift();
    this.snd("shoot", `${this.sfxCtx}|player`);
    if (!free && q!.qty === 0) this.events.toast("Out of arrows: your quiver refills in camp");
    this.events.changed();
  }
  /** Average hit of a hand, for the elemental parts of Amazon skills (they scale with the weapon). */
  private avgHit(h: Hand) {
    return ((h.min + h.max) / 2) * (1 + h.dmgPct / 100);
  }
  /** v1.38: add class resource (Wizard Arcane) from a Basic hit; never past the bar's max, never for a class without a bar */
  gainResource(n: number) {
    if (!this.hasResourceBar() || !(n > 0)) return;
    this.player.resource = Math.min(this.resourceMax(), Math.max(0, (this.player.resource ?? 0) + n));
  }
  /** Elemental (non-weapon) damage: always hits; cold can slow or freeze. */
  elemHit(m: Monster, dmg: number, elem: Elem, o: { chill?: number; freeze?: number; quiet?: boolean; noLeech?: boolean; burn?: boolean; bleed?: boolean } = {}) {
    if (m.state === "dead") return;
    if (m.state === "idle") this.aggroPack(m);
    const n = Math.max(1, Math.round(dmg * this.takenMul(m, elem)));
    // v1.6.4 / v1.7.2: spells leech at SPELL_LEECH_PCT of gear leech, on the damage really dealt (no overkill), then drain
    if (!m.dummy && !o.noLeech) this.spellLeech(Math.min(n, Math.max(0, m.hp)), m);
    m.hp -= n;
    m.flash = 1;
    m.lastHurt = this.time;
    if (m.dummy) this.dummyHit(m, n);
    this.chillOrFreeze(m, o.chill, o.freeze);
    const col = o.burn ? "#ff6a18" : o.bleed ? "#e0283a" : ELEM_COLOR[elem];
    const size = o.burn ? 16 : o.bleed ? 14 : o.quiet ? 11 : 14;
    this.floatAt(m.x, m.y, `${n}`, col, size, o.burn ? 1.25 : 1);
    if (!o.quiet || o.burn) for (let i = 0; i < (o.burn ? 3 : 4); i++) this.spark(m.x, m.y, col, o.burn ? 2.2 : 2.5);
    if (m.hp <= 0) this.kill(m);
  }
  /** v1.3: freeze resistance (0..FREEZE_RES_CAP) of a monster on this floor; see freezeResFor */
  freezeRes(m: Monster): number {
    return freezeResFor(m.def.rank, m.elite, this.floor);
  }
  /**
   * v1.3: chill and freeze go through freeze resistance: a freeze lasts (1 − res) as long and a chill (1 − res/2);
   * after a freeze wears off the monster can't be frozen again for a moment (FREEZE_IMMUNE by tier), so nothing tougher
   * than a normal monster can be chain-frozen; act bosses are never hard-frozen, a freeze only chills them.
   */
  chillOrFreeze(m: Monster, chill?: number, freeze?: number) {
    const res = this.freezeRes(m);
    const tier = freezeTier(m.def.rank, m.elite);
    if (chill) m.chillT = Math.max(m.chillT ?? 0, chill * (1 - res / 2));
    if (!freeze) return;
    // normal monsters freeze as before (a new freeze can extend one); tougher ones only when not frozen and not in
    // their thaw window; act bosses never: for them, and during that window, the freeze only chills
    const can = tier === "normal" || (tier !== "final" && (m.frozenT ?? 0) <= 0 && (m.freezeImmuneUntil ?? -1) <= this.time);
    if (can) this.applyFreeze(m, freeze, res, tier);
    else m.chillT = Math.max(m.chillT ?? 0, (freeze + 1) * (1 - res / 2));
  }
  private applyFreeze(m: Monster, freeze: number, res: number, tier: FreezeTier) {
    const t = freeze * (1 - res);
    m.stunT = Math.max(m.stunT, t);
    m.frozenT = Math.max(m.frozenT ?? 0, t);
    m.chillT = Math.max(m.chillT ?? 0, t + 1);
    if (FREEZE_IMMUNE[tier] > 0) m.freezeImmuneUntil = this.time + t + FREEZE_IMMUNE[tier];
    if (m.state === "attack") m.state = "chase";
  }
  /** Fire/cold burst around a point (Exploding, Immolation, Freezing Arrow). */
  private burst(x: number, y: number, r: number, dmg: number, elem: Elem, o: { freeze?: number } = {}) {
    this.rings.push({ x, y, t: 0, life: 0.45, radius: r, color: elem === "cold" ? "rgba(150,210,255," : "rgba(255,140,50," });
    for (let k = 0; k < 18; k++) this.spark(x + rand(-r, r) * 0.6, y + rand(-r, r) * 0.6, ELEM_COLOR[elem], 3);
    for (const m of [...this.monsters]) if (m.state !== "dead" && Math.hypot(m.x - x, m.y - y) < r + m.def.radius) this.elemHit(m, dmg * rand(0.85, 1.15), elem, o);
    this.events.sound(elem === "cold" ? "chill" : "nova");
  }
  /** Chain or fan out lightning to nearby monsters (Lightning Strike, Lightning Fury). */
  private chain(from: Monster | { x: number; y: number }, count: number, dmg: number, radius: number, fan: boolean) {
    const hit = new Set<Monster>();
    if ("id" in from) hit.add(from);
    let cur = { x: from.x, y: from.y };
    for (let i = 0; i < count; i++) {
      let best: Monster | null = null;
      let bd = radius;
      const at = fan ? { x: from.x, y: from.y } : cur;
      for (const m of this.monsters) {
        if (m.state === "dead" || hit.has(m)) continue;
        const dd = Math.hypot(m.x - at.x, m.y - at.y);
        if (dd < bd) {
          bd = dd;
          best = m;
        }
      }
      if (!best) break;
      hit.add(best);
      this.zap(at.x, at.y, best.x, best.y);
      this.elemHit(best, dmg * rand(0.85, 1.15), "light");
      cur = { x: best.x, y: best.y };
    }
    this.events.sound("bolt");
  }
  private zap(x1: number, y1: number, x2: number, y2: number, bold = false) {
    const pts = [{ x: x1, y: y1 }];
    const n = Math.max(3, Math.round(Math.hypot(x2 - x1, y2 - y1) * 2));
    for (let i = 1; i < n; i++) pts.push({ x: x1 + ((x2 - x1) * i) / n + rand(-0.25, 0.25), y: y1 + ((y2 - y1) * i) / n + rand(-0.25, 0.25) });
    pts.push({ x: x2, y: y2 });
    this.zaps.push({ pts, t: 0, life: bold ? 0.7 : 0.55, bold });
  }
  /** Charged Strike: small bolts that wander outward. */
  private chargedBolts(x: number, y: number, n: number, hand: Hand, skill: string) {
    const base = Math.atan2(this.player.fy, this.player.fx);
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.55 + rand(-0.2, 0.2);
      this.projectiles.push({ x, y, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, dist: 0, range: 6, hand, handIdx: 0, skill, cls: "cbolt", t: 0, kind: "cbolt", elem: "light", hits: [] });
    }
  }
  private patchSeq = 0;
  private addPatch(x: number, y: number, r: number, life: number, dps: number, elem: Elem, extra?: number | { id?: number; chill?: number; slow?: number }) {
    const id = typeof extra === "number" ? extra : (extra?.id ?? ++this.patchSeq);
    const chill = typeof extra === "object" ? extra.chill : undefined;
    const slow = typeof extra === "object" ? extra.slow : undefined;
    this.patches.push({ x, y, r, t: 0, life, dps, elem, tick: 0, id, chill, slow });
  }
  /** v1.15: put poison on a monster (key < 0: a cloud refreshes its own entry; key > 0: a new cast stacks) */
  private poisonOn(m: Monster, key: number, dps: number, t: number) {
    if (m.state === "dead" || dps <= 0) return;
    const L = (m.poisons ??= []);
    const e = key < 0 ? L.find((x) => x.key === key) : undefined;
    if (e) { e.t = Math.max(e.t, t); e.dps = dps; } else L.push({ key, t, dps });
    if (L.length > POISON_STACKS) L.shift();
    m.poisonTick ??= POISON_TICK;
  }
  private poisonSeq = 0;
  private updatePoison(dt: number) {
    for (const m of this.monsters) {
      if (!m.poisons?.length || m.state === "dead") continue;
      m.poisonTick = (m.poisonTick ?? POISON_TICK) - dt;
      if (m.poisonTick > 0) continue;
      m.poisonTick += POISON_TICK;
      let dmg = 0;
      for (const e of m.poisons) { const step = Math.min(POISON_TICK, e.t); dmg += e.dps * step; e.t -= POISON_TICK; }
      m.poisons = m.poisons.filter((e) => e.t > 0);
      if (dmg >= 1) this.elemHit(m, dmg, "poison", { quiet: true });
    }
  }
  // ------------------------------------------------------------------ v1.39 shared monster effects
  /**
   * v1.39: stun through the shared crowd-control resist (the same tiers and windows as a freeze): normal monsters
   * take the full stun; champions, uniques and level bosses take it shortened by their freeze resistance and then
   * can't be stunned again for a moment; act bosses are never stunned. Returns the seconds applied.
   */
  applyStun(m: Monster, t: number): number {
    if (m.state === "dead" || !(t > 0)) return 0;
    const tier = freezeTier(m.def.rank, m.elite);
    if (tier === "final") return 0;
    let tt = t;
    if (tier !== "normal") {
      if ((m.stunImmuneUntil ?? -1) > this.time) return 0;
      tt = t * (1 - this.freezeRes(m));
      m.stunImmuneUntil = this.time + tt + FREEZE_IMMUNE[tier];
    }
    m.stunT = Math.max(m.stunT, tt);
    if (m.state === "idle") this.aggroPack(m);
    if (m.state === "attack") {
      m.state = "chase";
      m.atkT = Math.max(m.atkT, 0.4);
    }
    return tt;
  }
  /** v1.39: how much of a pull or shove a monster takes: all (normal), less by freeze resistance (elites, level bosses), none (act bosses) */
  ccShare(m: Monster): number {
    const tier = freezeTier(m.def.rank, m.elite);
    return tier === "final" ? 0 : tier === "normal" ? 1 : 1 - this.freezeRes(m);
  }
  /** v1.39: drag a monster toward (x, y), stopping at its edge. Returns the distance it will slide. */
  applyPull(m: Monster, x: number, y: number, share = 1): number {
    if (m.state === "dead" || m.dummy) return 0;
    const dx = x - m.x;
    const dy = y - m.y;
    const dist = Math.hypot(dx, dy);
    const want = Math.max(0, dist - (m.def.radius + this.player.r + 0.15)) * share * this.ccShare(m);
    if (want <= 0.01) return 0;
    // knockback speed decays as e^(−9t), so a start speed of 9·d slides d
    m.kx = (dx / dist) * want * 9;
    m.ky = (dy / dist) * want * 9;
    if (m.state === "idle") this.aggroPack(m);
    return want;
  }
  /** v1.39: shove a monster away from (x, y); bosses barely move (the same rank rule as a weapon knockback) and elites resist */
  applyKnock(m: Monster, x: number, y: number, power: number): number {
    if (m.state === "dead" || power <= 0) return 0;
    const dx = m.x - x;
    const dy = m.y - y;
    const l = Math.hypot(dx, dy) || 1;
    const k = power * (m.def.rank === "final" ? 0.12 : m.def.rank === "boss" ? 0.3 : 1) * (m.def.rank === "normal" ? 1 - this.freezeRes(m) : 1);
    m.kx += (dx / l) * k;
    m.ky += (dy / l) * k;
    if (m.state === "attack" && k > 3) m.state = "chase";
    return k;
  }
  /**
   * v1.39: a bleed on a monster (physical damage over time). Shared, like applyBurn: one status, the stronger rate
   * is kept and the timer refreshed. Bleeds never build Fury or Arcane and never leech.
   */
  applyBleed(m: Monster, dps: number, t = BZ.BLEED_T) {
    if (m.state === "dead" || !(dps > 0)) return;
    const cur = m.bleed;
    if (cur && cur.t > 0) {
      cur.t = Math.max(cur.t, t);
      cur.dps = Math.max(cur.dps, dps);
    } else m.bleed = { t, dps };
    m.bleedTick ??= BURN_TICK;
  }
  private updateBleed(dt: number) {
    for (const m of this.monsters) {
      if (!m.bleed) continue;
      if (m.bleed.t <= 0 || m.state === "dead") {
        m.bleed = undefined;
        m.bleedCarry = undefined;
        continue;
      }
      m.bleedTick = (m.bleedTick ?? BURN_TICK) - dt;
      if (m.bleedTick > 0) continue;
      m.bleedTick += BURN_TICK;
      const step = Math.min(BURN_TICK, m.bleed.t);
      m.bleed.t -= BURN_TICK;
      m.bleedCarry = (m.bleedCarry ?? 0) + m.bleed.dps * step;
      const n = Math.floor(m.bleedCarry);
      if (n >= 1) {
        m.bleedCarry -= n;
        this.elemHit(m, n, "phys", { noLeech: true, bleed: true });
      }
      if ((m.state as string) !== "dead" && m.bleed && m.bleed.t <= 0) {
        if ((m.bleedCarry ?? 0) >= 0.5) this.elemHit(m, Math.max(1, Math.round(m.bleedCarry!)), "phys", { noLeech: true, bleed: true });
        m.bleed = undefined;
        m.bleedCarry = undefined;
      }
    }
  }

  // ------------------------------------------------------------------ v1.39 class resource on hit (shared)
  /** v1.39: the class resource config (Wizard Arcane, Berserker Fury), or null for a mana class */
  resourceDef(): ClassResourceDef | null {
    return CLASS_DEF[this.player.cls]?.resource ?? null;
  }
  /** v1.39: everything that scales resource gains (Fury Surge ×1.5 while War Shout is up) */
  resourceGainMul(): number {
    const b = this.player.bz;
    const wl = this.player.wl ? WLG.wlGainMul(this as unknown as WLG.WlHost) : 1;
    return (b && b.shout > 0 && this.modOn("bzk_war_shout", "bzk_shout_surge") ? BZ.FURY_SURGE_MUL : 1) * wl;
  }
  /** v1.39: a Basic cast hit `m`: the n-th distinct enemy of that cast adds its share of the class resource */
  resourceOnHit(list: number[] | undefined, m: Monster, basicMul = 1) {
    const cfg = this.resourceDef();
    if (!list || !cfg || list.includes(m.id)) return;
    list.push(m.id);
    this.gainResource(resourceHitGain(cfg, list.length, this.resourceGainMul() * basicMul));
  }

  // ------------------------------------------------------------------ v1.39 Berserker
  private bzState(): BzBuffs {
    return (this.player.bz ??= { shout: 0, iron: 0, wrath: 0, leap2: 0 });
  }
  /** the hit list of the Basic swing being resolved (set by runAction) */
  private bzCast: number[] | undefined;
  /** which hit of the swing is resolving (0 = first) */
  private bzHitIdx = 0;
  /** Berserker ground effects (Earthquake, Chain Blades) */
  bzZones: BzZone[] = [];
  /** v1.58 Wildlance strikes and ground effects (see wlGame.ts) */
  wlFx: WLG.WlFx[] = [];
  /** v1.77: while set, the camera stays on this point instead of following the hero (a zip); cleared when it ends */
  camLock: { x: number; y: number } | null = null;
  /** v1.58: tap the element gem (any class with stances; only the Wildlance today) */
  cycleStance(): string {
    return WLG.cycleStance(this as unknown as WLG.WlHost);
  }
  /** v1.58: the stance in use, or null for a class without stances */
  stance(): string | null {
    return this.player.cls === "wildlance" ? WLG.stanceOf(this as unknown as WLG.WlHost) : null;
  }
  /** damage multiplier from the Berserker's own buffs (War Shout, Unbridled Wrath); 1 for every other class */
  bzOutMul(): number {
    const b = this.player.bz;
    if (!b) return 1;
    let k = 1;
    if (b.shout > 0) k *= 1 + (BZ.shoutPct(this.buffLevel("bzk_war_shout") || this.skillLevel("bzk_war_shout") || 1) + (this.modOn("bzk_war_shout", "bzk_shout_rally") ? BZ.rallyPct(this.modLevel("bzk_war_shout")) : 0)) / 100;
    if (b.wrath > 0) k *= 1 + (BZ.wrathDmg(this.buffLevel("bzk_wrath") || this.skillLevel("bzk_wrath") || 1) + (this.modOn("bzk_wrath", "bzk_wrath_rage") ? BZ.ragePct(this.modLevel("bzk_wrath")) : 0)) / 100;
    return k;
  }
  /** Iron Skin: extra defense % and all-resist while it lasts */
  bzDefense(): { def: number; res: number } {
    const b = this.player.bz;
    if (!b || !(b.iron > 0)) return { def: 0, res: 0 };
    const l = this.buffLevel("bzk_iron_skin") || this.skillLevel("bzk_iron_skin") || 1;
    const hard = this.modOn("bzk_iron_skin", "bzk_iron_hard") ? this.modLevel("bzk_iron_skin") : 0;
    return { def: BZ.ironDef(l) + (hard ? BZ.hardenedDef(hard) : 0), res: BZ.ironRes(l) + (hard ? BZ.hardenedRes(hard) : 0) };
  }
  /** a hit landed on the Berserker: Unyielding, Unstoppable, Spiked Skin. Returns the damage that reaches life. */
  private bzOnHurt(dmg: number, how: "melee" | "missile" | "area", from: Monster | undefined, d: Derived): number {
    const p = this.player;
    const b = p.bz;
    if (!b) return dmg;
    if (b.iron > 0 && this.modOn("bzk_iron_skin", "bzk_iron_unyield") && dmg > d.maxHp * BZ.UNYIELDING_OVER) dmg *= 1 - BZ.unyieldingPct(this.modLevel("bzk_iron_skin")) / 100;
    if (b.wrath > 0 && this.modOn("bzk_wrath", "bzk_wrath_unstop")) {
      dmg *= 1 - BZ.unstoppablePct(this.modLevel("bzk_wrath")) / 100;
      p.chillT = 0;
    }
    if (b.iron > 0 && how === "melee" && from && from.state !== "dead" && this.modOn("bzk_iron_skin", "bzk_iron_spiked")) {
      const back = dmg * (BZ.spikedPct(this.modLevel("bzk_iron_skin")) / 100);
      if (back >= 1) this.elemHit(from, back, "phys", { noLeech: true, quiet: true });
    }
    return Math.max(1, Math.round(dmg));
  }
  /** the Berserker's skills: Basics swing (Fury on hit), Combat spends Fury, Utility is free, Ultimates cool down */
  private castBerserker(id: string, s: SkillDef, lvl: number, d: Derived): boolean {
    const p = this.player;
    if ((this.sorcCd[id] ?? 0) > this.time) return false; // on cooldown: quietly wait (holding the button recasts when ready)
    const b = this.bzState();
    const free = id === "bzk_leap" && b.leap2 > 0;
    const cost = free ? 0 : s.resCost?.(lvl) ?? 0;
    if (cost > 0 && (p.resource ?? 0) < cost) {
      this.floatAt(p.x, p.y, `Not enough ${this.resourceName()}`, this.resourceColor(), 13);
      this.events.sound("nomana");
      return false;
    }
    const pay = () => {
      if (cost > 0) p.resource = Math.max(0, Math.min(this.resourceMax(), (p.resource ?? 0) - cost));
    };
    const cool = () => {
      if (s.cool) startCooldown(this, id, s.cool);
    };
    switch (id) {
      case "bzk_bash":
      case "bzk_cleave":
        this.requestMelee(id, d, { melee: true });
        return true;
      case "bzk_frenzy":
        this.requestMelee(id, d, { melee: true });
        return true;
      case "bzk_hammer":
        this.requestMelee(id, d, { melee: true, resource: cost });
        return true;
      case "bzk_whirlwind": {
        pay();
        const dir = this.moveDir.active ? this.moveDir : { x: p.fx, y: p.fy };
        const extra = this.modOn(id, "bzk_ww_endless") ? BZ.endlessDur(this.modLevel(id)) : 0;
        p.action = { type: "whirl", t: 0, dur: BZ.BZ_WW_DUR + extra, dx: dir.x, dy: dir.y, tick: 0, hand: 0, spin: Math.atan2(p.fy, p.fx), skill: id };
        p.moveTarget = null;
        this.events.sound("swing");
        return true;
      }
      case "bzk_leap": {
        let tx = p.x;
        let ty = p.y;
        let target: Monster | null = null;
        const ray = (dx: number, dy: number, range: number) => {
          for (let t = 0; t <= range; t += 0.1) {
            const nx = p.x + dx * t;
            const ny = p.y + dy * t;
            if (this.blocked(nx, ny, p.r)) break;
            tx = nx;
            ty = ny;
          }
          p.fx = dx;
          p.fy = dy;
        };
        if (this.moveDir.active) ray(this.moveDir.x, this.moveDir.y, BZ.LEAP_RANGE); // in or out: where the stick points
        else {
          target = this.nearestMonster(BZ.LEAP_RANGE + 1);
          if (target) {
            const dx = target.x - p.x;
            const dy = target.y - p.y;
            const l = Math.hypot(dx, dy) || 1;
            ray(dx / l, dy / l, Math.max(0, l - (target.def.radius + p.r + 0.2)));
          } else ray(p.fx, p.fy, BZ.LEAP_RANGE * 0.6);
        }
        pay();
        if (free) b.leap2 = 0;
        p.action = { type: "leap", skill: id, t: 0, dur: atkTime(BZ.LEAP_DUR, d.ias), fx: p.x, fy: p.y, tx, ty, target, free };
        p.moveTarget = null;
        this.events.sound("leap");
        return true;
      }
      case "bzk_war_shout": {
        const l = this.noteCast(id, lvl);
        b.shout = BZ.shoutDur(l) + (this.modOn(id, "bzk_shout_surge") ? BZ.surgeExtra(this.modLevel(id)) : 0);
        b.demorT = 0;
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.6, radius: 4, color: "rgba(255,110,60," });
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.floatAt(p.x, p.y, this.modOn(id, "bzk_shout_surge") ? "Fury Surge!" : `Damage +${BZ.shoutPct(l)}%`, "#ff9a5a", 14);
        this.events.sound("shout");
        this.events.changed();
        return true;
      }
      case "bzk_iron_skin": {
        const l = this.noteCast(id, lvl);
        b.iron = BZ.ironDur(l);
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.5, radius: 1.6, color: "rgba(200,200,215," });
        for (let i = 0; i < 12; i++) this.spark(p.x, p.y, "#c8ccd8", 2.4);
        p.action = { type: "cry", t: 0, dur: 0.35 };
        this.events.sound("shout");
        this.events.changed();
        return true;
      }
      case "bzk_stomp": {
        cool();
        this.bzStomp(lvl, d);
        p.action = { type: "cry", t: 0, dur: atkTime(0.35, d.ias) };
        return true;
      }
      case "bzk_quake": {
        cool();
        const r = BZ.QUAKE_R + (this.modOn(id, "bzk_quake_fissure") ? BZ.fissuresR(this.modLevel(id)) : 0);
        this.bzZones.push({ k: "quake", x: p.x, y: p.y, t: 0, life: BZ.QUAKE_DUR, tick: 0, lvl, pulses: 0 });
        spawnQuake(this.gfx, p.x, p.y, r);
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.events.sound("land");
        this.events.shake(6);
        return true;
      }
      case "bzk_wrath": {
        cool();
        const l = this.noteCast(id, lvl);
        b.wrath = BZ.wrathDur(l);
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.7, radius: 2.4, color: "rgba(255,80,20,", full: true });
        for (let i = 0; i < 24; i++) this.spark(p.x, p.y, i % 2 ? "#ff5a18" : "#ffd36a", 3.5);
        this.floatAt(p.x, p.y, "Unbridled Wrath!", "#ff6a28", 16);
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.events.sound("howl");
        this.events.shake(5);
        this.events.changed();
        return true;
      }
      case "bzk_chains": {
        cool();
        const n = BZ.CHAINS_BLADES + (this.modOn(id, "bzk_chains_more") ? 1 : 0);
        const blades = Array.from({ length: n }, (_, i) => ({ a: (i / n) * Math.PI * 2, r: 0 }));
        this.bzZones.push({ k: "chains", x: p.x, y: p.y, t: 0, life: BZ.CHAINS_DUR, tick: 0, lvl, pulses: 0, blades, hitAt: {} });
        p.action = { type: "cry", t: 0, dur: 0.3 };
        this.events.sound("swing");
        return true;
      }
    }
    return false;
  }
  /** a Berserker melee swing landed its hit (`idx`: which hit of the swing) */
  private bzMelee(skill: string, target: Monster | null, d: Derived, hand: number) {
    const p = this.player;
    const lvl = this.skillLevel(skill) || 1;
    const h = d.hands[hand] ?? d.hands[0];
    const list = this.bzCast;
    const alive = (m: Monster) => m.state !== "dead";
    const around = (c: { x: number; y: number }, r: number, skip?: Monster) => this.monsters.filter((m) => alive(m) && m !== skip && Math.hypot(m.x - c.x, m.y - c.y) < r + m.def.radius);
    if (skill === "bzk_bash") {
      if (!target) return;
      const mul = this.modOn(skill, "bzk_bash_crush") ? BZ.crushingMul(this.modLevel(skill)) : 1;
      if (!this.playerHit(target, h, { dmgPct: BZ.bzBashDmg(lvl), arPct: BZ.bzBashAR(lvl), knock: BZ.BZ_BASH_KNOCK, mult: mul })) return;
      this.resourceOnHit(list, target, BZ.BASH_FURY_MUL);
      if (this.modOn(skill, "bzk_bash_concuss")) this.applyStun(target, BZ.concussionStun(this.modLevel(skill)));
      if (this.modOn(skill, "bzk_bash_shock")) {
        const share = BZ.shockwavePct(this.modLevel(skill)) / 100;
        this.rings.push({ x: target.x, y: target.y, t: 0, life: 0.35, radius: BZ.SHOCKWAVE_R, color: "rgba(255,170,90," });
        for (const m of around(target, BZ.SHOCKWAVE_R, target)) if (this.playerHit(m, h, { dmgPct: BZ.bzBashDmg(lvl), mult: mul * share, sure: true, knock: 2 })) this.resourceOnHit(list, m, BZ.BASH_FURY_MUL);
      }
      return;
    }
    if (skill === "bzk_frenzy") {
      const ml = this.modLevel(skill);
      if (this.modOn(skill, "bzk_frenzy_throw")) {
        this.bzThrow(target, d, hand, list, BZ.throwFrenzyMul(ml));
        return;
      }
      if (!target) return;
      const savage = this.modOn(skill, "bzk_frenzy_savage") ? 1 + (p.frenzy.stacks * BZ.savagePct(ml)) / 100 : 1;
      if (!this.playerHit(target, h, { dmgPct: BZ.bzFrenzyDmg(lvl), arPct: BZ.bzFrenzyAR(lvl), knock: 1, mult: savage })) return;
      this.bzFrenzyStack();
      this.resourceOnHit(list, target);
      if (this.modOn(skill, "bzk_frenzy_wide")) {
        const share = BZ.widePct(ml) / 100;
        for (const m of around(target, BZ.WIDE_R, target)) if (this.playerHit(m, h, { dmgPct: BZ.bzFrenzyDmg(lvl), mult: savage * share, sure: true, knock: 1 })) this.resourceOnHit(list, m);
      }
      return;
    }
    if (skill === "bzk_cleave") {
      const ml = this.modLevel(skill);
      const circle = this.modOn(skill, "bzk_cleave_circle");
      const reach = this.handReach(d, hand) + (circle ? BZ.fullCircleReach(ml) : 0.3);
      const second = this.bzHitIdx > 0 && this.modOn(skill, "bzk_cleave_double");
      const mult = second ? BZ.doubleCleavePct(ml) / 100 : 1;
      const hits = this.monsters.filter((m) => {
        if (!alive(m)) return false;
        const dx = m.x - p.x;
        const dy = m.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > meleeHitDist(reach, m.def.radius, p.r)) return false;
        return circle || (dx * p.fx + dy * p.fy) / (dist || 1) > -0.1 || dist < m.def.radius + p.r + 0.1;
      });
      this.bzArc(reach, circle);
      for (const m of hits) {
        if (!this.playerHit(m, h, { dmgPct: BZ.bzCleaveDmg(lvl), arPct: BZ.bzCleaveAR(lvl), knock: 2, mult })) continue;
        this.resourceOnHit(list, m);
        if (this.modOn(skill, "bzk_cleave_bleed")) this.applyBleed(m, (this.lastHitDmg * BZ.bleedCleavePct(ml)) / 100 / BZ.BLEED_T);
      }
      return;
    }
    if (skill === "bzk_hammer") {
      const ml = this.modLevel(skill);
      const earth = this.modOn(skill, "bzk_hammer_earth");
      const r = BZ.HAMMER_R + (earth ? BZ.earthbreakerR(ml) : 0);
      const mult = earth ? BZ.earthbreakerMul(ml) : 1;
      const c = { x: p.x + p.fx * BZ.HAMMER_AHEAD, y: p.y + p.fy * BZ.HAMMER_AHEAD };
      this.rings.push({ x: c.x, y: c.y, t: 0, life: 0.45, radius: r, color: "rgba(255,150,60,", full: true });
      this.rings.push({ x: c.x, y: c.y, t: 0, life: 0.6, radius: r * 1.5, color: "rgba(255,220,150," });
      for (let i = 0; i < 26; i++) this.spark(c.x + rand(-r, r) * 0.5, c.y + rand(-r, r) * 0.5, i % 3 === 0 ? "#ffd27a" : i % 2 ? "#8a6a4a" : "#ff8a3a", 3.4);
      // v1.40: the spirit hammer lands here (one is made at the cast; make one now if it is missing)
      const sh = [...this.hammers].reverse().find((q) => q.hitT < 0);
      if (sh) Object.assign(sh, { x: c.x, y: c.y, r, hitT: sh.t });
      else this.hammers.push({ x: c.x, y: c.y, px: this.player.x, py: this.player.y, t: 0.3, fall: 0.3, hitT: 0.3, r, seed: Math.random() * 1000 });
      this.events.shake(10);
      this.events.sound("land");
      for (const m of around(c, r)) {
        if (!this.playerHit(m, h, { dmgPct: BZ.hammerDmg(lvl), arPct: 50, knock: 3, mult, vsElite: BZ.hammerVsElite() })) continue;
        if (this.modOn(skill, "bzk_hammer_stagger")) this.applyStun(m, BZ.staggerStun(ml));
      }
      if (this.modOn(skill, "bzk_hammer_after")) {
        const share = BZ.aftershockPct(ml) / 100;
        for (let s2 = 0.6; s2 <= BZ.AFTERSHOCK_LEN; s2 += 0.6) this.spark(c.x + p.fx * s2, c.y + p.fy * s2, "#ff9a4a", 2.5);
        for (const m of this.monsters) {
          if (!alive(m)) continue;
          const ox = m.x - c.x;
          const oy = m.y - c.y;
          const along = ox * p.fx + oy * p.fy;
          const side = Math.abs(ox * p.fy - oy * p.fx);
          if (along > 0 && along <= BZ.AFTERSHOCK_LEN && side < 0.6 + m.def.radius) this.playerHit(m, h, { dmgPct: BZ.hammerDmg(lvl), mult: mult * share, vsElite: BZ.hammerVsElite(), sure: true, knock: 1.5 });
        }
      }
    }
  }
  /** shared Frenzy stacks (the same stacks the classic Frenzy uses) */
  private bzFrenzyStack() {
    const p = this.player;
    p.frenzy.stacks = Math.min(FRENZY_MAX_STACKS, p.frenzy.stacks + 1);
    p.frenzy.t = FRENZY_HOLD;
    p.frenzy.decay = 0;
    this.noteCast("bzk_frenzy");
  }
  /** a quick arc of sparks in front (or all around) for Cleave */
  private bzArc(reach: number, circle: boolean) {
    const p = this.player;
    const base = Math.atan2(p.fy, p.fx);
    const n = circle ? 16 : 8;
    for (let i = 0; i < n; i++) {
      const a = circle ? (i / n) * Math.PI * 2 : base + (i / (n - 1) - 0.5) * 2.2;
      this.spark(p.x + Math.cos(a) * reach * 0.9, p.y + Math.sin(a) * reach * 0.9, i % 2 ? "#ffd0a0" : "#ff6a3a", 2);
    }
  }
  /** Throwing Frenzy: throw the weapon in this hand (any weapon) at the target; it is back in your hand at once */
  private bzThrow(target: Monster | null, d: Derived, hand: number, list: number[] | undefined, mul: number) {
    const p = this.player;
    let t = target && target.state !== "dead" ? target : null;
    if (!t || !this.shotClear(p.x, p.y, t.x, t.y)) t = this.nearestShotTarget(BZ.THROW_RANGE); // v1.75
    let ax = p.fx;
    let ay = p.fy;
    if (t) {
      const l = Math.hypot(t.x - p.x, t.y - p.y) || 1;
      ax = (t.x - p.x) / l;
      ay = (t.y - p.y) / l;
    }
    const h = d.hands[hand] ?? d.hands[0];
    const it = h.slot ? p.equip[h.slot] : undefined;
    this.projectiles.push({
      x: p.x + ax * 0.4, y: p.y + ay * 0.4, vx: ax * 14, vy: ay * 14, dist: 0, range: BZ.THROW_RANGE + 0.5,
      hand: h, handIdx: hand, skill: "bzk_frenzy", cls: it?.baseId ?? "throwing_knife", t: 0, kind: "weapon", hits: [], trail: 0, bz: list, bzMul: mul,
    });
    this.hitLog.push({ hand, skill: "bzk_frenzy", t: this.time });
  }
  /** a Throwing Frenzy weapon hit a monster (it stops there) */
  private bzProjHit(q: Projectile, m: Monster) {
    const lvl = this.skillLevel("bzk_frenzy") || 1;
    const ml = this.modLevel("bzk_frenzy");
    const savage = this.modOn("bzk_frenzy", "bzk_frenzy_savage") ? 1 + (this.player.frenzy.stacks * BZ.savagePct(ml)) / 100 : 1;
    if (!this.playerHit(m, q.hand, { dmgPct: BZ.bzFrenzyDmg(lvl), arPct: BZ.bzFrenzyAR(lvl), knock: 1, mult: (q.bzMul ?? 1) * savage })) return;
    this.bzFrenzyStack();
    this.resourceOnHit(q.bz, m);
  }
  /** one Berserker Whirlwind tick */
  private bzWhirlTick(a: Extract<Action, { type: "whirl" }>, d: Derived) {
    const p = this.player;
    const id = a.skill!;
    const lvl = this.skillLevel(id) || 1;
    const ml = this.modLevel(id);
    const h = d.hands[a.hand % d.hands.length] ?? d.hands[0];
    a.hand++;
    const mult = this.modOn(id, "bzk_ww_endless") ? BZ.endlessMul(ml) : 1;
    let any = false;
    for (const m of [...this.monsters]) {
      if (m.state === "dead" || Math.hypot(m.x - p.x, m.y - p.y) > meleeHitDist(this.longestReach(d), m.def.radius, p.r)) continue;
      this.playerHit(m, h, { dmgPct: BZ.bzWwDmg(lvl), arPct: wwAR(lvl), knock: 1.2, mult });
      any = true;
    }
    if (this.modOn(id, "bzk_ww_vortex")) {
      const R = BZ.vortexReach(ml);
      for (const m of this.monsters) if (m.state !== "dead" && Math.hypot(m.x - p.x, m.y - p.y) < R) this.applyPull(m, p.x, p.y, 0.5);
    }
    if (this.modOn(id, "bzk_ww_dust")) {
      const near = this.monsters.filter((m) => m.state !== "dead" && Math.hypot(m.x - p.x, m.y - p.y) < BZ.DUST_R);
      if (near.length) {
        const m = near[Math.floor(Math.random() * near.length)];
        this.zaps.push({ pts: [{ x: p.x, y: p.y }, { x: (p.x + m.x) / 2 + rand(-0.4, 0.4), y: (p.y + m.y) / 2 + rand(-0.4, 0.4) }, { x: m.x, y: m.y }], t: 0, life: 0.35, tint: "dust" });
        this.playerHit(m, h, { dmgPct: BZ.bzWwDmg(lvl), mult: (mult * BZ.dustPct(ml)) / 100, sure: true, knock: 1 });
      }
    }
    if (!any) this.events.sound("swing");
  }
  /** Leap Attack lands: one big hit in a small area (no stun), Pull, the Second Leap window */
  private bzLand(a: Extract<Action, { type: "leap" }>, d: Derived) {
    const p = this.player;
    const id = a.skill;
    const lvl = this.skillLevel(id) || 1;
    const ml = this.modLevel(id);
    const heavy = this.modOn(id, "bzk_leap_heavy");
    const r = BZ.LEAP_R + (heavy ? BZ.heavyR(ml) : 0);
    const mult = heavy ? BZ.heavyMul(ml) : 1;
    this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.45, radius: r, color: "rgba(255,140,60,", full: true });
    for (let i = 0; i < 16; i++) this.spark(p.x, p.y, i % 2 ? "#8a7a62" : "#ff7a3a", 2.8);
    if (this.modOn(id, "bzk_leap_pull")) {
      const R = BZ.pullReach(ml);
      this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.5, radius: R, color: "rgba(255,90,50," });
      for (const m of this.monsters) if (m.state !== "dead" && Math.hypot(m.x - p.x, m.y - p.y) < R) this.applyPull(m, p.x, p.y);
    }
    const h = d.hands[0];
    for (const m of [...this.monsters]) {
      if (m.state === "dead" || Math.hypot(m.x - p.x, m.y - p.y) > r + m.def.radius) continue;
      this.playerHit(m, h, { dmgPct: BZ.bzLeapDmg(lvl), arPct: 100, knock: 3, mult });
    }
    if (!a.free && this.modOn(id, "bzk_leap_second")) {
      this.bzState().leap2 = BZ.secondLeapWindow(ml);
      this.floatAt(p.x, p.y - 0.3, "Leap again!", "#ffb070", 12);
    }
  }
  /** Ground Stomp: low damage and a long stun all around (bosses and elites resist). v1.42: Pull drags nearby enemies in (shared applyPull). If Shockwave were also on, pull first, then the knock shove. */
  private bzStomp(lvl: number, d: Derived) {
    const p = this.player;
    const id = "bzk_stomp";
    const ml = this.modLevel(id);
    const stun = BZ.stompStun(lvl) + (this.modOn(id, "bzk_stomp_quake") ? BZ.quakeStunExtra(ml) : 0);
    spawnStomp(this.gfx, p.x, p.y, BZ.STOMP_R, this.modOn(id, "bzk_stomp_pull") ? BZ.stompPullReach(ml) : 0, this.modOn(id, "bzk_stomp_shock"));
    this.events.shake(6);
    this.events.sound("land");
    // v1.42: Pull first (so a knock shove, if both were on, still happens after the inward drag)
    if (this.modOn(id, "bzk_stomp_pull")) {
      const R = BZ.stompPullReach(ml);
      this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.5, radius: R, color: "rgba(255,90,50," });
      for (const m of this.monsters) if (m.state !== "dead" && Math.hypot(m.x - p.x, m.y - p.y) < R) this.applyPull(m, p.x, p.y);
    }
    for (const m of [...this.monsters]) {
      if (m.state === "dead" || Math.hypot(m.x - p.x, m.y - p.y) > BZ.STOMP_R + m.def.radius) continue;
      this.playerHit(m, d.hands[0], { dmgPct: BZ.stompDmg(lvl), sure: true });
      if ((m.state as string) === "dead") continue;
      this.applyStun(m, stun);
      if (this.modOn(id, "bzk_stomp_shock")) this.applyKnock(m, p.x, p.y, BZ.STOMP_KNOCK);
    }
  }
  /** Berserker timers, Demoralizing Roar, Earthquake and Chain Blades */
  private updateBerserker(dt: number, d: Derived) {
    const p = this.player;
    const b = p.bz;
    if (b) {
      const was = b.shout > 0 || b.iron > 0 || b.wrath > 0 || b.leap2 > 0;
      b.shout = Math.max(0, b.shout - dt);
      b.iron = Math.max(0, b.iron - dt);
      b.wrath = Math.max(0, b.wrath - dt);
      b.leap2 = Math.max(0, b.leap2 - dt);
      if (was && !(b.shout > 0 || b.iron > 0 || b.wrath > 0 || b.leap2 > 0)) this.events.changed();
      if (b.wrath > 0 && this.modOn("bzk_wrath", "bzk_wrath_unstop")) p.chillT = 0;
      if (b.shout > 0 && this.modOn("bzk_war_shout", "bzk_shout_demor")) {
        b.demorT = (b.demorT ?? 0) - dt;
        if (b.demorT <= 0) {
          b.demorT = 0.5;
          const pct = BZ.demoralizePct(this.modLevel("bzk_war_shout"));
          for (const m of this.monsters) if (m.state !== "dead" && Math.hypot(m.x - p.x, m.y - p.y) < BZ.DEMORALIZE_R) this.applyDamp(m, pct, 1.5);
        }
      }
    }
    if (!this.bzZones.length) return;
    const h = d.hands[0];
    for (const z of this.bzZones) {
      z.t += dt;
      if (z.k === "chains") {
        z.x = p.x;
        z.y = p.y;
        this.bzChainsSpin(z, h, dt);
        continue;
      }
      z.tick -= dt;
      while (z.tick <= 0 && z.t <= z.life + 1e-6) {
        z.tick += BZ.QUAKE_TICK; // v1.70: fixed tick (it used to speed up with attack speed, so Frenzy's stacks and Wrath made a zone pulse 2-3x as often)
        this.bzQuakePulse(z, h);
        z.pulses++;
      }
    }
    this.bzZones = this.bzZones.filter((z) => z.t < z.life);
  }
  private bzQuakePulse(z: BzZone, h: Hand) {
    const id = "bzk_quake";
    const ml = this.modLevel(id);
    const r = BZ.QUAKE_R + (this.modOn(id, "bzk_quake_fissure") ? BZ.fissuresR(ml) : 0);
    const mult = this.modOn(id, "bzk_quake_tremors") ? BZ.tremorsMul(ml) : 1;
    const stagger = this.modOn(id, "bzk_quake_stagger");
    const fxq = this.gfx.find((q) => q.k === "quake" && Math.hypot(q.x - z.x, q.y - z.y) < 0.01);
    if (fxq && z.pulses > 0) quakeBurst(this.gfx, fxq);
    this.events.shake(3);
    for (const m of [...this.monsters]) {
      if (m.state === "dead" || Math.hypot(m.x - z.x, m.y - z.y) > r + m.def.radius) continue;
      this.playerHit(m, h, { dmgPct: BZ.quakeDmg(z.lvl), mult, sure: true });
      if ((m.state as string) === "dead" || !stagger) continue;
      this.applySlow(m, BZ.QUAKE_TICK + 0.6, BZ.staggerSlow(ml) / 100);
      if (z.pulses === 0) this.applyStun(m, BZ.STAGGER_FIRST_STUN);
    }
  }
  /** v1.46: blades spin out and sweep a set orbit. No homing. Hits whoever the chain path crosses. */
  private bzChainsSpin(z: BzZone, h: Hand, dt: number) {
    const p = this.player;
    const id = "bzk_chains";
    const blades = z.blades;
    if (!blades || !blades.length) return;
    const ml = this.modLevel(id);
    const R = BZ.CHAINS_R + (this.modOn(id, "bzk_chains_long") ? BZ.longChainsR(ml) : 0);
    const dmgPct = BZ.chainsDmg(z.lvl) + (this.modOn(id, "bzk_chains_more") ? BZ.moreBladesDmg(ml) : 0);
    const omega = BZ.CHAINS_SPIN; // v1.70: blades ignore attack speed
    const rNow = chainRadius(z.t, z.life, R);
    const cd = BZ.CHAINS_HIT_CD;
    const prev = blades.map((b) => ({ x: p.x + Math.cos(b.a) * b.r, y: p.y + Math.sin(b.a) * b.r }));
    for (const b of blades) {
      b.a += omega * dt;
      b.r = rNow;
    }
    const hitAt = z.hitAt ?? (z.hitAt = {});
    // at most one blade may land on a given enemy this frame (no stacking)
    const best = new Map<number, { m: Monster; dist: number; x: number; y: number }>();
    for (let i = 0; i < blades.length; i++) {
      const b = blades[i];
      const bx = p.x + Math.cos(b.a) * b.r;
      const by = p.y + Math.sin(b.a) * b.r;
      const px0 = prev[i].x;
      const py0 = prev[i].y;
      for (const m of this.monsters) {
        if (m.state === "dead") continue;
        if (this.time - (hitAt[m.id] ?? -99) < cd) continue;
        if (!lineOfSight(this.level, p.x, p.y, m.x, m.y)) continue;
        const w = BZ.CHAINS_HIT_W + m.def.radius;
        const dist = Math.min(distToSeg(m.x, m.y, p.x, p.y, bx, by), distToSeg(m.x, m.y, px0, py0, bx, by));
        if (dist > w) continue;
        const cur = best.get(m.id);
        if (!cur || dist < cur.dist) best.set(m.id, { m, dist, x: m.x, y: m.y });
      }
    }
    for (const hit of best.values()) {
      hitAt[hit.m.id] = this.time;
      spawnBite(this.lashes, hit.x, hit.y);
      if (!this.playerHit(hit.m, h, { dmgPct, sure: true, knock: 0.45 })) continue;
      if (this.modOn(id, "bzk_chains_barbed")) this.applyBleed(hit.m, (this.lastHitDmg * BZ.barbedPct(ml)) / 100 / BZ.BLEED_T);
    }
  }

  /**
   * v1.26: put a fire burn on a monster. Shared (any skill or class can call it). One status: the stronger
   * rate is kept and the timer is refreshed. Bosses and elites are not exempt.
   */
  applyBurn(m: Monster, dps: number, t = BURN_DUR) {
    if (m.state === "dead" || dps <= 0) return;
    const cur = m.burn;
    if (cur && cur.t > 0) {
      cur.t = Math.max(cur.t, t);
      cur.dps = Math.max(cur.dps, dps);
    } else m.burn = { t, dps };
    m.burnTick ??= BURN_TICK;
  }
  private updateBurn(dt: number) {
    for (const m of this.monsters) {
      if (!m.burn || m.burn.t <= 0 || m.state === "dead") {
        if (m.burn && (m.state === "dead" || m.burn.t <= 0)) m.burn = undefined;
        continue;
      }
      m.burnTick = (m.burnTick ?? BURN_TICK) - dt;
      if (m.burnTick > 0) continue;
      m.burnTick += BURN_TICK;
      const step = Math.min(BURN_TICK, m.burn.t);
      const dmg = m.burn.dps * step;
      m.burn.t -= BURN_TICK;
      m.burnCarry = (m.burnCarry ?? 0) + dmg;
      const n = Math.floor(m.burnCarry);
      if (n >= 1) {
        m.burnCarry -= n;
        this.elemHit(m, n, "fire", { noLeech: true, burn: true });
      }
      for (let i = 0; i < 2; i++) if (Math.random() < 0.7) this.spark(m.x, m.y, ELEM_COLOR.fire, 1.8);
      if (m.burn.t <= 0) {
        // leftover fraction still shows as a last tick if it rounds up
        if ((m.burnCarry ?? 0) >= 0.5) this.elemHit(m, Math.max(1, Math.round(m.burnCarry!)), "fire", { noLeech: true, burn: true });
        m.burn = undefined;
        m.burnCarry = undefined;
      }
    }
  }
  private updatePatches(dt: number) {
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const pa = this.patches[i];
      pa.t += dt;
      pa.tick -= dt;
      if (pa.tick <= 0) {
        pa.tick += 0.5;
        for (const m of [...this.monsters]) if (m.state !== "dead" && Math.hypot(m.x - pa.x, m.y - pa.y) < pa.r + m.def.radius) {
          if (pa.elem === "poison") this.poisonOn(m, -(pa.id ?? 1), pa.dps, POISON_LINGER + POISON_TICK); // v1.15: the poison stays on the monster
          else if (pa.elem === "fire") this.applyBurn(m, pa.dps, BURN_DUR); // v1.26: fire ground applies a following burn
          else if (pa.elem === "cold") {
            if (pa.dps > 0) this.elemHit(m, pa.dps * 0.5, "cold", { quiet: true, chill: pa.chill });
            else if (pa.chill) this.chillOrFreeze(m, pa.chill);
          } else this.elemHit(m, pa.dps * 0.5, pa.elem, { quiet: true });
          if (pa.slow) this.applySlow(m, 0.8, pa.slow);
        }
      }
      if (Math.random() < dt * 10) this.spark(pa.x + rand(-pa.r, pa.r) * 0.7, pa.y + rand(-pa.r, pa.r) * 0.7, ELEM_COLOR[pa.elem], 1.5);
      if (pa.t >= pa.life) this.patches.splice(i, 1);
    }
    for (const z of this.zaps) z.t += dt;
    if (this.zaps.length) this.zaps = this.zaps.filter((z) => z.t < z.life);
  }
  /** What a projectile does when it reaches a monster. Returns true if it keeps flying. */
  private projHit(q: Projectile, m: Monster): boolean {
    const sk = q.skill;
    if (sk === "bzk_frenzy") {
      this.bzProjHit(q, m);
      return false;
    }
    if (q.wl && sk && WL_IDS.has(sk)) return WLG.wlProjHit(this as unknown as WLG.WlHost, q, m);
    const lvl = sk ? this.skillLevel(sk) : 0;
    const avg = this.avgHit(q.hand);
    const pierce = () => chance(pierceChance(this.skillLevel("pierce")) / 100);
    if (q.kind === "cbolt") {
      this.elemHit(m, avg * (chargedStrikeDmg(lvl) / 100), "light");
      return false;
    }
    if (q.kind === "bolt") {
      this.elemHit(m, avg * (lightningBoltDmg(lvl) / 100), "light");
      return true; // Lightning Bolt passes through everything
    }
    if (q.kind === "arrow") {
      switch (sk) {
        case "magic_arrow": this.playerHit(m, q.hand, { dmgPct: magicArrowDmg(lvl), magic: true, knock: 1 }); break;
        case "fire_arrow": this.playerHit(m, q.hand, { elem: { e: "fire", pct: fireArrowDmg(lvl) }, knock: 1 }); break;
        case "cold_arrow": this.playerHit(m, q.hand, { elem: { e: "cold", pct: coldArrowDmg(lvl) }, chill: coldArrowChill(lvl), knock: 1 }); break;
        case "ice_arrow": this.playerHit(m, q.hand, { elem: { e: "cold", pct: iceArrowDmg(lvl) }, freeze: iceArrowFreeze(lvl), knock: 1 }); break;
        case "multiple_shot": this.playerHit(m, q.hand, { mult: multiShotPer(lvl) / 100, knock: 1 }); break; // v1.2.1: volley total split per arrow
        case "guided_arrow": this.playerHit(m, q.hand, { dmgPct: guidedDmg(lvl), sure: true, knock: 1.5 }); break;
        case "strafe": this.playerHit(m, q.hand, { dmgPct: strafeDmg(lvl), knock: 1 }); break;
        case "exploding_arrow":
          this.playerHit(m, q.hand, { knock: 1 });
          this.burst(q.x, q.y, 1.6, avg * (explodingDmg(lvl) / 100), "fire");
          return false;
        case "immolation_arrow":
          this.playerHit(m, q.hand, { knock: 1 });
          this.burst(q.x, q.y, 1.6, avg * (immolationDmg(lvl) / 100), "fire");
          this.addPatch(q.x, q.y, 1.5, immolationDur(lvl), avg * (immolationDps(lvl) / 100), "fire");
          return false;
        case "freezing_arrow":
          this.playerHit(m, q.hand, { knock: 1 });
          this.burst(q.x, q.y, 2, avg * (freezingDmg(lvl) / 100), "cold", { freeze: freezingFreeze(lvl) });
          return false;
        default: this.playerHit(m, q.hand, { knock: 1.2 });
      }
      return PIERCING_SKILLS.has(sk) && this.pierceMark(q, m, pierce());
    }
    // thrown weapons
    const dtl = sk === "double_throw" ? this.skillLevel("double_throw") : 0;
    if (sk === "plague_javelin") {
      // v1.16: it pierces like every other javelin (the shared Pierce chance) and clouds every monster it hits, not only the last
      this.playerHit(m, q.hand, { knock: 1 });
      this.plague(q.x, q.y, lvl, avg, q);
      return this.pierceMark(q, m, pierce());
    }
    if (sk === "lightning_fury") {
      // v1.4: the javelin's own hit is FURY_JAV_HIT of a normal throw (the bolts carry the skill), see furyDmg
      this.playerHit(m, q.hand, { knock: 1, mult: FURY_JAV_HIT });
      this.chain({ x: q.x, y: q.y }, furyBolts(lvl), avg * (furyDmg(lvl) / 100), 6, true);
      return false;
    }
    this.playerHit(m, q.hand, { arPct: dtl ? doubleThrowAR(dtl) : 0, knock: 1.2 });
    if (sk === "poison_javelin") {
      // v1.15: it poisons what it hits (a real DoT), and puffs gas where it lands if it stops there
      const rate = avg * (poisonJavDps(lvl) / 100);
      this.poisonOn(m, ++this.poisonSeq, rate, POISON_JAV_DUR);
      const keep = PIERCING_SKILLS.has(sk) && this.pierceMark(q, m, pierce());
      if (!keep) this.addPatch(q.x, q.y, 1.3, 2, rate * PJ_BURST_MUL, "poison");
      return keep;
    }
    return PIERCING_SKILLS.has(sk) && this.pierceMark(q, m, pierce());
  }
  /**
   * v1.3: a pierce shows: a "Pierce" tag and sparks on the monster, and the arrow flies on with a glowing streak.
   * v1.3.1: in v1.3 all three were ice cyan (#8ff0ff), the same colour as Cold/Ice Arrow's damage numbers, sparks and
   * glow and as a frozen monster's ice block, so on an Ice Arrow (which freezes what it hits) the pierce could not be
   * seen at all. Now they are PIERCE_COLOR (magenta, used by nothing else), lifted above the damage number, bigger.
   */
  private pierceMark(q: Projectile, m: Monster, ok: boolean): boolean {
    if (!ok) return false;
    q.pierced = (q.pierced ?? 0) + 1;
    this.pierces++;
    this.floaters.push({ x: m.x - 0.35, y: m.y - 0.35, text: "⇶ Pierce", color: PIERCE_COLOR, t: 0, life: 1, size: 14 });
    for (let i = 0; i < 8; i++) this.spark(m.x, m.y, PIERCE_COLOR, 3.5);
    return true;
  }
  private plague(x: number, y: number, lvl: number, avg: number, q: Projectile) {
    // one id for all the clouds of a throw: a monster standing in several of them still gets that throw's poison once (it refreshes), so a pierce line does not multiply damage
    q.cloud ??= ++this.patchSeq;
    this.addPatch(x, y, 2.2, 3, avg * (plagueDps(lvl) / 100), "poison", q.cloud);
    this.rings.push({ x, y, t: 0, life: 0.6, radius: 2.2, color: "rgba(140,224,74," });
    this.events.sound("poison");
  }
  /** Decoy and Valkyrie. */
  /**
   * v1.23: walk toward a point, using the shared floor path field when a straight line is blocked.
   * Used by the Valkyrie (and any later follower) so minions don't get stuck behind walls.
   */
  private walkToward(a: Ally, x: number, y: number, stop: number, speed: number, dt: number, radius: number): number {
    const dx0 = x - a.x;
    const dy0 = y - a.y;
    const dist = Math.hypot(dx0, dy0);
    if (dist <= stop) {
      a.stuckT = 0;
      return dist;
    }
    let dx = dx0 / dist;
    let dy = dy0 / dist;
    if (!lineOfSight(this.level, a.x, a.y, x, y)) {
      const field = bfs(this.level, Math.floor(x), Math.floor(y));
      const st = this.flowStep(a, field);
      if (st) {
        const l = Math.hypot(st.x, st.y) || 1;
        dx = st.x / l;
        dy = st.y / l;
      }
    }
    const ox = a.x;
    const oy = a.y;
    const sp = Math.min(speed * dt, Math.max(0, dist - stop));
    this.moveEntity(a, dx * sp, dy * sp, radius);
    a.fx = dx;
    a.fy = dy;
    a.moving = true;
    a.walkPhase += dt * speed * 3.2;
    const moved = Math.hypot(a.x - ox, a.y - oy);
    a.stuckT = moved < speed * dt * 0.2 ? (a.stuckT ?? 0) + dt : 0;
    return Math.hypot(x - a.x, y - a.y);
  }

  /** v1.23: snap a stuck or stranded follower beside the hero. */
  private allyCatchUp(a: Ally, p: { x: number; y: number; fx: number; fy: number }) {
    const spots: [number, number][] = [
      [p.x - p.fx * 1.2, p.y - p.fy * 1.2],
      [p.x + p.fy * 1.1, p.y - p.fx * 1.1],
      [p.x - p.fy * 1.1, p.y + p.fx * 1.1],
      [p.x, p.y],
    ];
    for (const [x, y] of spots) {
      if (!this.blocked(x, y, 0.25)) {
        a.x = x;
        a.y = y;
        a.stuckT = 0;
        for (let k = 0; k < 8; k++) this.spark(a.x, a.y, "#bcd8ff", 2);
        return;
      }
    }
  }

  private updateAllies(dt: number) {
    const p = this.player;
    for (let i = this.allies.length - 1; i >= 0; i--) {
      const a = this.allies[i];
      a.t += dt;
      a.swingT = Math.max(0, a.swingT - dt);
      a.moving = false;
      if (a.hp <= 0 || a.t >= a.life) {
        for (let k = 0; k < 14; k++) this.spark(a.x, a.y, a.kind === "valkyrie" ? "#bcd8ff" : "#ffe8c0", 2.5);
        if (a.hp <= 0) this.floatAt(a.x, a.y, a.kind === "valkyrie" ? "The Valkyrie falls" : "Decoy destroyed", "#bcd8ff", 12);
        this.allies.splice(i, 1);
        continue;
      }
      if (a.kind !== "valkyrie") continue;
      // the Valkyrie fights the nearest monster near her (or near you), else follows you
      let tgt: Monster | null = null;
      let bd = 7;
      for (const m of this.monsters) {
        if (m.state === "dead" || m.dummy) continue; // v1.3: the Valkyrie leaves the training dummy to you
        const dd = Math.min(Math.hypot(m.x - a.x, m.y - a.y), Math.hypot(m.x - p.x, m.y - p.y) + 1);
        if (dd < bd) {
          bd = dd;
          tgt = m;
        }
      }
      const goTo = (x: number, y: number, stop: number) => this.walkToward(a, x, y, stop, 4.6, dt, 0.25);
      if (tgt) {
        const dist = goTo(tgt.x, tgt.y, tgt.def.radius + 0.75);
        a.atkT -= dt;
        if (dist <= tgt.def.radius + 0.95 && a.atkT <= 0) {
          a.atkT = 0.9;
          a.swingT = 0.4;
          const fx = tgt.x - a.x;
          const fy = tgt.y - a.y;
          const l = Math.hypot(fx, fy) || 1;
          a.fx = fx / l;
          a.fy = fy / l;
          const lvl = this.buffLevel("valkyrie") || this.skillLevel("valkyrie") || 1;
          const [mn, mx] = itemDamage(makeItem("spear", p.level));
          const h = { ...this.handFor("main"), min: mn, max: mx, dmgPct: valkDmg(lvl) + p.level * 2, kind: "spear" as const, missile: false, crit: 0 };
          this.playerHit(tgt, h, { knock: 1.5, noLeech: true });
        }
      } else goTo(p.x - p.fx * 1.2, p.y - p.fy * 1.2, 0.6);
      // still boxed in (or left far behind): catch up beside the hero
      if ((a.stuckT ?? 0) >= 0.7 || Math.hypot(a.x - p.x, a.y - p.y) > 10) this.allyCatchUp(a, p);
    }
  }
  /** v1.0: a Decoy pulls nearby normal monsters; the Valkyrie holds the monsters right next to her. */
  private lureFor(m: Monster): Ally | null {
    if (!this.allies.length) return null;
    const p = this.player;
    for (const a of this.allies) {
      const da = Math.hypot(m.x - a.x, m.y - a.y);
      if (a.kind === "decoy" && m.def.rank === "normal" && da < 8 && da < Math.hypot(m.x - p.x, m.y - p.y) + 2) return a;
      if (a.kind === "valkyrie" && m.def.rank !== "final" && da < 1.6 + m.def.radius) return a;
    }
    return null;
  }

  /** A short message over the hero, at most every 0.8 s (so a held button doesn't spam it). */
  private hintT = -99;
  hint(text: string) {
    if (this.time - this.hintT < 0.8) return;
    this.hintT = this.time;
    this.floatAt(this.player.x, this.player.y, text, "#ccc", 12);
  }

  private hasMpPotion(): boolean {
    if (!this.usesMana()) return false;
    const p = this.player;
    return p.mpPots > 0 || p.bag.some((q) => BASE_BY_ID[q.item.baseId].potion === "mp");
  }

  castSkill(id: string, d: Derived): boolean {
    const o = this.sfxCtx;
    this.sfxCtx = id;
    try {
      return this.castSkillInner(id, d);
    } finally {
      this.sfxCtx = o;
    }
  }
  private castSkillInner(id: string, d: Derived): boolean {
    const p = this.player;
    if (isBasic(id)) return this.castBasic(id, d);
    const s = SKILL_BY_ID[id];
    const lvl = this.skillLevel(id);
    if (!s || !lvl || !s.implemented || s.kind !== "active") return false;
    // v1.39: the Berserker's skills (Fury, not mana)
    if (BZ.BZK_IDS.has(id)) return this.castBerserker(id, s, lvl, d);
    // v1.58: the Wildlance's skills (Surge, stances)
    if (WL_IDS.has(id)) return WLG.castWildlance(this as unknown as WLG.WlHost, id, s, lvl, d);
    // v1.6 Sorceress: cooldowns (Meteor, Blizzard, Fire Wall, Frozen Orb, Hydra) and room to Teleport
    if (SORC_IDS.has(id) || WIZ_IDS.has(id)) {
      const why = sorcBlock(this as unknown as SorcHost, id);
      if (why !== null) {
        if (why) this.hint(why);
        return false;
      }
    }
    // v1.0 Amazon weapon requirements (checked before mana, like D2's greyed-out skills)
    if (SPEAR_MELEE.has(id) && !isSpearLike(p.equip.main)) {
      this.hint("Needs a javelin or spear");
      return false;
    }
    if (JAV_THROWS.has(id) && !(isThrowing(p.equip.main) && isSpearLike(p.equip.main) && (p.equip.main!.qty ?? 0) > 0)) {
      this.hint(isThrowing(p.equip.main) && isSpearLike(p.equip.main) ? "Out of javelins (refill in camp)" : "Needs throwing javelins");
      return false;
    }
    if ((JAV_THROWS.has(id) || BOW_SKILLS.has(id) || SPEAR_MELEE.has(id)) && p.equip.main && !this.usable("main")) {
      this.unusableHint("main");
      return false;
    }
    if (BOW_SKILLS.has(id)) {
      if (!isBow(p.equip.main)) {
        this.hint("Needs a bow");
        return false;
      }
      if (id !== "magic_arrow" && !this.hasArrows()) {
        this.hint("No arrows: equip a quiver (refills in camp)");
        return false;
      }
    }
    const cost = s.mana ? s.mana(lvl) : 0;
    const resCost = s.resCost?.(lvl) ?? 0;
    if (resCost > 0 && (p.resource ?? 0) < resCost) {
      this.floatAt(p.x, p.y, `Not enough ${this.resourceName()}`, this.resourceColor(), 13);
      this.events.sound("nomana");
      return false;
    }
    if (p.mana < cost) {
      this.floatAt(p.x, p.y, "Not enough mana", "#6aa6ff", 13);
      this.events.sound("nomana");
      // v1.22: remember the shortage so a held button can auto-drink after 0.3 s (see update)
      if (this.shortFirst < 0 || this.time - this.shortAt > 1) {
        this.shortFirst = this.time;
        this.shortDrank = false;
      }
      this.shortAt = this.time;
      this.shortCost = cost;
      // auto mana: a second, separate press within 1.5 s while still short drinks a mana potion
      if (this.castSlot >= 0) {
        const key = `${this.castSlot}:${this.pressSeq[this.castSlot]}`;
        if (key !== this.noMana.key) {
          const again = this.time - this.noMana.t < 1.5;
          this.noMana = { key, t: this.time };
          if (again && this.auto.mp && p.manaLeft <= 0 && this.hasMpPotion()) {
            this.shortDrank = true;
            this.usePotion("mp");
            this.floatAt(p.x, p.y - 0.4, "Auto mana potion", "#8ab8ff", 12);
          }
        }
      }
      // fall back to a normal attack for melee skills so holding the button still swings
      if (MELEE_SKILLS.has(id)) {
        this.requestMelee(null, d);
        return true;
      }
      if (id === "double_throw" || JAV_THROWS.has(id)) {
        this.startSwing(null, d);
        return true;
      }
      if (BOW_SKILLS.has(id) && this.hasArrows()) {
        this.startShoot(null, d);
        return true;
      }
      return false;
    }
    if (JAV_THROWS.has(id)) {
      p.mana -= cost;
      this.startThrow(id, [0], d);
      return true;
    }
    if (SORC_IDS.has(id) || WIZ_IDS.has(id)) {
      // v1.6: a spell: face the target, cast; it goes off partway through (runAction → castSorc)
      p.mana -= cost;
      // v1.38: Basics no longer pay on the cast; their Arcane comes from hits (see spells.ts arcaneHit / gainResource)
      if (resCost) p.resource = Math.max(0, Math.min(this.resourceMax(), (p.resource ?? 0) - resCost));
      const t = this.nearestShotTarget(10); // v1.75: face an enemy the spell can reach
      if (t) {
        p.fx = t.x - p.x;
        p.fy = t.y - p.y;
      }
      p.action = { type: "spell", skill: id, t: 0, dur: this.castTime(), done: false };
      return true;
    }
    if (BOW_SKILLS.has(id)) {
      if (id === "strafe" && !this.strafeTargets(lvl).length) {
        this.hint("No target");
        return false;
      }
      p.mana -= cost;
      this.startShoot(id, d);
      return true;
    }
    if (id === "double_throw") {
      const hands = this.throwHands(id, d);
      if (!hands) {
        this.floatAt(p.x, p.y, "Needs a throwing weapon in each hand", "#ccc", 12);
        return false;
      }
      p.mana -= cost;
      this.startThrow(id, hands, d);
      return true;
    }
    if (MELEE_SKILLS.has(id)) {
      this.requestMelee(id, d, { mana: cost });
      return true;
    }
    switch (id) {
      case "inner_sight": {
        p.mana -= cost;
        this.noteCast(id, lvl);
        let n = 0;
        for (const m of this.monsters) {
          if (m.state === "dead" || Math.hypot(m.x - p.x, m.y - p.y) > 9) continue;
          m.sight = { t: innerSightDur(lvl), def: innerSightDef(lvl) };
          n++;
        }
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.7, radius: 9, color: "rgba(255,240,160," });
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.floatAt(p.x, p.y, n ? `Inner Sight ×${n}` : "Inner Sight", "#fff0a0", 13);
        this.events.sound("shout");
        return true;
      }
      case "slow_missiles": {
        this.noteCast(id, lvl);
        p.mana -= cost;
        p.buffs.slowm = slowMissilesDur(lvl);
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.7, radius: 10, color: "rgba(160,200,255," });
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.floatAt(p.x, p.y, "Slow Missiles", "#a0c8ff", 13);
        this.events.sound("shout");
        this.events.changed();
        return true;
      }
      case "decoy":
      case "valkyrie": {
        p.mana -= cost;
        this.noteCast(id, lvl);
        const kind = id;
        this.allies = this.allies.filter((a) => a.kind !== kind); // one of each, like D2
        const ang = Math.atan2(p.fy, p.fx);
        let x = p.x + Math.cos(ang) * 1.4;
        let y = p.y + Math.sin(ang) * 1.4;
        if (this.blocked(x, y, 0.25)) {
          x = p.x;
          y = p.y;
        }
        const maxHp = Math.round(d.maxHp * (kind === "valkyrie" ? valkLife(lvl) / 100 : 0.6 + lvl * 0.1));
        this.allies.push({ kind, x, y, fx: p.fx, fy: p.fy, hp: maxHp, maxHp, t: 0, life: kind === "decoy" ? decoyDur(lvl) : Infinity, atkT: 0.5, swingT: 0, walkPhase: 0, moving: false });
        this.rings.push({ x, y, t: 0, life: 0.6, radius: 1.6, color: kind === "valkyrie" ? "rgba(170,210,255," : "rgba(255,230,180," });
        for (let i = 0; i < 14; i++) this.spark(x, y, kind === "valkyrie" ? "#bcd8ff" : "#ffe8c0", 2.5);
        p.action = { type: "cry", t: 0, dur: 0.45 };
        this.events.sound("summon");
        return true;
      }
      case "leap":
      case "leap_attack": {
        let tx: number;
        let ty: number;
        let target: Monster | null = null;
        if (id === "leap_attack") {
          target = this.nearestMonster(7);
          if (!target) {
            this.floatAt(p.x, p.y, "No target", "#ccc", 13);
            return false;
          }
          const dx = target.x - p.x;
          const dy = target.y - p.y;
          const l = Math.hypot(dx, dy) || 1;
          const stop = target.def.radius + p.r + 0.2;
          tx = target.x - (dx / l) * stop;
          ty = target.y - (dy / l) * stop;
          p.fx = dx / l;
          p.fy = dy / l;
        } else {
          const dir = this.moveDir.active ? this.moveDir : { x: p.fx, y: p.fy };
          const range = leapRange(lvl);
          tx = p.x;
          ty = p.y;
          for (let t = 0; t <= range; t += 0.1) {
            const nx = p.x + dir.x * t;
            const ny = p.y + dir.y * t;
            if (this.blocked(nx, ny, p.r)) break;
            tx = nx;
            ty = ny;
          }
          p.fx = dir.x;
          p.fy = dir.y;
        }
        p.mana -= cost;
        p.action = { type: "leap", skill: id, t: 0, dur: id === "leap_attack" ? atkTime(0.55, d.ias) : 0.55, fx: p.x, fy: p.y, tx, ty, target };
        p.moveTarget = null;
        this.events.sound("leap");
        return true;
      }
      case "howl": {
        p.mana -= cost;
        this.noteCast(id, lvl);
        let n = 0;
        for (const m of this.monsters) {
          if (m.state === "dead") continue;
          if (Math.hypot(m.x - p.x, m.y - p.y) < 7) {
            m.fearT = m.def.rank !== "normal" ? howlDur(lvl) / (m.def.rank === "final" ? 4 : 2) : howlDur(lvl);
            m.flee = null;
            m.state = "chase";
            n++;
          }
        }
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.6, radius: 7, color: "rgba(230,200,120," });
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.events.sound("howl");
        if (!n) this.floatAt(p.x, p.y, "Howl", "#e8d9a0", 13);
        return true;
      }
      case "shout": {
        p.mana -= cost;
        this.noteCast(id, lvl);
        p.buffs.shout = shoutDur(lvl, this.hardLevel("battle_orders") + this.hardLevel("battle_command"));
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.6, radius: 4, color: "rgba(150,190,255," });
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.floatAt(p.x, p.y, `Defense +${shoutDef(lvl)}%`, "#9cc0ff", 14);
        this.events.sound("shout");
        this.events.changed();
        return true;
      }
      case "battle_orders": {
        p.mana -= cost;
        this.noteCast(id, lvl);
        const before = this.derived();
        p.buffs.bo = boDur(lvl, this.hardLevel("shout") + this.hardLevel("battle_command"));
        const after = this.derived();
        p.hp *= after.maxHp / before.maxHp;
        p.mana *= after.maxMana / before.maxMana;
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.6, radius: 4, color: "rgba(255,210,120," });
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.events.sound("shout");
        this.events.changed();
        return true;
      }
      case "whirlwind": {
        const dir = this.moveDir.active ? this.moveDir : { x: p.fx, y: p.fy };
        p.mana -= cost;
        p.action = { type: "whirl", t: 0, dur: WW_DUR, dx: dir.x, dy: dir.y, tick: 0, hand: 0, spin: Math.atan2(p.fy, p.fx) };
        p.moveTarget = null;
        this.events.sound("swing");
        return true;
      }
      case "taunt": {
        const m = this.nearestMonster(9);
        if (!m) {
          this.floatAt(p.x, p.y, "No target", "#ccc", 13);
          return false;
        }
        p.mana -= cost;
        this.noteCast(id, lvl);
        m.taunt = { t: tauntDur(lvl), pct: tauntDmg(lvl) };
        m.fearT = 0;
        if (m.state === "idle") this.aggroPack(m);
        m.state = "chase";
        this.floatAt(m.x, m.y, "Taunted!", "#ff9a6a", 13);
        this.rings.push({ x: m.x, y: m.y, t: 0, life: 0.5, radius: 1.2, color: "rgba(255,120,80," });
        p.action = { type: "cry", t: 0, dur: 0.35 };
        this.events.sound("howl");
        return true;
      }
      case "battle_cry": {
        p.mana -= cost;
        this.noteCast(id, lvl);
        let n = 0;
        for (const m of this.monsters) {
          if (m.state === "dead" || Math.hypot(m.x - p.x, m.y - p.y) > 6) continue;
          m.bcry = { t: bcDur(lvl), def: bcDef(lvl), dmg: BC_DMG };
          if (m.state === "idle") this.aggroPack(m);
          n++;
        }
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.6, radius: 6, color: "rgba(200,90,255," });
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.floatAt(p.x, p.y, n ? `Battle Cry ×${n}` : "Battle Cry", "#d8a0ff", 13);
        this.events.sound("howl");
        return true;
      }
      case "war_cry": {
        p.mana -= cost;
        const syn = this.hardLevel("howl") + this.hardLevel("taunt") + this.hardLevel("battle_cry") + this.hardLevel("battle_orders");
        const [lo, hi] = warCryDmg(lvl, syn);
        for (const m of [...this.monsters]) {
          if (m.state === "dead" || Math.hypot(m.x - p.x, m.y - p.y) > 4) continue;
          if (m.state === "idle") this.aggroPack(m);
          this.directHit(m, randInt(lo, hi), "#ffd070");
          if (m.hp > 0) m.stunT = Math.max(m.stunT, m.def.rank === "final" ? warCryStun(lvl) / 3 : m.def.rank === "boss" ? warCryStun(lvl) / 2 : warCryStun(lvl));
        }
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.5, radius: 4, color: "rgba(255,210,110," });
        for (let i = 0; i < 18; i++) this.spark(p.x, p.y, "#ffd070", 4);
        p.action = { type: "cry", t: 0, dur: 0.45 };
        this.events.shake(5);
        this.events.sound("shout");
        return true;
      }
      case "battle_command": {
        p.mana -= cost;
        this.noteCast(id, lvl);
        p.buffs.bcmd = bcmdDur(lvl);
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.6, radius: 4, color: "rgba(255,240,170," });
        p.action = { type: "cry", t: 0, dur: 0.4 };
        this.floatAt(p.x, p.y, `+${bcmdBonus(lvl)} to all skills`, "#ffe9a0", 14);
        this.events.sound("shout");
        this.events.changed();
        return true;
      }
      case "find_item":
      case "grim_ward": {
        const best = this.nearCorpse();
        if (!best) {
          this.floatAt(p.x, p.y, "No corpse nearby", "#ccc", 13);
          return false;
        }
        p.mana -= cost;
        best.searched = true;
        p.action = { type: "cry", t: 0, dur: 0.35 };
        if (id === "grim_ward") {
          this.noteCast(id, lvl);
          this.wards.push({ x: best.x, y: best.y, t: 0, life: grimDur(lvl), radius: grimRadius(lvl) });
          best.hidden = true; // the corpse becomes the totem
          this.rings.push({ x: best.x, y: best.y, t: 0, life: 0.6, radius: grimRadius(lvl), color: "rgba(160,255,160," });
          this.events.sound("howl");
        } else if (chance(findItemChance(lvl) / 100)) {
          const mf = this.derived().mf + (actDef(this.floor).n - 1) * 20;
          if (isTower(this.floor)) this.floatAt(best.x, best.y, "Nothing", "#aaa", 13); // v1.74: pit items come only from the final boss
          else this.dropLoot(best.x, best.y, best.mlvl, mf, false);
          this.events.sound("drop");
        } else this.floatAt(best.x, best.y, "Nothing", "#aaa", 13);
        return true;
      }
      case "find_potion": {
        const best = this.nearCorpse();
        if (!best) {
          this.floatAt(p.x, p.y, "No corpse nearby", "#ccc", 13);
          return false;
        }
        best.searched = true;
        p.action = { type: "cry", t: 0, dur: 0.35 };
        if (chance(findPotionChance(lvl) / 100)) {
          this.dropAt(best.x, best.y, { item: makeItem(chance(0.7) || !this.usesMana() ? "hp_potion" : "mp_potion") });
          this.events.sound("drop");
        } else {
          this.floatAt(best.x, best.y, "Nothing", "#aaa", 13);
        }
        return true;
      }
    }
    return false;
  }

  /** v1.77: where the hero stands to cut this enemy, coming from (fx, fy) */
  zipStand(m: Monster, fx: number, fy: number): { x: number; y: number } {
    const dx = m.x - fx;
    const dy = m.y - fy;
    const l = Math.hypot(dx, dy) || 1;
    const off = Math.min(l, m.def.radius + 0.35);
    const x = m.x - (dx / l) * off;
    const y = m.y - (dy / l) * off;
    return this.blocked(x, y, this.player.r) ? { x: m.x, y: m.y } : { x, y };
  }
  /** v1.77: play a zip (see the Action type): dashes, a cut at each stop, the dash home, then the camera is free */
  private runZip(a: Extract<Action, { type: "zip" }>, d: Derived) {
    const p = this.player;
    const n = a.stops.length;
    const CUT = 0.55;
    const ease = (u: number) => 1 - (1 - u) * (1 - u);
    // the cuts that are due (a long frame can owe more than one)
    while (a.cut < n && a.t >= (a.cut + CUT) * a.step) {
      const st = a.stops[a.cut];
      const from = a.cut === a.seg ? { x: a.lx, y: a.ly } : { x: p.x, y: p.y };
      if (st.m.state !== "dead") {
        const at = this.zipStand(st.m, from.x, from.y);
        p.x = at.x;
        p.y = at.y;
        const l = Math.hypot(st.m.x - from.x, st.m.y - from.y) || 1;
        p.fx = (st.m.x - from.x) / l;
        p.fy = (st.m.y - from.y) / l;
        if (WL_IDS.has(a.skill)) WLG.zipCut(this as unknown as WLG.WlHost, a.skill, st.m, st.k, from, d);
      }
      a.cut++;
      a.seg = a.cut;
      a.lx = p.x;
      a.ly = p.y;
    }
    const i = Math.floor(a.t / a.step);
    if (i < n) {
      if (i !== a.seg) { a.seg = i; a.lx = p.x; a.ly = p.y; }
      const st = a.stops[i];
      if (st.m.state !== "dead" && a.cut === i) {
        const u = Math.min(1, (a.t - i * a.step) / (CUT * a.step));
        const at = this.zipStand(st.m, a.lx, a.ly);
        p.x = a.lx + (at.x - a.lx) * ease(u);
        p.y = a.ly + (at.y - a.ly) * ease(u);
      }
      p.z = 0.15;
    } else {
      if (a.seg !== n) { a.seg = n; a.lx = p.x; a.ly = p.y; }
      const u = Math.min(1, (a.t - n * a.step) / a.back);
      p.x = a.lx + (a.ox - a.lx) * ease(u);
      p.y = a.ly + (a.oy - a.ly) * ease(u);
      p.z = 0.15 * (1 - u);
    }
    if (a.t >= a.dur) {
      p.x = a.ox;
      p.y = a.oy;
      p.z = 0;
      p.action = null;
      this.camLock = null;
    }
  }

  private runAction(dt: number, d: Derived) {
    const o = this.sfxCtx;
    this.sfxCtx = ((this.player.action as { skill?: string | null } | null)?.skill ?? "");
    try {
      this.runActionInner(dt, d);
    } finally {
      this.sfxCtx = o;
    }
  }
  private runActionInner(dt: number, d: Derived) {
    const p = this.player;
    const a = p.action!;
    a.t += dt;
    if (a.type === "swing") {
      while (a.hitsDone < a.hitAt.length && a.t >= a.hitAt[a.hitsDone] * a.dur) {
        const hand = a.hands[a.hitsDone] ?? 0;
        this.bzCast = a.bz;
        this.bzHitIdx = a.hitsDone;
        a.hitsDone++;
        this.resolveMelee(a.skill, a.target, d, hand);
        this.bzCast = undefined;
      }
      if (a.t >= a.dur) p.action = null;
    } else if (a.type === "spell") {
      if (!a.done && a.t >= a.dur * 0.45) {
        a.done = true;
        castSorc(this as unknown as SorcHost, a.skill, this.skillLevel(a.skill) || 1);
        this.events.changed();
      }
      if (a.t >= a.dur) p.action = null;
    } else if (a.type === "leap") {
      const k = Math.min(1, a.t / a.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      p.x = a.fx + (a.tx - a.fx) * e;
      p.y = a.fy + (a.ty - a.fy) * e;
      p.z = Math.sin(k * Math.PI) * (WL_IDS.has(a.skill) ? 0.3 : 1.4);
      if (k >= 1 && WL_IDS.has(a.skill)) {
        // v1.58 Lunge: a low dash, then the jab
        p.z = 0;
        p.action = null;
        WLG.wlLand(this as unknown as WLG.WlHost, d, a.target);
      } else if (k >= 1) {
        p.z = 0;
        p.action = null;
        this.events.shake(6);
        this.events.sound("land");
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.4, radius: 1.8, color: "rgba(200,170,120," });
        for (let i = 0; i < 14; i++) this.spark(p.x, p.y, "#8a7a62", 2.5);
        const lvl = this.skillLevel(a.skill);
        if (BZ.BZK_IDS.has(a.skill)) this.bzLand(a, d);
        else if (a.skill === "leap_attack" && a.target && a.target.state !== "dead") {
          this.playerHit(a.target, d.hands[0], { dmgPct: leapAttackDmg(lvl), arPct: 100, knock: 5 });
        }
        if (!BZ.BZK_IDS.has(a.skill)) for (const m of this.monsters) {
          if (m.state === "dead" || m === a.target) continue;
          const dx = m.x - p.x;
          const dy = m.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 1.8) {
            m.kx = (dx / (dist || 1)) * 7;
            m.ky = (dy / (dist || 1)) * 7;
            m.stunT = Math.max(m.stunT, 0.4);
            if (m.state === "idle") m.state = "chase";
          }
        }
      }
    } else if (a.type === "zip") {
      this.runZip(a, d);
    } else if (a.type === "cry") {
      if (a.t >= a.dur) p.action = null;
    } else if (a.type === "whirl") {
      // steer with the joystick while spinning
      let stay = false;
      if (this.moveDir.active) {
        a.dx = this.moveDir.x;
        a.dy = this.moveDir.y;
      } else if (a.skill) {
        // v1.70: the Berserker's Whirlwind spins toward the nearest enemy when the stick is idle (it used to run straight on and leave the fight)
        const t = this.nearestMonster(BZ.BZ_WW_SEEK);
        if (t) {
          const dx = t.x - p.x;
          const dy = t.y - p.y;
          const l = Math.hypot(dx, dy) || 1;
          if (l > t.def.radius + p.r + 0.35) {
            a.dx = dx / l;
            a.dy = dy / l;
          } else stay = true;
        }
      }
      const spd = stay ? 0 : d.speed * 1.1 * dt;
      this.moveEntity(p, a.dx * spd, a.dy * spd, p.r);
      a.spin += dt * 14 * (1 + Math.max(0, d.ias));
      p.fx = Math.cos(a.spin);
      p.fy = Math.sin(a.spin);
      p.moving = true;
      a.tick -= dt;
      if (a.tick <= 0 && a.skill) {
        a.tick += atkTime(BZ.BZ_WW_TICK, d.ias);
        this.bzWhirlTick(a, d);
      } else if (a.tick <= 0) {
        a.tick += atkTime(WW_TICK, d.ias);
        const lvl = this.skillLevel("whirlwind");
        const h = d.hands[a.hand % d.hands.length] ?? d.hands[0];
        a.hand++;
        let any = false;
        for (const m of [...this.monsters]) {
          if (m.state === "dead" || Math.hypot(m.x - p.x, m.y - p.y) > meleeHitDist(this.longestReach(d), m.def.radius, p.r)) continue;
          this.playerHit(m, h, { dmgPct: wwDmg(lvl), arPct: wwAR(lvl), knock: 1.2 });
          any = true;
        }
        if (!any) this.events.sound("swing");
      }
      if (a.t >= a.dur) {
        p.action = null;
        p.fx = a.dx;
        p.fy = a.dy;
      }
    } else if (a.type === "throw") {
      while (a.done < a.releaseAt.length && a.t >= a.releaseAt[a.done] * a.dur) {
        const h = a.hands[a.done] ?? 0;
        a.done++;
        this.release(a, h);
      }
      if (a.t >= a.dur) p.action = null;
    } else if (a.type === "shoot") {
      while (a.done < a.releaseAt.length && a.t >= a.releaseAt[a.done] * a.dur) {
        const i = a.done;
        a.done++;
        this.releaseArrow(a, i);
      }
      if (a.t >= a.dur) p.action = null;
    } else if (a.type === "approach") {
      const m = a.target;
      if (m.state === "dead" || !this.monsters.includes(m) || a.t > MELEE_CHASE_T) {
        p.action = null;
        return;
      }
      const dist = Math.hypot(m.x - p.x, m.y - p.y);
      if (dist > this.meleeAcquireRange(m, d) || !lineOfSight(this.level, p.x, p.y, m.x, m.y)) {
        p.action = null;
        return;
      }
      if (this.inMeleeHit(m, d)) {
        const { skill, melee, mana, resource } = a;
        p.action = null;
        this.commitMelee(skill, d, melee, mana, resource);
        return;
      }
      const ox = p.x, oy = p.y;
      const l = dist || 1;
      const dx = (m.x - p.x) / l, dy = (m.y - p.y) / l;
      this.moveEntity(p, dx * d.speed * dt, dy * d.speed * dt, p.r);
      p.fx = dx;
      p.fy = dy;
      p.moving = true;
      p.walkPhase += dt * d.speed * 3.2;
      if (Math.hypot(p.x - ox, p.y - oy) < 0.002) p.action = null; // stuck on a wall
    }
  }

  private resolveMelee(skill: string | null, preferred: Monster | null, d: Derived, hand = 0) {
    const p = this.player;
    const reach = skill === "fend" ? this.longestReach(d) : this.handReach(d, hand);
    let target: Monster | null = null;
    const inReach = (m: Monster) => {
      if (m.state === "dead") return false;
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > meleeHitDist(reach, m.def.radius, p.r)) return false;
      // within ~75 degrees of facing
      return (dx * p.fx + dy * p.fy) / (dist || 1) > 0.25 || dist < m.def.radius + p.r + 0.1;
    };
    if (preferred && inReach(preferred)) target = preferred;
    else {
      let bd = Infinity;
      for (const m of this.monsters) {
        if (!inReach(m)) continue;
        const dist = Math.hypot(m.x - p.x, m.y - p.y);
        if (dist < bd) {
          bd = dist;
          target = m;
        }
      }
    }
    this.hitLog.push({ hand, skill, t: this.time });
    if (this.hitLog.length > 40) this.hitLog.shift();
    if (skill && BZ.BZK_IDS.has(skill)) return this.bzMelee(skill, target, d, hand);
    if (skill && WL_IDS.has(skill)) return WLG.wlMelee(this as unknown as WLG.WlHost, skill, target, d, hand);
    const lvl = skill ? this.skillLevel(skill) : 0;
    const h = d.hands[hand] ?? d.hands[0];
    if (skill === "fend") {
      // every monster in reach, all around
      let any = false;
      for (const m of [...this.monsters]) {
        if (m.state === "dead" || Math.hypot(m.x - p.x, m.y - p.y) > meleeHitDist(reach, m.def.radius, p.r)) continue;
        this.playerHit(m, h, { dmgPct: fendDmg(lvl), arPct: fendAR(lvl), knock: 2 });
        any = true;
      }
      if (any) this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.3, radius: reach + 0.6, color: "rgba(230,230,240," });
      return;
    }
    if (!target) return;
    const avg = this.avgHit(h);
    if (skill === "jab") this.playerHit(target, h, { dmgPct: jabDmg(lvl), arPct: jabAR(lvl), knock: 0.8 });
    else if (skill === "power_strike") this.playerHit(target, h, { elem: { e: "light", pct: powerStrikeLight(lvl) }, knock: 2 });
    else if (skill === "impale") this.playerHit(target, h, { dmgPct: impaleDmg(lvl), arPct: impaleAR(lvl), knock: 4 });
    else if (skill === "charged_strike") {
      this.playerHit(target, h, { knock: 1.5 });
      this.chargedBolts(target.x, target.y, chargedStrikeBolts(lvl), h, "charged_strike");
      this.events.sound("bolt");
    } else if (skill === "lightning_strike") {
      if (this.playerHit(target, h, { knock: 1.5 })) {
        this.zap(p.x, p.y, target.x, target.y);
        this.elemHit(target, avg * (lightningStrikeDmg(lvl) / 100), "light");
        this.chain(target, lightningStrikeHits(lvl), avg * (lightningStrikeDmg(lvl) / 100), 3.5, false);
      }
    } else if (skill === "bash") this.playerHit(target, h, { dmgPct: bashDmg(lvl), arPct: bashAR(lvl), knock: 6 });
    else if (skill === "stun") this.playerHit(target, h, { arPct: stunAR(lvl), stun: stunDur(lvl), knock: 1.5 });
    else if (skill === "double_swing") this.playerHit(target, h, { arPct: doubleSwingAR(lvl), knock: 1.5 });
    else if (skill === "concentrate") this.playerHit(target, h, { dmgPct: concDmg(lvl), arPct: concAR(lvl), knock: 2 });
    else if (skill === "berserk") this.playerHit(target, h, { dmgPct: berserkDmg(lvl), arPct: berserkAR(lvl), knock: 3, magic: true });
    else if (skill === "frenzy") {
      if (this.playerHit(target, h, { dmgPct: frenzyDmg(lvl), arPct: frenzyAR(lvl), knock: 1 })) {
        const p = this.player;
        p.frenzy.stacks = Math.min(FRENZY_MAX_STACKS, p.frenzy.stacks + 1);
        p.frenzy.t = FRENZY_HOLD;
        p.frenzy.decay = 0;
        this.noteCast("frenzy");
      }
    } else this.playerHit(target, h, { knock: 1.8 });
  }

  private playerHit(
    m: Monster, d: Hand,
    o: { dmgPct?: number; mult?: number; vsElite?: number; arPct?: number; knock?: number; stun?: number; magic?: boolean; elem?: { e: Elem; pct: number }; sure?: boolean; chill?: number; freeze?: number; noLeech?: boolean },
  ): boolean {
    const p = this.player;
    const ar = d.ar * (1 + (o.arPct ?? 0) / 100);
    // Battle Cry and Inner Sight lower defense; Berserk and Magic Arrow (magic) ignore it
    const def = o.magic ? 0 : m.defense * (m.bcry.t > 0 ? 1 - m.bcry.def / 100 : 1) * (m.sight && m.sight.t > 0 ? 1 - m.sight.def / 100 : 1);
    const hitChance = Math.max(0.05, Math.min(0.95, 2 * (ar / (ar + def)) * (p.level / (p.level + m.mlvl))));
    if (m.state === "idle") this.aggroPack(m);
    if (!o.sure && !chance(hitChance)) {
      this.floatAt(m.x, m.y, "Miss", "#b8b8b8", 13);
      this.snd("miss", this.hitSfxCtx());
      return false;
    }
    let dmg = randInt(d.min, d.max) * (1 + (d.dmgPct + (o.dmgPct ?? 0)) / 100);
    const crit = d.crit > 0 && chance(d.crit / 100);
    if (crit) dmg *= 2;
    // v1.0: elemental part (Fire/Cold/Ice Arrow, Power Strike): a share of the weapon's average hit, never doubled by crits
    const extra = o.elem ? Math.max(1, Math.round(((d.min + d.max) / 2) * (1 + d.dmgPct / 100) * (o.elem.pct / 100) * rand(0.85, 1.15))) : 0;
    // v1.2.1: a whole-hit multiplier (Multiple Shot's share of the volley), physical and elemental alike
    // v1.39: Berserker buffs (War Shout, Unbridled Wrath; 1 for every other class) and the shared "damage taken" debuff
    // (only Crushing Tremor sets its `all` channel, so other classes' hits are unchanged)
    const elite = m.elite > 0 || m.def.rank === "boss" || m.def.rank === "final";
    const k = (o.mult ?? 1) * (elite ? o.vsElite ?? 1 : 1) * this.bzOutMul() * this.takenMul(m, "phys") * (p.wl ? WLG.wlOutMul(this as unknown as WLG.WlHost, m) : 1);
    dmg = Math.max(1, Math.round(dmg * k)) + (extra ? Math.max(1, Math.round(extra * k)) : 0);
    // v1.6 Enchant: fire added to each attack
    if (p.sb?.ench) dmg += Math.round(enchantBonus(this as unknown as SorcHost) * k);
    m.hp -= dmg;
    m.flash = 1;
    m.lastHurt = this.time;
    this.lastHitDmg = dmg;
    if (m.dummy) this.dummyHit(m, dmg);
    if (o.chill || o.freeze) this.chillOrFreeze(m, o.chill, o.freeze);
    // v1.39 Unbridled Wrath · Bloodthirst: heal a share of the damage (never from the training dummy)
    if (!m.dummy && p.bz && p.bz.wrath > 0 && this.modOn("bzk_wrath", "bzk_wrath_blood")) p.hp = Math.min(this.derived().maxHp, p.hp + (dmg * BZ.bloodthirstPct(this.modLevel("bzk_wrath"))) / 100);
    // life / mana leech from gear (never from the training dummy)
    const dv = this.derived();
    if (m.dummy) o = { ...o, noLeech: true };
    const drain = o.noLeech ? 0 : leechDrainFor(m.def.rank, m.elite, this.floor);
    if (dv.ll > 0 && drain > 0) {
      const h0 = p.hp;
      p.hp = Math.min(dv.maxHp, p.hp + (dmg * dv.ll * drain) / 100);
      this.atkLeechGot.hp += p.hp - h0;
    }
    if (dv.ml > 0 && drain > 0) {
      const m0 = p.mana;
      p.mana = Math.min(dv.maxMana, p.mana + (dmg * dv.ml * drain) / 100);
      this.atkLeechGot.mp += p.mana - m0;
    }
    const dx = m.x - p.x;
    const dy = m.y - p.y;
    const l = Math.hypot(dx, dy) || 1;
    const knock = (o.knock ?? 0) * (m.def.rank === "final" ? 0.12 : m.def.rank === "boss" ? 0.3 : 1);
    m.kx += (dx / l) * knock;
    m.ky += (dy / l) * knock;
    if (o.stun) m.stunT = Math.max(m.stunT, m.def.rank === "final" ? o.stun / 3 : m.def.rank === "boss" ? o.stun / 2 : o.stun);
    if (m.state === "attack" && (o.stun || knock > 3)) {
      m.state = "chase";
      m.atkT = Math.max(m.atkT, 0.4);
    }
    this.floatAt(m.x, m.y, crit ? `${dmg}!` : `${dmg}`, crit ? "#ffd84a" : o.elem ? ELEM_COLOR[o.elem.e] : o.magic ? "#c89aff" : "#fff", crit ? 20 : 15);
    for (let i = 0; i < (crit ? 12 : 7); i++) this.spark(m.x, m.y, m.def.blood, 3);
    this.snd(crit ? "crit" : "hit", this.hitSfxCtx() + (o.elem ? `|${o.elem.e}` : ""));
    if (crit || o.stun) this.events.shake(crit ? 4 : 2);
    if (m.hp <= 0) this.kill(m);
    return true;
  }

  /** sfx v2: "<skill>|<weapon kind>" for the hit being resolved */
  private hitSfxCtx(): string {
    const w = this.player.equip.main;
    const kind = w ? BASE_BY_ID[w.baseId]?.kind ?? "" : "fist";
    return `${this.sfxCtx}|${kind}`;
  }
  /** v1.39: damage of the last weapon hit that landed (for bleeds that take a share of it) */
  lastHitDmg = 0;
  private aggroPack(m: Monster) {
    for (const o of this.monsters) if (o.pack === m.pack && o.state === "idle") o.state = "chase";
  }

  private kill(m: Monster) {
    if (m.dummy) {
      m.hp = m.maxHp; // the training dummy never dies (and so never gives experience or loot)
      return;
    }
    m.hp = 0;
    m.state = "dead";
    m.deadT = 0;
    m.kx *= 0.5;
    m.ky *= 0.5;
    const p = this.player;
    p.kills++;
    this.mKill(m);
    const small = m.def.radius < 0.27;
    this.snd(small ? "die_fallen" : "die_zombie", `${m.def.species}|${m.def.rank}`);
    for (let i = 0; i < 16; i++) this.spark(m.x, m.y, m.def.blood, 4);
    m.fuse = -1;
    m.charging = 0;
    // v1.1: like Diablo II's Fallen, the rest of a Fallen pack scatters in fear for a moment when one of them dies
    if (m.def.species === "fallen") {
      for (const o of this.monsters) {
        if (o === m || o.state === "dead" || o.pack !== m.pack || o.def.species !== "fallen" || o.def.rank !== "normal") continue;
        if (Math.hypot(o.x - m.x, o.y - m.y) > FALLEN_SCATTER_R) continue;
        o.fearT = Math.max(o.fearT, FALLEN_SCATTER_S);
        o.flee = { x: m.x, y: m.y };
        if (o.state === "idle") o.state = "chase";
      }
    }
    this.gainXp(Math.max(1, Math.round(m.xp * xpPenalty(p.level, m.mlvl))));
    // loot: deeper acts add magic find, so blue/yellow drops get more common as you go
    const act = actDef(this.floor);
    const tor = this.tormentHere();
    const mf = this.derived().mf + (act.n - 1) * 20 + (levelInAct(this.floor) - 1) + TOWER_MF_PER_FLOOR * towerLevel(this.floor) + tor.mf;
    const inPit = isTower(this.floor);
    const pitFinal = isPitFinalStage(this.floor);
    if (m.def.rank !== "normal") {
      const final = m.def.rank === "final";
      this.events.shake(final ? 14 : 10);
      // v1.74: in the Pit only the final boss (bottom floor of the run) drops items; it drops the run's whole haul
      if (!inPit) for (let i = 0; i < (final ? 5 : 3); i++) this.dropLoot(m.x, m.y, m.mlvl, mf + (final ? 50 : 0), true);
      else if (pitFinal) for (let i = 0; i < 8; i++) this.dropLoot(m.x, m.y, m.mlvl + Math.floor(towerLevel(this.floor) / 4), mf + 50, true);
      this.dropAt(m.x, m.y, { gold: this.goldAmount(randInt(40, 90) * m.mlvl * (final ? 2 : 1)) });
      this.dropAt(m.x, m.y, { item: makeItem("hp_potion") });
      this.dropAt(m.x, m.y, { item: makeItem(this.usesMana() ? "mp_potion" : "hp_potion") });
      this.events.sound("boss");
      this.events.bossKilled?.();
      this.mBoss(m);
      if (final) {
        const art = act.artifact;
        if (art && !this.player.artifacts.some((a) => a.id === art.id)) this.dropArtifact(m.x, m.y, art.id);
        else this.dropLoot(m.x, m.y, m.mlvl, mf + 100, true);
      }
      // other monsters flee their dead boss's room
      for (const o of this.monsters) if (o.minion && o.state !== "dead") this.kill(o);
      if (isSanctum(this.floor)) {
        // v1.8.1: Kharos beaten: the Endless Tower's portal opens in camp
        this.victory = true;
        const first = !this.player.towerOpen;
        this.player.towerOpen = true;
        this.events.toast(`${m.def.name} is slain!${first ? " The Pit has opened in Ember Camp." : ""}`);
      } else if (inPit && pitFinal) {
        // v1.74: the pit run is cleared: the next pit level opens, and a portal home stands by the boss
        this.pitClearedRun(m);
      } else {
        this.stairs = exitStairs(this.level);
        const next = ACTS[act.n];
        this.events.toast(
          inPit ? `${m.def.name} is slain! The stairs lead down to floor ${pitStage(this.floor) + 1} of ${DIFF_PIT_STAGES} (Pit level ${towerLevel(this.floor)}).`
          : this.floor === MAX_FLOOR ? `${m.def.name} is slain! The way to the Sanctum of the Four is open.`
          : final && next ? `${m.def.name} is slain! The way to Act ${next.roman}, ${next.area}, is open.` : `${m.def.name} is slain! Stairs down have opened.`,
        );
      }
    } else if (m.elite) {
      // champions and uniques: better loot (uniques always drop magic or better)
      const u = m.elite === 2;
      // v0.9.1: half as many items (uniques 2 -> 1, champions 1 -> a 50% chance); each item's quality roll is unchanged
      if (!inPit && chance(u ? UNIQUE_ITEM_CHANCE : ELITE_ITEM_CHANCE)) this.dropLoot(m.x, m.y, m.mlvl, mf + (u ? 100 : 50), u);
      this.dropAt(m.x, m.y, { gold: this.goldAmount(randInt(8, 20) * m.mlvl * (u ? 2 : 1)) });
      if (u) this.events.sound("boss");
    } else if (!m.minion || chance(0.3)) {
      const r = Math.random();
      // v0.9.1: items 8.5% (was 17%); gold 20% and potions 9% unchanged
      if (r < ITEM_DROP) { if (inPit) this.dropAt(m.x, m.y, { gold: this.goldAmount(randInt(3, 12) * m.mlvl) }); else this.dropLoot(m.x, m.y, m.mlvl, mf, false); }
      else if (r < ITEM_DROP + 0.2) this.dropAt(m.x, m.y, { gold: this.goldAmount(randInt(3, 12) * m.mlvl) });
      else if (r < ITEM_DROP + 0.29) this.dropAt(m.x, m.y, { item: makeItem(chance(0.7) || !this.usesMana() ? "hp_potion" : "mp_potion") }); // v0.8: 9% (was 13%)
    }
    this.dropMats(m);
    this.dropGems(m);
    // Fire Enchanted monsters burst into flame when they die
    if (m.mods?.includes("fire"))
      this.novas.push({ x: m.x, y: m.y, t: 0, warn: 0.5, radius: 1.7, elem: "fire", dmgMin: m.dmgMin * 0.8, dmgMax: m.dmgMax, done: false });
  }

  /** Drop an act artifact where it can be reached. */
  dropArtifact(x: number, y: number, id: string) {
    this.ground.push({ id: this.nextId++, x, y, t: 0, artifact: id });
    this.rings.push({ x, y, t: 0, life: 1.4, radius: 3, color: "rgba(255,160,50," });
    this.events.sound("artifact");
  }

  /** Gold find from gear. */
  private goldAmount(n: number) {
    return Math.max(1, Math.round(n * (1 + this.derived().gf / 100) * this.tormentHere().gold));
  }

  /** v1.74: an item drop: torment raises its item level outside the Pit, and some drops come with sockets */
  dropLoot(x: number, y: number, mlvl: number, mf: number, boss: boolean) {
    const tor = this.tormentHere();
    const it = rollDrop(mlvl + tor.ilvl, mf, boss, Math.random, this.player.cls);
    const pit = isTower(this.floor) ? towerLevel(this.floor) : 0;
    GEMS.rollSockets(it, tor.socketAdd + Math.min(0.1, pit * 0.002), this.gemRng);
    this.dropAt(x, y, { item: it });
  }

  gainXp(n: number) {
    const p = this.player;
    p.xp += n;
    this.floatAt(p.x, p.y, `+${n} xp`, "#c9b37a", 12);
    let leveled = false;
    while (p.xp >= xpForLevel(p.level + 1) && p.level < 99) {
      p.level++;
      p.statPoints += 5;
      p.skillPoints += 1;
      leveled = true;
    }
    if (leveled) {
      const d = this.derived();
      p.hp = d.maxHp;
      p.mana = d.maxMana;
      this.rings.push({ x: p.x, y: p.y, t: 0, life: 1, radius: 2.5, color: "rgba(255,220,120," });
      this.events.levelUp(p.level);
      this.events.sound("levelup");
      this.m("level_up", { level: p.level, xp: p.xp, kills: p.kills, max_floor: this.maxFloor });
      this.metricSnapshot("level_up");
      // v1.49: Hilde's stock follows your new level when you ding in camp
      if (this.inTown) this.restock();
    }
    this.events.changed();
  }

  // ------------------------------------------------------------------ monsters
  private updateMonsters(dt: number, d: Derived) {
    const p = this.player;
    const ptx = Math.floor(p.x);
    const pty = Math.floor(p.y);
    const pi = idx(ptx, pty);
    if (pi !== this.flowFrom) {
      bfs(this.level, ptx, pty, this.flow);
      this.flowFrom = pi;
    }
    for (const m of this.monsters) {
      if (m.dummy) {
        // v1.3: the training dummy stands still and never fights; hits only wobble it
        // v1.31: ailments are allowed to show (chill, freeze, slow, taken, damp) and wear off on real time
        m.flash = Math.max(0, m.flash - dt * 5);
        m.kx = m.ky = 0;
        const home = m.home ?? DUMMY_POS;
        m.x = home.x;
        m.y = home.y;
        m.stunT = m.fearT = 0;
        if (m.chillT) m.chillT = Math.max(0, m.chillT - dt);
        if (m.frozenT) m.frozenT = Math.max(0, m.frozenT - dt);
        if (m.slow && m.slow.t > 0) {
          m.slow.t = Math.max(0, m.slow.t - dt);
          if (m.slow.t <= 0) m.slow = undefined;
        }
        if (m.taken && m.taken.t > 0) {
          m.taken.t = Math.max(0, m.taken.t - dt);
          if (m.taken.t <= 0) m.taken = undefined;
        }
        if (m.damp && m.damp.t > 0) {
          m.damp.t = Math.max(0, m.damp.t - dt);
          if (m.damp.t <= 0) m.damp = undefined;
        }
        m.state = "idle";
        m.hp = m.maxHp;
        continue;
      }
      // v1.0: Cold Arrow slows a monster to half speed (all its timers too); freezes and Inner Sight wear off
      // v1.30: a shared slow (e.g. Ash and Ice) also cuts action and movement; the stronger cut wins
      let mscale = 1;
      if (m.chillT && m.chillT > 0) mscale = Math.min(mscale, CHILL_SPEED[freezeTier(m.def.rank, m.elite)]);
      if (m.slow && m.slow.t > 0) mscale = Math.min(mscale, 1 - m.slow.pct);
      const mdt = dt * mscale;
      if (m.chillT) m.chillT = Math.max(0, m.chillT - dt);
      if (m.slow && m.slow.t > 0) {
        m.slow.t = Math.max(0, m.slow.t - dt);
        if (m.slow.t <= 0) m.slow = undefined;
      }
      if (m.frozenT) m.frozenT = Math.max(0, m.frozenT - dt);
      if (m.sight && m.sight.t > 0) m.sight.t -= dt;
      m.flash = Math.max(0, m.flash - mdt * 5);
      if (m.state === "dead") {
        m.deadT += mdt;
        if (Math.abs(m.kx) + Math.abs(m.ky) > 0.05) {
          this.moveEntity(m, m.kx * mdt, m.ky * mdt, wallR(m) * 0.6);
          m.kx *= Math.exp(-8 * mdt);
          m.ky *= Math.exp(-8 * mdt);
        }
        continue;
      }
      // knockback
      if (Math.abs(m.kx) + Math.abs(m.ky) > 0.05) {
        this.moveEntity(m, m.kx * mdt, m.ky * mdt, wallR(m));
        m.kx *= Math.exp(-9 * mdt);
        m.ky *= Math.exp(-9 * mdt);
      }
      m.atkT = Math.max(0, m.atkT - mdt);
      if (m.stunT > 0) {
        m.stunT -= dt;
        if (m.state === "attack") m.state = "chase";
        continue;
      }
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      if (p.dead) {
        if (m.state !== "idle") m.state = "idle";
      }
      if (m.taunt.t > 0) m.taunt.t -= mdt;
      if (m.bcry.t > 0) m.bcry.t -= mdt;
      if (m.damp && m.damp.t > 0) {
        m.damp.t -= mdt;
        if (m.damp.t <= 0) m.damp = undefined;
      }
      if (m.taken && m.taken.t > 0) {
        m.taken.t -= mdt;
        if (m.taken.t <= 0) m.taken = undefined;
      }
      // Grim Ward: monsters near a totem are frightened away from it (bosses ignore it)
      if (this.wards.length && m.def.rank === "normal") {
        for (const w of this.wards) {
          if (Math.hypot(m.x - w.x, m.y - w.y) < w.radius) {
            m.fearT = Math.max(m.fearT, 0.4);
            m.flee = { x: w.x, y: w.y };
          }
        }
      }
      if (m.fearT > 0) {
        m.fearT -= mdt;
        const fx = m.x - (m.flee ? m.flee.x : p.x);
        const fy = m.y - (m.flee ? m.flee.y : p.y);
        const fd = Math.hypot(fx, fy);
        if (fd > 0.01) {
          this.moveEntity(m, (fx / fd) * m.def.speed * 1.1 * mdt, (fy / fd) * m.def.speed * 1.1 * mdt, wallR(m));
          m.fx = fx / fd;
          m.fy = fy / fd;
          m.walkPhase += mdt * m.def.speed * 4;
        }
        if (m.state === "attack") m.state = "chase";
        if (m.fearT <= 0) m.flee = null;
        continue;
      }
      // v1.0: Decoy / Valkyrie draw this monster's attacks
      const lure = !p.dead ? this.lureFor(m) : null;
      if (lure) {
        if (m.state === "idle") this.aggroPack(m);
        m.state = "chase";
        const lx = lure.x - m.x;
        const ly = lure.y - m.y;
        const ld = Math.hypot(lx, ly) || 1;
        const lreach = (m.def.behavior === "ranged" ? Math.min(m.def.reach, 5) : m.def.reach + m.def.radius + 0.3);
        m.fx = lx / ld;
        m.fy = ly / ld;
        if (ld > lreach) {
          this.moveEntity(m, (lx / ld) * m.def.speed * mdt, (ly / ld) * m.def.speed * mdt, wallR(m));
          m.walkPhase += mdt * m.def.speed * 4;
        } else if (m.atkT <= 0) {
          m.atkT = m.def.atkInterval;
          lure.hp -= rand(m.dmgMin, m.dmgMax) * this.weaken(m);
          for (let k = 0; k < 3; k++) this.spark(lure.x, lure.y, lure.kind === "valkyrie" ? "#bcd8ff" : "#ffe8c0", 2);
        }
        continue;
      }
      if (m.state === "idle") {
        if (!p.dead && dist < m.def.aggro && !m.leashed && lineOfSight(this.level, m.x, m.y, p.x, p.y)) {
          this.aggroPack(m);
          if (m.def.rank !== "normal") this.events.sound("boss_aggro");
        } else if (m.leashed && m.homeFlow) {
          // v1.0.1: a leashed boss walks back to its room (around walls); v1.1: it heals only once it is home
          const step = this.flowStep(m, m.homeFlow);
          if (!step) {
            m.leashed = false;
            m.homeFlow = undefined;
            m.hp = m.maxHp;
          } else {
            this.moveEntity(m, step.x * m.def.speed * mdt, step.y * m.def.speed * mdt, wallR(m));
            m.fx = step.x;
            m.fy = step.y;
            m.walkPhase += mdt * m.def.speed * 4;
          }
          continue;
        } else {
          // wander near home
          m.wanderT -= mdt;
          if (m.wanderT <= 0) {
            m.wanderT = rand(2, 5);
            const nx = m.homeX + rand(-1.5, 1.5);
            const ny = m.homeY + rand(-1.5, 1.5);
            if (isFloor(this.level, Math.floor(nx), Math.floor(ny))) {
              m.wx = nx;
              m.wy = ny;
            }
          }
          const wdx = m.wx - m.x;
          const wdy = m.wy - m.y;
          const wd = Math.hypot(wdx, wdy);
          if (wd > 0.15) {
            const s = m.def.speed * 0.4;
            this.moveEntity(m, (wdx / wd) * s * mdt, (wdy / wd) * s * mdt, wallR(m));
            m.fx = wdx / wd;
            m.fy = wdy / wd;
            m.walkPhase += mdt * s * 4;
          }
          continue;
        }
      }
      if (m.def.rank !== "normal") {
        // v1.0.1: bosses chase you out of their room; they give up only when you are more than BOSS_LEASH steps
        // (walking distance) from their room, then walk home and heal back to full on the way
        // v1.1: ...and only after BOSS_GIVE_UP seconds without being hit and without seeing you
        const hd = this.flow[idx(Math.floor(m.homeX), Math.floor(m.homeY))];
        const unseen = hd > BOSS_LEASH && !lineOfSight(this.level, m.x, m.y, p.x, p.y);
        m.lostT = unseen ? (m.lostT ?? 0) + mdt : 0;
        if (m.lostT >= BOSS_GIVE_UP && this.time - m.lastHurt >= BOSS_GIVE_UP) {
          m.lostT = 0;
          m.state = "idle";
          m.wx = m.homeX;
          m.wy = m.homeY;
          if (!m.homeFlow) m.homeFlow = bfs(this.level, Math.floor(m.homeX), Math.floor(m.homeY));
          m.leashed = true;
          continue;
        }
        m.leashed = false;
      } else {
        // v1.1: monsters give up once you have been out of sight for CHASE_LOST_S seconds and are more than
        // CHASE_LOST_DIST tiles away (was: any time you were more than 20 tiles away)
        const far = dist > CHASE_LOST_DIST && this.time - m.lastHurt > 1 && !lineOfSight(this.level, m.x, m.y, p.x, p.y);
        m.lostT = far ? (m.lostT ?? 0) + mdt : 0;
        if (m.lostT >= CHASE_LOST_S) {
          m.lostT = 0;
          m.state = "idle";
          m.wx = m.homeX;
          m.wy = m.homeY;
          continue;
        }
      }
      const ranged = m.def.behavior === "ranged";
      const reach = ranged ? m.def.reach : m.def.reach + m.def.radius + p.r;
      m.cd = Math.max(0, m.cd - mdt);
      if (m.slamT && m.slamT > 0) {
        m.slamT -= mdt;
        continue;
      }
      // exploder: lit fuse, then burst
      if (m.fuse >= 0) {
        m.fuse -= mdt;
        m.flash = 0.6 + 0.4 * Math.sin(this.time * 40);
        if (m.fuse <= 0) this.explode(m);
        continue;
      }
      // charging (chargers and some final bosses)
      if (m.charging > 0) {
        m.charging -= mdt;
        const sp = m.def.speed * (m.def.rank === "final" ? 4 : 3.2);
        const ox = m.x;
        const oy = m.y;
        this.moveEntity(m, m.cdx * sp * mdt, m.cdy * sp * mdt, wallR(m));
        m.walkPhase += mdt * sp * 4;
        if (Math.random() < 0.6) this.spark(m.x, m.y, "#c8b080", 1.5);
        const hitR = m.def.reach + m.def.radius + p.r;
        if (dist <= hitR && !p.dead) {
          m.charging = 0;
          m.atkT = m.def.atkInterval;
          this.monsterHit(m, d, BAL.charge);
          const l = dist || 1;
          // v1.68 Steady: a shield stops the shove (the hit still lands)
          if (!this.steady()) this.moveEntity(p, (dx / l) * 0.6, (dy / l) * 0.6, p.r);
        } else if (Math.hypot(m.x - ox, m.y - oy) < sp * mdt * 0.3) m.charging = 0;
        continue;
      }
      if (m.state !== "attack" && !p.dead) {
        const los = dist < 9 && lineOfSight(this.level, m.x, m.y, p.x, p.y);
        // final boss specials
        if (m.def.specials && m.cd <= 0 && los) {
          this.bossSpecial(m, dx, dy, dist);
          continue;
        }
        // v0.9.4: level bosses slam the ground when you're close (a red ring warns first)
        if (m.def.rank === "boss" && m.cd <= 0 && dist < 2.4 && los) {
          this.bossSlam(m);
          m.cd = slamEvery(this.floor);
          continue;
        }
        if (m.def.behavior === "charger" && m.cd <= 0 && dist > 2.5 && dist < 7 && los && this.time >= this.graceUntil) {
          this.startCharge(m, dx, dy, dist);
          continue;
        }
        if (m.def.behavior === "exploder" && dist <= m.def.reach + m.def.radius + p.r) {
          m.fuse = m.def.windup;
          continue;
        }
      }
      if (m.state === "attack") {
        m.windT -= mdt;
        if (dist > 0.01) {
          m.fx = dx / dist;
          m.fy = dy / dist;
        }
        if (m.windT <= 0) {
          m.state = "chase";
          m.atkT = m.def.atkInterval;
          if (ranged) {
            if (!p.dead) this.fireShot(m, Math.atan2(dy, dx));
          } else if (dist <= reach + 0.35 && !p.dead) this.monsterHit(m, d);
        }
        continue;
      }
      // ranged: back off when you get close, shoot when in range and in sight
      if (ranged && dist < 3 && m.atkT > 0.3 && lineOfSight(this.level, m.x, m.y, p.x, p.y)) {
        const sp = m.def.speed * 0.85;
        this.moveEntity(m, (-dx / dist) * sp * mdt, (-dy / dist) * sp * mdt, wallR(m));
        m.fx = dx / dist;
        m.fy = dy / dist;
        m.walkPhase += mdt * sp * 4;
        continue;
      }
      if (ranged && dist <= reach && !lineOfSight(this.level, m.x, m.y, p.x, p.y)) {
        // no clear shot: walk closer
      } else if (dist <= reach) {
        if (m.atkT <= 0) {
          m.state = "attack";
          m.windT = m.def.windup;
        }
        if (dist > 0.01) {
          m.fx = dx / dist;
          m.fy = dy / dist;
        }
        continue;
      }
      let mx = 0;
      let my = 0;
      if (dist < 4 && lineOfSight(this.level, m.x, m.y, p.x, p.y)) {
        mx = dx / dist;
        my = dy / dist;
      } else {
        const tx = Math.floor(m.x);
        const ty = Math.floor(m.y);
        let best = this.flow[idx(tx, ty)];
        let bx = 0;
        let by = 0;
        for (let oy = -1; oy <= 1; oy++)
          for (let ox = -1; ox <= 1; ox++) {
            if (!ox && !oy) continue;
            const nx = tx + ox;
            const ny = ty + oy;
            if (!isFloor(this.level, nx, ny)) continue;
            if (ox && oy && (!isFloor(this.level, tx + ox, ty) || !isFloor(this.level, tx, ty + oy))) continue;
            const v = this.flow[idx(nx, ny)];
            if (v < best) {
              best = v;
              bx = ox;
              by = oy;
            }
          }
        if (bx || by) {
          const gx = tx + bx + 0.5 - m.x;
          const gy = ty + by + 0.5 - m.y;
          const gl = Math.hypot(gx, gy) || 1;
          mx = gx / gl;
          my = gy / gl;
        } else {
          mx = dx / dist;
          my = dy / dist;
        }
      }
      // separation from other monsters
      for (const o of this.monsters) {
        if (o === m || o.state === "dead") continue;
        const sx = m.x - o.x;
        const sy = m.y - o.y;
        const sd = Math.hypot(sx, sy);
        const min = m.def.radius + o.def.radius + 0.05;
        if (sd < min && sd > 0.001) {
          mx += (sx / sd) * (min - sd) * 3;
          my += (sy / sd) * (min - sd) * 3;
        }
      }
      const ml = Math.hypot(mx, my) || 1;
      const sp = m.def.speed;
      this.moveEntity(m, (mx / ml) * sp * mdt, (my / ml) * sp * mdt, wallR(m));
      m.fx = mx / ml;
      m.fy = my / ml;
      m.walkPhase += mdt * sp * 4;
    }
  }

  private monsterHit(m: Monster, d: Derived, mult = 1) {
    const k = mult * this.weaken(m);
    this.hurtPlayer({ ar: m.ar, mlvl: m.mlvl, dmgMin: m.dmgMin * k, dmgMax: m.dmgMax * k, elem: m.def.elem, big: m.def.rank !== "normal" }, d, true, "melee", m);
  }

  /** Damage multiplier from Taunt and Battle Cry on a monster. */
  weaken(m: Monster): number {
    let k = 1;
    if (m.taunt.t > 0) k *= 1 - m.taunt.pct / 100;
    if (m.bcry.t > 0) k *= 1 - m.bcry.dmg / 100;
    if (m.damp && m.damp.t > 0) k *= 1 - m.damp.dmg / 100;
    return k;
  }
  /** v1.27: a shared damage-dealt cut that follows the monster. Stronger rate wins; the timer refreshes. */
  applyDamp(m: Monster, dmg: number, t: number) {
    if (m.state === "dead" || dmg <= 0 || t <= 0) return;
    const cur = m.damp;
    if (cur && cur.t > 0) {
      cur.t = Math.max(cur.t, t);
      cur.dmg = Math.max(cur.dmg, dmg);
    } else m.damp = { t, dmg };
  }
  /** v1.28: shared damage-taken debuff. Stronger of each channel wins; the timer refreshes. */
  applyTaken(m: Monster, t: number, amt: { fire?: number; cold?: number; light?: number; all?: number }) {
    if (m.state === "dead" || t <= 0) return;
    const cur = m.taken;
    if (cur && cur.t > 0) {
      cur.t = Math.max(cur.t, t);
      if (amt.fire != null) cur.fire = Math.max(cur.fire ?? 0, amt.fire);
      if (amt.cold != null) cur.cold = Math.max(cur.cold ?? 0, amt.cold);
      if (amt.light != null) cur.light = Math.max(cur.light ?? 0, amt.light);
      if (amt.all != null) cur.all = Math.max(cur.all ?? 0, amt.all);
    } else m.taken = { t, ...amt };
  }
  /** v1.30: shared movement/action slow. Stronger rate wins; the timer refreshes. */
  applySlow(m: Monster, t: number, pct: number) {
    if (m.state === "dead" || t <= 0 || pct <= 0) return;
    const cur = m.slow;
    if (cur && cur.t > 0) {
      cur.t = Math.max(cur.t, t);
      cur.pct = Math.max(cur.pct, pct);
    } else m.slow = { t, pct };
  }
  /** Multiplier on damage this monster takes from an element (1 = none). */
  takenMul(m: Monster, elem: Elem): number {
    const cur = m.taken;
    if (!cur || cur.t <= 0) return 1;
    const chan = elem === "fire" ? cur.fire : elem === "cold" ? cur.cold : elem === "light" ? cur.light : 0;
    return 1 + (cur.all ?? 0) + (chan ?? 0);
  }

  /** Elemental damage left after resistance (resists cap at 75%). */
  static afterRes(dmg: number, elem: Elem, d: Pick<Derived, "res">): number {
    if (elem === "phys") return dmg;
    const r = Math.min(75, d.res[elem]);
    return dmg * (1 - r / 100);
  }

  /**
   * Damage the player. Physical damage rolls to hit against defense; elemental damage is cut by the
   * matching resist. Cold chills (slower movement), poison deals part of the damage over time.
   */
  hurtPlayer(src: { ar: number; mlvl: number; dmgMin: number; dmgMax: number; elem: Elem; big: boolean }, d: Derived, _roll: boolean, how: "melee" | "missile" | "area" = "melee", from?: Monster) {
    const p = this.player;
    if (p.dead || p.action?.type === "leap" || p.action?.type === "zip") return; // v1.77: untouchable while zipping
    // v1.0 Amazon: Dodge (melee, standing or attacking), Avoid (missiles), Evade (anything while moving)
    if (how !== "area") {
      const moving = p.moving;
      const word =
        how === "melee" && !moving && chance(dodgeChance(this.skillLevel("dodge")) / 100) ? "Dodge"
        : how === "missile" && chance(avoidChance(this.skillLevel("avoid")) / 100) ? "Avoid"
        : moving && chance(evadeChance(this.skillLevel("evade")) / 100) ? "Evade"
        : null;
      if (word) {
        this.floatAt(p.x, p.y, word, "#d8e8ff", 13);
        this.events.sound("whiff");
        return;
      }
    }
    // v1.55: armor no longer makes monsters miss (every attack that reaches you lands; `roll` and `ar` are kept for the
    // callers but unused). Instead armor absorbs a share of the physical damage of a hit that lands (armorReduction).
    let dmg = Math.max(1, Math.round(Game.afterRes(rand(src.dmgMin, src.dmgMax + 0.99), src.elem, d) * (src.elem === "phys" ? 1 - armorReduction(d.def, src.mlvl) : 1)));
    if (src.elem === "poison") {
      // a third now, the rest over 2.5 s
      const now = Math.max(1, Math.round(dmg / 3));
      p.poison = { t: 2.5, dps: Math.max(p.poison.t > 0 ? p.poison.dps : 0, (dmg - now) / 2.5) };
      dmg = now;
      this.events.sound("poison");
    } else if (src.elem === "cold") {
      p.chillT = 1.5 * (this.steady() ? BAL.steadyChill : 1); // v1.68 Steady: half as long with a shield
      this.events.sound("chill");
    }
    // v1.6 Sorceress: cold armors strike back, Energy Shield takes its share from mana
    if (p.sb) dmg = Math.round(sorcOnHurt(this as unknown as SorcHost, dmg, how, from));
    if (p.bz) dmg = this.bzOnHurt(dmg, how, from, d);
    if (p.wl) WLG.wlOnHurt(this as unknown as WLG.WlHost, dmg, how, from);
    this.mHurt(dmg, src, from);
    this.lastHitPct = dmg / Math.max(1, d.maxHp);
    p.hp -= dmg;
    // v1.68: small hits (under 10% of max life) don't shake the screen or flash it red; the number, sparks and sound stay
    const quiet = dmg < BAL.quietHitPct * d.maxHp;
    if (!quiet) p.flash = 1;
    this.floatAt(p.x, p.y, `-${dmg}`, ELEM_COLOR[src.elem], 15);
    for (let i = 0; i < 6; i++) this.spark(p.x, p.y, src.elem === "phys" ? "#9a1410" : ELEM_COLOR[src.elem], 2.5);
    this.events.sound("hurt");
    if (!quiet) this.events.shake(src.big ? 6 : 3);
    if (p.hp <= 0) this.die();
  }

  /** Chill wears off; poison ticks. */
  private updateAilments(dt: number) {
    const p = this.player;
    p.chillT = Math.max(0, p.chillT - dt);
    if (p.poison.t > 0) {
      const step = Math.min(dt, p.poison.t);
      p.poison.t -= step;
      p.hp -= p.poison.dps * step;
      if (this.fs) this.fs.dmg += p.poison.dps * step;
      if (Math.random() < dt * 6) this.spark(p.x, p.y, ELEM_COLOR.poison, 1.2);
      if (p.hp <= 0) {
        if (this.lastHit) this.lastHit = { ...this.lastHit, elem: "poison", dot: true };
        this.die();
      }
    }
  }

  private fireShot(m: Monster, ang: number, spread = 0) {
    const s = m.def.shot ?? { speed: 8, range: 9, look: "bolt" as const, color: ELEM_COLOR[m.def.elem] };
    const a = ang + spread;
    const final = m.def.rank === "final";
    this.shots.push({
      x: m.x + Math.cos(a) * m.def.radius, y: m.y + Math.sin(a) * m.def.radius, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed,
      dist: 0, range: s.range, dmgMin: m.dmgMin * (final ? finalBoltMul(this.floor) : 1) * this.weaken(m), dmgMax: m.dmgMax * (final ? finalBoltMul(this.floor) : 1) * this.weaken(m), ar: m.ar, mlvl: m.mlvl,
      elem: m.def.elem, look: s.look, color: s.color, t: 0, big: final,
    });
    this.snd(s.look === "arrow" ? "shoot" : "bolt", "enemy");
  }

  private updateShots(dt: number, d: Derived) {
    const p = this.player;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      // v1.0 Slow Missiles: a third of the speed near the hero
      const k = p.buffs.slowm && Math.hypot(s.x - p.x, s.y - p.y) < 10 ? 1 / 3 : 1;
      s.t += dt * k;
      s.x += s.vx * dt * k;
      s.y += s.vy * dt * k;
      s.dist += Math.hypot(s.vx, s.vy) * dt * k;
      let gone = s.dist > s.range || !isFloor(this.level, Math.floor(s.x), Math.floor(s.y));
      if (!gone && !p.dead && Math.hypot(s.x - p.x, s.y - p.y) < p.r + 0.22) {
        this.hurtPlayer(s, d, true, "missile");
        gone = true;
      }
      if (gone) {
        for (let k = 0; k < 4; k++) this.spark(s.x, s.y, s.color, 1.6);
        this.shots.splice(i, 1);
      }
    }
  }

  private updateNovas(dt: number, d: Derived) {
    const p = this.player;
    for (let i = this.novas.length - 1; i >= 0; i--) {
      const n = this.novas[i];
      n.t += dt;
      if (!n.done && n.t >= n.warn) {
        n.done = true;
        this.rings.push({ x: n.x, y: n.y, t: 0, life: 0.5, radius: n.radius, color: n.elem === "poison" ? "rgba(140,224,74," : "rgba(255,140,50," });
        for (let k = 0; k < 24; k++) this.spark(n.x + rand(-n.radius, n.radius) * 0.7, n.y + rand(-n.radius, n.radius) * 0.7, ELEM_COLOR[n.elem], 2.5);
        this.events.sound("nova");
        this.events.shake(5);
        if (!p.dead && Math.hypot(p.x - n.x, p.y - n.y) <= n.radius + p.r) this.hurtPlayer({ ar: 0, mlvl: n.ml ?? 1, dmgMin: n.dmgMin, dmgMax: n.dmgMax, elem: n.elem, big: true }, d, false, "area");
      }
      if (n.t > n.warn + 0.5) this.novas.splice(i, 1);
    }
  }

  /** An exploder goes off: a short-warning burst around it, then it's gone (no loot when it blows itself up). */
  private explode(m: Monster) {
    this.novas.push({ x: m.x, y: m.y, t: 0.25, warn: 0.25, radius: 1.8, elem: m.def.elem, ml: m.mlvl, dmgMin: m.dmgMin * BAL.exploder, dmgMax: m.dmgMax * BAL.exploder, done: false });
    m.hp = 0;
    m.state = "dead";
    m.deadT = 0;
    m.fuse = -1;
    m.searched = true;
    this.events.sound("explode");
  }

  private startCharge(m: Monster, dx: number, dy: number, dist: number) {
    m.cdx = dx / dist;
    m.cdy = dy / dist;
    m.fx = m.cdx;
    m.fy = m.cdy;
    m.charging = Math.min(1.1, dist / (m.def.speed * (m.def.rank === "final" ? 4 : 3.2)) + 0.25);
    m.cd = m.def.rank === "final" ? 3 : 4;
    this.events.sound("charge");
  }

  /**
   * v0.9.4: a telegraphed ground slam. The boss stops and raises its weapon while a red ring grows on the floor
   * (slamWarn: 1.5 s on floor 1 down to 0.8 s at floor 60, v1.7.3), then the ring bursts for a big hit
   * (~1.5x a normal hit). Step out of the ring to take nothing.
   */
  bossSlam(m: Monster) {
    const final = m.def.rank === "final";
    const warn = slamWarn(this.floor);
    this.novas.push({ x: m.x, y: m.y, t: 0, warn, radius: final ? 2.4 : 2.0, elem: "phys", ml: m.mlvl, dmgMin: m.dmgMin * 1.4 * this.weaken(m), dmgMax: m.dmgMax * 1.6 * this.weaken(m), done: false });
    m.slamT = warn;
    m.atkT = Math.max(m.atkT, warn + 0.35);
    m.state = "chase";
    this.events.sound("nova_warn");
  }

  /** Final bosses take turns through their special attacks. */
  private bossSpecial(m: Monster, dx: number, dy: number, dist: number) {
    const sp = m.def.specials!;
    const kind = sp[m.spIdx++ % sp.length];
    m.cd = 3.0; // v0.9.4: was 3.6
    if (kind === "nova") {
      this.novas.push({ x: m.x, y: m.y, t: 0, warn: 1.0, radius: 3.2, elem: m.def.elem, ml: m.mlvl, dmgMin: m.dmgMin * 1.2, dmgMax: m.dmgMax * 1.3, done: false });
      this.events.sound("nova_warn");
    } else if (kind === "bolts") {
      const a = Math.atan2(dy, dx);
      for (let i = -2; i <= 2; i++) this.fireShot(m, a, i * 0.22);
    } else if (kind === "charge") {
      if (dist > 1.6 && this.time >= this.graceUntil) this.startCharge(m, dx, dy, dist);
      else m.cd = 0.5;
    } else if (kind === "slam") {
      if (dist < 2.6) this.bossSlam(m);
      else m.cd = 0.5;
    } else if (kind === "summon") {
      const alive = this.monsters.filter((o) => o.minion && o.state !== "dead").length;
      const kindOf: MonsterKind = actDef(this.floor).summon ?? (actOf(this.floor) === 3 ? "flayer" : "imp");
      for (let i = 0; i < Math.min(3, 8 - alive); i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random();
        const x = m.x + Math.cos(a) * 1.2;
        const y = m.y + Math.sin(a) * 1.2;
        if (this.blocked(x, y, 0.2)) continue;
        const o = this.spawn(kindOf, Math.max(1, m.mlvl - 3), x, y, m.pack);
        o.minion = true;
        o.state = "chase";
        for (let k = 0; k < 8; k++) this.spark(x, y, m.def.blood, 2);
      }
      this.events.sound("summon");
    }
  }

  private die() {
    const p = this.player;
    const was = p.dead;
    p.hp = 0;
    p.dead = true;
    p.action = null;
    p.moveTarget = null;
    this.events.sound("death");
    this.events.died();
    if (!was) this.mDeath();
  }

  /** After death you wake up in town, like Diablo II, minus 10% of the gold you carry (stash gold is safe). */
  respawn() {
    const p = this.player;
    // v1.8.1: dying in the tower ends the run (the next entry starts on floor 1)
    if (isTower(this.floor) && !this.inTown) this.endTowerRun("You fell in the tower");
    const lost = Math.floor(p.gold * 0.1);
    p.gold -= lost;
    p.healLeft = 0;
    p.manaLeft = 0;
    this.goTown(true);
    this.events.toast(lost ? `You wake up in camp. You lost ${lost} gold.` : "You wake up in camp.");
    this.events.changed();
  }

  // ------------------------------------------------------------------ items
  dropAt(x: number, y: number, g: Omit<GroundItem, "id" | "x" | "y" | "t">) {
    let gx = x;
    let gy = y;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.3, 0.9);
      const nx = x + Math.cos(a) * r;
      const ny = y + Math.sin(a) * r;
      if (!this.blocked(nx, ny, 0.15)) {
        gx = nx;
        gy = ny;
        break;
      }
    }
    if (this.fs && g.item && !BASE_BY_ID[g.item.baseId].potion) this.fs.drops[g.item.q ?? "normal"] = (this.fs.drops[g.item.q ?? "normal"] ?? 0) + 1;
    this.ground.push({ id: this.nextId++, x: gx, y: gy, t: 0, ...g });
    if (g.item) this.snd("drop", BASE_BY_ID[g.item.baseId]?.potion ? "potion" : g.item.q ?? "normal");
  }

  /** Tap on a ground item: pick up if close, otherwise walk to it. */
  tapGround(g: GroundItem) {
    const p = this.player;
    if (p.dead) return;
    if (Math.hypot(g.x - p.x, g.y - p.y) < 1.6) this.pickUp(g);
    else p.moveTarget = g;
  }

  beltCap(): number {
    const b = this.player.equip.belt;
    return BASE_POTS + (b ? beltSlotsOf(b) : 0);
  }

  pickUp(g: GroundItem): boolean {
    const p = this.player;
    if (g.artifact) {
      const a = ARTIFACT_BY_ID[g.artifact];
      if (a && !p.artifacts.some((f) => f.id === a.id)) {
        p.artifacts.push({ id: a.id, at: Date.now(), level: p.level });
        this.floatAt(g.x, g.y, a.name, ARTIFACT_COLOR, 15);
        this.rings.push({ x: p.x, y: p.y, t: 0, life: 1.2, radius: 2.8, color: "rgba(255,170,60," });
        this.events.toast(`Artifact found: ${a.name} — see Artifacts`);
        this.events.sound("artifact");
      }
      this.ground.splice(this.ground.indexOf(g), 1);
      this.events.changed();
      return true;
    }
    if (g.gold) {
      p.gold += g.gold;
      if (this.fs) this.fs.goldIn += g.gold;
      this.floatAt(g.x, g.y, `+${g.gold} gold`, "#e8c547", 13);
      this.events.sound("gold");
    } else if (g.item) {
      const b = BASE_BY_ID[g.item.baseId];
      if (b.potion) {
        if (b.potion === "mp" && !this.usesMana()) {
          this.events.toast("You don't use mana potions");
          this.events.sound("nomana");
          return false;
        }
        // v1.6.3: a (stack of) potion(s) fills the belt first, then tops up backpack stacks, then new cells
        let n = potQty(g.item);
        const toBelt = Math.max(0, Math.min(n, this.beltCap() - (b.potion === "hp" ? p.hpPots : p.mpPots)));
        if (b.potion === "hp") p.hpPots += toBelt;
        else p.mpPots += toBelt;
        n -= toBelt;
        if (n > 0) n = addPotions(p.bag, b.id, n, makeItem);
        if (n > 0) {
          g.item.qty = n;
          if (n < potQty(g.item) || toBelt) this.events.changed();
          this.events.toast("Not enough room in your bag");
          this.events.sound("nomana");
          return false;
        }
      } else if (!addItem(p.bag, g.item)) {
        this.events.toast("Not enough room in your bag");
        this.events.sound("nomana");
        return false;
      }
      if (p.unclaimed?.length) p.unclaimed = p.unclaimed.filter((q) => q.uid !== g.item!.uid);
      this.floatAt(g.x, g.y, itemName(g.item), QUALITY_COLOR[qualityOf(g.item)], 13);
      this.snd("pickup", BASE_BY_ID[g.item.baseId]?.potion ? "potion" : BASE_BY_ID[g.item.baseId]?.kind ?? "");
    }
    this.ground.splice(this.ground.indexOf(g), 1);
    this.events.changed();
    return true;
  }

  bagEntry(uid: number) {
    return this.player.bag.find((e) => e.item.uid === uid) ?? null;
  }

  /** v1.25: does this class use a build-and-spend bar (not mana) under the hero? */
  hasResourceBar(): boolean {
    return !!CLASS_DEF[this.player.cls]?.resource;
  }
  /** Data-driven: false for classes that do not use mana (the Wizard). Hides mana potions, +mana and mana leech. */
  usesMana(): boolean {
    return classUsesMana(this.player.cls);
  }
  /** v1.34: max of the class resource: its base plus the gear's +mana (the Wizard's +mana is +max Arcane) */
  resourceMax(): number {
    const r = CLASS_DEF[this.player.cls]?.resource;
    return r ? r.max + this.gear("mana") : 0;
  }
  /** v1.34: passive resource regen per second: the same rule as mana (1/45 of the +mana per second, times the class multiplier); 0 base */
  resourceRegen(): number {
    const r = CLASS_DEF[this.player.cls]?.resource;
    return r ? resourceRegenPerSec(this.gear("mana"), CLASS_DEF[this.player.cls].manaRegen ?? 1) : 0;
  }
  resourceName(): string {
    return CLASS_DEF[this.player.cls]?.resource?.name ?? "Arcane";
  }
  resourceColor(): string {
    return CLASS_DEF[this.player.cls]?.resource?.color ?? "#d450ff";
  }
  /** v1.3.2: Diablo II rule: the Barbarian dual wields one-handed weapons, the Amazon never does. */
  canDualWield(): boolean {
    return this.player.cls === "barbarian" || this.player.cls === "berserker";
  }
  /** v1.6: why a weapon can't go in this hero's off-hand */
  noDualMsg(): string {
    return NO_DUAL_MSG[this.player.cls] ?? AMAZON_OFFHAND_MSG;
  }
  /**
   * v1.3.2: an Amazon with a weapon in her off-hand (saves from before v1.3.2) has it moved to the bag; if the bag is
   * full it waits in player.unclaimed, and placeUnclaimed() puts it in the stash or on the ground in camp. Never deleted.
   * Returns what was moved (for the toast).
   */
  clearAmazonOffhand(): { item: Item; to: "bag" | "unclaimed" | "stash" | "ground" } | null {
    const p = this.player;
    const it = p.equip.off;
    if (this.canDualWield() || !isWeaponItem(it)) return null;
    delete p.equip.off;
    p.nextHand = 0;
    if (addItem(p.bag, it!)) {
      this.offhandMoved = { item: it!, to: "bag" };
    } else {
      (p.unclaimed ??= []).push(it!);
      this.offhandMoved = { item: it!, to: "unclaimed" };
    }
    return this.offhandMoved;
  }
  /**
   * v1.4: items from before v1.4 could carry the same stat twice; merge them (keeping the higher value) everywhere the
   * hero keeps items. Returns how many items changed. Runs on every load (and on the shared stash in main.ts).
   */
  mergeDuplicates(): number {
    const p = this.player;
    const items = [...Object.values(p.equip), ...Object.values(p.altSet ?? {}), ...p.bag.map((e) => e.item), ...this.stashTabs.flatMap((tab, i) => (i === this.stashTab ? p.stash : tab).map((e) => e.item)), ...(p.unclaimed ?? [])];
    let n = 0;
    for (const it of items) if (it && mergeDuplicateMods(it) > 0) n++;
    return n;
  }
  /** v1.4: how many of this hero's items had a duplicate stat merged on load (for a one-time note) */
  mergedItems = 0;
  /** v1.3.2: set when clearAmazonOffhand moved something; main.ts shows a toast once (takeOffhandNote) */
  offhandMoved: { item: Item; to: "bag" | "unclaimed" | "stash" | "ground" } | null = null;
  /**
   * v1.3.2: items in player.unclaimed go into the stash if there is room (returns true when the stash changed, so the
   * shared stash is saved), otherwise they lie on the ground in camp next to the hero until picked up.
   */
  placeUnclaimed(): boolean {
    const p = this.player;
    if (!p.unclaimed?.length) return false;
    let stashed = false;
    for (const it of [...p.unclaimed]) {
      const s = sizeOf(it);
      let into: BagEntry[] | null = null;
      let spot: { x: number; y: number } | null = null;
      const order = [this.stashTab, ...Array.from({ length: this.stashUnlocked() }, (_, i) => i).filter((i) => i !== this.stashTab)];
      for (const i of order) {
        const list = i === this.stashTab ? p.stash : this.stashTabs[i];
        spot = findSpot(list, s.w, s.h, STASH_W, STASH_H);
        if (spot) { into = list; break; }
      }
      if (!into || !spot) continue;
      into.push({ item: it, ...spot });
      p.unclaimed = p.unclaimed.filter((q) => q !== it);
      this.ground = this.ground.filter((g) => g.item?.uid !== it.uid);
      if (this.offhandMoved?.item.uid === it.uid) this.offhandMoved.to = "stash";
      stashed = true;
    }
    if (stashed) this.stashAt = Date.now();
    this.dropUnclaimed();
    return stashed;
  }
  /** v1.3.2: unclaimed items lie on the ground in camp (each once), next to where the hero stands */
  private dropUnclaimed() {
    const p = this.player;
    if (!this.inTown || !p.unclaimed?.length) return;
    for (const it of p.unclaimed) {
      if (this.ground.some((g) => g.item?.uid === it.uid)) continue;
      this.dropAt(p.x + 0.8, p.y + 0.8, { item: it });
      if (this.offhandMoved?.item.uid === it.uid) this.offhandMoved.to = "ground";
    }
  }
  /** v1.3.2: the one-time message about a moved off-hand weapon (null when nothing moved) */
  takeOffhandNote(): string | null {
    const m = this.offhandMoved;
    if (!m) return null;
    this.offhandMoved = null;
    const where = m.to === "bag" ? "is in your bag" : m.to === "stash" ? "is in the camp stash (bag full)" : "is on the ground beside you (bag and stash full)";
    return `${CLASS_NAME[this.player.cls]}s don't dual wield: your off-hand ${itemName(m.item)} ${where}`;
  }

  /** Slots an item could go in. */
  slotsFor(it: Item): EquipSlot[] {
    const b = BASE_BY_ID[it.baseId];
    switch (b.slot) {
      case "weapon":
        return b.hands === 2 || !this.canDualWield() ? ["main"] : ["main", "off"];
      case "shield":
      case "quiver":
        return ["off"];
      case "armor":
        return ["chest"];
      case "helm":
        return ["head"];
      case "ring":
        return ["ring1", "ring2"];
      case "potion":
        return [];
      default:
        return [b.slot as EquipSlot];
    }
  }

  /** Why an item can't go in a slot, or null if it can. */
  equipError(it: Item, slot: EquipSlot): string | null {
    if (slot === "off" && isWeaponItem(it) && !this.canDualWield()) return this.noDualMsg();
    if (!this.slotsFor(it).includes(slot)) return "That doesn't go there";
    if (!this.meetsReq(it)) return "You don't meet the requirements";
    if (slot === "off" && offBlocked(this.player.equip.main, it)) return isBow(this.player.equip.main) ? "Your bow takes both hands (a quiver fits)" : "Your two-handed weapon needs both hands";
    return null;
  }

  defaultSlot(it: Item): EquipSlot | null {
    const e = this.player.equip;
    const b = BASE_BY_ID[it.baseId];
    const opts = this.slotsFor(it);
    if (!opts.length) return null;
    if (b.slot === "weapon" && b.hands === 1) {
      if (!e.main) return "main";
      if (!e.off && !isTwoHanded(e.main) && this.canDualWield()) return "off";
      return "main";
    }
    if (b.slot === "ring") return !e.ring1 ? "ring1" : !e.ring2 ? "ring2" : "ring1";
    return opts[0];
  }

  /** Equip an item from the bag. Whatever it replaces goes back into the bag. */
  equipFromBag(uid: number, slot?: EquipSlot): string | null {
    const p = this.player;
    const entry = this.bagEntry(uid);
    if (!entry) return "Item not found";
    const it = entry.item;
    const target = slot ?? this.defaultSlot(it);
    if (!target) return "You can't equip that";
    const err = this.equipError(it, target);
    if (err) return err;
    const displaced: Item[] = [];
    if (p.equip[target]) displaced.push(p.equip[target]!);
    if (target === "main" && offBlocked(it, p.equip.off) && p.equip.off) displaced.push(p.equip.off);
    const bag = p.bag.filter((e) => e !== entry);
    const placed: BagEntry[] = [];
    for (const d of displaced) {
      const s = sizeOf(d);
      const spot = fits([...bag, ...placed], s.w, s.h, entry.x, entry.y) ? { x: entry.x, y: entry.y } : findSpot([...bag, ...placed], s.w, s.h);
      if (!spot) return "Not enough room in your bag";
      placed.push({ item: d, ...spot });
    }
    p.bag = [...bag, ...placed];
    p.equip[target] = it;
    if (target === "main" && offBlocked(it, p.equip.off)) delete p.equip.off;
    p.nextHand = 0;
    this.snd("equip", "equip");
    this.clampVitals();
    this.events.changed();
    return null;
  }

  // ------------------------------------------------------------------ v1.9 weapon swap
  /** game seconds before the weapons can be swapped again */
  static readonly SWAP_CD = 1;
  /** game time the next swap is allowed */
  swapReady = 0;
  /** true while the bag shows the other set (the hands are exchanged; see withAlt) */
  viewing = false;
  /** does the hero hold anything in the other weapon set? */
  hasAltSet(): boolean {
    const a = this.player.altSet;
    return !!(a && (a.main || a.off));
  }
  private savedAlt(): { main?: Item; off?: Item } {
    const a = this.player.altSet!;
    return { ...(a.main ? { main: a.main } : {}), ...(a.off ? { off: a.off } : {}) };
  }
  /** exchange the active hands with the other set (no checks) */
  private rawSwap() {
    const p = this.player;
    const a = (p.altSet ??= {});
    const m = p.equip.main;
    const o = p.equip.off;
    if (a.main) p.equip.main = a.main;
    else delete p.equip.main;
    if (a.off) p.equip.off = a.off;
    else delete p.equip.off;
    if (m) a.main = m;
    else delete a.main;
    if (o) a.off = o;
    else delete a.off;
    if (!a.main && !a.off) delete p.altSet;
    p.nextHand = 0;
  }
  /**
   * Run `fn` with the OTHER weapon set in the hands (the bag's II / I tab uses it, so equipping, unequipping, tooltips and
   * comparisons all work on that set with the same code), then put the hands back. Vitals and hotbar are left alone.
   */
  withAlt<T>(fn: () => T): T {
    if (this.viewing) return fn();
    this.rawSwap();
    this.viewing = true;
    try {
      return fn();
    } finally {
      this.viewing = false;
      this.rawSwap();
    }
  }
  /** seconds until the next swap is allowed (0 = ready) */
  swapWait(): number {
    return Math.max(0, this.swapReady - this.time);
  }
  /**
   * v1.9 weapon swap (D2's W key): exchange main hand and off-hand with the other set. A short cooldown; an attack in
   * progress is cut off. Everything (damage, stats, +skills, bow and javelin skills) reads the active hands, so it all
   * follows. Returns a refusal or null.
   */
  swapWeapons(): string | null {
    const p = this.player;
    if (p.dead) return "You can't swap now";
    if (this.viewing) return "Close the bag first";
    if (this.swapWait() > 0) return "Swapping…";
    this.swapReady = this.time + Game.SWAP_CD;
    this.rawSwap();
    p.weaponSet = p.weaponSet === 1 ? 0 : 1;
    if (!p.weaponSet) delete p.weaponSet;
    p.action = null;
    this.snd("equip", "swap");
    const w = (it?: Item) => (it ? itemName(it) : "—");
    this.hint(`Weapon set ${p.weaponSet === 1 ? "II" : "I"}: ${w(p.equip.main)}${p.equip.off ? ` · ${w(p.equip.off)}` : ""}`);
    this.dropLostSkills(true);
    this.clampVitals();
    this.events.changed();
    return null;
  }
  /** a two-handed main hand keeps nothing in the off-hand but a quiver (saved sets from the other set's edits); extras go to the bag */
  private fixHands() {
    const p = this.player;
    if (p.equip.off && offBlocked(p.equip.main, p.equip.off)) {
      const it = p.equip.off;
      delete p.equip.off;
      if (!addItem(p.bag, it)) (p.unclaimed ??= []).push(it);
    }
  }

  /** Move an equipped item to another slot (e.g. main hand to off-hand), swapping if both fit. */
  swapEquip(a: EquipSlot, b: EquipSlot): string | null {
    const p = this.player;
    const ia = p.equip[a];
    const ib = p.equip[b];
    if (!ia || a === b) return null;
    if ((b === "off" && isWeaponItem(ia)) || (a === "off" && isWeaponItem(ib))) if (!this.canDualWield()) return this.noDualMsg();
    if (!this.slotsFor(ia).includes(b)) return "That doesn't go there";
    if (ib && !this.slotsFor(ib).includes(a)) return "Those can't swap";
    if ((b === "off" && isTwoHanded(ia)) || (a === "off" && isTwoHanded(ib))) return "Two-handed weapons go in the main hand";
    if (ib) p.equip[a] = ib;
    else delete p.equip[a];
    p.equip[b] = ia;
    p.nextHand = 0;
    this.snd("equip", "swap");
    this.events.changed();
    return null;
  }

  /** Start the Return to Town channel (always available in the crypt). */
  startRecall(): boolean {
    const p = this.player;
    if (this.inTown || p.dead || this.recall) return false;
    p.action = null;
    p.moveTarget = null;
    this.recall = { t: 0, dur: RECALL_TIME };
    this.snd("shout", "recall");
    this.events.changed();
    return true;
  }

  private finishRecall() {
    const p = this.player;
    const snap: DungeonSnap = { level: this.level, monsters: this.monsters, ground: this.ground, stairs: this.stairs, boss: this.boss, px: p.x, py: p.y };
    const floor = this.floor;
    this.goTown(true);
    const wp = this.level.waypoint;
    // portal stands next to the waypoint
    let px = wp.x + 2.2;
    let py = wp.y + 0.6;
    if (this.blocked(px, py, 0.4)) {
      px = wp.x - 2;
      py = wp.y + 0.8;
    }
    if (this.portal && isTower(this.portal.floor) && !isTower(floor)) this.endTowerRun("You opened a new portal, so the tower portal closed");
    this.portal = { x: px, y: py, floor, snap, ...(isTower(floor) ? { expires: this.now() + TOWER_PORTAL_MS } : {}) };
    this.snd("stairs", "portal_open");
    this.events.toast(
      isTower(floor) ? `Back in Ember Camp. The portal back to Pit level ${towerLevel(floor)} stays open for ${Math.round(TOWER_PORTAL_MS / 60000)} minutes.`
      : `Back in Ember Camp. The blue portal returns you to ${floorName(floor)}.`,
    );
    this.events.changed();
  }

  nearPortal(): boolean {
    const q = this.portal;
    return !!q && this.inTown && !this.player.dead && Math.hypot(q.x - this.player.x, q.y - this.player.y) < 1.8;
  }

  /** Step through the camp portal: back to the same spot, with the level as you left it. */
  usePortal(): boolean {
    const q = this.portal;
    if (!q || !this.inTown) return false;
    const s = q.snap;
    this.portal = null;
    this.floorCache.delete(q.floor);
    if (isSanctum(q.floor) && (!this.altar || this.floor !== q.floor)) this.altar = { x: s.level.bossRoom.cx + 0.5, y: s.level.bossRoom.cy + 0.5, used: !!s.boss, riseT: 0 };
    this.inTown = false;
    this.floor = q.floor;
    this.mEnter(q.floor, true, "portal");
    this.level = s.level;
    this.monsters = s.monsters;
    this.ground = s.ground;
    this.stairs = s.stairs;
    this.boss = s.boss;
    this.floaters = [];
    this.particles = [];
    this.rings = [];
    this.hammers = [];
    this.gfx = [];
    this.lashes = [];
    this.flowFrom = -1;
    const p = this.player;
    p.x = s.px;
    p.y = s.py;
    p.action = null;
    p.moveTarget = null;
    // monsters that were chasing you lose interest while you were away
    for (const m of this.monsters) if (m.state !== "dead") { m.state = "idle"; }
    this.snd("stairs", "portal");
    this.events.toast(floorName(this.floor));
    this.events.changed();
    return true;
  }

  // ------------------------------------------------------------------ v1.8.1 Sanctum altar and Endless Tower
  /** artifacts still missing for the altar (all four are needed) */
  missingArtifacts(): string[] {
    const have = new Set(this.player.artifacts.map((a) => a.id));
    return ARTIFACTS.filter((a) => !have.has(a.id)).map((a) => a.name);
  }

  nearAltar(): boolean {
    const a = this.altar;
    return !!a && !a.used && isSanctum(this.floor) && !this.inTown && !this.player.dead && Math.hypot(a.x - this.player.x, a.y - this.player.y) < 2.2;
  }

  /**
   * Place the four artifacts on the altar: it burns for ALTAR_RISE seconds (a warning ring), then Kharos rises on it.
   * The artifacts are kept (they stay in the Artifacts tab), so he can be called again on a later visit.
   */
  useAltar(): string | null {
    const a = this.altar;
    if (!a || !isSanctum(this.floor) || a.used) return "Nothing happens";
    const miss = this.missingArtifacts();
    if (miss.length) {
      const msg = `The altar needs all four artifacts. Missing: ${miss.join(", ")}.`;
      this.events.toast(msg);
      return msg;
    }
    a.used = true;
    a.riseT = ALTAR_RISE;
    this.rings.push({ x: a.x, y: a.y, t: 0, life: ALTAR_RISE, radius: 4, color: "rgba(255,210,120," });
    this.snd("artifact", "altar");
    this.events.toast("The four artifacts blaze on the altar. Stand back: Kharos rises!");
    this.events.changed();
    return null;
  }

  private updateAltar(dt: number) {
    const a = this.altar;
    if (!a || a.riseT <= 0 || !isSanctum(this.floor) || this.inTown) return;
    a.riseT -= dt;
    if (a.riseT > 0) return;
    a.riseT = 0;
    const b = this.spawnBoss(this.floor, a.x, a.y, 9999);
    b.state = "chase";
    this.boss = b;
    this.events.shake(14);
    this.snd("boss", "altar");
    this.events.changed();
  }

  nearTowerPortal(): boolean {
    return !!this.player.towerOpen && this.inTown && !this.player.dead && Math.hypot(TOWER_PORTAL_AT.x - this.player.x, TOWER_PORTAL_AT.y - this.player.y) < 1.8;
  }

  /** v1.74: start a Pit run at pit level n (any unlocked level) from camp. An older pit run is closed. */
  enterTower(n = 1): boolean {
    if (!this.player.towerOpen || !this.inTown) return false;
    n = Math.floor(n);
    if (!(n >= 1) || n > this.pitUnlocked()) return false;
    if (this.towerRun || (this.portal && isTower(this.portal.floor))) this.endTowerRun(null);
    this.towerRun = { started: this.now() };
    this.pitDone = false;
    this.goDungeon(towerFloor(n, 1));
    return true;
  }
  pitDone = false;
  /** where the pit exit portal stands (by the final boss) */
  pitExitAt: { x: number; y: number } | null = null;
  nearPitExit(): boolean {
    const e = this.pitExitAt;
    return !!e && this.pitDone && isTower(this.floor) && !this.inTown && !this.player.dead && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 1.8;
  }
  /** v1.74: the final boss of a pit run fell */
  pitClearedRun(m: Monster) {
    const n = towerLevel(this.floor);
    const p = this.player;
    const before = this.pitCleared();
    const tBefore = this.tormentUnlockedMax();
    p.pitCleared = Math.max(before, n);
    p.towerBest = Math.max(p.towerBest ?? 0, n);
    this.pitDone = true;
    this.pitExitAt = { x: m.x, y: m.y + 1.2 };
    this.stairs = null;
    let msg = m.def.name + " is slain! Pit level " + n + " cleared.";
    if (n > before) msg += " Pit level " + (n + 1) + " is unlocked.";
    const tAfter = this.tormentUnlockedMax();
    if (tAfter > tBefore) msg += " " + DIFF.tormentName(tAfter) + " is unlocked!";
    msg += " Take the portal back to Ember Camp.";
    this.events.toast(msg);
    this.m("pit_clear", { pit: n, cleared: p.pitCleared ?? 0 });
    this.events.changed();
  }
  /** v1.74: leave a cleared pit run for camp */
  leavePit(): boolean {
    if (!isTower(this.floor) || this.inTown || !this.pitDone) return false;
    this.endTowerRun(null);
    this.pitDone = false;
    this.goTown(true);
    this.events.toast("Back in Ember Camp. Pit levels cleared: " + this.pitCleared() + ". Next: Pit level " + this.pitUnlocked() + ".");
    return true;
  }

  /** The run is over: its camp portal closes and tower levels are forgotten, so the next entry starts on floor 1. */
  endTowerRun(why: string | null) {
    const had = !!this.towerRun || !!(this.portal && isTower(this.portal.floor));
    if (this.portal && isTower(this.portal.floor)) this.portal = null;
    this.towerRun = null;
    for (const f of [...this.floorCache.keys()]) if (isTower(f)) this.floorCache.delete(f);
    this.pitDone = false;
    this.pitExitAt = null;
    if (why && had) this.events.toast(`${why}. Your pit run is over (cleared: Pit level ${this.pitCleared()}).`);
    this.events.changed();
  }

  /** seconds left on an open tower portal, or null */
  portalLeft(): number | null {
    const e = this.portal?.expires;
    return e ? Math.max(0, (e - this.now()) / 1000) : null;
  }

  private updateTower() {
    const e = this.portal?.expires;
    if (e && this.now() >= e) this.endTowerRun("The tower portal has closed");
  }

  /** v1.74: the Pit has no waypoints any more (pick a pit level at the Pit gate in camp) */
  canTowerWaypoint(_floor: number): boolean {
    return false;
  }

  /** Waypoint travel: 0 = camp, n = crypt level n (if reached before), or a reached tower waypoint. */
  travel(floor: number) {
    if (floor <= 0) this.goTown();
    else if (floor <= this.maxFloor && floor <= SANCTUM_FLOOR) this.goDungeon(floor);
    else if (this.canTowerWaypoint(floor)) this.goDungeon(floor);
  }

  /** Take off an item, optionally to a chosen bag cell. */
  unequip(slot: EquipSlot, x?: number, y?: number): string | null {
    const p = this.player;
    const it = p.equip[slot];
    if (!it) return null;
    const s = sizeOf(it);
    const spot = x !== undefined && y !== undefined && fits(p.bag, s.w, s.h, x, y) ? { x, y: y! } : x === undefined ? findSpot(p.bag, s.w, s.h) : null;
    if (!spot) return x === undefined ? "Not enough room in your bag" : "It doesn't fit there";
    p.bag.push({ item: it, ...spot });
    delete p.equip[slot];
    p.nextHand = 0;
    this.snd("equip", "unequip");
    this.clampVitals();
    this.events.changed();
    return null;
  }

  // ------------------------------------------------------------------ camp stash
  stashEntry(uid: number) {
    return this.player.stash.find((e) => e.item.uid === uid);
  }

  nearStash(): boolean {
    const s = this.level.stash;
    return !!s && this.inTown && !this.player.dead && Math.hypot(s.x - this.player.x, s.y - this.player.y) < 1.9;
  }

  /** Bag → stash, at (x, y) or the first free spot. */
  toStash(uid: number, x?: number, y?: number): string | null {
    const p = this.player;
    if (!this.inTown) return "The stash is in Ember Camp";
    const e = this.bagEntry(uid);
    if (!e) return "Nothing to store";
    const { w, h } = sizeOf(e.item);
    let spot = x !== undefined && y !== undefined && fits(p.stash, w, h, x, y, -1, STASH_W, STASH_H) ? { x, y } : null;
    if (!spot && x === undefined) spot = findSpot(p.stash, w, h, STASH_W, STASH_H);
    if (!spot) return x === undefined ? "This stash tab is full" : "It doesn't fit there";
    p.bag = p.bag.filter((q) => q !== e);
    p.stash.push({ item: e.item, ...spot });
    stackPotions(p.stash); // v1.6.3
    this.stashAt = Date.now();
    this.snd("equip", "stash");
    this.events.changed();
    return null;
  }

  /** Stash → bag, at (x, y) or the first free spot. */
  fromStash(uid: number, x?: number, y?: number): string | null {
    const p = this.player;
    if (!this.inTown) return "The stash is in Ember Camp";
    const e = this.stashEntry(uid);
    if (!e) return "Nothing to take";
    const { w, h } = sizeOf(e.item);
    let spot = x !== undefined && y !== undefined && fits(p.bag, w, h, x, y) ? { x, y } : null;
    if (!spot && x === undefined) spot = findSpot(p.bag, w, h);
    if (!spot) return x === undefined ? "Your backpack is full" : "It doesn't fit there";
    const si = p.stash.indexOf(e);
    if (si >= 0) p.stash.splice(si, 1);
    p.bag.push({ item: e.item, ...spot });
    stackPotions(p.bag); // v1.6.3
    this.beltFromBag();
    this.stashAt = Date.now();
    this.snd("equip", "stash");
    this.events.changed();
    return null;
  }

  moveInStash(uid: number, x: number, y: number): boolean {
    if (!this.inTown) return false;
    const ok = moveItem(this.player.stash, uid, x, y, STASH_W, STASH_H);
    if (ok) {
      this.stashAt = Date.now();
      this.snd("equip", "stash");
      this.events.changed();
    }
    return ok;
  }

  /** Tabs open: what the highest hero's level opens, any tab already opened before, and any tab that holds items. */
  stashUnlocked(): number {
    let last = 0;
    this.stashTabs.forEach((tab, i) => { if (tab.length || (i === this.stashTab && this.player.stash.length)) last = i + 1; });
    this.stashOpen = Math.max(this.stashOpen, stashTabsUnlocked(this.stashUnlockLevel), last);
    return this.stashOpen;
  }

  /** Open another town-stash tab (0-based). A locked tab returns a short reason and nothing changes. */
  setStashTab(i: number): string | null {
    const n = Math.floor(Number(i));
    if (!Number.isFinite(n) || n < 0 || n >= STASH_TABS) return "No such tab";
    if (n >= this.stashUnlocked()) return `Tab ${n + 1} opens when any hero reaches level ${stashTabUnlockLevel(n)}`;
    this.stashTabs[this.stashTab] = this.player.stash;
    this.stashTab = n;
    this.player.stash = this.stashTabs[n];
    this.events.changed();
    return null;
  }

  /** Take every tab (and how many are open) from the newest shared copy. */
  applySharedTabs(tabs: BagEntry[][], open: number, at: number, mats?: unknown, gems?: unknown) {
    if (mats !== undefined) this.mats = CUBE.cleanMats(mats);
    if (gems !== undefined) this.gems = GEMS.cleanGems(gems);
    this.stashTabs = normalizeStashTabs(tabs);
    this.stashOpen = Math.max(this.stashOpen, Math.max(STASH_TABS_START, Math.min(STASH_TABS, Math.floor(open) || 0)));
    this.stashTab = Math.min(this.stashTab, this.stashUnlocked() - 1);
    this.player.stash = this.stashTabs[this.stashTab];
    this.stashAt = at;
  }

  /** Pack the open town-stash tab. */
  sortStash(): boolean {
    if (!this.inTown) return false;
    const changed = sortGrid(this.player.stash, STASH_W, STASH_H);
    if (changed) {
      this.stashAt = Date.now();
      this.snd("equip", "stash");
      this.events.changed();
    }
    return changed;
  }

  /** Pack this hero's backpack. */
  sortBag(): boolean {
    const changed = sortGrid(this.player.bag, GRID_W, GRID_H);
    if (changed) {
      this.snd("equip", "stash");
      this.events.changed();
    }
    return changed;
  }

  /** Move an item within the bag (swaps with a single overlapping item). */
  moveInBag(uid: number, x: number, y: number): boolean {
    const ok = moveItem(this.player.bag, uid, x, y);
    if (ok) {
      this.snd("equip", "bag");
      this.events.changed();
    }
    return ok;
  }

  dropFromBag(uid: number) {
    const p = this.player;
    const e = this.bagEntry(uid);
    if (!e) return;
    p.bag = p.bag.filter((q) => q !== e);
    this.dropAt(p.x, p.y, { item: e.item });
    this.events.changed();
  }

  /** v1.6.3: whenever the belt has room (drank, bigger belt, potions came into the bag) it fills from the backpack */
  beltFromBag(): boolean {
    const p = this.player;
    const a = p.hpPots + p.mpPots;
    this.refillBelt("hp");
    this.refillBelt("mp");
    return p.hpPots + p.mpPots !== a;
  }

  /** v1.1: top the belt up with potions of this kind from the backpack (after drinking from the belt). */
  refillBelt(kind: "hp" | "mp") {
    if (kind === "mp" && !this.usesMana()) return;
    const p = this.player;
    const cap = this.beltCap();
    while ((kind === "hp" ? p.hpPots : p.mpPots) < cap) {
      const e = p.bag.find((q) => BASE_BY_ID[q.item.baseId].potion === kind);
      if (!e) break;
      takeOnePotion(p.bag, e); // v1.6.3: one from the stack
      if (kind === "hp") p.hpPots++;
      else p.mpPots++;
    }
  }

  /** v1.1: "To belt": move a potion from the backpack or stash onto the belt. */
  toBelt(uid: number): string | null {
    const p = this.player;
    const inBag = this.bagEntry(uid);
    const e = inBag ?? this.stashEntry(uid);
    if (!e) return "Not found";
    const pk = BASE_BY_ID[e.item.baseId].potion;
    if (!pk) return "Only potions go on the belt";
    if ((pk === "hp" ? p.hpPots : p.mpPots) >= this.beltCap()) return "Your belt is full";
    if (!inBag && !this.inTown) return "The stash is in Ember Camp";
    // v1.6.3: as many of the stack as the belt has room for
    const list = inBag ? p.bag : p.stash;
    let room = this.beltCap() - (pk === "hp" ? p.hpPots : p.mpPots);
    while (room-- > 0 && list.includes(e)) {
      takeOnePotion(list, e);
      if (pk === "hp") p.hpPots++;
      else p.mpPots++;
    }
    if (!inBag) this.stashAt = Date.now();
    this.events.changed();
    return null;
  }

  drinkFromBag(uid: number) {
    const p = this.player;
    const e = this.bagEntry(uid);
    if (!e) return;
    const pk = BASE_BY_ID[e.item.baseId].potion;
    if (!pk || this.potionWait(pk) > 0) return;
    takeOnePotion(p.bag, e); // v1.6.3: one from the stack
    this.drink(pk);
  }

  /** Sell a bag item to the vendor. */
  sell(uid: number): number {
    const p = this.player;
    const e = this.bagEntry(uid);
    if (!e || !this.inTown) return 0;
    const price = sellPrice(e.item) * potQty(e.item); // v1.6.3: a potion stack sells whole
    p.bag = p.bag.filter((q) => q !== e);
    p.gold += price;
    if (!BASE_BY_ID[e.item.baseId].potion) {
      // v1.1: sold items go to their own buy-back row (the last 8, newest first) and never push out Hilde's wares
      this.buyback.unshift(e.item);
      this.buyback.length = Math.min(this.buyback.length, BUYBACK_MAX);
    }
    this.snd("gold", "sell");
    this.events.changed();
    return price;
  }

  /** v1.1: buy back something you sold, for what Hilde paid you. */
  buyBack(uid: number): string | null {
    const p = this.player;
    const it = this.buyback.find((q) => q.uid === uid);
    if (!it) return "Not for sale";
    const price = sellPrice(it);
    if (this.respecFunds() < price) return "Not enough gold";
    if (!addItem(p.bag, it)) return "Not enough room in your bag";
    this.buyback = this.buyback.filter((q) => q !== it);
    this.payGold(price); // v1.44: carried gold first, then the camp stash's (like Brann)
    this.spent("buyback", price);
    this.snd("gold", "buy");
    this.events.changed();
    return null;
  }

  /** Buy from the vendor. Potions are unlimited and go to the belt first. */
  buy(uid: number): string | null {
    const p = this.player;
    const e = this.vendorStock.find((q) => q.item.uid === uid);
    if (!e) return "Not for sale";
    const b = BASE_BY_ID[e.item.baseId];
    if (this.respecFunds() < itemPrice(e.item)) return "Not enough gold"; // v1.44: carried plus stash gold, like Brann
    if (b.potion) {
      if (b.potion === "mp" && !this.usesMana()) return "You don't use mana";
      if (b.potion === "hp" && p.hpPots < this.beltCap()) p.hpPots++;
      else if (b.potion === "mp" && p.mpPots < this.beltCap()) p.mpPots++;
      else if (addPotions(p.bag, b.id, 1, makeItem) > 0) return "Not enough room in your bag"; // v1.6.3: stacks
    } else {
      if (!addItem(p.bag, e.item)) return "Not enough room in your bag";
      this.vendorStock = this.vendorStock.filter((q) => q !== e);
    }
    this.payGold(itemPrice(e.item));
    this.spent(b.potion ? "potion" : "shop", itemPrice(e.item));
    this.snd("gold", "buy");
    this.events.changed();
    return null;
  }

  /** v1.1: put gold into (n > 0) or take it out of (n < 0) this hero's camp stash. Returns the amount moved. */
  moveStashGold(n: number): number {
    const p = this.player;
    if (!this.inTown) return 0;
    const amt = n > 0 ? Math.min(Math.floor(n), p.gold) : -Math.min(Math.floor(-n), p.stashGold);
    if (!amt) return 0;
    p.gold -= amt;
    p.stashGold += amt;
    this.snd("gold", "stash");
    this.events.changed();
    return amt;
  }

  /** Belt button: drink from the belt, or from the bag when the belt is empty. */
  usePotion(kind: "hp" | "mp") {
    const p = this.player;
    if (p.dead) return;
    if (kind === "mp" && !this.usesMana()) return;
    if (this.potionWait(kind) > 0) return;
    if (kind === "hp" ? p.hpPots > 0 : p.mpPots > 0) {
      if (kind === "hp") p.hpPots--;
      else p.mpPots--;
      this.drink(kind);
      this.refillBelt(kind);
      return;
    }
    const e = p.bag.find((q) => BASE_BY_ID[q.item.baseId].potion === kind);
    if (e) return this.drinkFromBag(e.item.uid);
    this.events.toast(kind === "hp" ? "No healing potions" : "No mana potions");
  }

  /** Seconds until another potion of this kind can be drunk (v0.8: 1.5 s cooldown). */
  potionWait(kind: "hp" | "mp"): number {
    return Math.max(0, this.potCd[kind] - this.time);
  }

  private drink(kind: "hp" | "mp") {
    const p = this.player;
    const d = this.derived();
    this.potCd[kind] = this.time + POTION_CD;
    if (this.fs) this.fs.pots++;
    if (kind === "hp") p.healLeft += d.maxHp * 0.45;
    else p.manaLeft += d.maxMana * 0.6;
    this.events.sound("potion");
    this.events.changed();
  }

  addStat(k: keyof Stats) {
    const p = this.player;
    if (p.statPoints <= 0) return;
    p.statPoints--;
    const before = this.derived();
    p.base[k]++;
    const after = this.derived();
    p.hp += Math.max(0, after.maxHp - before.maxHp);
    p.mana += Math.max(0, after.maxMana - before.maxMana);
    this.events.changed();
  }

  private clampVitals() {
    if (this.viewing) return; // v1.9: the bag is only showing the other weapon set
    if (this.dropLostSkills(true)) this.events.changed();
    const d = this.derived();
    const p = this.player;
    p.hp = Math.min(p.hp, d.maxHp);
    p.mana = Math.min(p.mana, d.maxMana);
  }

  descend() {
    // v1.8.1: Act V's last level leads to the Sanctum; the Sanctum has no stairs; the tower climbs without end
    if (isSanctum(this.floor) || this.floor >= TOP_FLOOR || isPitFinalStage(this.floor)) return;
    this.goDungeon(this.floor + 1);
  }

  nearStairs(): boolean {
    if (!this.stairs || this.player.dead) return false;
    return Math.hypot(this.stairs.x - this.player.x, this.stairs.y - this.player.y) < 1.6;
  }

  /**
   * v1.13: every level you can go down into has a return (up) staircase in its entrance room, there as soon as you arrive.
   * Level 1 returns to camp; the first Endless Tower floor was entered by its camp portal, so it has none (a tower run
   * is ended or kept by the portal rules, not by stairs).
   */
  hasReturn(floor = this.floor): boolean {
    return !this.inTown && floor >= 1 && !(isTower(floor) && pitStage(floor) <= 1);
  }
  /** where the return staircase stands on this level (null in camp and on levels without one) */
  returnStairs(): { x: number; y: number } | null {
    if (!this.hasReturn() || !this.level || this.level.kind !== "dungeon") return null;
    return entranceStairs(this.level);
  }
  nearReturn(): boolean {
    const r = this.returnStairs();
    return !!r && !this.player.dead && Math.hypot(r.x - this.player.x, r.y - this.player.y) < 1.6;
  }
  /**
   * v1.13: take the return staircase. Level 1 leads back to Ember Camp, to the waypoint stone you went in by; any other
   * level to the one above, standing on its down stairs (the spot you went in), as you left it if it is still kept
   * (FLOOR_KEEP_MS), on a fresh copy of the same layout if not. The floor above a level is always `floor - 1`:
   * Act N level 1 -> Act N-1 level 20, the Sanctum -> level 100, tower floor n -> n-1.
   */
  ascend(): boolean {
    if (!this.hasReturn() || this.player.dead) return false;
    this.recall = null;
    if (this.floor === 1) {
      this.goTown();
      const wp = this.level.waypoint;
      this.player.x = wp.x;
      this.player.y = wp.y;
      return true;
    }
    this.goDungeon(this.floor - 1, "exit");
    return true;
  }

  /** v1.1: only camp and waypoint levels (level 1 and every 5th of an act) show a waypoint stone */
  waypointHere(): boolean {
    return this.inTown || hasWaypoint(this.floor);
  }

  nearWaypoint(): boolean {
    const w = this.level.waypoint;
    return !this.player.dead && this.waypointHere() && Math.hypot(w.x - this.player.x, w.y - this.player.y) < 1.7;
  }

  /** v1.4: standing by Brann the Runesmith (camp) */
  nearCrafter(): boolean {
    const v = this.level.crafter;
    return !!v && this.inTown && !this.player.dead && Math.hypot(v.x - this.player.x, v.y - this.player.y) < 2.3;
  }

  // ------------------------------------------------------------------ v1.4 crafting
  /** an item the crafter can work on: a bag item (uid) or an equipped one (slot) */
  craftItem(at: { uid?: number; slot?: EquipSlot }): Item | null {
    if (at.slot) return this.player.equip[at.slot] ?? null;
    return at.uid !== undefined ? this.bagEntry(at.uid)?.item ?? null : null;
  }
  /** v1.4: what one more affix would cost on this item, what it becomes, and why it can't (if it can't) */
  craftQuote(it: Item): { ok: boolean; why?: string; cost: number; count: number; from: Quality; to: Quality } {
    const count = affixCount(it);
    const from = qualityOf(it);
    const to: Quality = count + 1 >= 3 ? "rare" : "magic";
    const cost = craftCost(ilvlOf(it), Math.min(count, MAX_AFFIXES - 1));
    if (it.cube?.pend) return { ok: false, why: "Keep or revert the enchant first", cost, count, from, to };
    const block = craftBlock(it, this.player.cls as HeroClass);
    if (block) return { ok: false, why: block, cost, count, from, to };
    if (!this.inTown) return { ok: false, why: "Brann works in Ember Camp", cost, count, from, to };
    if (this.respecFunds() < cost) return { ok: false, why: `Not enough gold (${cost.toLocaleString()} needed)`, cost, count, from, to };
    return { ok: true, cost, count, from, to };
  }
  /**
   * v1.4: pay and add one random affix (see craftAffix). Gold comes from what you carry first, then the stash (camp
   * only), like a respec. Returns an error, or null and the rows that were added in lastCraft.
   */
  craft(at: { uid?: number; slot?: EquipSlot }, r: () => number = Math.random): string | null {
    const it = this.craftItem(at);
    if (!it) return "Item not found";
    const q = this.craftQuote(it);
    if (!q.ok) return q.why ?? "Can't craft that";
    const qBefore = it.q ?? "normal";
    const res = craftAffix(it, r, this.player.cls);
    if (!res.ok) return res.why ?? "Can't craft that";
    CUBE.boostNew(it, res.added); // v1.71: a masterworked item's new line gets its ranks too
    this.payGold(q.cost);
    this.spent("craft", q.cost);
    this.life().crafts++;
    this.m("craft", { cost: q.cost, base: it.baseId, rarity: qBefore, to_rarity: it.q ?? "normal", ilvl: it.ilvl ?? 1, mods_from: q.from, mods_to: q.to, added: res.added.map((x) => x.s) });
    this.lastCraft = { uid: it.uid, added: res.added, cost: q.cost };
    this.snd("gold", "craft");
    this.clampVitals();
    this.events.changed();
    return null;
  }
  /** v1.4: the last craft (for the UI to highlight the new rows) */
  lastCraft: { uid: number; added: Mod[]; cost: number } | null = null;

  // ------------------------------------------------------------------ v1.71 Horadric Cube
  /** a kill's materials: one mote per material, at the body (no Magic Find; own generator) */
  private dropMats(m: Monster) {
    if (this.inTown || m.dummy) return;
    const tower = isTower(this.floor) ? towerLevel(this.floor) : 0;
    const boss = m.def.rank !== "normal";
    const p = this.player;
    const newBest = boss && tower > 0 && tower > (p.pyreBest ?? 0);
    const got = CUBE.matsForKill({ mlvl: m.mlvl, kind: boss ? "boss" : m.elite === 2 ? "unique" : m.elite ? "champion" : "normal", minion: m.minion, tower, act: actDef(this.floor).n, newBest }, this.matRng);
    if (newBest) p.pyreBest = tower;
    for (const k of CUBE.MAT_KEYS) {
      if (!got[k]) continue;
      const a = this.matRng() * Math.PI * 2;
      const sp = 1.2 + this.matRng() * 1.2;
      this.motes.push({ id: this.nextId++, x: m.x, y: m.y, k, n: got[k], t: 0, fly: false, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
    }
  }
  /** motes pop out, settle, then fly to you once you are within reach and go straight into the Cube */
  private updateMotes(dt: number) {
    const p = this.player;
    for (const mo of this.motes) {
      mo.t += dt;
      if (!mo.fly) {
        const k = Math.max(0, 1 - mo.t / 0.35);
        const nx = mo.x + mo.vx * k * dt;
        const ny = mo.y + mo.vy * k * dt;
        if (isFloor(this.level, Math.floor(nx), Math.floor(ny))) { mo.x = nx; mo.y = ny; }
        if (mo.t > 0.3 && !p.dead && Math.hypot(mo.x - p.x, mo.y - p.y) < CUBE.MOTE_PICKUP_R) mo.fly = true;
      } else {
        const dx = p.x - mo.x;
        const dy = p.y - mo.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(d / dt, 6 + 14 * Math.min(1, mo.t));
        mo.x += (dx / d) * sp * dt;
        mo.y += (dy / d) * sp * dt;
      }
      if (mo.fly && Math.hypot(mo.x - p.x, mo.y - p.y) < 0.35) {
        mo.n = -mo.n; // collected
        this.depositMat(mo.k, -mo.n);
      }
    }
    if (this.motes.some((mo) => mo.n < 0)) this.motes = this.motes.filter((mo) => mo.n > 0);
    if (this.moteToastT > 0) {
      this.moteToastT -= dt;
      if (this.moteToastT <= 0) {
        const t = CUBE.MAT_KEYS.filter((k) => this.moteToast[k]).map((k) => "+" + this.moteToast[k] + " " + CUBE.matName(k, this.moteToast[k]));
        if (t.length) this.events.toast(t.join(" · ") + " → Brann's stores");
        this.moteToast = CUBE.noMats();
      }
    }
  }
  // ------------------------------------------------------------------ v1.74 gems and sockets (Brann)
  /** a kill's gem: a gem mote at the body (own generator) */
  private dropGems(m: Monster) {
    if (this.inTown || m.dummy) return;
    const boss = m.def.rank !== "normal";
    const kind = boss ? "boss" : m.elite === 2 ? "unique" : m.elite ? "champion" : "normal";
    if (m.minion && !boss && this.gemRng() >= 0.3) return;
    const pit = isTower(this.floor) ? towerLevel(this.floor) : 0;
    const tor = this.tormentHere();
    let chance = GEMS.GEM_DROP[kind] * tor.gem * (pit ? 1 + Math.min(1, pit / 40) : 1);
    if (pit && boss && isPitFinalStage(this.floor)) chance = 1;
    if (this.gemRng() >= chance) return;
    const depth = pit ? pit : tor.t * 5 + Math.max(0, actDef(this.floor).n - 3) * 2;
    const t = GEMS.rollGemType(this.gemRng);
    const q = GEMS.rollGemTier(m.mlvl, depth, this.gemRng);
    const a = this.gemRng() * Math.PI * 2;
    const sp = 1.2 + this.gemRng() * 1.2;
    this.gemMotes.push({ id: this.nextId++, x: m.x, y: m.y, g: GEMS.gemKey(t, q), t: 0, fly: false, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
    if (pit && boss && isPitFinalStage(this.floor) && this.gemRng() < 0.5) {
      const t2 = GEMS.rollGemType(this.gemRng);
      this.gemMotes.push({ id: this.nextId++, x: m.x, y: m.y, g: GEMS.gemKey(t2, GEMS.rollGemTier(m.mlvl, depth, this.gemRng)), t: 0, fly: false, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp });
    }
  }
  private updateGemMotes(dt: number) {
    const p = this.player;
    for (const mo of this.gemMotes) {
      mo.t += dt;
      if (!mo.fly) {
        const k = Math.max(0, 1 - mo.t / 0.35);
        const nx = mo.x + mo.vx * k * dt;
        const ny = mo.y + mo.vy * k * dt;
        if (isFloor(this.level, Math.floor(nx), Math.floor(ny))) { mo.x = nx; mo.y = ny; }
        if (mo.t > 0.3 && !p.dead && Math.hypot(mo.x - p.x, mo.y - p.y) < CUBE.MOTE_PICKUP_R) mo.fly = true;
      } else {
        const dx = p.x - mo.x;
        const dy = p.y - mo.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(d / dt, 6 + 14 * Math.min(1, mo.t));
        mo.x += (dx / d) * sp * dt;
        mo.y += (dy / d) * sp * dt;
      }
      if (mo.fly && Math.hypot(mo.x - p.x, mo.y - p.y) < 0.35) {
        (mo as { done?: boolean }).done = true;
        this.gems[mo.g] = (this.gems[mo.g] ?? 0) + 1;
        this.stashAt = Date.now();
        this.gemToast[mo.g] = (this.gemToast[mo.g] ?? 0) + 1;
        this.gemToastT = 0.4;
      }
    }
    this.gemMotes = this.gemMotes.filter((mo) => !(mo as { done?: boolean }).done);
    if (this.gemToastT > 0) {
      this.gemToastT -= dt;
      if (this.gemToastT <= 0) {
        const t = Object.entries(this.gemToast).map(([k, n]) => { const g = GEMS.parseGem(k)!; return "+" + n + " " + GEMS.gemName(g.t, g.q); });
        if (t.length) this.events.toast(t.join(" · ") + " → Brann's stores");
        this.gemToast = {};
      }
    }
  }
  gemCount(key: string): number {
    return this.gems[key] ?? 0;
  }
  private gemSpend(key: string, n: number) {
    const left = (this.gems[key] ?? 0) - n;
    if (left > 0) this.gems[key] = left; else delete this.gems[key];
    this.stashAt = Date.now();
  }
  /** gold you can spend (carried + stash), like Brann's other crafts */
  private spendGold(n: number) {
    const p = this.player;
    const carry = Math.min(p.gold, n);
    p.gold -= carry;
    if (n > carry) p.stashGold = (p.stashGold ?? 0) - (n - carry);
  }
  /** Brann: 3 gems of one kind and quality -> 1 of the next quality */
  combineGems(t: GEMS.GemType, q: number): string | null {
    if (q >= GEMS.GEM_TIER_MAX) return "Perfect gems can't be combined further";
    const k = GEMS.gemKey(t, q);
    if (this.gemCount(k) < GEMS.COMBINE_N) return "You need " + GEMS.COMBINE_N + " " + GEMS.gemName(t, q) + "s";
    this.gemSpend(k, GEMS.COMBINE_N);
    const up = GEMS.gemKey(t, q + 1);
    this.gems[up] = (this.gems[up] ?? 0) + 1;
    this.events.changed();
    return null;
  }
  /** combine as many times as possible for one kind and quality */
  combineAllGems(t: GEMS.GemType, q: number): number {
    let n = 0;
    while (this.combineGems(t, q) === null) n++;
    return n;
  }
  socketBlock(it: Item): string | null {
    return CUBE.cubeBlock(it) ?? (GEMS.maxSockets(it.baseId) ? null : "This item can't have sockets");
  }
  addSocketQuote(it: Item) {
    const n = GEMS.socketsOf(it);
    const max = GEMS.maxSockets(it.baseId);
    const cost = GEMS.addSocketCost(it);
    const why = this.socketBlock(it) ?? (n >= max ? "This item has all " + max + " sockets it can hold" : this.respecFunds() < cost ? "Not enough gold" : null);
    return { n, max, cost, ok: !why, why };
  }
  addSocket(it: Item): string | null {
    const q = this.addSocketQuote(it);
    if (q.why) return q.why;
    this.spendGold(q.cost);
    it.sock = q.n + 1;
    this.events.changed();
    return null;
  }
  /** socket a gem into the first empty socket (free) */
  socketGem(it: Item, key: string): string | null {
    if (this.socketBlock(it)) return this.socketBlock(it);
    if (!GEMS.parseGem(key)) return "Unknown gem";
    if (this.gemCount(key) < 1) return "You don't have that gem";
    const g = GEMS.socketGems(it);
    const i = g.indexOf(null);
    if (i < 0) return g.length ? "No empty socket" : "This item has no sockets";
    g[i] = key;
    it.gems = g;
    this.gemSpend(key, 1);
    this.events.changed();
    return null;
  }
  unsocketQuote(it: Item, i: number) {
    const g = GEMS.socketGems(it)[i];
    const pg = g ? GEMS.parseGem(g) : null;
    const cost = pg ? GEMS.unsocketCost(pg.q) : 0;
    const why = !pg ? "That socket is empty" : this.respecFunds() < cost ? "Not enough gold" : null;
    return { gem: g, cost, ok: !why, why };
  }
  /** Brann takes a gem out for gold; the gem goes back to his stores */
  unsocketGem(it: Item, i: number): string | null {
    const q = this.unsocketQuote(it, i);
    if (q.why) return q.why;
    this.spendGold(q.cost);
    const g = GEMS.socketGems(it);
    const key = g[i]!;
    g[i] = null;
    if (g.some((x) => x)) it.gems = g; else delete it.gems;
    this.gems[key] = (this.gems[key] ?? 0) + 1;
    this.stashAt = Date.now();
    this.events.changed();
    return null;
  }

  /** add materials to the Cube (and count them for the shared-stash sync) */
  depositMat(k: CUBE.MatKey, n: number) {
    const p = this.player;
    this.mats[k] += n;
    this.matsRun[k] += n;
    this.stashAt = Date.now();
    this.moteToast[k] += n;
    this.moteToastT = 0.4;
    const up = CUBE.MAT_KEYS.indexOf(k) * 0.45; // stacked, so two pickups at once never print on top of each other
    this.floatAt(p.x - up, p.y - up, "+" + n + " " + CUBE.matName(k, n), CUBE.MAT_COLOR[k], 13);
    this.events.sound("gold");
    this.events.changed();
  }
  private cubePay(c: CUBE.CubeCost) {
    for (const k of CUBE.MAT_KEYS) this.mats[k] -= c[k];
    if (c.gold) this.payGold(c.gold);
    this.stashAt = Date.now();
  }
  /** why an action can't be paid (null = it can) */
  private cubeAfford(c: CUBE.CubeCost): string | null {
    if (!this.inTown) return "Brann works in Ember Camp";
    const short = CUBE.matsShort(this.mats, c);
    if (short) return short;
    if (this.respecFunds() < c.gold) return "Not enough gold (" + c.gold.toLocaleString() + " needed)";
    return null;
  }
  temperQuote(it: Item, cat: CubeCat | null): { ok: boolean; why?: string; cost: CUBE.CubeCost } {
    const cost = CUBE.temperCost(it, CUBE.tempersUsed(it));
    const why = CUBE.temperBlock(it, cat, this.player.cls) ?? this.cubeAfford(cost);
    return why ? { ok: false, why, cost } : { ok: true, cost };
  }
  enchantQuote(it: Item, id: string | null): { ok: boolean; why?: string; cost: CUBE.CubeCost } {
    const cost = CUBE.enchantCost(it, CUBE.enchantsUsed(it));
    let why = CUBE.enchantBlock(it);
    if (!why && id) {
      const ln = CUBE.cubeLines(it).find((l) => l.id === id);
      why = ln ? CUBE.enchantLineBlock(it, ln, this.player.cls) : "Pick a line";
    }
    why = why ?? this.cubeAfford(cost);
    return why ? { ok: false, why, cost } : { ok: true, cost };
  }
  mwQuote(it: Item): { ok: boolean; why?: string; cost: CUBE.CubeCost; chance: number } {
    const rk = CUBE.mwRank(it);
    const cost = CUBE.mwCost(it, rk);
    const chance = CUBE.MW_CHANCE[Math.min(rk, CUBE.MW_MAX - 1)];
    const why = CUBE.mwBlock(it) ?? this.cubeAfford(cost);
    return why ? { ok: false, why, cost, chance } : { ok: true, cost, chance };
  }
  private cubeDone() {
    this.snd("gold", "craft");
    this.clampVitals();
    this.events.changed();
  }
  /** Temper: pay and add one line from the category. Returns an error or the new rows. */
  cubeTemper(at: { uid?: number; slot?: EquipSlot }, cat: CubeCat, r: () => number = Math.random): { err?: string; mods?: Mod[] } {
    const it = this.craftItem(at);
    if (!it) return { err: "Item not found" };
    const q = this.temperQuote(it, cat);
    if (!q.ok) return { err: q.why };
    const res = CUBE.doTemper(it, cat, r, this.player.cls);
    if (!res) return { err: "Nothing can roll there" };
    this.cubePay(q.cost);
    this.cubeDone();
    return { mods: res.mods };
  }
  /** Enchant: pay and roll a replacement for one line; it waits for Keep or Revert */
  cubeEnchant(at: { uid?: number; slot?: EquipSlot }, id: string, r: () => number = Math.random): { err?: string; mods?: Mod[] } {
    const it = this.craftItem(at);
    if (!it) return { err: "Item not found" };
    const q = this.enchantQuote(it, id);
    if (!q.ok) return { err: q.why };
    const res = CUBE.doEnchant(it, id, r, this.player.cls);
    if (!res) return { err: "Nothing else can roll there" };
    this.cubePay(q.cost);
    this.cubeDone();
    return { mods: res.mods };
  }
  cubeResolve(at: { uid?: number; slot?: EquipSlot }, keep: boolean): string | null {
    const it = this.craftItem(at);
    if (!it) return "Item not found";
    if (!CUBE.resolveEnchant(it, keep)) return "Nothing to keep";
    this.cubeDone();
    return null;
  }
  /** Masterwork: pay and try for the next rank (ranks 3-5 can miss; a miss keeps the rank) */
  cubeMasterwork(at: { uid?: number; slot?: EquipSlot }, r: () => number = Math.random): { err?: string; up?: boolean } {
    const it = this.craftItem(at);
    if (!it) return { err: "Item not found" };
    const q = this.mwQuote(it);
    if (!q.ok) return { err: q.why };
    this.cubePay(q.cost);
    const up = CUBE.doMasterwork(it, r);
    this.cubeDone();
    return { up };
  }

  nearVendor(): boolean {
    const v = this.level.vendor;
    return !!v && this.inTown && Math.hypot(v.x - this.player.x, v.y - this.player.y) < 2.3;
  }

  /** The one context action shown above the controls. */
  contextAction(): "descend" | "ascend" | "waypoint" | "trade" | "craft" | "stash" | "portal" | "tower" | "altar" | "pitexit" | null {
    if (this.nearStairs()) return "descend";
    if (this.nearPitExit()) return "pitexit";
    if (this.nearReturn()) return "ascend";
    if (this.nearAltar()) return "altar";
    if (this.nearTowerPortal()) return "tower";
    if (this.nearVendor()) return "trade";
    if (this.nearCrafter()) return "craft";
    if (this.nearStash()) return "stash";
    if (this.nearPortal()) return "portal";
    if (this.nearWaypoint()) return "waypoint";
    return null;
  }

  /** v1.0.1: unit step toward the next lower cell of a distance field (null when already at its bottom). */
  private flowStep(m: { x: number; y: number }, field: Uint16Array): { x: number; y: number } | null {
    const tx = Math.floor(m.x);
    const ty = Math.floor(m.y);
    let best = field[idx(tx, ty)];
    if (best <= 1) return null;
    let bx = 0;
    let by = 0;
    for (let oy = -1; oy <= 1; oy++)
      for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const nx = tx + ox;
        const ny = ty + oy;
        if (!isFloor(this.level, nx, ny)) continue;
        if (ox && oy && (!isFloor(this.level, tx + ox, ty) || !isFloor(this.level, tx, ty + oy))) continue;
        const v = field[idx(nx, ny)];
        if (v < best) {
          best = v;
          bx = ox;
          by = oy;
        }
      }
    if (!bx && !by) return null;
    const gx = tx + bx + 0.5 - m.x;
    const gy = ty + by + 0.5 - m.y;
    const gl = Math.hypot(gx, gy) || 1;
    return { x: gx / gl, y: gy / gl };
  }

  // ------------------------------------------------------------------ physics helpers
  blocked(x: number, y: number, r: number): boolean {
    const L = this.level;
    return (
      !isFloor(L, Math.floor(x - r), Math.floor(y - r)) ||
      !isFloor(L, Math.floor(x + r), Math.floor(y - r)) ||
      !isFloor(L, Math.floor(x - r), Math.floor(y + r)) ||
      !isFloor(L, Math.floor(x + r), Math.floor(y + r))
    );
  }

  moveEntity(e: { x: number; y: number }, dx: number, dy: number, r: number) {
    const step = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2));
    for (let i = 0; i < step; i++) {
      const sx = dx / step;
      const sy = dy / step;
      if (!this.blocked(e.x + sx, e.y, r)) e.x += sx;
      if (!this.blocked(e.x, e.y + sy, r)) e.y += sy;
    }
  }

  private exploreAround(force: boolean) {
    const p = this.player;
    const R = 7;
    const L = this.level;
    for (let y = Math.floor(p.y - R); y <= p.y + R; y++)
      for (let x = Math.floor(p.x - R); x <= p.x + R; x++) {
        if (x < 0 || y < 0 || x >= L.w || y >= L.h) continue;
        if ((x + 0.5 - p.x) ** 2 + (y + 0.5 - p.y) ** 2 > R * R) continue;
        L.explored[idx(x, y)] = 1;
      }
    if (force) return;
  }

  // ------------------------------------------------------------------ fx
  floatAt(x: number, y: number, text: string, color: string, size: number, life = 1.0) {
    this.floaters.push({ x: x + rand(-0.15, 0.15), y, text, color, t: 0, life, size });
  }

  private spark(x: number, y: number, color: string, speed: number) {
    const a = Math.random() * Math.PI * 2;
    const s = rand(0.3, 1) * speed;
    this.particles.push({ x, y, z: 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(1, 4), t: 0, life: rand(0.4, 0.8), color, size: rand(2, 4) });
  }

  private updateFx(dt: number) {
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter((f) => f.t < f.life);
    for (const q of this.particles) {
      q.t += dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vz -= 14 * dt;
      q.z = Math.max(0, q.z + q.vz * dt);
      if (q.z === 0) {
        q.vx *= 0.8;
        q.vy *= 0.8;
      }
    }
    this.particles = this.particles.filter((q) => q.t < q.life);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < r.life);
    const gs = updateGroundFx(this.gfx, dt);
    if (gs > 0) this.events.shake(gs);
    updateBites(this.lashes, dt);
    for (const h of this.hammers) h.t += dt;
    // a hammer whose swing was cut short fades out; a landed one plays its impact
    this.hammers = this.hammers.filter((h) => (h.hitT < 0 ? h.t < h.fall + 0.25 : h.t - h.hitT < HAMMER_IMPACT_LIFE));
    for (const g of this.ground) g.t += dt;
  }
}
