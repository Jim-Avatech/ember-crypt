// Dec 9 2026 Wildlance balance proposal sim (balance/wl-proposal, NOT shipped). Real Game loop, real formulas, the
// wlSim.ts hero (EC-17 gear re-pointed at the Wildlance). Monsters are stationary, harmless and effectively unkillable
// (life 1e12) so we read SUSTAINED damage per second, Surge gained per second and Ultimate casts over a 30 s window
// (seconds 5-35, so the bar and cooldowns reach a steady rhythm first).
//   boss   : this floor's act boss, alone                         -> single-target DPS
//   champ3 : 3 champions 1.3 tiles around her                     -> elite-pack DPS (sum over targets)
//   tight6 : 6 trash 1.1 tiles around her (chargers that reached her) -> pack DPS (sum)
//   loose6 : 6 trash 2.6 tiles around her (a pack still spread out)   -> pack DPS (sum)
import { mlvlOf } from "../src/data/acts";
import { MONSTERS } from "../src/data/monsters";
import { actDef } from "../src/data/acts";
import { Game, type Monster } from "../src/game";
import { type Item, itemReqs } from "../src/data/items";
import { armorReduction } from "../src/balance";
import { events, floorFor, seeded, skillLv } from "./ec17sim";
import { makeWl } from "./wlSim";

export type Scn = "boss" | "champ3" | "tight6" | "loose6";
export interface WB {
  key: string; name: string;
  main: string; mainMod: string;
  combat?: string; combatMod?: string; spendAt?: number;
  util: "wl_tempo" | "wl_ward" | "wl_mark"; utilMod?: string;
  ult?: string; ultMod?: string;
  elem?: "fire" | "light" | "cold" | "poison";
  /** weapon base (default: the wlSim rare glaive) and tier; shield goes in the off-hand (1H only) */
  weapon?: "glaive" | "spear" | "halberd" | "javelin"; shield?: boolean; tier?: "plain" | "rare";
}
export interface Res { dps: number; surgePerS: number; ultPerMin: number; combatPerMin: number; hp: number }

function setup(g: Game, L: number, b: WB) {
  makeWl(g, L, { name: b.name, main: b.main, mainMod: b.mainMod, combat: b.combat ?? b.main, combatMod: b.combatMod ?? b.mainMod, ult: b.ult ?? "wl_tempest", ultMod: b.ultMod, spendAt: b.spendAt ?? 40, elem: b.elem });
  const p = g.player;
  const lv = skillLv(L);
  const mp = Math.max(1, lv - 4);
  // same point budget for every build: a build that skips Combat (or the Ultimate) puts those points into its Utility
  const spare = (b.combat ? 0 : lv + mp) + (b.ult ? 0 : lv + mp);
  const ulv = Math.min(20, Math.max(1, Math.round(lv / 3)) + spare);
  const ump = Math.max(1, Math.round(mp / 2)) + Math.max(0, spare - (ulv - Math.max(1, Math.round(lv / 3))));
  p.skills = { [b.main]: lv, [b.util]: ulv, ...(b.combat ? { [b.combat]: lv } : {}), ...(b.ult && L >= 18 ? { [b.ult]: lv } : {}) };
  p.skillMods = { [b.main]: b.mainMod, ...(b.combat && b.combatMod ? { [b.combat]: b.combatMod } : {}), ...(b.ult && b.ultMod && L >= 18 ? { [b.ult]: b.ultMod } : {}), ...(b.utilMod ? { [b.util]: b.utilMod } : {}) };
  p.modPts = { [b.mainMod]: mp, ...(b.combat && b.combatMod ? { [b.combatMod]: mp } : {}), ...(b.ult && b.ultMod && L >= 18 ? { [b.ultMod]: mp } : {}), ...(b.utilMod ? { [b.utilMod]: Math.min(20, ump) } : {}) };
  p.slots = [b.combat ?? null, b.ult && L >= 18 ? b.ult : null, null];
  if (b.weapon || b.tier) gearUp(g, L, b);
}

