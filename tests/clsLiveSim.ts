// Dec 9 2026 (balance/wz-bz-proposal, NOT shipped): the Wildlance moving-enemy archetype test (tests/wlBalanceSim.ts
// liveFight on balance/wl-proposal) generalised to the Wizard and the Berserker. Same rules: the real AI, charges with
// their 0.6-tile shove, chill, ranged shots, bosses; she/he starts 5 tiles from the pack; a refill (potion / step out)
// below 35% life costs RECOVER_S, a death DEATH_S. A floor = 10 packs + 2 champion packs + 1 boss.
// Gear: the EC-17 hero's real set (rolls scaled to the level), +class skills re-pointed at the class. The Wizard gets a
// rare Battle Staff in place of the swords (its rolls: +spell damage, cast rate), the Berserker keeps the two swords.
// Skill points: Basic and Combat at the level's skill level, Ultimate too (from 18), Utility at a third; mods at lv-4.
// Utilities with a buff are recast when the buff has under 1 s left (they cost nothing); Ground Stomp on cooldown.
import { mlvlOf, actDef } from "../src/data/acts";
import { MONSTERS } from "../src/data/monsters";
import { Game, type Monster } from "../src/game";
import { type Item, type Mod, itemReqs } from "../src/data/items";
import { SKILL_BY_ID } from "../src/data/skills";
import { ENV, REAL, events, floorFor, fromSnap, seeded, skillLv } from "./ec17sim";
import { cubeKit } from "./cubeKit";

export type Cls = "wizard" | "berserker";
export interface CB {
  key: string; name: string; cls: Cls;
  main: string; mainMod: string;
  combat?: string; combatMod?: string; spendAt?: number;
  util: string; utilMod?: string;
  ult?: string; ultMod?: string;
  /** a second Ultimate in the build's third slot (Berserker ultimates have separate cooldowns) */
  ult2?: string; ult2Mod?: string;
  /** stand off and step back from melee (casters, throwers) */
  ranged?: boolean;
  /** second utility (a build with no Ultimate may run two Utilities in its three slots) and its modifier */
  util2?: string; util2Mod?: string;
  /** Leap Attack as the build plays it: "dmg" = cast whenever the bar allows; "move" = only to close a gap (> LEAP_GAP tiles) */
  leap?: "dmg" | "move";
  /** points the build puts in its Basic / Combat / Ultimate relative to the usual (lv), e.g. 0.5 for a support skill */
  pts?: Record<string, number>;
  /** exact skill levels (override the budget) for the per-rank measurements */
  abs?: Record<string, number>;
}

let uidW = 70000;
function gear(L: number, cls: Cls): Record<string, Item> {
  const out: Record<string, Item> = {};
  for (const [k, v] of Object.entries(REAL)) {
    if (cls === "wizard" && k === "off") continue;
    const it = fromSnap(v);
    it.mods = it.mods!.map((m) => (m.s === "clsk" ? { ...m, sk: cls } : m.s === "tabsk" ? { ...m, sk: cls === "wizard" ? "wutility" : "butility" } : m)) as Mod[];
    if (cls === "wizard" && k === "main") { it.baseId = "battle_staff"; it.mods = [{ s: "sdmg", v: 15 }, { s: "fcr", v: 20 }, ...it.mods.filter((m) => m.s === "clsk"), { s: "ll", v: 9 }] as Mod[]; it.uid = uidW++; }
    out[k] = it;
  }
  if (L < 99) {
    const sc = Math.min(1, L / 85);
    const KEEP = new Set(["clsk", "tabsk", "skill", "ias", "frw", "fcr", "mf", "gf", "ll"]);
    for (const it of Object.values(out)) {
      it.ilvl = L;
      it.mods = it.mods!.map((m) => (KEEP.has(m.s) ? m : { ...m, v: Math.max(1, Math.round(m.v * sc)) })) as Mod[];
      if (L < 75) it.mods = it.mods.filter((m) => m.s !== "clsk" && m.s !== "tabsk");
    }
  }
  if (ENV.CL_CUBE) cubeKit(out, cls, 1, ENV.CL_CUBE); // v1.71: both tempers + Masterwork 5 on every piece
  return out;
}

