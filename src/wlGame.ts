/**
 * v1.58 Wildlance: the game logic of her kit. The numbers live in data/wildlance.ts; this file only plays them,
 * through the game's shared helpers (weapon hits, burn, shock = damage taken, chill / freeze, poison stacks, the
 * damage-dealt cut, pulls, stuns, the shared cooldown group and the shared spend-all rule). Game calls in here the
 * same way it calls spells.ts (a host interface over the Game).
 */
import type { Derived, GameEvents, Hand, Monster, Player, Projectile, Ring, Zap } from "./game";
import type { Level } from "./map";
import { lineOfSight } from "./map";
import type { Elem } from "./data/monsters";
import { rand } from "./rng";
import { SKILL_BY_ID, openStances, type SkillDef, modOnSkill } from "./data/skills";
import { meleeHitDist } from "./data/items";
import { type ClassResourceDef, resourceHitGain, spendAllInfo, type SpendAllInfo } from "./data/resources";
import { startCooldown } from "./spells";
import * as WL from "./data/wildlance";

export type WlElem = "fire" | "light" | "cold" | "poison";
/** her running state (timers in seconds left) */
export interface WlState {
  elem: WlElem;
  /** Spear Jab's three-beat counter */
  beat: number;
  ward: number;
  tempo: number;
  mark: number;
  markId: number;
  conv: number;
  /** Primal Convergence damage multiplier while it lasts (Overflow included) */
  convMul: number;
  /** a Lunge just landed: the next Jab pins */
  pin?: boolean;
  /** v1.61: the next Jab cannot miss (the Lunge's arrival jab) */
  sure?: boolean;
  /** v1.61: follow-up Jabs left in this Lunge's three-beat (they do not Lunge again; they can miss a runner) and when the window ends */
  combo?: number;
  comboT?: number;
}
/** delayed strikes (Spearfall, Twin Fall, Skypiercer, Tempest spears, Flurry's spearhead) and ground effects */
export interface WlFx {
  k: "fall" | "sky" | "storm" | "det" | "field" | "wake" | "fallout" | "beam" | "tempest" | "nova" | "lance" | "slash";
  /** v1.77 Eviscerate slash: where the dash to it began (the trail) */
  x2?: number;
  y2?: number;
  x: number;
  y: number;
  t: number;
  /** strikes: when it lands; zones: how long it lasts */
  life: number;
  r: number;
  elem: WlElem | "all";
  /** weapon damage % (+% on the weapon hit) and the whole-hit multiplier */
  pct: number;
  mult: number;
  status: number;
  vsElite?: number;
  /** strikes: landed yet; zones: next pulse */
  done?: boolean;
  tick?: number;
  /** Tempest: spears left and the time between them */
  left?: number;
  every?: number;
  /** strike: follows this monster until it lands */
  target?: Monster | null;
  /** Skypiercer: Shatterpoint on the mark */
  shatter?: number;
  /** after landing: what to leave (beam / fallout) */
  then?: { k: "beam" | "fallout"; life: number; pct: number };
}

export interface WlHost {
  player: Player & { wl?: WlState };
  monsters: Monster[];
  level: Level;
  time: number;
  rings: Ring[];
  zaps: Zap[];
  projectiles: Projectile[];
  sorcCd: Record<string, number>;
  sorcCdLen: Record<string, number>;
  events: GameEvents;
  moveDir: { active: boolean; x: number; y: number };
  wlFx: WlFx[];
  lastHitDmg: number;
  bzCast: number[] | undefined;
  bzHitIdx: number;
  hitLog: { hand: number; skill: string | null; t: number }[];
  playerHit(m: Monster, d: Hand, o: { dmgPct?: number; mult?: number; vsElite?: number; arPct?: number; knock?: number; sure?: boolean; chill?: number; freeze?: number }): boolean;
  elemHit(m: Monster, dmg: number, elem: Elem, o?: { chill?: number; freeze?: number; quiet?: boolean; noLeech?: boolean; burn?: boolean }): void;
  chillOrFreeze(m: Monster, chill?: number, freeze?: number): void;
  applyBurn(m: Monster, dps: number, t?: number): void;
  applyTaken(m: Monster, t: number, amt: { all?: number }): void;
  applyDamp(m: Monster, dmg: number, t: number): void;
  applyStun(m: Monster, t: number): number;
  applyPull(m: Monster, x: number, y: number, share?: number): number;
  poisonOn(m: Monster, key: number, dps: number, t: number): void;
  poisonSeq: number;
  zap(x1: number, y1: number, x2: number, y2: number, bold?: boolean): void;
  spark(x: number, y: number, color: string, speed: number): void;
  floatAt(x: number, y: number, text: string, color: string, size: number): void;
  hint(text: string): void;
  blocked(x: number, y: number, r: number): boolean;
  nearestMonster(maxDist: number, requireLos?: boolean): Monster | null;
  /** v1.75: can a shot get from one point to another without hitting a wall (Eviscerate's dashes use it too) */
  shotClear(x0: number, y0: number, x1: number, y1: number): boolean;
  /** v1.77: the camera lock while a zip plays */
  camLock: { x: number; y: number } | null;
  /** v1.75: nearest enemy a shot can reach without hitting a wall */
  nearestShotTarget(maxDist: number, from?: { x: number; y: number }): Monster | null;
  inMeleeHit(m: Monster, d?: Derived): boolean;
  meleeHitRange(m: Monster, d?: Derived): number;
  handReach(d: Derived, hand?: number): number;
  requestMelee(skill: string | null, d: Derived, opts?: { melee?: boolean; mana?: number; resource?: number }): unknown;
  /** v1.61: start the Jab swing and land its first hit on `t` right away (the Lunge's arrival jab) */
  lungeStrike(t: Monster, d: Derived): boolean;
  modOn(skillId: string, modId: string): boolean;
  modLevel(skillId: string, modId?: string): number;
  chosenMod(skillId: string): string | undefined;
  skillLevel(id: string): number;
  buffLevel(id: string): number;
  noteCast(id: string, lvl?: number): number;
  resourceDef(): ClassResourceDef | null;
  resourceMax(): number;
  resourceGainMul(): number;
  gainResource(n: number): void;
  snd(name: string, ctx?: string): void;
}

