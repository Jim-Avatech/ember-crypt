/** v1.45 drawing for Earthquake lava rifts and Ground Stomp dirt splash (see vfx.ts). Canvas only, no images. */
import type { Crack, GPart, GroundFx } from "./vfx";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = (k: number) => 1 - (1 - k) * (1 - k);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** crack colour for a heat 0..1: white-yellow core, orange, deep red, then a dark charcoal scar */
const HEAT: [number, number, number, number][] = [
  [0, 34, 16, 12],
  [0.18, 120, 26, 10],
  [0.42, 214, 66, 16],
  [0.72, 255, 150, 44],
  [1, 255, 238, 170],
];
export function heatRgb(h: number): [number, number, number] {
  h = clamp(h);
  for (let i = 1; i < HEAT.length; i++) {
    if (h <= HEAT[i][0]) {
      const a = HEAT[i - 1];
      const b = HEAT[i];
      const k = (h - a[0]) / (b[0] - a[0]);
      return [lerp(a[1], b[1], k) | 0, lerp(a[2], b[2], k) | 0, lerp(a[3], b[3], k) | 0];
    }
  }
  return [255, 238, 170];
}
const rgba = (c: [number, number, number], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

/** how hot the cracks are: the quake holds, then cools over its last third; a pulse flares them back up */
export function quakeHeat(f: GroundFx): number {
  const k = f.t / f.life;
  const base = k < 0.5 ? 1 : Math.max(0, 1 - (k - 0.5) / 0.5);
  return clamp(Math.pow(base, 1.15) * 0.82 + f.flare * 0.3);
}
/** the dark scar that is left lingers and then fades out in the last 18% */
const scarAlpha = (f: GroundFx) => clamp((1 - f.t / f.life) / 0.18);

export interface FlatProj {
  ax(wx: number, wy: number): number;
  ay(wx: number, wy: number, z?: number): number;
}

function visibleCount(c: Crack, t: number): number {
  const g = clamp((t - c.delay) / c.grow);
  return easeOut(g) * (c.pts.length - 1);
}

/** ground layer (art pixels, under the actors): Earthquake lava rifts and the Stomp crater */
export function drawGroundFlat(ctx: CanvasRenderingContext2D, f: GroundFx, P: FlatProj): void {
  if (f.k === "quake") return drawQuakeFlat(ctx, f, P);
  drawStompFlat(ctx, f, P);
}
/** Lava rifts: wide dark rifts with glowing rims that open, hold, then close and cool */
function drawQuakeFlat(ctx: CanvasRenderingContext2D, f: GroundFx, P: FlatProj) {
  const h = quakeHeat(f);
  const k = f.t / f.life;
  // open over the first 0.5 s, breathe on pulses, close over the last 28%
  const open = easeOut(clamp(f.t / 0.5)) * (k < 0.72 ? 1 : Math.max(0.12, 1 - (k - 0.72) / 0.28 * 0.88)) * (1 + 0.1 * f.flare);
  const sa = scarAlpha(f);
  ctx.save();
  ctx.lineJoin = "round";
  for (const c of f.cracks) {
    const vis = visibleCount(c, f.t);
    if (vis <= 0.2) continue;
    const n = Math.floor(vis);
    const L: [number, number][] = [];
    const R: [number, number][] = [];
    const C: [number, number][] = [];
    const m = Math.min(n + 1, c.pts.length - 1);
    for (let i = 0; i <= m; i++) {
      const a = c.pts[Math.max(0, i - 1)];
      const b = c.pts[Math.min(c.pts.length - 1, i + 1)];
      let nx = -(b.y - a.y);
      let ny = b.x - a.x;
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      const p = c.pts[i];
      const tip = i === m && vis - n < 1 && n + 1 < c.pts.length ? clamp(vis - n) : 1;
      const w = p.w * open * 0.5 * tip;
      L.push([P.ax(f.x + p.x + nx * w, f.y + p.y + ny * w), P.ay(f.x + p.x + nx * w, f.y + p.y + ny * w)]);
      R.push([P.ax(f.x + p.x - nx * w, f.y + p.y - ny * w), P.ay(f.x + p.x - nx * w, f.y + p.y - ny * w)]);
      C.push([P.ax(f.x + p.x, f.y + p.y), P.ay(f.x + p.x, f.y + p.y)]);
    }
    // glowing lip, then the void
    ctx.beginPath();
    ctx.moveTo(L[0][0], L[0][1]);
    for (const q of L) ctx.lineTo(q[0], q[1]);
    for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
    ctx.closePath();
    ctx.strokeStyle = rgba(heatRgb(h * 0.95), 0.9 * sa);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = `rgba(8,4,4,${(0.96 * sa).toFixed(3)})`;
    ctx.fill();
    // molten seam deep inside the rift
    ctx.beginPath();
    ctx.moveTo(C[0][0], C[0][1]);
    for (const q of C) ctx.lineTo(q[0], q[1]);
    ctx.strokeStyle = rgba(heatRgb(h * 0.7), (0.35 + 0.5 * h) * sa);
    ctx.lineWidth = 2;
    ctx.stroke();
    // the bright inner rim
    ctx.beginPath();
    ctx.moveTo(L[0][0], L[0][1]);
    for (const q of L) ctx.lineTo(q[0], q[1]);
    ctx.strokeStyle = rgba(heatRgb(Math.min(1, h * 1.1)), clamp((h - 0.15) / 0.5) * sa);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

/** A dark dent in the dirt that settles */
function drawStompFlat(ctx: CanvasRenderingContext2D, f: GroundFx, P: FlatProj) {
  const k = f.t / f.life;
  const cx = P.ax(f.x, f.y);
  const cy = P.ay(f.x, f.y);
  const rx = f.r * 16 * 1.41;
  const grow = easeOut(clamp(f.t / 0.16));
  const a = (1 - clamp((k - 0.25) / 0.75)) * 0.5;
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx * 0.62 * grow);
  g.addColorStop(0, `rgba(30,18,10,${a.toFixed(3)})`);
  g.addColorStop(0.7, `rgba(46,30,16,${(a * 0.6).toFixed(3)})`);
  g.addColorStop(1, "rgba(46,30,16,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.62 * grow, rx * 0.31 * grow, 0, 0, 7);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ air layer (hi-res overlay, CSS px)
export interface AirProj {
  cx(wx: number, wy: number): number;
  cy(wx: number, wy: number, z?: number): number;
  /** CSS px per art px */
  S: number;
}

let dustSprite: HTMLCanvasElement | null = null;
function dustTex(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  if (dustSprite) return dustSprite;
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  gr.addColorStop(0, "rgba(255,255,255,0.85)");
  gr.addColorStop(0.5, "rgba(255,255,255,0.4)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 48, 48);
  dustSprite = c;
  return c;
}
const dustTinted: Record<string, HTMLCanvasElement> = {};
function dustColor(key: string, rgb: string): HTMLCanvasElement | null {
  const base = dustTex();
  if (!base) return null;
  if (dustTinted[key]) return dustTinted[key];
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d")!;
  g.drawImage(base, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = rgb;
  g.fillRect(0, 0, 48, 48);
  dustTinted[key] = c;
  return c;
}

export function drawGroundAir(f: CanvasRenderingContext2D, fx: GroundFx, P: AirProj): void {
  if (fx.k === "quake") quakeAir(f, fx, P);
  else drawStompAir(f, fx, P);
}

const ROCK_TONES = ["#5a4636", "#6b5440", "#4a3a2e", "#7a6a58"];
function drawPart(f: CanvasRenderingContext2D, p: GPart, P: AirProj, dust: "quake" | "stomp") {
  const x = P.cx(p.x, p.y);
  const y = P.cy(p.x, p.y, p.z);
  const k = p.t / p.life;
  const u = P.S / 2;
  if (p.k === "dust") {
    const tex = dust === "stomp" ? dustColor("dA", "rgb(196,160,112)") : dustColor("dQ", "rgb(150,118,88)");
    if (!tex) return;
    const s = p.size * u * 1.7 * (0.7 + 1.1 * k);
    f.globalAlpha = 0.7 * (1 - k) * (k < 0.1 ? k / 0.1 : 1);
    f.drawImage(tex, x - s / 2, y - s / 2, s, s * 0.8);
    f.globalAlpha = 1;
    return;
  }
  if (p.k === "ember") {
    f.globalAlpha = 1 - k;
    f.fillStyle = p.tone < 0.4 ? "#ffe09a" : p.tone < 0.75 ? "#ff8a30" : "#ff4a14";
    const s = Math.max(2, p.size * u * 1.7);
    f.fillRect(x - s / 2, y - s / 2, s, s);
    f.globalAlpha = 1;
    return;
  }
  // a small shadow on the floor while it is in the air
  if (p.z > 0.05) {
    f.fillStyle = `rgba(0,0,0,${(0.28 * (1 - k)).toFixed(2)})`;
    f.beginPath();
    f.ellipse(P.cx(p.x, p.y), P.cy(p.x, p.y), p.size * u * 0.9, p.size * u * 0.45, 0, 0, 7);
    f.fill();
  }
  const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
  f.globalAlpha = fade;
  const s = p.size * u * 2.1;
    f.save();
  f.translate(x, y);
  f.rotate(p.rot);
  if (p.k === "clod") {
    f.fillStyle = ROCK_TONES[(p.tone * 4) | 0];
    f.beginPath();
    f.arc(0, 0, s * 0.8, 0, 7);
    f.fill();
    f.fillStyle = "rgba(196,160,112,0.55)";
    f.beginPath();
    f.arc(-s * 0.25, -s * 0.25, s * 0.35, 0, 7);
    f.fill();
  } else {
    f.fillStyle = ROCK_TONES[(p.tone * 4) | 0];
    f.beginPath();
    f.moveTo(-s, -s * 0.2);
    f.lineTo(-s * 0.3, -s);
    f.lineTo(s * 0.9, -s * 0.5);
    f.lineTo(s * 0.7, s * 0.7);
    f.lineTo(-s * 0.6, s * 0.8);
    f.closePath();
    f.fill();
    f.strokeStyle = "rgba(255,230,190,0.35)";
    f.lineWidth = 1;
    f.beginPath();
    f.moveTo(-s * 0.3, -s);
    f.lineTo(s * 0.9, -s * 0.5);
    f.stroke();
  }
  f.restore();
  f.globalAlpha = 1;
}

function quakeAir(f: CanvasRenderingContext2D, fx: GroundFx, P: AirProj) {
  const h = quakeHeat(fx);
  const cx = P.cx(fx.x, fx.y);
  const cy = P.cy(fx.x, fx.y);
  const rx = fx.r * 16 * 1.41 * P.S;
  // a warm glow over the whole damaged floor (above the dungeon darkness, so it lights up the room)
  f.save();
  f.globalCompositeOperation = "lighter";
  const g = f.createRadialGradient(cx, cy, 0, cx, cy, rx);
  g.addColorStop(0, rgba(heatRgb(0.65), 0.36 * h * scarAlpha(fx)));
  g.addColorStop(1, "rgba(255,80,20,0)");
  f.fillStyle = g;
  f.beginPath();
  f.ellipse(cx, cy, rx, rx * 0.5, 0, 0, 7);
  f.fill();
  f.restore();
  for (const p of fx.parts) drawPart(f, p, P, "quake");
}

/** Dirt splash: a dust wave, a crown of dirt spikes at the ring edge, clods and rocks thrown outward */
function drawStompAir(f: CanvasRenderingContext2D, fx: GroundFx, P: AirProj) {
  const k = fx.t / fx.life;
  const cx = P.cx(fx.x, fx.y);
  const cy = P.cy(fx.x, fx.y);
  const rx0 = fx.r * 16 * 1.41 * P.S;
  const u = P.S / 2;
  const grow = easeOut(clamp(fx.t / 0.3));
  const rx = rx0 * grow;
  const ry = rx * 0.5;
  const fade = 1 - clamp((fx.t - 0.15) / 0.55);
  f.save();
  // dust wave: a wide soft band at the leading edge
  f.lineWidth = (18 - 8 * k) * u;
  f.strokeStyle = `rgba(190,154,106,${(0.3 * fade).toFixed(3)})`;
  f.beginPath();
  f.ellipse(cx, cy, rx * 0.97, ry * 0.97, 0, 0, 7);
  f.stroke();
  f.lineWidth = 3 * u;
  f.strokeStyle = `rgba(236,208,160,${(0.8 * fade).toFixed(3)})`;
  f.beginPath();
  f.ellipse(cx, cy, rx, ry, 0, 0, 7);
  f.stroke();
  // splash crown: spikes of dirt standing up around the ring, tallest at the start, then dropping
  const spikes = 22;
  const hgt = Math.sin(Math.PI * clamp(fx.t / 0.42)) * (1 - 0.0 * k);
  if (hgt > 0.02) {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2 + 0.17;
        const front = Math.sin(a) >= 0;
        if ((pass === 0) === front) continue;
        const px = cx + Math.cos(a) * rx;
        const py = cy + Math.sin(a) * ry;
        const hh = (14 + ((i * 7) % 5) * 7) * hgt * u * (0.6 + 0.4 * grow);
        const w = (4.6 + ((i * 3) % 3) * 1.3) * u;
        f.fillStyle = front ? "#8a6a48" : "#6a4e34";
        f.beginPath();
        f.moveTo(px - w, py);
        f.lineTo(px + w * 0.15 + Math.cos(a) * 1.5 * u, py - hh);
        f.lineTo(px + w, py);
        f.closePath();
        f.fill();
        f.fillStyle = "rgba(226,190,140,0.75)";
        f.beginPath();
        f.moveTo(px - w * 0.2, py - hh * 0.55);
        f.lineTo(px + w * 0.15 + Math.cos(a) * 1.5 * u, py - hh);
        f.lineTo(px + w * 0.5, py - hh * 0.55);
        f.closePath();
        f.fill();
      }
    }
  }
  if (fx.pull > 0) pullStreaks(f, fx, cx, cy, P, "rgba(255,150,100,");
  f.restore();
  for (const p of fx.parts) drawPart(f, p, P, "stomp");
  impactFlash(f, fx, cx, cy, P, "255,236,180", false);
}

function pullStreaks(f: CanvasRenderingContext2D, fx: GroundFx, cx: number, cy: number, P: AirProj, col: string) {
  const k = clamp(fx.t / 0.4);
  if (k >= 1) return;
  const R = fx.pull * 16 * 1.41 * P.S;
  f.lineCap = "round";
  f.lineWidth = 2 * (P.S / 2);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r0 = R * (1 - 0.8 * k);
    const r1 = R * (1 - 0.8 * k) + R * 0.18;
    f.strokeStyle = `${col}${(0.8 * (1 - k)).toFixed(2)})`;
    f.beginPath();
    f.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.5);
    f.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.5);
    f.stroke();
  }
}

function impactFlash(f: CanvasRenderingContext2D, fx: GroundFx, cx: number, cy: number, P: AirProj, rgb: string, star: boolean) {
  const k = fx.t / 0.14;
  if (k >= 1) return;
  const u = P.S / 2;
  const a = 1 - k;
  f.save();
  f.globalCompositeOperation = "lighter";
  const r = (star ? 56 : 46) * u * (0.5 + k);
  const g = f.createRadialGradient(cx, cy - 4 * u, 0, cx, cy - 4 * u, r);
  g.addColorStop(0, `rgba(255,255,255,${a.toFixed(2)})`);
  g.addColorStop(0.35, `rgba(${rgb},${(0.8 * a).toFixed(2)})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  f.fillStyle = g;
  f.beginPath();
  f.ellipse(cx, cy - 4 * u, r, r * 0.8, 0, 0, 7);
  f.fill();
  if (star) {
    // a four-point glint
    f.fillStyle = `rgba(255,255,255,${(0.9 * a).toFixed(2)})`;
    const L = 64 * u * (0.4 + k);
    const w = 3.5 * u * a;
    f.beginPath();
    f.moveTo(cx - L, cy - 4 * u);
    f.lineTo(cx, cy - 4 * u - w);
    f.lineTo(cx + L, cy - 4 * u);
    f.lineTo(cx, cy - 4 * u + w);
    f.closePath();
    f.fill();
    f.beginPath();
    f.moveTo(cx, cy - 4 * u - L * 0.7);
    f.lineTo(cx + w, cy - 4 * u);
    f.lineTo(cx, cy - 4 * u + L * 0.7);
    f.lineTo(cx - w, cy - 4 * u);
    f.closePath();
    f.fill();
  }
  f.restore();
}
