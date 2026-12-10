/**
 * v1.55 enemy durability (EC-17). One place for the numbers that decide how long enemies live and how hard they hit.
 *
 * Design targets (used in the balance sims only, never in the game's code): a well-geared hero's biggest normal hit
 * and any 1 s burst stay around or below 30% of life, plain monsters die in about a second, uniques and bosses take
 * noticeably longer. There is NO cap on a hit as a share of life: damage is shaped by the curve, the tiers and armor.
 */
export const BAL = {
  /**
   * Single-target vs sweep (EC-17): a hero who puts points into hitting one thing hard has to beat the sweeping build
   * on champions, uniques and bosses, while the sweep keeps its lead on plain packs. Savage Frenzy grows per stack;
   * Hammer of the Ancients deals `hammerElite` times its damage to champions, uniques and bosses.
   */
  savageBase: 6,
  savageGrow: 0.5,
  hammerElite: 3,
  /** v1.58 Wildlance single-target picks: Spearfall and Skypiercer deal this many times their damage to champions, uniques and bosses */
  wlFallElite: 1.5,
  wlSkyElite: 1.15,
  /** v1.59: the Wildlance AoE skills (Sweep, Resonant Nova / Mega Slam, Tempest) vs champions, uniques and bosses. Trash is unchanged. */
  wlAoeElite: 0.74,
  /**
   * Dec 9 2026 PROPOSAL knobs (balance/wl-proposal, NOT live). Every default below keeps v1.66 behaviour exactly;
   * the proposal sim (tests/wl-balance.sim.test.ts with WL_PROP=1) sets them.
   * wlFieldTrue: Spearfield ticks deal fieldPct% of a weapon hit (as the text says) instead of 100% + fieldPct%.
   * wlFxMax: at most this many Spearfields / Fallout patches of hers at once (0 = no limit).
   * wlTwinR: Twin Fall's second spear lands in this share of Spearfall's radius.
   * wlSplinterSurge: 1 = Splinter shards build Surge like a normal hit, 0 = they don't.
   * wlThrow2H / wlThrowJav: thrown skills (Skewer, Spearfall, Splitting Lance) with a two-handed polearm / a javelin.
   * wlWardShieldIas: attack speed while Elemental Ward is up and a shield is worn.
   */
  wlFieldTrue: 0,
  wlFxMax: 0,
  wlTwinR: 1,
  wlSplinterSurge: 1,
  /** Splinter shards per hit (live: 2) */
  wlSplinterN: 2,
  wlThrow2H: 1,
  wlThrowJav: 1,
  wlWardShieldIas: 0,
  /** Elemental Ward's defense % is multiplied by this while a shield is worn (live: 1) */
  wlWardShieldDef: 1,
  /**
   * Monster damage curve: a multiplier on every monster's damage by floor (linear between the points, flat after the
   * last). It bends the old curve so a hit grows about as fast as a hero's life does, instead of ~8x faster.
   */
  dmgKnots: [[1, 0.75], [40, 0.75], [60, 0.7], [80, 0.68], [100, 0.66]] as [number, number][],
  /** damage stops growing with monster level here (a level 99 hero has no more life to give); the tower is life-only past it */
  dmgMlCap: 89,
  /** champion / unique life (x a normal monster; was 2.5 / 4) */
  champHp: 6,
  uniqueHp: 11,
  /** level boss / act boss life, on top of the old multipliers, by monster level (a boss of a fresh hero is gentler than one of a geared one) */
  bossHpKnots: [[1, 1.3], [26, 1.8], [44, 2], [62, 2], [76, 2.3], [89, 2.5]] as [number, number][],
  /** boss hit size by monster level (they now always land, so this is below 1) */
  bossDmgKnots: [[1, 1], [26, 1.05], [44, 0.8], [62, 0.85], [76, 0.93], [89, 1]] as [number, number][],
  /** elite damage multipliers (were champion 1.1-1.3, unique 1.2-1.5, Extra Strong 1.15-1.5) */
  eliteDmg: { early: { unique: 1.1, champion: 1.0, strong: 1.1 }, late: { unique: 1.25, champion: 1.1, strong: 1.25 } },
  /** a charger's charge hit (was x1.3) */
  charge: 1.0,
  /** seconds after you enter a floor in which nothing can start a charge */
  graceS: 3.5,
  /** proposal knobs (balance/wl-proposal), live-neutral: with a shield, the share of a charger's shove and of chill time you still get */
  steadyShove: 1,
  steadyChill: 1,
  wlFieldFollow: 0,
  /** exploder burst (was the monster's full damage) and each bolt of an act boss's fan (was 0.5-0.9 of a boss hit) */
  exploder: 0.55,
  fan: 0.7,
  /** elite XP (was x3 champion, x5 unique) and drop chances (were 0.25 / 0.5) */
  champXp: 6,
  uniqueXp: 11,
  /** added to the chance that a pack is a champion pack (was 0.06 + 0.004 x level in the act + 0.02 x act): a few more per floor */
  champPackAdd: 0.05,
  champDrop: 0.33,
  uniqueDrop: 0.65,
  /** armor: a share of physical damage from hits that land is absorbed. DR = armorMax x def / (def + armorK x monster level + armorBase) */
  armorMax: 0.75,
  armorK: 12,
  armorBase: 100,
  /**
   * v1.63 life leech, retuned for the v1.55 durability pass. Elites now live 2-3x longer, and leech (a share of the damage you
   * deal, uncapped like D2) had grown into a full heal: in the sims (tests/v1-63-leech.sim.test.ts) a heavy-leech Berserker
   * (17% from two items) drank 2-3x the life per second that a champion pack or a boss took from her. The share of leech that
   * returns from champions, uniques and bosses now leans much harder, so that build about breaks even against them at levels
   * 30-60 and anything with less leech loses life in an elite fight. Plain monsters (drain 1), the affix values (3-9%), the act
   * drain and the spell share are unchanged, so leech still refills you on packs, early, and between fights.
   * There is no per-second cap and no cap tied to your life (design targets live in the sims only).
   * Was: champion 0.75, unique 0.5, boss 1/3, act boss 0.2.
   */
  leechSpellPct: 20,
  leechTierDrain: { normal: 1, champion: 0.3, unique: 0.25, boss: 0.15, final: 0.1 } as Record<"normal" | "champion" | "unique" | "boss" | "final", number>,
  leechActDrain: [1, 0.75, 0.5, 1 / 3, 0.25] as number[],
};

/** Share of a physical hit that armor absorbs (0 to armorMax, never more: diminishing returns, no immunity). */
export const armorReduction = (def: number, mlvl: number): number => {
  const d = Math.max(0, def);
  return BAL.armorMax * d / (d + BAL.armorK * Math.max(1, mlvl) + BAL.armorBase);
};

/** Monster level a hero of this level meets on the floor that fits them (a full clear gives about 1.1 x monster level + 1.5). */
export const matchedMlvl = (heroLevel: number) => Math.max(1, Math.round((heroLevel - 1.5) / 1.1));

/** Damage multiplier of the curve at a floor. */
const interp = (k: [number, number][], x: number): number => {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (x <= k[i][0]) {
      const [x0, v0] = k[i - 1];
      const [x1, v1] = k[i];
      return v0 + ((v1 - v0) * (x - x0)) / (x1 - x0);
    }
  }
  return k[k.length - 1][1];
};
export const dmgBend = (floor: number): number => interp(BAL.dmgKnots, floor);
/** boss life multiplier and boss hit multiplier at a monster level */
export const bossHpMul = (mlvl: number): number => interp(BAL.bossHpKnots, mlvl);
export const bossDmgMul = (mlvl: number): number => interp(BAL.bossDmgKnots, mlvl);
