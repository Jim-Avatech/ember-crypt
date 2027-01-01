// v1.76 spender vs basic sim (Dec 31 2026). Stationary, harmless, unkillable targets (the clsLiveSim.dps idea) for the
// Berserker (clsLiveSim.setup gear/points) and the Wildlance (wlSim.makeWl gear/points). Measures sustained damage per
// second over seconds 3-23 (boss alone, or 6 trash around the hero at 1.1 tiles), how much of it came from the spender,
// and the average damage of ONE spender cast and ONE basic hit (direct hits, matched by the skill's % so DoTs are apart).
import { mlvlOf, actDef } from "../src/data/acts";
import { MONSTERS } from "../src/data/monsters";
import { Game, type Monster } from "../src/game";
import { SKILL_BY_ID } from "../src/data/skills";
import * as BZ from "../src/data/berserker";
import * as WL from "../src/data/wildlance";
import { events, floorFor, seeded } from "./ec17sim";
import { setup, type CB } from "./clsLiveSim";
import { makeWl, type WlBuild } from "./wlSim";

export type SpB = { key: string; cls: "berserker"; b: CB } | { key: string; cls: "wildlance"; b: WlBuild; noSpend?: boolean };
export interface SpOut { dps: number; spendShare: number; perCast: number; perBasic: number; casts: number; basicHits: number; perFury: number; perSpHit: number; perBasicHit: number }

/** the skill each direct hit belongs to, by its +% (at this skill level) */
function pctMap(g: Game): Map<number, string> {
  const m = new Map<number, string>();
  const add = (v: number, k: string) => { if (!m.has(v)) m.set(v, k); };
  const lvOf = (k: string) => Math.max(1, (g as any).skillLevel(k) || 1);
  add(BZ.bzFrenzyDmg(lvOf("bzk_frenzy")), "bzk_frenzy"); add(BZ.bzBashDmg(lvOf("bzk_bash")), "bzk_bash"); add(BZ.bzCleaveDmg(lvOf("bzk_cleave")), "bzk_cleave");
  add(WL.jabDmg(lvOf("wl_jab")), "wl_jab"); add(WL.sweepDmg(lvOf("wl_sweep")), "wl_sweep"); add(WL.skewerDmg(lvOf("wl_skewer")), "wl_skewer");
  add(BZ.hammerDmg(lvOf("bzk_hammer")), "bzk_hammer"); add(BZ.bzLeapDmg(lvOf("bzk_leap")), "bzk_leap"); add(BZ.bzWwDmg(lvOf("bzk_whirlwind")), "bzk_whirlwind");
  add(WL.fallDmg(lvOf("wl_fall")), "wl_fall"); add(WL.novaDmg(lvOf("wl_nova")), "wl_nova"); add(WL.lanceDmg(lvOf("wl_lance")), "wl_lance"); add(WL.evisDmg(lvOf("wl_evis")), "wl_evis");
  return m;
}
const SPEND = new Set(["bzk_hammer", "bzk_leap", "bzk_whirlwind", "wl_fall", "wl_nova", "wl_lance", "wl_evis"]);
const BASIC = new Set(["bzk_frenzy", "bzk_bash", "bzk_cleave", "wl_jab", "wl_sweep", "wl_skewer"]);

