/**
 * v1.71 the Horadric Cube (design: the "Horadric Cube: crafting concept" Page). A camp station that works on gear with three
 * materials that drop as motes, fly to you and go straight into the Cube (no backpack space, shared by every hero, safe on
 * death):
 *  - Temper: add one line from a category you pick (Offensive / Defensive / Utility). 2 per item, outside the 4-affix cap.
 *  - Enchant: reroll one plain line you pick into any affix that fits the item (any category; v1.72, was inside its category),
 *    then keep the new line or revert. 3 per item; the first enchant locks that slot, so later enchants only reroll that same line.
 *  - Masterwork: every number on the item's lines rises 4% per rank (at least +1). 5 ranks; ranks 3-5 can fail.
 * Every action has a cost and a random roll, so you steer an item but never finish it on demand. All rolls go through pool().
 */
import { AFFIX_BY_ID, CUBE_CATS, type AffixDef, type CubeCat, type RollMode, affixDef, catHasAffixes, catOf, cubeAnyChoices, cubeAnyRoll, cubeChoices, cubeRoll, magicName, rareName, rollPoolEntries, statsOf, tierNameOn } from "./affixes";
import { BASE_BY_ID, type Item, type ItemCube, type Mod, type StatKey } from "./items";

type Rng = () => number;

export const CUBE_CAT_NAME: Record<CubeCat, string> = { off: "Offensive", def: "Defensive", utl: "Utility" };
export const CUBE_CAT_TAG: Record<CubeCat, string> = { off: "OFF", def: "DEF", utl: "UTL" };
export { CUBE_CATS };

// ------------------------------------------------------------------ materials
export type MatKey = "c" | "s" | "p";
export interface Mats {
  /** Cinder Shards */
  c: number;
  /** Soulglass */
  s: number;
  /** Pyre Cores */
  p: number;
}
export const MAT_KEYS: MatKey[] = ["c", "s", "p"];
export const MAT_NAME: Record<MatKey, string> = { c: "Cinder Shards", s: "Soulglass", p: "Pyre Cores" };
export const MAT_ONE: Record<MatKey, string> = { c: "Cinder Shard", s: "Soulglass", p: "Pyre Core" };
export const MAT_COLOR: Record<MatKey, string> = { c: "#ff9a3c", s: "#b48cff", p: "#ff5a2e" };
export const noMats = (): Mats => ({ c: 0, s: 0, p: 0 });
/** a saved counter set, cleaned (old saves have none: all zero) */
export function cleanMats(raw: unknown): Mats {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown) => Math.max(0, Math.min(1e7, Math.floor(Number(v) || 0)));
  return { c: n(o.c), s: n(o.s), p: n(o.p) };
}
export const matName = (k: MatKey, n: number) => (n === 1 ? MAT_ONE[k] : MAT_NAME[k]);

/** pickup: a mote within this many tiles flies to you */
export const MOTE_PICKUP_R = 2;

export interface KillInfo {
  mlvl: number;
  /** normal, champion (elite 1), unique (elite 2), boss (any level boss, including act finals) */
  kind: "normal" | "champion" | "unique" | "boss";
  /** a boss's minion (they roll like normal kills 30% of the time, like their loot) */
  minion?: boolean;
  /** Endless Tower floor (0 = not the tower) */
  tower: number;
  /** act number (5 = Act V) */
  act: number;
  /** this tower floor is deeper than any tower boss this hero has beaten: a Pyre Core is guaranteed */
  newBest?: boolean;
}
/** Cinder chance on a normal kill: 5% + 0.1% per monster level; amount 1 + level / 40 */
export const cinderChance = (mlvl: number) => Math.min(1, 0.05 + 0.001 * mlvl);
export const cinderAmount = (mlvl: number) => 1 + Math.floor(mlvl / 40);
/** Soulglass on champions and uniques: 15% + 0.25% per level, amount 1 + level / 50; bosses always 2 + level / 25 */
export const soulChance = (mlvl: number) => Math.min(1, 0.15 + 0.0025 * mlvl);
export const soulAmount = (mlvl: number) => 1 + Math.floor(mlvl / 50);
export const soulBoss = (mlvl: number) => 2 + Math.floor(mlvl / 25);
/** Pyre Core on a tower floor boss: 15% + 1% per floor, capped at 60% (floor 45) */
export const pyreTowerChance = (floor: number) => Math.min(0.6, 0.15 + 0.01 * floor);
/** Pyre Core on an Act V level boss */
export const PYRE_ACT5 = 0.08;
/** champions roll Cinder this many times as often (uniques 3x), both drop twice as many */
export const CINDER_ELITE = { champion: 2, unique: 3 };
/** uniques roll Soulglass 1.5x as often as champions */
export const SOUL_UNIQUE = 1.5;

