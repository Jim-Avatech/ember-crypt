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
import { REAL, events, floorFor, fromSnap, seeded, skillLv } from "./ec17sim";

export type Cls = "wizard" | "berserker";
export interface CB {
  key: string; name: string; cls: Cls;
  main: string; mainMod: string;
  combat?: string; combatMod?: string; spendAt?: number;
  util: string; utilMod?: string;
  ult?: string; ultMod?: string;
  /** stand off and step back from melee (casters, throwers) */
  ranged?: boolean;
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
  return out;
}

function setup(g: Game, L: number, b: CB) {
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
  const spare = (b.combat ? 0 : lv + mp) + (b.ult ? 0 : lv + mp);
  const ulv0 = Math.max(1, Math.round(lv / 3));
  const ulv = Math.min(20, ulv0 + spare);
  const ump = Math.max(1, Math.round(mp / 2)) + Math.max(0, spare - (ulv - ulv0));
  const ultOn = !!b.ult && L >= 18;
  p.skills = { [b.main]: lv, [b.util]: ulv, ...(b.combat ? { [b.combat]: lv } : {}), ...(ultOn ? { [b.ult!]: lv } : {}) };
  p.skillMods = { [b.main]: b.mainMod, ...(b.combat && b.combatMod ? { [b.combat]: b.combatMod } : {}), ...(ultOn && b.ultMod ? { [b.ult!]: b.ultMod } : {}), ...(b.utilMod ? { [b.util]: b.utilMod } : {}) };
  p.modPts = { [b.mainMod]: mp, ...(b.combat && b.combatMod ? { [b.combatMod]: mp } : {}), ...(ultOn && b.ultMod ? { [b.ultMod]: mp } : {}), ...(b.utilMod ? { [b.utilMod]: Math.min(20, ump) } : {}) };
  p.mainAtk = b.main;
  p.slots = [b.combat ?? null, ultOn ? b.ult! : null, b.util];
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

export interface Live { t: number; lostPct: number; shoves: number; chillS: number; kiteS: number; walkS: number; hits: number; refills: number; deaths: number; util: number }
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
    const oc = (g as any).castSkill.bind(g);
    (g as any).castSkill = (id: string, ...a: unknown[]) => { const r = oc(id, ...a); if (r) casts[id] = (casts[id] ?? 0) + 1; return r; };
    (globalThis as any).__casts = casts;
    const kite = !!b.ranged;
    const dt = 1 / 60;
    let kiteT = 0, kx = 0, ky = 0, refills = 0, deaths = 0, walkS = 0;
    const done = (t: number) => ({ t, lostPct: (100 * lost) / d0.maxHp, shoves, chillS, kiteS, walkS, hits, refills, deaths, util: utilN });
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
      // a spinning Whirlwind is steered with the stick into the nearest enemy (it goes where the stick points)
      if (p.action?.type === "whirl") { const l = nd || 1; mx = (near.x - p.x) / l; my = (near.y - p.y) / l; mag = 1; }
      const res0 = p.resource ?? 0;
      const ultOk = !!b.ult && L >= 18 && nd < (kite ? 7 : 4.5);
      if (p.action?.type === "approach") walkS += dt;
      const tr = (globalThis as any).__trace as string[] | undefined;
      if (tr && f % 15 === 0) tr.push(`${(f * dt).toFixed(2)} ${p.action?.type ?? "-"}:${(p.action as any)?.skill ?? ""} r${Math.round(p.resource ?? 0)} n${alive.length} hp${Math.round(alive.reduce((a, m) => a + m.hp, 0))} d${nd.toFixed(1)} p(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
      const ul = utilLeft(g, b.util);
      const wantUtil = nd < 7 && (ul < 0 || ul < 1);
      if (wantUtil && !p.action) utilN++;
      g.update(dt, { mx, my, mag, attack, skills: [attack && !!b.combat && res0 >= (b.spendAt ?? (b.cls === "wizard" ? 50 : 40)), attack && ultOk, wantUtil] });
    }
    return done(cap);
  } finally { Math.random = realRandom; }
}
export const RECOVER_S = 4;
export const DEATH_S = 30;
export const LIVE_FLOOR = { pack: 10, champ: 2, boss: 1 };
