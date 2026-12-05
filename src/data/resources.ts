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

/**
 * What the n-th (1-based) distinct enemy hit by one Basic cast adds, with the per-cast cap applied. `mul` scales the
 * whole rule (gains and cap alike), e.g. Fury Surge's ×1.5 gives 30 / +7.5 / cap 45.
 */
export function resourceHitGain(cfg: Pick<ClassResourceDef, "firstHit" | "extraHit" | "castCap">, n: number, mul = 1): number {
  if (!(n >= 1)) return 0;
  const total = (k: number) => (k < 1 ? 0 : Math.min(cfg.castCap * mul, (cfg.firstHit + cfg.extraHit * (k - 1)) * mul));
  return total(n) - total(n - 1);
}
