/**
 * v1.58 Wildlance: a new spear class beside the Amazon (the Amazon is unchanged). Basics build Surge on hit, Combat
 * skills spend 40 (or the whole bar with a spend-all modifier), Utility is free and long, Ultimates share one 6.5 s
 * cooldown like the Wizard's. Surge follows the shared class resource rules in resources.ts (same code as Fury and
 * Arcane). The element stance (Fire / Lightning / Frost / Poison) is the shared CLASS_STANCES mechanic in skills.ts;
 * every Wildlance hit applies the stance's status through shared monster effects (burn, shock = damage taken,
 * chill / freeze, poison stacks).
 *
 * Damage numbers are "+% weapon damage" on top of the hero's normal weapon hit (like Bash and Hammer).
 */
import { fmtN } from "./fmt";
import { BAL } from "../balance";
import { SURGE, resourceHitGain, spendAllInfo } from "./resources";
import type { SkillDef, SkillModDef } from "./skills";
import { utilDur } from "./wizard";

export { SURGE };
export const SURGE_GAIN = SURGE.firstHit;
export const SURGE_EXTRA = SURGE.extraHit;
export const SURGE_CAP = SURGE.castCap;
export const SURGE_COST = SURGE.combatCost;
export const WL_ULT_CD = SURGE.ultCooldown;
/** the shared cooldown group of the three Ultimates (casting any starts it on all three) */
export const WL_ULT_GROUP = SURGE.ultShared ? "wl_ult" : undefined;
export const surgeHitGain = (n: number, mul = 1) => resourceHitGain(SURGE, n, mul);
export const WL_BASICS = new Set(["wl_jab", "wl_sweep", "wl_skewer"]);

const L = (l: number) => Math.max(1, l);
const lin = (a: number, b: number) => (l: number) => a + b * (L(l) - 1);
const P = (v: number) => `${fmtN(v)}%`;
const S = (v: number) => `${fmtN(v)}s`;

// ---- stance statuses (shared monster effects; numbers only live here) ----
/** fire: a burn for this share of the hit over BURN_DUR (Basics / Combat and Ultimates) */
export const WL_BURN = { basic: 0.2, big: 0.35 };
/** lightning: Shock = +8% damage taken for 3 s, and arcs to nearby enemies */
export const SHOCK_PCT = 0.08;
export const SHOCK_T = 3;
export const WL_ARC = { basic: { n: 1, pct: 0.35 }, big: { n: 2, pct: 0.45 }, r: 3.5 };
/** frost: chill seconds on every hit; Combat skills and Ultimates freeze normal monsters (elites resist, act bosses never) */
export const WL_CHILL = 2;
export const WL_FREEZE = 0.5;
/** poison: one stack per hit (12 max, shared POISON_STACKS) for this share of the hit over WL_POISON_T */
export const WL_POISON = { basic: 0.28, big: 0.4 };
export const WL_POISON_T = 4;
/** synergies */
export const CONDUCT = 0.2; // chilled enemies take +20% from lightning hits
export const TOXIC_BLAZE = 1.25; // burning enemies take poison 25% faster
export const THERMAL = 0.4; // chilling a burning enemy pops 40% of the burn left
export const FESTER_STACKS = 8; // 8+ poison stacks: the enemy deals 10% less (shared damage-dealt cut)
export const FESTER_PCT = 10;
/** the stance's level gates (Poison at 18, decided Dec 6 2026) */
export const WL_STANCES = [
  { elem: "fire", name: "Fire", lvl: 1, color: "#ff6a18" },
  { elem: "light", name: "Lightning", lvl: 6, color: "#7ec8ff" },
  { elem: "cold", name: "Frost", lvl: 12, color: "#9ae6ff" },
  { elem: "poison", name: "Poison", lvl: 18, color: "#6ecb4c" },
] as const;