/** weapon test gear: the SAME weapon rolls on every base (the EC-17 main sword's rolls, scaled to the level), a rare
 * or plain shield in the off-hand for the one-hander; the rest of her gear is the wlSim set. */
let uidW = 90000;
export function gearUp(g: Game, L: number, b: WB) {
  const p = g.player;
  const sc = Math.min(1, L / 85);
  const r = (v: number) => Math.max(1, Math.round(v * sc));
  const rare = (b.tier ?? "rare") === "rare";
  const wmods = rare ? [{ s: "edmg", v: r(65) }, { s: "ar", v: r(94) }, { s: "ias", v: 10 }, { s: "ll", v: 9 }] : [];
  p.equip.main = { uid: uidW++, baseId: b.weapon ?? "glaive", ilvl: L, q: rare ? "rare" : "normal", name: "Test", mods: wmods, aff: [] } as unknown as Item;
  delete p.equip.off;
  if (b.shield) p.equip.off = { uid: uidW++, baseId: "shield", ilvl: L, q: rare ? "rare" : "normal", name: "Test Shield", mods: rare ? [{ s: "edef", v: r(60) }, { s: "life", v: r(30) }, { s: "ares", v: r(15) }] : [], aff: [] } as unknown as Item;
  const rq = itemReqs(p.equip.main!);
  for (let i = 0; i < 200 && !g.usable("main"); i++) { if (p.base.str < rq.str) p.base.str++; else p.base.dex++; p.base.vit--; }
  for (let i = 0; i < 200 && p.equip.off && !g.usable("off"); i++) { p.base.str++; p.base.vit--; }
  (g as any).gearDirty = true;
}

