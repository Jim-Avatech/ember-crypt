/**
 * v1.74 Torment difficulty levels and the Pit.
 *
 * Outside the Pit (acts, the Sanctum) the hero's chosen torment makes monsters tougher and rewards better.
 * The Pit ignores the chosen torment: each pit level is its own difficulty, and pit levels map onto the
 * torments (pit 1-5 = Torment I ... pit 36-40 = Torment VIII, pit 41+ = beyond Torment VIII).
 */

export const TORMENT_MAX = 8;
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
export const tormentName = (t: number) => (t <= 0 ? "Normal" : "Torment " + (ROMAN[Math.min(TORMENT_MAX, t)] ?? t));
export const tormentShort = (t: number) => (t <= 0 ? "Normal" : "T" + ROMAN[Math.min(TORMENT_MAX, t)]);

export interface TormentDef {
  t: number;
  /** monster life multiplier */
  hp: number;
  /** monster damage multiplier (bosses included) */
  dmg: number;
  /** XP multiplier */
  xp: number;
  /** gold multiplier */
  gold: number;
  /** added magic find */
  mf: number;
  /** added to the item level of drops */
  ilvl: number;
  /** added to the chance a dropped item has sockets */
  socketAdd: number;
  /** gem drop chance multiplier */
  gem: number;
}
export const TORMENTS: TormentDef[] = [
  { t: 0, hp: 1, dmg: 1, xp: 1, gold: 1, mf: 0, ilvl: 0, socketAdd: 0, gem: 1 },
  { t: 1, hp: 1.6, dmg: 1.15, xp: 1.25, gold: 1.3, mf: 25, ilvl: 2, socketAdd: 0.02, gem: 1.2 },
  { t: 2, hp: 2.3, dmg: 1.3, xp: 1.5, gold: 1.6, mf: 50, ilvl: 4, socketAdd: 0.04, gem: 1.4 },
  { t: 3, hp: 3.2, dmg: 1.45, xp: 1.8, gold: 2.0, mf: 80, ilvl: 6, socketAdd: 0.06, gem: 1.6 },
  { t: 4, hp: 4.3, dmg: 1.6, xp: 2.1, gold: 2.4, mf: 110, ilvl: 8, socketAdd: 0.08, gem: 1.8 },
  { t: 5, hp: 5.6, dmg: 1.75, xp: 2.5, gold: 2.9, mf: 145, ilvl: 10, socketAdd: 0.1, gem: 2.0 },
  { t: 6, hp: 7.2, dmg: 1.9, xp: 2.9, gold: 3.4, mf: 180, ilvl: 12, socketAdd: 0.12, gem: 2.2 },
  { t: 7, hp: 9.0, dmg: 2.05, xp: 3.4, gold: 4.0, mf: 220, ilvl: 14, socketAdd: 0.14, gem: 2.4 },
  { t: 8, hp: 11.0, dmg: 2.2, xp: 4.0, gold: 4.6, mf: 260, ilvl: 16, socketAdd: 0.16, gem: 2.6 },
];
export const tormentDef = (t: number): TormentDef => TORMENTS[Math.max(0, Math.min(TORMENT_MAX, Math.floor(t) || 0))];

/** Pit levels per torment band. */
export const PIT_PER_TORMENT = 5;
/** the torment a pit level plays at: pit 1-5 -> I ... 36-40 -> VIII; 41+ is past VIII (0 = past the last torment) */
export const pitTorment = (n: number) => {
  const t = Math.ceil(Math.max(1, n) / PIT_PER_TORMENT);
  return t > TORMENT_MAX ? 0 : t;
};
export const pitBandName = (n: number) => (pitTorment(n) ? tormentName(pitTorment(n)) : "Beyond Torment VIII");

/**
 * Torment t (t >= 1) unlocks when the Pit is open and pit level 5*(t-1) is cleared (Torment I: just open the Pit).
 */
export const tormentUnlockPit = (t: number) => (t <= 1 ? 0 : PIT_PER_TORMENT * (t - 1));
export const tormentUnlocked = (t: number, pitOpen: boolean, pitCleared: number) => t <= 0 || (pitOpen && pitCleared >= tormentUnlockPit(t));
export const tormentLockText = (t: number) => (t <= 1 ? "Beat Kharos in the Sanctum of the Four to open the Pit" : `Clear Pit level ${tormentUnlockPit(t)}`);

// ---------------------------------------------------------------- the Pit
/** each pit level is one run of this many floors; the boss of the last floor is the run's final boss */
export const PIT_STAGES = 3;
/** v1.74: steeper than the old Endless Tower (life x1.04 a floor): monster life x1.065 per pit level, compounding */
export const PIT_HP_GROWTH = 1.055;
/** v1.74: the old tower's damage was flat per floor; now it grows x1.008 per pit level, so deep pit monsters are dangerous */
export const PIT_DMG_GROWTH = 1.008;
/** extra life on the final boss of a pit run, growing with the pit level (up to the cap); its hits are 1.15x a level boss's, so deep Pit Wardens threaten without one-shotting */
export const pitBossHpMul = (n: number) => 1.25 + Math.min(0.5, 0.012 * Math.max(0, n - 1));
export const pitBossDmgMul = (_n: number) => 1.15;
/** magic find per pit level */
export const PIT_MF_PER_LEVEL = 4;