const alive = (m: Monster) => m.state !== "dead";
const BURN_T = 3;
const isElite = (m: Monster) => m.elite > 0 || m.def.rank === "boss" || m.def.rank === "final";
export const wlState = (p: Player & { wl?: WlState }): WlState => (p.wl ??= { elem: "fire", beat: 0, ward: 0, tempo: 0, mark: 0, markId: -1, conv: 0, convMul: 1 });
export const stanceColor = (e: WlElem | "all"): string => (e === "all" ? "#e8f4ff" : WL.WL_STANCES.find((s) => s.elem === e)?.color ?? "#ff6a18");
const rgba = (e: WlElem | "all") => (e === "fire" ? "rgba(255,120,40," : e === "light" ? "rgba(130,200,255," : e === "cold" ? "rgba(160,230,255," : e === "poison" ? "rgba(120,210,80," : "rgba(230,240,255,");
const lvlOf = (g: WlHost, id: string) => g.buffLevel(id) || g.skillLevel(id) || 1;

// ------------------------------------------------------------------ stance
/** tap the element gem: the next open stance (Lightning at 6, Frost at 12, Poison at 18) */
export function cycleStance(g: WlHost): WlElem {
  const p = g.player;
  const w = wlState(p);
  const open = openStances(p.cls, p.level);
  if (open.length <= 1) {
    const next = WL.WL_STANCES.find((s) => s.lvl > p.level);
    g.hint(next ? `${next.name} opens at level ${next.lvl}` : "No other element yet");
    return w.elem;
  }
  const i = open.findIndex((s) => s.elem === w.elem);
  const n = open[(i + 1) % open.length];
  w.elem = n.elem as WlElem;
  g.floatAt(p.x, p.y - 0.5, n.name, n.color, 14);
  for (let k = 0; k < 10; k++) g.spark(p.x, p.y, n.color, 2.4);
  g.rings.push({ x: p.x, y: p.y, t: 0, life: 0.35, radius: 1.1, color: rgba(w.elem) });
  g.events.sound("chill");
  g.events.changed();
  return w.elem;
}
/** the stance in use (a saved or level-locked one falls back to Fire) */
export function stanceOf(g: WlHost): WlElem {
  const p = g.player;
  const w = wlState(p);
  if (!openStances(p.cls, p.level).some((s) => s.elem === w.elem)) w.elem = "fire";
  return w.elem;
}

// ------------------------------------------------------------------ shared spend-all (any class)
/** is the trained, picked modifier on this skill a spend-all one? */
export function spendAllOn(g: Pick<WlHost, "chosenMod" | "modOn">, id: string): boolean {
  const mid = g.chosenMod(id);
  return !!mid && g.modOn(id, mid) && !!modOnSkill(id, mid)?.spendAll;
}

// ------------------------------------------------------------------ damage taken / dealt
/** her damage multiplier on this monster: Wild Tempo · Stoke, Primal Convergence, Mark the Prey (1 for anyone else) */
export function wlOutMul(g: WlHost, m: Monster): number {
  const w = g.player.wl;
  if (!w) return 1;
  let k = 1;
  if (w.tempo > 0 && g.modOn("wl_tempo", "wl_tempo_stoke") && (g.player.resource ?? 0) > WL.STOKE_OVER) k *= 1 + WL.stokePct(g.modLevel("wl_tempo")) / 100;
  if (w.conv > 0) k *= w.convMul;
  if (w.mark > 0 && m.id === w.markId) k *= 1 + (WL.markPct(lvlOf(g, "wl_mark")) + (g.modOn("wl_mark", "wl_mark_deep") ? WL.deepMark(g.modLevel("wl_mark")) : 0)) / 100;
  return k;
}
/** v1.68: a shield in the off-hand (Ward's shield bonus) */
const hasShield = (g: WlHost) => g.player.equip.off?.baseId === "shield";
/** v1.68: her throws hit ×1.1 with a javelin (it is built for one hand) */
const javMul = (g: WlHost) => (g.player.equip.main?.baseId === "javelin" ? WL.JAV_THROW : 1);
/** Elemental Ward: extra defense % and all resist */
export function wlDefense(g: WlHost): { def: number; res: number } {
  const w = g.player.wl;
  if (!w || !(w.ward > 0)) return { def: 0, res: 0 };
  const l = lvlOf(g, "wl_ward");
  const def = WL.wardDef(l) + (g.modOn("wl_ward", "wl_ward_hard") ? WL.hardenedDef(g.modLevel("wl_ward")) : 0);
  return { def: def * (hasShield(g) ? WL.WARD_SHIELD_DEF : 1), res: WL.wardRes(l) }; // v1.68: ×1.5 with a shield
}
/** Wild Tempo / Ward · Fleet: attack speed and move speed (fractions) */
export function wlSpeed(g: WlHost): { ias: number; move: number } {
  const w = g.player.wl;
  if (!w) return { ias: 0, move: 0 };
  let ias = 0;
  let move = 0;
  if (w.tempo > 0) {
    const t = WL.tempoSpeed(lvlOf(g, "wl_tempo")) / 100;
    ias += t;
    move += t + (g.modOn("wl_tempo", "wl_tempo_feet") ? WL.fleetFeet(g.modLevel("wl_tempo")) / 100 : 0);
  }
  if (w.ward > 0 && g.modOn("wl_ward", "wl_ward_fleet")) move += WL.fleetMove(g.modLevel("wl_ward")) / 100;
  if (w.ward > 0 && hasShield(g)) ias += WL.WARD_SHIELD_IAS / 100; // v1.68
  return { ias, move };
}
/** Surge on hit ×1.5 with Wild Tempo · Surge */
export function wlGainMul(g: WlHost): number {
  const w = g.player.wl;
  return w && w.tempo > 0 && g.modOn("wl_tempo", "wl_tempo_surge") ? WL.TEMPO_SURGE : 1;
}
/** a melee hit landed on her while Ward is up: the attacker takes the stance element back */
export function wlOnHurt(g: WlHost, dmg: number, how: "melee" | "missile" | "area", from: Monster | undefined) {
  const w = g.player.wl;
  if (!w || !(w.ward > 0) || how !== "melee" || !from || !alive(from)) return;
  const pct = WL.WARD_THORN + (g.modOn("wl_ward", "wl_ward_thorn") ? WL.thornPct(g.modLevel("wl_ward")) : 0);
  const back = (dmg * pct) / 100;
  if (back >= 1) g.elemHit(from, back, stanceOf(g), { noLeech: true, quiet: true });
}

