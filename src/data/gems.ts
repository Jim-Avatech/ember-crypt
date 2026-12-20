/**
 * v1.74 Gems and sockets. Brann the Runesmith handles all socketing.
 * Gems are auto-pickup and kept in Brann's stores (account-wide, like Cinder / Soulglass / Pyre Cores),
 * so they never take backpack space.
 */
import { BASE_BY_ID, type Item, type Mod, type StatKey } from "./items";

export type GemType = "ruby" | "sapphire" | "topaz" | "emerald" | "amethyst" | "diamond" | "skull";
export const GEM_TYPES: GemType[] = ["ruby", "sapphire", "topaz", "emerald", "amethyst", "diamond", "skull"];
export const GEM_NAME: Record<GemType, string> = { ruby: "Ruby", sapphire: "Sapphire", topaz: "Topaz", emerald: "Emerald", amethyst: "Amethyst", diamond: "Diamond", skull: "Skull" };
export const GEM_COLOR: Record<GemType, string> = { ruby: "#ff4a3a", sapphire: "#4a7dff", topaz: "#ffd23a", emerald: "#3ad86a", amethyst: "#c060ff", diamond: "#f0f4ff", skull: "#d8d0c0" };
export const GEM_TIERS = ["Chipped", "", "Flawless", "Perfect"] as const;
export const GEM_TIER_MAX = 3;
export const tierName = (q: number) => GEM_TIERS[Math.max(0, Math.min(GEM_TIER_MAX, q))] ?? "";
export const gemName = (t: GemType, q: number) => (tierName(q) ? tierName(q) + " " : "") + GEM_NAME[t];
/** 3 gems of one kind and quality combine into 1 of the next quality */
export const COMBINE_N = 3;

export const gemKey = (t: GemType, q: number) => `${t}:${q}`;
export type GemBag = Record<string, number>;
export function cleanGems(raw: unknown): GemBag {
  const out: GemBag = {};
  if (!raw || typeof raw !== "object") return out;
  for (const t of GEM_TYPES) for (let q = 0; q <= GEM_TIER_MAX; q++) {
    const n = Math.floor(Number((raw as Record<string, unknown>)[gemKey(t, q)]) || 0);
    if (n > 0) out[gemKey(t, q)] = Math.min(99999, n);
  }
  return out;
}

/** which bonus table a slot uses */
export type GemSlotKind = "weapon" | "armor" | "jewel";
export function gemSlotKind(baseId: string): GemSlotKind | null {
  const b = BASE_BY_ID[baseId];
  if (!b || b.potion || b.slot === "quiver") return null;
  if (b.slot === "weapon") return b.thrown ? null : "weapon";
  if (b.slot === "armor" || b.slot === "helm" || b.slot === "shield") return "armor";
  return "jewel";
}
/** most sockets an item can have */
export function maxSockets(baseId: string): number {
  const b = BASE_BY_ID[baseId];
  const k = gemSlotKind(baseId);
  if (!b || !k) return 0;
  if (k === "weapon") return b.hands === 2 ? 3 : 2;
  if (b.slot === "armor") return 3;
  if (b.slot === "helm" || b.slot === "shield") return 2;
  return 1;
}

type Bonus = { s: StatKey; v: [number, number, number, number]; label: string };
const GEM_BONUS: Record<GemSlotKind, Record<GemType, Bonus>> = {
  weapon: {
    ruby: { s: "edmg", v: [15, 30, 50, 75], label: "Enhanced Damage" },
    sapphire: { s: "fcr", v: [5, 8, 12, 17], label: "Faster Cast Rate" },
    topaz: { s: "ias", v: [5, 8, 12, 17], label: "Increased Attack Speed" },
    emerald: { s: "ar", v: [30, 60, 100, 150], label: "Attack Rating" },
    amethyst: { s: "maxdmg", v: [3, 6, 10, 15], label: "to Maximum Damage" },
    diamond: { s: "sdmg", v: [6, 12, 20, 30], label: "Spell Damage" },
    skull: { s: "ll", v: [2, 3, 4, 6], label: "Life Stolen per Hit" },
  },
  armor: {
    ruby: { s: "life", v: [12, 24, 40, 60], label: "to Life" },
    sapphire: { s: "mana", v: [12, 24, 40, 60], label: "to Mana" },
    topaz: { s: "lres", v: [10, 18, 26, 35], label: "Lightning Resist" },
    emerald: { s: "pres", v: [10, 18, 26, 35], label: "Poison Resist" },
    amethyst: { s: "fres", v: [10, 18, 26, 35], label: "Fire Resist" },
    diamond: { s: "ares", v: [5, 9, 13, 18], label: "All Resistances" },
    skull: { s: "edef", v: [10, 20, 32, 45], label: "Enhanced Defense" },
  },
  jewel: {
    ruby: { s: "vit", v: [3, 6, 9, 13], label: "to Vitality" },
    sapphire: { s: "ene", v: [3, 6, 9, 13], label: "to Energy" },
    topaz: { s: "mf", v: [6, 12, 18, 26], label: "Better Chance of Getting Magic Items" },
    emerald: { s: "dex", v: [3, 6, 9, 13], label: "to Dexterity" },
    amethyst: { s: "str", v: [3, 6, 9, 13], label: "to Strength" },
    diamond: { s: "ares", v: [3, 6, 9, 12], label: "All Resistances" },
    skull: { s: "ml", v: [1, 2, 3, 4], label: "Mana Stolen per Hit" },
  },
};
export const gemSlotLabel: Record<GemSlotKind, string> = { weapon: "Weapons", armor: "Armor, helms & shields", jewel: "Gloves, boots, belts & jewelry" };