/** what one kill drops (Magic Find never touches materials) */
export function matsForKill(k: KillInfo, r: Rng): Mats {
  const out = noMats();
  const L = k.mlvl;
  if (k.kind === "boss") {
    out.c = 3 * cinderAmount(L);
    out.s = soulBoss(L);
    if (k.newBest) out.p = 1;
    else if (k.tower > 0) out.p = r() < pyreTowerChance(k.tower) ? 1 : 0;
    else if (k.act === 5) out.p = r() < PYRE_ACT5 ? 1 : 0;
    return out;
  }
  if (k.kind === "normal") {
    if (k.minion && r() >= 0.3) return out;
    if (r() < cinderChance(L)) out.c = cinderAmount(L);
    return out;
  }
  const el = k.kind === "unique" ? CINDER_ELITE.unique : CINDER_ELITE.champion;
  if (r() < Math.min(1, cinderChance(L) * el)) out.c = 2 * cinderAmount(L);
  if (r() < Math.min(1, soulChance(L) * (k.kind === "unique" ? SOUL_UNIQUE : 1))) out.s = soulAmount(L);
  return out;
}
/** the expected drop of one kill (for the drop-rate sim) */
export function expectedMats(k: KillInfo): Mats {
  const L = k.mlvl;
  if (k.kind === "boss") return { c: 3 * cinderAmount(L), s: soulBoss(L), p: k.newBest ? 1 : k.tower > 0 ? pyreTowerChance(k.tower) : k.act === 5 ? PYRE_ACT5 : 0 };
  if (k.kind === "normal") return { c: (k.minion ? 0.3 : 1) * cinderChance(L) * cinderAmount(L), s: 0, p: 0 };
  const el = k.kind === "unique" ? CINDER_ELITE.unique : CINDER_ELITE.champion;
  return { c: Math.min(1, cinderChance(L) * el) * 2 * cinderAmount(L), s: Math.min(1, soulChance(L) * (k.kind === "unique" ? SOUL_UNIQUE : 1)) * soulAmount(L), p: 0 };
}

