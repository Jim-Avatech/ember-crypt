/**
 * v1.58 Wildlance effects on the hi-res overlay: spears that fall from the sky (Spearfall, Tempest, Skypiercer),
 * Flurry's glowing spearhead, the Skypiercer beam, Spearfield's standing spears and the element ground of Wake and
 * Fallout. Drawn from game.wlFx (wlGame.ts); colours follow the stance.
 */
import type { AirProj } from "./vfxDraw";
import { type WlFx, stanceColor } from "./wlGame";

const HWS = 16 * 1.41;
const rgbaOf = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
};
function ground(f: CanvasRenderingContext2D, P: AirProj, x: number, y: number, r: number, fill: string, stroke?: string) {
  const rx = r * HWS * P.S * 0.72;
  f.beginPath();
  f.ellipse(P.cx(x, y), P.cy(x, y), rx, rx / 2, 0, 0, Math.PI * 2);
  f.fillStyle = fill;
  f.fill();
  if (stroke) {
    f.strokeStyle = stroke;
    f.lineWidth = 1.5 * P.S;
    f.stroke();
  }
}
/** a spear standing on its point at height z (tiles), shaft upward */
function spear(f: CanvasRenderingContext2D, P: AirProj, x: number, y: number, z: number, len: number, col: string, scale = 1) {
  const bx = P.cx(x, y);
  const by = P.cy(x, y, z);
  const ty = P.cy(x, y, z + len);
  const s = P.S * scale;
  f.lineCap = "round";
  f.strokeStyle = "#3a2a1a";
  f.lineWidth = 2.6 * s;
  f.beginPath();
  f.moveTo(bx, by - 4 * s);
  f.lineTo(bx, ty);
  f.stroke();
  f.strokeStyle = "#8a6a44";
  f.lineWidth = 1.4 * s;
  f.stroke();
  // the blade, glowing in the stance colour
  f.fillStyle = col;
  f.shadowColor = col;
  f.shadowBlur = 8 * s;
  f.beginPath();
  f.moveTo(bx, by + 1 * s);
  f.lineTo(bx - 2.4 * s, by - 5 * s);
  f.lineTo(bx, by - 8 * s);
  f.lineTo(bx + 2.4 * s, by - 5 * s);
  f.closePath();
  f.fill();
  f.shadowBlur = 0;
}