export function spDps(L: number, sb: SpB, scn: "boss" | "pack6" | "spread6", seed = 1, warm = 3, win = 20): SpOut {
  const realRandom = Math.random;
  Math.random = seeded(seed * 733 + 29);
  try {
    const g = new Game(events, null, 31 + seed, { cls: sb.cls, name: "" });
    const floor = floorFor(L);
    g.goDungeon(floor);
    if (sb.cls === "berserker") setup(g, L, sb.b); else makeWl(g, L, sb.b);
    const p = g.player;
    if (sb.cls === "wildlance" && sb.noSpend) p.slots = [null, null, null];
    if (sb.cls === "berserker") p.slots = [sb.b.combat ?? null, null, sb.b.util];
    p.resource = 0;
    const r = [...g.level.rooms].sort((a, c) => c.w * c.h - a.w * a.h)[0];
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const ml = mlvlOf(floor);
    const ks = actDef(floor).monsters.filter((k) => MONSTERS[k].behavior !== "exploder");
    const rng = seeded(seed * 57 + 11);
    const ms: Monster[] = [];
    if (scn === "boss") ms.push((g as any).spawnBoss(floor, cx + 1.2, cy, 1) as Monster);
    else if (scn === "spread6") for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.4 + rng() * 0.5; const rr = 2 + 3.5 * rng(); let x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if ((g as any).blocked(x, y, 0.4)) { x = cx + Math.cos(a) * 2; y = cy + Math.sin(a) * 2; } ms.push((g as any).spawn(ks[Math.floor(rng() * ks.length)], ml, x, y, 1) as Monster); }
    else for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.4; ms.push((g as any).spawn(ks[Math.floor(rng() * ks.length)], ml, cx + Math.cos(a) * 1.1, cy + Math.sin(a) * 1.1, 1) as Monster); }
    for (const m of ms) { m.def = { ...m.def, speed: 0, specials: undefined, shot: undefined, behavior: "melee" } as Monster["def"]; m.dmgMin = m.dmgMax = 0; m.maxHp = m.hp = 1e12; m.state = "chase"; m.fuse = -1; }
    const home = ms.map((m) => ({ x: m.x, y: m.y }));
    p.x = cx; p.y = cy;
    g.monsters = ms; g.allies = []; g.projectiles = [];
    const pm = pctMap(g);
    let counting = false;
    const by: Record<string, number> = {}; const hitsBy: Record<string, number> = {}; const casts: Record<string, number> = {};
    let spent = 0;
    const oph = (g as any).playerHit.bind(g);
    (g as any).playerHit = (m: Monster, h: unknown, o: { dmgPct?: number; mult?: number }, ...a: unknown[]) => {
      const h0 = m.hp; const res = oph(m, h, o, ...a);
      if (counting) { const k = pm.get(o?.dmgPct ?? NaN) ?? "other"; by[k] = (by[k] ?? 0) + (h0 - m.hp); if (h0 > m.hp) hitsBy[k] = (hitsBy[k] ?? 0) + 1; }
      return res;
    };
    const oc = (g as any).castSkill.bind(g);
    (g as any).castSkill = (id: string, ...a: unknown[]) => { const r0 = p.resource ?? 0; const res = oc(id, ...a); if (res && counting) { casts[id] = (casts[id] ?? 0) + 1; spent += Math.max(0, r0 - (p.resource ?? 0)); } return res; };
    const dt = 1 / 60;
    let total = 0;
    const spendAt = sb.cls === "berserker" ? (sb.b.spendAt ?? 40) : sb.b.spendAt;
    for (let f = 0; f * dt < warm + win; f++) {
      if (f * dt >= warm) counting = true;
      p.hp = 1e9; p.moveTarget = null;
      if (scn !== "spread6" && p.action?.type !== "leap" && p.action?.type !== "whirl" && p.action?.type !== "zip") { p.x = cx; p.y = cy; }
      if (p.wl) { p.wl.tempo = 999; if ((sb.b as WlBuild).mark) { p.wl.mark = 999; p.wl.markId = ms[0].id; } }
      if (p.bz && sb.cls === "berserker") { (p.bz as any).shout = 999; }
      const res0 = p.resource ?? 0;
      const press = (p.slots as (string | null)[]).map((id) => { if (!id) return false; const tab = SKILL_BY_ID[id]?.tab ?? ""; return tab.endsWith("combat") ? res0 >= spendAt : false; });
      const hp0 = ms.reduce((a, m) => a + m.hp, 0);
      // spread6: walk to the nearest enemy when none is in reach (a player closing in on a scattered pack)
      let mx = 0, my = 0, mag = 0;
      if (scn === "spread6" && !p.action) { let nm = ms[0], nd = 1e9; for (const m of ms) { const dd = Math.hypot(m.x - p.x, m.y - p.y); if (dd < nd) { nd = dd; nm = m; } } if (nd > 1.25) { mx = (nm.x - p.x) / nd; my = (nm.y - p.y) / nd; mag = 1; } }
      g.update(dt, { mx, my, mag, attack: true, skills: [press[0], press[1], press[2]] });
      if (counting) total += hp0 - ms.reduce((a, m) => a + m.hp, 0);
      ms.forEach((m, i) => { m.hp = Math.max(m.hp, 1e11); m.x = home[i].x; m.y = home[i].y; m.kx = 0; m.ky = 0; m.state = "chase"; m.fuse = -1; m.stunT = 0; m.frozenT = 0; });
    }
    const spK = Object.keys(casts).filter((k) => SPEND.has(k));
    const nCast = spK.reduce((a, k) => a + casts[k], 0);
    const spDmg = Object.entries(by).filter(([k]) => SPEND.has(k)).reduce((a, [, v]) => a + v, 0);
    const spHits = spK.length ? Object.entries(hitsBy).filter(([k]) => SPEND.has(k)).reduce((a, [, v]) => a + v, 0) : 0;
    const bK = Object.keys(hitsBy).filter((k) => BASIC.has(k));
    const bHits = bK.reduce((a, k) => a + hitsBy[k], 0);
    const bDmg = bK.reduce((a, k) => a + by[k], 0);
    return { dps: total / win, spendShare: total ? spDmg / total : 0, perCast: nCast ? spDmg / nCast : 0, perBasic: bHits ? bDmg / bHits : 0, casts: nCast, basicHits: bHits, perFury: spent ? spDmg / spent : 0, perSpHit: spHits ? spDmg / spHits : 0, perBasicHit: bHits ? bDmg / bHits : 0 };
  } finally { Math.random = realRandom; }
}
