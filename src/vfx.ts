/**
 * MOCK (branch vfx-quake-stomp-mocks): procedural Canvas ground effects for Earthquake and Ground Stomp, plus the
 * chain-blade and flame-hair variants. Nothing here changes gameplay or damage: each effect is sized to the skill's real
 * damage area and only draws. Pick a variant with the URL (?quakefx=a|b &stompfx=a|b &chainsfx=a|b &hairfx=a|b, or
 * ?fx=a / ?fx=b for all four); "off" (the default) keeps today's look so the branch never changes the live game by itself.
 *
 * Mobile budget: one shared cap on live particles (GFX_PART_CAP), crack geometry is built once per cast, a cast is a
 * handful of path strokes plus at most ~60 small particles. See the report for measured frame cost.
 */
export type FxVariant = "off" | "a" | "b";
export const FX: { quake: FxVariant; stomp: FxVariant; chains: FxVariant; hair: FxVariant } = { quake: "off", stomp: "off", chains: "off", hair: "off" };

export function parseFx(search: string): void {
  const q = new URLSearchParams(search);
  const pick = (v: string | null): FxVariant | null => (v === "a" || v === "b" || v === "off" ? v : null);
  const all = pick(q.get("fx"));
  FX.quake = pick(q.get("quakefx")) ?? all ?? FX.quake;
  FX.stomp = pick(q.get("stompfx")) ?? all ?? FX.stomp;
  FX.chains = pick(q.get("chainsfx")) ?? all ?? FX.chains;
  FX.hair = pick(q.get("hairfx")) ?? all ?? FX.hair;
}
if (typeof location !== "undefined") parseFx(location.search);

/** all live effect particles together never exceed this (phones: keep it cheap) */
export const GFX_PART_CAP = 90;

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CrackPt { x: number; y: number; w: number }
export interface Crack { pts: CrackPt[]; delay: number; grow: number }
export interface GPart {
  k: "rock" | "dust" | "ember" | "shard" | "clod";
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  t: number; life: number; size: number; rot: number; vr: number; tone: number;
}
export interface GroundFx {
  k: "quake" | "stomp";
  v: "a" | "b";
  x: number; y: number;
  /** the skill's real damage radius (tiles) */
  r: number;
  t: number; life: number; seed: number;
  cracks: Crack[];
  /** points along the cracks that debris and embers come out of (relative to x,y) */
  samples: { x: number; y: number }[];
  parts: GPart[];
  /** 1 on a pulse, decays: brightens the cracks and kicks debris */
  flare: number;
  pulses: number;
  /** Stomp Pull: the pull reach in tiles (0 = off) */
  pull: number;
  /** Stomp Shockwave on */
  shock: boolean;
}

export const QUAKE_FX_LIFE = 3.7; // the 3 s quake plus 0.7 s of cooling
export const STOMP_FX_LIFE = 0.75;

/** how many live particles across all effects */
export const livePartCount = (list: GroundFx[]) => list.reduce((n, f) => n + f.parts.length, 0);

function pushPart(list: GroundFx[], f: GroundFx, p: GPart): boolean {
  if (livePartCount(list) >= GFX_PART_CAP) return false;
  f.parts.push(p);
  return true;
}

// ------------------------------------------------------------------ crack geometry (world tiles, relative to the cast)
function wander(rng: () => number, ang: number, len: number, w0: number, w1: number, step: number, jag: number): CrackPt[] {
  const pts: CrackPt[] = [];
  let x = Math.cos(ang) * 0.18;
  let y = Math.sin(ang) * 0.18;
  let a = ang;
  const n = Math.max(2, Math.round(len / step));
  pts.push({ x, y, w: w0 });
  for (let i = 1; i <= n; i++) {
    a += (rng() - 0.5) * jag;
    x += Math.cos(a) * step * (0.8 + rng() * 0.5);
    y += Math.sin(a) * step * (0.8 + rng() * 0.5);
    pts.push({ x, y, w: w0 + (w1 - w0) * (i / n) });
  }
  return pts;
}
function clampTo(pts: CrackPt[], r: number): CrackPt[] {
  const out: CrackPt[] = [];
  for (const p of pts) {
    const d = Math.hypot(p.x, p.y);
    if (d > r) {
      const k = r / d;
      out.push({ x: p.x * k, y: p.y * k, w: p.w });
      break;
    }
    out.push(p);
  }
  return out;
}

