/**
 * v1.39: one shared config for build-and-spend class resources (Wizard Arcane, Berserker Fury). Every rule that
 * used to be a Wizard constant (bar size, what a Basic hit gives, what a Combat skill costs, the ultimate cooldown,
 * the utility duration multiplier) reads from here, so a class only differs by its numbers, never by code.
 */
export interface ClassResourceDef {
  /** shown on the bar and in skill text */
  name: string;
  /** bar size before gear +mana (gear +mana adds to it, the same for every resource class) */
  max: number;
  color: string;
  /** a Basic cast: the first distinct enemy it hits gives this */
  firstHit: number;
  /** each further distinct enemy the same cast hits gives this */
  extraHit: number;
  /** one cast never gives more than this */
  castCap: number;
  /** what every Combat skill costs */
  combatCost: number;
  /** every Ultimate's cooldown, seconds (v1.44: Arcane 6.5 shared by all three; Fury 5 each) */
  ultCooldown: number;
  /** v1.44: true = all of the class's Ultimates share ONE cooldown (casting any starts it on all of them); false = each Ultimate has its own */
  ultShared: boolean;
  /** Utility buff durations are multiplied by this */
  utilDurMul: number;
}

export const ARCANE: ClassResourceDef = { name: "Arcane", max: 100, color: "#d450ff", firstHit: 20, extraHit: 5, castCap: 30, combatCost: 50, ultCooldown: 6.5, ultShared: true, utilDurMul: 3 };
export const FURY: ClassResourceDef = { name: "Fury", max: 150, color: "#ffe34a", firstHit: 20, extraHit: 5, castCap: 30, combatCost: 40, ultCooldown: 5, ultShared: false, utilDurMul: 3 };
/** v1.58 Wildlance: Surge, teal. Same size and build rule as Fury; Ultimates share one 6.5 s cooldown like the Wizard's. */
export const SURGE: ClassResourceDef = { name: "Surge", max: 150, color: "#3fd9c4", firstHit: 20, extraHit: 5, castCap: 30, combatCost: 40, ultCooldown: 6.5, ultShared: true, utilDurMul: 3 };

/**
 * v1.58: the shared spend-all rule (any class's modifier can set SkillModDef.spendAll). The skill needs at least the
 * Combat cost to fire and then spends ALL current resource. Damage scales with spent / combatCost; points above the
 * class's base bar (gear +mana past it) count at half, so a bigger bar is a reward but can't scale forever. The radius
 * grows much slower (+0.4 tiles per extra combatCost) and statuses at half the damage rate. This is a multiplier on
 * the skill's own weapon damage, never a share of anyone's life.
 */
export interface SpendAllInfo {
  /** resource actually spent */
  spent: number;
  /** spent after the half-value rule past the base bar */
  eff: number;
  /** eff / combatCost: the damage multiplier (1 at the minimum spend) */
  ratio: number;
  /** extra radius in tiles */
  radius: number;
  /** status multiplier */
  status: number;
}
export const SPEND_ALL_RADIUS = 0.4;
export function spendAllInfo(spent: number, cfg: Pick<ClassResourceDef, "max" | "combatCost">): SpendAllInfo {
  const s = Math.max(0, spent);
  const eff = Math.min(s, cfg.max) + Math.max(0, s - cfg.max) / 2;
  const ratio = cfg.combatCost > 0 ? eff / cfg.combatCost : 1;
  return { spent: s, eff, ratio, radius: SPEND_ALL_RADIUS * Math.max(0, ratio - 1), status: 1 + 0.5 * Math.max(0, ratio - 1) };
}

/**
 * What the n-th (1-based) distinct enemy hit by one Basic cast adds, with the per-cast cap applied. `mul` scales the
 * whole rule (gains and cap alike), e.g. Fury Surge's ×1.5 gives 30 / +7.5 / cap 45.
 */
export function resourceHitGain(cfg: Pick<ClassResourceDef, "firstHit" | "extraHit" | "castCap">, n: number, mul = 1): number {
  if (!(n >= 1)) return 0;
  const total = (k: number) => (k < 1 ? 0 : Math.min(cfg.castCap * mul, (cfg.firstHit + cfg.extraHit * (k - 1)) * mul));
  return total(n) - total(n - 1);
}
