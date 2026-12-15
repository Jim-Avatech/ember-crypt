import { actOf, isSanctum, isTower } from "./data/acts";
import { Rng } from "./rng";

export const MAP_W = 60;
export const MAP_H = 60;

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface Decal {
  x: number;
  y: number;
  kind: "bones" | "crack" | "skull" | "blood";
  rot: number;
}

export interface Torch {
  /** wall tile */
  x: number;
  y: number;
}

export type PropKind = "tree" | "tent" | "campfire" | "crate" | "barrel" | "stump" | "chest";

export interface Prop {
  kind: PropKind;
  /** tile of the prop's anchor (front-most tile for big props) */
  x: number;
  y: number;
  /** footprint size in tiles */
  w: number;
  h: number;
  v: number;
}

export interface Level {
  kind: "dungeon" | "town";
  w: number;
  h: number;
  /** 1 = solid tile drawn by a prop, not as a wall */
  solidKind: Uint8Array;
  props: Prop[];
  waypoint: { x: number; y: number };
  vendor: { x: number; y: number } | null;
  /** camp stash chest (town only) */
  stash: { x: number; y: number } | null;
  /** v1.4: Brann the Runesmith, the crafter (town only) */
  crafter?: { x: number; y: number } | null;
  /** v1.71: the Horadric Cube (town only), a solid tile drawn like an NPC */
  cube?: { x: number; y: number } | null;
  spawn: { x: number; y: number };
  /** 1 = floor, 0 = solid */
  tiles: Uint8Array;
  /** per-tile floor art: dungeon 0..3, town grass 0..3, dirt 4..6 */
  variant: Uint8Array;
  explored: Uint8Array;
  rooms: Room[];
  /** v1.26: cluster is the original rooms-and-tunnels layout; open is wider halls; linear is a chain of rooms */
  style?: MapStyle;
  start: Room;
  bossRoom: Room;
  decals: Decal[];
  torches: Torch[];
}

/** v1.71: the Horadric Cube's tile in Ember Camp (east of the stash chest at 14,17; the spawn is 19.5,17.5) */
export const CUBE_AT = { x: 17, y: 16 };

export function idx(x: number, y: number) {
  return y * MAP_W + x;
}

export function isFloor(level: Level, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= level.w || y >= level.h) return false;
  return level.tiles[idx(x, y)] === 1;
}

/** v1.1: corridor width in tiles (was 2), so packs and bosses don't jam them */
export const CORRIDOR_W = 3;

/** v1.13: tile centre of (tx, ty) as a point. */
const centre = (tx: number, ty: number) => ({ x: tx + 0.5, y: ty + 0.5 });
const roomy = (level: Level, tx: number, ty: number) => {
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (!isFloor(level, tx + ox, ty + oy)) return false;
  return true;
};
/**
 * v1.13: where the down stairs of a level stand (they open when its boss dies): two tiles below its centre. Always a
 * walkable tile centre, and the same every time for the same layout, so a return staircase from the level below can
 * put you exactly there even when the level has been regenerated and the stairs have not opened yet.
 */
export function exitStairs(level: Level): { x: number; y: number } {
  const r = level.bossRoom;
  const first = { x: r.cx + 0.5, y: r.cy + 2.5 };
  if (isFloor(level, Math.floor(first.x), Math.floor(first.y))) return first;
  for (const [ox, oy] of [[0, 1], [0, 0], [1, 2], [-1, 2], [0, 3], [2, 0], [-2, 0], [0, -1], [0, -2]]) {
    if (isFloor(level, r.cx + ox, r.cy + oy)) return centre(r.cx + ox, r.cy + oy);
  }
  return centre(r.cx, r.cy);
}
const entranceMemo = new WeakMap<Level, { x: number; y: number }>();
/**
 * v1.13: where the return (up) staircase of a dungeon level stands: in the entrance room, about 3 tiles from where you
 * arrive (never on you, never on the waypoint stone), on open floor. Pure function of the layout.
 */
