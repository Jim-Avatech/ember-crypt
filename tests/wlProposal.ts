// Dec 9 2026 Wildlance balance PROPOSAL (balance/wl-proposal, NOT shipped). Used only when WL_PROP=1:
//  - PROPOSAL_WL: overrides of src/data/wildlance.ts exports (numbers only)
//  - PROPOSAL_BAL: the proposal knobs in src/balance.ts (their defaults keep v1.66 exactly)
//  - PROPOSAL_BASES: item base changes
const L = (l: number) => Math.max(1, l);
const lin = (a: number, b: number) => (l: number) => a + b * (L(l) - 1);
export const PROPOSAL_BAL: Record<string, number> = {
  wlFieldTrue: 1, wlFxMax: 1, wlSplinterSurge: 0, wlSplinterN: 3, wlThrow2H: 1, wlThrowJav: 1.1, wlWardShieldIas: 0.05, wlWardShieldDef: 1.5,
  // Dec 9 evening, CC pick "Steady": a shield (any class) stops the charger shove and halves chill (1.5 s -> 0.75 s)
  steadyShove: 0,
  steadyChill: 0.5,
};
export const PROPOSAL_BASES: Record<string, { speed?: number; dmgMul?: number }> = {
  javelin: { speed: 0.45, dmgMul: 1.25 },
};
/** extra overrides for experiments: WL_X='{"tempestDmg":[38,6],"CONV_T":2.5}' ([a,b] = lin(a,b)) */
export function extraWL(): Record<string, unknown> {
  const env = (globalThis as any).process?.env ?? {};
  if (!env.WL_X) return {};
  const x = JSON.parse(env.WL_X) as Record<string, number | number[]>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x)) out[k] = Array.isArray(v) ? (k === "prismDmg" ? (m: number) => v[0] + v[1] * (Math.min(m, 20) - 1) : v.length > 2 ? (m: number) => Math.min(v[2], lin(v[0], v[1])(m)) : lin(v[0], v[1])) : v;
  return out;
}
export function PROPOSAL_WL(o: Record<string, any>): Record<string, unknown> {
  return {
    // Spearfield: ticks now really are X% of a weapon hit (was 100% + X%), 40+2/rank -> 25+1.5/rank, one field at a time (wlFxMax)
    fieldPct: (m: number) => 25 + 1.5 * (L(m) - 1),
    // Fallout: "per second" as written (it ticked every 0.5 s at the full per-second share); share +30% to compensate; one patch at a time
    falloutPct: (m: number) => (o.falloutPct(m) as number) / 2 * 1.3,
    // Spearfall grows a bit faster per rank (130+22/rank -> 130+25/rank) so the thrower keeps pace at high level
    fallDmg: lin(130, 25),
    // Twin Fall: modest trim (55+2/rank, cap 85 -> 50+2/rank, cap 80)
    twinPct: (m: number) => Math.min(80, 50 + 2 * (L(m) - 1)),
    // Splitting Lance: falls behind only at high level, so it grows faster per rank (100+18 -> 100+21/rank)
    lanceDmg: lin(100, 21),
    // Stoke: the bar-full payoff for Basic builds (threshold 100 -> 80, +15%+1.5/rank -> +20%+1/rank: stronger early, same at max)
    STOKE_OVER: 80,
    stokePct: (m: number) => 20 + 1 * (L(m) - 1),
    // Flurry: the hidden top Basic in the sim: stabs 50%+1.5/rank cap 75 -> 45%+1.2/rank cap 60; burst 120+6/rank -> 100+4/rank
    flurryPct: (m: number) => Math.min(60, 45 + 1.2 * (L(m) - 1)),
    flurryDet: (m: number) => 100 + 4 * (L(m) - 1),
    // Wild Tempo: attack/move speed +20%+1/rank -> capped at +30% (a maxed Tempo was +39%)
    tempoSpeed: (l: number) => Math.min(30, 20 + 1 * (L(l) - 1)),
    // Ultimates: Skypiercer 280+34 -> 330+40/rank, Convergence +20%+2 -> +25%+2.5/rank; Tempest stays
    skyDmg: lin(330, 40),
    convDmg: lin(25, 2.5),
  };
}

/** Round-2 candidates from the live-enemy sim (NOT in PROPOSAL_*; tested with WL_X / WL_BAL in tests/wl-live.sim.test.ts):
 *  WL_BAL='{"steadyShove":0,"steadyChill":0.5,"wlFieldFollow":1,"wlFxMax":2}' WL_X='{"sweepDmg":[50,12],"novaDmg":[140,20],"fieldPct":[40,2]}' */
export const LIVE_R2 = { bal: { wlFieldFollow: 1, wlFxMax: 2 }, wl: { sweepDmg: [50, 12], novaDmg: [140, 20], fieldPct: [40, 2] } };

/** Dec 9 night: the moving-enemy retune ON TOP OF v1.68 (James approved v1.68; built on release/v1.68-shield, not merged).
 *  Run: python3 scripts/live-tune.py <tag> '{"wlFieldFollow":1,"wlFxMax":2}' '<R3_X as JSON>'  (25 seeds: WL_SEEDS=25)
 *  Result (balance-results/wl-live-current-t2-s25.json): all four archetypes within ±10% seconds per floor at L30/50/70. */
export const R3_BAL = { wlFieldFollow: 1, wlFxMax: 2 };
export const R3_X = {
  FIELD_R: 4, // Spearfield radius 3 -> 4 tiles
  fieldPct: [170, 3], // Spearfield pulse 40%+2 -> 170%+3 per rank of a weapon hit (v1.67 made it true %; it now moves with her)
  novaDmg: [220, 45], // Resonant Nova (and Mega Slam) 70%+12 -> 220%+45 per rank
  sweepDmg: [90, 20], // Sweeping Arc 10%+8 -> 90%+20 per rank
  flurryPct: [42, 1, 55], // Flurry Jab stabs 50%+1.5 (cap 75) -> 42%+1 (cap 55)
  tempestDmg: [32, 5], // Tempest of Spears 45%+7 -> 32%+5 per rank
};