// ------------------------------------------------------------------ hits and statuses
/** a Wildlance weapon hit: the weapon hit, Surge for Basics, then the stance status */
function wlHit(g: WlHost, m: Monster, h: Hand, o: { pct: number; mult?: number; ar?: number; knock?: number; vsElite?: number; big?: boolean; sure?: boolean; status?: number; elem?: WlElem | "all" }, list?: number[]): boolean {
  if (!alive(m)) return false;
  if (!g.playerHit(m, h, { dmgPct: o.pct, mult: o.mult, arPct: o.ar, knock: o.knock ?? 1, vsElite: o.vsElite, sure: o.sure })) return false;
  const dmg = g.lastHitDmg;
  if (list) surgeOnHit(g, list, m);
  applyStatus(g, m, dmg, o.big ?? false, o.status ?? 1, o.elem);
  return true;
}
/** Surge on hit: the shared resource rule, ×1.5 on the mark with Hunter's Focus */
function surgeOnHit(g: WlHost, list: number[], m: Monster) {
  const cfg = g.resourceDef();
  if (!cfg || list.includes(m.id)) return;
  list.push(m.id);
  const w = g.player.wl;
  const focus = w && w.mark > 0 && m.id === w.markId && g.modOn("wl_mark", "wl_mark_focus") ? WL.HUNTER_SURGE : 1;
  g.gainResource(resourceHitGain(cfg, list.length, g.resourceGainMul() * focus));
}
/** the stance's status on a monster (Convergence: all four). `dmg`: the hit that carries it. */
export function applyStatus(g: WlHost, m: Monster, dmg: number, big: boolean, statusMul = 1, force?: WlElem | "all") {
  if (m.state === "dead" || dmg <= 0) return;
  const w = wlState(g.player);
  const all = force === "all" || (!force && w.conv > 0);
  const one: WlElem = force && force !== "all" ? force : stanceOf(g);
  const elems: WlElem[] = all ? ["fire", "light", "cold", "poison"] : [one];
  const markMul = w.mark > 0 && m.id === w.markId ? WL.MARK_STATUS : 1;
  const k = big ? "big" : "basic";
  for (const e of elems) {
    if ((m.state as string) === "dead") return;
    if (e === "fire") {
      g.applyBurn(m, (dmg * WL.WL_BURN[k] * statusMul) / BURN_T, BURN_T * markMul);
    } else if (e === "light") {
      g.applyTaken(m, WL.SHOCK_T * markMul, { all: WL.SHOCK_PCT });
      const storm = w.conv > 0 && g.modOn("wl_conv", "wl_conv_storm");
      const arc = storm ? WL.WL_ARC.big : WL.WL_ARC[k];
      arcFrom(g, m, arc.n, dmg * arc.pct * statusMul);
    } else if (e === "cold") {
      // Thermal Shock: chilling a burning enemy pops part of the burn left
      if (m.burn && m.burn.t > 0) {
        const pop = m.burn.dps * m.burn.t * WL.THERMAL;
        m.burn = undefined;
        if (pop >= 1) {
          g.elemHit(m, pop, "fire", { noLeech: true });
          g.floatAt(m.x, m.y - 0.4, "Thermal Shock", "#ffb070", 11);
        }
        if ((m.state as string) === "dead") return;
      }
      g.chillOrFreeze(m, WL.WL_CHILL * statusMul * markMul, big ? WL.WL_FREEZE * Math.min(2, statusMul) : undefined);
    } else {
      // Toxic Blaze: burning enemies take poison faster
      const blaze = m.burn && m.burn.t > 0 ? WL.TOXIC_BLAZE : 1;
      g.poisonOn(m, ++g.poisonSeq, (dmg * WL.WL_POISON[k] * statusMul * blaze) / WL.WL_POISON_T, WL.WL_POISON_T * markMul);
      // Festering: a heavily poisoned enemy deals less (the shared damage-dealt cut)
      if ((m.poisons?.length ?? 0) >= WL.FESTER_STACKS) g.applyDamp(m, WL.FESTER_PCT, 1);
    }
  }
}
/** lightning arcs from a monster to the nearest others (Conduct: chilled ones take +20%) */
function arcFrom(g: WlHost, from: Monster, n: number, dmg: number) {
  if (n <= 0 || dmg < 1) return;
  const hit = new Set<Monster>([from]);
  let cur: { x: number; y: number } = from;
  for (let i = 0; i < n; i++) {
    let best: Monster | null = null;
    let bd = WL.WL_ARC.r;
    for (const m of g.monsters) {
      if (!alive(m) || hit.has(m)) continue;
      const dd = Math.hypot(m.x - cur.x, m.y - cur.y);
      if (dd < bd) { bd = dd; best = m; }
    }
    if (!best) break;
    hit.add(best);
    g.zap(cur.x, cur.y, best.x, best.y);
    const conduct = (best.chillT ?? 0) > 0 ? 1 + WL.CONDUCT : 1;
    g.elemHit(best, dmg * conduct * rand(0.9, 1.1), "light", { quiet: true });
    if (alive(best)) g.applyTaken(best, WL.SHOCK_T, { all: WL.SHOCK_PCT });
    cur = best;
  }
}
const around = (g: WlHost, c: { x: number; y: number }, r: number) => g.monsters.filter((m) => alive(m) && Math.hypot(m.x - c.x, m.y - c.y) < r + m.def.radius && lineOfSight(g.level, c.x, c.y, m.x, m.y));

// ------------------------------------------------------------------ casting
/** aim at the nearest enemy in range (or keep facing); a short in-place thrust animation that never walks in */
function inPlace(g: WlHost, id: string, range: number, d: Derived, speed = 1, shot = false): Monster | null {
  const p = g.player;
  // v1.75: a thrown spear only aims at an enemy it can reach without hitting a wall
  const t = shot ? g.nearestShotTarget(range) : g.nearestMonster(range);
  if (t) {
    const l = Math.hypot(t.x - p.x, t.y - p.y) || 1;
    p.fx = (t.x - p.x) / l;
    p.fy = (t.y - p.y) / l;
  } else if (g.moveDir.active) {
    p.fx = g.moveDir.x;
    p.fy = g.moveDir.y;
  }
  const dur = ((d.hands[0]?.speed ?? 0.5) * speed) / (1 + Math.max(0, d.ias));
  p.action = { type: "swing", skill: id, t: 0, dur, hitAt: [], hands: [0], hitsDone: 0, target: t };
  p.moveTarget = null;
  g.snd("swing");
  return t;
}
function throwSpear(g: WlHost, id: string, d: Derived, to: { x: number; y: number } | null, range: number, wl: NonNullable<Projectile["wl"]>, list?: number[]) {
  const p = g.player;
  let ax = p.fx;
  let ay = p.fy;
  if (to) {
    const l = Math.hypot(to.x - p.x, to.y - p.y) || 1;
    ax = (to.x - p.x) / l;
    ay = (to.y - p.y) / l;
  }
  const h = d.hands[0];
  const it = h.slot ? p.equip[h.slot] : undefined;
  g.projectiles.push({
    x: p.x + ax * 0.4, y: p.y + ay * 0.4, vx: ax * 15, vy: ay * 15, dist: 0, range: range + 0.5,
    hand: h, handIdx: 0, skill: id, cls: it?.baseId && it.baseId !== "shield" ? it.baseId : "spear", t: 0, kind: "weapon", hits: [], trail: 0, bz: list, wl,
  });
  g.hitLog.push({ hand: 0, skill: id, t: g.time });
}

