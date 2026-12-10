// Dec 9 2026 Wizard / Berserker proposal knobs (balance/wz-bz-proposal). Not shipped. Same shapes as CL_X in
// tests/cls-live.sim.test.ts: [a, b] = a + b per level after 1, [a, b, cap], {"sg": [k, g]} = Wizard spellGrow(k, g).
export const PROPOSAL_X: Record<"wizard" | "berserker", Record<string, unknown>> = {
  berserker: {
    bzLeapDmg: [165, 30], // Leap Attack: +100% +18/rank -> +165% +30/rank
    bzBashDmg: [120, 65], // Bash: +60% +12/rank -> +120% +65/rank
    bzBashAR: [60, 8], // Bash attack rating: +20% +5 -> +60% +8
    BZ_BASH_KNOCK: 1, // Bash knockback 6 -> 1 (the target stays in reach)
    aftershockPct: [100, 5, 100], // Aftershock: 40% +3 (cap 70) -> 100% +5 (cap 100) of the Hammer hit
  },
  wizard: {
    wizMeteorK: { sg: [1.4, 0.35] }, // Meteor 2.4 +21%/rank -> 1.4 +35%/rank of the spell base
    rainK: { sg: [1.0, 0.42] }, // Rain of Fire 1.85 +21%/rank -> 1.0 +42%/rank
    RAIN_R: 2.8, // Rain of Fire radius 3.2 -> 2.8 tiles
    wizChainK: { sg: [2.6, 0.14] }, // Chain Lightning 1.25 +20%/rank -> 2.6 +14%/rank
    stormK: { sg: [2.1, 0.14] }, // Thunderstorm 1.0 +20%/rank -> 2.1 +14%/rank
    wizOrbK: { sg: [1.45, 0.15] }, // Frost Orb 0.7 +18%/rank -> 1.45 +15%/rank per second
    hailK: { sg: [1.19, 0.2] }, // Hail 0.5 -> 1.0 of Frost Bolt (x1.4 ult)
  },
};
// (tried and dropped: Savage Frenzy 6%+0.5 -> 4%+0.35 and Hammer x3 -> x2.6 vs elites barely moved the Hammer build)
export const PROPOSAL_BAL: Record<string, unknown> = {};
