/**
 * v1.46: Berserker Chain Blades as heavy iron cleavers on visible chain links.
 * The blades spin out from the caster and sweep a set orbit — no homing. Visuals follow the gameplay blade
 * positions on the Chain Blades zone (game.ts bzChainsSpin). Bite flashes mark a hit.
 */
import type { AirProj } from "./vfxDraw";

export interface ChainBite { x: number; y: number; t: number; life: number }
export const CHAIN_BITE_CAP = 8;
export const CHAIN_BITE_LIFE = 0.18;

export function spawnBite(list: ChainBite[], x: number, y: number): void {
  if (list.length >= CHAIN_BITE_CAP) list.shift();
  list.push({ x, y, t: 0, life: CHAIN_BITE_LIFE });
}
export function updateBites(list: ChainBite[], dt: number): void {
  for (const l of list) l.t += dt;
  for (let i = list.length - 1; i >= 0; i--) if (list[i].t >= list[i].life) list.splice(i, 1);
}


type Pt = [number, number];

/** a slightly bowed chain from the hands (P0) to the blade (B), trailing the spin */
function curve(P0: Pt, B: Pt, amp: number, n: number): Pt[] {
  const dx = B[0] - P0[0];
  const dy = B[1] - P0[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const w = Math.sin(Math.PI * s) * amp;
    pts.push([P0[0] + dx * s + nx * w, P0[1] + dy * s + ny * w]);
  }
  return pts;
}

/** draw iron links along a polyline: alternating face-on and edge-on links */
function links(f: CanvasRenderingContext2D, pts: Pt[], u: number, alpha: number) {
  const n = pts.length - 1;
  if (n < 2) return;
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  const lw = 6.8 * u;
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
      f.strokeStyle = "#16171b";
      f.lineWidth = 3.2 * u;
      f.beginPath();
      f.ellipse(0, 0, lw * 0.5, lw * 0.3, 0, 0, 7);
      f.stroke();
      f.strokeStyle = "#9aa0ab";
      f.lineWidth = 2 * u;
      f.beginPath();
      f.ellipse(0, 0, lw * 0.5, lw * 0.3, 0, 0, 7);
      f.stroke();
      f.strokeStyle = "rgba(255,255,255,0.45)";
      f.lineWidth = 0.8 * u;
      f.beginPath();
      f.arc(0, 0, lw * 0.4, Math.PI * 1.15, Math.PI * 1.75);
      f.stroke();
    } else {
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

export function drawChains(
  f: CanvasRenderingContext2D,
  bites: ChainBite[],
  zone: { t: number; life: number; blades?: { a: number; r: number }[] } | null,
  hero: { x: number; y: number },
  P: AirProj,
): void {
  const u = P.S / 2;
  const P0: Pt = [P.cx(hero.x, hero.y), P.cy(hero.x, hero.y, 0.85)];
  if (zone && zone.blades && zone.blades.length) {
    const env = Math.min(1, zone.t / 0.12, (zone.life - zone.t) / 0.18);
    if (env > 0) {
      // bow the chain opposite the spin (spin is +angle) so it trails slightly
      for (const b of zone.blades) {
        const tip: Pt = [P.cx(hero.x + Math.cos(b.a) * b.r, hero.y + Math.sin(b.a) * b.r), P.cy(hero.x + Math.cos(b.a) * b.r, hero.y + Math.sin(b.a) * b.r, 0.35)];
        const len = Math.hypot(tip[0] - P0[0], tip[1] - P0[1]) || 1;
        const pts = curve(P0, tip, -len * 0.12, 16);
        links(f, pts, u, env);
        // cleaver sits tangent to the orbit (perpendicular to the chain, in the spin direction)
        const spinAng = Math.atan2(tip[1] - P0[1], tip[0] - P0[0]) + Math.PI * 0.5;
        cleaver(f, tip[0], tip[1], spinAng, u * 1.05, env);
      }
    }
  }
  for (const b of bites) {
    const k = b.t / b.life;
    bite(f, P.cx(b.x, b.y), P.cy(b.x, b.y, 0.4), k, u);
  }
}