/** Variant a: a web of thin jagged fissures branching out from the caster. Variant b: a few wide rifts crossing the floor. */
export function genCracks(seed: number, r: number, v: "a" | "b"): { cracks: Crack[]; samples: { x: number; y: number }[] } {
  const rng = mulberry(seed);
  const cracks: Crack[] = [];
  const samples: { x: number; y: number }[] = [];
  const addSamples = (pts: CrackPt[], every: number) => {
    for (let i = 1; i < pts.length; i += every) samples.push({ x: pts[i].x, y: pts[i].y });
  };
  if (v === "a") {
    const n = 7;
    const off = rng() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const ang = off + (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.45;
      const len = r * (0.85 + rng() * 0.15);
      const main = clampTo(wander(rng, ang, len, 0.1, 0.04, 0.32, 0.7), r);
      const delay = rng() * 0.12;
      cracks.push({ pts: main, delay, grow: 0.28 + rng() * 0.12 });
      addSamples(main, 2);
      // branches
      const nb = 2 + (rng() < 0.5 ? 1 : 0);
      for (let b = 0; b < nb; b++) {
        const at = Math.floor(main.length * (0.3 + 0.5 * (b / nb) + rng() * 0.12));
        const base = main[Math.min(main.length - 1, Math.max(1, at))];
        const side = rng() < 0.5 ? -1 : 1;
        const bang = ang + side * (0.45 + rng() * 0.55);
        const rest = r - Math.hypot(base.x, base.y);
        if (rest < 0.5) continue;
        const bl = Math.min(rest, r * (0.28 + rng() * 0.2));
        const pts = wander(rng, bang, bl, 0.07, 0.025, 0.26, 0.9).map((p) => ({ x: p.x + base.x - Math.cos(bang) * 0.18, y: p.y + base.y - Math.sin(bang) * 0.18, w: p.w }));
        const cl = clampTo(pts, r);
        cracks.push({ pts: cl, delay: delay + 0.08 + rng() * 0.1, grow: 0.22 });
        addSamples(cl, 2);
      }
    }
  } else {
    // three rifts, each runs through the middle and out both sides, so they cross like torn plates
    const off = rng() * Math.PI;
    for (let i = 0; i < 3; i++) {
      const ang = off + (i / 3) * Math.PI + (rng() - 0.5) * 0.25;
      for (const dir of [0, Math.PI]) {
        const len = r * (0.8 + rng() * 0.2);
        const pts = clampTo(wander(rng, ang + dir, len, 0.34, 0.06, 0.4, 0.55), r);
        cracks.push({ pts, delay: i * 0.05 + rng() * 0.05, grow: 0.34 });
        addSamples(pts, 2);
        if (rng() < 0.75) {
          const at = Math.floor(pts.length * (0.4 + rng() * 0.25));
          const base = pts[Math.min(pts.length - 1, Math.max(1, at))];
          const bang = ang + dir + (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.4);
          const rest = r - Math.hypot(base.x, base.y);
          if (rest > 0.6) {
            const bl = Math.min(rest, r * 0.4);
            const bp = clampTo(wander(rng, bang, bl, 0.16, 0.04, 0.34, 0.8).map((p) => ({ x: p.x + base.x - Math.cos(bang) * 0.18, y: p.y + base.y - Math.sin(bang) * 0.18, w: p.w })), r);
            cracks.push({ pts: bp, delay: 0.12 + rng() * 0.08, grow: 0.25 });
            addSamples(bp, 2);
          }
        }
      }
    }
  }
  return { cracks, samples };
}

// ------------------------------------------------------------------ spawning
export function spawnQuake(list: GroundFx[], x: number, y: number, r: number, v: "a" | "b"): GroundFx {
  const seed = (Math.random() * 1e9) | 0;
  const { cracks, samples } = genCracks(seed, r, v);
  const f: GroundFx = { k: "quake", v, x, y, r, t: 0, life: QUAKE_FX_LIFE, seed, cracks, samples, parts: [], flare: 1, pulses: 0, pull: 0, shock: false };
  list.push(f);
  quakeBurst(list, f, 1);
  return f;
}

/** a pulse of the quake (every tick): flare the cracks and throw debris out of them */
export function quakeBurst(list: GroundFx[], f: GroundFx, strength = 0.7): void {
  f.flare = 1;
  f.pulses++;
  const n = f.v === "a" ? Math.round(11 * strength + 3) : Math.round(9 * strength + 3);
  for (let i = 0; i < n; i++) {
    const s = f.samples[Math.floor(Math.random() * f.samples.length)] ?? { x: 0, y: 0 };
    const px = f.x + s.x;
    const py = f.y + s.y;
    const a = Math.random() * Math.PI * 2;
    const sp = 0.4 + Math.random() * 1.1;
    if (i % 3 === 0) {
      pushPart(list, f, { k: "dust", x: px, y: py, z: 0.05, vx: Math.cos(a) * sp * 0.3, vy: Math.sin(a) * sp * 0.3, vz: 0.5 + Math.random() * 0.7, t: 0, life: 0.9 + Math.random() * 0.4, size: 14 + Math.random() * 12, rot: 0, vr: 0, tone: Math.random() });
    } else if (i % 3 === 1) {
      pushPart(list, f, { k: "rock", x: px, y: py, z: 0.05, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 3.4 + Math.random() * 3, t: 0, life: 1.0, size: 2.5 + Math.random() * 3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, tone: Math.random() });
    } else {
      pushPart(list, f, { k: "ember", x: px, y: py, z: 0.05, vx: Math.cos(a) * sp * 0.4, vy: Math.sin(a) * sp * 0.4, vz: 2 + Math.random() * 2.2, t: 0, life: 0.7 + Math.random() * 0.5, size: 1.6 + Math.random() * 1.4, rot: 0, vr: 0, tone: Math.random() });
    }
  }
}

