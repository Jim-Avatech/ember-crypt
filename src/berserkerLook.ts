/**
 * v1.39 Berserker rage look, ported from the art/berserker-look mock. It paints over the existing Barbarian puppet (the
 * normal animation is untouched): a glow and ground ring that grow with Fury, burning eyes, embers, red swing trails,
 * and while Unbridled Wrath is up a fiery avatar with a crown of flame. Only drawn for a Berserker hero.
 */
import type { Game } from "./game";
import type { Anim } from "./sprites/puppet";
import { spriteTop } from "./sprites/puppet";
import { FX } from "./vfx";

/** the look is on for a Berserker hero */
export const berserkerLookOn = (game: Game): boolean => game.player.cls === "berserker";
/** 0..1: how full the Fury bar is */
export function furyFill(game: Game): number {
  const max = game.resourceMax() || 150;
  return Math.max(0, Math.min(1, (game.player.resource ?? 0) / max));
}
/** Unbridled Wrath is up */
export const wrathOn = (game: Game): boolean => (game.player.bz?.wrath ?? 0) > 0;

export interface BerserkerDrawArgs {
  ctx: CanvasRenderingContext2D;
  game: Game;
  sx: number;
  sy: number;
  sy0: number;
  ax: number;
  ay: number;
  sprite: HTMLCanvasElement;
  anim: Anim;
  frame: number;
}

const tmp: HTMLCanvasElement | null = typeof document === "undefined" ? null : document.createElement("canvas");