export function entranceStairs(level: Level): { x: number; y: number } {
  const memo = entranceMemo.get(level);
  if (memo) return memo;
  const sp = level.spawn;
  const wp = level.waypoint;
  const pick = (x0: number, y0: number, x1: number, y1: number, strict: boolean) => {
    let best: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    for (let ty = y0; ty < y1; ty++)
      for (let tx = x0; tx < x1; tx++) {
        if (!isFloor(level, tx, ty) || (strict && !roomy(level, tx, ty))) continue;
        const c = centre(tx, ty);
        const ds = Math.hypot(c.x - sp.x, c.y - sp.y);
        if (ds < (strict ? 2.2 : 1.8) || Math.hypot(c.x - wp.x, c.y - wp.y) < (strict ? 2.2 : 1.8)) continue;
        const score = Math.abs(ds - 3) + (ty * level.w + tx) * 1e-7;
        if (score < bestScore) {
          bestScore = score;
          best = c;
        }
      }
    return best;
  };
  const r = level.start;
  const out = pick(r.x, r.y, r.x + r.w, r.y + r.h, true) ?? pick(0, 0, level.w, level.h, true) ?? pick(0, 0, level.w, level.h, false) ?? { x: sp.x, y: sp.y };
  entranceMemo.set(level, out);
  return out;
}


/** v1.26 layout styles: the familiar rooms-and-tunnels cluster, more open halls, or a linear chain of rooms. */
export type MapStyle = "cluster" | "open" | "linear";

/**
 * v1.26: pick a layout from the floor. Act I stays mostly the original cluster; Acts II and III open up more;
 * later acts mix the three; the Endless Tower is linear (less backtracking). Deterministic for a given floor and rng.
 */
export function layoutStyleFor(floor: number, rng: Pick<Rng, "next">): MapStyle {
  if (isTower(floor)) return "linear";
  if (isSanctum(floor)) return "open";
  const act = actOf(floor);
  // Act I stays the original rooms-and-tunnels cluster (the first act stays familiar).
  if (act <= 1) return "cluster";
  const r = rng.next();
  if (act === 2 || act === 3) {
    if (r < 0.55) return "open";
    if (r < 0.8) return "cluster";
    return "linear";
  }
  if (r < 1 / 3) return "open";
  if (r < 2 / 3) return "cluster";
  return "linear";
}

const roomOf = (x: number, y: number, w: number, h: number): Room => ({
  x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2),
});

const overlaps = (rooms: Room[], x: number, y: number, w: number, h: number, gap = 3) =>
  rooms.some((r) => x < r.x + r.w + gap && x + w + gap > r.x && y < r.y + r.h + gap && y + h + gap > r.y);

function fillRooms(tiles: Uint8Array, rooms: Room[]) {
  for (const r of rooms) {
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) tiles[idx(xx, yy)] = 1;
  }
}

/** Carve a width×width (default 3, same as CORRIDOR_W) block of floor around a point. */
function carveAt(tiles: Uint8Array, x: number, y: number, width = CORRIDOR_W) {
  for (let dy = -1; dy < width - 1; dy++)
    for (let dx = -1; dx < width - 1; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx > 0 && yy > 0 && xx < MAP_W - 1 && yy < MAP_H - 1) tiles[idx(xx, yy)] = 1;
    }
}

function connectL(tiles: Uint8Array, ax: number, ay: number, bx: number, by: number, horizFirst: boolean, width = CORRIDOR_W) {
  let x = ax;
  let y = ay;
  const stepX = () => {
    while (x !== bx) {
      carveAt(tiles, x, y, width);
      x += Math.sign(bx - x);
    }
  };
  const stepY = () => {
    while (y !== by) {
      carveAt(tiles, x, y, width);
      y += Math.sign(by - y);
    }
  };
  if (horizFirst) {
    stepX();
    stepY();
  } else {
    stepY();
    stepX();
  }
  carveAt(tiles, x, y, width);
}