export function setup(g: Game, L: number, b: CB) {
  const p = g.player;
  p.level = L;
  const pts = 5 * (L - 1);
  p.base = b.cls === "wizard"
    ? { str: 20 + Math.round(0.12 * pts), dex: 20 + Math.round(0.1 * pts), vit: 20 + Math.round(0.46 * pts), ene: 15 + Math.round(0.32 * pts) }
    : { str: 30 + Math.round(0.35 * pts), dex: 20 + Math.round(0.16 * pts), vit: 25 + Math.round(0.46 * pts), ene: 10 };
  p.equip = gear(L, b.cls) as typeof p.equip;
  const rq = itemReqs(p.equip.main!);
  for (let i = 0; i < 200 && (!g.usable("main") || (p.equip.off && !g.usable("off"))); i++) { if (p.base.str < rq.str) p.base.str++; else p.base.dex++; if (b.cls === "wizard") p.base.ene--; else p.base.vit--; }
  const lv = skillLv(L);
  const mp = Math.max(1, lv - 4);
  const ultOn = !!b.ult && L >= 18;
  const ult2On = !!b.ult2 && L >= 18;
  // same point budget for every build: a build with fewer than three "full" skills (Basic, Combat, Ultimate...) puts the rest into its Utilities (the first one first)
  const nfull = 1 + (b.combat ? 1 : 0) + (b.ult ? 1 : 0) + (b.ult2 ? 1 : 0);
  const spare = Math.max(0, 3 - nfull) * (lv + mp);
  const ulv0 = Math.max(1, Math.round(lv / 3));
  const two = !!b.util2;
  const pool = Math.max(0, spare - (two ? ulv0 : 0)); // the 2nd utility's own base comes out of the shared utility pool
  const u1 = Math.min(20, ulv0 + Math.ceil(pool * (two ? 0.6 : 1)));
  const u2 = two ? Math.min(20, ulv0 + Math.floor(pool * 0.4)) : 0;
  const ump = Math.max(1, Math.round(mp / 2)) + (spare ? Math.round(spare / (two ? 4 : 2)) : 0);
  const pt = (id: string) => b.abs?.[id] ?? Math.max(1, Math.round(lv * (b.pts?.[id] ?? 1)));
  p.skills = { [b.main]: pt(b.main), [b.util]: u1, ...(two ? { [b.util2!]: u2 } : {}), ...(b.combat ? { [b.combat]: pt(b.combat) } : {}), ...(ultOn ? { [b.ult!]: pt(b.ult!) } : {}), ...(ult2On ? { [b.ult2!]: pt(b.ult2!) } : {}) };
  p.skillMods = { [b.main]: b.mainMod, ...(b.combat && b.combatMod ? { [b.combat]: b.combatMod } : {}), ...(ultOn && b.ultMod ? { [b.ult!]: b.ultMod } : {}), ...(ult2On && b.ult2Mod ? { [b.ult2!]: b.ult2Mod } : {}), ...(b.utilMod ? { [b.util]: b.utilMod } : {}), ...(two && b.util2Mod ? { [b.util2!]: b.util2Mod } : {}) };
  p.modPts = { [b.mainMod]: mp, ...(b.combat && b.combatMod ? { [b.combatMod]: mp } : {}), ...(ultOn && b.ultMod ? { [b.ultMod]: mp } : {}), ...(ult2On && b.ult2Mod ? { [b.ult2Mod]: mp } : {}), ...(b.utilMod ? { [b.utilMod]: Math.min(20, ump) } : {}), ...(two && b.util2Mod ? { [b.util2Mod]: Math.min(20, Math.round(ump * 0.7)) } : {}) };
  p.mainAtk = b.main;
  p.slots = two ? [b.combat ?? null, b.util, b.util2!] : ult2On ? [ultOn ? b.ult! : null, b.ult2!, b.util] : [b.combat ?? null, ultOn ? b.ult! : null, b.util];
  (g as any).gearDirty = true;
}

/** seconds left on this utility's buff (Infinity = no buff: a cooldown skill, press it whenever) */
function utilLeft(g: Game, id: string): number {
  const p = g.player as any;
  const W: Record<string, string> = { wiz_familiar: "fam", wiz_ward: "ward", wiz_ice_wall: "wall" };
  const B: Record<string, string> = { bzk_war_shout: "shout", bzk_iron_skin: "iron" };
  if (W[id]) return p.sb?.[W[id]] ?? 0;
  if (B[id]) return p.bz?.[B[id]] ?? 0;
  return -1;
}