export function drawWildlanceFx(f: CanvasRenderingContext2D, list: WlFx[], P: AirProj): void {
  f.save();
  for (const fx of list) {
    const col = stanceColor(fx.elem);
    if (fx.k === "fall" || fx.k === "sky" || fx.k === "storm") {
      const big = fx.k === "sky" ? 2.2 : fx.k === "fall" ? 1.4 : 0.85;
      if (fx.t < fx.life) {
        const k = fx.t / fx.life;
        // the landing spot (a shadow that darkens as it nears) and the spear dropping onto it
        ground(f, P, fx.x, fx.y, fx.r * (0.6 + 0.4 * k), rgbaOf(col, 0.12 + 0.2 * k), rgbaOf(col, 0.35 + 0.4 * k));
        const h = (fx.k === "storm" ? 4 : 6) * (1 - k * k);
        spear(f, P, fx.x, fx.y, h, (fx.k === "sky" ? 2.8 : fx.k === "fall" ? 1.7 : 1.1), col, big);
      } else {
        const a = Math.max(0, 1 - (fx.t - fx.life) / 0.35);
        f.globalAlpha = a;
        ground(f, P, fx.x, fx.y, fx.r, rgbaOf(col, 0.35), rgbaOf("#ffffff", 0.6));
        spear(f, P, fx.x, fx.y, -0.25, (fx.k === "sky" ? 2.8 : fx.k === "fall" ? 1.7 : 1.1), col, big);
        f.globalAlpha = 1;
      }
    } else if (fx.k === "det") {
      if (fx.t < fx.life) {
        const pulse = 0.5 + 0.5 * Math.sin(fx.t * (6 + 10 * (fx.t / fx.life)));
        const x = P.cx(fx.x, fx.y);
        const y = P.cy(fx.x, fx.y, 0.6);
        f.fillStyle = rgbaOf(col, 0.55 + 0.45 * pulse);
        f.shadowColor = col;
        f.shadowBlur = 10 * P.S;
        f.beginPath();
        f.moveTo(x, y - 4 * P.S);
        f.lineTo(x + 2.5 * P.S, y);
        f.lineTo(x, y + 4 * P.S);
        f.lineTo(x - 2.5 * P.S, y);
        f.closePath();
        f.fill();
        f.shadowBlur = 0;
      } else {
        f.globalAlpha = Math.max(0, 1 - (fx.t - fx.life) / 0.35);
        ground(f, P, fx.x, fx.y, fx.r, rgbaOf(col, 0.4));
        f.globalAlpha = 1;
      }
    } else if (fx.k === "beam") {
      const a = Math.min(1, fx.t / 0.15, (fx.life - fx.t) / 0.3);
      if (a <= 0) continue;
      const pulse = 0.75 + 0.25 * Math.sin(fx.t * 14);
      const x = P.cx(fx.x, fx.y);
      const y0 = P.cy(fx.x, fx.y);
      const y1 = P.cy(fx.x, fx.y, 9);
      const w = fx.r * HWS * P.S * 0.35 * pulse;
      const grd = f.createLinearGradient(x - w, 0, x + w, 0);
      grd.addColorStop(0, rgbaOf(col, 0));
      grd.addColorStop(0.5, rgbaOf("#ffffff", 0.75 * a));
      grd.addColorStop(1, rgbaOf(col, 0));
      f.fillStyle = grd;
      f.fillRect(x - w, y1, w * 2, y0 - y1);
      ground(f, P, fx.x, fx.y, fx.r, rgbaOf(col, 0.3 * a), rgbaOf(col, 0.7 * a));
    } else if (fx.k === "field") {
      const a = Math.min(1, fx.t / 0.2, (fx.life - fx.t) / 0.4);
      if (a <= 0) continue;
      f.globalAlpha = a;
      ground(f, P, fx.x, fx.y, fx.r, rgbaOf(col, 0.1 + 0.08 * Math.sin(fx.t * 8)), rgbaOf(col, 0.45));
      for (let i = 0; i < 6; i++) {
        const an = (i / 6) * Math.PI * 2 + 0.4;
        spear(f, P, fx.x + Math.cos(an) * fx.r * 0.6, fx.y + Math.sin(an) * fx.r * 0.6, -0.3, 1.2, col, 0.9);
      }
      f.globalAlpha = 1;
    } else if (fx.k === "wake" || fx.k === "fallout") {
      const a = Math.min(1, fx.t / 0.15, (fx.life - fx.t) / 0.4);
      if (a <= 0) continue;
      ground(f, P, fx.x, fx.y, fx.r, rgbaOf(col, (0.16 + 0.06 * Math.sin(fx.t * 10)) * a), rgbaOf(col, 0.35 * a));
    } else if (fx.k === "tempest") {
      const a = Math.min(1, fx.t / 0.2, (fx.life - fx.t) / 0.3);
      if (a <= 0) continue;
      ground(f, P, fx.x, fx.y, fx.r, rgbaOf(col, 0.06 * a), rgbaOf(col, 0.3 * a));
    } else if (fx.k === "slash") {
      // v1.77 Eviscerate: the dash trail and a bright X where she cut
      const k = fx.t / fx.life;
      if (k >= 1) continue;
      const a = 1 - k;
      const x = P.cx(fx.x, fx.y);
      const y = P.cy(fx.x, fx.y, 0.5);
      if (fx.x2 !== undefined && fx.y2 !== undefined) {
        const x0 = P.cx(fx.x2, fx.y2);
        const y0 = P.cy(fx.x2, fx.y2, 0.5);
        f.lineCap = "round";
        f.strokeStyle = rgbaOf(col, 0.55 * a);
        f.lineWidth = 6 * P.S * a;
        f.beginPath();
        f.moveTo(x0, y0);
        f.lineTo(x, y);
        f.stroke();
        f.strokeStyle = rgbaOf("#ffffff", 0.8 * a);
        f.lineWidth = 2 * P.S * a;
        f.stroke();
      }
      const s = (9 + 10 * k) * P.S;
      f.shadowColor = col;
      f.shadowBlur = 12 * P.S;
      f.lineWidth = 3 * P.S;
      f.strokeStyle = rgbaOf("#ffffff", a);
      f.beginPath();
      f.moveTo(x - s, y - s * 0.6);
      f.lineTo(x + s, y + s * 0.6);
      f.moveTo(x + s, y - s * 0.6);
      f.lineTo(x - s, y + s * 0.6);
      f.stroke();
      f.strokeStyle = rgbaOf(col, a);
      f.lineWidth = 1.5 * P.S;
      f.stroke();
      f.shadowBlur = 0;
    } else if (fx.k === "nova") {
      const k = fx.t / fx.life;
      if (k >= 1) continue;
      f.globalAlpha = 1 - k;
      for (let i = 0; i < 10; i++) {
        const an = (i / 10) * Math.PI * 2;
        const rr = fx.r * (0.3 + 0.7 * k);
        spear(f, P, fx.x + Math.cos(an) * rr, fx.y + Math.sin(an) * rr, -0.2, 0.8 * (1 - k * 0.5), col, 0.7);
      }
      f.globalAlpha = 1;
    }
  }
  f.restore();
}
