/**
 * MOCK: Berserker Chain Blades as heavy iron on visible chain links (replaces the red death-ray zaps).
 *  A "Whirling Blades": two iron cleavers on chains orbit the hero while the skill is up, and every lash swings a
 *    tumbling cleaver out along a curved arc to the target, bites, and is hauled back.
 *  B "Barbed Hooks": a heavy barbed hook on taut chain is thrown straight at the target, bites, then yanked back with
 *    the slack chain whipping.
 * Visual only: the lashes, targets and damage are unchanged (game.ts bzChainsLash).
 */
import type { AirProj } from "./vfxDraw";

export interface ChainLash { v: "a" | "b"; tx: number; ty: number; t: number; life: number; side: number; seed: number }
export const CHAIN_LASH_CAP = 7;
export const CHAIN_LASH_LIFE = 0.46;

export function spawnLash(list: ChainLash[], v: "a" | "b", tx: number, ty: number): void {
  if (list.length >= CHAIN_LASH_CAP) list.shift();
  list.push({ v, tx, ty, t: 0, life: CHAIN_LASH_LIFE, side: Math.random() < 0.5 ? -1 : 1, seed: Math.random() * 100 });
}
export function updateLashes(list: ChainLash[], dt: number): void {
  for (const l of list) l.t += dt;
  for (let i = list.length - 1; i >= 0; i--) if (list[i].t >= list[i].life) list.splice(i, 1);
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const easeIn = (k: number) => k * k;

type Pt = [number, number];

/** the curve from the hands (P0) to the blade (B): a gentle bow plus a ripple that travels down the chain */
function curve(P0: Pt, B: Pt, amp: number, ripple: number, time: number, n: number): Pt[] {
  const dx = B[0] - P0[0];
  const dy = B[1] - P0[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const w = Math.sin(Math.PI * s) * amp + Math.sin(s * 11 - time * 38) * ripple * s * (1 - s) * 4;
    pts.push([P0[0] + dx * s + nx * w, P0[1] + dy * s + ny * w]);
  }
  return pts;
}

/** draw iron links along a polyline: alternating face-on and edge-on links */
function links(f: CanvasRenderingContext2D, pts: Pt[], u: number, big: boolean, alpha: number) {
  const n = pts.length - 1;
  if (n < 2) return;
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  const lw = (big ? 8 : 6.5) * u;
  const count = Math.max(4, Math.min(30, Math.round(total / (lw * 0.78))));
  f.globalAlpha = alpha;
  for (let j = 0; j < count; j++) {
    const s = (j + 0.5) / count;
    const fi = s * n;
    const i0 = Math.min(n - 1, Math.floor(fi));
    const fr = fi - i0;
    const x = pts[i0][0] + (pts[i0 + 1][0] - pts[i0][0]) * fr;
    const y = pts[i0][1] + (pts[i0 + 1][1] - pts[i0][1]) * fr;
    const ang = Math.atan2(pts[i0 + 1][1] - pts[i0][1], pts[i0 + 1][0] - pts[i0][0]);
    f.save();
    f.translate(x, y);
    f.rotate(ang);
    if (j % 2 === 0) {
      // face-on link: a dark iron oval with a pale rim
      f.strokeStyle = "#16171b";
      f.lineWidth = (big ? 3.6 : 3) * u;
      f.beginPath();
      f.ellipse(0, 0, lw * 0.5, lw * 0.3, 0, 0, 7);
      f.stroke();
      f.strokeStyle = big ? "#8b8f98" : "#9aa0ab";
      f.lineWidth = (big ? 2.2 : 1.8) * u;
      f.beginPath();
      f.ellipse(0, 0, lw * 0.5, lw * 0.3, 0, 0, 7);
      f.stroke();
      f.strokeStyle = "rgba(255,255,255,0.45)";
      f.lineWidth = 0.8 * u;
      f.beginPath();
      f.arc(0, 0, lw * 0.4, Math.PI * 1.15, Math.PI * 1.75);
      f.stroke();
    } else {
      // edge-on link: a short dark bar
      f.fillStyle = "#16171b";
      f.fillRect(-lw * 0.42, -1.6 * u, lw * 0.84, 3.2 * u);
      f.fillStyle = "#6e737d";
      f.fillRect(-lw * 0.38, -1.1 * u, lw * 0.76, 1.3 * u);
    }
    f.restore();
  }
  f.globalAlpha = 1;
}

/** heavy iron cleaver, pointing along +x with the chain ring at the origin */
function cleaver(f: CanvasRenderingContext2D, x: number, y: number, ang: number, u: number, alpha: number) {
  f.save();
  f.globalAlpha = alpha;
  f.translate(x, y);
  f.rotate(ang);
  f.scale(u, u);
  // ring
  f.strokeStyle = "#16171b";
  f.lineWidth = 4;
  f.beginPath();
  f.arc(2, 0, 4.4, 0, 7);
  f.stroke();
  f.strokeStyle = "#9aa0ab";
  f.lineWidth = 2;
  f.beginPath();
  f.arc(2, 0, 4.4, 0, 7);
  f.stroke();
  // blade body with a notched spine
  const g = f.createLinearGradient(0, -9, 0, 9);
  g.addColorStop(0, "#c6ccd6");
  g.addColorStop(0.45, "#6b717c");
  g.addColorStop(1, "#2a2d34");
  f.fillStyle = g;
  f.strokeStyle = "#101114";
  f.lineWidth = 1.6;
  f.beginPath();
  f.moveTo(5, -3);
  f.lineTo(12, -4);
  f.lineTo(14, -8.5);
  f.lineTo(18, -5.5);
  f.lineTo(21, -9);
  f.lineTo(33, -7);
  f.lineTo(37, 0);
  f.lineTo(33, 8);
  f.lineTo(21, 9.5);
  f.lineTo(10, 5);
  f.lineTo(5, 3);
  f.closePath();
  f.fill();
  f.stroke();
  // bright cutting edge and a blood groove
  f.strokeStyle = "#f2f5fa";
  f.lineWidth = 1.5;
  f.beginPath();
  f.moveTo(21, 9.5);
  f.lineTo(33, 8);
  f.lineTo(37, 0);
  f.stroke();
  f.strokeStyle = "rgba(20,20,26,0.8)";
  f.lineWidth = 1.6;
  f.beginPath();
  f.moveTo(15, 0);
  f.lineTo(29, 0.5);
  f.stroke();
  f.fillStyle = "#16171b";
  f.beginPath();
  f.arc(24, -2, 1.7, 0, 7);
  f.fill();
  f.restore();
  f.globalAlpha = 1;
}

/** heavy barbed meat-hook, pointing along +x with the chain ring at the origin */
function hook(f: CanvasRenderingContext2D, x: number, y: number, ang: number, u: number, alpha: number) {
  f.save();
  f.globalAlpha = alpha;
  f.translate(x, y);
  f.rotate(ang);
  f.scale(u, u);
  f.strokeStyle = "#16171b";
  f.lineWidth = 4;
  f.beginPath();
  f.arc(2, 0, 4.6, 0, 7);
  f.stroke();
  f.strokeStyle = "#a1a7b2";
  f.lineWidth = 2;
  f.beginPath();
  f.arc(2, 0, 4.6, 0, 7);
  f.stroke();
  // shank
  f.lineCap = "round";
  f.lineJoin = "round";
  const shank = () => {
    f.beginPath();
    f.moveTo(6, 0);
    f.lineTo(20, 0);
    f.arc(20, 8, 8, -Math.PI / 2, Math.PI * 0.62);
  };
  f.strokeStyle = "#0e0f12";
  f.lineWidth = 8;
  shank();
  f.stroke();
  f.strokeStyle = "#5d636d";
  f.lineWidth = 5.4;
  shank();
  f.stroke();
  f.strokeStyle = "#cfd5df";
  f.lineWidth = 1.6;
  f.beginPath();
  f.moveTo(7, -1.4);
  f.lineTo(20, -1.4);
  f.arc(20, 8, 9.4, -Math.PI / 2, -Math.PI * 0.05);
  f.stroke();
  // sharp point and a back barb
  f.fillStyle = "#e6ebf3";
  f.strokeStyle = "#0e0f12";
  f.lineWidth = 1.2;
  f.beginPath();
  f.moveTo(14.6, 14.3);
  f.lineTo(10, 8);
  f.lineTo(17.4, 11.6);
  f.closePath();
  f.fill();
  f.stroke();
  f.fillStyle = "#6b717c";
  f.beginPath();
  f.moveTo(24, 0);
  f.lineTo(31, -6);
  f.lineTo(28, 2);
  f.closePath();
  f.fill();
  f.stroke();
  f.restore();
  f.globalAlpha = 1;
}

function bite(f: CanvasRenderingContext2D, x: number, y: number, k: number, u: number) {
  if (k <= 0 || k >= 1) return;
  f.save();
  f.globalCompositeOperation = "lighter";
  const r = 18 * u * (0.5 + k);
  const g = f.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,255,255,${(1 - k).toFixed(2)})`);
  g.addColorStop(0.4, `rgba(255,190,100,${(0.8 * (1 - k)).toFixed(2)})`);
  g.addColorStop(1, "rgba(255,120,40,0)");
  f.fillStyle = g;
  f.beginPath();
  f.arc(x, y, r, 0, 7);
  f.fill();
  f.strokeStyle = `rgba(255,230,170,${(1 - k).toFixed(2)})`;
  f.lineWidth = 1.6 * u;
  f.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.4;
    f.beginPath();
    f.moveTo(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45);
    f.lineTo(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2);
    f.stroke();
  }
  f.restore();
}

function tangent(pts: Pt[]): number {
  const a = pts[Math.max(0, pts.length - 3)];
  const b = pts[pts.length - 1];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

function drawLash(f: CanvasRenderingContext2D, l: ChainLash, P0: Pt, P: AirProj) {
  const u = P.S / 2;
  const T: Pt = [P.cx(l.tx, l.ty), P.cy(l.tx, l.ty, 0.45)];
  const k = l.t / l.life;
  const outEnd = 0.34;
  const holdEnd = 0.5;
  const dx = T[0] - P0[0];
  const dy = T[1] - P0[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const fadeIn = clamp(k / 0.05);
  const fadeOut = 1 - clamp((k - 0.9) / 0.1);
  const alpha = Math.min(fadeIn, fadeOut);
  const prog = k < outEnd ? easeOut(k / outEnd) : k < holdEnd ? 1 : 1 - easeIn((k - holdEnd) / (1 - holdEnd));
  if (l.v === "a") {
    // the cleaver swings out along a curved arc
    const arc = l.side * len * 0.3 * Math.sin(Math.PI * prog);
    const B: Pt = [P0[0] + dx * prog + nx * arc, P0[1] + dy * prog + ny * arc];
    const lag = k < holdEnd ? (1 - prog) * 0.22 + 0.04 : 0.14;
    const pts = curve(P0, B, -l.side * len * prog * lag, 1.4 * u * (k < outEnd ? 1 : 0.5), l.t + l.seed, 22);
    links(f, pts, u, false, alpha);
    const base = tangent(pts);
    const tumble = k < outEnd ? (1 - easeOut(k / outEnd)) * Math.PI * 3 * l.side : k < holdEnd ? 0 : ((k - holdEnd) / (1 - holdEnd)) * Math.PI * 1.2 * l.side;
    cleaver(f, B[0], B[1], base + tumble, u * 1.05, alpha);
    if (k >= outEnd - 0.02 && k < holdEnd + 0.12) bite(f, B[0], B[1], (k - (outEnd - 0.02)) / (holdEnd - outEnd + 0.14), u);
  } else {
    // the hook flies straight and taut, bites, then is yanked back with the slack chain whipping
    const B: Pt = [P0[0] + dx * prog, P0[1] + dy * prog];
    let amp: number;
    let ripple: number;
    if (k < outEnd) { amp = len * prog * 0.035 * l.side; ripple = 0.6 * u; }
    else if (k < holdEnd) { amp = Math.sin((k - outEnd) * 160) * 2.4 * u * (1 - (k - outEnd) / (holdEnd - outEnd)); ripple = 0.3 * u; }
    else { const r = (k - holdEnd) / (1 - holdEnd); amp = l.side * len * (1 - r) * 0.2 * Math.sin(Math.PI * Math.min(1, r * 1.6)); ripple = 3 * u; }
    const pts = curve(P0, B, amp, ripple, l.t + l.seed, 20);
    links(f, pts, u, true, alpha);
    const base = tangent(pts);
    hook(f, B[0], B[1], base + (k >= holdEnd ? Math.sin((k - holdEnd) * 40) * 0.25 : 0), u * 1.05, alpha);
    if (k >= outEnd - 0.02 && k < holdEnd + 0.1) bite(f, B[0], B[1], (k - (outEnd - 0.02)) / (holdEnd - outEnd + 0.12), u);
  }
}

/** idle blades for variant a: two cleavers on chains whirl around the hero while Chain Blades is active */
function drawOrbit(f: CanvasRenderingContext2D, hx: number, hy: number, P0: Pt, zt: number, zlife: number, P: AirProj) {
  const u = P.S / 2;
  const env = Math.min(1, zt / 0.18, (zlife - zt) / 0.25);
  if (env <= 0) return;
  const R = 1.9 * (0.55 + 0.45 * env);
  for (let j = 0; j < 2; j++) {
    const th = zt * 8.5 + j * Math.PI;
    const pts: Pt[] = [];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const a = th - 1.05 * (1 - s) * (1 - s) * 2;
      const r = 0.25 + (R - 0.25) * s;
      pts.push([P.cx(hx + Math.cos(a) * r, hy + Math.sin(a) * r), P.cy(hx + Math.cos(a) * r, hy + Math.sin(a) * r, 0.85 - 0.3 * s)]);
    }
    pts[0] = P0;
    links(f, pts, u, false, env);
    const end = pts[n];
    const prev = pts[n - 2];
    cleaver(f, end[0], end[1], Math.atan2(end[1] - prev[1], end[0] - prev[0]) + Math.PI * 0.5, u, env);
  }
}

export function drawChains(f: CanvasRenderingContext2D, lashes: ChainLash[], zone: { t: number; life: number } | null, v: "a" | "b", hero: { x: number; y: number }, P: AirProj): void {
  const P0: Pt = [P.cx(hero.x, hero.y), P.cy(hero.x, hero.y, 0.85)];
  if (zone && v === "a") drawOrbit(f, hero.x, hero.y, P0, zone.t, zone.life, P);
  for (const l of lashes) drawLash(f, l, P0, P);
}
