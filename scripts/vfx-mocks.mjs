// MOCK capture harness (branch vfx-quake-stomp-mocks): steps the real game + renderer by hand at a fixed 30 fps and
// grabs every frame, so clips are smooth and the same on any machine.
// usage: node scripts/vfx-mocks.mjs <quake|stomp|chains|hair> <a|b|off> [outDir] [baseUrl]
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, copyFileSync, existsSync } from "node:fs";
const [what, variant = "a", outDir = "/workspace/side-projects/ember-crypt/screenshots/quake-stomp-mocks", base = "http://127.0.0.1:5185/ember-crypt/"] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const FPS = 30;
const DT = 1 / FPS;
const hair = what === "hair";
const DSF = hair ? 3 : 2;
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: DSF, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
await page.goto(`${base}?debug`);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true })); });
await page.goto(`${base}?debug&select`);
await page.waitForTimeout(1200);
const nw = page.locator('#heroes [data-hact="new"]');
if (await nw.count()) { await nw.first().click(); await page.waitForTimeout(400); }
await page.locator('#heroes .hcls[data-cls="berserker"]').click();
await page.locator("#hero-name").fill("Bjorn");
await page.locator('#heroes [data-hact="create"]').click();
await page.waitForTimeout(1500);
try { await page.locator("#np-later").click({ timeout: 3000 }); } catch {}

// ---- stage
await page.evaluate(({ what, variant }) => {
  const g = __ec.game, p = g.player;
  __ec.fx.quake = __ec.fx.stomp = __ec.fx.chains = __ec.fx.hair = "off";
  __ec.fx[what] = variant;
  p.level = 40; p.base = { str: 120, dex: 80, vit: 80, ene: 10 };
  p.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_cleave: 10, bzk_hammer: 10, bzk_whirlwind: 10, bzk_leap: 10, bzk_war_shout: 10, bzk_iron_skin: 10, bzk_stomp: 10, bzk_quake: 10, bzk_wrath: 10, bzk_chains: 10 };
  p.skillPoints = 80;
  p.equip.main = __ec.items.makeItem("great_sword", 20);
  p.slots = ["bzk_stomp", "bzk_quake", "bzk_chains"];
  p.resource = 110;
  p.hp = 9999;
  g.events.changed?.();
  window.__noop = () => {};
  window.__u = g.update.bind(g);
  g.update = () => {};
  g.stageSolid = (x, y) => g.blocked(x, y, 0.3);
}, { what, variant });

async function stage(kind) {
  return page.evaluate((kind) => {
    const g = __ec.game, p = g.player;
    if (kind === "camp") {
      g.goTown(true);
      for (const m of g.monsters) { m.x = 2; m.y = 2; }
      p.x = 18; p.y = 18;
    } else {
      g.goDungeon(1);
      g.monsters.length = 0;
      // find a roomy spot (7x7 clear)
      const L = g.level;
      let best = null;
      for (let y = 6; y < L.h - 6 && !best; y++) for (let x = 6; x < L.w - 6 && !best; x++) {
        let ok = true;
        for (let dx = -4; dx <= 3.5 && ok; dx += 0.5) for (let dy = -3.5; dy <= 3.5; dy += 0.5) if (g.blocked(x + 0.5 + dx, y + 0.5 + dy, 0.3)) { ok = false; break; }
        if (ok) best = { x: x + 0.5, y: y + 0.5 };
      }
      if (!best) throw new Error("no roomy spot");
      p.x = best.x; p.y = best.y;
    }
    p.action = null; p.fx = 1; p.fy = 0; p.moveTarget = null;
    g.sorcCd = {};
    g.rings = []; g.particles = []; g.gfx = []; g.lashes = []; g.bzZones = []; g.zaps = [];
    return { x: p.x, y: p.y };
  }, kind);
}
const packAt = (list) => page.evaluate((list) => {
  const g = __ec.game, p = g.player;
  for (const [dx, dy] of list) {
    const m = g.spawn("zombie", 10, p.x + dx, p.y + dy, 99);
    m.hp = m.maxHp = 1e8; m.defense = 0; m.dmgMin = m.dmgMax = 0; m.state = "idle";
    m.def = { ...m.def, speed: 0 };
  }
}, list);