function bigRoom(g: Game) {
  const r = [...g.level.rooms].sort((a, c) => c.w * c.h - a.w * a.h)[0];
  return { cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
}

export interface Live { t: number; lostPct: number; shoves: number; chillS: number; kiteS: number; walkS: number; hits: number; refills: number; deaths: number; util: number; stacks: number; wrathUp: number; dmg: Record<string, number>; casts: Record<string, number> }
/** Leap Attack as mobility: cast it to close a gap bigger than this (tiles) */
export const LEAP_GAP = 2.6;
export type LiveScn = "pack" | "champ" | "boss";
export function liveFight(L: number, b: CB, s: LiveScn, seed = 1, cap = 60): Live {
  const realRandom = Math.random;
  Math.random = seeded(seed * 733 + 29);
  try {
    const g = new Game(events, null, 31 + seed, { cls: b.cls, name: "" });
    const floor = floorFor(L);
    g.goDungeon(floor);
    setup(g, L, b);
    const p = g.player;
    p.resource = 75;
    const { cx, cy } = bigRoom(g);
    const rng = seeded(seed * 57 + 11);
    const ml = mlvlOf(floor);
    const ks = actDef(floor).monsters;
    const melee = ks.filter((k) => MONSTERS[k].behavior === "melee" || MONSTERS[k].behavior === "charger");
    const px = cx - 2.5, py = cy;
    const ms: Monster[] = [];
    const sp = (k: string, x: number, y: number) => (g as any).spawn(k, ml, x, y, 1) as Monster;
    const jit = () => ({ x: px + 5 + (rng() - 0.5) * 2.4, y: py + (rng() - 0.5) * 2.4 });
    if (s === "pack") for (let i = 0; i < 6; i++) { const q = jit(); ms.push(sp(ks[Math.floor(rng() * ks.length)], q.x, q.y)); }
    if (s === "champ") for (let i = 0; i < 3; i++) { const q = jit(); const m = sp(melee[Math.floor(rng() * melee.length)], q.x, q.y); g.makeElite(m, 1, ["strong"], ""); ms.push(m); }
    if (s === "boss") ms.push((g as any).spawnBoss(floor, px + 5, py, 1) as Monster);
    for (const m of ms) { m.state = "chase"; (m as any).homeX = m.x; (m as any).homeY = m.y; m.cd = rng() * 2; }
    g.monsters = ms; g.allies = []; g.projectiles = [];
    (g as any).graceUntil = 0;
    p.x = px; p.y = py; p.moveTarget = null;
    const d0 = g.derived();
    p.hp = d0.maxHp; p.mana = d0.maxMana;
    let lost = 0, shoves = 0, chillS = 0, kiteS = 0, hits = 0, utilN = 0;
    const orig = g.hurtPlayer.bind(g);
    g.hurtPlayer = ((src: any, d: any, roll: boolean, how: any, from: any) => { const h0 = p.hp; orig(src, d, roll, how, from); if (h0 - p.hp > 0) { lost += h0 - p.hp; hits++; } }) as typeof g.hurtPlayer;
    const om = (g as any).moveEntity.bind(g);
    (g as any).moveEntity = (e: { x: number; y: number }, dx: number, dy: number, r: number) => { if (e === p && Math.hypot(dx, dy) > 0.5) shoves++; om(e, dx, dy, r); };
    const casts: Record<string, number> = {};
    // who dealt the damage: label every playerHit by the Berserker routine that made it
    const dmgBy: Record<string, number> = {};
    let label = "other";
    const wrap = (name: string, lab: (...a: any[]) => string) => { const o = (g as any)[name]?.bind(g); if (!o) return; (g as any)[name] = (...a: any[]) => { const prev = label; label = lab(...a); try { return o(...a); } finally { label = prev; } }; };
    wrap("bzMelee", (sk: string) => sk); wrap("bzWhirlTick", () => "bzk_whirlwind"); wrap("bzLand", () => "bzk_leap"); wrap("bzQuakePulse", () => "bzk_quake"); wrap("bzChainsSpin", () => "bzk_chains"); wrap("bzStomp", () => "bzk_stomp"); wrap("bzProjHit", () => "bzk_frenzy");
    const oph = (g as any).playerHit.bind(g);
    (g as any).playerHit = (m: Monster, ...a: unknown[]) => { const h0 = Math.max(0, m.hp); const r = oph(m, ...a); dmgBy[label] = (dmgBy[label] ?? 0) + (h0 - Math.max(0, m.hp)); return r; };
    let stackSum = 0, wrathF = 0, frames = 0;
    const oc = (g as any).castSkill.bind(g);
    (g as any).castSkill = (id: string, ...a: unknown[]) => { const r = oc(id, ...a); if (r) casts[id] = (casts[id] ?? 0) + 1; return r; };
    (globalThis as any).__casts = casts;
    const kite = !!b.ranged;
    const dt = 1 / 60;
    let kiteT = 0, kx = 0, ky = 0, refills = 0, deaths = 0, walkS = 0;
    const done = (t: number) => ({ t, lostPct: (100 * lost) / d0.maxHp, shoves, chillS, kiteS, walkS, hits, refills, deaths, util: utilN, stacks: frames ? stackSum / frames : 0, wrathUp: frames ? wrathF / frames : 0, dmg: { ...dmgBy }, casts: { ...casts } });
    for (let f = 0; f * dt < cap; f++) {
      if (p.dead || p.hp <= 0) { deaths++; p.dead = false; p.hp = d0.maxHp; }
      else if (p.hp < 0.35 * d0.maxHp) { refills++; p.hp = d0.maxHp; }
      p.mana = d0.maxMana; // mana is not what we are testing (the Wizard's Basics are free; this keeps any mana cost out)
      if (p.chillT > 0) chillS += dt;
      const alive = ms.filter((m) => m.state !== "dead" && m.hp > 0);
      if (!alive.length) return done(f * dt);
      let near = alive[0], nd = 1e9;
      for (const m of alive) { const dd = Math.hypot(m.x - p.x, m.y - p.y); if (dd < nd) { nd = dd; near = m; } }
      let mx = 0, my = 0, mag = 0, attack = true;
      const threat = alive.filter((m) => m.def.behavior !== "ranged" && Math.hypot(m.x - p.x, m.y - p.y) < 1.8);
      if (kite && kiteT <= 0 && threat.length) {
        const ax = threat.reduce((a, m) => a + m.x, 0) / threat.length, ay = threat.reduce((a, m) => a + m.y, 0) / threat.length;
        const l = Math.hypot(p.x - ax, p.y - ay) || 1;
        kx = (p.x - ax) / l; ky = (p.y - ay) / l; kiteT = 0.45;
      }
      if (kiteT > 0) { kiteT -= dt; kiteS += dt; mx = kx; my = ky; mag = 1; attack = false; }
      else if (nd > (kite ? 7.5 : 5)) { walkS += dt; const l = nd || 1; mx = (near.x - p.x) / l; my = (near.y - p.y) / l; mag = 1; attack = false; }
      // v1.70: the Whirlwind seeks the nearest enemy itself (game.ts). CL_STEER=1 steers it by hand instead, for the build before that change.
      if (ENV.CL_STEER && p.action?.type === "whirl") { const l = nd || 1; mx = (near.x - p.x) / l; my = (near.y - p.y) / l; mag = 1; }
      const res0 = p.resource ?? 0;
      const ultOk = L >= 18 && nd < (kite ? 7 : 4.5);
      if (p.action?.type === "approach") walkS += dt;
      const tr = (globalThis as any).__trace as string[] | undefined;
      if (tr && f % 15 === 0) tr.push(`${(f * dt).toFixed(2)} ${p.action?.type ?? "-"}:${(p.action as any)?.skill ?? ""} r${Math.round(p.resource ?? 0)} n${alive.length} hp${Math.round(alive.reduce((a, m) => a + m.hp, 0))} d${nd.toFixed(1)} p(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
      frames++; stackSum += p.frenzy?.stacks ?? 0; if ((p as any).bz?.wrath > 0) wrathF++;
      const press = (p.slots as (string | null)[]).map((id) => {
        if (!id) return false;
        const tab = SKILL_BY_ID[id]?.tab ?? "";
        if (tab.endsWith("combat")) return attack && res0 >= (b.spendAt ?? (b.cls === "wizard" ? 50 : 40)) && (id !== "bzk_leap" || b.leap !== "move" || nd > LEAP_GAP);
        if (tab.endsWith("ultimate")) return attack && ultOk;
        const ul = utilLeft(g, id);
        const want = id === "bzk_stomp" ? nd < 3.0 : nd < 7 && (ul < 0 || ul < 1);
        if (want && !p.action) utilN++;
        return want;
      });
      g.update(dt, { mx, my, mag, attack, skills: [press[0], press[1], press[2]] });
    }
    return done(cap);
  } finally { Math.random = realRandom; }
}
export const RECOVER_S = 4;
export const DEATH_S = 30;
export const LIVE_FLOOR = { pack: 10, champ: 2, boss: 1 };

/**
 * Sustained damage per second against stationary, harmless, effectively unkillable targets (the same idea as wlBalanceSim.measure):
 * boss = this floor's boss alone; pack6 = 6 trash around her at 1.1 tiles. Seconds 3-23 count. Returns damage/s and who dealt it.
 */
export function dps(L: number, b: CB, scn: "boss" | "pack6", seed = 1, warm = 3, win = 20): { dps: number; by: Record<string, number>; ias: number; stacks: number } {
  const realRandom = Math.random;
  Math.random = seeded(seed * 733 + 29);
  try {
    const g = new Game(events, null, 31 + seed, { cls: b.cls, name: "" });
    const floor = floorFor(L);
    g.goDungeon(floor);
    setup(g, L, b);
    const p = g.player;
    p.resource = 75;
    const { cx, cy } = bigRoom(g);
    const ml = mlvlOf(floor);
    const ks = actDef(floor).monsters.filter((k) => MONSTERS[k].behavior !== "exploder");
    const rng = seeded(seed * 57 + 11);
    const sp = (k: string, x: number, y: number) => (g as any).spawn(k, ml, x, y, 1) as Monster;
    const ms: Monster[] = [];
    if (scn === "boss") ms.push((g as any).spawnBoss(floor, cx + 1.2, cy, 1) as Monster);
    else for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.4; ms.push(sp(ks[Math.floor(rng() * ks.length)], cx + Math.cos(a) * 1.1, cy + Math.sin(a) * 1.1)); }
    for (const m of ms) { m.def = { ...m.def, speed: 0, specials: undefined, shot: undefined, behavior: "melee" } as Monster["def"]; m.dmgMin = m.dmgMax = 0; m.maxHp = m.hp = 1e12; m.state = "chase"; m.fuse = -1; }
    const home = ms.map((m) => ({ x: m.x, y: m.y }));
    g.monsters = ms; g.allies = []; g.projectiles = [];
    const dmgBy: Record<string, number> = {};
    let label = "other";
    const wrap = (name: string, lab: (...a: any[]) => string) => { const o = (g as any)[name]?.bind(g); if (!o) return; (g as any)[name] = (...a: any[]) => { const prev = label; label = lab(...a); try { return o(...a); } finally { label = prev; } }; };
    wrap("bzMelee", (sk: string) => sk); wrap("bzWhirlTick", () => "bzk_whirlwind"); wrap("bzLand", () => "bzk_leap"); wrap("bzQuakePulse", () => "bzk_quake"); wrap("bzChainsSpin", () => "bzk_chains"); wrap("bzStomp", () => "bzk_stomp"); wrap("bzProjHit", () => "bzk_frenzy");
    const oph = (g as any).playerHit.bind(g);
    let counting = false;
    (g as any).playerHit = (m: Monster, ...a: unknown[]) => { const h0 = m.hp; const r = oph(m, ...a); if (counting) dmgBy[label] = (dmgBy[label] ?? 0) + (h0 - m.hp); return r; };
    const dt = 1 / 60;
    let iasSum = 0, stkSum = 0, n = 0;
    for (let f = 0; f * dt < warm + win; f++) {
      if (f * dt >= warm) counting = true;
      p.hp = 1e9; p.moveTarget = null;
      if (p.action?.type !== "leap" && p.action?.type !== "whirl") { p.x = cx; p.y = cy; }
      const alive = ms;
      let near = alive[0], nd = 1e9;
      for (const m of alive) { const dd = Math.hypot(m.x - p.x, m.y - p.y); if (dd < nd) { nd = dd; near = m; } }
      const res0 = p.resource ?? 0;
      const press = (p.slots as (string | null)[]).map((id) => {
        if (!id) return false;
        const tab = SKILL_BY_ID[id]?.tab ?? "";
        if (tab.endsWith("combat")) return res0 >= (b.spendAt ?? (b.cls === "wizard" ? 50 : 40)) && (id !== "bzk_leap" || b.leap !== "move");
        if (tab.endsWith("ultimate")) return true;
        const ul = utilLeft(g, id);
        return id === "bzk_stomp" ? nd < 3.0 : ul < 0 || ul < 1;
      });
      let wx = 0, wy = 0, wm = 0; if (ENV.CL_STEER && p.action?.type === "whirl") { const l = nd || 1; wx = (near.x - p.x) / l; wy = (near.y - p.y) / l; wm = 1; }
      g.update(dt, { mx: wx, my: wy, mag: wm, attack: true, skills: [press[0], press[1], press[2]] });
      ms.forEach((m, i) => { m.hp = 1e12; m.x = home[i].x; m.y = home[i].y; m.kx = 0; m.ky = 0; m.state = "chase"; m.fuse = -1; m.stunT = 0; m.frozenT = 0; });
      if (counting) { const dd = g.derived(); iasSum += dd.ias; stkSum += p.frenzy?.stacks ?? 0; n++; }
    }
    return { dps: Object.values(dmgBy).reduce((a, v) => a + v, 0) / win, by: dmgBy, ias: iasSum / n, stacks: stkSum / n };
  } finally { Math.random = realRandom; }
}