function finishDungeon(rng: Rng, tiles: Uint8Array, rooms: Room[], style: MapStyle): Level {
  const level: Level = {
    kind: "dungeon",
    solidKind: new Uint8Array(MAP_W * MAP_H),
    props: [],
    waypoint: { x: rooms[0].cx + 0.5, y: rooms[0].cy + 0.5 },
    vendor: null,
    stash: null,
    spawn: { x: rooms[0].cx + 1.5, y: rooms[0].cy + 1.5 },
    w: MAP_W,
    h: MAP_H,
    tiles,
    variant: new Uint8Array(MAP_W * MAP_H).map(() => (rng.chance(0.75) ? 0 : rng.int(1, 3))),
    explored: new Uint8Array(MAP_W * MAP_H),
    rooms,
    style,
    start: rooms[0],
    bossRoom: rooms[0],
    decals: [],
    torches: [],
  };

  const dist = bfs(level, rooms[0].cx, rooms[0].cy);
  let far = rooms[0];
  let farD = -1;
  for (const r of rooms) {
    const d = dist[idx(r.cx, r.cy)];
    if (d > farD) {
      farD = d;
      far = r;
    }
  }
  level.bossRoom = far;

  for (let i = 0; i < 70; i++) {
    const x = rng.int(1, MAP_W - 2);
    const y = rng.int(1, MAP_H - 2);
    if (!isFloor(level, x, y)) continue;
    level.decals.push({
      x: x + rng.range(0.2, 0.8),
      y: y + rng.range(0.2, 0.8),
      kind: rng.pick(["bones", "crack", "crack", "skull", "blood"] as const),
      rot: rng.range(0, Math.PI * 2),
    });
  }
  for (const r of rooms) {
    for (let k = 0; k < 2; k++) {
      if (rng.chance(0.5)) {
        const tx = rng.int(r.x + 1, r.x + r.w - 2);
        if (!isFloor(level, tx, r.y - 1)) level.torches.push({ x: tx, y: r.y - 1 });
      } else {
        const ty = rng.int(r.y + 1, r.y + r.h - 2);
        if (!isFloor(level, r.x - 1, ty)) level.torches.push({ x: r.x - 1, y: ty });
      }
    }
  }
  return level;
}


/** Try to add more rooms up to `target` (cluster's 8–10) so pack density stays in band. */
function padRooms(rng: Rng, rooms: Room[], target: number, minS: number, maxS: number, gap: number) {
  for (let tries = 0; tries < 400 && rooms.length < target; tries++) {
    const w = rng.int(minS, maxS);
    const h = rng.int(minS, maxS);
    const x = rng.int(2, MAP_W - w - 3);
    const y = rng.int(2, MAP_H - h - 3);
    if (overlaps(rooms, x, y, w, h, gap)) continue;
    rooms.push(roomOf(x, y, w, h));
  }
}

function tryLinear(rng: Rng): Level | null {
  const tiles = new Uint8Array(MAP_W * MAP_H);
  const target = rng.int(8, 10);
  const rooms: Room[] = [];
  const horizontal = rng.chance(0.5);
  for (let i = 0; i < target; i++) {
    const w = rng.int(6, 11);
    const h = rng.int(6, 11);
    const t = target === 1 ? 0.5 : i / (target - 1);
    const alongSpan = (horizontal ? MAP_W : MAP_H) - (horizontal ? w : h) - 5;
    const along = 2 + t * alongSpan;
    const mid = ((horizontal ? MAP_H : MAP_W) - (horizontal ? h : w)) / 2;
    const wander = rng.range(-12, 12);
    let x = horizontal ? Math.round(along) : Math.round(mid + wander);
    let y = horizontal ? Math.round(mid + wander) : Math.round(along);
    x = Math.max(2, Math.min(MAP_W - w - 3, x));
    y = Math.max(2, Math.min(MAP_H - h - 3, y));
    let placed = false;
    for (const nudge of [0, 4, -4, 8, -8, 12, -12, 16, -16, 20, -20]) {
      const xx = horizontal ? x : Math.max(2, Math.min(MAP_W - w - 3, x + nudge));
      const yy = horizontal ? Math.max(2, Math.min(MAP_H - h - 3, y + nudge)) : y;
      if (overlaps(rooms, xx, yy, w, h)) continue;
      rooms.push(roomOf(xx, yy, w, h));
      placed = true;
      break;
    }
    if (!placed) continue;
  }
  padRooms(rng, rooms, target, 6, 11, 3);
  if (rooms.length < 8) return null;
  fillRooms(tiles, rooms);
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    connectL(tiles, a.cx, a.cy, b.cx, b.cy, rng.chance(0.5));
  }
  return finishDungeon(rng, tiles, rooms, "linear");
}