/** is this enemy inside the screen box around (x, y)? (iso axes, see EVIS_SCREEN) */
export function onScreen(x: number, y: number, m: { x: number; y: number }): boolean {
  const dx = m.x - x;
  const dy = m.y - y;
  return Math.abs(dx - dy) <= WL.EVIS_SCREEN.u && Math.abs(dx + dy) <= WL.EVIS_SCREEN.v;
}
/**
 * v1.77 Eviscerate's route: living enemies within range, on screen and on a clear line from her (the v1.75 shot check),
 * chained nearest first where every dash is itself clear, up to `cuts` different enemies. Spare cuts go round the same
 * enemies again at EVIS_REPEAT. Each stop carries its damage multiplier.
 */
export function evisStops(g: WlHost, cuts: number, range: number, k: number): { m: Monster; k: number }[] {
  const p = g.player;
  const cand = g.monsters.filter((m) => alive(m) && Math.hypot(m.x - p.x, m.y - p.y) - m.def.radius <= range && onScreen(p.x, p.y, m) && g.shotClear(p.x, p.y, m.x, m.y));
  const route: Monster[] = [];
  let cx = p.x;
  let cy = p.y;
  while (route.length < cuts) {
    let best: Monster | null = null;
    let bd = Infinity;
    for (const m of cand) {
      if (route.includes(m)) continue;
      const dd = Math.hypot(m.x - cx, m.y - cy);
      if (dd < bd && (route.length === 0 || g.shotClear(cx, cy, m.x, m.y))) { bd = dd; best = m; }
    }
    if (!best) break;
    route.push(best);
    cx = best.x;
    cy = best.y;
  }
  const stops = route.map((m) => ({ m, k }));
  for (let i = 0; route.length && stops.length < cuts; i++) stops.push({ m: route[i % route.length], k: k * WL.EVIS_REPEAT });
  return stops;
}
/** v1.77: one Eviscerate cut, with its slash and trail (Game.runZip calls this at each stop) */
export function zipCut(g: WlHost, skill: string, m: Monster, k: number, from: { x: number; y: number }, d: Derived) {
  const lvl = lvlOf(g, skill);
  const elem = stanceOf(g);
  const h = d.hands[0];
  wlHit(g, m, h, { pct: WL.evisDmg(lvl), mult: k, vsElite: WL.evisVsElite(), sure: true, knock: 0.5, big: true });
  if (g.modOn(skill, "wl_evis_twin") && alive(m)) wlHit(g, m, h, { pct: WL.evisDmg(lvl), mult: (k * WL.twinCutPct(g.modLevel(skill))) / 100, vsElite: WL.evisVsElite(), sure: true, knock: 0.3, big: true });
  g.wlFx.push({ k: "slash", x: m.x, y: m.y, x2: from.x, y2: from.y, t: 0, life: 0.4, r: 0.9, elem, pct: 0, mult: 0, status: 0 });
  for (let i = 0; i < 8; i++) g.spark(m.x, m.y, i % 2 ? "#ffffff" : stanceColor(elem), 3);
  g.events.shake(3);
  g.snd("hit");
}

