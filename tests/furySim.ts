// v1.4: Lightning Fury vs Lightning Strike DPS, measured through the real game loop (Game.update with the skill held
// in slot 1): an Amazon with the same javelin, same level and attributes, against a pack of 1-5 real monsters of her
// level (their real defense and level, so misses count), standing still and harmless. DPS = life taken / game time.
import { mlvlOf } from "../src/data/acts";
import { makeItem } from "../src/data/items";
import { MAX_FLOOR } from "../src/data/acts";
import { Game, type GameEvents, type Monster } from "../src/game";
import { isFloor, type Level } from "../src/map";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const press = { mx: 0, my: 0, mag: 0, attack: false, skills: [true, false, false] };

/** v1.26: a clear horizontal line on the floor so the caster and pack aren't standing in a wall. */
export function packLine(level: Level, dist: number): { px: number; py: number; cx: number; cy: number } {
  const rooms = [...level.rooms].sort((a, b) => b.w * b.h - a.w * a.h);
  for (const r of rooms) {
    const cy = r.cy + 0.5;
    const maxX = r.x + r.w - 2;
    const minX = r.x + 1;
    if (maxX - minX < dist) continue;
    for (let x = minX; x + dist <= maxX; x++) {
      const px = x + 0.5;
      const cx = px + dist;
      if (isFloor(level, Math.floor(px), Math.floor(cy)) && isFloor(level, Math.floor(cx), Math.floor(cy))) return { px, py: cy, cx, cy };
    }
  }
  for (let y = 2; y < level.h - 2; y++) {
    let run = 0;
    for (let x = 1; x < level.w - 1; x++) {
      if (!isFloor(level, x, y)) { run = 0; continue; }
      run++;
      if (run > dist + 1) {
        const px = x - dist + 0.5;
        return { px, py: y + 0.5, cx: px + dist, cy: y + 0.5 };
      }
    }
  }
  const r = rooms[0] ?? level.start;
  return { px: r.cx - 0.5, py: r.cy + 0.5, cx: r.cx + 0.5, cy: r.cy + 0.5 };
}


export const SIM_LEVELS = [1, 5, 10, 20];
export const SIM_PACKS = [1, 3, 5];
/** Character level used with each skill level: Strike and Fury unlock at 30. */
export const charLevelFor = (skill: number) => 29 + skill + Math.floor(skill / 2);

export function simDps(skill: "lightning_strike" | "lightning_fury", lvl: number, pack: number, seconds = 40): number {
  const g = new Game(events, null, 11, { cls: "amazon", name: "" });
  const p = g.player;
  const cl = charLevelFor(lvl);
  let floor = 1;
  // v1.8: stay within Acts I-IV (the v1.4 balance was set there; Act V monsters would change the comparison)
  while (floor < Math.min(MAX_FLOOR, 80) && mlvlOf(floor) < cl) floor++;
  p.level = cl;
  p.base.dex = 40 + cl * 3;
  p.base.str = 30 + cl * 2;
  p.equip = { main: makeItem("javelin", cl) };
  g.goDungeon(floor);
  p.skills = { [skill]: lvl };
  p.slots = [skill, "", ""];
  const proto = g.monsters.find((m) => m.def.rank === "normal" && !m.elite)!;
  const reach = skill === "lightning_strike" ? 1.5 : 5;
  const { px, py, cx, cy } = packLine(g.level, reach);
  // a tight pack: one in front, the rest in a ring 1 tile around it
  const spots = [{ x: cx, y: cy }, ...Array.from({ length: 4 }, (_, i) => ({ x: cx + Math.cos(i * 1.57 + 0.4), y: cy + Math.sin(i * 1.57 + 0.4) }))];
  const ms: Monster[] = spots.slice(0, pack).map((s, i) => {
    const m = { ...proto, id: 9e6 + i, fuse: -1, x: s.x, y: s.y, state: "chase", hp: 1e9, maxHp: 1e9, kx: 0, ky: 0, frozenT: 0, chillT: 0, stunT: 0 } as Monster;
    m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0 } as Monster["def"];
    return m;
  });
  g.monsters = ms;
  g.allies = [];
  g.projectiles = [];
  // Strike from melee reach, Fury from 5 tiles away (both facing the pack from the west)
  const dt = 1 / 60;
  const frames = Math.round(seconds / dt);
  let taken = 0;
  for (let f = 0; f < frames; f++) {
    p.x = px; p.y = py; p.mana = 999; p.hp = 1e6; p.moveTarget = null;
    p.equip.main!.qty = 150;
    const before = ms.reduce((a, m) => a + m.hp, 0);
    g.update(dt, press);
    taken += before - ms.reduce((a, m) => a + m.hp, 0);
    ms.forEach((m, i) => { m.x = spots[i].x; m.y = spots[i].y; m.kx = 0; m.ky = 0; m.state = "chase"; m.fuse = -1; m.hp = 1e9; });
  }
  return taken / seconds;
}
