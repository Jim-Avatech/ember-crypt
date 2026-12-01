// v1.15: Amazon javelin skills (poison and lightning lines) measured through the real game loop (Game.update with the skill
// held in slot 1). Same method as furySim.ts (real monsters of the hero's level, standing still and harmless, huge life),
// for any javelin skill, any hero level, any skill level (clamped to the D2 cap) and pack size 1-5.
import { MAX_FLOOR, mlvlOf } from "../src/data/acts";
import { makeItem } from "../src/data/items";
import { SKILL_BY_ID, skillCap } from "../src/data/skills";
import { Game, type GameEvents, type Monster } from "../src/game";
import { packLine } from "./furySim";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const press = { mx: 0, my: 0, mag: 0, attack: false, skills: [true, false, false] };
export type JavSkill = "poison_javelin" | "plague_javelin" | "lightning_bolt" | "charged_strike" | "lightning_strike" | "lightning_fury";
const MELEE = new Set<string>(["charged_strike", "lightning_strike"]);

export interface JavRun { dps: number; perCast: number; casts: number; skillLevel: number }
export function javSim(skill: JavSkill, hero: number, want: number, pack: number, seconds = 30, seed = 11, walk = false, pierce = 0): JavRun {
  const g = new Game(events, null, seed, { cls: "amazon", name: "" });
  const p = g.player;
  const lvl = Math.min(want, skillCap(hero, SKILL_BY_ID[skill].reqLvl));
  let floor = 1;
  while (floor < Math.min(MAX_FLOOR, 80) && mlvlOf(floor) < hero) floor++;
  p.level = hero;
  p.base.dex = 40 + hero * 3;
  p.base.str = 30 + hero * 2;
  p.equip = { main: makeItem("javelin", hero) };
  g.goDungeon(floor);
  p.skills = { [skill]: lvl, ...(pierce ? { pierce } : {}) }; // pierce: levels of the Pierce passive (hard points or +skills)
  p.slots = [skill, "", ""];
  const proto = g.monsters.find((m) => m.def.rank === "normal" && !m.elite)!;
  const reach = MELEE.has(skill) ? 1.5 : 5;
  const walkDist = walk ? 8 : reach;
  const { px, py, cx, cy } = packLine(g.level, walkDist);
  const spots = [{ x: cx, y: cy }, ...Array.from({ length: 4 }, (_, i) => ({ x: cx + Math.cos(i * 1.57 + 0.4), y: cy + Math.sin(i * 1.57 + 0.4) }))];
  const ms: Monster[] = spots.slice(0, pack).map((s, i) => {
    const m = { ...proto, id: 9e6 + i, fuse: -1, x: s.x, y: s.y, state: "chase", hp: 1e9, maxHp: 1e9, kx: 0, ky: 0, frozenT: 0, chillT: 0, stunT: 0 } as Monster;
    m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0 } as Monster["def"];
    return m;
  });
  g.monsters = ms;
  g.allies = [];
  g.projectiles = [];
  g.patches = [];
  let casts = 0;
  const push = g.hitLog.push.bind(g.hitLog);
  g.hitLog.push = (...a) => { casts++; return push(...a); };
  // walk: the pack starts 8 tiles away and walks at the player at its real speed; when it reaches melee range it starts over
  const startOf = (i: number) => ({ x: px + walkDist + (spots[i].x - cx), y: py + (spots[i].y - cy) });
  const WALK = 2.4; // tiles per second, a typical normal monster
  if (walk) ms.forEach((m, i) => { const s0 = startOf(i); m.x = s0.x; m.y = s0.y; });
  const dt = 1 / 60;
  const frames = Math.round(seconds / dt);
  let taken = 0;
  for (let f = 0; f < frames; f++) {
    p.x = px; p.y = py; p.mana = 999; p.hp = 1e6; p.moveTarget = null;
    p.equip.main!.qty = 1e6;
    const before = ms.map((m) => m.hp);
    g.update(dt, press);
    taken += ms.reduce((a, m, i) => a + (before[i] - m.hp > 1e6 ? 0 : before[i] - m.hp), 0); // a monster the sim itself lost (hp reset) is not damage
    ms.forEach((m, i) => {
      m.kx = 0; m.ky = 0; m.state = "chase"; m.fuse = -1; m.hp = 1e9;
      if (!walk) { m.x = spots[i].x; m.y = spots[i].y; return; }
      const d = Math.hypot(px - m.x, py - m.y);
      if (d < 1.4) { const s0 = startOf(i); m.x = s0.x; m.y = s0.y; return; }
      m.x += ((px - m.x) / d) * WALK * dt;
      m.y += ((py - m.y) / d) * WALK * dt;
    });
  }
  // let the DoT of the last casts finish (counted too)
  for (let f = 0; f < 5 * 60; f++) {
    p.mana = 999; p.hp = 1e6; press.skills[0] = false;
    const before = ms.map((m) => m.hp);
    g.update(dt, press);
    taken += ms.reduce((a, m, i) => a + (before[i] - m.hp > 1e6 ? 0 : before[i] - m.hp), 0); // a monster the sim itself lost (hp reset) is not damage
    ms.forEach((m, i) => { if (!walk) { m.x = spots[i].x; m.y = spots[i].y; } m.hp = 1e9; });
  }
  press.skills[0] = true;
  return { dps: taken / seconds, perCast: casts ? taken / casts : 0, casts, skillLevel: lvl };
}