/** the Wildlance's skills: Basics swing or throw (Surge on hit), Combat spends Surge, Utility is free, Ultimates share a cooldown */
export function castWildlance(g: WlHost, id: string, s: SkillDef, lvl: number, d: Derived): boolean {
  const p = g.player;
  if ((g.sorcCd[id] ?? 0) > g.time) return false; // cooling down: wait quietly (a held button recasts when ready)
  const w = wlState(p);
  const cfg = g.resourceDef();
  const sa = spendAllOn(g, id);
  const cost = s.resCost?.(lvl) ?? (sa ? cfg?.combatCost ?? 40 : 0);
  if (cost > 0 && (p.resource ?? 0) < cost) {
    g.floatAt(p.x, p.y, "Not enough Surge", WL.SURGE.color, 13);
    g.events.sound("nomana");
    return false;
  }
  /** pay: the fixed cost, or everything with a spend-all modifier; returns the spend-all scaling */
  const pay = (): SpendAllInfo => {
    const have = p.resource ?? 0;
    const spent = sa ? have : cost;
    p.resource = Math.max(0, Math.min(g.resourceMax(), have - spent));
    const info = cfg ? spendAllInfo(spent, cfg) : spendAllInfo(spent, { max: 150, combatCost: 40 });
    if (sa) {
      const shown = id === "wl_fall" || id === "wl_nova" || id === "wl_evis" ? info.ratio * WL.slamCharge(info.ratio) : info.ratio; // v1.76: slams (and v1.77 Bloodrush Eviscerate) show their charged multiplier
      g.floatAt(p.x, p.y - 0.6, `${Math.round(spent)} Surge ×${shown.toFixed(2)}`, WL.SURGE.color, 13);
      return info;
    }
    return { spent, eff: spent, ratio: 1, radius: 0, status: 1 };
  };
  const cool = () => {
    if (s.cool) startCooldown(g, id, s.cool);
  };
  const ml = g.modLevel(id);
  const elem = stanceOf(g);
  switch (id) {
    case "wl_jab": {
      if (g.modOn(id, "wl_jab_lunge")) {
        const t = g.nearestMonster(WL.lungeRange(ml) + g.handReach(d) + 0.6);
        const w = wlState(p);
        if (t && !g.inMeleeHit(t, d) && lineOfSight(g.level, p.x, p.y, t.x, t.y) && (w.combo ?? 0) > 0 && g.time < (w.comboT ?? 0)) {
          // v1.61: beats two and three of a Lunge swing normally, so a runner can still get away from them
          w.combo = (w.combo ?? 0) - 1;
        } else if (t && !g.inMeleeHit(t, d) && lineOfSight(g.level, p.x, p.y, t.x, t.y)) {
          const dx = t.x - p.x;
          const dy = t.y - p.y;
          const l = Math.hypot(dx, dy) || 1;
          const stop = Math.max(0, l - (t.def.radius + p.r + Math.min(1, g.handReach(d) * 0.6)));
          let tx = p.x;
          let ty = p.y;
          for (let k = 0; k <= stop; k += 0.1) {
            const nx = p.x + (dx / l) * k;
            const ny = p.y + (dy / l) * k;
            if (g.blocked(nx, ny, p.r)) break;
            tx = nx;
            ty = ny;
          }
          p.fx = dx / l;
          p.fy = dy / l;
          p.action = { type: "leap", skill: id, t: 0, dur: 0.22, fx: p.x, fy: p.y, tx, ty, target: t };
          p.moveTarget = null;
          g.snd("swing");
          return true;
        }
      }
      g.requestMelee(id, d, { melee: true });
      return true;
    }
    case "wl_sweep":
      g.requestMelee(id, d, { melee: true });
      return true;
    case "wl_skewer": {
      const t = inPlace(g, id, WL.SKEWER_RANGE, d, 0.9, true);
      const pierce = g.modOn(id, "wl_skewer_pierce") ? WL.pierceCount(ml) : 0;
      const heavy = g.modOn(id, "wl_skewer_heavy") ? 1 + WL.heavyPct(ml) / 100 : 1;
      throwSpear(g, id, d, t, WL.SKEWER_RANGE, { pct: WL.skewerDmg(lvl), mult: heavy * javMul(g), status: 1, pierce, elem, heavy: heavy > 1, wide: pierce > 0 }, []);
      return true;
    }
    case "wl_fall": {
      const info = pay();
      const t = inPlace(g, id, WL.FALL_RANGE, d, 0.9);
      const at = t ?? { x: p.x + p.fx * 4, y: p.y + p.fy * 4 };
      const r = WL.FALL_R + info.radius;
      const chg = sa ? WL.slamCharge(info.ratio) : 1; // v1.76: Skybreak's charge payoff
      const fallout = g.modOn(id, "wl_fall_fallout") ? { k: "fallout" as const, life: WL.FALLOUT_T, pct: WL.falloutPct(ml) } : undefined;
      g.wlFx.push({ k: "fall", x: at.x, y: at.y, t: 0, life: WL.FALL_DELAY, r, elem, pct: WL.fallDmg(lvl), mult: info.ratio * chg * javMul(g), status: info.status, vsElite: WL.fallVsElite(), target: t, then: fallout });
      if (g.modOn(id, "wl_fall_twin")) g.wlFx.push({ k: "fall", x: at.x, y: at.y, t: 0, life: WL.FALL_DELAY + WL.TWIN_DELAY, r, elem, pct: WL.fallDmg(lvl), mult: (info.ratio * chg * javMul(g) * WL.twinPct(ml)) / 100, status: info.status, vsElite: WL.fallVsElite(), target: t });
      return true;
    }
    case "wl_nova": {
      const info = pay();
      inPlace(g, id, 2, d, 1);
      const r = WL.NOVA_R + info.radius;
      if (g.modOn(id, "wl_nova_gather")) {
        const R = WL.gatherReach(ml);
        g.rings.push({ x: p.x, y: p.y, t: 0, life: 0.45, radius: R, color: rgba(elem) });
        for (const m of g.monsters) if (alive(m) && Math.hypot(m.x - p.x, m.y - p.y) < R) g.applyPull(m, p.x, p.y);
      }
      novaAt(g, p.x, p.y, r, WL.novaDmg(lvl), info.ratio * (sa ? WL.slamCharge(info.ratio) : 1), info.status, elem, d.hands[0]);
      if (g.modOn(id, "wl_nova_field")) {
        // v1.67: each pulse is fieldPct% of a weapon hit (it was a full hit plus that %).
        // v1.69: up to FIELD_MAX fields at once (a new one pushes out the oldest); they move with her (fx update below)
        const fields = g.wlFx.filter((f) => f.k === "field");
        if (fields.length >= WL.FIELD_MAX) { const drop = new Set(fields.slice(0, fields.length - WL.FIELD_MAX + 1)); g.wlFx = g.wlFx.filter((f) => !drop.has(f)); }
        g.wlFx.push({ k: "field", x: p.x, y: p.y, t: 0, life: WL.FIELD_T, r: WL.FIELD_R, elem, pct: 0, mult: WL.fieldPct(ml) / 100, status: 1, tick: WL.FIELD_TICK });
      }
      g.events.shake(Math.min(10, 4 + 2 * info.ratio));
      return true;
    }
    case "wl_lance": {
      const info = pay();
      const t = inPlace(g, id, WL.LANCE_RANGE, d, 1, true);
      const bolts = WL.LANCE_BOLTS + (sa ? WL.overchargeBolts(info.spent) : 0);
      throwSpear(g, id, d, t, WL.LANCE_RANGE, { pct: WL.lanceDmg(lvl), mult: info.ratio * javMul(g), status: info.status, pierce: 0, elem, bolts });
      return true;
    }
    case "wl_evis": {
      // v1.77 Eviscerate: pick who she can see first, so a cast with nobody in sight costs nothing
      const have = p.resource ?? 0;
      const ratio = sa ? spendAllInfo(have, cfg ?? { max: 150, combatCost: 40 }).ratio : 1;
      const cuts = sa ? WL.bloodrushCuts(ratio) : WL.EVIS_HITS + (g.modOn(id, "wl_evis_shadow") ? WL.SHADOW_CUTS : 0);
      const range = WL.EVIS_RANGE + (g.modOn(id, "wl_evis_shadow") ? WL.shadowReach(ml) : 0);
      const k = sa ? (ratio * WL.slamCharge(ratio) * WL.EVIS_HITS) / cuts : 1;
      const stops = evisStops(g, cuts, range, k);
      if (!stops.length) {
        g.floatAt(p.x, p.y, "No enemy in sight", "#ccc", 13);
        return false;
      }
      pay();
      p.action = { type: "zip", skill: id, t: 0, dur: stops.length * WL.EVIS_STEP + WL.EVIS_BACK, ox: p.x, oy: p.y, stops, step: WL.EVIS_STEP, back: WL.EVIS_BACK, cut: 0, seg: 0, lx: p.x, ly: p.y };
      p.moveTarget = null;
      g.camLock = { x: p.x, y: p.y };
      g.snd("swing");
      return true;
    }
    case "wl_ward":
    case "wl_tempo":
    case "wl_mark": {
      const l = g.noteCast(id, lvl);
      const dur = WL.wlUtilDur(l);
      if (id === "wl_mark") {
        const t = pickMark(g, WL.MARK_RANGE, -1);
        if (!t) {
          g.hint("No target to mark");
          return false;
        }
        w.mark = dur;
        w.markId = t.id;
        g.floatAt(t.x, t.y - 0.5, "Marked", "#ffd36a", 14);
        g.rings.push({ x: t.x, y: t.y, t: 0, life: 0.5, radius: 1.2, color: "rgba(255,210,100," });
      } else if (id === "wl_ward") {
        w.ward = dur;
        g.rings.push({ x: p.x, y: p.y, t: 0, life: 0.5, radius: 1.6, color: rgba(elem) });
        for (let i = 0; i < 12; i++) g.spark(p.x, p.y, stanceColor(elem), 2.4);
      } else {
        w.tempo = dur;
        g.rings.push({ x: p.x, y: p.y, t: 0, life: 0.45, radius: 1.4, color: "rgba(63,217,196," });
        for (let i = 0; i < 12; i++) g.spark(p.x, p.y, WL.SURGE.color, 3);
      }
      p.action = { type: "cry", t: 0, dur: 0.3 };
      g.events.sound("shout");
      g.events.changed();
      return true;
    }
    case "wl_tempest": {
      cool();
      const wide = g.modOn(id, "wl_tempest_wide") ? 0.2 + (WL.widerStorm(ml) - 1) : 0;
      const n = WL.TEMPEST_N + (g.modOn(id, "wl_tempest_barrage") ? WL.BARRAGE_N : 0);
      const extraT = g.modOn(id, "wl_tempest_linger") ? WL.lingerT(ml) : 0;
      const life = WL.TEMPEST_T + extraT;
      const total = Math.round(n * (life / WL.TEMPEST_T));
      g.wlFx.push({ k: "tempest", x: p.x, y: p.y, t: 0, life, r: WL.TEMPEST_R * (1 + wide), elem, pct: WL.tempestDmg(lvl), mult: 1, status: 1, vsElite: WL.aoeVsElite(), left: total, every: life / total, tick: 0 });
      p.action = { type: "cry", t: 0, dur: 0.35 };
      g.floatAt(p.x, p.y - 0.5, "Tempest of Spears!", stanceColor(elem), 15);
      g.events.sound("shout");
      return true;
    }
    case "wl_sky": {
      const t = pickMark(g, WL.SKY_RANGE, w.mark > 0 ? w.markId : -1);
      cool();
      inPlace(g, id, WL.SKY_RANGE, d, 1.1);
      const at = t ?? { x: p.x + p.fx * 4, y: p.y + p.fy * 4 };
      const heavy = g.modOn(id, "wl_sky_heavy") ? WL.heavierPct(ml) : 0;
      const beamT = WL.SKY_BEAM_T + (g.modOn(id, "wl_sky_beam") ? WL.longerBeam(ml) : 0);
      const shatter = g.modOn(id, "wl_sky_shatter") ? WL.shatterPct(ml) : 0;
      g.wlFx.push({ k: "sky", x: at.x, y: at.y, t: 0, life: 0.45, r: WL.SKY_R, elem, pct: WL.skyDmg(lvl), mult: 1 + heavy / 100, status: 1.5, vsElite: WL.skyVsElite(), target: t, shatter, then: { k: "beam", life: beamT, pct: WL.SKY_BEAM_PCT } });
      g.events.sound("shout");
      return true;
    }
    case "wl_conv": {
      let over = 1;
      if (sa) {
        const info = pay();
        over = 1 + (WL.overflowPer40(ml) * info.ratio) / 100;
      }
      cool();
      const l = g.noteCast(id, lvl);
      w.conv = WL.CONV_T;
      w.convMul = (1 + WL.convDmg(l) / 100) * over;
      g.rings.push({ x: p.x, y: p.y, t: 0, life: 0.7, radius: 2.4, color: "rgba(230,240,255,", full: true });
      for (let i = 0; i < 24; i++) g.spark(p.x, p.y, ["#ff6a18", "#7ec8ff", "#9ae6ff", "#6ecb4c"][i % 4], 3.5);
      g.floatAt(p.x, p.y - 0.5, "Primal Convergence!", "#e8f4ff", 16);
      p.action = { type: "cry", t: 0, dur: 0.4 };
      g.events.sound("howl");
      g.events.changed();
      return true;
    }
  }
  return false;
}
/** the marked enemy if in range, else the nearest champion / unique / boss, else the nearest enemy */
function pickMark(g: WlHost, range: number, prefer: number): Monster | null {
  const p = g.player;
  const ok = (m: Monster) => alive(m) && Math.hypot(m.x - p.x, m.y - p.y) - m.def.radius <= range && lineOfSight(g.level, p.x, p.y, m.x, m.y);
  const pm = prefer >= 0 ? g.monsters.find((m) => m.id === prefer && ok(m)) : undefined;
  if (pm) return pm;
  let best: Monster | null = null;
  let bd = Infinity;
  for (const m of g.monsters) {
    if (!ok(m)) continue;
    const dd = Math.hypot(m.x - p.x, m.y - p.y) - (isElite(m) ? 100 : 0);
    if (dd < bd) { bd = dd; best = m; }
  }
  return best;
}
function novaAt(g: WlHost, x: number, y: number, r: number, pct: number, mult: number, status: number, elem: WlElem | "all", h: Hand) {
  g.wlFx.push({ k: "nova", x, y, t: 0, life: 0.5, r, elem, pct: 0, mult: 0, status: 0 });
  g.rings.push({ x, y, t: 0, life: 0.45, radius: r, color: rgba(elem), full: true });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    g.spark(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, stanceColor(elem), 3);
  }
  g.events.sound("land");
  for (const m of around(g, { x, y }, r)) wlHit(g, m, h, { pct, mult, vsElite: WL.aoeVsElite(), sure: true, knock: 2, big: true, status, elem: elem === "all" ? "all" : undefined });
}

