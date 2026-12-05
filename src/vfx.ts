/**
 * v1.45: procedural Canvas ground effects for Earthquake (lava rifts) and Ground Stomp (dirt splash).
 * Visual only: each effect is sized to the skill's real damage area and does not change damage, timing or targeting.
 * Mobile budget: one shared cap on live particles (GFX_PART_CAP), crack geometry is built once per cast, a cast is a
 * handful of path strokes plus at most ~60 small particles.
 */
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
  k: "rock" | "dust" | "ember" | "clod";
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  t: number; life: number; size: number; rot: number; vr: number; tone: number;
}
export interface GroundFx {
  k: "quake" | "stomp";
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

/** three wide rifts that run through the middle and out both sides, so they cross like torn plates */
export function genCracks(seed: number, r: number): { cracks: Crack[]; samples: { x: number; y: number }[] } {
  const rng = mulberry(seed);
  const cracks: Crack[] = [];
  const samples: { x: number; y: number }[] = [];
  const addSamples = (pts: CrackPt[], every: number) => {
    for (let i = 1; i < pts.length; i += every) samples.push({ x: pts[i].x, y: pts[i].y });
  };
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
  return { cracks, samples };
}

// ------------------------------------------------------------------ spawning
export function spawnQuake(list: GroundFx[], x: number, y: number, r: number): GroundFx {
  const seed = (Math.random() * 1e9) | 0;
  const { cracks, samples } = genCracks(seed, r);
  const f: GroundFx = { k: "quake", x, y, r, t: 0, life: QUAKE_FX_LIFE, seed, cracks, samples, parts: [], flare: 1, pulses: 0, pull: 0, shock: false };
  list.push(f);
  quakeBurst(list, f, 1);
  return f;
}

/** a pulse of the quake (every tick): flare the cracks and throw debris out of them */
export function quakeBurst(list: GroundFx[], f: GroundFx, strength = 0.7): void {
  f.flare = 1;
  f.pulses++;
  const n = Math.round(9 * strength + 3);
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

export function spawnStomp(list: GroundFx[], x: number, y: number, r: number, pull: number, shock: boolean): GroundFx {
  const seed = (Math.random() * 1e9) | 0;
  const rng = mulberry(seed);
  const f: GroundFx = { k: "stomp", x, y, r, t: 0, life: STOMP_FX_LIFE, seed, cracks: [], samples: [], parts: [], flare: 1, pulses: 0, pull, shock };
  list.push(f);
  const nClod = 18;
  const nRock = 6;
  for (let i = 0; i < nClod + nRock; i++) {
    const a = (i / (nClod + nRock)) * Math.PI * 2 + rng() * 0.5;
    // launch so the chunk lands around 0.5..1.0 of the damage radius
    const reach = r * (0.45 + rng() * 0.55);
    const air = 0.45 + rng() * 0.15;
    const sp = reach / air;
    const vz = (14 * air) / 2;
    const isRock = i >= nClod;
    pushPart(list, f, { k: isRock ? "rock" : "clod", x, y, z: 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz, t: 0, life: air * 1.6, size: isRock ? 3 + rng() * 3 : 2.5 + rng() * 3, rot: rng() * 6, vr: (rng() - 0.5) * 14, tone: rng() });
  }
  // a dust puff or two that roll outward
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng();
    pushPart(list, f, { k: "dust", x: x + Math.cos(a) * r * 0.2, y: y + Math.sin(a) * r * 0.2, z: 0.05, vx: Math.cos(a) * r * 0.9, vy: Math.sin(a) * r * 0.9, vz: 0.3, t: 0, life: 0.55, size: 18, rot: 0, vr: 0, tone: rng() });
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
      shake = Math.max(shake, 3.4 * env + 2.5 * f.flare);
      // a trickle of embers rising from the open rifts
      if (f.t < 3 && Math.random() < dt * 9 && f.samples.length) {
        const s = f.samples[Math.floor(Math.random() * f.samples.length)];
        pushPart(list, f, { k: "ember", x: f.x + s.x, y: f.y + s.y, z: 0.05, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, vz: 1.2 + Math.random() * 1.3, t: 0, life: 0.8 + Math.random() * 0.5, size: 1.5 + Math.random(), rot: 0, vr: 0, tone: Math.random() });
      }
    } else if (f.t < 0.12) shake = Math.max(shake, 5);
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