// ---- Basic (build Surge) ----
export const jabDmg = lin(50, 10);
export const jabAR = lin(20, 5);
/** every third Jab hits harder and pierces a short line behind the target */
export const JAB_THIRD = 1.4;
export const JAB_PIERCE = 2;
/** v1.61: +0.25 tiles per rank (was +0.05, which the old one-decimal text hid), capped at 5 */
export const lungeRange = (m: number) => Math.min(5, 3 + 0.25 * (L(m) - 1));
export const lungePin = (m: number) => Math.min(1.2, 0.8 + 0.02 * (L(m) - 1));
export const thirdBeatMul = (m: number) => 1.75 + 0.04 * (L(m) - 1);
/** Flurry: four quick stabs at this share each; the last plants a spearhead that bursts after FLURRY_DET_T */
export const FLURRY_STABS = 4;
/** v1.69: 50%+1.5 (cap 75) -> 42%+1 (cap 55) */
export const flurryPct = (m: number) => Math.min(55, 42 + 1 * (L(m) - 1));
export const flurryDet = (m: number) => 120 + 6 * (L(m) - 1);
export const FLURRY_DET_T = 2;

/** v1.69: 10%+8 -> 90%+20 per rank */
export const sweepDmg = lin(90, 20);
export const sweepAR = lin(15, 5);
export const fullSweepReach = (m: number) => 0.3 + 0.03 * (L(m) - 1);
export const wakePct = (m: number) => 25 + 2 * (L(m) - 1);
export const WAKE_T = 1.5;
export const doubleSweepPct = (m: number) => Math.min(90, 60 + 3 * (L(m) - 1));

export const skewerDmg = lin(80, 9);
export const SKEWER_RANGE = 8;
export const pierceCount = (m: number) => Math.min(5, 3 + Math.floor((L(m) - 1) / 10));
/** v1.61 Heavy Skewer (replaces Return Strike): one hit for more damage, +45% at rank 1, +2% per rank, capped at +70% */
export const heavyPct = (m: number) => Math.min(70, 45 + 2 * (L(m) - 1));
/** saved Return Strike picks and points move to Heavy Skewer */
export const WL_MOD_REMAP: Record<string, string> = { wl_skewer_return: "wl_skewer_heavy" };
export const splinterPct = (m: number) => Math.min(75, 45 + 2 * (L(m) - 1));
export const SPLINTER_R = 2.5;
/** v1.68: 3 shards (was 2); shards no longer build Surge */
export const SPLINTER_N = 3;

// ---- Combat (40 Surge; spend-all modifiers spend the whole bar) ----
/** v1.76: 130%+22 -> 210%+35 per rank (a chunky spender hit) */
export const fallDmg = lin(210, 35);
export const FALL_R = 1.6;
export const FALL_DELAY = 0.5;
export const FALL_RANGE = 9;
/** Spearfall is the single-target pick: this many times its damage to champions, uniques and bosses */
export const fallVsElite = () => BAL.wlFallElite;
export const falloutPct = (m: number) => 30 + 2 * (L(m) - 1);
export const FALLOUT_T = 3;
export const twinPct = (m: number) => Math.min(85, 55 + 2 * (L(m) - 1));
export const TWIN_DELAY = 0.4;

/** v1.69: 70%+12 -> 220%+45 per rank (Mega Slam too) */
export const novaDmg = lin(220, 45);
/** v1.59: Sweep, Resonant Nova / Mega Slam and Tempest deal this many times their damage to champions, uniques and bosses, so a pack of 3 champions takes about 2.5 s. Plain trash is unchanged. */
export const aoeVsElite = () => BAL.wlAoeElite;
export const NOVA_R = 3.2;
/** v1.69: Spearfield moves with her, up to FIELD_MAX at once, 4 tiles, 170%+3 per rank of a weapon hit (was 40%+2, 3 tiles, one at a time, standing still) */
export const fieldPct = (m: number) => 170 + 3 * (L(m) - 1);
export const FIELD_R = 4;
export const FIELD_MAX = 2;
export const FIELD_T = 4;
export const FIELD_TICK = 0.5;
export const gatherReach = (m: number) => 4 + 0.15 * (L(m) - 1);

export const lanceDmg = lin(100, 18);
export const LANCE_RANGE = 9;
export const LANCE_BOLTS = 5;
export const LANCE_BOLT_PCT = 50;
export const lanceBurstR = (m = 0) => 5 + (m ? 2 + 0.05 * (L(m) - 1) : 0);
export const seekingPct = (m: number) => 10 + 1 * (L(m) - 1);

