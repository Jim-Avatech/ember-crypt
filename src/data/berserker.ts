/**
 * v1.39 Berserker: a new melee class (the classic Barbarian is unchanged). Basics build Fury on hit, Combat skills
 * spend it, Utility is free (long buffs), Ultimates are on a short cooldown. Fury follows the shared class resource
 * rules in resources.ts (the same code as the Wizard's Arcane, only the numbers differ). Bleed, stun, pull and
 * knockback are shared monster effects in game.ts (applyBleed / applyStun / applyPull / applyKnock): bosses and
 * elites resist stun and pull the same way they resist a freeze.
 *
 * Damage numbers are "+% weapon damage" on top of the hero's normal weapon hit (like Bash and Whirlwind).
 */
import { fmtN } from "./fmt";
import { BAL } from "../balance";
import { FURY, resourceHitGain } from "./resources";
import type { SkillDef, SkillModDef } from "./skills";

export { FURY };
export const FURY_GAIN = FURY.firstHit;
export const FURY_EXTRA = FURY.extraHit;
export const FURY_CAP = FURY.castCap;
export const FURY_COST = FURY.combatCost;
export const BZK_ULT_CD = FURY.ultCooldown;
export const BZK_UTIL_DUR_MUL = FURY.utilDurMul;
/** Fury Surge: while War Shout is up, every Fury gain (and the per-cast cap) is ×1.5: 30 / +7.5 / 45 */
export const FURY_SURGE_MUL = 1.5;
/** the Fury the n-th distinct enemy hit of one Basic cast gives (mul: Fury Surge) */
export const furyHitGain = (n: number, mul = 1) => resourceHitGain(FURY, n, mul);
/** the Basics whose hits build Fury (nothing else does: not bleeds, not Combat, not Ultimates) */
export const FURY_BASICS = new Set(["bzk_bash", "bzk_frenzy", "bzk_cleave"]);

const L = (l: number) => Math.max(1, l);
const lin = (a: number, b: number) => (l: number) => a + b * (L(l) - 1);
const P = (v: number) => `${fmtN(v)}%`;
const S = (v: number) => `${fmtN(v)}s`;

// ---- Basic ----
export const bzBashDmg = lin(140, 50);
export const bzBashAR = lin(20, 5);
export const BZ_BASH_KNOCK = 6;
/** v1.70: Bash swings slowly, so each hit builds Fury at twice the shared Fury-on-hit numbers (Frenzy swings about twice as often and keeps 1) */
export const BASH_FURY_MUL = 2;
export const crushingMul = (m: number) => 1.2 + 0.03 * (L(m) - 1);
export const shockwavePct = (m: number) => Math.min(80, 50 + 2 * (L(m) - 1));
export const SHOCKWAVE_R = 1.5;
/** Concussion: always under a second */
export const concussionStun = (m: number) => Math.min(0.95, 0.6 + 0.03 * (L(m) - 1));

export const bzFrenzyDmg = lin(35, 8);
export const bzFrenzyAR = lin(20, 6);
/** per-stack attack and move speed, % (the same stacks as the classic Frenzy: 5 max) */
export const bzFrenzyIas = lin(8, 1);
export const savagePct = (m: number) => BAL.savageBase + BAL.savageGrow * (L(m) - 1);
export const widePct = (m: number) => Math.min(80, 50 + 2 * (L(m) - 1));
export const WIDE_R = 1.3;
export const throwFrenzyMul = (m: number) => Math.min(1.1, 0.85 + 0.02 * (L(m) - 1));
export const THROW_RANGE = 7;

export const bzCleaveDmg = lin(50, 30);
export const bzCleaveAR = lin(15, 5);
export const doubleCleavePct = (m: number) => Math.min(90, 60 + 3 * (L(m) - 1));
export const fullCircleReach = (m: number) => 0.4 + 0.03 * (L(m) - 1);
export const bleedCleavePct = (m: number) => Math.min(80, 40 + 3 * (L(m) - 1));
export const BLEED_T = 3;