/** Ground aura + body glow, drawn behind the sprite. */
export function drawBerserkerBehind(a: BerserkerDrawArgs): void {
  const { ctx, game, sx, sy, sy0 } = a;
  if (FX.hair !== "off") flameHair(a, "behind");
  const fill = furyFill(game);
  const wrath = wrathOn(game);
  const t = game.time;
  const pulse = 0.5 + 0.5 * Math.sin(t * (wrath ? 8 : 4));
  const k = wrath ? 1 : fill;
  if (k <= 0.02 && !wrath) return;
  ctx.save();
  // ground ring
  const gw = 16 + 22 * k + (wrath ? 10 : 0);
  const gh = 7 + 8 * k + (wrath ? 4 : 0);
  const g = ctx.createRadialGradient(sx, sy0, 2, sx, sy0, gw);
  const ga = (wrath ? 0.7 : 0.18 + 0.55 * k) * (0.75 + 0.25 * pulse);
  g.addColorStop(0, `rgba(255,210,80,${(wrath ? 0.85 : 0.35 * k).toFixed(2)})`);
  g.addColorStop(0.35, `rgba(255,70,16,${ga.toFixed(2)})`);
  g.addColorStop(1, "rgba(160,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(sx, sy0 + 1, gw, gh, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,120,40,${(0.25 + 0.5 * k + (wrath ? 0.3 : 0)).toFixed(2)})`;
  ctx.lineWidth = wrath ? 2 : 1;
  ctx.beginPath();
  ctx.ellipse(sx, sy0 + 1, gw * 0.72, gh * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();

  // body glow behind the puppet
  const bh = 28 + 18 * k + (wrath ? 14 : 0);
  const bw = 14 + 10 * k + (wrath ? 8 : 0);
  const bg = ctx.createRadialGradient(sx, sy - 16, 2, sx, sy - 14, bh);
  bg.addColorStop(0, `rgba(255,200,80,${(wrath ? 0.55 : 0.08 + 0.28 * k).toFixed(2)})`);
  bg.addColorStop(0.4, `rgba(255,60,10,${(wrath ? 0.55 : 0.12 + 0.35 * k).toFixed(2)})`);
  bg.addColorStop(1, "rgba(180,0,0,0)");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(sx, sy - 16, bw, bh, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Eyes, swing trails, embers, and the Unbridled Wrath fire overlay, drawn on top of the sprite. */
export function drawBerserkerFront(a: BerserkerDrawArgs): void {
  const { ctx, game, sx, sy, sy0, sprite, ax, ay, anim, frame } = a;
  const fill = furyFill(game);
  const wrath = wrathOn(game);
  const t = game.time;
  const p = game.player;
  const k = wrath ? 1 : fill;

  if (wrath) drawWrathAvatar(ctx, sprite, sx, sy, ax, ay, t);

  // MOCK: fiery hair instead of glowing eyes (variant a: flame crest, b: streaming mane)
  if (FX.hair !== "off") flameHair(a, "front");
  // burning eyes (always on once there's a little Fury; blaze in Wrath)
  if (FX.hair === "off" && (k > 0.04 || wrath)) {
    const head = spriteTop("barb");
    const dirx = p.fx + p.fy;
    const diry = p.fy - p.fx;
    const len = Math.hypot(dirx, diry) || 1;
    const ox = (dirx / len) * 2.2;
    const ey = sy - head + 3.2;
    const ex = sx + ox * 0.4;
    const glow = wrath ? 1 : 0.35 + 0.65 * k;
    const r = wrath ? 4.4 : 2.2 + 1.6 * k;
    for (const side of [-1, 1]) {
      const x = ex + side * (Math.abs(dirx / len) < 0.85 ? 1.6 : 0.3);
      const y = ey + (diry / len) * 0.4;
      const eg = ctx.createRadialGradient(x, y, 0, x, y, r);
      eg.addColorStop(0, `rgba(255,255,200,${(0.95 * glow).toFixed(2)})`);
      eg.addColorStop(0.35, `rgba(255,180,40,${(0.9 * glow).toFixed(2)})`);
      eg.addColorStop(0.7, `rgba(255,40,0,${(0.55 * glow).toFixed(2)})`);
      eg.addColorStop(1, "rgba(255,0,0,0)");
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (k > 0.08) drawEmbers(ctx, sx, sy0, t, k, wrath);
  const whirl = p.action?.type === "whirl";
  if (isSwing(anim) || whirl) drawSwingTrails(ctx, sx, sy0, t, anim, frame, k, wrath, whirl);
}

function isSwing(anim: Anim): boolean {
  return anim === "atk0" || anim === "atk1" || anim === "thr0" || anim === "thr1";
}

function drawWrathAvatar(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, sx: number, sy: number, ax: number, ay: number, t: number): void {
  if (!tmp) return;
  const w = sprite.width;
  const h = sprite.height;
  tmp.width = w;
  tmp.height = h;
  const tctx = tmp.getContext("2d");
  if (!tctx) return;
  tctx.clearRect(0, 0, w, h);
  tctx.drawImage(sprite, 0, 0);
  tctx.globalCompositeOperation = "source-in";
  const grd = tctx.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, "rgba(255,240,160,0.95)");
  grd.addColorStop(0.35, "rgba(255,140,30,0.9)");
  grd.addColorStop(0.7, "rgba(255,40,8,0.85)");
  grd.addColorStop(1, "rgba(140,0,0,0.75)");
  tctx.fillStyle = grd;
  tctx.fillRect(0, 0, w, h);
  tctx.globalCompositeOperation = "screen";
  tctx.fillStyle = `rgba(255,180,40,${(0.25 + 0.15 * Math.sin(t * 10)).toFixed(2)})`;
  tctx.fillRect(0, 0, w, h);

  ctx.save();
  // fire silhouette slightly larger than the puppet
  ctx.globalAlpha = 0.85;
  ctx.drawImage(tmp, sx - ax - 1, sy - ay - 1, w + 2, h + 2);
  ctx.globalAlpha = 0.7;
  ctx.drawImage(tmp, sx - ax, sy - ay);
  ctx.restore();

  // crown of flame above the head
  for (let i = 0; i < 7; i++) {
    const a = t * 7 + i * 0.9;
    const hx = sx + Math.sin(a) * (4 + (i % 3));
    const hy = sy - ay + 6 - ((t * 28 + i * 9) % 18);
    const fr = 3.5 + (i % 3);
    const fg = ctx.createRadialGradient(hx, hy, 0, hx, hy, fr);
    fg.addColorStop(0, "rgba(255,255,200,0.95)");
    fg.addColorStop(0.4, "rgba(255,140,20,0.8)");
    fg.addColorStop(1, "rgba(255,20,0,0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(hx, hy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEmbers(ctx: CanvasRenderingContext2D, sx: number, sy0: number, t: number, k: number, wrath: boolean): void {
  const n = wrath ? 18 : 6 + Math.round(10 * k);
  for (let i = 0; i < n; i++) {
    const seed = i * 1.73;
    const rise = ((t * (18 + (i % 5) * 4) + seed * 11) % 36);
    const wobble = Math.sin(t * 5 + seed) * (6 + (wrath ? 4 : 0));
    const x = Math.round(sx + wobble + Math.sin(seed * 3) * 8);
    const y = Math.round(sy0 - 2 - rise * (wrath ? 1.15 : 0.85));
    const life = 1 - rise / 36;
    const hot = i % 3 === 0;
    ctx.fillStyle = hot
      ? `rgba(255,230,140,${(0.35 + 0.6 * k) * life})`
      : `rgba(255,70,16,${(0.3 + 0.55 * k) * life})`;
    const s = wrath || rise < 10 ? 2 : 1;
    ctx.fillRect(x, y, s, s + (hot ? 1 : 0));
  }
}

function drawSwingTrails(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy0: number,
  t: number,
  anim: Anim,
  frame: number,
  k: number,
  wrath: boolean,
  whirl: boolean,
): void {
  const sign = anim === "atk1" || anim === "thr1" ? -1 : 1;
  const mid = whirl ? (t * 14) % (Math.PI * 2) : (0.4 + frame / 6) * Math.PI * sign;
  const a0 = mid - 0.9;
  const strength = wrath ? 1 : 0.45 + 0.55 * k;
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const fade = (0.95 - i * 0.2) * strength;
    ctx.strokeStyle = i === 0 ? `rgba(255,230,140,${fade.toFixed(2)})` : `rgba(255,50,10,${fade.toFixed(2)})`;
    ctx.lineWidth = (wrath ? 3.5 : 2.4) - i * 0.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(sx, sy0 - 14, 26 + i, 12 + i * 0.4, 0.15 * sign, a0 - i * 0.18, a0 + 1.5 - i * 0.1);
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ MOCK: flame hair
let lean = 0;
let leanT = 0;
const FLAME: [string, string][] = [["#9c1408", "#c21c0a"], ["#ff5a14", "#ff7a1a"], ["#ffb02a", "#ffc83a"], ["#fff0a0", "#fff4b8"]];

/** one flame tongue: base (bx,by), pointing (dx,dy) (unit), length L, half width w */
function tongue(ctx: CanvasRenderingContext2D, bx: number, by: number, dx: number, dy: number, L: number, w: number, bend: number, col: string, alpha: number) {
  const nx = -dy;
  const ny = dx;
  const tx = bx + dx * L + nx * bend;
  const ty = by + dy * L + ny * bend;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(bx - nx * w, by - ny * w);
  ctx.quadraticCurveTo(bx + dx * L * 0.55 - nx * w * 1.15 + nx * bend * 0.4, by + dy * L * 0.55 - ny * w * 1.15 + ny * bend * 0.4, tx, ty);
  ctx.quadraticCurveTo(bx + dx * L * 0.55 + nx * w * 1.15 + nx * bend * 0.4, by + dy * L * 0.55 + ny * w * 1.15 + ny * bend * 0.4, bx + nx * w, by + ny * w);
  ctx.closePath();
  ctx.fill();
}

function flameHair(a: BerserkerDrawArgs, pass: "behind" | "front"): void {
  const { ctx, game, sx, sy } = a;
  const p = game.player;
  const t = game.time;
  const k = wrathOn(game) ? 1.25 : 0.62 + 0.38 * furyFill(game);
  // screen-space facing (iso): +x world is down-right, +y is down-left
  let fsx = p.fx - p.fy;
  let fsy = (p.fx + p.fy) * 0.5;
  const fl = Math.hypot(fsx, fsy) || 1;
  fsx /= fl;
  fsy /= fl;
  const dt = Math.min(0.1, Math.max(0, t - leanT));
  if (dt > 0 || t < leanT) {
    lean += ((p.moving ? 1 : 0) - lean) * Math.min(1, dt * 9);
    leanT = t;
  }
  const head = spriteTop("barb");
  const crownX = sx;
  const crownY = sy - head + 0.9;
  const facingCamera = fsy >= -0.05;
  if (FX.hair === "a") {
    ctx.save();
    // Flame crest: a mohawk of fire front to back over the crown, leaning back when running
    const n = 7;
    const ax = -fsx * 0.9;
    const ay = -fsy * 0.45;
    for (const layer of pass === "behind" ? [0, 1, 2, 3] : [1, 2]) {
      for (let i = 0; i < n; i++) {
        if (pass === "front" && i % 2) continue;
        const u = i / (n - 1) - 0.5; // -0.5 front .. +0.5 back
        const bx = crownX + fsx * u * -7 + (Math.abs(fsx) < 0.3 ? u * 4 : 0);
        const by = crownY + fsy * u * -3.2 + (pass === "behind" ? 1.2 : -0.2) + Math.abs(u) * 1.4;
        const ph = t * (10 + i * 1.3) + i * 1.9;
        const flick = 0.75 + 0.25 * Math.sin(ph) + 0.12 * Math.sin(ph * 2.3);
        const baseL = (7 + 6.5 * (1 - Math.abs(u) * 1.15)) * k * flick;
        const L = baseL * (1 - layer * 0.2) * (pass === "front" ? 0.45 : 1);
        // up, leaning back with speed and with a slow sway
        let dx = ax * (0.25 + 0.95 * lean) + Math.sin(ph * 0.6) * 0.18;
        let dy = -0.95 + ay * (0.2 + 0.5 * lean);
        const dl = Math.hypot(dx, dy);
        dx /= dl;
        dy /= dl;
        const w = (2.5 - layer * 0.5) * (0.8 + 0.3 * k);
        tongue(ctx, bx, by - layer * 0.3, dx, dy, L, w, Math.sin(ph * 0.8) * 1.6 * (1 + lean), FLAME[layer][0], 0.95 - layer * 0.04);
      }
    }
    // embers lifting off
    for (let i = 0; i < (pass === "behind" ? 5 : 0); i++) {
      const s = ((t * (0.9 + (i % 3) * 0.3) + i * 0.37) % 1);
      const ex = crownX + Math.sin(i * 2.7 + t * 3) * 4 + ax * 10 * s * lean;
      const ey = crownY - 6 - s * 16 * k;
      ctx.globalAlpha = (1 - s) * 0.9;
      ctx.fillStyle = i % 2 ? "#ffd060" : "#ff6a1a";
      ctx.fillRect(Math.round(ex), Math.round(ey), 1, i % 2 ? 2 : 1);
    }
    ctx.restore();
    return;
  }
  // Variant b: a streaming mane of fire flowing back from the crown and down behind the shoulders
  const front = !facingCamera; // seen from behind, the mane hangs in front of the body
  if ((pass === "front") !== front) return;
  ctx.save();
  const strands = 6;
  const backX = -fsx;
  const backY = -fsy * 0.55;
  for (const layer of [0, 1, 2, 3]) {
    for (let i = 0; i < strands; i++) {
      const lane = i / (strands - 1) - 0.5;
      const bx = crownX + lane * 7 + backX * 2.2;
      const by = crownY + 0.5 - Math.abs(lane) * 1.2 + backY * 2;
      const ph = t * (5.5 + i * 0.7) + i * 1.3;
      const len = (13 + (i % 3) * 3.5) * k * (1 - layer * 0.17);
      const segs = 7;
      // idle: the mane rises and curls like a candle; running: it streams straight back
      const upx = Math.sin(ph) * 0.3 + lane * 0.3;
      const dirx = backX * (0.3 + 0.95 * lean) + upx * (1 - 0.6 * lean);
      const diry = backY * (0.25 + 0.6 * lean) + (1 - lean) * -0.95 + 0.12 * lean;
      ctx.globalAlpha = 0.96 - layer * 0.03;
      ctx.fillStyle = FLAME[layer][1];
      ctx.beginPath();
      const left: [number, number][] = [];
      const right: [number, number][] = [];
      let x = bx;
      let y = by;
      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        const wob = Math.sin(ph + f * 6 - t * 2) * 2.2 * f * (0.6 + lean);
        const wdt = (3.3 - layer * 0.6) * (1 - f) * (0.7 + 0.3 * k) + 0.3;
        left.push([x - wdt * 0.8 + wob * 0.3, y - wdt * 0.5]);
        right.push([x + wdt * 0.8 + wob * 0.3, y + wdt * 0.5]);
        x += (dirx * len) / segs + wob * 0.12;
        y += (diry * len) / segs + f * 2.1 * (1 - lean) + f * 0.5 * lean;
      }
      ctx.moveTo(left[0][0], left[0][1]);
      for (const q of left) ctx.lineTo(q[0], q[1]);
      for (let s = right.length - 1; s >= 0; s--) ctx.lineTo(right[s][0], right[s][1]);
      ctx.closePath();
      ctx.fill();
    }
  }
  // shed sparks
  for (let i = 0; i < 6; i++) {
    const s = (t * (0.8 + (i % 3) * 0.25) + i * 0.29) % 1;
    const ex = crownX + backX * (6 + s * 22 * (0.4 + lean)) + Math.sin(i * 3.1 + t * 4) * 3;
    const ey = crownY - 2 - s * 10 * (1 - 0.7 * lean) + backY * s * 5;
    ctx.globalAlpha = (1 - s) * 0.9;
    ctx.fillStyle = i % 2 ? "#ffd060" : "#ff5a14";
    ctx.fillRect(Math.round(ex), Math.round(ey), 1, 1 + (i % 2));
  }
  ctx.restore();
}