function tryOpen(rng: Rng): Level | null {
  const tiles = new Uint8Array(MAP_W * MAP_H);
  const rooms: Room[] = [];
  const target = rng.int(8, 10);
  for (let tries = 0; tries < 500 && rooms.length < target; tries++) {
    const w = rng.int(9, 15);
    const h = rng.int(9, 15);
    const x = rng.int(2, MAP_W - w - 3);
    const y = rng.int(2, MAP_H - h - 3);
    if (overlaps(rooms, x, y, w, h, 2)) continue;
    rooms.push(roomOf(x, y, w, h));
  }
  padRooms(rng, rooms, target, 7, 12, 2);
  if (rooms.length < 8) return null;
  fillRooms(tiles, rooms);
  const connected = [rooms[0]];
  const rest = rooms.slice(1);
  const width = 5;
  while (rest.length) {
    let best = 0;
    let bestFrom = connected[0];
    let bestD = Infinity;
    rest.forEach((r, i) => {
      for (const c of connected) {
        const d = Math.abs(r.cx - c.cx) + Math.abs(r.cy - c.cy);
        if (d < bestD) {
          bestD = d;
          best = i;
          bestFrom = c;
        }
      }
    });
    const r = rest.splice(best, 1)[0];
    connectL(tiles, bestFrom.cx, bestFrom.cy, r.cx, r.cy, rng.chance(0.5), width);
    connected.push(r);
  }
  // a few extra corridors so the halls loop instead of being a single tree of tunnels
  for (let i = 0; i < 3 && rooms.length > 2; i++) {
    const a = rooms[rng.int(0, rooms.length - 1)];
    let b = rooms[rng.int(0, rooms.length - 1)];
    if (a === b) b = rooms[(rooms.indexOf(a) + 2) % rooms.length];
    if (a !== b) connectL(tiles, a.cx, a.cy, b.cx, b.cy, rng.chance(0.5), width);
  }
  return finishDungeon(rng, tiles, rooms, "open");
}

/** The original rooms-and-tunnels generator (used when no floor is given, and as a fallback). Bit-identical to v1.25 when called on a fresh rng. */
function carveCluster(rng: Rng): Level {
  const tiles = new Uint8Array(MAP_W * MAP_H);
  const rooms: Room[] = [];
  const target = rng.int(8, 10);
  for (let tries = 0; tries < 400 && rooms.length < target; tries++) {
    const w = rng.int(6, 11);
    const h = rng.int(6, 11);
    const x = rng.int(2, MAP_W - w - 3);
    const y = rng.int(2, MAP_H - h - 3);
    const overlaps = rooms.some((r) => x < r.x + r.w + 3 && x + w + 3 > r.x && y < r.y + r.h + 3 && y + h + 3 > r.y);
    if (overlaps) continue;
    rooms.push({ x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) });
  }
  for (const r of rooms) {
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) tiles[idx(xx, yy)] = 1;
  }
  // connect each room to the nearest already-connected room with an L corridor (v1.1: 3 wide, was 2)
  const carve = (x: number, y: number) => {
    for (let dy = -1; dy < CORRIDOR_W - 1; dy++)
      for (let dx = -1; dx < CORRIDOR_W - 1; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx > 0 && yy > 0 && xx < MAP_W - 1 && yy < MAP_H - 1) tiles[idx(xx, yy)] = 1;
      }
  };
  const connected = [rooms[0]];
  const rest = rooms.slice(1);
  while (rest.length) {
    let best = 0;
    let bestFrom = connected[0];
    let bestD = Infinity;
    rest.forEach((r, i) => {
      for (const c of connected) {
        const d = Math.abs(r.cx - c.cx) + Math.abs(r.cy - c.cy);
        if (d < bestD) {
          bestD = d;
          best = i;
          bestFrom = c;
        }
      }
    });
    const r = rest.splice(best, 1)[0];
    let x = bestFrom.cx;
    let y = bestFrom.cy;
    const horizFirst = rng.chance(0.5);
    const stepX = () => {
      while (x !== r.cx) {
        carve(x, y);
        x += Math.sign(r.cx - x);
      }
    };
    const stepY = () => {
      while (y !== r.cy) {
        carve(x, y);
        y += Math.sign(r.cy - y);
      }
    };
    if (horizFirst) {
      stepX();
      stepY();
    } else {
      stepY();
      stepX();
    }
    carve(x, y);
    connected.push(r);
  }

  const level: Level = {
    kind: "dungeon",
    solidKind: new Uint8Array(MAP_W * MAP_H),
    props: [],
    waypoint: { x: rooms[0].cx + 0.5, y: rooms[0].cy + 0.5 },
    vendor: null,
    stash: null,
    spawn: { x: rooms[0].cx + 1.5, y: rooms[0].cy + 1.5 },
    w: MAP_W,
    h: MAP_H,
    tiles,
    variant: new Uint8Array(MAP_W * MAP_H).map(() => (rng.chance(0.75) ? 0 : rng.int(1, 3))),
    explored: new Uint8Array(MAP_W * MAP_H),
    rooms,
    style: "cluster",
    start: rooms[0],
    bossRoom: rooms[0],
    decals: [],
    torches: [],
  };

  // boss room = farthest room by walking distance from start
  const dist = bfs(level, rooms[0].cx, rooms[0].cy);
  let far = rooms[0];
  let farD = -1;
  for (const r of rooms) {
    const d = dist[idx(r.cx, r.cy)];
    if (d > farD) {
      farD = d;
      far = r;
    }
  }
  level.bossRoom = far;

  // decals
  for (let i = 0; i < 70; i++) {
    const x = rng.int(1, MAP_W - 2);
    const y = rng.int(1, MAP_H - 2);
    if (!isFloor(level, x, y)) continue;
    level.decals.push({
      x: x + rng.range(0.2, 0.8),
      y: y + rng.range(0.2, 0.8),
      kind: rng.pick(["bones", "crack", "crack", "skull", "blood"] as const),
      rot: rng.range(0, Math.PI * 2),
    });
  }
  // torches on north/west walls of rooms (walls the camera can see)
  for (const r of rooms) {
    for (let k = 0; k < 2; k++) {
      if (rng.chance(0.5)) {
        const tx = rng.int(r.x + 1, r.x + r.w - 2);
        if (!isFloor(level, tx, r.y - 1)) level.torches.push({ x: tx, y: r.y - 1 });
      } else {
        const ty = rng.int(r.y + 1, r.y + r.h - 2);
        if (!isFloor(level, r.x - 1, ty)) level.torches.push({ x: r.x - 1, y: ty });
      }
    }
  }
  return level;
}

