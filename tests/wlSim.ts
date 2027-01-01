// v1.58 Wildlance durability sim (EC-17 rules): the EC-17 hero's real level-99 gear (rolls scaled down at lower levels),
// re-pointed at the Wildlance (a rare glaive in place of the two swords, her +skills), fighting the same stationary
// harmless monsters. An AoE build (Full Sweep + Mega Slam + Tempest) and a single-target build (Third Beat Jab +
// Skybreak Spearfall + Mark + Skypiercer). Spend-alls fire when the bar reaches `spendAt` (a player waits to fill it).
import { type Item, type Mod, itemReqs } from "../src/data/items";
import { Game, type Monster } from "../src/game";
import { packLine } from "./furySim";
import { REAL, buildMonsters, events, floorFor, fromSnap, seeded, skillLv, type Scen } from "./ec17sim";

export interface WlBuild { name: string; main: string; mainMod: string; combat: string; combatMod: string; ult: string; ultMod?: string; mark?: boolean; spendAt: number; elem?: "fire" | "light" | "cold" | "poison" }
export const WL_AOE: WlBuild = { name: "AoE: Full Sweep + Mega Slam + Tempest", main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_nova", combatMod: "wl_nova_mega", ult: "wl_tempest", ultMod: "wl_tempest_barrage", spendAt: 120 };
/** v1.77: the spread-pack Eviscerate build (Full Sweep + Bloodrush Eviscerate + Tempest) */
export const WL_EVIS: WlBuild = { name: "Evis: Full Sweep + Bloodrush Eviscerate + Tempest", main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_evis", combatMod: "wl_evis_blood", ult: "wl_tempest", ultMod: "wl_tempest_barrage", spendAt: 120 };
export const WL_ST: WlBuild = { name: "ST: Third Beat + Skybreak + Mark + Skypiercer", main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_fall", combatMod: "wl_fall_sky", ult: "wl_sky", ultMod: "wl_sky_shatter", mark: true, spendAt: 120 };

function gear(L: number): Record<string, Item> {
  const out: Record<string, Item> = {};
  for (const [k, v] of Object.entries(REAL)) {
    if (k === "off") continue;
    const it = fromSnap(v);
    it.mods = it.mods!.map((m) => (m.s === "clsk" ? { ...m, sk: "wildlance" } : m.s === "tabsk" ? { ...m, sk: "lutility" } : m)) as Mod[];
    if (k === "main") {
      // the two swords' damage in one two-hander: a rare glaive with the main sword's rolls plus the off-hand's
      it.baseId = "glaive";
      it.mods = [...it.mods, { s: "ias", v: 20 }, { s: "edmg", v: 40 }] as Mod[];
    }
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

export function makeWl(g: Game, L: number, b: WlBuild) {
  const p = g.player;
  p.level = L;
  const pts = 5 * (L - 1);
  p.base = L === 99 ? { str: 170, dex: 140, vit: 255, ene: 10 } : { str: 25 + Math.round(0.3 * pts), dex: 25 + Math.round(0.22 * pts), vit: 20 + Math.round(0.46 * pts), ene: 10 };
  p.equip = gear(L) as typeof p.equip;
  const rq = itemReqs(p.equip.main!);
  for (let i = 0; i < 120 && !g.usable("main"); i++) {
    if (p.base.str < rq.str) p.base.str++;
    else p.base.dex++;
    p.base.vit--;
  }
  const lv = skillLv(L);
  p.skills = { [b.main]: lv, [b.combat]: lv, wl_tempo: Math.max(1, Math.round(lv / 3)), ...(L >= 18 ? { [b.ult]: lv } : {}), ...(b.mark ? { wl_mark: Math.max(1, Math.round(lv / 3)) } : {}) };
  p.skillMods = { [b.main]: b.mainMod, [b.combat]: b.combatMod, ...(b.ultMod && L >= 18 ? { [b.ult]: b.ultMod } : {}) };
  const mp = Math.max(1, lv - 4);
  p.modPts = { [b.mainMod]: mp, [b.combatMod]: mp, ...(b.ultMod && L >= 18 ? { [b.ultMod]: mp } : {}) };
  p.mainAtk = b.main;
  p.slots = [b.combat, L >= 18 ? b.ult : null, null];
  p.wl = { elem: b.elem ?? "fire", beat: 0, ward: 0, tempo: 0, mark: 0, markId: -1, conv: 0, convMul: 1 };
}

export function wlKillTime(L: number, b: WlBuild, scen: Scen, seed = 1, cap = 180, floorO?: number): number {
  // Pin Math.random too (Tempest strike spots use it) so the sim is repeatable.
  const realRandom = Math.random;
  Math.random = seeded(seed * 977 + 13);
  try { return wlKillTimeInner(L, b, scen, seed, cap, floorO); } finally { Math.random = realRandom; }
}

function wlKillTimeInner(L: number, b: WlBuild, scen: Scen, seed: number, cap: number, floorO?: number): number {
  const g = new Game(events, null, 11 + seed, { cls: "wildlance", name: "" });
  const floor = floorO ?? floorFor(L);
  g.goDungeon(floor);
  makeWl(g, L, b);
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
  for (let f = 0; f * dt < cap; f++) {
    p.hp = 1e9; p.moveTarget = null; if (p.action?.type !== "zip") { p.x = cx; p.y = cy; } // v1.77: Eviscerate zips and comes back
    const w = p.wl!;
    w.tempo = 999;
    if (b.mark) {
      const big = ms.filter((m) => m.state !== "dead").sort((a, c) => c.maxHp - a.maxHp)[0];
      if (big) { w.mark = 999; w.markId = big.id; }
    }
    const res = p.resource ?? 0;
    const input = { mx: 0, my: 0, mag: 0, attack: true, skills: [res >= b.spendAt, L >= 18, false] };
    g.update(dt, input);
    ms.forEach((m, i) => { if (m.state !== "dead") { m.x = home[i].x; m.y = home[i].y; m.kx = 0; m.ky = 0; m.state = "chase"; m.fuse = -1; m.stunT = 0; m.frozenT = 0; } });
    if (ms.every((m) => m.state === "dead" || m.hp <= 0)) return (f + 1) * dt;
  }
  return cap;
}
