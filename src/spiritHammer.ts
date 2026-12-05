/**
 * Hammer of the Ancients' spirit hammer, drawn on the hi-res overlay so it reads clearly on a phone.
 * v1.40: first version. v1.41: about half the size. v1.42: an overhead chop — it starts head up, handle
 * down, with the base of the handle at the Berserker's hands. It swings forward and down, pivoting at the
 * hands, and the head slams the ground just in front, striking-face down. Same size, colour and glow as
 * v1.41. It lands exactly on the swing's hit (so it is faster with attack speed). Visual only (the damage
 * is the swing's hit in game.ts, at that same spot just in front).
 */
import { HAMMER_IMPACT_LIFE, type SpiritHammer } from "./game";

/** how far through its swing (0..1) and impact (0..1, or -1 before it lands) a spirit hammer is */
export function hammerPhase(h: SpiritHammer): { fall: number; impact: number } {
  if (h.hitT < 0) return { fall: Math.min(1, h.t / Math.max(0.05, h.fall)), impact: -1 };
  return { fall: 1, impact: Math.min(1, (h.t - h.hitT) / HAMMER_IMPACT_LIFE) };
}

/** v1.41: half the v1.40 size (same proportions, colour and glow) */
export const HAMMER_SCALE = 0.5;
/** pommel-to-striking-face length, in hammer units */
export const HAMMER_HANDLE = 136;
/** head height (striking face to the handle attachment), in hammer units */
export const HAMMER_HEAD_H = 50;
/** radians of wind-up past vertical (a small raise back, then the chop comes down in front) */
export const HAMMER_SWING = 0.45;

/** hammer unit in CSS px at this art-to-CSS scale (half of the v1.40 unit) */
export function hammerUnit(S: number): number {
  return Math.max(0.35, S * 0.31);
}

export interface HammerPose {
  pivotX: number;
  pivotY: number;
  /** 0 = head straight down, striking face below the pommel (canvas angle, clockwise-positive) */
  angle: number;
  faceX: number;
  faceY: number;
  pommelX: number;
  pommelY: number;
  /** the handle-attachment side of the head (the "top" / crown of the head) */
  crownX: number;
  crownY: number;
}

/**
 * The hammer's pose at a point in the swing. (gx, gy) is the ground impact in CSS px (just in front of
 * the Berserker), (cx, cy) is the hands (already lifted). fall is 0 at the start, 1 at the strike.
 * The pommel stays at the hands: it starts head-up / handle-down, then chops forward and down so the
 * striking face hits the ground face-down.
 */
export function swingPose(fall: number, gx: number, gy: number, cx: number, cy: number, u: number): HammerPose {
  const L = HAMMER_HANDLE * u;
  const pivotX = cx;
  const pivotY = cy;
  // canvas rotate is clockwise-positive: after translate(pivot), rotate(θ), translate(0, L)
  // the striking face sits at pivot + (−L sin θ, L cos θ). θ = 0 is hanging straight down, θ = π is head straight up.
  let end = Math.atan2(pivotX - gx, gy - pivotY);
  // start: head up, a little wind-up away from the impact, then chop the short way over and down
  const up = Math.PI;
  let start: number;
  if (end <= 0) {
    start = up - HAMMER_SWING;
    end += Math.PI * 2;
  } else {
    start = up + HAMMER_SWING;
  }
  const e = Math.pow(Math.min(1, Math.max(0, fall)), 2.2);
  const angle = start + (end - start) * e;
  const faceX = pivotX - L * Math.sin(angle);
  const faceY = pivotY + L * Math.cos(angle);
  const crownX = faceX + Math.sin(angle) * HAMMER_HEAD_H * u;
  const crownY = faceY - Math.cos(angle) * HAMMER_HEAD_H * u;
  return { pivotX, pivotY, angle, faceX, faceY, pommelX: pivotX, pommelY: pivotY, crownX, crownY };
}

