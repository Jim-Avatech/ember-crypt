export const ENV: Record<string, string | undefined> = (globalThis as unknown as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
// EC-17 durability sim helpers: a realistic Berserker (real level-99 gear from the metrics snapshot, or seeded rare gear
// at lower levels), fighting stationary harmless monsters (time to kill) or standing still among live ones (damage taken).
import { mlvlOf, towerFloor } from "../src/data/acts";
import { type Item, type Mod } from "../src/data/items";
import { MONSTERS, type MonsterKind } from "../src/data/monsters";
import { actDef } from "../src/data/acts";
import { Game, type GameEvents, type Monster } from "../src/game";
import { packLine } from "./furySim";
import { cubeKit } from "./cubeKit";

export const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const bal = (import.meta as unknown as { glob: (p: string, o: object) => Record<string, { BAL?: Record<string, unknown>; matchedMlvl?: (l: number) => number }> }).glob("../src/balance.ts", { eager: true });
export const BALMOD = Object.values(bal)[0];
export const BAL = BALMOD?.BAL as Record<string, any> | undefined;
if (BAL && ENV.EC_BAL) Object.assign(BAL, JSON.parse(ENV.EC_BAL));

type SnapItem = { b: string; l: number; q: "rare" | "magic"; n: string; m: (string | number)[][] };
export const REAL: Record<string, SnapItem> = {
  main: { b: "sword", l: 77, q: "rare", n: "Death Gnash", m: [["edmg", 65], ["ar", 94], ["clsk", 2, "berserker"], ["ias", 10], ["ll", 9]] },
  off: { b: "sword", l: 85, q: "rare", n: "Death Mangler", m: [["edmg", 77], ["dex", 2], ["ias", 30], ["maxdmg", 5]] },
  belt: { b: "belt", l: 85, q: "rare", n: "Hailstone Lock", m: [["lres", 29], ["life", 39], ["edef", 45], ["fres", 12]] },
  head: { b: "helm", l: 75, q: "rare", n: "Eagle Mask", m: [["mf", 11], ["life", 6], ["clsk", 2, "berserker"], ["tabsk", 3, "butility"]] },
  boots: { b: "boots", l: 26, q: "rare", n: "Ghoul Slippers", m: [["dex", 7], ["life", 34], ["lres", 25], ["frw", 30]] },
  chest: { b: "armor", l: 71, q: "rare", n: "Shadow Wrap", m: [["ares", 23], ["fres", 29], ["edef", 73], ["cres", 9]] },
  ring1: { b: "ring", l: 49, q: "rare", n: "Bramble Whorl", m: [["fcr", 30], ["ares", 14], ["mana", 7], ["vit", 11]] },
  ring2: { b: "ring", l: 86, q: "rare", n: "Death Band", m: [["ares", 20], ["life", 7], ["mana", 8], ["ar", 40]] },
  amulet: { b: "amulet", l: 83, q: "rare", n: "Dread Heart", m: [["vit", 14], ["pres", 30], ["life", 21], ["lres", 15]] },
  gloves: { b: "gloves", l: 82, q: "rare", n: "Havoc Clutch", m: [["ias", 30], ["edef", 31], ["ll", 8]] },
};
let uid = 5000;
export const fromSnap = (s: SnapItem): Item => ({ uid: uid++, baseId: s.b, ilvl: s.l, q: s.q, name: s.n, mods: s.m.map((x) => (x.length === 3 ? { s: x[0], v: x[1], sk: x[2] } : { s: x[0], v: x[1] })) as Mod[], aff: [] });

export function seeded(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export interface Build { name: string; frenzyMod?: string; hammer?: boolean; hammerMod?: string; extra?: (g: Game) => void }
export const SWEEP: Build = { name: "Sweep Frenzy (Wide)", frenzyMod: "bzk_frenzy_wide" };
export const SAVAGE: Build = { name: "Single-target Frenzy (Savage)", frenzyMod: "bzk_frenzy_savage" };
export const HAMMER: Build = { name: "Wide Frenzy + Hammer", frenzyMod: "bzk_frenzy_wide", hammer: true };
export const HAMMER_ST: Build = { name: "Savage Frenzy + Hammer", frenzyMod: "bzk_frenzy_savage", hammer: true };

export function skillLv(L: number) { return Math.min(20, Math.max(1, Math.round(1 + (L - 1) / 5))); }

export function makeHero(g: Game, L: number, b: Build) {
  const p = g.player;
  p.level = L;
  const pts = 5 * (L - 1);
  p.base = { str: 30 + Math.round(0.35 * pts), dex: 20 + Math.round(0.16 * pts), vit: 25 + Math.round(0.46 * pts), ene: 10 };
  if (L === 99) {
    p.equip = Object.fromEntries(Object.entries(REAL).map(([k, v]) => [k, fromSnap(v)])) as typeof p.equip;
    p.base = { str: 200, dex: 110, vit: 255, ene: 10 };
  } else {
    // the level-99 hero's loadout with its rolls scaled down to this level (skill and speed-type mods kept)
    const sc = Math.min(1, L / 85);
    const KEEP = new Set(["clsk", "tabsk", "skill", "ias", "frw", "fcr", "mf", "gf"]);
    p.equip = Object.fromEntries(Object.entries(REAL).map(([k, v]) => {
      const it = fromSnap(v);
      it.ilvl = L;
      it.mods = it.mods!.map((m) => (KEEP.has(m.s) || m.s === "ll" ? m : { ...m, v: Math.max(1, Math.round(m.v * sc)) })) as Mod[];
      if (L < 75) it.mods = it.mods.filter((m) => m.s !== "clsk" && m.s !== "tabsk");
      return [k, it];
    })) as typeof p.equip;
    for (let i = 0; i < 60 && (!g.usable("main") || !g.usable("off")); i++) { p.base.dex++; p.base.vit--; }
  }
  if (ENV.EC_CUBE) cubeKit(p.equip as Record<string, Item | undefined>, "berserker", 1, ENV.EC_CUBE); // v1.71: both tempers + Masterwork 5 on every piece
  const lv = skillLv(L);
  p.skills = { bzk_frenzy: lv, bzk_iron_skin: lv, bzk_war_shout: Math.max(1, Math.round(lv / 3)), ...(b.hammer ? { bzk_hammer: lv } : {}) };
  p.skillMods = {};
  p.modPts = {};
  if (b.frenzyMod) { p.skillMods.bzk_frenzy = b.frenzyMod; p.modPts[b.frenzyMod] = Math.max(1, lv - 4); }
  if (b.hammer && b.hammerMod) { p.skillMods.bzk_hammer = b.hammerMod; p.modPts[b.hammerMod] = Math.max(1, lv - 4); }
  p.mainAtk = "bzk_frenzy";
  p.slots = [b.hammer ? "bzk_hammer" : null, null, null];
}

/** the floor a hero of this level meets: monster level near (L-1.5)/1.1 (dungeon floors up to 100, then the tower) */
export function floorFor(L: number): number {
  const ml = Math.max(1, Math.round((L - 1.5) / 1.1));
  for (let f = 1; f <= 100; f++) if (mlvlOf(f) >= ml) return f;
  for (let n = 1; n < 200; n++) if (mlvlOf(towerFloor(n)) >= ml) return towerFloor(n);
  return towerFloor(200);
}

function applyBal(over?: Record<string, unknown>) { if (BAL && over) Object.assign(BAL, over); }
export function withBal<T>(over: Record<string, unknown> | undefined, fn: () => T): T {
  if (!BAL || !over) return fn();
  const old: Record<string, unknown> = {};
  for (const k of Object.keys(over)) old[k] = BAL[k];
  applyBal(over);
  try { return fn(); } finally { applyBal(old); }
}

export type Scen = "trash5" | "champ3" | "unique" | "boss";
function kindsOf(floor: number): MonsterKind[] { return actDef(floor).monsters; }
const sp = (g: Game, k: MonsterKind, ml: number, x: number, y: number) => (g as any).spawn(k, ml, x, y, 1) as Monster;

/** build the monsters of a scenario around (cx, cy) */
export function buildMonsters(g: Game, floor: number, scen: Scen, cx: number, cy: number, rng: () => number): Monster[] {
  const ml = mlvlOf(floor);
  const ks = kindsOf(floor).filter((k) => MONSTERS[k].behavior !== "exploder");
  const melee = ks.filter((k) => MONSTERS[k].behavior === "melee" || MONSTERS[k].behavior === "charger");
  const pickK = () => ks[Math.floor(rng() * ks.length)];
  const pickM = () => melee[Math.floor(rng() * melee.length)];
  const ring = (i: number, n: number, r = 0.95) => ({ x: cx + Math.cos((i / n) * 6.283 + 0.4) * r, y: cy + Math.sin((i / n) * 6.283 + 0.4) * r });
  const out: Monster[] = [];
  if (scen === "trash5") for (let i = 0; i < 5; i++) { const s = ring(i, 5); out.push(sp(g, pickK(), ml, s.x, s.y)); }
  if (scen === "champ3") for (let i = 0; i < 3; i++) { const s = ring(i, 3); const m = sp(g, pickM(), ml, s.x, s.y); g.makeElite(m, 1, ["strong"], ""); out.push(m); }
  if (scen === "unique") {
    const m = sp(g, pickM(), ml, cx + 1, cy); g.makeElite(m, 2, ["strong", "stone"], "Gorefang the Cruel"); out.push(m);
    for (let i = 0; i < 3; i++) { const s = ring(i, 3, 1.15); out.push(sp(g, m.def.kind, ml, s.x, s.y)); }
  }
  if (scen === "boss") {
    const f = floor; // the boss of this very floor
    out.push((g as any).spawnBoss(f, cx + 1, cy, 1) as Monster);
  }
  return out;
}

export function killTime(L: number, b: Build, scen: Scen, seed = 1, cap = 180, floorO?: number): number {
  const g = new Game(events, null, 11 + seed, { cls: "berserker", name: "" });
  const floor = floorO ?? floorFor(L);
  g.goDungeon(floor);
  makeHero(g, L, b);
  const p = g.player;
  const rng = seeded(seed * 31 + 5);
  const { cx, cy } = packLine(g.level, 1.3);
  const ms = buildMonsters(g, floor, scen, cx, cy, rng);
  for (const m of ms) {
    m.def = { ...m.def, speed: 0, specials: undefined, shot: undefined, behavior: "melee" } as Monster["def"];
    m.dmgMin = 0; m.dmgMax = 0; m.state = "chase"; m.fuse = -1;
  }
  const home = ms.map((m) => ({ x: m.x, y: m.y }));
  g.monsters = ms; g.allies = []; g.projectiles = [];
  const dt = 1 / 60;
  const input = { mx: 0, my: 0, mag: 0, attack: true, skills: [!!b.hammer, false, false] };
  let guard = 0;
  for (let f = 0; f * dt < cap; f++) {
    p.hp = 1e9; p.moveTarget = null; p.x = cx; p.y = cy;
    const bz = (p.bz ??= { shout: 0, iron: 0, wrath: 0, leap2: 0 }); bz.shout = 999; bz.iron = 999;
    if ((p.resource ?? 0) < 0) p.resource = 0;
    g.update(dt, input);
    ms.forEach((m, i) => { if (m.state !== "dead") { m.x = home[i].x; m.y = home[i].y; m.kx = 0; m.ky = 0; m.state = "chase"; m.fuse = -1; m.stunT = 0; m.frozenT = 0; } });
    if (ms.every((m) => m.state === "dead" || m.hp <= 0)) return (f + 1) * dt;
    guard++;
  }
  void guard;
  if (ENV.EC_DBG) console.log('SURV', scen, ms.map((m) => `${m.def.kind}:${Math.round(m.hp)}/${m.maxHp}:${m.state}`).join(' '));
  return cap;
}

export interface Incoming { maxHitPct: number; burst1sPct: number; avgDpsPct: number; hp: number; def: number }
/** hero stands still (buffs up) among live monsters for `secs`; worst single hit and worst 1 s window, % of max life */
export function incoming(L: number, scen: Scen, seed = 1, secs = 25, grace = false, floorO?: number): Incoming {
  const g = new Game(events, null, 21 + seed, { cls: "berserker", name: "" });
  const floor = floorO ?? floorFor(L);
  g.goDungeon(floor);
  makeHero(g, L, SWEEP);
  const p = g.player;
  const rng = seeded(seed * 131 + 9);
  const { px, py, cx, cy } = packLine(g.level, 5);
  const ms = buildMonsters(g, floor, scen, cx, cy, rng);
  for (const m of ms) { m.state = "chase"; m.homeX = m.x; m.homeY = m.y; m.cd = 0; }
  g.monsters = ms; g.allies = []; g.projectiles = [];
  if (!grace) g.graceUntil = 0;
  const dt = 1 / 60;
  const hits: { t: number; v: number }[] = [];
  const orig = g.hurtPlayer.bind(g);
  let now = 0;
  const maxHp = () => g.derived().maxHp;
  g.hurtPlayer = ((src: any, d: any, roll: boolean, how: any, from: any) => { const b = p.hp; orig(src, d, roll, how, from); const lost = b - p.hp; if (lost > 0) hits.push({ t: now, v: lost }); }) as typeof g.hurtPlayer;
  const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
  for (let f = 0; f * dt < secs; f++) {
    now = f * dt;
    p.hp = 1e9; p.dead = false; p.poison = { t: 0, dps: 0 }; p.moveTarget = null; p.x = px; p.y = py;
    const bz = (p.bz ??= { shout: 0, iron: 0, wrath: 0, leap2: 0 }); bz.shout = 999; bz.iron = 999;
    g.update(dt, idle);
    p.x = px; p.y = py;
    for (const m of ms) if (m.state === "dead") { /* none die: hero never attacks */ }
  }
  const hp = maxHp();
  let maxHit = 0, best = 0;
  for (let i = 0; i < hits.length; i++) {
    maxHit = Math.max(maxHit, hits[i].v);
    let sum = 0;
    for (let j = i; j < hits.length && hits[j].t < hits[i].t + 1; j++) sum += hits[j].v;
    best = Math.max(best, sum);
  }
  const tot = hits.reduce((a, h) => a + h.v, 0);
  return { maxHitPct: (100 * maxHit) / hp, burst1sPct: (100 * best) / hp, avgDpsPct: (100 * tot) / secs / hp, hp, def: g.derived().def };
}
