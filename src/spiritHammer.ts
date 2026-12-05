/**
 * v1.40: Hammer of the Ancients' spirit hammer, drawn on the hi-res overlay so it reads clearly on a phone.
 * A big glowing hammer appears above the target area, tilts back and comes crashing down, landing exactly on the swing's
 * hit (so it falls faster with attack speed). The impact: a white-gold flash, two shockwaves, glowing ground cracks,
 * dust and flying rubble. Visual only (the damage is the swing's hit in game.ts).
 */
import { HAMMER_IMPACT_LIFE, type SpiritHammer } from "./game";

/** how far through its fall (0..1) and impact (0..1, or -1 before it lands) a spirit hammer is */
export function hammerPhase(h: SpiritHammer): { fall: number; impact: number } {
  if (h.hitT < 0) return { fall: Math.min(1, h.t / Math.max(0.05, h.fall)), impact: -1 };
  return { fall: 1, impact: Math.min(1, (h.t - h.hitT) / HAMMER_IMPACT_LIFE) };
}

/** height (CSS px, before scale) the hammer starts at above the ground */
export const HAMMER_START_H = 90;

function rng(seed: number) {
  let s = Math.floor(seed * 9301) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** the hammer itself, striking face at (0,0), handle pointing up; u = size unit in CSS px */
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
  const hw = 48 * u; // half the head's width
  const hh = 50 * u; // head height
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
  for (let i = 0; i < 4; i++) f.fillRect(-7 * u, (-122 + i * 10) * u, 14 * u, 4 * u); // grip wraps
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

/**
 * Draw one spirit hammer. (gx, gy) = the ground point in CSS px, rx = the impact radius in CSS px (x; y is half),
 * S = art-to-CSS scale.
 */
export function drawSpiritHammer(f: CanvasRenderingContext2D, h: SpiritHammer, gx: number, gy: number, rx: number, S: number) {
  const { fall, impact } = hammerPhase(h);
  const u = Math.max(0.7, S * 0.62);
  const ry = rx * 0.5;
  f.save();
  if (impact < 0) {
    // ground telegraph: a glowing circle that brightens as the hammer comes down
    const a = 0.2 + 0.45 * fall;
    f.globalCompositeOperation = "lighter";
    const g = f.createRadialGradient(gx, gy, 0, gx, gy, rx);
    g.addColorStop(0, `rgba(255,170,60,${(a * 0.5).toFixed(3)})`);
    g.addColorStop(1, "rgba(255,120,30,0)");
    f.fillStyle = g;
    f.beginPath();
    f.ellipse(gx, gy, rx, ry, 0, 0, Math.PI * 2);
    f.fill();
    f.globalCompositeOperation = "source-over";
    f.strokeStyle = `rgba(255,210,140,${a.toFixed(3)})`;
    f.lineWidth = 2;
    f.beginPath();
    f.ellipse(gx, gy, rx * (0.7 + 0.3 * fall), ry * (0.7 + 0.3 * fall), 0, 0, Math.PI * 2);
    f.stroke();
    // the hammer: fades in high up, tilted back, then accelerates down and swings upright
    const e = Math.pow(fall, 2.2);
    const yoff = HAMMER_START_H * Math.max(1, S * 0.5) * (1 - e) + 4 * u;
    const alpha = Math.min(1, fall / 0.2);
    const sc = 0.75 + 0.25 * Math.min(1, fall / 0.3);
    // speed streaks once it is really moving
    if (fall > 0.45) {
      f.strokeStyle = `rgba(255,220,160,${(0.5 * (fall - 0.45) / 0.55).toFixed(3)})`;
      f.lineWidth = 2;
      f.beginPath();
      for (const dx of [-36, -14, 14, 36]) {
        f.moveTo(gx + dx * u, gy - yoff - 60 * u);
        f.lineTo(gx + dx * u, gy - yoff - 60 * u - 50 * u * fall);
      }
      f.stroke();
    }
    f.translate(gx, gy - yoff);
    f.rotate(-0.85 * (1 - e));
    f.scale(sc, sc);
    hammerShape(f, u, alpha);
    f.restore();
    return;
  }
  const since = impact * HAMMER_IMPACT_LIFE;
  const R = rng(h.seed);
  // glowing cracks in the ground
  const grow = Math.min(1, since / 0.12);
  const fade = 1 - impact * impact;
  for (let i = 0; i < 9; i++) {
    const a0 = (i / 9) * Math.PI * 2 + R() * 0.5;
    const len = (0.55 + R() * 0.6) * grow;
    const pts: [number, number][] = [[gx, gy]];
    let a = a0;
    for (let s = 1; s <= 4; s++) {
      a += (R() - 0.5) * 0.7;
      const d = (s / 4) * len;
      pts.push([gx + Math.cos(a) * rx * d, gy + Math.sin(a) * ry * d]);
    }
    for (const [w, c] of [[7, `rgba(25,12,4,${(0.85 * fade).toFixed(3)})`], [3, `rgba(255,150,40,${(0.95 * (1 - impact)).toFixed(3)})`]] as const) {
      f.strokeStyle = c;
      f.lineWidth = w;
      f.beginPath();
      pts.forEach(([x, y], j) => (j ? f.lineTo(x, y) : f.moveTo(x, y)));
      f.stroke();
    }
  }
  // the flash
  if (since < 0.22) {
    const k = 1 - since / 0.22;
    f.globalCompositeOperation = "lighter";
    const g = f.createRadialGradient(gx, gy, 0, gx, gy, rx * 1.4);
    g.addColorStop(0, `rgba(255,255,235,${(0.95 * k).toFixed(3)})`);
    g.addColorStop(0.4, `rgba(255,190,90,${(0.6 * k).toFixed(3)})`);
    g.addColorStop(1, "rgba(255,120,30,0)");
    f.fillStyle = g;
    f.beginPath();
    f.ellipse(gx, gy, rx * 1.4, ry * 1.4, 0, 0, Math.PI * 2);
    f.fill();
    f.globalCompositeOperation = "source-over";
  }
  // two shockwaves
  for (const [delay, col] of [[0, "255,230,170"], [0.12, "255,150,60"]] as const) {
    const k = (since - delay) / (HAMMER_IMPACT_LIFE - delay);
    if (k < 0 || k > 1) continue;
    const e = 1 - Math.pow(1 - k, 3);
    f.strokeStyle = `rgba(${col},${(1 - k).toFixed(3)})`;
    f.lineWidth = Math.max(1, 7 * (1 - k));
    f.beginPath();
    f.ellipse(gx, gy, rx * (0.3 + 1.5 * e), ry * (0.3 + 1.5 * e), 0, 0, Math.PI * 2);
    f.stroke();
  }
  // dust clouds rolling out
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + R();
    const d = (0.4 + 0.9 * (1 - Math.pow(1 - impact, 2))) * (0.7 + R() * 0.4);
    const x = gx + Math.cos(a) * rx * d;
    const y = gy + Math.sin(a) * ry * d - 14 * u * impact;
    f.fillStyle = `rgba(150,124,94,${(0.45 * (1 - impact)).toFixed(3)})`;
    f.beginPath();
    f.arc(x, y, (8 + 14 * impact + R() * 6) * u, 0, Math.PI * 2);
    f.fill();
  }
  // rubble flying up and falling back
  for (let i = 0; i < 9; i++) {
    const a = R() * Math.PI * 2;
    const v = 0.5 + R() * 0.7;
    const x = gx + Math.cos(a) * rx * v * impact;
    const y = gy + Math.sin(a) * ry * v * impact - (90 * u * (1 + R())) * impact * (1 - impact) * 2;
    f.fillStyle = `rgba(${i % 3 ? "110,88,64" : "255,170,80"},${(1 - impact).toFixed(3)})`;
    const s = (4 + R() * 4) * u;
    f.fillRect(x - s / 2, y - s / 2, s, s);
  }
  // the hammer, buried in the ground, fading
  if (since < 0.32) {
    const k = since / 0.32;
    f.translate(gx, gy + 4 * u * k);
    f.scale(1.08, 0.92);
    hammerShape(f, u, 1 - k);
  }
  f.restore();
}