/**
 * v1.76 charge payoff for the two slam spend-alls (Skybreak, Mega Slam): the fuller the bar you pour in, the more each
 * Surge is worth. Damage x(1 + SLAM_CHARGE x (ratio - 1)) on top of the spend-all ratio, so 40 Surge is x1, a full
 * 150 bar is about x1.8 more. Overcharge (Splitting Lance) is not a slam and keeps the plain ratio.
 */
export const SLAM_CHARGE = 0.3;
export const slamCharge = (ratio: number) => 1 + SLAM_CHARGE * Math.max(0, ratio - 1);


/**
 * v1.77 Eviscerate (James, Dec 31 2026, after Path of Exile 2's Eviscerate): spend Surge, then zip to every enemy you
 * can see and cut each one. EVIS_HITS cuts at evisDmg each; a lone enemy takes the spare cuts at EVIS_REPEAT.
 * Bloodrush (spend-all) uses the slams' charged payoff as a damage budget and spreads it over more cuts:
 * +2 cuts per extra 40 Surge (up to EVIS_MAX_HITS), each cut at ratio x slamCharge(ratio) x EVIS_HITS / cuts.
 * Targets: alive, within EVIS_RANGE tiles, on screen (EVIS_SCREEN half-box in tiles at 852x393) and reachable on a
 * clear line (the v1.75 shot check), chained nearest first from where she stands. She is untouchable while she zips,
 * the camera stays where it was, and she comes back to where she started.
 */
export const evisDmg = lin(340, 63);
export const EVIS_HITS = 5;
export const EVIS_MAX_HITS = 10;
export const EVIS_RANGE = 8;
/** on-screen half box in tiles along the two iso axes: |dx - dy| <= u, |dx + dy| <= v (852x393 at 2x art scale) */
export const EVIS_SCREEN = { u: 12, v: 11 };
/** seconds per cut (dash then slash) and for the dash home */
export const EVIS_STEP = 0.1;
export const EVIS_BACK = 0.15;
/** a cut on an enemy already cut this zip (a lone target takes the spare cuts) */
export const EVIS_REPEAT = 0.2;
/** Eviscerate is a pack pick: champions, uniques and bosses take the AoE share like Resonant Nova */
export const evisVsElite = () => BAL.wlAoeElite;
/** Bloodrush: extra cuts for the Surge past 40 */
export const bloodrushCuts = (ratio: number) => Math.min(EVIS_MAX_HITS, EVIS_HITS + Math.floor(2 * Math.max(0, ratio - 1) + 1e-9));
/** Twin Cuts: every enemy is cut twice, the second at this share */
export const twinCutPct = (m: number) => Math.min(80, 50 + 2 * (L(m) - 1));
/** Shadow Step: more reach and two more cuts */
export const shadowReach = (m: number) => Math.min(4, 2 + 0.1 * (L(m) - 1));
export const SHADOW_CUTS = 2;

/** spend-all bonuses that grow with the bar (Overcharge: +1 bolt per extra 40) */
export const overchargeBolts = (spent: number) => Math.floor(Math.max(0, spendAllInfo(spent, SURGE).ratio - 1));

// ---- Utility (free, 30 s + 1.5 s per rank like the Wizard) ----
export const wlUtilDur = utilDur;
export const wardDef = lin(30, 4);
export const wardRes = (l: number) => Math.min(30, 10 + 0.5 * (L(l) - 1));
export const hardenedDef = (m: number) => 20 + 3 * (L(m) - 1);
export const thornPct = (m: number) => 30 + 3 * (L(m) - 1);
/** Ward's base retaliation (stance element) on melee attackers, share of the hit taken */
export const WARD_THORN = 20;
/** v1.68: Ward with a shield: defense ×1.5 and +5% attack speed */
export const WARD_SHIELD_DEF = 1.5;
export const WARD_SHIELD_IAS = 5;
/** v1.68: Wildlance throws hit ×1.1 with a javelin */
export const JAV_THROW = 1.1;
export const fleetMove = (m: number) => Math.min(25, 10 + 0.5 * (L(m) - 1));