export function spawnStomp(list: GroundFx[], x: number, y: number, r: number, v: "a" | "b", pull: number, shock: boolean): GroundFx {
  const seed = (Math.random() * 1e9) | 0;
  const rng = mulberry(seed);
  let cracks: Crack[] = [];
  const samples: { x: number; y: number }[] = [];
  if (v === "b") {
    // a short radial crack star around the impact, kept inside the damage radius
    const n = 10;
    const off = rng() * 6;
    for (let i = 0; i < n; i++) {
      const ang = off + (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.3;
      const pts = clampTo(wander(rng, ang, r * (0.5 + rng() * 0.4), 0.05, 0.02, 0.3, 0.6), r);
      cracks.push({ pts, delay: rng() * 0.05, grow: 0.14 });
    }
  } else cracks = [];
  const f: GroundFx = { k: "stomp", v, x, y, r, t: 0, life: STOMP_FX_LIFE, seed, cracks, samples, parts: [], flare: 1, pulses: 0, pull, shock };
  list.push(f);
  const nClod = v === "a" ? 18 : 8;
  const nRock = v === "a" ? 6 : 6;
  for (let i = 0; i < nClod + nRock; i++) {
    const a = (i / (nClod + nRock)) * Math.PI * 2 + rng() * 0.5;
    // launch so the chunk lands around 0.5..1.0 of the damage radius
    const reach = r * (0.45 + rng() * 0.55);
    const air = 0.45 + rng() * 0.15;
    const sp = reach / air;
    const vz = (14 * air) / 2;
    const isRock = i >= nClod;
    if (v === "b" && i < nClod) {
      // b throws crisp stone shards fast and low
      pushPart(list, f, { k: "shard", x, y, z: 0.1, vx: Math.cos(a) * sp * 1.25, vy: Math.sin(a) * sp * 1.25, vz: vz * 0.55, t: 0, life: 0.5, size: 3 + rng() * 3, rot: a, vr: 0, tone: rng() });
    } else {
      pushPart(list, f, { k: isRock ? "rock" : "clod", x, y, z: 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz, t: 0, life: air * 1.6, size: isRock ? 3 + rng() * 3 : 2.5 + rng() * 3, rot: rng() * 6, vr: (rng() - 0.5) * 14, tone: rng() });
    }
  }
  // a dust puff or two that roll outward
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng();
    pushPart(list, f, { k: "dust", x: x + Math.cos(a) * r * 0.2, y: y + Math.sin(a) * r * 0.2, z: 0.05, vx: Math.cos(a) * r * 0.9, vy: Math.sin(a) * r * 0.9, vz: 0.3, t: 0, life: 0.55, size: v === "a" ? 18 : 14, rot: 0, vr: 0, tone: rng() });
  }
  return f;
}

// ------------------------------------------------------------------ update
/** step every effect; returns the camera shake the effects want this frame (0 = none) */
export function updateGroundFx(list: GroundFx[], dt: number): number {
  let shake = 0;
  for (const f of list) {
    f.t += dt;
    f.flare = Math.max(0, f.flare - dt * 4.5);
    const k = f.t / f.life;
    if (f.k === "quake") {
      // a steady rumble that builds, holds, then dies as the cracks cool
      const env = f.t < 0.15 ? f.t / 0.15 : k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4);
      shake = Math.max(shake, (f.v === "a" ? 2.2 : 3.4) * env + 2.5 * f.flare);
      // b keeps a trickle of embers rising from the open rifts
      if (f.v === "b" && f.t < 3 && Math.random() < dt * 9 && f.samples.length) {
        const s = f.samples[Math.floor(Math.random() * f.samples.length)];
        pushPart(list, f, { k: "ember", x: f.x + s.x, y: f.y + s.y, z: 0.05, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, vz: 1.2 + Math.random() * 1.3, t: 0, life: 0.8 + Math.random() * 0.5, size: 1.5 + Math.random(), rot: 0, vr: 0, tone: Math.random() });
      }
    } else if (f.t < 0.12) shake = Math.max(shake, f.v === "a" ? 5 : 4);
    for (const p of f.parts) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.k === "dust") {
        p.vx *= 1 - 2.2 * dt;
        p.vy *= 1 - 2.2 * dt;
        p.z += p.vz * dt;
        p.vz *= 1 - 1.5 * dt;
      } else if (p.k === "ember") {
        p.vz -= 1.6 * dt;
        p.z = Math.max(0, p.z + p.vz * dt);
      } else {
        p.vz -= 14 * dt;
        p.z += p.vz * dt;
        p.rot += p.vr * dt;
        if (p.z <= 0) {
          p.z = 0;
          p.vz = 0;
          p.vx *= 0.7;
          p.vy *= 0.7;
          p.vr *= 0.5;
        }
      }
    }
    f.parts = f.parts.filter((p) => p.t < p.life);
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].t >= list[i].life) list.splice(i, 1);
  return shake;
}