// ------------------------------------------------------------------ Basic swings (resolveMelee)
export function wlMelee(g: WlHost, skill: string, target: Monster | null, d: Derived, hand: number) {
  const p = g.player;
  const w = wlState(p);
  const lvl = g.skillLevel(skill) || 1;
  const ml = g.modLevel(skill);
  const h = d.hands[hand] ?? d.hands[0];
  const list = g.bzCast;
  if (skill === "wl_jab") {
    if (!target) return;
    if (g.modOn(skill, "wl_jab_flurry")) {
      if (!wlHit(g, target, h, { pct: WL.jabDmg(lvl), ar: WL.jabAR(lvl), mult: WL.flurryPct(ml) / 100, knock: 0.4 }, list)) return;
      if (g.bzHitIdx === WL.FLURRY_STABS - 1) g.wlFx.push({ k: "det", x: target.x, y: target.y, t: 0, life: WL.FLURRY_DET_T, r: 1.3, elem: stanceOf(g), pct: WL.flurryDet(ml), mult: 1, status: 1, target });
      return;
    }
    const sure = !!w.sure;
    w.sure = false;
    w.beat = (w.beat + 1) % 3;
    const third = w.beat === 0;
    const mult = third ? (g.modOn(skill, "wl_jab_third") ? WL.thirdBeatMul(ml) : WL.JAB_THIRD) : 1;
    const pinned = w.pin;
    w.pin = false;
    if (!wlHit(g, target, h, { pct: WL.jabDmg(lvl), ar: WL.jabAR(lvl), mult, sure, knock: third ? 1.5 : 0.8 }, list)) return;
    if (pinned && alive(target)) g.applyStun(target, WL.lungePin(ml));
    if (third) {
      // the third beat pierces a short line behind the target
      for (let s = 0.4; s <= WL.JAB_PIERCE; s += 0.4) g.spark(target.x + p.fx * s, target.y + p.fy * s, stanceColor(stanceOf(g)), 1.8);
      for (const m of g.monsters) {
        if (!alive(m) || m === target) continue;
        const ox = m.x - target.x;
        const oy = m.y - target.y;
        const along = ox * p.fx + oy * p.fy;
        const side = Math.abs(ox * p.fy - oy * p.fx);
        if (along > 0 && along <= WL.JAB_PIERCE + m.def.radius && side < 0.5 + m.def.radius) wlHit(g, m, h, { pct: WL.jabDmg(lvl), mult, sure: true, knock: 1 }, list);
      }
    }
    return;
  }
  if (skill === "wl_sweep") {
    const full = g.modOn(skill, "wl_sweep_full");
    const reach = g.handReach(d, hand) + (full ? WL.fullSweepReach(ml) : 0.2);
    const second = g.bzHitIdx > 0 && g.modOn(skill, "wl_sweep_double");
    const mult = second ? WL.doubleSweepPct(ml) / 100 : 1;
    const elem = stanceOf(g);
    const base = Math.atan2(p.fy, p.fx);
    const n = full ? 16 : 9;
    for (let i = 0; i < n; i++) {
      const a = full ? (i / n) * Math.PI * 2 : base + (i / (n - 1) - 0.5) * 2.4;
      g.spark(p.x + Math.cos(a) * reach * 0.9, p.y + Math.sin(a) * reach * 0.9, i % 2 ? stanceColor(elem) : "#e8e0d0", 2);
    }
    for (const m of [...g.monsters]) {
      if (!alive(m)) continue;
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > meleeHitDist(reach, m.def.radius, p.r)) continue;
      if (!(full || (dx * p.fx + dy * p.fy) / (dist || 1) > -0.1 || dist < m.def.radius + p.r + 0.1)) continue;
      wlHit(g, m, h, { pct: WL.sweepDmg(lvl), ar: WL.sweepAR(lvl), mult, vsElite: WL.aoeVsElite(), knock: 1.4 }, list);
    }
    if (g.modOn(skill, "wl_sweep_wake") && g.bzHitIdx === 0) {
      const off = full ? 0 : reach * 0.55;
      g.wlFx.push({ k: "wake", x: p.x + p.fx * off, y: p.y + p.fy * off, t: 0, life: WL.WAKE_T, r: full ? reach : reach * 0.75, elem, pct: WL.sweepDmg(lvl), mult: WL.wakePct(ml) / 100 / 2, status: 0.5, tick: 0.5 });
    }
  }
}
/** a Lunge landed next to its target: jab it (the jab pins) */
export function wlLand(g: WlHost, d: Derived, target: Monster | null) {
  const p = g.player;
  const w = wlState(p);
  w.pin = true;
  // v1.61: the first jab of the three-beat connects as she arrives (it cannot miss a runner); the next two are normal jabs
  w.beat = 0;
  w.combo = 2;
  w.comboT = g.time + 2.2;
  w.sure = true;
  if (target && alive(target) && Math.hypot(target.x - p.x, target.y - p.y) < g.handReach(d) + target.def.radius + p.r + 1.6 && g.lungeStrike(target, d)) return;
  w.sure = false;
  g.requestMelee("wl_jab", d, { melee: true });
}