export const tempoSpeed = lin(20, 1);
export const TEMPO_SURGE = 1.5;
export const fleetFeet = (m: number) => Math.min(30, 10 + 1 * (L(m) - 1));
export const stokePct = (m: number) => 15 + 1.5 * (L(m) - 1);
export const STOKE_OVER = 100;

export const markPct = (l: number) => 12 + 1.2 * (L(l) - 1);
export const deepMark = (m: number) => 10 + 1 * (L(m) - 1);
export const MARK_STATUS = 1.5;
export const HUNTER_SURGE = 1.5;
export const MARK_RANGE = 10;

// ---- Ultimates (one shared 6.5 s cooldown) ----
export const TEMPEST_T = 3;
export const TEMPEST_N = 10;
export const TEMPEST_R = 4.5;
export const TEMPEST_HIT_R = 1.3;
/** v1.69: 45%+7 -> 32%+5 per rank */
export const tempestDmg = lin(32, 5);
export const widerStorm = (m: number) => 1 + 0.05 * (L(m) - 1);
export const BARRAGE_N = 4;
export const lingerT = (m: number) => 1.5 + 0.05 * (L(m) - 1);

export const skyDmg = lin(280, 34);
export const SKY_R = 1.4;
export const SKY_BEAM_T = 3;
export const SKY_BEAM_TICK = 0.5;
export const SKY_BEAM_PCT = 40;
export const SKY_RANGE = 9;
export const skyVsElite = () => BAL.wlSkyElite;
export const heavierPct = (m: number) => 25 + 3 * (L(m) - 1);
export const longerBeam = (m: number) => 1.5 + 0.05 * (L(m) - 1);
export const shatterPct = (m: number) => 30 + 2 * (L(m) - 1);

export const CONV_T = 4;
export const convDmg = lin(20, 2);
export const overflowPer40 = (m: number) => 15 + 0.5 * (L(m) - 1);
export const prismDmg = (m: number) => 150 + 8 * (L(m) - 1);
export const PRISM_R = 3;

const M = (d: SkillModDef): SkillModDef => d;
type Def = Omit<SkillDef, "cls" | "implemented" | "kind" | "prereq"> & Partial<Pick<SkillDef, "kind" | "prereq" | "implemented">>;
const D = (d: Def): SkillDef => ({ prereq: [], kind: "active", cls: "wildlance", ...d, implemented: d.implemented ?? true });
const GAIN_TXT = `Builds Surge on hit: ${SURGE_GAIN} for the first enemy, +${SURGE_EXTRA} for each more enemy (up to ${SURGE_CAP} per attack). Nothing on a miss.`;
const ELEM_TXT = "Uses your stance element.";
const SPEND_TXT = `Spend-all: costs ALL your Surge (at least ${SURGE_COST}). ${SURGE_COST} = ×1, 80 = ×2, 150 = ×3.75 damage; Surge past 150 from gear counts half.`;
const pm = (v: number) => (v >= 0 ? `+${P(v)}` : `${P(v)}`);
/** v1.76: the slam spend-alls' charge payoff, spelled out (80 = x2.6, 120 = x4.8, 150 = x6.84 with SLAM_CHARGE 0.3) */
const slamX = (spent: number) => fmtN(Math.round((spent / SURGE_COST) * slamCharge(spent / SURGE_COST) * 100) / 100);
const SLAM_TXT = `Spend-all: costs ALL your Surge (at least ${SURGE_COST}). Charged slam: the fuller the bar, the more each Surge is worth. ${SURGE_COST} = ×1, 80 = ×${slamX(80)}, 120 = ×${slamX(120)}, 150 = ×${slamX(150)} damage; Surge past 150 from gear counts half.`;