export function gemMod(baseId: string, t: GemType, q: number): Mod | null {
  const k = gemSlotKind(baseId);
  if (!k) return null;
  const b = GEM_BONUS[k][t];
  return { s: b.s, v: b.v[Math.max(0, Math.min(GEM_TIER_MAX, q))] };
}
/** text of a gem's bonus in a slot kind, e.g. "+30% Enhanced Damage" */
export function gemBonusText(k: GemSlotKind, t: GemType, q: number, res?: string): string {
  const b = GEM_BONUS[k][t];
  const v = b.v[Math.max(0, Math.min(GEM_TIER_MAX, q))];
  const pct = ["edmg", "fcr", "ias", "sdmg", "edef", "lres", "pres", "fres", "ares", "mf"].includes(b.s);
  if (b.s === "ll" || b.s === "ml") return `${v}% ${b.label}`;
  if (["lres", "pres", "fres"].includes(b.s)) return `${b.label} +${v}%`;
  if (b.s === "ares") return `+${v}% All Resistances`;
  if (b.s === "mf") return `+${v}% Magic Find`;
  const label = b.s === "mana" && res ? "to " + res : b.label;
  return `+${v}${pct ? "%" : ""} ${label}`;
}
export const gemTable = (k: GemSlotKind) => GEM_TYPES.map((t) => ({ t, b: GEM_BONUS[k][t] }));

// ---------------------------------------------------------------- item sockets
export const socketsOf = (it: Item) => Math.max(0, Math.min(maxSockets(it.baseId), Math.floor(Number(it.sock) || 0)));
export function socketGems(it: Item): (string | null)[] {
  const n = socketsOf(it);
  const g = Array.isArray(it.gems) ? it.gems : [];
  return Array.from({ length: n }, (_, i) => (typeof g[i] === "string" && parseGem(g[i]!) ? g[i]! : null));
}
export function parseGem(key: string): { t: GemType; q: number } | null {
  const [t, q] = key.split(":");
  const qi = Number(q);
  if (!GEM_TYPES.includes(t as GemType) || !Number.isInteger(qi) || qi < 0 || qi > GEM_TIER_MAX) return null;
  return { t: t as GemType, q: qi };
}
/** stat rows the socketed gems add to this item */
export function gemMods(it: Item): Mod[] {
  if (!it.sock) return [];
  const out: Mod[] = [];
  for (const g of socketGems(it)) {
    const p = g ? parseGem(g) : null;
    const m = p ? gemMod(it.baseId, p.t, p.q) : null;
    if (m) out.push(m);
  }
  return out;
}
export const gemTotal = (it: Item | undefined | null, s: StatKey) => (it ? gemMods(it).reduce((a, m) => (m.s === s ? a + m.v : a), 0) : 0);

/** clean socket fields loaded from a save (drops nonsense, never touches anything else) */
export function cleanSockets(it: Item) {
  if (it.sock === undefined && it.gems === undefined) return;
  const n = socketsOf(it);
  if (!n) { delete it.sock; delete it.gems; return; }
  it.sock = n;
  const g = socketGems(it);
  if (g.some((x) => x)) it.gems = g; else delete it.gems;
}

// ---------------------------------------------------------------- costs and drops
/** Brann adds a socket for gold (grows with item level and sockets already there) */
export const addSocketCost = (it: Item) => 2500 + 150 * Math.max(1, it.ilvl ?? 1) + 5000 * socketsOf(it);
/** taking a gem out costs gold by its quality */
export const unsocketCost = (q: number) => [2000, 5000, 10000, 20000][Math.max(0, Math.min(GEM_TIER_MAX, q))];

/** chance a dropped item comes with sockets (Normal difficulty, before torment) */
export const SOCKET_DROP_CHANCE = 0.1;
/** roll sockets onto a freshly dropped item */
export function rollSockets(it: Item, add = 0, r: () => number = Math.random) {
  const max = maxSockets(it.baseId);
  if (!max || r() >= SOCKET_DROP_CHANCE + add) return;
  const x = r();
  let n = x < 0.6 ? 1 : x < 0.9 ? 2 : 3;
  n = Math.min(n, max);
  it.sock = n;
}

/** gem drops: chance per kill by kind */
export const GEM_DROP = { normal: 0.012, champion: 0.08, unique: 0.15, boss: 0.6 };
/** quality odds by monster level (and pit / torment depth) */
export function rollGemTier(mlvl: number, depth: number, r: () => number = Math.random): number {
  const d = Math.max(0, depth);
  const perfect = mlvl >= 60 ? Math.min(0.25, 0.02 + 0.004 * d) : 0;
  const flawless = mlvl >= 40 ? Math.min(0.45, 0.08 + 0.008 * d) : mlvl >= 25 ? 0.05 : 0;
  const normal = mlvl >= 15 ? 0.45 : 0.2;
  const x = r();
  if (x < perfect) return 3;
  if (x < perfect + flawless) return 2;
  if (x < perfect + flawless + normal) return 1;
  return 0;
}
export const rollGemType = (r: () => number = Math.random): GemType => GEM_TYPES[Math.floor(r() * GEM_TYPES.length)];