// ------------------------------------------------------------------ thrown spears
/** Skewer Throw and Splitting Lance hit a monster. Returns true if the spear keeps flying. */
export function wlProjHit(g: WlHost, q: Projectile, m: Monster): boolean {
  const o = q.wl!;
  const sk = q.skill!;
  const h = q.hand;
  if (sk === "wl_skewer") {
    const ml = g.modLevel(sk);
    const hit = wlHit(g, m, h, { pct: o.pct, mult: o.mult, knock: o.heavy ? 2 : 1.2, elem: o.elem as WlElem }, q.bz);
    if (hit && g.modOn(sk, "wl_skewer_splinter")) {
      const others = g.monsters.filter((x) => alive(x) && x !== m && Math.hypot(x.x - m.x, x.y - m.y) < WL.SPLINTER_R + x.def.radius).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y)).slice(0, WL.SPLINTER_N);
      for (const x of others) {
        g.zap(m.x, m.y, x.x, x.y);
        // v1.68: shards build no Surge (no Surge list), 3 of them
        wlHit(g, x, h, { pct: o.pct, mult: (o.mult * WL.splinterPct(ml)) / 100, sure: true, knock: 0.6, elem: o.elem as WlElem });
      }
    }
    if (o.pierce > 0) {
      o.pierce--;
      return true;
    }
    return false;
  }
  if (sk === "wl_lance") {
    const ml = g.modLevel(sk);
    wlHit(g, m, h, { pct: o.pct, mult: o.mult, knock: 2, big: true, status: o.status, sure: true, elem: o.elem as WlElem });
    const R = WL.lanceBurstR(g.modOn(sk, "wl_lance_long") ? ml : 0);
    const seek = g.modOn(sk, "wl_lance_seek");
    let pool = g.monsters.filter((x) => alive(x) && x !== m && Math.hypot(x.x - m.x, x.y - m.y) < R + x.def.radius && lineOfSight(g.level, m.x, m.y, x.x, x.y));
    pool = seek ? pool.sort((a, b) => a.hp - b.hp) : pool.sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y));
    const n = o.bolts ?? WL.LANCE_BOLTS;
    g.rings.push({ x: m.x, y: m.y, t: 0, life: 0.4, radius: 1.2, color: rgba(o.elem as WlElem) });
    for (let i = 0; i < n && pool.length; i++) {
      const x = pool[i % pool.length];
      if (!alive(x)) continue;
      g.zap(m.x, m.y, x.x, x.y, true);
      wlHit(g, x, h, { pct: o.pct, mult: (o.mult * WL.LANCE_BOLT_PCT * (1 + (seek ? WL.seekingPct(ml) : 0) / 100)) / 100, sure: true, knock: 0.8, big: true, status: o.status, elem: o.elem as WlElem });
    }
    g.events.sound("bolt");
    return false;
  }
  return false;
}