export function generateLevel(seed: number, floor?: number): Level {
  // Style is chosen on a side rng so a cluster floor uses the exact same room rolls as generateLevel(seed)
  // (v1.25 and earlier), and so Act I and other cluster floors keep historical pack placement.
  const style: MapStyle = floor != null ? layoutStyleFor(floor, new Rng(Math.imul(seed, 0x9e3779b1) ^ (floor * 104729))) : "cluster";
  if (style === "linear") {
    const L = tryLinear(new Rng(seed));
    if (L) return L;
  } else if (style === "open") {
    const L = tryOpen(new Rng(seed));
    if (L) return L;
  }
  return carveCluster(new Rng(seed));
}


/** Breadth-first distance field (8-way, no corner cutting). Unreachable = 65535. */
export function bfs(level: Level, sx: number, sy: number, out?: Uint16Array): Uint16Array {
  const dist = out ?? new Uint16Array(level.w * level.h);
  dist.fill(65535);
  if (!isFloor(level, sx, sy)) return dist;
  const q = new Int32Array(level.w * level.h);
  let head = 0;
  let tail = 0;
  dist[idx(sx, sy)] = 0;
  q[tail++] = idx(sx, sy);
  while (head < tail) {
    const cur = q[head++];
    const cx = cur % level.w;
    const cy = (cur / level.w) | 0;
    const d = dist[cur] + 1;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!isFloor(level, nx, ny)) continue;
        if (dx && dy && (!isFloor(level, cx + dx, cy) || !isFloor(level, cx, cy + dy))) continue;
        const ni = idx(nx, ny);
        if (dist[ni] <= d) continue;
        dist[ni] = d;
        q[tail++] = ni;
      }
  }
  return dist;
}

/** Grid line-of-sight check between two world points. */
export function lineOfSight(level: Level, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.ceil(Math.hypot(dx, dy) * 3);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!isFloor(level, Math.floor(x0 + dx * t), Math.floor(y0 + dy * t))) return false;
  }
  return true;
}

export const TOWN_W = 34;
export const TOWN_H = 28;

/** v1.3 / v1.31: single training dummy, west of the campfire. */
export const TOWN_DUMMY = { x: 9.5, y: 17.5 };
/** v1.31: four dummies in a diamond, south of a short wall, for AoE and chain tests. */
export const TOWN_DUMMY_PACK = [
  { x: 9.5, y: 21.3 },
  { x: 11.1, y: 22.5 },
  { x: 9.5, y: 23.7 },
  { x: 7.9, y: 22.5 },
] as const;
/** v1.31: palisade between the single dummy and the pack; walk around it on the east (x >= 14). */
export const TOWN_DUMMY_WALL = { y: 19, x0: 6, x1: 13 };