// ---- Combat (40 Fury) ----
/** v1.76: 220%+56 -> 250%+61 per rank (about +5-8% per slam at high levels) */
export const hammerDmg = lin(250, 61);
/** Hammer's damage multiplier against champions, uniques and bosses (the single-target pick) */
export const hammerVsElite = () => BAL.hammerElite;
export const HAMMER_AHEAD = 1.8;
export const HAMMER_R = 2;
export const earthbreakerMul = (m: number) => 1 + 0.03 * (L(m) - 1);
export const earthbreakerR = (m: number) => 0.4 + 0.02 * (L(m) - 1);
export const aftershockPct = (m: number) => Math.min(70, 40 + 3 * (L(m) - 1));
export const AFTERSHOCK_LEN = 4.5;
export const staggerStun = (m: number) => Math.min(1.6, 1.0 + 0.05 * (L(m) - 1));

/** tuned at or below the classic Whirlwind: same 1 s spin and tick, a little less per hit */
export const BZ_WW_DUR = 1.0;
export const BZ_WW_TICK = 0.22;
/** the Berserker's Whirlwind spins toward the nearest enemy within this many tiles while the stick is idle */
export const BZ_WW_SEEK = 7;
export const bzWwDmg = lin(26, 24);
export const endlessDur = (m: number) => 0.5 + 0.04 * (L(m) - 1);
export const endlessMul = (m: number) => 1.15 + 0.02 * (L(m) - 1);
export const dustPct = (m: number) => Math.min(70, 35 + 3 * (L(m) - 1));
export const DUST_R = 4.5;
export const vortexReach = (m: number) => 3.5 + 0.1 * (L(m) - 1);

export const bzLeapDmg = lin(100, 18);
export const LEAP_R = 1.4;
export const LEAP_RANGE = 6;
export const LEAP_DUR = 0.5;
export const heavyMul = (m: number) => 1.2 + 0.04 * (L(m) - 1);
export const heavyR = (m: number) => 0.5 + 0.03 * (L(m) - 1);
export const pullReach = (m: number) => 4 + 0.15 * (L(m) - 1);
export const secondLeapWindow = (m: number) => 2 + 0.1 * (L(m) - 1);

// ---- Utility (free, long) ----
export const shoutDur = (l: number) => BZK_UTIL_DUR_MUL * (8 + 0.25 * L(l));
export const shoutPct = lin(20, 2);
export const rallyPct = (m: number) => 10 + 2 * (L(m) - 1);
export const surgeExtra = (m: number) => (L(m) - 1) * 1;
export const demoralizePct = (m: number) => Math.min(25, 10 + 0.5 * (L(m) - 1));
export const DEMORALIZE_R = 5;

export const ironDur = (l: number) => BZK_UTIL_DUR_MUL * (8 + 0.25 * L(l));
export const ironDef = lin(40, 5);
export const ironRes = (l: number) => Math.min(40, 10 + (L(l) - 1));
export const hardenedDef = (m: number) => 20 + 3 * (L(m) - 1);
export const hardenedRes = (m: number) => Math.min(20, 5 + 0.5 * (L(m) - 1));
export const spikedPct = (m: number) => 30 + 3 * (L(m) - 1);
export const unyieldingPct = (m: number) => Math.min(50, 25 + 1.5 * (L(m) - 1));
/** Unyielding cuts any single hit bigger than this share of max life */
export const UNYIELDING_OVER = 0.1;

export const STOMP_CD = 6;
export const STOMP_R = 3.2;
export const stompDmg = lin(-50, 4);
export const stompStun = (l: number) => Math.min(2.5, 1.4 + 0.05 * (L(l) - 1));
export const quakeStunExtra = (m: number) => 0.5 + 0.05 * (L(m) - 1);
/** Ground Stomp's Pull uses the same reach curve as Leap Attack's Pull */
export const stompPullReach = pullReach;

/** v1.42: Crushing Tremor became Pull. Saved picks and points keep their slot. No SAVE_VERSION bump. */
export const BZK_MOD_REMAP: Record<string, string> = {
  bzk_stomp_tremor: "bzk_stomp_pull",
};
export const STOMP_KNOCK = 8;

// ---- Ultimates (5 s cooldown) ----
export const QUAKE_DUR = 3;
export const QUAKE_TICK = 1;
export const QUAKE_R = 3;
export const quakeDmg = lin(30, 6);
export const tremorsMul = (m: number) => 1.2 + 0.04 * (L(m) - 1);
export const fissuresR = (m: number) => 0.8 + 0.05 * (L(m) - 1);
export const staggerSlow = (m: number) => Math.min(50, 30 + 1 * (L(m) - 1));
export const STAGGER_FIRST_STUN = 0.5;