export const WL_SKILLS: SkillDef[] = [
  // ---- Basic: build Surge ----
  D({ id: "wl_jab", name: "Spear Jab", tab: "lbasic", reqLvl: 1, row: 0, col: 0, glyph: "➶",
    resGain: () => SURGE_GAIN,
    blurb: "A quick spear thrust in a three-beat rhythm: every third one hits harder and pierces. Builds Surge.",
    effect: (l) => `${pm(jabDmg(l))} weapon damage; every 3rd jab ×${JAB_THIRD} and pierces ${JAB_PIERCE} tiles behind. ${ELEM_TXT} ${GAIN_TXT}`,
    mods: [
      M({ id: "wl_jab_lunge", name: "Lunge", blurb: "Dash to a target a few tiles away, then jab. The jab pins it. Bosses and elites resist.", effect: (m) => `Dash up to ${fmtN(lungeRange(m))} tiles, then jab; the first jab always lands; pins ${S(lungePin(m))}` }),
      M({ id: "wl_jab_third", name: "Third Beat", blurb: "The third jab hits much harder.", effect: (m) => `3rd jab ×${thirdBeatMul(m).toFixed(2)} (was ×${JAB_THIRD})` }),
      M({ id: "wl_jab_flurry", name: "Flurry", blurb: "Four rapid stabs; the last leaves a spearhead that bursts 2 s later. Each stab stacks its status.", effect: (m) => `${FLURRY_STABS} stabs at ${P(flurryPct(m))} each; burst ${pm(flurryDet(m))} weapon damage after ${FLURRY_DET_T}s` }),
    ],
  }),
  D({ id: "wl_sweep", name: "Sweeping Arc", tab: "lbasic", reqLvl: 1, row: 0, col: 1, glyph: "◠",
    resGain: () => SURGE_GAIN,
    blurb: "A wide spear sweep that hits every enemy in front. Less damage per enemy. Builds Surge.",
    effect: (l) => `${pm(sweepDmg(l))} weapon damage to every enemy in front. ${ELEM_TXT} ${GAIN_TXT}`,
    mods: [
      M({ id: "wl_sweep_full", name: "Full Sweep", blurb: "Hits all the way around you, a bit further.", effect: (m) => `Hits all around, +${fullSweepReach(m).toFixed(2)} tiles reach` }),
      M({ id: "wl_sweep_wake", name: "Wake", blurb: "Leaves a trail of your element where you sweep.", effect: (m) => `${P(wakePct(m))} of a sweep per second for ${WAKE_T}s in the arc` }),
      M({ id: "wl_sweep_double", name: "Double Sweep", blurb: "A second sweep right after the first.", effect: (m) => `Second sweep at ${P(doubleSweepPct(m))}` }),
    ],
  }),
  D({ id: "wl_skewer", name: "Skewer Throw", tab: "lbasic", reqLvl: 1, row: 0, col: 2, glyph: "➹",
    resGain: () => SURGE_GAIN,
    blurb: "Throw your spear at a target; it snaps back at once. Fires in place, never walks you in. Builds Surge.",
    effect: (l) => `${pm(skewerDmg(l))} weapon damage at range ${SKEWER_RANGE}. ${ELEM_TXT} ${GAIN_TXT}`,
    mods: [
      M({ id: "wl_skewer_pierce", name: "Piercing", blurb: "Flies through enemies.", effect: (m) => `Hits up to ${pierceCount(m) + 1} enemies in a wider line` }),
      M({ id: "wl_skewer_heavy", name: "Heavy Skewer", blurb: "A heavier throw: one hit that lands harder.", effect: (m) => `One hit for +${P(heavyPct(m))} damage, more knockback` }),
      M({ id: "wl_skewer_splinter", name: "Splinter", blurb: "Splits into three shards on impact.", effect: (m) => `${SPLINTER_N} shards at ${P(splinterPct(m))} to enemies within ${SPLINTER_R} tiles · shards build no Surge` }),
    ],
  }),
  // ---- Combat: 40 Surge ----
  D({ id: "wl_fall", name: "Spearfall", tab: "lcombat", reqLvl: 6, row: 0, col: 0, glyph: "⇓",
    resCost: () => SURGE_COST,
    blurb: "Hurl the spear skyward; it lands on the target a moment later. The single-target pick.",
    effect: (l) => `${pm(fallDmg(l))} weapon damage in ${FALL_R} tiles after ${FALL_DELAY}s · ×${fallVsElite()} to champions, uniques and bosses · ${SURGE_COST} Surge`,
    mods: [
      M({ id: "wl_fall_sky", name: "Skybreak", spendAll: true, blurb: "Spend-all: the whole bar goes into one huge spear.", effect: () => `${SLAM_TXT} Landing +0.4 tiles per extra ${SURGE_COST}` }),
      M({ id: "wl_fall_fallout", name: "Fallout", blurb: "Leaves a patch of your element.", effect: (m) => `${P(falloutPct(m))} of the hit per second for ${FALLOUT_T}s` }),
      M({ id: "wl_fall_twin", name: "Twin Fall", blurb: "A second spear lands right after.", effect: (m) => `Second spear at ${P(twinPct(m))} after ${TWIN_DELAY}s` }),
    ],
  }),
  D({ id: "wl_nova", name: "Resonant Nova", tab: "lcombat", reqLvl: 6, row: 0, col: 1, glyph: "✺",
    resCost: () => SURGE_COST,
    blurb: "Slam the spear butt down: a ring of your element bursts out around you. The pack pick.",
    effect: (l) => `${pm(novaDmg(l))} weapon damage within ${NOVA_R} tiles · ${SURGE_COST} Surge`,
    mods: [
      M({ id: "wl_nova_mega", name: "Mega Slam", spendAll: true, blurb: "Spend-all: dump the whole bar into one huge slam.", effect: () => `${SLAM_TXT} Radius +0.4 tiles per extra ${SURGE_COST}` }),
      M({ id: "wl_nova_field", name: "Spearfield", blurb: "A ring of spears circles you and pulses your element.", effect: (m) => `${P(fieldPct(m))} weapon damage every ${FIELD_TICK}s within ${FIELD_R} tiles for ${FIELD_T}s · moves with you · up to ${FIELD_MAX} at once` }),
      M({ id: "wl_nova_gather", name: "Gathering", blurb: "Pulls enemies in before the burst. Bosses and elites resist.", effect: (m) => `Pulls enemies within ${fmtN(gatherReach(m))} tiles` }),
    ],
  }),
  D({ id: "wl_lance", name: "Splitting Lance", tab: "lcombat", reqLvl: 6, row: 0, col: 2, glyph: "⟴",
    resCost: () => SURGE_COST,
    blurb: "Throw a lance that bursts on impact into bolts at the enemies around it. Fires in place.",
    effect: (l) => `${pm(lanceDmg(l))} weapon damage, then up to ${LANCE_BOLTS} bolts at ${LANCE_BOLT_PCT}% to enemies within ${lanceBurstR()} tiles · ${SURGE_COST} Surge`,
    mods: [
      M({ id: "wl_lance_over", name: "Overcharge", spendAll: true, blurb: "Spend-all: more damage and one more bolt per extra 40 Surge.", effect: () => `${SPEND_TXT} +1 bolt per extra ${SURGE_COST}` }),
      M({ id: "wl_lance_seek", name: "Seeking Bolts", blurb: "Bolts go for the weakest enemies first and hit harder.", effect: (m) => `Bolts aim at the lowest-life enemies, +${P(seekingPct(m))} damage` }),
      M({ id: "wl_lance_long", name: "Long Burst", blurb: "The bolts reach further.", effect: (m) => `Bolts reach ${fmtN(lanceBurstR(m))} tiles` }),
    ],
  }),
  D({ id: "wl_evis", name: "Eviscerate", tab: "lcombat", reqLvl: 6, row: 0, col: 3, glyph: "✂",
    resCost: () => SURGE_COST,
    blurb: "Zip from enemy to enemy across the screen and cut each one, then dash back. You can't be hit while you zip. The spread-pack pick.",
    effect: (l) => `${EVIS_HITS} cuts at ${pm(evisDmg(l))} weapon damage to different enemies you can see within ${EVIS_RANGE} tiles (a lone enemy takes the spare cuts at ${P(EVIS_REPEAT * 100)}) · ×${evisVsElite()} to champions, uniques and bosses · never through walls · ${SURGE_COST} Surge`,
    mods: [
      M({ id: "wl_evis_blood", name: "Bloodrush", spendAll: true, blurb: "Spend-all: pour the whole bar in for more cuts and more damage.", effect: () => `${SLAM_TXT} The total is spread over more cuts: +2 cuts per extra ${SURGE_COST} Surge, up to ${EVIS_MAX_HITS}.` }),
      M({ id: "wl_evis_twin", name: "Twin Cuts", blurb: "Cut every enemy twice.", effect: (m) => `Each enemy takes a second cut at ${P(twinCutPct(m))}` }),
      M({ id: "wl_evis_shadow", name: "Shadow Step", blurb: "Reach further and cut more enemies.", effect: (m) => `+${fmtN(shadowReach(m))} tiles reach, +${SHADOW_CUTS} cuts` }),
    ],
  }),
  // ---- Utility: free, long ----
  D({ id: "wl_ward", name: "Elemental Ward", tab: "lutility", reqLvl: 12, row: 0, col: 0, glyph: "🛡",
    blurb: "More defense and resistances; melee attackers take your stance element back. No Surge cost.",
    effect: (l) => `+${P(wardDef(l))} defense, +${fmtN(wardRes(l))}% all resistances, attackers take ${WARD_THORN}% back, for ${fmtN(wlUtilDur(l))}s · with a shield: defense ×${WARD_SHIELD_DEF} and +${WARD_SHIELD_IAS}% attack speed · free`,
    mods: [
      M({ id: "wl_ward_hard", name: "Hardened", blurb: "Even more defense.", effect: (m) => `+${P(hardenedDef(m))} defense` }),
      M({ id: "wl_ward_thorn", name: "Thorned", blurb: "Attackers take much more back.", effect: (m) => `Attackers take ${P(WARD_THORN + thornPct(m))} back` }),
      M({ id: "wl_ward_fleet", name: "Fleet", blurb: "Move faster while it lasts.", effect: (m) => `+${P(fleetMove(m))} move speed` }),
    ],
  }),
  D({ id: "wl_tempo", name: "Wild Tempo", tab: "lutility", reqLvl: 12, row: 0, col: 1, glyph: "⚡",
    blurb: "Faster attacks and movement, so more Surge per second. No Surge cost.",
    effect: (l) => `+${P(tempoSpeed(l))} attack and move speed for ${fmtN(wlUtilDur(l))}s · free`,
    mods: [
      M({ id: "wl_tempo_surge", name: "Surge", blurb: "Basic hits build 50% more Surge.", effect: () => `Surge on hit ×${TEMPO_SURGE}: ${SURGE_GAIN * TEMPO_SURGE} first, +${SURGE_EXTRA * TEMPO_SURGE} per extra enemy, ${SURGE_CAP * TEMPO_SURGE} max` }),
      M({ id: "wl_tempo_feet", name: "Fleet Feet", blurb: "Even faster movement.", effect: (m) => `+${P(fleetFeet(m))} move speed` }),
      M({ id: "wl_tempo_stoke", name: "Stoke", blurb: "More damage while your bar is above 100.", effect: (m) => `+${P(stokePct(m))} damage above ${STOKE_OVER} Surge` }),
    ],
  }),
  D({ id: "wl_mark", name: "Mark the Prey", tab: "lutility", reqLvl: 12, row: 0, col: 2, glyph: "◎",
    blurb: "Mark the nearest elite (or nearest enemy): it takes more damage and your statuses on it last 50% longer. Works on bosses.",
    effect: (l) => `Marked enemy takes +${P(markPct(l))} damage for ${fmtN(wlUtilDur(l))}s · free`,
    mods: [
      M({ id: "wl_mark_deep", name: "Deep Mark", blurb: "The mark is stronger.", effect: (m) => `+${P(deepMark(m))} more damage taken` }),
      M({ id: "wl_mark_spread", name: "Spreading Mark", blurb: "When the marked enemy dies, the mark jumps to the next.", effect: () => `On death, marks the nearest enemy within ${MARK_RANGE} tiles` }),
      M({ id: "wl_mark_focus", name: "Hunter's Focus", blurb: "Hits on the marked enemy build 50% more Surge.", effect: () => `Surge on hit ×${HUNTER_SURGE} on the mark` }),
    ],
  }),
  // ---- Ultimates: one shared 6.5 s cooldown ----
  D({ id: "wl_tempest", name: "Tempest of Spears", tab: "lultimate", reqLvl: 18, row: 0, col: 0, glyph: "☄", cool: WL_ULT_CD, cdGroup: WL_ULT_GROUP,
    blurb: "Spears of your element rain across a big area for a few seconds. The pack melter.",
    effect: (l) => `${TEMPEST_N} spears over ${TEMPEST_T}s within ${TEMPEST_R} tiles, ${pm(tempestDmg(l))} weapon damage each · ${WL_ULT_CD}s shared cooldown`,
    mods: [
      M({ id: "wl_tempest_wide", name: "Wider Storm", blurb: "A bigger storm.", effect: (m) => `${P((widerStorm(m) - 1) * 100 + 20)} wider` }),
      M({ id: "wl_tempest_barrage", name: "Barrage", blurb: "More spears.", effect: () => `+${BARRAGE_N} spears` }),
      M({ id: "wl_tempest_linger", name: "Lingering", blurb: "The storm lasts longer.", effect: (m) => `+${S(lingerT(m))}, same spears per second` }),
    ],
  }),
  D({ id: "wl_sky", name: "Skypiercer", tab: "lultimate", reqLvl: 18, row: 0, col: 1, glyph: "⇣", cool: WL_ULT_CD, cdGroup: WL_ULT_GROUP,
    blurb: "A giant spear lands on the target for one huge hit, then a beam pulses on the spot. The boss pick.",
    effect: (l) => `${pm(skyDmg(l))} weapon damage, ×${skyVsElite()} to champions, uniques and bosses, then ${SKY_BEAM_PCT}% every ${SKY_BEAM_TICK}s for ${SKY_BEAM_T}s · ${WL_ULT_CD}s shared cooldown`,
    mods: [
      M({ id: "wl_sky_heavy", name: "Heavier", blurb: "A harder impact.", effect: (m) => `+${P(heavierPct(m))} impact damage` }),
      M({ id: "wl_sky_beam", name: "Longer Beam", blurb: "The beam lasts longer.", effect: (m) => `+${S(longerBeam(m))} beam` }),
      M({ id: "wl_sky_shatter", name: "Shatterpoint", blurb: "Much more damage on a Marked enemy.", effect: (m) => `+${P(shatterPct(m))} damage on the marked enemy` }),
    ],
  }),
  D({ id: "wl_conv", name: "Primal Convergence", tab: "lultimate", reqLvl: 18, row: 0, col: 2, glyph: "✦", cool: WL_ULT_CD, cdGroup: WL_ULT_GROUP,
    blurb: "For 4 s the spear carries all four elements: every hit applies every status.",
    effect: (l) => `${CONV_T}s: +${P(convDmg(l))} damage, every hit burns, shocks, chills and poisons · ${WL_ULT_CD}s shared cooldown · free`,
    mods: [
      M({ id: "wl_conv_over", name: "Overflow", spendAll: true, blurb: "Spend-all: pour the whole bar in for more damage during it.", effect: (m) => `Spends ALL Surge (at least ${SURGE_COST}): +${P(overflowPer40(m))} damage per ${SURGE_COST} spent` }),
      M({ id: "wl_conv_prism", name: "Prism Nova", blurb: "A nova of every element when it ends.", effect: (m) => `${pm(prismDmg(m))} weapon damage within ${PRISM_R} tiles at the end` }),
      M({ id: "wl_conv_storm", name: "Stormfront", blurb: "Lightning arcs off every hit.", effect: () => `Every hit arcs to ${WL_ARC.big.n} more enemies` }),
    ],
  }),
];

export const WL_IDS = new Set(WL_SKILLS.map((s) => s.id));
/** skills that fire in place (no melee walk-in): throws, slams around you, buffs, Ultimates */
export const WL_RANGED = new Set(["wl_skewer", "wl_fall", "wl_lance", "wl_sky"]);