function rng(seed: number) {
  let s = Math.floor(seed * 9301) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** the hammer itself, striking face at (0,0), handle pointing up (−y); u = size unit in CSS px */
function hammerShape(f: CanvasRenderingContext2D, u: number, alpha: number) {
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    f.beginPath();
    f.moveTo(x + r, y);
    f.arcTo(x + w, y, x + w, y + h, r);
    f.arcTo(x + w, y + h, x, y + h, r);
    f.arcTo(x, y + h, x, y, r);
    f.arcTo(x, y, x + w, y, r);
    f.closePath();
  };
  const hw = 48 * u;
  const hh = HAMMER_HEAD_H * u;
  // outer glow: a few soft, widening layers (cheaper than shadowBlur on phones)
  f.globalCompositeOperation = "lighter";
  for (let i = 3; i >= 1; i--) {
    const g = i * 7 * u;
    f.fillStyle = `rgba(255,${110 + i * 10},30,${(0.12 * alpha).toFixed(3)})`;
    rr(-hw - g, -hh - g, hw * 2 + g * 2, hh + g * 2, 10 * u + g);
    f.fill();
    f.fillRect(-7 * u - g, -138 * u - g, 14 * u + g * 2, 90 * u + g);
  }
  f.globalCompositeOperation = "source-over";
  // handle and pommel
  f.fillStyle = `rgba(255,196,110,${(0.7 * alpha).toFixed(3)})`;
  f.fillRect(-6 * u, -130 * u, 12 * u, 82 * u);
  f.fillStyle = `rgba(255,236,190,${(0.85 * alpha).toFixed(3)})`;
  for (let i = 0; i < 4; i++) f.fillRect(-7 * u, (-122 + i * 10) * u, 14 * u, 4 * u);
  f.beginPath();
  f.arc(0, -136 * u, 9 * u, 0, Math.PI * 2);
  f.fill();
  // head
  const grad = f.createLinearGradient(0, -hh, 0, 0);
  grad.addColorStop(0, `rgba(255,236,180,${(0.9 * alpha).toFixed(3)})`);
  grad.addColorStop(1, `rgba(255,150,50,${(0.8 * alpha).toFixed(3)})`);
  f.fillStyle = grad;
  rr(-hw, -hh, hw * 2, hh, 9 * u);
  f.fill();
  f.lineWidth = Math.max(1.5, 3 * u);
  f.strokeStyle = `rgba(255,250,230,${alpha.toFixed(3)})`;
  f.stroke();
  // iron bands and a glowing rune
  f.fillStyle = `rgba(150,60,10,${(0.45 * alpha).toFixed(3)})`;
  f.fillRect(-hw + 10 * u, -hh, 8 * u, hh);
  f.fillRect(hw - 18 * u, -hh, 8 * u, hh);
  f.strokeStyle = `rgba(255,255,255,${(0.95 * alpha).toFixed(3)})`;
  f.lineWidth = Math.max(1.5, 3 * u);
  f.beginPath();
  f.moveTo(-10 * u, -38 * u);
  f.lineTo(0, -14 * u);
  f.lineTo(10 * u, -38 * u);
  f.moveTo(0, -42 * u);
  f.lineTo(0, -10 * u);
  f.stroke();
}

/** draw the hammer in a swing pose (origin of the shape is the striking face) */
function paintHammer(f: CanvasRenderingContext2D, pose: HammerPose, u: number, alpha: number, squash = 1) {
  const L = HAMMER_HANDLE * u;
  f.save();
  f.translate(pose.pivotX, pose.pivotY);
  f.rotate(pose.angle);
  f.translate(0, L);
  if (squash !== 1) f.scale(1, squash);
  hammerShape(f, u, alpha);
  f.restore();
}

/**
 * Draw one spirit hammer. (gx, gy) = the ground impact in CSS px, (cx, cy) = the caster (lifted),
 * rx = the gameplay impact radius in CSS px (the damage ring; visual FX are sized to the hammer instead),
 * S = art-to-CSS scale.
 */