export const wrathDur = (l: number) => Math.min(4, 3 + 0.05 * (L(l) - 1));
export const wrathDmg = lin(24, 1);
export const WRATH_IAS = 30;
export const ragePct = (m: number) => 10 + 2 * (L(m) - 1);
export const bloodthirstPct = (m: number) => Math.min(8, 3 + 0.3 * (L(m) - 1));
export const unstoppablePct = (m: number) => Math.min(30, 15 + 1 * (L(m) - 1));

export const CHAINS_DUR = 3;
/** radians / second at 0 IAS; attack speed scales the spin (v1.46, was a 0.2 s homing pulse) */
export const CHAINS_SPIN = Math.PI * 1.6;
/** per-enemy hit cooldown, so one target can't take every blade pass */
export const CHAINS_HIT_CD = 0.35;
/** width of a sweeping chain / blade, in tiles */
export const CHAINS_HIT_W = 0.45;
export const CHAINS_R = 4.5;
export const CHAINS_BLADES = 3;
export const chainsDmg = lin(-20, 5);
export const moreBladesDmg = (m: number) => 10 + 2 * (L(m) - 1);
export const longChainsR = (m: number) => 2 + 0.1 * (L(m) - 1);
export const barbedPct = (m: number) => Math.min(60, 30 + 3 * (L(m) - 1));

const M = (d: SkillModDef): SkillModDef => d;
type Def = Omit<SkillDef, "cls" | "implemented" | "kind" | "prereq"> & Partial<Pick<SkillDef, "kind" | "prereq" | "implemented">>;
const D = (d: Def): SkillDef => ({ prereq: [], kind: "active", cls: "berserker", ...d, implemented: d.implemented ?? true });
const GAIN_TXT = `Builds Fury on hit: ${FURY_GAIN} for the first enemy, +${FURY_EXTRA} for each more enemy (up to ${FURY_CAP} per swing). Nothing on a miss.`;
const pm = (v: number) => (v >= 0 ? `+${P(v)}` : `${P(v)}`);