// ------------------------------------------------------------------ costs (gold on Brann's scale: 50 + 20 x item level)
export const TEMPER_MAX = 2;
export const ENCHANT_MAX = 3;
export const MW_MAX = 5;
export const MW_PCT = 4;
export const goldScale = (ilvl: number) => 50 + 20 * Math.max(1, ilvl);
const g10 = (v: number) => Math.round(v / 10) * 10;
/** 1st temper: 5 Soulglass + gold x1; 2nd: 10 Soulglass + 1 Pyre Core + gold x2 */
export const TEMPER_COST = [{ s: 5, p: 0, gold: 1 }, { s: 10, p: 1, gold: 2 }];
/** enchants: 6 / 9 / 12 Cinder + gold x0.5 / x0.75 / x1 */
export const ENCHANT_COST = [{ c: 6, gold: 0.5 }, { c: 9, gold: 0.75 }, { c: 12, gold: 1 }];
/** Masterwork ranks 1-5: Pyre Cores 1, 2, 3, 4, 6, plus 20 Cinder x the rank and gold x0.5 .. x1.5 */
export const MW_CORES = [1, 2, 3, 4, 6];
export const MW_CHANCE = [1, 1, 0.9, 0.75, 0.6];
export interface CubeCost extends Mats {
  gold: number;
}
export const temperCost = (it: Item, n: number): CubeCost => { const t = TEMPER_COST[Math.min(n, TEMPER_COST.length - 1)]; return { c: 0, s: t.s, p: t.p, gold: g10(goldScale(it.ilvl ?? 1) * t.gold) }; };
export const enchantCost = (it: Item, n: number): CubeCost => { const t = ENCHANT_COST[Math.min(n, ENCHANT_COST.length - 1)]; return { c: t.c, s: 0, p: 0, gold: g10(goldScale(it.ilvl ?? 1) * t.gold) }; };
/** cost of reaching rank n+1 from rank n */
export const mwCost = (it: Item, n: number): CubeCost => { const k = Math.min(n, MW_MAX - 1); return { c: 20 * (k + 1), s: 0, p: MW_CORES[k], gold: g10(goldScale(it.ilvl ?? 1) * (0.5 + 0.25 * k)) }; };
export const costText = (c: CubeCost) => [c.s ? c.s + " Soulglass" : "", c.p ? c.p + " Pyre Core" + (c.p > 1 ? "s" : "") : "", c.c ? c.c + " Cinder" : "", c.gold ? c.gold.toLocaleString() + " gold" : ""].filter(Boolean).join(" + ");
/** what's missing to pay (materials only; gold is checked by the game) */
export function matsShort(m: Mats, c: CubeCost): string | null {
  for (const k of MAT_KEYS) if (m[k] < c[k]) return "Not enough " + MAT_NAME[k] + " (" + c[k] + " needed, you have " + m[k] + ")";
  return null;
}

// ------------------------------------------------------------------ item state
export const cubeOf = (it: Item): ItemCube => it.cube ?? {};
export const tempersUsed = (it: Item) => Math.min(TEMPER_MAX, (it.cube?.t ?? []).length);
export const enchantsUsed = (it: Item) => Math.max(0, Math.min(ENCHANT_MAX, Math.floor(Number(it.cube?.e) || 0)));
export const mwRank = (it: Item) => Math.max(0, Math.min(MW_MAX, Math.floor(Number(it.cube?.mw) || 0)));
function state(it: Item): ItemCube {
  if (!it.cube || typeof it.cube !== "object") it.cube = {};
  return it.cube;
}

/** can the Cube work on this item at all? (null = yes) */
export function cubeBlock(it: Item): string | null {
  const b = BASE_BY_ID[it.baseId];
  if (!b || b.potion) return "Potions can't be crafted";
  const cat = catOf(it.baseId);
  if (!cat || !catHasAffixes(cat)) return b.name + "s can't be crafted";
  const q = it.q ?? "normal";
  if (q !== "normal" && q !== "magic" && q !== "rare") return "Only normal, magic and rare items";
  return null;
}

/** the stat keys Masterwork leaves alone (+skills stay whole numbers of levels) */
const MW_SKIP = new Set<StatKey>(["tiersk", "skill", "clsk", "tabsk"]);
/** a line's value at a Masterwork rank: +4% of its base per rank, at least +1 */
export const mwValue = (base: number, rank: number) => base + rank * Math.max(1, Math.round((base * MW_PCT) / 100));
export const mwBoosts = (m: Mod) => !MW_SKIP.has(m.s) && m.v > 0;
/** new rows on a masterworked item get its ranks too (Temper, Enchant, Brann) */
export function boostNew(it: Item, mods: Mod[]) {
  const rk = mwRank(it);
  if (!rk) return;
  for (const m of mods) if (mwBoosts(m)) { m.b = m.v; m.v = mwValue(m.b, rk); }
}