export interface Surv { hp: number; def: number; physDR: number; ehpPhys: number; lostPctPerS: number; maxHitPct: number }
/** she stands still (Utility up, no attacks) among 3 live champions for `secs`: armor, resists and Ward are the real code */
export function survive(L: number, b: WB, seed = 1, secs = 20): Surv {
  const realRandom = Math.random;
  Math.random = seeded(seed * 577 + 3);
  try {
    const g = new Game(events, null, 21 + seed, { cls: "wildlance", name: "" });
    const floor = floorFor(L);
    g.goDungeon(floor);
    setup(g, L, b);
    const p = g.player;
    const { cx, cy } = bigRoom(g);
    const ms = spawnScn(g, floor, "champ3", cx, cy, seeded(seed * 131 + 9));
    for (const m of ms) { m.state = "chase"; (m as any).homeX = m.x; (m as any).homeY = m.y; m.cd = 0; m.maxHp = BIG; m.hp = BIG; }
    g.monsters = ms; g.allies = []; g.projectiles = [];
    (g as any).graceUntil = 0;
    const dt = 1 / 60;
    let now = 0;
    const hits: { t: number; v: number }[] = [];
    const orig = g.hurtPlayer.bind(g);
    g.hurtPlayer = ((src: any, d: any, roll: boolean, how: any, from: any) => { const b0 = p.hp; orig(src, d, roll, how, from); const lost = b0 - p.hp; if (lost > 0) hits.push({ t: now, v: lost }); }) as typeof g.hurtPlayer;
    for (let f = 0; f * dt < secs; f++) {
      now = f * dt;
      p.hp = 1e9; p.dead = false; p.poison = { t: 0, dps: 0 }; p.moveTarget = null; p.x = cx; p.y = cy;
      const w = p.wl!;
      if (b.util === "wl_tempo") w.tempo = 999;
      if (b.util === "wl_ward") w.ward = 999;
      g.update(dt, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    }
    const d = g.derived();
    const physDR = armorReduction(d.def, mlvlOf(floor));
    const tot = hits.reduce((a, h) => a + h.v, 0);
    return { hp: d.maxHp, def: d.def, physDR, ehpPhys: d.maxHp / (1 - physDR), lostPctPerS: (100 * tot) / secs / d.maxHp, maxHitPct: (100 * Math.max(0, ...hits.map((h) => h.v))) / d.maxHp };
  } finally { Math.random = realRandom; }
}

function bigRoom(g: Game) {
  const r = [...g.level.rooms].sort((a, c) => c.w * c.h - a.w * a.h)[0];
  return { cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
}

function spawnScn(g: Game, floor: number, s: Scn, cx: number, cy: number, rng: () => number): Monster[] {
  const ml = mlvlOf(floor);
  const ks = actDef(floor).monsters.filter((k) => MONSTERS[k].behavior !== "exploder");
  const melee = ks.filter((k) => MONSTERS[k].behavior === "melee" || MONSTERS[k].behavior === "charger");
  const sp = (k: string, x: number, y: number) => (g as any).spawn(k, ml, x, y, 1) as Monster;
  const ring = (i: number, n: number, r: number) => ({ x: cx + Math.cos((i / n) * 6.283 + 0.4) * r, y: cy + Math.sin((i / n) * 6.283 + 0.4) * r });
  const out: Monster[] = [];
  if (s === "boss") out.push((g as any).spawnBoss(floor, cx + 1.2, cy, 1) as Monster);
  if (s === "champ3") for (let i = 0; i < 3; i++) { const q = ring(i, 3, 1.3); const m = sp(melee[Math.floor(rng() * melee.length)], q.x, q.y); g.makeElite(m, 1, ["strong"], ""); out.push(m); }
  if (s === "tight6" || s === "loose6") for (let i = 0; i < 6; i++) { const q = ring(i, 6, s === "tight6" ? 1.1 : 2.6); out.push(sp(ks[Math.floor(rng() * ks.length)], q.x, q.y)); }
  return out;
}

const BIG = 1e12;
export function measure(L: number, b: WB, s: Scn, seed = 1, warm = 5, win = 30): Res {
  const realRandom = Math.random;
  Math.random = seeded(seed * 977 + 13);
  try {
    const g = new Game(events, null, 11 + seed, { cls: "wildlance", name: "" });
    const floor = floorFor(L);
    g.goDungeon(floor);
    setup(g, L, b);
    const p = g.player;
    const { cx, cy } = bigRoom(g);
    const ms = spawnScn(g, floor, s, cx, cy, seeded(seed * 31 + 5));
    let realHp = 0;
    for (const m of ms) {
      realHp += m.maxHp;
      m.def = { ...m.def, speed: 0, specials: undefined, shot: undefined, behavior: "melee" } as Monster["def"];
      m.dmgMin = 0; m.dmgMax = 0; m.state = "chase"; m.fuse = -1;
      m.maxHp = BIG; m.hp = BIG;
    }
    const home = ms.map((m) => ({ x: m.x, y: m.y }));
    g.monsters = ms; g.allies = []; g.projectiles = [];
    p.x = cx; p.y = cy; p.moveTarget = null;
    const dt = 1 / 60;
    let hp0 = 0, gain = 0, ults = 0, combats = 0;
    let lastCd = 0;
    const frames = Math.round((warm + win) / dt);
    for (let f = 0; f < frames; f++) {
      const t = f * dt;
      if (Math.abs(t - warm) < dt / 2) hp0 = ms.reduce((x, m) => x + m.hp, 0);
      const counting = t >= warm;
      p.hp = 1e9; // she may walk in (melee basics); monsters stay put
      const w = p.wl!;
      if (b.util === "wl_tempo") w.tempo = 999;
      if (b.util === "wl_ward") w.ward = 999;
      if (b.util === "wl_mark") { const big = [...ms].sort((a, c) => (c.elite ?? 0) - (a.elite ?? 0))[0]; if (big) { w.mark = 999; w.markId = big.id; } }
      const res0 = p.resource ?? 0;
      const want = b.combat ? res0 >= (b.spendAt ?? 40) : false;
      g.update(dt, { mx: 0, my: 0, mag: 0, attack: true, skills: [want, !!b.ult && L >= 18, false] });
      const res1 = p.resource ?? 0;
      if (counting) {
        if (res1 > res0) gain += res1 - res0;
        if (res1 < res0 - 1) combats++;
        const cd = Math.max(0, ...Object.values((g as any).sorcCd ?? {}).map(Number));
        if (cd > lastCd + 1) ults++;
      }
      lastCd = Math.max(0, ...Object.values((g as any).sorcCd ?? {}).map(Number));
      ms.forEach((m, i) => { m.x = home[i].x; m.y = home[i].y; m.kx = 0; m.ky = 0; m.state = "chase"; m.fuse = -1; m.stunT = 0; m.frozenT = 0; });
    }
    const hp1 = ms.reduce((x, m) => x + m.hp, 0);
    return { dps: (hp0 - hp1) / win, surgePerS: gain / win, ultPerMin: (ults * 60) / win, combatPerMin: (combats * 60) / win, hp: realHp };
  } finally { Math.random = realRandom; }
}

/** a floor's damage-to-deal split (share of the floor's monster life): trash packs, champion packs, the boss */
export const FLOOR_MIX = { trash: 0.6, champ: 0.25, boss: 0.15 };
/** time to clear one unit of floor life (lower is better); power = 1 / time */
export function floorPower(r: Record<Scn, Res>): number {
  const pack = (r.tight6.dps + r.loose6.dps) / 2;
  const t = FLOOR_MIX.trash / pack + FLOOR_MIX.champ / r.champ3.dps + FLOOR_MIX.boss / r.boss.dps;
  return 1 / t;
}


/** real kill time (finite life): she starts with `surge0` Surge (carried in from the last pack) and her Ultimate ready */
export function killT(L: number, b: WB, s: Scn, seed = 1, surge0 = 75, cap = 120): number {
  const realRandom = Math.random;
  Math.random = seeded(seed * 977 + 13);
  try {
    const g = new Game(events, null, 11 + seed, { cls: "wildlance", name: "" });
    const floor = floorFor(L);
    g.goDungeon(floor);
    setup(g, L, b);
    const p = g.player;
    p.resource = surge0;
    const { cx, cy } = bigRoom(g);
    const ms = spawnScn(g, floor, s, cx, cy, seeded(seed * 31 + 5));
    for (const m of ms) { m.def = { ...m.def, speed: 0, specials: undefined, shot: undefined, behavior: "melee" } as Monster["def"]; m.dmgMin = 0; m.dmgMax = 0; m.state = "chase"; m.fuse = -1; }
    const home = ms.map((m) => ({ x: m.x, y: m.y }));
    g.monsters = ms; g.allies = []; g.projectiles = [];
    p.x = cx; p.y = cy; p.moveTarget = null;
    const dt = 1 / 60;
    for (let f = 0; f * dt < cap; f++) {
      p.hp = 1e9; // she may walk in (melee basics); monsters stay put
      const w = p.wl!;
      if (b.util === "wl_tempo") w.tempo = 999;
      if (b.util === "wl_ward") w.ward = 999;
      if (b.util === "wl_mark") { const big = ms.filter((m) => m.state !== "dead" && m.hp > 0).sort((a, c) => c.maxHp - a.maxHp)[0]; if (big) { w.mark = 999; w.markId = big.id; } }
      const res0 = p.resource ?? 0;
      g.update(dt, { mx: 0, my: 0, mag: 0, attack: true, skills: [b.combat ? res0 >= (b.spendAt ?? 40) : false, !!b.ult && L >= 18, false] });
      ms.forEach((m, i) => { if (m.state !== "dead") { m.x = home[i].x; m.y = home[i].y; m.kx = 0; m.ky = 0; m.state = "chase"; m.fuse = -1; m.stunT = 0; m.frozenT = 0; } });
      if (ms.every((m) => m.state === "dead" || m.hp <= 0)) return (f + 1) * dt;
    }
    return cap;
  } finally { Math.random = realRandom; }
}
/** seconds of fighting per floor: 8 trash packs (half bunched, half spread), 2 champion packs, the boss */
export const FLOOR = { trash: 8, champ: 2, boss: 1 };
export const floorSecs = (t: Record<Scn, number>) => FLOOR.trash * (t.tight6 + t.loose6) / 2 + FLOOR.champ * t.champ3 + FLOOR.boss * t.boss;