export const BZK_SKILLS: SkillDef[] = [
  // ---- Basic: build Fury ----
  D({ id: "bzk_bash", name: "Bash", tab: "bbasic", reqLvl: 1, row: 0, col: 0, glyph: "✊",
    resGain: () => FURY_GAIN,
    blurb: "A big single hit that knocks the enemy back. Builds Fury.",
    effect: (l) => `${pm(bzBashDmg(l))} weapon damage, knockback. ${GAIN_TXT}`,
    mods: [
      M({ id: "bzk_bash_crush", name: "Crushing Blow", blurb: "Bash hits harder.", effect: (m) => `Bash deals ${P((crushingMul(m) - 1) * 100)} more damage` }),
      M({ id: "bzk_bash_shock", name: "Shockwave", blurb: "Enemies near the target take part of the hit.", effect: (m) => `${P(shockwavePct(m))} of the hit to enemies within ${SHOCKWAVE_R} tiles of the target` }),
      M({ id: "bzk_bash_concuss", name: "Concussion", blurb: "Bash stuns for under a second. Bosses and elites resist.", effect: (m) => `Stuns ${S(concussionStun(m))}; bosses and elites resist` }),
    ],
  }),
  D({ id: "bzk_frenzy", name: "Frenzy", tab: "bbasic", reqLvl: 1, row: 0, col: 1, glyph: "⚔",
    resGain: () => FURY_GAIN,
    blurb: "Two quick swings that stack attack and move speed. Works with two-handers. Builds Fury.",
    effect: (l) => `Two swings at ${pm(bzFrenzyDmg(l))} weapon damage; each hit adds a stack (+${bzFrenzyIas(l)}% attack and move speed, 5 max). ${GAIN_TXT}`,
    mods: [
      M({ id: "bzk_frenzy_savage", name: "Savage Frenzy", blurb: "More damage for each Frenzy stack.", effect: (m) => `+${savagePct(m).toFixed(2).replace(/\.?0+$/, "")}% damage per stack (5 max)` }),
      M({ id: "bzk_frenzy_wide", name: "Wide Frenzy", blurb: "Each swing also hits enemies around the target.", effect: (m) => `${P(widePct(m))} of the hit to enemies within ${WIDE_R} tiles` }),
      M({ id: "bzk_frenzy_throw", name: "Throwing Frenzy", blurb: "Frenzy throws whatever weapon you hold. It comes back at once.", effect: (m) => `Throws your weapon (any weapon, range ${THROW_RANGE}) for ${P(throwFrenzyMul(m) * 100)} of a Frenzy hit; it returns instantly`, delivery: "ranged", range: THROW_RANGE }),
    ],
  }),
  D({ id: "bzk_cleave", name: "Cleave", tab: "bbasic", reqLvl: 1, row: 0, col: 2, glyph: "⟋",
    resGain: () => FURY_GAIN,
    blurb: "A sweep in front that hits every enemy in the arc. Less damage than Bash. Builds Fury.",
    effect: (l) => `${pm(bzCleaveDmg(l))} weapon damage to every enemy in front. ${GAIN_TXT}`,
    mods: [
      M({ id: "bzk_cleave_double", name: "Double Cleave", blurb: "A second sweep right after the first.", effect: (m) => `Second sweep at ${P(doubleCleavePct(m))}` }),
      M({ id: "bzk_cleave_circle", name: "Full Circle", blurb: "Cleave hits all the way around you, a bit further.", effect: (m) => `Hits all around, +${fullCircleReach(m).toFixed(2)} tiles reach` }),
      M({ id: "bzk_cleave_bleed", name: "Bleeding Cleave", blurb: "Enemies hit bleed.", effect: (m) => `Bleed ${P(bleedCleavePct(m))} of the hit over ${BLEED_T}s` }),
    ],
  }),
  // ---- Combat: spend 40 Fury ----
  D({ id: "bzk_hammer", name: "Hammer of the Ancients", tab: "bcombat", reqLvl: 6, row: 0, col: 0, glyph: "⚒",
    resCost: () => FURY_COST,
    blurb: "A huge slam on the ground in front of you.",
    effect: (l) => `${pm(hammerDmg(l))} weapon damage in a ${HAMMER_R}-tile area in front · x${hammerVsElite()} damage to champions, uniques and bosses · ${FURY_COST} Fury`,
    mods: [
      M({ id: "bzk_hammer_earth", name: "Earthbreaker", blurb: "A bigger, harder slam.", effect: (m) => `${P((earthbreakerMul(m) - 1) * 100)} more damage, +${earthbreakerR(m).toFixed(2)} radius` }),
      M({ id: "bzk_hammer_after", name: "Aftershock", blurb: "A shock runs forward in a line.", effect: (m) => `${P(aftershockPct(m))} of the hit along a ${AFTERSHOCK_LEN}-tile line` }),
      M({ id: "bzk_hammer_stagger", name: "Staggering Slam", blurb: "Stuns what it hits. Bosses and elites resist.", effect: (m) => `Stuns ${S(staggerStun(m))}; bosses and elites resist` }),
    ],
  }),
  D({ id: "bzk_whirlwind", name: "Whirlwind", tab: "bcombat", reqLvl: 6, row: 0, col: 1, glyph: "🌀",
    resCost: () => FURY_COST,
    blurb: "Spin for about a second, hitting everything around you. Steer with the stick.",
    effect: (l) => `${BZ_WW_DUR}s spin, ${pm(bzWwDmg(l))} weapon damage every ${BZ_WW_TICK}s · ${FURY_COST} Fury`,
    mods: [
      M({ id: "bzk_ww_endless", name: "Endless Spin", blurb: "Spin longer and harder.", effect: (m) => `+${endlessDur(m).toFixed(2)}s, ${P((endlessMul(m) - 1) * 100)} more damage` }),
      M({ id: "bzk_ww_dust", name: "Dust Devils", blurb: "The spin throws dust devils at nearby enemies.", effect: (m) => `Each tick a dust devil hits an enemy within ${DUST_R} tiles for ${P(dustPct(m))}` }),
      M({ id: "bzk_ww_vortex", name: "Vortex", blurb: "Pulls enemies in while you spin. Bosses and elites resist.", effect: (m) => `Pulls enemies within ${fmtN(vortexReach(m))} tiles toward you` }),
    ],
  }),
  D({ id: "bzk_leap", name: "Leap Attack", tab: "bcombat", reqLvl: 6, row: 0, col: 2, glyph: "⤴",
    resCost: () => FURY_COST,
    blurb: "Leap onto the nearest enemy (or where the stick points, to get out) and land one big hit in a small area. No stun.",
    effect: (l) => `${pm(bzLeapDmg(l))} weapon damage within ${LEAP_R} tiles of where you land · ${FURY_COST} Fury`,
    mods: [
      M({ id: "bzk_leap_heavy", name: "Heavy Landing", blurb: "More damage and a wider landing.", effect: (m) => `${P((heavyMul(m) - 1) * 100)} more damage, +${heavyR(m).toFixed(2)} radius` }),
      M({ id: "bzk_leap_pull", name: "Pull", blurb: "Landing drags nearby enemies to you. Bosses and elites resist.", effect: (m) => `Pulls enemies within ${fmtN(pullReach(m))} tiles to the landing spot` }),
      M({ id: "bzk_leap_second", name: "Second Leap", blurb: "After you land, one free follow-up leap.", effect: (m) => `A free leap (no Fury) within ${S(secondLeapWindow(m))} of landing` }),
    ],
  }),
  // ---- Utility: free, long buffs ----
  D({ id: "bzk_war_shout", name: "War Shout", tab: "butility", reqLvl: 12, row: 0, col: 0, glyph: "📣",
    blurb: "A long war shout that raises your damage. No Fury cost. Recasting refreshes it.",
    effect: (l) => `+${P(shoutPct(l))} damage for ${shoutDur(l).toFixed(0)}s · free`,
    mods: [
      M({ id: "bzk_shout_rally", name: "Rallying Roar", blurb: "A bigger damage bonus.", effect: (m) => `+${P(rallyPct(m))} more damage` }),
      M({ id: "bzk_shout_surge", name: "Fury Surge", blurb: "While the shout is up, Basic hits build 50% more Fury.", effect: (m) => `Fury on hit ×${FURY_SURGE_MUL}: ${FURY_GAIN * FURY_SURGE_MUL} first, +${FURY_EXTRA * FURY_SURGE_MUL} per extra enemy, ${FURY_CAP * FURY_SURGE_MUL} max per swing${surgeExtra(m) ? `; shout lasts +${surgeExtra(m)}s` : ""}` }),
      M({ id: "bzk_shout_demor", name: "Demoralizing Roar", blurb: "Nearby enemies deal less damage while the shout is up.", effect: (m) => `Enemies within ${DEMORALIZE_R} tiles deal ${fmtN(demoralizePct(m))}% less` }),
    ],
  }),
  D({ id: "bzk_iron_skin", name: "Iron Skin", tab: "butility", reqLvl: 12, row: 0, col: 1, glyph: "🛡",
    blurb: "Harden your skin: more defense and resistances. No Fury cost.",
    effect: (l) => `+${P(ironDef(l))} defense, +${ironRes(l)}% all resistances for ${ironDur(l).toFixed(0)}s · free`,
    mods: [
      M({ id: "bzk_iron_hard", name: "Hardened", blurb: "Even more defense and resistances.", effect: (m) => `+${P(hardenedDef(m))} defense, +${fmtN(hardenedRes(m))}% resistances` }),
      M({ id: "bzk_iron_spiked", name: "Spiked Skin", blurb: "Melee attackers take part of their hit back.", effect: (m) => `Reflects ${P(spikedPct(m))} of melee damage taken` }),
      M({ id: "bzk_iron_unyield", name: "Unyielding", blurb: "The biggest hits are cut down.", effect: (m) => `Hits over ${Math.round(UNYIELDING_OVER * 100)}% of your life deal ${P(unyieldingPct(m))} less` }),
    ],
  }),
  D({ id: "bzk_stomp", name: "Ground Stomp", tab: "butility", reqLvl: 12, row: 0, col: 2, glyph: "👣", cool: STOMP_CD,
    blurb: "Stomp where you stand: low damage, a long stun in a big area. Bosses and elites resist. No Fury cost.",
    effect: (l) => `Stuns ${S(stompStun(l))} within ${STOMP_R} tiles, ${pm(stompDmg(l))} weapon damage · ${STOMP_CD}s cooldown · free`,
    mods: [
      M({ id: "bzk_stomp_quake", name: "Quake Stomp", blurb: "A longer stun.", effect: (m) => `+${S(quakeStunExtra(m))} stun` }),
      M({ id: "bzk_stomp_pull", name: "Pull", blurb: "Drags nearby enemies in toward you. Bosses and elites resist.", effect: (m) => `Pulls enemies within ${fmtN(stompPullReach(m))} tiles in toward you` }),
      M({ id: "bzk_stomp_shock", name: "Shockwave", blurb: "Knocks enemies outward.", effect: () => `Knocks enemies away from you` }),
    ],
  }),
  // ---- Ultimates: 5 s cooldown ----
  D({ id: "bzk_quake", name: "Earthquake", tab: "bultimate", reqLvl: 18, row: 0, col: 0, glyph: "🌋", cool: BZK_ULT_CD,
    blurb: "The ground shakes around where you cast it for a few seconds.",
    effect: (l) => `${QUAKE_DUR}s quake, radius ${QUAKE_R}, ${pm(quakeDmg(l))} weapon damage every ${QUAKE_TICK}s · ${BZK_ULT_CD}s cooldown`,
    mods: [
      M({ id: "bzk_quake_tremors", name: "Tremors", blurb: "Harder pulses.", effect: (m) => `${P((tremorsMul(m) - 1) * 100)} more damage` }),
      M({ id: "bzk_quake_fissure", name: "Fissures", blurb: "A wider quake.", effect: (m) => `+${fissuresR(m).toFixed(2)} radius` }),
      M({ id: "bzk_quake_stagger", name: "Stagger", blurb: "Slows enemies in it; the first pulse stuns briefly.", effect: (m) => `${P(staggerSlow(m))} slow, ${STAGGER_FIRST_STUN}s stun on the first pulse` }),
    ],
  }),
  D({ id: "bzk_wrath", name: "Unbridled Wrath", tab: "bultimate", reqLvl: 18, row: 0, col: 1, glyph: "🔥", cool: BZK_ULT_CD,
    blurb: "Become a burning avatar of rage for a few seconds: more damage and attack speed.",
    effect: (l) => `+${P(wrathDmg(l))} damage, +${WRATH_IAS}% attack speed for ${S(wrathDur(l))} · ${BZK_ULT_CD}s cooldown`,
    mods: [
      M({ id: "bzk_wrath_rage", name: "Rage", blurb: "Even more damage.", effect: (m) => `+${P(ragePct(m))} more damage` }),
      M({ id: "bzk_wrath_blood", name: "Bloodthirst", blurb: "Heal for part of the damage you deal.", effect: (m) => `Heal ${fmtN(bloodthirstPct(m))}% of damage dealt` }),
      M({ id: "bzk_wrath_unstop", name: "Unstoppable", blurb: "Nothing slows you down and hits land softer.", effect: (m) => `Can't be chilled; take ${P(unstoppablePct(m))} less damage` }),
    ],
  }),
  D({ id: "bzk_chains", name: "Chain Blades", tab: "bultimate", reqLvl: 18, row: 0, col: 2, glyph: "⛓", cool: BZK_ULT_CD,
    blurb: "For three seconds, blades on chains spin out and sweep around you.",
    effect: (l) => `${CHAINS_DUR}s, ${CHAINS_BLADES} blades spin out and sweep around you out to ${CHAINS_R} tiles. Enemies they pass through take ${pm(chainsDmg(l))} weapon damage · ${BZK_ULT_CD}s cooldown`,
    mods: [
      M({ id: "bzk_chains_more", name: "More Blades", blurb: "One more spinning blade and more damage.", effect: (m) => `+1 blade, +${P(moreBladesDmg(m))} damage` }),
      M({ id: "bzk_chains_long", name: "Long Chains", blurb: "The chains reach further.", effect: (m) => `+${fmtN(longChainsR(m))} tiles reach` }),
      M({ id: "bzk_chains_barbed", name: "Barbed Chains", blurb: "Blades leave enemies bleeding.", effect: (m) => `Bleed ${P(barbedPct(m))} of the hit over ${BLEED_T}s` }),
    ],
  }),
];

export const BZK_IDS = new Set(BZK_SKILLS.map((s) => s.id));