const fdir = `/tmp/vfx-frames-${what}-${variant}`;
rmSync(fdir, { recursive: true, force: true });
mkdirSync(fdir, { recursive: true });
let frame = 0;
let clip = null; // { x, y, width, height } in CSS px
const raf = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
async function run(seconds, input = idle, { capture = true, every = 1, after } = {}) {
  const n = Math.round(seconds * FPS);
  for (let i = 0; i < n; i++) {
    await page.evaluate(({ dt, input }) => __u(dt, input), { dt: DT, input });
    if (after) await after(i);
    if (capture) {
      await raf();
      await page.screenshot({ path: `${fdir}/f${String(frame++).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92, ...(clip ? { clip } : {}) });
    }
  }
}
const cast = (id) => page.evaluate((id) => { const g = __ec.game; g.sorcCd = {}; g.player.action = null; return g.castSkill(id, g.derived()); }, id);
const still = async (name, c) => { await raf(); await page.screenshot({ path: `${outDir}/${name}.png`, ...(c ? { clip: c } : {}) }); };
const encode = (name) => {
  const out = `${outDir}/${name}.mp4`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${fdir}/f%04d.jpg`, "-vf", hair ? "scale=1136:528:flags=lanczos" : "scale=1704:786:flags=lanczos", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
  console.log("wrote", out);
};

const ring = (r, n, off = 0) => Array.from({ length: n }, (_, i) => [Math.cos(off + (i / n) * 6.283) * r, Math.sin(off + (i / n) * 6.283) * r * (0.9 + 0.1 * Math.sin(i))]);

if (what === "quake") {
  await stage("dungeon");
  await packAt([...ring(2.0, 3, 0.5), ...ring(3.0, 4, 1.2)]);
  await run(0.6);
  for (let c = 0; c < 2; c++) {
    await cast("bzk_quake");
    await run(0.4);
    if (c === 0) await run(1.5); // mid-quake
    if (c === 0) await still(`earthquake-${variant}-key`);
    await run(c === 0 ? 2.4 : 1.2);
    if (c === 1) await still(`earthquake-${variant}-cooling`);
    await run(c === 0 ? 0.6 : 2.2);
  }
  encode(`earthquake-${variant}-clip`);
} else if (what === "stomp") {
  await stage("dungeon");
  await packAt([...ring(1.9, 3, 0.4), ...ring(2.9, 4, 1.1)]);
  await run(0.5);
  let n = 0;
  for (let c = 0; c < 4; c++) {
    await cast("bzk_stomp");
    if (c === 1) { // a still ~0.12 s after impact
      await run(0.2, idle, { capture: true });
      await still(`stomp-${variant}-key`);
      await run(0.8);
    } else await run(1.0);
    n++;
  }
  encode(`stomp-${variant}-clip`);
} else if (what === "chains") {
  await stage("dungeon");
  await packAt([...ring(2.2, 4, 0.2), ...ring(3.6, 3, 0.8)]);
  await run(0.5);
  for (let c = 0; c < 2; c++) {
    await cast("bzk_chains");
    await run(0.9);
    if (c === 0) await still(`chains-${variant}-key`);
    await run(1.5);
    await run(0.6);
  }
  encode(`chains-${variant}-clip`);
} else if (what === "hair") {
  await stage("camp");
  await run(1.5, idle, { capture: false });
  const pos = await page.evaluate(() => { const r = __ec.renderer, p = __ec.game.player; return { x: r.cx(p.x, p.y), y: r.cy(p.x, p.y) }; });
  clip = { x: Math.round(pos.x - 142), y: Math.round(pos.y - 118), width: 284, height: 132 };
  // close-up stills in four facings (idle)
  const faces = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const names = ["se", "sw", "nw", "ne"];
  for (let i = 0; i < 4; i++) {
    await page.evaluate(([fx, fy]) => { const p = __ec.game.player; p.fx = fx; p.fy = fy; }, faces[i]);
    await run(0.5, idle, { capture: false });
    await still(`hair-${variant}-face-${names[i]}`, { x: Math.round(pos.x - 45), y: Math.round(pos.y - 90), width: 90, height: 60 });
  }
  if (process.env.QUICK) { await br.close(); process.exit(0); }
  // clip: idle (facing SE), run right, run left, idle again
  await page.evaluate(() => { const p = __ec.game.player; p.fx = 1; p.fy = 0; });
  await run(1.5);
  const runIn = (mx, my) => ({ mx, my, mag: 1, attack: false, skills: [false, false, false] });
  await run(2.2, runIn(1, 0));
  await run(2.2, runIn(-1, 0));
  await run(1.2);
  encode(`hair-${variant}-idle-run-clip`);
}
console.log(errs.length ? "PAGE ERRORS: " + errs.join(" | ") : "no page errors");
await br.close();