function inDummyYard(x: number, y: number): boolean {
  if (Math.hypot(x + 0.5 - TOWN_DUMMY.x, y + 0.5 - TOWN_DUMMY.y) < 2.4) return true;
  if (y >= TOWN_DUMMY_WALL.y - 1 && y <= 25 && x >= 6 && x <= 13) return true;
  return false;
}

/** The Rogue-camp style hub: a palisade, dirt paths, tents, a campfire, a trader and a waypoint. */
export function generateTown(): Level {
  const rng = new Rng(20261124);
  const N = MAP_W * MAP_H;
  const tiles = new Uint8Array(N);
  const art = new Uint8Array(N);
  const solidKind = new Uint8Array(N);
  for (let y = 1; y < TOWN_H - 1; y++)
    for (let x = 1; x < TOWN_W - 1; x++) {
      tiles[idx(x, y)] = 1;
      art[idx(x, y)] = rng.chance(0.7) ? 0 : rng.int(1, 3);
    }
  const dirt = (x: number, y: number) => {
    if (tiles[idx(x, y)]) art[idx(x, y)] = rng.int(4, 6);
  };
  for (let x = 1; x < TOWN_W - 1; x++) for (const y of [13, 14]) dirt(x, y);
  for (let y = 1; y < TOWN_H - 1; y++) for (const x of [16, 17]) dirt(x, y);
  for (let y = 10; y <= 17; y++) for (let x = 13; x <= 20; x++) dirt(x, y);
  const props: Prop[] = [];
  const solid = (x: number, y: number) => {
    tiles[idx(x, y)] = 0;
    solidKind[idx(x, y)] = 1;
  };
  const place = (kind: PropKind, x: number, y: number, w = 1, h = 1) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) solid(xx, yy);
    props.push({ kind, x: x + w - 1, y: y + h - 1, w, h, v: rng.int(0, 3) });
  };
  place("campfire", 16, 13);
  place("chest", 14, 17);
  place("tent", 4, 4, 3, 3);
  place("tent", 24, 4, 3, 3);
  place("tent", 4, 20, 3, 3);
  place("tent", 25, 20, 3, 3);
  for (const [x, y, k] of [[23, 7, "crate"], [27, 7, "barrel"], [7, 6, "barrel"], [6, 18, "crate"], [24, 22, "barrel"], [11, 12, "stump"]] as const)
    place(k, x, y);
  // v1.31: a short palisade between the single dummy and the pack yard; leave x>=14 open so you can walk around.
  // tiles=0 makes it solid (blocks walk and LOS). Do not set solidKind — that hides wall art as a prop footprint.
  for (let x = TOWN_DUMMY_WALL.x0; x <= TOWN_DUMMY_WALL.x1; x++) tiles[idx(x, TOWN_DUMMY_WALL.y)] = 0;

  // trees along the palisade
  let n = 0;
  for (let tries = 0; tries < 400 && n < 26; tries++) {
    const x = rng.int(1, TOWN_W - 2);
    const y = rng.int(1, TOWN_H - 2);
    const nearEdge = x < 3 || y < 3 || x > TOWN_W - 4 || y > TOWN_H - 4;
    if (!nearEdge || !tiles[idx(x, y)] || art[idx(x, y)] >= 4) continue;
    if (Math.abs(x - 16.5) < 3 || Math.abs(y - 13.5) < 3) continue;
    if (inDummyYard(x, y)) continue;
    place("tree", x, y);
    n++;
  }
  // v1.71: the Horadric Cube, on the dirt path just east of the stash chest (after the trees, so the town's rng is unchanged)
  solid(CUBE_AT.x, CUBE_AT.y);
  return {
    kind: "town",
    w: MAP_W,
    h: MAP_H,
    tiles,
    variant: art,
    explored: new Uint8Array(N).fill(1),
    solidKind,
    props,
    rooms: [],
    start: { x: 1, y: 1, w: TOWN_W - 2, h: TOWN_H - 2, cx: 19, cy: 18 },
    bossRoom: { x: 1, y: 1, w: 1, h: 1, cx: 1, cy: 1 },
    decals: [],
    torches: [],
    waypoint: { x: 21.5, y: 18.5 },
    vendor: { x: 25.5, y: 8.6 },
    stash: { x: 14.5, y: 17.5 },
    // v1.4: northwest of the campfire, on open grass between the tent and the paths (blocks nothing)
    crafter: { x: 10.5, y: 8.5 },
    cube: { x: CUBE_AT.x + 0.5, y: CUBE_AT.y + 0.5 },
    spawn: { x: 19.5, y: 17.5 },
  };
}