export function drawSpiritHammer(
  f: CanvasRenderingContext2D,
  h: SpiritHammer,
  gx: number,
  gy: number,
  cx: number,
  cy: number,
  _rx: number,
  S: number,
) {
  const { fall, impact } = hammerPhase(h);
  const u = hammerUnit(S);
  const pose = swingPose(impact < 0 ? fall : 1, gx, gy, cx, cy, u);
  const land = impact < 0 ? swingPose(1, gx, gy, cx, cy, u) : pose;
  const ix = land.faceX, iy = land.faceY;
  // visual FX follow the (half-size) head, not the gameplay radius, so they stay bold but not over the top
  const fxR = Math.max(28, 48 * u * 1.55);
  const fxRy = fxR * 0.5;
  f.save();
  if (impact < 0) {
    const a = 0.2 + 0.45 * fall;
    f.globalCompositeOperation = "lighter";
    const g = f.createRadialGradient(ix, iy, 0, ix, iy, fxR);
    g.addColorStop(0, `rgba(255,170,60,${(a * 0.5).toFixed(3)})`);
    g.addColorStop(1, "rgba(255,120,30,0)");
    f.fillStyle = g;
    f.beginPath();
    f.ellipse(ix, iy, fxR, fxRy, 0, 0, Math.PI * 2);
    f.fill();
    f.globalCompositeOperation = "source-over";
    f.strokeStyle = `rgba(255,210,140,${a.toFixed(3)})`;
    f.lineWidth = 2;
    f.beginPath();
    f.ellipse(ix, iy, fxR * (0.7 + 0.3 * fall), fxRy * (0.7 + 0.3 * fall), 0, 0, Math.PI * 2);
    f.stroke();
    const alpha = Math.min(1, 0.7 + 0.3 * fall / 0.18);
    // short motion streaks behind the head once it is really moving
    if (fall > 0.4) {
      const k = (fall - 0.4) / 0.6;
      f.strokeStyle = `rgba(255,220,160,${(0.45 * k).toFixed(3)})`;
      f.lineWidth = Math.max(1.5, 2.5 * u);
      f.beginPath();
      for (const back of [0.06, 0.12, 0.18]) {
        const earlier = swingPose(Math.max(0, fall - back), gx, gy, cx, cy, u);
        f.moveTo(pose.faceX, pose.faceY);
        f.lineTo(earlier.faceX, earlier.faceY);
      }
      f.stroke();
    }
    paintHammer(f, pose, u, alpha);
    f.restore();
    return;
  }
  const since = impact * HAMMER_IMPACT_LIFE;
  const R = rng(h.seed);
  const grow = Math.min(1, since / 0.12);
  const fade = 1 - impact * impact;
  for (let i = 0; i < 9; i++) {
    const a0 = (i / 9) * Math.PI * 2 + R() * 0.5;
    const len = (0.55 + R() * 0.6) * grow;
    const pts: [number, number][] = [[ix, iy]];
    let a = a0;
    for (let step = 1; step <= 4; step++) {
      a += (R() - 0.5) * 0.7;
      const d = (step / 4) * len;
      pts.push([ix + Math.cos(a) * fxR * d, iy + Math.sin(a) * fxRy * d]);
    }
    for (const [w, c] of [
      [4, `rgba(25,12,4,${(0.85 * fade).toFixed(3)})`],
      [2, `rgba(255,150,40,${(0.95 * (1 - impact)).toFixed(3)})`],
    ] as const) {
      f.strokeStyle = c;
      f.lineWidth = w;
      f.beginPath();
      pts.forEach(([x, y], j) => (j ? f.lineTo(x, y) : f.moveTo(x, y)));
      f.stroke();
    }
  }
  if (since < 0.22) {
    const k = 1 - since / 0.22;
    f.globalCompositeOperation = "lighter";
    const g = f.createRadialGradient(ix, iy, 0, ix, iy, fxR * 1.35);
    g.addColorStop(0, `rgba(255,255,235,${(0.95 * k).toFixed(3)})`);
    g.addColorStop(0.4, `rgba(255,190,90,${(0.6 * k).toFixed(3)})`);
    g.addColorStop(1, "rgba(255,120,30,0)");
    f.fillStyle = g;
    f.beginPath();
    f.ellipse(ix, iy, fxR * 1.35, fxRy * 1.35, 0, 0, Math.PI * 2);
    f.fill();
    f.globalCompositeOperation = "source-over";
  }
  for (const [delay, col] of [
    [0, "255,230,170"],
    [0.12, "255,150,60"],
  ] as const) {
    const k = (since - delay) / (HAMMER_IMPACT_LIFE - delay);
    if (k < 0 || k > 1) continue;
    const e = 1 - Math.pow(1 - k, 3);
    f.strokeStyle = `rgba(${col},${(1 - k).toFixed(3)})`;
    f.lineWidth = Math.max(1, 4 * (1 - k));
    f.beginPath();
    f.ellipse(ix, iy, fxR * (0.3 + 1.45 * e), fxRy * (0.3 + 1.45 * e), 0, 0, Math.PI * 2);
    f.stroke();
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + R();
    const d = (0.4 + 0.9 * (1 - Math.pow(1 - impact, 2))) * (0.7 + R() * 0.4);
    const x = ix + Math.cos(a) * fxR * d;
    const y = iy + Math.sin(a) * fxRy * d - 8 * u * impact;
    f.fillStyle = `rgba(150,124,94,${(0.45 * (1 - impact)).toFixed(3)})`;
    f.beginPath();
    f.arc(x, y, (5 + 8 * impact + R() * 4) * u, 0, Math.PI * 2);
    f.fill();
  }
  for (let i = 0; i < 9; i++) {
    const a = R() * Math.PI * 2;
    const v = 0.5 + R() * 0.7;
    const x = ix + Math.cos(a) * fxR * v * impact;
    const y = iy + Math.sin(a) * fxRy * v * impact - (50 * u * (1 + R())) * impact * (1 - impact) * 2;
    f.fillStyle = `rgba(${i % 3 ? "110,88,64" : "255,170,80"},${(1 - impact).toFixed(3)})`;
    const s = (3 + R() * 3) * u;
    f.fillRect(x - s / 2, y - s / 2, s, s);
  }
  // the hammer stays head-down in the strike pose and fades into the ground
  if (since < 0.34) {
    const k = since / 0.34;
    const buried: HammerPose = { ...pose, pivotY: pose.pivotY + 5 * u * k, faceY: pose.faceY + 5 * u * k, crownY: pose.crownY + 5 * u * k };
    paintHammer(f, buried, u, 1 - k, 1 - 0.08 * k);
  }
  f.restore();
}