// ------------------------------------------------------------------ timers, strikes and ground effects
export function updateWildlance(g: WlHost, dt: number, d: Derived) {
  const p = g.player;
  const w = p.wl;
  if (w) {
    const was = w.ward > 0 || w.tempo > 0 || w.mark > 0 || w.conv > 0;
    w.ward = Math.max(0, w.ward - dt);
    w.tempo = Math.max(0, w.tempo - dt);
    w.mark = Math.max(0, w.mark - dt);
    const convWas = w.conv;
    w.conv = Math.max(0, w.conv - dt);
    if (convWas > 0 && w.conv <= 0 && g.modOn("wl_conv", "wl_conv_prism")) novaAt(g, p.x, p.y, WL.PRISM_R, WL.prismDmg(g.modLevel("wl_conv")), 1, 1, "all", d.hands[0]);
    if (w.mark > 0) {
      const mk = g.monsters.find((m) => m.id === w.markId);
      if (!mk || mk.state === "dead") {
        const next = g.modOn("wl_mark", "wl_mark_spread") ? pickMark(g, WL.MARK_RANGE, -1) : null;
        if (next) {
          w.markId = next.id;
          g.floatAt(next.x, next.y - 0.5, "Marked", "#ffd36a", 12);
        } else w.mark = 0;
      }
    }
    if (was && !(w.ward > 0 || w.tempo > 0 || w.mark > 0 || w.conv > 0)) g.events.changed();
  }
  if (!g.wlFx.length) return;
  const h = d.hands[0];
  const spawned: WlFx[] = [];
  for (const f of g.wlFx) {
    f.t += dt;
    if (f.k === "field") { f.x = p.x; f.y = p.y; } // v1.69: Spearfield moves with her
    if ((f.k === "fall" || f.k === "sky" || f.k === "storm" || f.k === "det") && !f.done) {
      if (f.target && alive(f.target) && f.t < f.life - 0.12) {
        f.x = f.target.x;
        f.y = f.target.y;
      }
      if (f.t >= f.life) {
        f.done = true;
        const big = f.k !== "det";
        const ms = around(g, f, f.r);
        if (f.k === "sky" || f.k === "fall") g.events.shake(f.k === "sky" ? 10 : 6);
        g.rings.push({ x: f.x, y: f.y, t: 0, life: 0.4, radius: f.r, color: rgba(f.elem), full: true });
        for (let i = 0; i < (f.k === "storm" ? 6 : 16); i++) g.spark(f.x, f.y, stanceColor(f.elem), 3);
        if (f.k !== "storm") g.events.sound("land");
        for (const m of ms) {
          const sh = f.shatter && w && w.mark > 0 && m.id === w.markId ? 1 + f.shatter / 100 : 1;
          wlHit(g, m, h, { pct: f.pct, mult: f.mult * sh, vsElite: f.vsElite, sure: true, knock: f.k === "storm" ? 0.8 : 2.5, big, status: f.status, elem: f.elem === "all" ? "all" : f.elem });
        }
        // v1.67: Fallout's text is per second and it ticks twice a second, so each tick is half the share (it dealt the full share every tick).
        // The Skybreak beam's text is per 0.5 s tick, so it keeps the full share.
        if (f.then) spawned.push({ k: f.then.k, x: f.x, y: f.y, t: 0, life: f.then.life, r: f.r, elem: f.elem, pct: f.pct, mult: (f.mult * f.then.pct) / 100 / (f.then.k === "fallout" ? 2 : 1), status: 0.6, tick: 0.5, shatter: f.shatter });
      }
      continue;
    }
    if (f.k === "tempest") {
      f.x = p.x;
      f.y = p.y;
      f.tick = (f.tick ?? 0) - dt;
      while ((f.left ?? 0) > 0 && (f.tick ?? 0) <= 0) {
        f.tick = (f.tick ?? 0) + (f.every ?? 0.3);
        f.left = (f.left ?? 0) - 1;
        // most spears seek an enemy in the storm; the rest scatter
        const near = around(g, f, f.r);
        let x: number;
        let y: number;
        if (near.length && Math.random() < 0.75) {
          const m = near[Math.floor(Math.random() * near.length)];
          x = m.x + rand(-0.3, 0.3);
          y = m.y + rand(-0.3, 0.3);
        } else {
          const a = rand(0, Math.PI * 2);
          const rr = Math.sqrt(Math.random()) * f.r;
          x = f.x + Math.cos(a) * rr;
          y = f.y + Math.sin(a) * rr;
        }
        spawned.push({ k: "storm", x, y, t: 0, life: 0.28, r: WL.TEMPEST_HIT_R, elem: f.elem, pct: f.pct, mult: 1, status: 1, vsElite: f.vsElite });
      }
      continue;
    }
    if (f.k === "field" || f.k === "wake" || f.k === "fallout" || f.k === "beam") {
      f.tick = (f.tick ?? 0.5) - dt;
      if (f.tick <= 0 && f.t <= f.life + 1e-6) {
        f.tick += f.k === "field" ? WL.FIELD_TICK : 0.5;
        for (const m of around(g, f, f.r)) {
          const sh = f.k === "beam" && f.shatter && w && w.mark > 0 && m.id === w.markId ? 1 + f.shatter / 100 : 1;
          wlHit(g, m, h, { pct: f.pct, mult: f.mult * sh, sure: true, knock: 0.2, big: f.k === "beam", status: f.status, elem: f.elem === "all" ? "all" : f.elem });
        }
      }
    }
  }
  if (spawned.length) g.wlFx.push(...spawned);
  g.wlFx = g.wlFx.filter((f) => (f.k === "fall" || f.k === "sky" || f.k === "storm" || f.k === "det" ? f.t < f.life + 0.35 : f.t < f.life));
}

/** her buff bar entries */
export function wlBuffs(g: WlHost): { id: string; name: string; t: number }[] {
  const w = g.player.wl;
  if (!w) return [];
  return [
    { id: "wl_ward", name: "Elemental Ward", t: w.ward },
    { id: "wl_tempo", name: "Wild Tempo", t: w.tempo },
    { id: "wl_mark", name: "Mark the Prey", t: w.mark },
    { id: "wl_conv", name: "Primal Convergence", t: w.conv },
  ];
}
export const WL_SKILL = (id: string) => SKILL_BY_ID[id];