export type LineKind = "plain" | "tempered" | "retired" | "loose";
export interface CubeLine {
  /** affix id (loose rows on very old items have none) */
  id: string | null;
  mods: Mod[];
  kind: LineKind;
  cat: CubeCat | null;
  locked: boolean;
}
/** the item's lines, one per affix, in the order their rows sit on the item */
export function cubeLines(it: Item): CubeLine[] {
  const mods = it.mods ?? [];
  const temp = new Set(it.cube?.t ?? []);
  const ids = [...(it.aff ?? []).map((k) => k.replace(/^[ps]:/, "")), ...temp];
  const used = new Set<Mod>();
  const out: CubeLine[] = [];
  for (const id of ids) {
    const a = affixDef(id);
    if (!a) continue;
    const sts = statsOf(a);
    const rows = mods.filter((m) => !used.has(m) && sts.has(m.s));
    if (!rows.length) continue;
    rows.forEach((m) => used.add(m));
    out.push({ id, mods: rows, kind: temp.has(id) ? "tempered" : a.retired ? "retired" : "plain", cat: a.cube ?? null, locked: it.cube?.lock === id });
  }
  for (const m of mods) if (!used.has(m)) out.push({ id: null, mods: [m], kind: "loose", cat: null, locked: false });
  out.sort((x, y) => mods.indexOf(x.mods[0]) - mods.indexOf(y.mods[0]));
  return out;
}
/** which Cube line a row belongs to (for the tooltip tags) */
export function lineKindOf(it: Item, m: Mod): "tempered" | "enchanted" | null {
  if (!it.cube) return null;
  const ln = cubeLines(it).find((l) => l.mods.includes(m));
  if (!ln) return null;
  return ln.kind === "tempered" ? "tempered" : ln.locked ? "enchanted" : null;
}

// ------------------------------------------------------------------ Temper
/** the lines a Temper in each category could add (tempering-only lines included) */
export function temperChoices(it: Item, cls?: string): Record<CubeCat, string[]> {
  const out = { off: [], def: [], utl: [] } as Record<CubeCat, string[]>;
  for (const c of CUBE_CATS) out[c] = cubeChoices(it, c, { temper: true, cls }).map((a) => a.id);
  return out;
}
export function temperBlock(it: Item, cat: CubeCat | null, cls?: string): string | null {
  const b = cubeBlock(it);
  if (b) return b;
  if (it.cube?.pend) return "Keep or revert the enchant first";
  if (tempersUsed(it) >= TEMPER_MAX) return "This item has used both of its tempers";
  if (cat && !cubeChoices(it, cat, { temper: true, cls }).length) return "Nothing " + CUBE_CAT_NAME[cat] + " is left that can roll on this item";
  return null;
}
/** add one tempered line in the category; returns the new rows (the caller pays first) */
export function doTemper(it: Item, cat: CubeCat, r: Rng, cls?: string): { id: string; mods: Mod[] } | null {
  if (temperBlock(it, cat, cls)) return null;
  const roll = cubeRoll(it, cat, r, { temper: true, cls });
  if (!roll) return null;
  boostNew(it, roll.mods);
  it.mods = [...(it.mods ?? []), ...roll.mods];
  const st = state(it);
  st.t = [...(st.t ?? []), roll.id];
  return roll;
}

// ------------------------------------------------------------------ Enchant
/** can this line be enchanted? (null = yes) */
export function enchantLineBlock(it: Item, ln: CubeLine, cls?: string): string | null {
  if (ln.kind === "tempered") return "Tempered lines can't be enchanted";
  if (ln.kind !== "plain" || !ln.id || !ln.cat) return "This old line can't be enchanted";
  const lock = it.cube?.lock;
  if (lock && lock !== ln.id) return "Only the enchanted line can be enchanted again";
  if (!cubeAnyChoices(it, { ignore: ln.mods, noIds: new Set([ln.id]), cls }).length) return "Nothing else can roll here";
  return null;
}
export function enchantBlock(it: Item): string | null {
  const b = cubeBlock(it);
  if (b) return b;
  if (it.cube?.pend) return "Keep or revert the last enchant first";
  if (enchantsUsed(it) >= ENCHANT_MAX) return "This item has used all " + ENCHANT_MAX + " of its enchants";
  return null;
}
/** roll a replacement for one line; it waits on the item (cube.pend) until Keep or Revert */
export function doEnchant(it: Item, id: string, r: Rng, cls?: string): { id: string; mods: Mod[] } | null {
  if (enchantBlock(it)) return null;
  const ln = cubeLines(it).find((l) => l.id === id);
  if (!ln || enchantLineBlock(it, ln, cls)) return null;
  const roll = cubeAnyRoll(it, r, { ignore: ln.mods, noIds: new Set([id]), cls });
  if (!roll) return null;
  boostNew(it, roll.mods);
  const st = state(it);
  st.e = enchantsUsed(it) + 1;
  st.lock = id;
  st.pend = { old: id, oldMods: ln.mods.map((m) => ({ ...m })), nu: roll.id, nuMods: roll.mods };
  return roll;
}
/** keep the new line (true) or the old one (false) */
export function resolveEnchant(it: Item, keep: boolean): boolean {
  const pd = it.cube?.pend;
  if (!pd) return false;
  const st = state(it);
  delete st.pend;
  if (!keep) return true;
  const a = affixDef(pd.old);
  const sts = a ? statsOf(a) : new Set<StatKey>(pd.oldMods.map((m) => m.s));
  const mods = it.mods ?? [];
  let at = mods.findIndex((m) => sts.has(m.s));
  const rest = mods.filter((m) => !sts.has(m.s));
  if (at < 0) at = rest.length;
  else at = mods.slice(0, at).filter((m) => !sts.has(m.s)).length;
  rest.splice(at, 0, ...pd.nuMods);
  it.mods = rest;
  it.aff = (it.aff ?? []).map((k) => (k.replace(/^[ps]:/, "") === pd.old ? pd.nu : k));
  st.lock = pd.nu;
  if (it.q === "magic") it.name = magicName(BASE_BY_ID[it.baseId].name, it.aff.map((k) => tierNameOn(it, k) ?? "").filter(Boolean));
  else if (it.q === "rare" && !it.name) { const cat = catOf(it.baseId); if (cat) it.name = rareName(cat); }
  return true;
}

// ------------------------------------------------------------------ Masterwork
export function mwBlock(it: Item): string | null {
  const b = cubeBlock(it);
  if (b) return b;
  if (it.cube?.pend) return "Keep or revert the enchant first";
  if (mwRank(it) >= MW_MAX) return "Masterwork is at its top rank (" + MW_MAX + ")";
  if (!(it.mods ?? []).some(mwBoosts)) return "This item has no lines for Masterwork to raise";
  return null;
}
/** one Masterwork attempt (the caller pays first); true = ranked up. A miss never lowers the rank. */
export function doMasterwork(it: Item, r: Rng): boolean {
  if (mwBlock(it)) return false;
  const rk = mwRank(it);
  if (r() >= MW_CHANCE[rk]) return false;
  const st = state(it);
  st.mw = rk + 1;
  for (const m of it.mods ?? []) {
    if (!mwBoosts(m) && m.b === undefined) continue;
    if (m.b === undefined) m.b = m.v;
    m.v = mwValue(m.b, rk + 1);
  }
  return true;
}

/** a temper-only affix id? (for tests and labels) */
export const isTemperOnly = (id: string) => !!AFFIX_BY_ID[id]?.temper;

// ------------------------------------------------------------------ v1.73 live possible rolls (Brann unified UI)
export type { RollMode };
export interface RollOption {
  id: string;
  cat: CubeCat | null;
  label: string;
  range: string;
  why?: "already on item" | "same stat on item" | "current line";
  temperOnly?: boolean;
}
export interface RollOptionsResult {
  can: RollOption[];
  wont: RollOption[];
}

const CAT_ORDER: Record<CubeCat, number> = { off: 0, def: 1, utl: 2 };

export function affixLabel(a: AffixDef, res?: string): string {
  if (a.id === "edmg_ar") return "+% Enhanced Damage + AR";
  const s = a.tiers[0]?.mods[0]?.[0];
  switch (s) {
    case "edmg": return "+% Enhanced Damage";
    case "mindmg": return "+ to Minimum Damage";
    case "maxdmg": return "+ to Maximum Damage";
    case "ar": return "+ to Attack Rating";
    case "ias": return "+% Increased Attack Speed";
    case "fcr": return "+% Faster Cast Rate";
    case "sdmg": return "+% Spell Damage";
    case "tiersk": return "+ to Tier Skills";
    case "clsk": return "+ to Class Skills";
    case "tabsk": return "+ to Skill Tree";
    case "skill": return "+ to a Skill";
    case "edef": return "+% Enhanced Defense";
    case "def": return "+ Defense";
    case "life": return "+ to Life";
    case "vit": return "+ to Vitality";
    case "fres": return "Fire Resist +%";
    case "cres": return "Cold Resist +%";
    case "lres": return "Lightning Resist +%";
    case "pres": return "Poison Resist +%";
    case "ares": return "All Resistances +";
    case "ll": return "% Life Stolen per Hit";
    case "ml": return "% Mana Stolen per Hit";
    case "str": return "+ to Strength";
    case "dex": return "+ to Dexterity";
    case "ene": return "+ to Energy";
    case "mana": return "+ to " + (res ?? "Mana");
    case "mf": return "% Magic Find";
    case "gf": return "% Extra Gold";
    case "frw": return "+% Faster Run/Walk";
    default: return a.id;
  }
}

const PCT_STATS = new Set<StatKey>(["edmg", "ias", "fcr", "sdmg", "edef", "fres", "cres", "lres", "pres", "frw"]);
const PLAIN_PCT = new Set<StatKey>(["ll", "ml", "mf", "gf"]);

function fmtVal(s: StatKey, v: number): string {
  if (PCT_STATS.has(s)) return "+" + v + "%";
  if (PLAIN_PCT.has(s)) return v + "%";
  return "+" + v;
}

export function affixRangeText(a: AffixDef, min: number[], max: number[]): string {
  const parts = a.tiers[0].mods.map((m, i) => {
    const s = m[0];
    const lo = min[i];
    const hi = max[i];
    if (a.tiers[0].mods.length > 1) return lo === hi ? fmtVal(s, lo) : fmtVal(s, lo) + "–" + hi + (PCT_STATS.has(s) || PLAIN_PCT.has(s) ? "%" : "");
    return lo === hi ? fmtVal(s, lo) : fmtVal(s, lo) + " to " + fmtVal(s, hi);
  });
  return parts.join(" · ");
}

/** v1.73: live Can roll / Won't roll sets and value ranges for Temper, Enchant, or Brann Add Affix */
export function possibleRolls(
  it: Item,
  mode: RollMode,
  opts: { cat?: CubeCat; cls?: string; res?: string; replaceId?: string } = {},
): RollOptionsResult {
  const replaceLn = mode === "enchant" && opts.replaceId ? cubeLines(it).find((l) => l.id === opts.replaceId) : undefined;
  const ignore = replaceLn ? replaceLn.mods : undefined;
  const noIds = replaceLn && replaceLn.id ? new Set([replaceLn.id]) : undefined;
  const all = rollPoolEntries(it, mode, { cat: opts.cat, cls: opts.cls, ignore, noIds, ignoreTaken: true });
  const live = rollPoolEntries(it, mode, { cat: opts.cat, cls: opts.cls, ignore, noIds, ignoreTaken: false });
  const liveMap = new Map(live.map((e) => [e.def.id, e]));
  const onItem = new Set<string>([...(it.aff ?? []).map((k) => k.replace(/^[ps]:/, "")), ...(it.cube?.t ?? [])]);
  const can: RollOption[] = [];
  const wont: RollOption[] = [];
  for (const e of all) {
    const a = e.def;
    const base: RollOption = {
      id: a.id,
      cat: a.cube ?? null,
      label: affixLabel(a, opts.res),
      range: affixRangeText(a, e.min, e.max),
      temperOnly: !!a.temper,
    };
    if (liveMap.has(a.id)) {
      can.push(base);
    } else {
      const why: RollOption["why"] =
        replaceLn && replaceLn.id === a.id ? "current line" : onItem.has(a.id) ? "already on item" : "same stat on item";
      wont.push({ ...base, why });
    }
  }
  if (mode !== "temper") {
    const cmp = (x: RollOption, y: RollOption) => (x.cat ? CAT_ORDER[x.cat] : 9) - (y.cat ? CAT_ORDER[y.cat] : 9);
    can.sort(cmp);
    wont.sort(cmp);
  }
  return { can, wont };
}
